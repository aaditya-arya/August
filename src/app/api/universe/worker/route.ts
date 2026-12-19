import { createClient } from "@supabase/supabase-js";
import { organize } from "@/lib/universe-store";
import { authConfiguration } from "@/lib/auth-server";
export const maxDuration = 240;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (
    !secret ||
    !key ||
    request.headers.get("authorization") !== "Bearer " + secret
  )
    return new Response(null, { status: 403 });
  const db = createClient(authConfiguration().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db
    .from("universe_jobs")
    .select("user_id")
    .in("state", ["queued", "running"])
    .lte("due", new Date().toISOString())
    .order("due")
    .limit(50);
  if (error) return new Response(null, { status: 503 });
  const accounts = [...new Set(data.map((j) => j.user_id))].slice(0, 3);
  await Promise.all(accounts.map((user) => organize(db, user)));
  return Response.json({ checked: accounts.length });
}
