import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import {
  buildOccurrenceKey,
  buildPushNotificationPayload,
  evaluateDailyReminderState,
  localDateKeyInTz,
  sanitizeClockSlots,
  sanitizeQuietHours,
  slotToUtcIso,
  type DeliveryReceiptStatus,
  type LockScreenDetail,
  type ReminderOccurrenceOverride,
  type ReminderSchedule,
  type ReminderStatus,
} from "./reminders";
import {
  sendWebPush,
  type PushSendOutcome,
  type WebPushSubscriptionRecord,
} from "./push-server";
import { readUniverse } from "./universe-store";
import { buildActivities } from "./activity-memory";

function isMissingTableError(err: unknown): boolean {
  const code = (err as { code?: string })?.code || "";
  return ["PGRST205", "PGRST202", "42P01", "42883", "3F000"].includes(code);
}

export function hashSubscriptionId(endpoint: string): string {
  return createHash("sha256").update(endpoint).digest("hex").slice(0, 24);
}

export async function listUserPushSubscriptions(
  db: SupabaseClient,
  userId: string,
): Promise<{
  available: boolean;
  subscriptions: Array<
    WebPushSubscriptionRecord & {
      deviceLabel: string;
      platform: string;
      lastSeenAt: string;
      revokedAt: string | null;
    }
  >;
}> {
  try {
    const { data, error } = await db
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth, device_label, platform, last_seen_at, revoked_at")
      .eq("user_id", userId)
      .is("revoked_at", null)
      .order("last_seen_at", { ascending: false });
    if (error) {
      if (isMissingTableError(error)) return { available: false, subscriptions: [] };
      throw error;
    }
    return {
      available: true,
      subscriptions: (data || []).map((row) => ({
        id: row.id as string,
        endpoint: row.endpoint as string,
        p256dh: row.p256dh as string,
        auth: row.auth as string,
        deviceLabel: (row.device_label as string) || "Browser",
        platform: (row.platform as string) || "web",
        lastSeenAt: (row.last_seen_at as string) || new Date().toISOString(),
        revokedAt: (row.revoked_at as string | null) || null,
      })),
    };
  } catch (err) {
    if (isMissingTableError(err)) return { available: false, subscriptions: [] };
    throw err;
  }
}

export async function upsertUserPushSubscription(
  db: SupabaseClient,
  userId: string,
  sub: {
    endpoint: string;
    p256dh: string;
    auth: string;
    deviceLabel?: string;
    platform?: string;
  },
): Promise<{ id: string; storedInTable: boolean }> {
  const id = hashSubscriptionId(sub.endpoint);
  const nowIso = new Date().toISOString();
  const deviceLabel = (sub.deviceLabel || "Browser").trim().slice(0, 60);
  const platform = (sub.platform || "web").trim().slice(0, 30);

  try {
    const { error } = await db.from("push_subscriptions").upsert(
      {
        user_id: userId,
        id,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        device_label: deviceLabel,
        platform,
        revoked_at: null,
        last_seen_at: nowIso,
      },
      { onConflict: "user_id,endpoint" },
    );
    if (error) {
      if (isMissingTableError(error)) {
        return { id, storedInTable: false };
      }
      throw error;
    }
    return { id, storedInTable: true };
  } catch (err) {
    if (isMissingTableError(err)) return { id, storedInTable: false };
    throw err;
  }
}

export async function revokeUserPushSubscription(
  db: SupabaseClient,
  userId: string,
  endpointOrId: string,
): Promise<{ revoked: boolean }> {
  const nowIso = new Date().toISOString();
  const id = endpointOrId.startsWith("https://")
    ? hashSubscriptionId(endpointOrId)
    : endpointOrId;
  try {
    const { error } = await db
      .from("push_subscriptions")
      .update({ revoked_at: nowIso })
      .eq("user_id", userId)
      .or(`id.eq.${id},endpoint.eq.${endpointOrId}`);
    if (error && !isMissingTableError(error)) throw error;
    return { revoked: true };
  } catch (err) {
    if (isMissingTableError(err)) return { revoked: true };
    throw err;
  }
}

