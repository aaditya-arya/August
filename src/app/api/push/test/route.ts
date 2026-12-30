import { NextResponse } from "next/server";
import { withAccount } from "@/lib/auth-server";
import { currentAccount } from "@/lib/account-context";
import { getVapidConfig, sendWebPush } from "@/lib/push-server";
import {
  listUserPushSubscriptions,
  revokeUserPushSubscription,
} from "@/lib/reminder-store";

async function handlePOST(request: Request) {
  const { database: db, userId } = currentAccount();
  const vapid = getVapidConfig();
  if (!vapid.configured) {
    return NextResponse.json(
      {
        ok: false,
        deliveryStatus: "unconfigured",
        error: "Web Push keys (NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY) are not configured on this server.",
      },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const deviceId = typeof body?.deviceId === "string" ? body.deviceId.trim() : "";

  try {
    const { subscriptions } = await listUserPushSubscriptions(db, userId);
    const targets = deviceId
      ? subscriptions.filter((s) => s.id === deviceId)
      : subscriptions;

    if (!targets.length) {
      return NextResponse.json(
        {
          ok: false,
          deliveryStatus: "in_app_only",
          error: "No active push subscription found for this account on this device. Enable alerts first.",
        },
        { status: 404 },
      );
    }

    const results: Array<{
      deviceId: string;
      deviceLabel: string;
      status: string;
      httpStatus?: number;
      reason?: string;
    }> = [];

    for (const sub of targets) {
      const outcome = await sendWebPush(sub, {
        title: "August",
        body: "You have a test reminder",
        tag: `august-test-${Date.now()}`,
        url: "/settings#reminders",
        occurrenceKey: "",
        activityId: "",
      });
      if (outcome.status === "revoked") {
        await revokeUserPushSubscription(db, userId, sub.id);
      }
      results.push({
        deviceId: sub.id,
        deviceLabel: sub.deviceLabel,
        status: outcome.status,
        httpStatus: outcome.httpStatus,
        reason: outcome.reason,
      });
    }

    const anyAccepted = results.some((r) => r.status === "accepted_by_push_service");
    return NextResponse.json({
      ok: anyAccepted,
      deliveryStatus: anyAccepted ? "accepted_by_push_service" : "failed",
      note: anyAccepted
        ? "Accepted by the browser push service. Receipt depends on your device displaying it."
        : "The push service did not accept the test notification.",
      results,
    });
  } catch (err) {
    console.error("Push test error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ ok: false, error: "Could not send test notification." }, { status: 503 });
  }
}

export const POST = withAccount(handlePOST);
