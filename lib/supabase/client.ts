"use client";

// Browser Supabase client — INACTIVE.
//
// Nothing imports this module: the app is public, has no sign-in and no cloud
// sync, and makes no Supabase request (docs/PUBLIC_ACCESS.md). It is kept only as
// the starting point for a future, explicitly approved phase. Fitness data stays
// localStorage-only (lib/storage.ts).
//
// SECURITY: only the PUBLIC anon key may ever be used here — protection comes
// from Row Level Security (supabase/beta-access.sql). The service-role key must
// NEVER appear in client code or in any NEXT_PUBLIC_* variable.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Public project URL. Safe to expose — paired with RLS, not a secret. */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

/** Public anon key. Safe to expose — paired with RLS, not a secret. */
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** Whether both public Supabase env vars are present. */
export function isSupabaseConfigured(): boolean {
  return SUPABASE_URL.length > 0 && SUPABASE_ANON_KEY.length > 0;
}

let cached: SupabaseClient | null = null;

/**
 * Lazily create (and memoize) the browser Supabase client. Returns null when
 * configuration is missing or when called on the server, so callers must always
 * null-check. The client persists its session in localStorage and detects the
 * OAuth/magic-link callback in the URL automatically (default behaviour).
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (typeof window === "undefined") return null;
  if (!isSupabaseConfigured()) return null;
  if (cached) return cached;
  cached = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  });
  return cached;
}
