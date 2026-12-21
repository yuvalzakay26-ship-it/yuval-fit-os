// Photo-first nutrition — server route (Phase 3.xx).
//
// GET  → capability check: { enabled: boolean }. The /nutrition page uses this
//        (via the server component) to decide whether to render the scan card.
// POST → analyze one food photo and return a normalized, EDITABLE draft. The
//        image is used only for this request and is never stored to disk, DB,
//        Supabase or anywhere else.
//
// DISABLED (lib/nutrition-ai.ts → NUTRITION_AI_ENABLED). The app is public and has
// no sign-in, so there is a deliberate second lock: even with the switch on, a
// POST without a verified owner token is rejected before any upstream call — an
// env change alone can never open a paid, anonymous endpoint. Only the QA mock
// (no network, no cost) skips the check. See docs/PUBLIC_ACCESS.md.
//
// The secret AI key lives only on the server (see lib/nutrition-ai.ts); it is
// never sent to the client. The body is always the `PhotoAnalyzeResponse`
// discriminated union so the browser reads `ok` + Hebrew copy uniformly.

import {
  analyzePhoto,
  isNutritionAiConfigured,
  isNutritionAiMock,
} from "@/lib/nutrition-ai";
import { verifyOwnerRequest } from "@/lib/server/owner-auth";
import {
  ACCEPTED_PHOTO_MIME,
  ERROR_COPY_HE,
  MAX_PHOTO_BYTES,
  type PhotoAnalyzeResponse,
  type PhotoCapability,
  type PhotoErrorCode,
} from "@/lib/nutrition-photo";

// Reads env + does network I/O — never prerender or cache it.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function errorBody(error: PhotoErrorCode): PhotoAnalyzeResponse {
  return { ok: false, error, messageHe: ERROR_COPY_HE[error] };
}

const NO_STORE = { "Cache-Control": "no-store" };

function reply(body: PhotoAnalyzeResponse | PhotoCapability, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export async function GET(): Promise<Response> {
  const body: PhotoCapability = { enabled: isNutritionAiConfigured() };
  return reply(body);
}

export async function POST(request: Request): Promise<Response> {
  if (!isNutritionAiConfigured()) {
    return reply(errorBody("disabled"), 403);
  }

  if (!isNutritionAiMock()) {
    const verdict = await verifyOwnerRequest(request);
    if (verdict === "unauthenticated") return reply(errorBody("unauthorized"), 401);
    if (verdict === "forbidden") return reply(errorBody("unauthorized"), 403);
    if (verdict === "unavailable") return reply(errorBody("ai_unavailable"), 503);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reply(errorBody("bad_type"), 400);
  }

  const image = form.get("image");
  if (!(image instanceof File)) {
    return reply(errorBody("bad_type"), 400);
  }

  const mime = (image.type || "").toLowerCase();
  if (!ACCEPTED_PHOTO_MIME.includes(mime as (typeof ACCEPTED_PHOTO_MIME)[number])) {
    return reply(errorBody("bad_type"), 400);
  }
  if (image.size <= 0 || image.size > MAX_PHOTO_BYTES) {
    return reply(errorBody("too_large"), 413);
  }

  const mealTypeHint = form.get("mealTypeHint");
  const hint = typeof mealTypeHint === "string" ? mealTypeHint : undefined;

  let base64: string;
  try {
    const buffer = Buffer.from(await image.arrayBuffer());
    base64 = buffer.toString("base64");
  } catch {
    return reply(errorBody("server_error"), 500);
  }

  const result = await analyzePhoto({ base64, mimeType: mime, mealTypeHint: hint });
  return reply(result);
}
