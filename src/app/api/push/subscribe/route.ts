import { NextResponse } from "next/server";
import { withAccount } from "@/lib/auth-server";
import { currentAccount } from "@/lib/account-context";
import { getVapidConfig, isValidPushEndpoint } from "@/lib/push-server";
import {
  listUserPushSubscriptions,
  revokeUserPushSubscription,
  upsertUserPushSubscription,
} from "@/lib/reminder-store";

async function handleGET() {
  const { database: db, userId } = currentAccount();
  const vapid = getVapidConfig();
  try {
    const res = await listUserPushSubscriptions(db, userId);
    return NextResponse.json({
      configured: vapid.configured,
      publicKey: vapid.configured ? vapid.publicKey : null,
      storageAvailable: res.available,
      devices: res.subscriptions.map((s) => ({
        id: s.id,
        deviceLabel: s.deviceLabel,
        platform: s.platform,
        lastSeenAt: s.lastSeenAt,
      })),
    });
  } catch {
    return NextResponse.json({
      configured: vapid.configured,
      publicKey: vapid.configured ? vapid.publicKey : null,
      storageAvailable: false,
      devices: [],
    });
  }
}

async function handlePOST(request: Request) {
  const { database: db, userId } = currentAccount();
  const body = await request.json().catch(() => null);
  const sub = body?.subscription || body;
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh || sub?.p256dh;
  const auth = sub?.keys?.auth || sub?.auth;

  if (
    !isValidPushEndpoint(endpoint) ||
    typeof p256dh !== "string" ||
    p256dh.length < 20 ||
    typeof auth !== "string" ||
    auth.length < 10
  ) {
    return NextResponse.json({ error: "A valid Web Push subscription is required." }, { status: 400 });
  }

  try {
    const saved = await upsertUserPushSubscription(db, userId, {
      endpoint,
      p256dh,
      auth,
      deviceLabel: typeof body?.deviceLabel === "string" ? body.deviceLabel : "This browser",
      platform: typeof body?.platform === "string" ? body.platform : "web",
    });
    return NextResponse.json({ ok: true, id: saved.id, storedInTable: saved.storedInTable });
  } catch (err) {
    console.error("Push subscribe error:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Could not register push subscription." }, { status: 503 });
  }
}

async function handleDELETE(request: Request) {
  const { database: db, userId } = currentAccount();
  const body = await request.json().catch(() => null);
  const target = typeof body?.endpoint === "string"
    ? body.endpoint
    : typeof body?.id === "string"
      ? body.id
      : new URL(request.url).searchParams.get("id") || "";

  if (!target.trim()) {
    return NextResponse.json({ error: "Subscription id or endpoint is required." }, { status: 400 });
  }

  try {
    await revokeUserPushSubscription(db, userId, target.trim());
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Could not revoke push subscription." }, { status: 503 });
  }
}

export const GET = withAccount(handleGET);
export const POST = withAccount(handlePOST);
export const DELETE = withAccount(handleDELETE);
