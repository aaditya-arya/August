import { NextResponse } from "next/server";
import { withAccount } from "@/lib/auth-server";
import { currentAccount } from "@/lib/account-context";
import { readUniverse } from "@/lib/universe-store";
import { buildActivities } from "@/lib/activity-memory";
import {
  buildOccurrenceKey,
  evaluateDailyReminderState,
  localDateKeyInTz,
  sanitizeClockSlots,
  sanitizeQuietHours,
  type LockScreenDetail,
  type ReminderSchedule,
  type ReminderStatus,
} from "@/lib/reminders";
import { sanitizeDayParts } from "@/lib/day-parts";
import {
  listUserPushSubscriptions,
  persistReminderSchedule,
  recordOccurrenceAction,
} from "@/lib/reminder-store";
import { getVapidConfig } from "@/lib/push-server";
import { validTimezone } from "@/lib/time";

async function handleGET(request: Request) {
  const { database: db, userId } = currentAccount();
  const url = new URL(request.url);
  const timezone = validTimezone(url.searchParams.get("timezone")) || "UTC";
  const nowParam = url.searchParams.get("now");
  const now = nowParam && Number.isFinite(Date.parse(nowParam)) ? new Date(nowParam) : new Date();

  try {
    const [world, pushInfo] = await Promise.all([
      readUniverse(db, userId),
      listUserPushSubscriptions(db, userId),
    ]);
    const activities = buildActivities(world, { now, timezone });
    const vapid = getVapidConfig();
    const hasPushChannel = vapid.configured && pushInfo.subscriptions.length > 0;

    const summaries = activities
      .filter((a) => a.lifecycle !== "archived")
      .map((a) => {
        const stored = world.reminderSchedules?.[a.id] || null;
        const overrides = (world.reminderOccurrences || []).filter((o) => o.activityId === a.id);
        return evaluateDailyReminderState({
          activityId: a.id,
          activityName: a.name,
          recurrencePreference: a.recurrencePreference,
          history: a.history,
          storedSchedule: stored,
          occurrenceOverrides: overrides,
          now,
          timezone,
          hasPushChannel,
        });
      })
      .filter((s) => Boolean(s.schedule || s.timesPerDay || s.frequencyLabel || s.dueOccurrence));

    return NextResponse.json({
      summaries,
      pushConfigured: vapid.configured,
      deviceCount: pushInfo.subscriptions.length,
      devices: pushInfo.subscriptions.map((s) => ({
        id: s.id,
        deviceLabel: s.deviceLabel,
        platform: s.platform,
        lastSeenAt: s.lastSeenAt,
      })),
    });
  } catch (err) {
    console.error("Reminders GET error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Could not load reminders right now." }, { status: 503 });
  }
}

