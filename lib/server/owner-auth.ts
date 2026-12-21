// SERVER-ONLY owner verification for route handlers. Never import from a client
// component. The public app has no sign-in and never sends a token, so today this
// is purely a fail-closed lock on the (disabled) AI route.
//
// A request is the owner's only when it carries a valid Supabase access token
// (`Authorization: Bearer <jwt>`) AND the database confirms that user has their
// own row in `public.beta_admins` (RLS lets a user read only their own row). The
// token is validated against Supabase Auth (`getUser(jwt)`), never just decoded.
// Uses only the public anon key — no service-role key on the server either.

import { createClient } from "@supabase/supabase-js";

export type OwnerVerdict = "owner" | "unauthenticated" | "forbidden" | "unavailable";

function bearerToken(request: Request): string | null {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

export async function verifyOwnerRequest(request: Request): Promise<OwnerVerdict> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  if (!url || !anonKey) return "unavailable";

  const token = bearerToken(request);
  if (!token) return "unauthenticated";

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  try {
    const { data: userData, error: userError } = await supabase.auth.getUser(token);
    if (userError || !userData.user) return "unauthenticated";

    const { data, error } = await supabase.from("beta_admins").select("email").limit(1);
    if (error) return "unavailable";
    return data && data.length > 0 ? "owner" : "forbidden";
  } catch {
    return "unavailable";
  }
}
