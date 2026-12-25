// e2e runner: build once, then run Playwright against that production build
// (three read-only `next start` servers — see playwright.config.ts).
//
// The build uses a DUMMY Supabase config, overriding any .env.local, so tests can
// never reach a real project and public-access.spec can prove the app opens with
// no auth and makes no Supabase request even when the variables are present.
import { spawnSync } from "node:child_process";

function run(command, args, env) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: { ...process.env, ...env },
    shell: true,
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const DUMMY_SUPABASE = {
  NEXT_PUBLIC_SUPABASE_URL: "https://e2e-dummy.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "e2e-dummy-anon-key",
};

run("next", ["build"], DUMMY_SUPABASE);
run("node", ["scripts/sw-build.mjs"]);
run("playwright", ["test", ...process.argv.slice(2)], DUMMY_SUPABASE);