export async function persistReminderSchedule(
  db: SupabaseClient,
  userId: string,
  schedule: ReminderSchedule,
): Promise<{ changeId?: string; syncedToTable: boolean }> {
  const payload = {
    id: schedule.id,
    activityId: schedule.activityId,
    activityName: schedule.activityName,
    status: schedule.status,
    timesPerDay: schedule.timesPerDay,
    frequencyLabel: schedule.frequencyLabel,
    slots: sanitizeClockSlots(schedule.slots),
    timezone: schedule.timezone,
    channel: schedule.channel,
    lockScreenDetail: schedule.lockScreenDetail,
    quietHours: sanitizeQuietHours(schedule.quietHours),
    pausedOnDay: schedule.pausedOnDay ?? null,
    updatedAt: schedule.updatedAt,
  };

  // Always write to universe_changes so Undo + projection stay unified
  const { data: inserted, error: chErr } = await db
    .from("universe_changes")
    .insert({
      target: schedule.activityId,
      action: "reminder_schedule",
      value: JSON.stringify(payload),
      note: null,
    })
    .select("id")
    .single();
  if (chErr) throw chErr;

  let syncedToTable = false;
  try {
    const { error } = await db.from("reminder_schedules").upsert(
      {
        user_id: userId,
        id: payload.id,
        activity_id: payload.activityId,
        activity_name: payload.activityName,
        status: payload.status,
        times_per_day: payload.timesPerDay,
        frequency_label: payload.frequencyLabel,
        slots: payload.slots,
        timezone: payload.timezone,
        channel: payload.channel,
        lock_screen_detail: payload.lockScreenDetail,
        quiet_hours: payload.quietHours,
        paused_on_day: payload.pausedOnDay,
        updated_at: payload.updatedAt,
      },
      { onConflict: "user_id,id" },
    );
    if (!error) {
      syncedToTable = true;
      await materializeTodayOccurrences(db, userId, payload as ReminderSchedule);
    } else if (!isMissingTableError(error)) {
      throw error;
    }
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.error("Reminder table sync warning:", err instanceof Error ? err.message : "unknown");
    }
  }

  return { changeId: inserted?.id as string | undefined, syncedToTable };
}

export async function materializeTodayOccurrences(
  db: SupabaseClient,
  userId: string,
  schedule: ReminderSchedule,
  now = new Date(),
): Promise<void> {
  const dateKey = localDateKeyInTz(now, schedule.timezone);
  const activeSlots = sanitizeClockSlots(schedule.slots);

  // Mark any stale slots for today as superseded if frequency/times changed or stopped
  if (schedule.status === "stopped" || schedule.status === "paused" || schedule.status === "paused_today") {
    await db
      .from("reminder_occurrences")
      .update({
        status: schedule.status === "stopped" ? "cancelled" : "superseded",
        updated_at: now.toISOString(),
      })
      .eq("user_id", userId)
      .eq("schedule_id", schedule.id)
      .eq("date_key", dateKey)
      .in("status", ["scheduled", "due", "snoozed"]);
    return;
  }

  const activeKeys = new Set(activeSlots.map((slot) => buildOccurrenceKey(schedule.activityId, dateKey, slot)));
  const { data: existingToday } = await db
    .from("reminder_occurrences")
    .select("occurrence_key, status")
    .eq("user_id", userId)
    .eq("schedule_id", schedule.id)
    .eq("date_key", dateKey);

  for (const row of existingToday || []) {
    if (!activeKeys.has(row.occurrence_key as string) && ["scheduled", "due", "snoozed"].includes(row.status as string)) {
      await db
        .from("reminder_occurrences")
        .update({ status: "superseded", updated_at: now.toISOString() })
        .eq("user_id", userId)
        .eq("occurrence_key", row.occurrence_key as string);
    }
  }

  for (const slot of activeSlots) {
    const occurrenceKey = buildOccurrenceKey(schedule.activityId, dateKey, slot);
    const scheduledAtIso = slotToUtcIso(dateKey, slot, schedule.timezone);
    await db.from("reminder_occurrences").upsert(
      {
        user_id: userId,
        occurrence_key: occurrenceKey,
        schedule_id: schedule.id,
        activity_id: schedule.activityId,
        date_key: dateKey,
        slot,
        scheduled_at: scheduledAtIso,
        effective_at: scheduledAtIso,
        status: "scheduled",
        updated_at: now.toISOString(),
      },
      { onConflict: "user_id,occurrence_key", ignoreDuplicates: true },
    );
  }
}

