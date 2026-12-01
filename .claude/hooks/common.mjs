import { execFileSync } from 'node:child_process'; import { lists } from './protected-list.mjs'; import fs from 'node:fs'; import crypto from 'node:crypto'; import os from 'node:os'; import path from 'node:path';
export const deny = (reason) => ({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } });
export function rel(root, p) { p = String(p || ''); if (path.isAbsolute(p)) p = path.relative(root, p); return p.replace(/^\.\//, ''); }
export function readTask(root) {
  let t = ''; try { t = fs.readFileSync(path.join(root, 'docs/TASK.md'), 'utf8'); } catch { return { status: 'NONE', type: 'BUILD', allowed: [], tools: null, evidence: 0, verdict: '', doneTotal: 0, doneTicked: 0, ledgerTotal: 0, ledgerTicked: 0 }; }
  const status = ((t.match(/^Status:\s*(\w+)/m) || [])[1] || 'NONE').toUpperCase();
  const sect = (name) => { const m = t.match(new RegExp(`^${name}:\\s*\\n((?:[ \\t]*-.*\\n?)*)`, 'm')); return m ? m[1].split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter((l) => l && !l.startsWith('(')) : []; };
  const type = ((t.match(/^Type:\s*(\w+)/m) || [])[1] || 'BUILD').toUpperCase();
  // tools === null means the "Tools needed:" list is missing or still the template placeholder; ['none'] means the task needs no tool beyond the built-ins.
  const hasTools = /^Tools needed:/m.test(t); const toolLines = sect('Tools needed').map((l) => l.split(/\s*[:(]/)[0].trim()).filter(Boolean);
  // Checkbox sections: a line counts as ticked only when it starts with [x].
  const boxes = (name) => { const l = sect(name); return { total: l.length, ticked: l.filter((x) => /^\[x\]/i.test(x)).length }; };
  const dm = boxes('Done means'); const sl = boxes('Scope ledger');
  return { status, type, doneTotal: dm.total, doneTicked: dm.ticked, ledgerTotal: sl.total, ledgerTicked: sl.ticked, allowed: sect('Allowed paths'), tools: hasTools && toolLines.length ? toolLines : null, evidence: sect('Evidence').length, verdict: (sect('Reviewer verdict')[0] || '') };
}
// docs/TOOLBOX.md rows: | Job | Tool | Status | Check | Last verified |  ->  { 'tool name (lowercase)': 'working' | 'known' | ... }
export function readToolbox(root) {
  let t = ''; try { t = fs.readFileSync(path.join(root, 'docs/TOOLBOX.md'), 'utf8'); } catch { return {}; }
  const out = {};
  for (const line of t.split('\n')) {
    if (!/^\s*\|/.test(line) || /^\s*\|[\s:|-]+\|?\s*$/.test(line)) continue;
    const c = line.split('|').slice(1, -1).map((x) => x.trim()); if (c.length < 5 || /^job$/i.test(c[0])) continue;
    const st = (c[2].toLowerCase().match(/needs shaun|working|connected|installed|known/) || ['unknown'])[0];
    out[c[1].toLowerCase()] = st;
  }
  return out;
}
// Installs Shaun approved by typing "yes, install X" in chat (written by approve.mjs, which only the harness runs on his messages).
export function readApprovals(root) {
  try { const a = JSON.parse(fs.readFileSync(path.join(root, '.claude/approvals.json'), 'utf8')); const now = Date.now(); return (Array.isArray(a) ? a : []).filter((x) => x && x.name && !String(x.name).startsWith('__') && now - Number(x.ts) < 24 * 3600 * 1000).map((x) => String(x.name).toLowerCase()); } catch { return []; }
}
// Shaun's "go" (written by approve.mjs from his own chat message). A specific pick opens one task; it never expires, and it is used up when the task opens. Stored as name "__go__" so it never counts as an install approval.
export function readGo(root) { try { const a = JSON.parse(fs.readFileSync(path.join(root, '.claude/approvals.json'), 'utf8')); const now = Date.now(); return (Array.isArray(a) ? a : []).filter((x) => x && x.name === '__go__'); } catch { return []; } }
// A standing go ("do it", "yes", "go", "all of them"): approves everything Shaun named or that was listed in the message he answered. Not used up by opening a task; it never lapses by time: it ends when Shaun says stop. Stored as "__goall__".
export function readGoAll(root) { try { const a = JSON.parse(fs.readFileSync(path.join(root, '.claude/approvals.json'), 'utf8')); const now = Date.now(); return (Array.isArray(a) ? a : []).filter((x) => x && x.name === '__goall__'); } catch { return []; } }
// The task card is the approval for protected files and areas. It counts only while it is ACTIVE (a commit or push may also use a DONE card), and only when the card names the protected file (or the protected entry) explicitly under Allowed paths; a broad pattern such as src/** does not count.
export function cardCovers(root, values, statuses = ['ACTIVE']) { const t = readTask(root); if (!statuses.includes(t.status)) return false; const low = values.map((v) => String(v).toLowerCase()); return (t.allowed || []).some((a) => low.includes(String(a).toLowerCase())); }
export function taskCardText(root) { let t = ''; try { t = fs.readFileSync(path.join(root, 'docs/TASK.md'), 'utf8'); } catch { return ''; } return t.split(/^Evidence:/m)[0]; }
export const taskTitle = (root) => { const m = taskCardText(root).match(/^Task:\s*\n\s*-\s*(.+)$/m); return (m ? m[1] : '(untitled)').replace(/[\t\n]/g, ' ').slice(0, 120); };
// Identity of the current task card: its title, type and Done means lines (ticks ignored). A new card gets a new identity, so per-task counts (reviews) start again; ticking boxes or adding evidence does not change it.
export function cardId(root) { const t = taskCardText(root); const dm = (t.match(/^Done means:\s*\n((?:[ \t]*-.*\n?)*)/m) || [, ''])[1].split('\n').map((l) => l.replace(/^\s*-\s*(\[[ xX]\]\s*)?/, '').trim()).filter(Boolean).join('|'); const ty = (t.match(/^Type:\s*(\w+)/m) || [])[1] || 'BUILD'; return crypto.createHash('sha1').update(`${taskTitle(root)}\n${ty}\n${dm}`).digest('hex').slice(0, 10); }
// Decisions made before starting (Shaun, 2026-11-30). The card names the model with a reason and, for skills, plugins/MCPs and connectors/helpers, either what will be used or "none fit: <why>". A hook checks the card at the first edit outside docs/ and, at DONE, that what was chosen was really used. "none fit" is logged in .claude/gaps.log for the monthly scout (docs/SCOUT.md).
export function readConsidered(root) {
  const t = taskCardText(root); const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim();
  const modelHead = (t.match(/^Model[^\n:]*:[ \t]*([^\n]*)$/m) || [])[1] || ''; const modelNext = (t.match(/^Model[^\n:]*:[^\n]*\n((?:[ \t]*-.*\n?)*)/m) || [])[1] || '';
  const block = (t.match(/^Considered[^\n:]*:[ \t]*\n((?:[ \t]*-.*\n?)*)/m) || [])[1] || '';
  const lines = block.split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean);
  const get = (re) => { const l = lines.find((x) => re.test(x)); return l ? clean(l.replace(/^[^:]*:\s*/, '')) : null; };
  return { model: clean(modelHead + ' ' + String(modelNext).replace(/^\s*-\s*/, '')), hasBlock: lines.length > 0, skills: get(/^skills?\b/i), tools: get(/^(?:plugins?|mcps?|tools|extensions?)\b/i), helpers: get(/^(?:connectors?|helpers?|agents?)\b/i), repos: get(/^(?:repos?|repositories|scripts?)\b/i) };
}
// -> { unfilled, none, reason, items: [{ name, notUsed }] }
export function parseChoice(v) {
  if (v === null || v === undefined) return { unfilled: true, none: false, reason: '', items: [] };
  const s = String(v).trim(); if (!s || /^\(/.test(s)) return { unfilled: true, none: false, reason: '', items: [] };
  const m = s.match(/^none(?:\s+fit)?\s*[:\-,]?\s*(.*)$/i); if (m) return { unfilled: false, none: true, reason: m[1].trim(), items: [] };
  const items = s.split(/,(?![^()]*\))/).map((x) => x.trim()).filter(Boolean).map((x) => { const n = x.match(/^(.*?)\s*\(\s*not used\s*:\s*([^)]{8,})\)\s*$/i); return n ? { name: n[1].trim(), notUsed: true } : { name: x.replace(/\s*\([^)]*\)\s*$/, '').trim(), notUsed: false }; });
  return { unfilled: false, none: false, reason: '', items };
}
// Housekeeping files only: notes, rulings and trackers. Any other file under docs/ (copy, pitches, case files, plans) is real work and needs the Considered section.
const HOUSEKEEPING = /^(?:docs\/(?:NEXT|RULINGS|FIXED|ASKS|TOOLBOX|SUBGOALS|PROJECT|DISCOVERY-LOG|TASK)\.md|docs\/notes\/.+)$/;
export function consideredExempt(root, t, force = false) {
  if (system(root).considerRequired === false || process.env.AIS_SKIP_CONSIDERED === '1') return true; // the env switch is for the hook tests only; the builder cannot set a hook's environment
  if (t.type === 'CREATIVE') return false; // marketing, copy, video and images always decide first
  if (force) return false; // media commands: the card must be complete whatever its type
  if (t.type === 'ANALYSIS') return true;
  if (/^Design edit:\s*small/mi.test(taskCardText(root))) return true;
  const al = (t.allowed || []); return al.length > 0 && al.every((g) => HOUSEKEEPING.test(String(g).replace(/^\.\//, '')));
}
const MODEL_NAME = /\b(sonnet|opus|fable|haiku)\b/i;
export function consideredProblem(root, t, force = false) {
  if (consideredExempt(root, t, force)) return null;
  const c = readConsidered(root);
  if (!MODEL_NAME.test(c.model) || /^\(/.test(c.model) || /sonnet\s*\|\s*opus|\(one line\)/i.test(c.model) || c.model.length < 30) return 'docs/TASK.md needs a real "Model:" decision before work starts: name sonnet, opus or fable and say why in a few words (for example "Model: opus, because this changes how pages are judged"). Check docs/MODELS.md. Shaun switches the model with /model; say so in one line if a different one would fit better.';
  if (!c.hasBlock) return 'docs/TASK.md needs a "Considered:" section before work starts. Look through the skills, plugins, MCP servers and connectors that are available (docs/TOOLBOX.md and the global library) and write four lines under "Considered:": "- Skills: <the ones you will use>", "- Plugins and MCPs: <the ones you will use>", "- Connectors and helpers: <the ones you will use>", "- Repos and scripts: <the ones you will use>". Where nothing fits write "none fit: <why, a full sentence>"; that is logged so a fitting one can be found or built.';
  for (const [label, v] of [['Skills', c.skills], ['Plugins and MCPs', c.tools], ['Connectors and helpers', c.helpers], ['Repos and scripts', c.repos]]) {
    const p = parseChoice(v);
    if (p.unfilled) return `The "Considered:" section in docs/TASK.md has no real "${label}" line. Name what you will use, or write "none fit: <why>".`;
    if (p.none && p.reason.length < 15) return `Under "Considered:", "${label}" says none fit but gives no reason. Write "none fit: <a full sentence saying what you looked at and why it does not fit>".`;
  }
  return null;
}
// the "none fit" lines are the library's gaps: one line each in .claude/gaps.log (a hook writes it, once per task and line)
export function logGaps(root, t) {
  try {
    if (consideredExempt(root, t)) return; const c = readConsidered(root); const title = taskTitle(root); const f = path.join(root, '.claude/gaps.log'); let old = ''; try { old = fs.readFileSync(f, 'utf8'); } catch { /* new */ }
    const add = []; for (const [label, v] of [['skills', c.skills], ['plugins-and-mcps', c.tools], ['connectors-and-helpers', c.helpers], ['repos-and-scripts', c.repos]]) { const p = parseChoice(v); if (p.none) { const line = `${new Date().toISOString().slice(0, 10)}\t${label}\t${title}\t${p.reason}`; if (!old.includes(`\t${label}\t${title}\t`)) add.push(line); } }
    if (add.length) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, add.join('\n') + '\n'); }
  } catch { /* a missing log never blocks work */ }
}
// at DONE: whatever the card says it would use must really have been used in the session (the session record is written by the harness, not by the builder)
export function consideredUnused(root, t, transcriptPath) {
  if (!transcriptPath || consideredExempt(root, t)) return null;
  const c = readConsidered(root); const uses = [];
  try { for (const l of transcriptLines(transcriptPath, ['"tool_use"'], 32 * 1024 * 1024)) { try { const d = JSON.parse(l); if (d.type !== 'assistant' || !Array.isArray(d.message?.content)) continue; for (const b of d.message.content) if (b.type === 'tool_use') uses.push({ name: String(b.name || ''), input: JSON.stringify(b.input || {}).toLowerCase() }); } catch { /* skip */ } } } catch { return null; }
  if (!uses.length) return null;
  const norm = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const used = (name, kind) => { const n = norm(name); if (!n) return true; return uses.some((u) => { if (kind === 'skills') return u.name === 'Skill' && norm(u.input).includes(n); if (kind === 'helpers') return (/^(Agent|Task)$/.test(u.name) && norm(u.input).includes(n)) || norm(u.name).includes(n); if (kind === 'repos') return norm(u.input).includes(n) || norm(u.name).includes(n); return norm(u.name).includes(n) || (u.name === 'Bash' && norm(u.input).includes(n)); }); };
  const missing = []; for (const [label, kind, v] of [['Skills', 'skills', c.skills], ['Plugins and MCPs', 'tools', c.tools], ['Connectors and helpers', 'helpers', c.helpers], ['Repos and scripts', 'repos', c.repos]]) { for (const it of parseChoice(v).items) if (!it.notUsed && !used(it.name, kind)) missing.push(`${it.name} (${label.toLowerCase()})`); }
  return missing.length ? `The card says you would use ${missing.slice(0, 5).join(', ')}, but this session never used ${missing.length > 1 ? 'them' : 'it'}. Use ${missing.length > 1 ? 'them' : 'it'} for the work, or change the card to "<name> (not used: <why>)" so the reason is on record.` : null;
}
// Saved work is kept (Shaun, 2026-11-30): a rebuild starts from what is already saved (research, items, photos, references, the page that passed) and reruns only the stage that is wrong. Forcing fresh research or deleting saved work needs "Fresh start: yes, <what is missing or wrong>" on the card.
const FRESH_FLAGS = ['--refresh-research', '--fresh', '--no-reuse', '--no-resume', '--rerun-all', '--from-scratch', '--force-research'];
const SAVED_DIR = /(?:^|\/)(?:dossiers?|materials|refs-cache|designs|passed)(?:\/|$)|PASSED\.json/;
export function freshStartProblem(root, cmd) {
  const sys = system(root); if (sys.freshStartCheck === false) return null;
  const c = quiet(cmd); const flags = (Array.isArray(sys.freshFlags) ? sys.freshFlags : FRESH_FLAGS);
  const flagHit = flags.find((f) => new RegExp(`(?:^|\\s)${String(f).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(c));
  let delHit = null; for (const m of c.matchAll(/(?:^|[;&|(\n]\s*)(?:sudo\s+)?rm\s+((?:-[a-zA-Z]+\s+)*)([^;&|\n]+)/g)) { if (/r/i.test(m[1]) || /\s-[a-zA-Z]*r/i.test(' ' + m[1])) { const tgt = m[2].split(/\s+/).find((x) => SAVED_DIR.test(x) && !/^\/(?:tmp|private\/tmp|var\/tmp|private\/var)/.test(x)); if (tgt) { delHit = tgt; break; } } }
  const what = flagHit ? `the flag ${flagHit}` : delHit ? `deleting saved work (${delHit})` : null; if (!what) return null;
  if (/^Fresh start:\s*yes\b[,:\s-]*\S[^\n]{24,}/mi.test(taskCardText(root))) return null;
  return `Saved work is kept: ${what} would throw away research, photos, references or a page that already exists, and rebuilding from scratch is what makes a business take hours. Rebuild from what is saved and rerun only the stage that is wrong (to keep an old version, move it aside with mv instead of deleting it). If a fresh start is truly needed, say what is missing or wrong on the card with a line "Fresh start: yes, <what is missing or wrong, in a full sentence>" and run it again.`;
}
// The global library (system.json "globalLibrary" or AIS_LIBRARY). Only on Shaun's computer; cloud sessions cannot see it, so the search check is skipped there.
export function libraryDir(root) { const sys = system(root); const p = String(process.env.AIS_LIBRARY || sys.globalLibrary || '').replace(/^~(?=$|\/)/, os.homedir()); if (!p) return null; try { return fs.statSync(p).isDirectory() ? p : null; } catch { return null; } }
// Before the first edit of real work the session record must show the library search ran (scripts/find-in-library.mjs). Skipped when the library is not visible, when the task is exempt, or with no session record.
export function librarySearchProof(root, t, transcriptPath) {
  if (!transcriptPath || consideredExempt(root, t) || system(root).requireLibrarySearch === false || !libraryDir(root)) return null;
  let ran = false, any = false;
  try { for (const l of transcriptLines(transcriptPath, ['"tool_use"'], 32 * 1024 * 1024)) { try { const d = JSON.parse(l); if (d.type !== 'assistant' || !Array.isArray(d.message?.content)) continue; for (const b of d.message.content) if (b.type === 'tool_use') { any = true; if (b.name === 'Bash' && /find-in-library\.mjs/.test(String(b.input?.command || ''))) ran = true; } } catch { /* skip */ } } } catch { return null; }
  if (!any || ran) return null;
  return 'Search the whole library before you start, not only what is loaded in this chat. Run: node ~/my-ai-system/scripts/find-in-library.mjs "<the job in a few keywords>" (add --type skill, agent, plugin or repo to narrow it). Then name what fits in the Considered section of docs/TASK.md, or write "none fit: <why>". If a skill you want is only in the library, ask Shaun "Install <name>? It does <what>." and, after he types "yes, install <name>", run node ~/my-ai-system/scripts/install-library-item.mjs <name>.';
}
// The model this chat is really running, read from the session record (the harness writes it; helpers on other models are ignored).
export function runningModel(transcriptPath) {
  try { const ls = transcriptLines(transcriptPath, ['"model"'], 8 * 1024 * 1024); for (let i = ls.length - 1; i >= 0; i--) { try { const d = JSON.parse(ls[i]); if (d.type !== 'assistant' || d.isSidechain) continue; const n = (String(d.message?.model || '').match(/\b(sonnet|opus|fable|haiku)\b/i) || [])[1]; if (n) return n.toLowerCase(); } catch { /* skip */ } } } catch { /* none */ }
  return null;
}
// The card names a model; the chat must be on it. Only Shaun switches models (/model), so a mismatch is said to him in one line, or the card is changed to what is really running, with the reason.
export function modelProblem(root, t, transcriptPath) {
  if (!transcriptPath || consideredExempt(root, t) || system(root).checkModel === false) return null;
  const want = (readConsidered(root).model.match(MODEL_NAME) || [])[1]; const run = runningModel(transcriptPath);
  if (!want || !run || want.toLowerCase() === run) return null;
  return `The card chooses ${want.toLowerCase()} but this chat is running ${run}. Only Shaun switches models. If ${want.toLowerCase()} is really needed, tell him in one line ("This job needs ${want.toLowerCase()}; please switch with /model ${want.toLowerCase()}.") and stop at that line. If ${run} is enough, change the card's Model line to ${run} and say why in a few words.`;
}
// Did the assistant run the library search since Shaun's last message? (used when he asks "do we have a tool for X?")
export function ranSearchSinceLastUser(transcriptPath) {
  let found = false;
  try { for (const l of transcriptLines(transcriptPath, ['"type":"user"', '"type":"assistant"'], 16 * 1024 * 1024)) { try { const d = JSON.parse(l); if (d.type === 'user' && d.message?.role === 'user') { const c = d.message.content; const txt = typeof c === 'string' ? c : Array.isArray(c) ? c.filter((b) => b.type === 'text').map((b) => b.text).join('') : ''; if (txt.trim()) found = false; } else if (d.type === 'assistant' && Array.isArray(d.message?.content)) { for (const b of d.message.content) if (b.type === 'tool_use' && b.name === 'Bash' && /find-in-library\.mjs/.test(String(b.input?.command || ''))) found = true; } } catch { /* skip */ } } } catch { return true; }
  return found;
}
const ASKS_TOOLS = /\b(?:do|did|does|can|could)\s+(?:we|you|i)\s+(?:have|got|use)\b|\b(?:is|are)\s+there\s+(?:a|an|any)\b|\bwhat\s+(?:skills?|tools?|plugins?|mcps?)\b|\bany\s+(?:skills?|tools?|plugins?)\b/i;
const TOOL_WORDS = /\b(?:skills?|tools?|plugins?|mcps?|connectors?|library|repos?)\b/i;
export function libraryQuestionSkipped(root, userText, transcriptPath) {
  if (!transcriptPath || !ASKS_TOOLS.test(String(userText)) || !TOOL_WORDS.test(String(userText)) || system(root).requireLibrarySearch === false || !libraryDir(root)) return null;
  if (ranSearchSinceLastUser(transcriptPath)) return null;
  return 'Shaun asked whether a skill, tool, plugin or repo exists. Do not answer from what is loaded in this chat. Run node ~/my-ai-system/scripts/find-in-library.mjs "<what he asked about>" and answer from its result (name what exists and whether it is installed, or say nothing fits).';
}
// An ACTIVE card that names the word or file counts as the approval for a connector message about it.
export function cardMentions(root, token, statuses = ['ACTIVE']) { if (!statuses.includes(readTask(root).status)) return false; const esc = String(token).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp(`(?<![A-Za-z0-9])${esc}(?![A-Za-z0-9])`, 'i').test(taskCardText(root)); }
// One append-only line per protected-file edit the task card allowed: time, file, task. Only a hook writes it.
export function logProtectedEdit(root, file) { try { const f = path.join(root, '.claude/protected-edits.log'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, `${new Date().toISOString()}\t${file}\t${taskTitle(root)}\n`); } catch { /* the edit is still allowed by the card */ } }
// Shaun does not hand out a go per task any more: tasks start when Claude writes the card. The gate is available again with requireGo:true in system.json. initiative (default on) makes Claude carry on and fix what it finds.
export const goRequired = (root) => system(root).requireGo === true;
export const initiativeOn = (root) => system(root).initiative !== false;
export function consumeGo(root) { const f = path.join(root, '.claude/approvals.json'); try { const a = JSON.parse(fs.readFileSync(f, 'utf8')); const now = Date.now(); const i = (Array.isArray(a) ? a : []).findIndex((x) => x && x.name === '__go__'); if (i < 0) return; a.splice(i, 1); fs.writeFileSync(f, JSON.stringify(a)); } catch { /* nothing to consume */ } }
// Discussion mode: set only by approve.mjs from Shaun's own chat message; lapses after 24 hours so a forgotten flag cannot switch the stop checks off for long.
export function discussionOn(root) { try { const d = JSON.parse(fs.readFileSync(path.join(root, '.claude/discussion.json'), 'utf8')); return Date.now() - Number(d.ts) < 24 * 3600 * 1000; } catch { return false; } }
// Shell text with only provably inert text removed, so a name that appears only in a commit message or a data heredoc is not mistaken for a file the command writes.
// Removed: the -m message of git commit, git tag or git merge only (never the quoted text after a flag on bash, sh, zsh, python, node, perl, ruby, eval or any other command), and only if it is single-quoted or has no $( or backtick (those can run); a heredoc body only when the heredoc feeds cat or git and is not piped on to a shell or interpreter; fd redirects (2>&1, >/dev/null).
// Never removed: a heredoc body fed to bash, sh, zsh, python, node, perl, ruby (or piped into one), and anything containing $( or a backtick.
const RUNS = /\|\s*(?:sudo\s+)?(?:bash|sh|zsh|dash|ksh|python3?|node|perl|ruby|php|eval|source|xargs|env)\b|\$\(|`/;
export function stripInertHeredocs(text) {
  const lines = String(text || '').split('\n'); const out = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]; const marks = [...line.matchAll(/(?<!<)<<(?!<)-?\s*(['"]?)(\w+)\1/g)];
    out.push(line);
    if (!marks.length) continue;
    const m = marks[0]; const tag = m[2]; const before = line.slice(0, m.index); const after = line.slice(m.index + m[0].length);
    let end = -1; for (let k = i + 1; k < lines.length; k++) if (lines[k].trim() === tag) { end = k; break; }
    if (end < 0) continue;
    const segment = before.split(/&&|\|\||[;|&]/).pop().trim(); const feeder = (segment.split(/\s+/)[0] || '').replace(/^.*\//, '');
    const inert = marks.length === 1 && (feeder === 'cat' || feeder === 'git') && !RUNS.test(after) && !RUNS.test(before);
    if (inert) i = end; // drop the body and the terminator
  }
  return lines.length ? out.join('\n') : '';
}
const GIT_MESSAGE_CMD = /^\s*(?:sudo\s+)?git\s+(?:-C\s+\S+\s+|-c\s+\S+\s+|--[\w-]+(?:=\S+)?\s+)*(?:commit|tag|merge)\b/;
export const quiet = (s) => stripInertHeredocs(String(s || '')).replace(/(\s-[a-zA-Z]*m|\s--message)(\s*=?\s*)("(?:[^"\\]|\\.)*"|'[^']*')/g, (m, flag, sp, body, offset, whole) => (GIT_MESSAGE_CMD.test(whole.slice(0, offset).split(/&&|\|\||[;|&\n]/).pop()) && (body[0] === "'" || !/\$\(|`/.test(body))) ? `${flag}${sp}""` : m).replace(/\d*>&\d*|&?>>?\s*\/dev\/null/g, ' ');
const verNum = (v) => String(v || '').trim().split(/[-.]/).map(Number);
export const verNewer = (a, b) => { const x = verNum(a), y = verNum(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; };
export function masterPathOf(root) { let sys = {}; try { sys = JSON.parse(fs.readFileSync(path.join(root, '.claude/system.json'), 'utf8')); } catch {} return String(sys.masterPath || '~/my-ai-system').replace(/^~/, os.homedir()); }
// The master folder must be a real, clean copy of the master repo, outside the project and outside any temp folder. With sync:true it also pulls and then requires the latest commit to equal the remote's; any failure stops the update (nothing falls back to "use what is there").
const TMP_ROOTS = ['/tmp', '/private/tmp', '/var/tmp', '/var/folders', '/private/var/folders'];
const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(String(p)); } };
const within = (child, parent) => child === parent || child.startsWith(parent + path.sep);
const gitIn = (m, args, ms = 20000) => execFileSync('git', ['-C', m, ...args], { timeout: ms, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
export function verifyMaster(project, master, { sync = false } = {}) {
  const no = (reason) => ({ ok: false, reason });
  if (!project) return no('the project folder is not known from the trusted setting');
  const P = real(project), M = real(master);
  if (!fs.existsSync(path.join(M, 'install.sh'))) return no('the master system folder was not found');
  if (M === P) return no('the master folder is the project folder');
  if (within(M, P)) return no('the master folder is inside the project');
  if (within(P, M)) return no('the project is inside the master folder');
  if ([os.tmpdir(), ...TMP_ROOTS].some((t) => within(M, real(t)))) return no('the master folder is in a temporary folder');
  try { if (real(gitIn(M, ['rev-parse', '--show-toplevel'])) !== M) return no('the master folder is not the top of a git copy'); gitIn(M, ['rev-parse', '@{upstream}']); } catch { return no('the master folder is not a proper git copy with a remote'); }
  if (sync) { try { gitIn(M, ['fetch', '-q']); gitIn(M, ['pull', '--ff-only', '-q']); } catch { return no('the master folder could not be brought up to date from its remote'); } }
  try {
    if (sync) {
      const dirty = gitIn(M, ['status', '--porcelain']).split('\n').filter((l) => l.trim() && !/\.DS_Store$/.test(l));
      if (dirty.length) return no('the master folder has local changes');
      if (gitIn(M, ['rev-parse', 'HEAD']) !== gitIn(M, ['rev-parse', '@{upstream}'])) return no('the master folder\'s latest commit does not match its remote');
    }
  } catch { return no('the master folder could not be checked'); }
  return { ok: true, master: M };
}
// Which project the checks apply to. The trusted environment setting comes first (Claude Code sets it to the folder the session started in); without it, the nearest parent of the reported folder that holds the system. A working folder that has drifted into a subfolder (a `cd`) never changes the project, so the protected list, the task card and the allowed paths are always the project's own.
export function projectRoot(reportedCwd) {
  const env = process.env.CLAUDE_PROJECT_DIR;
  if (env) { try { if (fs.statSync(env).isDirectory()) return env; } catch { /* not usable: fall through */ } }
  const start = path.resolve(reportedCwd || process.cwd()); let d = start;
  for (let i = 0; i < 40; i++) { if (fs.existsSync(path.join(d, '.claude/settings.json')) && fs.existsSync(path.join(d, '.claude/hooks'))) return d; const up = path.dirname(d); if (up === d) break; d = up; }
  return start;
}
export function system(root) { try { return JSON.parse(fs.readFileSync(path.join(root, '.claude/system.json'), 'utf8')); } catch { return {}; } }
export const globRe = (g) => new RegExp('^' + g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0002').replace(/\*/g, '[^/]*').replace(/\u0001/g, '(?:.*/)?').replace(/\u0002/g, '.*') + '$', 'i'); // case-insensitive: macOS and Windows file systems treat Claude.md and CLAUDE.md as the same file

// ---- review, time and cost discipline ----
// Files changed in this project and not yet on the remote: uncommitted plus commits ahead. null when git cannot say.
export function changedFiles(root) {
  try {
    const run = (a) => execFileSync('git', ['-C', root, ...a], { timeout: 6000, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    const out = new Set();
    for (const l of run(['status', '--porcelain']).split('\n')) { const f = l.slice(3).trim().replace(/^"|"$/g, '').split(' -> ').pop(); if (f) out.add(f); }
    try { for (const f of run(['diff', '--name-only', '@{upstream}..HEAD']).split('\n')) if (f.trim()) out.add(f.trim()); } catch { /* no upstream */ }
    return [...out];
  } catch { return null; }
}
const RISK_RE = /(^|\/)(auth|login|payment|billing|checkout|secur|secret|entitle|migrations?|rls|\.env)|supabase\/functions|\.sql$/i;
export function highRisk(root, files) {
  let P = { files: [], dbFunctions: [], words: [] }; try { P = lists(root) || P; } catch { /* none */ }
  const list = [...(files || []), ...readTask(root).allowed];
  return list.some((f) => RISK_RE.test(f) || (P.files || []).some((g) => String(f).toLowerCase() === String(g).toLowerCase() || globRe(g).test(f)));
}
// 'none': analysis or docs-only work (checks, no reviewer). 'light': ordinary work (cheaper reviewer). 'full': money, logins, protected files, security (Opus reviewer).
export function reviewNeeded(root) {
  const t = readTask(root); if (system(root).reviewTiers === false) return 'full';
  if (t.type === 'ANALYSIS') return 'none';
  // customer sample sites and their research are checked by the design gate and the page checks; a second reviewer agent on every business only adds minutes (Shaun, 2026-12-01: this is not a rocket launch)
  if (t.type === 'DESIGN' && system(root).designNeedsReviewer !== true && !highRisk(root, [])) return 'none';
  if (t.allowed.length && t.allowed.every((a) => /^docs\//.test(a)) && !highRisk(root, [])) return 'none'; // the card only allows docs, so unrelated uncommitted work elsewhere does not decide the review
  const files = changedFiles(root);
  if (files && files.length && files.every((f) => /^docs\//.test(f) || /\.md$/i.test(f))) return 'none';
  return highRisk(root, files) ? 'full' : 'light';
}
export const verdictOk = (root, t) => (reviewNeeded(root) === 'none' ? true : /PASS/i.test(t.verdict));
// Task clock: active minutes on the current task (gaps over 10 minutes are not counted). Written only by hooks.
const clockFile = (root) => path.join(root, '.claude/task-clock.json');
export function tickClock(root) {
  try {
    const title = taskTitle(root); const now = Date.now(); let c = {}; try { c = JSON.parse(fs.readFileSync(clockFile(root), 'utf8')); } catch { /* new */ }
    if (c.title !== title) c = { title, active: 0, last: now, warned: false, recorded: false };
    else { c.active += Math.min(now - (c.last || now), 10 * 60 * 1000); c.last = now; }
    fs.writeFileSync(clockFile(root), JSON.stringify(c)); return c;
  } catch { return null; }
}
export const readClock = (root) => { try { return JSON.parse(fs.readFileSync(clockFile(root), 'utf8')); } catch { return null; } };
export const writeClock = (root, c) => { try { fs.writeFileSync(clockFile(root), JSON.stringify(c)); } catch { /* ignore */ } };
export function resetClock(root) { const c = readClock(root); if (c) writeClock(root, { ...c, active: 0, last: Date.now(), warned: false }); }

// Session records can reach gigabytes (screenshots make single lines megabytes long). Work on raw bytes in chunks: find line ends and needles natively and decode only the lines that match.
export function transcriptLines(tp, needles = [], tailBytes = Infinity) {
  const out = []; let fd = null; const nb = needles.map((n) => Buffer.from(n, 'utf8'));
  try {
    fd = fs.openSync(tp, 'r'); const size = fs.fstatSync(fd).size; let pos = Number.isFinite(tailBytes) ? Math.max(0, size - tailBytes) : 0; let skipFirst = pos > 0;
    const CH = 16 * 1024 * 1024; const buf = Buffer.alloc(CH); let carry = []; let carryLen = 0;
    const take = (lineBuf) => { if (skipFirst) { skipFirst = false; return; } if (!lineBuf.length) return; if (!nb.length || nb.some((n) => lineBuf.indexOf(n) !== -1)) out.push(lineBuf.toString('utf8')); };
    while (pos < size) {
      const n = fs.readSync(fd, buf, 0, Math.min(CH, size - pos), pos); if (n <= 0) break; pos += n;
      const chunk = buf.subarray(0, n); let start = 0;
      for (;;) {
        const nl = chunk.indexOf(10, start);
        if (nl === -1) { if (start < n) { carry.push(Buffer.from(chunk.subarray(start, n))); carryLen += n - start; } break; }
        const piece = chunk.subarray(start, nl); take(carry.length ? Buffer.concat([...carry, piece], carryLen + piece.length) : piece); carry = []; carryLen = 0; start = nl + 1;
      }
    }
    if (carry.length) take(Buffer.concat(carry, carryLen));
  } catch { /* unreadable: return what was read */ } finally { if (fd !== null) try { fs.closeSync(fd); } catch { /* ignore */ } }
  return out;
}
