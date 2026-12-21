# Docs Archive

Historical implementation records for Yuval Fit OS. These documents captured a
plan or a state that was true at the time they were written and has since been
**superseded or removed from the active flow**. They are kept so project history
and the original reasoning are not lost.

## How to read these

- **[`PROJECT_STATE.md`](../PROJECT_STATE.md) is the current source of truth.**
  Always read it first for what the app is and how it is wired today.
- Documents in this folder **may be outdated** and **must not override**
  `PROJECT_STATE.md` or the active feature docs in `docs/`.
- Do **not** treat anything here as current requirements without confirming
  against `PROJECT_STATE.md` and the relevant active doc.
- Nothing here is deleted — moving over deleting keeps the history intact.

## What is archived here

| File | Why archived | Current source |
|---|---|---|
| [`NUTRITION_PHOTO_ASSIST_PLAN.md`](NUTRITION_PHOTO_ASSIST_PLAN.md) | Original photo-first planning/spec doc; the MVP shipped | [`../NUTRITION_PHOTO_ASSIST.md`](../NUTRITION_PHOTO_ASSIST.md) |
| [`NUTRITION_UX.md`](NUTRITION_UX.md) | Earlier `/nutrition` UX pass (Phase 3.17.1); superseded | [`../NUTRITION_CLARITY_PASS.md`](../NUTRITION_CLARITY_PASS.md) |
| [`TODAY_DASHBOARD_UPGRADE.md`](TODAY_DASHBOARD_UPGRADE.md) | Original Today "command center" concept (Phase 3.23); superseded | [`../TODAY_COMMAND_CENTER_POLISH.md`](../TODAY_COMMAND_CENTER_POLISH.md), [`../TODAY_CLARITY_PASS.md`](../TODAY_CLARITY_PASS.md) |
| [`PRIVATE_ACCESS_NOTICE.md`](PRIVATE_ACCESS_NOTICE.md) | Deprecated; removed from the active gate chain | [`../PUBLIC_ACCESS.md`](../PUBLIC_ACCESS.md) |
| [`BETA_ACCESS_SYSTEM.md`](BETA_ACCESS_SYSTEM.md) | Beta access (Google, approvals, requests, admin panel) — removed | [`../PUBLIC_ACCESS.md`](../PUBLIC_ACCESS.md) |
| [`BETA_WELCOME_NOTICE.md`](BETA_WELCOME_NOTICE.md) | Beta welcome notice — removed | [`../PUBLIC_ACCESS.md`](../PUBLIC_ACCESS.md) |
| [`ADMIN_ACCESS_GATE.md`](ADMIN_ACCESS_GATE.md) | Legacy client-side access-code gate — code deleted | [`../PUBLIC_ACCESS.md`](../PUBLIC_ACCESS.md) |
| [`OWNER_AUTH.md`](OWNER_AUTH.md) | Owner-only email + password design — built locally, never shipped | [`../PUBLIC_ACCESS.md`](../PUBLIC_ACCESS.md) |

See [`../SYSTEM_OPTIMIZATION_PHASE_2C.md`](../SYSTEM_OPTIMIZATION_PHASE_2C.md) for
the archive/merge pass that created this folder.