export async function recordOccurrenceAction(
  db: SupabaseClient,
  userId: string,
  override: ReminderOccurrenceOverride,
): Promise<{ changeId?: string }> {
  const { data: inserted, error: chErr } = await db
    .from("universe_changes")
    .insert({
      target: override.activityId,
      action: "reminder_occurrence",
      value: JSON.stringify(override),
      note: override.noteId || null,
    })
    .select("id")
    .single();
  if (chErr) throw chErr;

  // Mirror into reminder_occurrences table when present
  try {
    const patch: Record<string, unknown> = { updated_at: override.at };
    if (override.action === "complete") {
      patch.status = "completed";
      patch.delivery_status = "acted";
    } else if (override.action === "skip") {
      patch.status = "skipped";
      patch.delivery_status = "acted";
    } else if (override.action === "snooze" && override.snoozeUntilIso) {
      patch.status = "snoozed";
      patch.snooze_until = override.snoozeUntilIso;
      patch.effective_at = override.snoozeUntilIso;
      patch.claim_token = null;
      patch.claimed_until = null;
    } else if (override.action === "cancel") {
      patch.status = "cancelled";
    } else if (override.action === "delivery" && override.deliveryStatus) {
      patch.delivery_status = override.deliveryStatus;
    }

    await db
      .from("reminder_occurrences")
      .update(patch)
      .eq("user_id", userId)
      .eq("occurrence_key", override.occurrenceKey);
  } catch {
    // Non-fatal if reminder tables aren't installed yet
  }

  return { changeId: inserted?.id as string | undefined };
}

export type WorkerDispatchSummary = {
  checkedSchedules: number;
  claimedOccurrences: number;
  sentPush: number;
  inAppOnly: number;
  suppressedCompleted: number;
  suppressedQuietHours: number;
  expiredOld: number;
  revokedSubscriptions: number;
  retriesScheduled: number;
  tableMode: "supabase_tables" | "universe_fallback";
};

/**
 * Narrowly scoped, idempotent due-reminder dispatcher.
 * - Materializes today's occurrences for active schedules
 * - Atomically claims due occurrences (prevents duplicate sends from competing workers)
 * - Rechecks LIVE user activity state before dispatch (early completion, pause, stop, quiet hours, expiry)
 * - Sends standards-based Web Push per active subscription with replacement tag = occurrenceKey
 * - Handles 404/410 revocation and exponential retry backoff on 429/5xx
 */
