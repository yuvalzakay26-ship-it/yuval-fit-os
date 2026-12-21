import { test, expect } from "@playwright/test";

// The AI nutrition endpoint is DISABLED BY DEFAULT. This runs on :3940, which has
// a (dummy) API key but NOT the explicit NUTRITION_AI_ENABLED=1 switch — so a key
// alone must never activate the feature, for the UI or for direct API requests.

test("a key alone does not enable the AI endpoint", async ({ request }) => {
  const capability = await request.get("/api/nutrition/analyze-photo");
  expect(await capability.json()).toEqual({ enabled: false });

  const res = await request.post("/api/nutrition/analyze-photo", {
    multipart: {
      image: {
        name: "plate.jpg",
        mimeType: "image/jpeg",
        buffer: Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
      },
    },
  });
  expect(res.status()).toBe(403);
  const body = await res.json();
  expect(body.ok).toBe(false);
  expect(body.error).toBe("disabled");
});
