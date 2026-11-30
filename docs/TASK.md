# Current task

Status: NONE
(Status is one of: NONE | ACTIVE | DONE | BLOCKED. One task lives here at a time.)

Type: BUILD
(BUILD changes the project. ANALYSIS only looks and reports; it may change nothing outside docs/. CREATIVE is marketing, copy, pitches, video, images or audio: it always needs the Considered section. DESIGN (follow docs/design/RULES.md) is anything that decides how a page, site or screen looks; it needs the extra lines Design:, Trade:, Site:, Rulings applied: and follows the Design work rules in CLAUDE.md.)

Task:
- (one sentence: what Shaun asked for)

Questions asked before starting (and Shaun's answers):
- (ask the 1-3 questions that change the work; wait; then set Status: ACTIVE)

Allowed paths:
- (files or folders this task may touch, e.g. src/pages/Home.tsx or src/components/pricing/**)

Tools needed:
- none
(Replace "none" with each tool the task needs, named as in docs/TOOLBOX.md. Each must be "working" there.)

Model (advice; Shaun switches with /model; see docs/MODELS.md):
- (sonnet, opus or fable, because <why, in a few words>. A hook needs a real choice and a reason before the first edit.)

Considered (decide before starting: run node ~/my-ai-system/scripts/find-in-library.mjs "<job keywords>" to search the whole library, then look through skills, plugins, MCP servers, connectors, helpers, repos and scripts; docs/TOOLBOX.md too):
- Skills: (the skills you will use, or "none fit: <why, a full sentence>")
- Plugins and MCPs: (the ones you will use, or "none fit: <why>")
- Connectors and helpers: (the ones you will use, or "none fit: <why>")
- Repos and scripts: (the repos, scripts or library items you will use, or "none fit: <why>")
(A hook checks this section before the first edit outside docs/, and at DONE it checks that what you named was really used. "(not used: <why>)" after a name records a change of plan. "none fit" is logged for the monthly scout.)

Done means:
- (checkable statements, one per line, written as "[ ] statement". Tick as "[x] statement" only after verifying it, with its evidence in the Evidence section. Done cannot be claimed while any line is unticked.)

Scope ledger (required for ANALYSIS tasks):
- (every page, file or area in scope, one per line as "[ ] item". Tick "[x] item" when covered, or "[x] item, out of scope: reason". Done cannot be claimed while any line is open.)

Evidence:
- (filled only when done: test output, screenshot path, live URL checked and what it showed)

Reviewer verdict:
- (PASS or FAIL, date, one line of reason; written after the reviewer agent runs)

Found but not touched (copied to NEXT.md):
- (anything noticed outside the task)