export async function runDueReminderDispatch(
  db: SupabaseClient,
  options: {
    now?: Date;
    batchLimit?: number;
    fetcher?: typeof fetch;
    vapid?: { publicKey: string; privateKey: string; subject: string };
  } = {},
): Promise<WorkerDispatchSummary> {
  const now = options.now || new Date();
  const batchLimit = Math.max(1, Math.min(options.batchLimit ?? 50, 200));
  const summary: WorkerDispatchSummary = {
    checkedSchedules: 0,
    claimedOccurrences: 0,
    sentPush: 0,
    inAppOnly: 0,
    suppressedCompleted: 0,
    suppressedQuietHours: 0,
    expiredOld: 0,
    revokedSubscriptions: 0,
    retriesScheduled: 0,
    tableMode: "supabase_tables",
  };

  // Step 1: Load active schedules and materialize today's occurrences
  const { data: activeSchedules, error: schedErr } = await db
    .from("reminder_schedules")
    .select("*")
    .eq("status", "active")
    .limit(200);

  if (schedErr) {
    if (isMissingTableError(schedErr)) {
      summary.tableMode = "universe_fallback";
      return summary;
    }
    throw schedErr;
  }

  summary.checkedSchedules = (activeSchedules || []).length;
  const scheduleByKey = new Map<string, ReminderSchedule>();
  for (const row of activeSchedules || []) {
    const sched: ReminderSchedule = {
      id: row.id as string,
      activityId: row.activity_id as string,
      activityName: row.activity_name as string,
      status: row.status as ReminderStatus,
      timesPerDay: row.times_per_day as number | null,
      frequencyLabel: row.frequency_label as string | null,
      slots: sanitizeClockSlots(row.slots),
      timezone: (row.timezone as string) || "UTC",
      channel: (row.channel as "web_push" | "in_app_only") || "in_app_only",
      lockScreenDetail: (row.lock_screen_detail as LockScreenDetail) || "minimal",
      quietHours: sanitizeQuietHours(row.quiet_hours),
      pausedOnDay: (row.paused_on_day as string | null) || null,
      updatedAt: row.updated_at as string,
    };
    scheduleByKey.set(`${row.user_id}:${sched.id}`, sched);
    await materializeTodayOccurrences(db, row.user_id as string, sched, now);
  }

  // Step 2: Atomically claim due occurrences via FOR UPDATE SKIP LOCKED RPC
  const { data: claimed, error: claimErr } = await db.rpc("claim_due_reminder_occurrences", {
    batch_limit: batchLimit,
  });
  if (claimErr) throw claimErr;

  const claimedRows = (claimed || []) as Array<{
    user_id: string;
    occurrence_key: string;
    schedule_id: string;
    activity_id: string;
    date_key: string;
    slot: string;
    scheduled_at: string;
    effective_at: string;
    status: string;
    retry_count: number;
  }>;
  summary.claimedOccurrences = claimedRows.length;

  // Cache live universe per user inside one worker run
  const worldCache = new Map<string, Awaited<ReturnType<typeof readUniverse>>>();
  const subsCache = new Map<string, Awaited<ReturnType<typeof listUserPushSubscriptions>>["subscriptions"]>();

  for (const occ of claimedRows) {
    const userId = occ.user_id;
    const sched = scheduleByKey.get(`${userId}:${occ.schedule_id}`);
    if (!sched) {
      await db
        .from("reminder_occurrences")
        .update({ status: "cancelled", claim_token: null, claimed_until: null, updated_at: now.toISOString() })
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key);
      continue;
    }

    // Recheck live activity state before sending!
    let world = worldCache.get(userId);
    if (!world) {
      world = await readUniverse(db, userId);
      worldCache.set(userId, world);
    }
    const activities = buildActivities(world, { now, timezone: sched.timezone });
    const activity = activities.find((a) => a.id === occ.activity_id);
    if (!activity || activity.lifecycle === "archived" || activity.lifecycle === "paused" || activity.lifecycle === "concluded") {
      await db
        .from("reminder_occurrences")
        .update({ status: "cancelled", claim_token: null, claimed_until: null, updated_at: now.toISOString() })
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key);
      summary.suppressedCompleted += 1;
      continue;
    }

    const evaluation = evaluateDailyReminderState({
      activityId: activity.id,
      activityName: activity.name,
      recurrencePreference: activity.recurrencePreference,
      history: activity.history,
      storedSchedule: sched,
      occurrenceOverrides: (world.reminderOccurrences || []).filter((o) => o.activityId === activity.id),
      now,
      timezone: sched.timezone,
    });

    const evalOcc = evaluation.occurrences.find((o) => o.occurrenceKey === occ.occurrence_key);

    // Suppress if already completed early, skipped, all resolved today, or expired (no offline burst!)
    if (
      !evalOcc ||
      evaluation.allResolvedToday ||
      evalOcc.status === "completed" ||
      evalOcc.status === "skipped" ||
      evalOcc.status === "cancelled" ||
      evalOcc.status === "expired"
    ) {
      const nextStatus =
        evalOcc?.status === "completed" || evaluation.allResolvedToday
          ? "completed"
          : evalOcc?.status === "skipped"
            ? "skipped"
            : evalOcc?.status === "expired"
              ? "expired"
              : "cancelled";
      await db
        .from("reminder_occurrences")
        .update({ status: nextStatus, claim_token: null, claimed_until: null, updated_at: now.toISOString() })
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key);
      if (nextStatus === "expired") summary.expiredOld += 1;
      else summary.suppressedCompleted += 1;
      continue;
    }

    // Respect quiet hours (recheck without firing)
    if (evalOcc.inQuietHours) {
      await db
        .from("reminder_occurrences")
        .update({
          status: "due",
          delivery_status: "in_app_only",
          claim_token: null,
          claimed_until: null,
          updated_at: now.toISOString(),
        })
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key);
      summary.suppressedQuietHours += 1;
      continue;
    }

    // Load active push subscriptions for this account
    let subs = subsCache.get(userId);
    if (!subs) {
      const res = await listUserPushSubscriptions(db, userId);
      subs = res.subscriptions;
      subsCache.set(userId, subs);
    }

    if (!subs.length) {
      await db
        .from("reminder_occurrences")
        .update({
          status: "due",
          delivery_status: "in_app_only",
          claim_token: null,
          claimed_until: null,
          updated_at: now.toISOString(),
        })
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key);
      summary.inAppOnly += 1;
      continue;
    }

    const payload = buildPushNotificationPayload({
      occurrenceKey: occ.occurrence_key,
      activityId: activity.id,
      activityName: activity.name,
      slotLabel: evalOcc.slotLabel,
      lockScreenDetail: sched.lockScreenDetail,
      loggedCount: evaluation.loggedCount,
      targetCount: evaluation.targetCount,
    });

    let anyAccepted = false;
    let anyRetryable = false;

    for (const sub of subs) {
      // Idempotency: check if this device already received an accepted send for this occurrence
      const { data: existingDeliv } = await db
        .from("reminder_deliveries")
        .select("status, attempts")
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key)
        .eq("subscription_id", sub.id)
        .maybeSingle();

      if (
        existingDeliv &&
        ["accepted_by_push_service", "displayed", "opened", "acted"].includes(existingDeliv.status as string)
      ) {
        anyAccepted = true;
        continue;
      }

      const outcome: PushSendOutcome = await sendWebPush(sub, payload, {
        ttlSeconds: 3600,
        topic: occ.occurrence_key.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32),
        vapid: options.vapid,
        fetcher: options.fetcher,
      });

      const delivStatus: DeliveryReceiptStatus =
        outcome.status === "accepted_by_push_service" ? "accepted_by_push_service" : "failed";

      await db.from("reminder_deliveries").upsert(
        {
          user_id: userId,
          occurrence_key: occ.occurrence_key,
          subscription_id: sub.id,
          status: delivStatus,
          provider_status: outcome.httpStatus ?? null,
          attempts: ((existingDeliv?.attempts as number) || 0) + 1,
          last_attempt_at: now.toISOString(),
          updated_at: now.toISOString(),
        },
        { onConflict: "user_id,occurrence_key,subscription_id" },
      );

      if (outcome.status === "accepted_by_push_service") {
        anyAccepted = true;
        summary.sentPush += 1;
      } else if (outcome.status === "revoked") {
        await revokeUserPushSubscription(db, userId, sub.id);
        summary.revokedSubscriptions += 1;
      } else if (outcome.status === "retryable_error") {
        anyRetryable = true;
      }
    }

    if (anyAccepted) {
      await db
        .from("reminder_occurrences")
        .update({
          status: "due",
          delivery_status: "accepted_by_push_service",
          claim_token: null,
          claimed_until: null,
          updated_at: now.toISOString(),
        })
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key);
    } else if (anyRetryable) {
      const nextRetryCount = (occ.retry_count || 0) + 1;
      const backoffSec = 60 * 2 ** Math.min(nextRetryCount, 4);
      await db
        .from("reminder_occurrences")
        .update({
          status: "due",
          delivery_status: "queued",
          retry_count: nextRetryCount,
          next_retry_at: new Date(now.getTime() + backoffSec * 1000).toISOString(),
          claim_token: null,
          claimed_until: null,
          updated_at: now.toISOString(),
        })
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key);
      summary.retriesScheduled += 1;
    } else {
      await db
        .from("reminder_occurrences")
        .update({
          status: "due",
          delivery_status: "in_app_only",
          claim_token: null,
          claimed_until: null,
          updated_at: now.toISOString(),
        })
        .eq("user_id", userId)
        .eq("occurrence_key", occ.occurrence_key);
      summary.inAppOnly += 1;
    }
  }

  return summary;
}
