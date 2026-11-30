# modern-web-guidance (vendored, pinned)

Source: https://github.com/GoogleChrome/modern-web-guidance (npm package `modern-web-guidance`), published by the Google Chrome team. Licence: Apache-2.0 (see LICENSE and THIRD_PARTY_NOTICES). Homepage: https://developer.chrome.com/docs/modern-web-guidance

Pinned version: npm 1.0.3, skill version 2026_11_26-0b45137d. Reviewed 2026-11-30 (no install scripts, no background jobs, the only outbound call is its own usage telemetry).

Changes made here (Apache-2.0 section 4):
- Usage telemetry (search text, guide ids, OS, agent name sent to Google) is OFF unless ENABLE_TELEMETRY=1 is set; the stock tool turns it on unless DISABLE_TELEMETRY=1 is set.
- Removed `legacy-scan.mjs` and the source map (not used here). The `legacy-scan` command will therefore fail.
- No auto-update: this copy changes only when someone replaces it on purpose. To update: download the new npm version into an empty folder, read what changed, run the tests, replace this folder, change the version above.

Used through .claude/skills/modern-web-guidance/SKILL.md, which runs this copy directly (no npx, no network).
