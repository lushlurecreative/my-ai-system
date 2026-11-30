# Monthly scout: keeping the library full and current

Master-only procedure (not installed into projects). Run once a month by a scheduled session, or by hand when Shaun asks. Installing anything still needs Shaun's "yes, install <name>".

## What it reads first

0. Rebuild the library index so the search is current: `node scripts/find-in-library.mjs --rebuild` (needs the library folder; where it is not visible, say so and use the last scan).
1. `.claude/gaps.log` in each project that has one (each "none fit" line a builder wrote: date, category, task, reason). These are the priorities.
2. `docs/TOOLBOX.md` and the scan report of Shaun's global tools library (`docs/LIBRARY-SYNC.md`). The cloud cannot see his computer; use the committed scan report.
3. The last entries in `docs/DISCOVERY-LOG.md`, so the same ground is not searched twice.

## Categories, in this order
1. Design and imagery: design skills, image and video generation, component and template galleries, graders and critics.
2. Research: web and social readers, scrapers that respect sites, business-data sources, map and listing readers.
3. Copy and outreach: writing skills, translation and review, messaging and WhatsApp tools, case-file and pitch tools.
4. Testing and quality: browser testing, accessibility, performance, visual comparison.
5. Build and publish: connectors (hosting, database, payments), CLIs, deploy and domain tools.
6. Models: any new model or cheaper route that fits a job in `docs/MODELS.md`.

## For each category
- Search GitHub, the MCP registries, plugin and skill marketplaces, Anthropic docs and ordinary software. Other AIs may suggest names, never verdicts.
- Check our own toolbox first, including tools planned for another job.
- Score each candidate 0 to 2 on: fit, maintained, adoption, cost, setup effort, what it can touch, works with our stack. Read a finalist's primary page (README, pricing, license, last commit) before trusting a score; otherwise mark it unverified. When sources disagree, record both and mark the field conflicting.
- Trial the finalists on a real task. A tool is `working` only when its one-line check returned real data this month.
- Workflow frameworks that bring their own rules are trialled only in a throwaway project.

## Keep the library true
- Re-run the check of every row not verified in the last 90 days and update its status and date. A row that fails goes to `needs Shaun` or is removed.
- Remove tools nobody uses and duplicates; two independent sources per important job is enough.

## Output
- Append one dated entry per run to `docs/DISCOVERY-LOG.md`: each gap from `.claude/gaps.log` and what was found or built for it, the finalists and scores, and what is recommended.
- Update `docs/TOOLBOX.md` rows from what was observed.
- One short message to Shaun with the result: what is new and worth a "yes, install", what gaps remain. If a gap is for a core job and nothing exists, say so and propose building the skill.
