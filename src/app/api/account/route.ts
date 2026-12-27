import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { currentAccount } from "@/lib/account-context";
import { authConfiguration, withAccount } from "@/lib/auth-server";

async function handlePOST(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 1024) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || !("confirmation" in body) || body.confirmation !== "DELETE") {
    return NextResponse.json({ error: 'Type "DELETE" to confirm account removal.' }, { status: 400 });
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) {
    return NextResponse.json(
      { error: "Account deletion is not configured. Your data has not been deleted; please contact support." },
      { status: 503 },
    );
  }

  const { url } = authConfiguration();
  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await admin.auth.admin.deleteUser(currentAccount().userId);
  if (error) {
    console.error("Supabase account deletion failed", error);
    return NextResponse.json(
      { error: "Supabase could not delete your account. Your data may still be present; please try again or contact support." },
      { status: 502 },
    );
  }

  const response = NextResponse.json({ success: true });
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (/^sb-.+-auth-token(?:\.\d+)?$/.test(name)) {
      response.cookies.set(name, "", { path: "/", maxAge: 0 });
    }
  }
  response.cookies.set("august_calendar", "", { path: "/", maxAge: 0 });
  response.cookies.set("august_oauth_state", "", { path: "/api/auth/google/callback", maxAge: 0 });
  response.cookies.set("august_oauth_user", "", { path: "/api/auth/google/callback", maxAge: 0 });
  return response;
}

export const POST = withAccount(handlePOST, { storage: false });