async function handlePOST(request: Request) {
  const { database: db, userId } = currentAccount();
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid reminder request." }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const activityId = typeof body.activityId === "string" ? body.activityId.trim() : "";
  const timezone = validTimezone(body.timezone) || "UTC";
  const nowIso =
    typeof body.now === "string" && Number.isFinite(Date.parse(body.now))
      ? new Date(body.now).toISOString()
      : new Date().toISOString();
  const now = new Date(nowIso);

  if (!activityId) {
    return NextResponse.json({ error: "An activity id is required." }, { status: 400 });
  }

  try {
    const [world, pushInfo] = await Promise.all([
      readUniverse(db, userId),
      listUserPushSubscriptions(db, userId),
    ]);
    const item = world.items.find((i) => i.id === activityId);
    if (!item) {
      return NextResponse.json({ error: "Activity not found." }, { status: 404 });
    }
    const existing = world.reminderSchedules?.[activityId] || null;
    const vapid = getVapidConfig();
    const hasPushChannel = vapid.configured && pushInfo.subscriptions.length > 0;

    if (action === "upsert_schedule") {
      const slots = sanitizeClockSlots(body.slots);
      const dayParts = sanitizeDayParts(body.dayParts);
      const dayPartDate =
        typeof body.dayPartDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dayPartDate)
          ? body.dayPartDate
          : null;
      const statusRaw =
        typeof body.status === "string"
          ? body.status
          : slots.length || dayParts.length
            ? "active"
            : "unconfigured";
      const status: ReminderStatus = ["unconfigured", "active", "paused", "paused_today", "stopped"].includes(statusRaw)
        ? (statusRaw as ReminderStatus)
        : "active";
      if (status === "active" && slots.length === 0 && dayParts.length === 0) {
        return NextResponse.json({ error: "Choose at least one part of the day or exact time." }, { status: 400 });
      }
      const timesPerDay =
        typeof body.timesPerDay === "number" && Number.isInteger(body.timesPerDay) && body.timesPerDay >= 1 && body.timesPerDay <= 12
          ? body.timesPerDay
          : slots.length || dayParts.length || existing?.timesPerDay || null;
      const lockScreenDetail: LockScreenDetail =
        body.lockScreenDetail === "detailed" ? "detailed" : existing?.lockScreenDetail || "minimal";
      const quietHours =
        body.quietHours === null
          ? null
          : body.quietHours !== undefined
            ? sanitizeQuietHours(body.quietHours)
            : existing?.quietHours || null;

      const nextSchedule: ReminderSchedule = {
        id: existing?.id || `sched:${activityId}`,
        activityId,
        activityName: item.name,
        status,
        timesPerDay,
        frequencyLabel:
          typeof body.frequencyLabel === "string" && body.frequencyLabel.trim()
            ? body.frequencyLabel.trim().slice(0, 60)
            : timesPerDay && timesPerDay >= 2
              ? `${timesPerDay} times a day`
              : existing?.frequencyLabel || "Daily",
        slots,
        dayParts,
        dayPartDate,
        skippedDayParts: existing?.skippedDayParts || {},
        timezone,
        channel: slots.length > 0 && hasPushChannel ? "web_push" : "in_app_only",
        lockScreenDetail,
        quietHours,
        pausedOnDay: status === "paused_today" ? localDateKeyInTz(now, timezone) : null,
        updatedAt: nowIso,
      };
      const saved = await persistReminderSchedule(db, userId, nextSchedule);
      return NextResponse.json({
        ok: true,
        schedule: nextSchedule,
        changeId: saved.changeId,
        channel: nextSchedule.channel,
      });
    }

    if (action === "pause" || action === "pause_today" || action === "resume" || action === "stop") {
      const nextStatus: ReminderStatus =
        action === "pause"
          ? "paused"
          : action === "pause_today"
            ? "paused_today"
            : action === "stop"
              ? "stopped"
              : "active";
      const baseSlots = existing?.slots || [];
      if (nextStatus === "active" && baseSlots.length === 0) {
        return NextResponse.json({ error: "Choose reminder times before resuming." }, { status: 400 });
      }
      const nextSchedule: ReminderSchedule = {
        id: existing?.id || `sched:${activityId}`,
        activityId,
        activityName: item.name,
        status: nextStatus,
        timesPerDay: existing?.timesPerDay ?? (baseSlots.length || null),
        frequencyLabel: existing?.frequencyLabel ?? null,
        slots: baseSlots,
        timezone: existing?.timezone || timezone,
        channel: hasPushChannel ? "web_push" : "in_app_only",
        lockScreenDetail: existing?.lockScreenDetail || "minimal",
        quietHours: existing?.quietHours || null,
        pausedOnDay: nextStatus === "paused_today" ? localDateKeyInTz(now, existing?.timezone || timezone) : null,
        updatedAt: nowIso,
      };
      const saved = await persistReminderSchedule(db, userId, nextSchedule);
      return NextResponse.json({ ok: true, schedule: nextSchedule, changeId: saved.changeId });
    }

    if (action === "snooze" || action === "skip" || action === "ack_displayed" || action === "ack_opened") {
      const slot = typeof body.slot === "string" ? body.slot.trim() : "";
      const dateKey =
        typeof body.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
          ? body.dateKey
          : localDateKeyInTz(now, timezone);
      const occurrenceKey =
        typeof body.occurrenceKey === "string" && body.occurrenceKey.trim()
          ? body.occurrenceKey.trim()
          : buildOccurrenceKey(activityId, dateKey, slot || "09:00");

      let snoozeUntilIso: string | null = null;
      if (action === "snooze") {
        if (typeof body.snoozeUntilIso === "string" && Number.isFinite(Date.parse(body.snoozeUntilIso))) {
          snoozeUntilIso = new Date(body.snoozeUntilIso).toISOString();
        } else {
          const mins =
            typeof body.snoozeMinutes === "number" && body.snoozeMinutes >= 5 && body.snoozeMinutes <= 360
              ? Math.round(body.snoozeMinutes)
              : 30;
          snoozeUntilIso = new Date(now.getTime() + mins * 60_000).toISOString();
        }
      }

      const saved = await recordOccurrenceAction(db, userId, {
        occurrenceKey,
        activityId,
        dateKey,
        slot,
        action:
          action === "snooze"
            ? "snooze"
            : action === "skip"
              ? "skip"
              : "delivery",
        snoozeUntilIso,
        deliveryStatus:
          action === "ack_displayed"
            ? "displayed"
            : action === "ack_opened"
              ? "opened"
              : undefined,
        at: nowIso,
      });

      return NextResponse.json({
        ok: true,
        occurrenceKey,
        snoozeUntilIso,
        changeId: saved.changeId,
      });
    }

    return NextResponse.json({ error: "Unknown reminder action." }, { status: 400 });
  } catch (err) {
    console.error("Reminders POST error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Could not save reminder change." }, { status: 503 });
  }
}

export const GET = withAccount(handleGET);
export const POST = withAccount(handlePOST);
