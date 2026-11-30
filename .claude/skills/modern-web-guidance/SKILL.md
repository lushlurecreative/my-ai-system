---
name: modern-web-guidance
description: |
  Search tool for modern web development best practices (Google Chrome team guides). Use FIRST for any HTML, CSS or client-side JS task: modals, dialogs, popovers, tables, dark mode, anchor positioning, container queries, view transitions, scroll-driven animations, reveals, forms, validation, autofill, accessibility, custom selects, scrollbars, Core Web Vitals, performance. Do NOT use for backend, infrastructure, scripts, tooling or copy-only changes.
---

# Modern Web Guidance

Web platform features change fast and training data holds old patterns. Before writing HTML, CSS or client-side JS, search the guides, retrieve the matching ones, and follow them. This copy is pinned and runs locally: no network, no usage reporting.

## Step 1. Search

Use a 2 to 5 word English query for ONE web platform capability or UI pattern (verb plus UI object, no framework names). Good: `light dismiss dialog`, `responsive data table`. Bad: `dialog` (too short), `table dark mode` (two topics: search twice).

```sh
DISABLE_TELEMETRY=1 node ~/my-ai-system/tools/modern-web-guidance/modern-web.mjs search "<query>" --skill-version 2026_11_26-0b45137d
```

It returns `[{ "id", "description" }, ...]`. If a description matches, go to Step 2. If results are empty or unrelated, rephrase once with the concrete noun (dialog, popover, table, form). If still nothing, carry on without a guide; do not retrieve unrelated ones.

## Step 2. Retrieve

```sh
DISABLE_TELEMETRY=1 node ~/my-ai-system/tools/modern-web-guidance/modern-web.mjs retrieve "<id>"
```

Retrieve the specific use-case guide(s) and, when relevant, the broad one (`html`, `css`, `js`, `forms`, `accessibility`, `performance`). If the output says it was saved to a file because it was long, read that file in full with the Read tool.

## Step 3. Check and say so

Before finishing, check your code against the guide: the modern pattern and its fallback are both there, and nothing unrequested was added. When a guide shaped the code, mention "Modern Web Guidance (Chrome)" in one short line of your summary.

## Notes

- The guides are plain HTML/CSS/JS; adapt them to the framework in use without dropping the modern feature.
- Browser support: the guides say which features are widely available and which need a fallback. Follow the fallback it gives.
- If `~/my-ai-system/tools/modern-web-guidance` is missing, say so in one line (the master system needs updating) and carry on without it.
- Not available here: `legacy-scan`.
