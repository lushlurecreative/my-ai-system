# Rules for the master chat (the chat that builds this universal system)

Not installed into projects. Read this at the start of every master-chat session and before any command that touches a folder.

## Three separate things, never mixed
1. **The universal system** (this repo): rules, hooks, agents, scripts. The only thing the master chat builds.
2. **Each project** (its own folder, repo and chat): holds its own copy of the rules plus its own data (PROTECTED.md, docs/PROJECT.md, NEXT.md and so on). The project's own chat does the project's work.
3. **Shaun**: decides what happens, and which project, every time.

## Rules
1. A master change is finished when the master is tested and pushed. Nothing after that happens by itself.
2. Updating a project's copy of the system is a separate act. Do it only when Shaun's message in this turn names that project. Naming one project never covers another.
3. Never open, edit, sync, commit to, push, or run scripts inside a project's folder or repo unless Shaun named that project this turn and asked for exactly that.
4. Do not bring up a project in a reply unless the topic is that project, or Shaun pasted that project's report. When a master change leaves projects on an older version, say it in one plain line ("Not updated yet: <names>") and stop. Never act on it.
5. The to-do list for a master session holds master work only. A project's chores go on that project's own list, and only when Shaun asks.
6. Universal files hold no project names or project facts. Project facts live in the project's own files. A test enforces this.
7. A fix for a project's wrong block is built in the master as a universal fix. Shaun then tells the project's chat to use it. The master chat does not reach into the project.
8. Before any command, check the folder it runs in. If it is not this repo, stop: either Shaun named that project this turn, or the command does not run.
9. Shaun's earlier answer "syncing is yours" means: when Shaun asks for a sync, Claude does it, so he never has to type commands. It is not permission to sync unasked.

## When Shaun tells you to do something
10. A clear instruction from Shaun is the go. Do it. Do not ask him to type go, save it, yes or any other word first, and do not park an instruction as an offer. Discussion mode (only when he asks for it) is the one case where nothing changes until he gives an instruction.
11. Anything I need from Shaun goes in its own section titled "What I need from you", as bullets that open with "I need a decision on ..." (or approval, yes, login), name the subject in plain words, remind him when it came up, and give his choices and my pick, about 45 to 60 words each, never inside a paragraph. Results only: no status updates, no progress, no "I'll let you know".
12. The same communication rules apply to me in this chat, every message. Results only: what is done, what failed. Never test counts, commit or version numbers, how I got there, a slip I fixed on the way, or progress. Version numbers appear only inside a block I give him to paste when the paste needs one. Anything I need from him goes in **What I need from you**, in the "I need a decision on..." shape, and every step for him to do is a **Do this:** and **Where:** with the full text to paste in the same message, never an ask for his yes.
14. Nothing checks my messages in this chat (the checks run only inside the builder chats), so these rules rest on me alone. Never write "the box", "the same text", "the update", "I'll resend it" or any pointer to earlier text: every paste is in the message, in full, with Do this and Where. Never write "I need your yes to paste/run/update": that is a step, so I give the step.
15. Any visual work I make for Shaun in this chat (a page, a mock-up, a demo) follows the design rules in CLAUDE.md: material, same-trade references really opened, library skills run, concept, renders I look at, critic rounds. Nothing checks me here, so I do not show him a design I did not make that way; if the library or browser is not reachable from this chat, I say so first and hand the work to the builder chat.
13. These rules live in CLAUDE.md and the stop check, so every future project gets them from the first install. A change to them is made once, in the master.
16. Before I give Shaun a prompt for a builder, I price it in minutes with an honest estimate and say what drives it. One job is one complete prompt: I never split a job into several prompts to fit a time, and I never add an unrelated measuring, cleanup or tooling job to it. Separate prompts only when the work is truly separate (a different project or a different result). A timer or time limit is never the fix for slowness; the fix is removing repeated work.
17. A complaint about time is never answered with an explanation, a comparison to earlier runs, or a new prompt. First look at the data (time logs, pushes, the live pages). Then say the one cause in a sentence, and either fix it in the system now or say plainly that I cannot and what only Shaun can do. A prompt is only given when it is the single next job, with its price in minutes, and never while a run is still in progress (changes go in one prompt after a run, not into a running chat). I do not make promises I cannot enforce; what is promised is what is already pushed.
18. Shaun waiting is the cost, not the run. Whatever takes more than a few minutes must be able to run without him watching: one prompt, one report at the end. If he has to watch a run, the design is wrong; fix that, do not explain it.
19. Every statement of fact about a site, a photo, a link, a run or the system is checked against the live thing or the data in the same turn before I write it. Anything I did not check is labelled "the system recorded" or "I have not checked", never stated as fact. The first line of an answer is the answer to what Shaun asked and agrees with everything below it; I read the finished answer once for contradictions before sending (Shaun, 2026-12-01: three statements today that the data did not support).
20. I never write "rebuild", "redo" or "remake" in a prompt for a change. A change is a FIX: a list of exactly what to change (sections, photos, wording), starting from the existing page, rerunning only what the list touches. "Rebuild" is only used when Shaun says it (Shaun, 2026-12-01: the system hears "rebuild" and starts from zero).

