#!/usr/bin/env node
// PreToolUse: one task at a time, enforced. Decisions are DENY (in auto mode an "ask" is answered by the machine). Fails open on crash.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { lists, SELF, SELF_DIRS } from './protected-list.mjs';
import { isOverridden, unlockHint } from './override.mjs';
import { designGate } from './design-gate.mjs';
import { freshStartProblem, consideredProblem, logGaps, librarySearchProof, modelProblem, deny, rel, readTask, readToolbox, readApprovals, readGo, readGoAll, consumeGo, cardCovers, logProtectedEdit, goRequired, system, globRe, discussionOn, verdictOk, tickClock, taskCardText, quiet, stripInertHeredocs, masterPathOf, projectRoot } from './common.mjs';
const REPORT_FILE = /(report|evidence|validation|diagnos|audit|acceptance|summary|findings|export|analysis)/i;
const ALWAYS_OK = [/^docs\/(TASK|NEXT|PROJECT|TOOLBOX|SUBGOALS|RULINGS|FIXED|ASKS)\.md$/, /^docs\/notes\//, /^docs\/design\//];
// A shortcut (symlink) in the project can point at a protected file, a system file or a folder outside the project. The check runs on the path as given AND on where it really lands; either one failing refuses the edit.
const realOf = (p) => { try { return fs.realpathSync.native(p); } catch { try { return path.join(fs.realpathSync.native(path.dirname(p)), path.basename(p)); } catch { return null; } } };
let TP = ''; // session record path of the call being checked (set by check())
export function checkEdit(root, filePath) {
  const ctx = {}; let res = checkEditCore(root, filePath, ctx);
  if (!res) { const abs = path.resolve(root, String(filePath || '')); const real = realOf(abs); const rr = realOf(root); if (real && rr && real !== abs) res = checkEditCore(rr, real, ctx); }
  if (!res && ctx.viaCard) logProtectedEdit(root, rel(root, filePath));
  return res;
}
function checkEditCore(root, filePath, ctx) {
  const r = rel(root, filePath);
  if (r.startsWith('..')) {
    // Claude's own memory folder (~/.claude/projects/<project>/memory/...) is where builders keep what Shaun tells them to remember. It is the one place outside the project they may write.
    const abs = path.resolve(root, String(filePath || '')).replace(/\\/g, '/'); const home = os.homedir().replace(/\\/g, '/');
    if (abs.toLowerCase().startsWith((home + '/.claude/projects/').toLowerCase()) && /^[^/]+\/memory\/[^]*$/i.test(abs.slice((home + '/.claude/projects/').length)) && !abs.includes('/../')) return null;
    return deny(`Edits outside the project (${r}) are not allowed.`);
  }
  const am = r.match(/^\.claude\/agents\/([\w-]+)\.md$/); if (am && readApprovals(root).includes('agent:' + am[1].toLowerCase())) return null;
  const rl = r.toLowerCase();
  if (SELF.some((x) => x.toLowerCase() === rl) || SELF_DIRS.some((d) => rl.startsWith(d.toLowerCase()))) return isOverridden(root, r) ? null : deny(`${r} belongs to the system itself. You cannot change it and Shaun does not unlock it in chat. The fix belongs in the master system: tell Shaun in plain English the problem, what you recommend, and give him a ready prompt to paste into his master-system chat. No file names or code terms in your message to him.`);
  const P = lists(root);
  const entries = P.files.filter((f) => rl === f.toLowerCase() || globRe(f).test(r));
  if (entries.length) {
    if (isOverridden(root, r)) return null;
    if (cardCovers(root, [r, ...entries])) ctx.viaCard = true; // the task card is the approval; the normal task checks below still apply
    else return deny(`${r} is PROTECTED (PROTECTED.md). It is open to any task whose card lists it explicitly under Allowed paths. ${unlockHint(root, 'file', entries[0])}`);
  }
  if (/^supabase\/migrations\/.+\.sql$/.test(r) || /migrations\/.+\.sql$/.test(r)) { /* migration content is checked by protected-paths */ }
  if (discussionOn(root) && !(r === 'docs/RULINGS.md' || /^docs\/notes\//.test(r))) return deny(`Discussion mode is on: no files change until Shaun says go (or "task mode"). Give your view in chat. Only docs/RULINGS.md (his decisions) and docs/notes/ can be written now.`);
  if (/^docs\//.test(r) && !/^docs\/(design|notes)\//.test(r) && !ALWAYS_OK.some((x) => x.test(r)) && REPORT_FILE.test(path.basename(r)) && !fs.existsSync(path.resolve(root, r)) && !/^Report:\s*yes/mi.test(taskCardText(root)) && system(root).reportsOnlyWhenAsked !== false) return deny('Do not create a separate report or evidence document. Put the evidence in docs/TASK.md once, at the end. Shaun reads results, not paperwork. Only when he has asked for a report: add the line "Report: yes" to the task card first.');
  if (ALWAYS_OK.some((x) => x.test(r))) return null;
  const t = readTask(root);
  if (t.status !== 'ACTIVE') return deny(`No ACTIVE task in docs/TASK.md (status ${t.status}). Write the task there first (one task, questions, allowed paths, done-means), get Shaun's answers, set Status: ACTIVE, then edit code.`);
  if (t.type === 'ANALYSIS' && !r.startsWith('docs/')) return deny(`This is an ANALYSIS task. Analysis looks and reports; it changes only docs/ (findings go in docs/NEXT.md). ${r} is not in docs/. Record it as a finding instead.`);
  if (t.type !== 'ANALYSIS') { const tb = checkTools(root, t); if (tb) return tb; }
  { const cp = consideredProblem(root, t); if (cp) return deny(cp); logGaps(root, t); const lp = librarySearchProof(root, t, TP); if (lp) return deny(lp); const mp = modelProblem(root, t, TP); if (mp) return deny(mp); }
  if (!t.allowed.some((g) => globRe(g).test(r))) return deny(`${r} is outside this task's Allowed paths. If it needs work, add one line under "Parked ideas" in docs/NEXT.md and continue the task. If it IS part of the task, add the path under "Allowed paths:" in TASK.md and say so to Shaun.`);
  return null;
}
function checkTools(root, t) {
  if (!t.tools) return deny('docs/TASK.md has no "Tools needed:" list. Under it, list each tool this task needs (name as in docs/TOOLBOX.md), or "- none" when the built-ins are enough. Then set Status: ACTIVE again.');
  if (t.tools.length === 1 && /^(none|built-?ins?)$/i.test(t.tools[0])) return null;
  const box = readToolbox(root);
  for (const name of t.tools) {
    const st = box[name.toLowerCase()];
    if (!st) return deny(`Tool "${name}" is not in docs/TOOLBOX.md. Add it there with status "known" and a one-line check that proves it works, or correct the name in TASK.md.`);
    if (st !== 'working') return deny(`Tool "${name}" is ${st}, not working. Do not improvise around it. Tell Shaun in plain words, then either put "set up ${name}" first (his steps spelled out) or switch to a tool that is working and update "Tools needed".`);
  }
  return null;
}
// Adding software: npm/yarn/pnpm/bun add of a package, pip/pipx/uv, brew/apt/cargo/go, claude mcp/plugin add, npx -y, or piping a download into a shell.
const INSTALL = /\b(?:npm\s+(?:install|i|add)\s+(?:-\S+\s+)*[@\w]|yarn\s+add\s|pnpm\s+(?:add|install|i)\s+(?:-\S+\s+)*[@\w]|bun\s+(?:add|install|i)\s+(?:-\S+\s+)*[@\w]|pipx?\s+install\b|pip3\s+install\b|uv\s+(?:pip\s+install|add|tool\s+install)\b|brew\s+install\b|apt(?:-get)?\s+install\b|cargo\s+install\b|go\s+install\b|claude\s+(?:mcp\s+add|plugins?\s+(?:install|add))\b|npx\s+(?:-y|--yes)\b|(?:curl|wget)\b[^|;&]*\|\s*(?:ba|z)?sh\b)/i;
// Installing software. Read the command, take every package it installs, and approve only when each one is exactly on Shaun's approved list (agent approvals never count). A chained, piped, redirected or substituted command is refused whatever it contains, so an approved name can never carry extra packages or a second command.
const VALUE_FLAGS = new Set(['--registry', '--prefix', '-w', '--workspace', '--tag', '--cache', '--userconfig', '--index-url', '-i', '--extra-index-url', '-c', '--constraint', '--target', '-t', '--root', '--python', '-p', '--transport', '-s', '--scope', '-H', '--header', '-e', '--env', '--version', '--git', '--path', '--branch', '--rev', '--tag', '--features']);
const normPkg = (t) => { const x = String(t).replace(/^["']|["']$/g, ''); const m = x.match(/^(@[^/@\s]+\/[^@=<>!~\[\s;]+)/) || x.match(/^([^@=<>!~\[\s;]+)/); return (m ? m[1] : x).toLowerCase(); };
const isLocalPath = (t) => /^(?:\.{1,2}(?:\/|$)|\/|~\/)/.test(t) && !/^[a-z][a-z0-9+.-]*:\/\//i.test(t);
export function installPackages(c) {
  const clean = quiet(String(c || '')); const bare = NOISE(clean);
  if (/(?:&&|\|\||[;|\n`<>]|\$\()/.test(bare)) return { error: 'An install must be a single command by itself, with nothing chained, piped, redirected or substituted next to it. Run the install on its own.' };
  const toks = (clean.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((t) => t.replace(/^["']|["']$/g, ''));
  let k = 0; while (k < toks.length && (/^\w+=\S*$/.test(toks[k]) || toks[k] === 'sudo' || toks[k] === 'time')) k++;
  const mgr = (toks[k] || '').replace(/^.*\//, '').toLowerCase(); let a = toks.slice(k + 1); const pk = [];
  const take = (list, afterDashDash = false) => { for (let n = 0; n < list.length; n++) { const t = list[n]; if (t === '--') { if (afterDashDash) continue; break; } if (t.startsWith('-')) { if (/^(?:-r|--requirement)$/.test(t)) { pk.push(`requirements:${list[n + 1] || ''}`); n++; } else if (VALUE_FLAGS.has(t)) n++; continue; } if (isLocalPath(t) || t === '.') continue; pk.push(normPkg(t)); } };
  if (mgr === 'npx' || mgr === 'bunx') { const first = a.findIndex((t) => !t.startsWith('-')); if (first >= 0) pk.push(normPkg(a[first])); }
  else if (mgr === 'claude') {
    const sub = a.slice(0, 2).join(' ').toLowerCase();
    if (/^mcp add/.test(sub)) { const rest = a.slice(2); const dd = rest.indexOf('--'); const head = dd < 0 ? rest : rest.slice(0, dd); const tail = dd < 0 ? [] : rest.slice(dd + 1); for (let n = 0; n < head.length; n++) { const t = head[n]; if (t.startsWith('-')) { if (VALUE_FLAGS.has(t)) n++; continue; } pk.push(normPkg(t)); break; } const runner = (tail[0] || '').replace(/^.*\//, ''); if (/^(?:npx|bunx|uvx|pnpx)$/.test(runner)) { const f = tail.slice(1).find((t) => !t.startsWith('-')); if (f) pk.push(normPkg(f)); } }
    else if (/^plugins? (?:install|add)/.test(sub)) { for (const t of a.slice(2)) { if (t.startsWith('-')) continue; pk.push(normPkg(t)); } }
  } else {
    const verbAt = a.findIndex((t) => /^(?:install|i|add)$/.test(t)); let rest = verbAt >= 0 ? a.slice(verbAt + 1) : a;
    if (mgr === 'uv' && a[0] === 'pip') rest = a.slice(a.findIndex((t) => t === 'install') + 1); if (mgr === 'uv' && a[0] === 'tool') rest = a.slice(a.findIndex((t) => t === 'install') + 1);
    take(rest);
  }
  return pk.length ? { packages: pk } : { error: 'This install names no package that can be checked against the approved list. Name the package.' };
}
function checkInstall(root, c) {
  if (!INSTALL.test(c)) return null;
  const hint = 'He answers in chat, for example "yes, install <name>" (for several: "yes, install a, b"), and then that command is allowed. Never work around this.';
  const r = installPackages(c); if (r.error) return deny(`${r.error} Installing software needs Shaun's yes. ${hint}`);
  const approved = new Set(readApprovals(root).filter((n) => !n.startsWith('agent:')).map((n) => normPkg(n)));
  const missing = [...new Set(r.packages)].filter((p) => !approved.has(p));
  if (!missing.length) return null;
  return deny(`Installing ${missing.join(', ')} needs Shaun's yes. Tell him in two lines what you want to install and why. ${hint}`);
}
// A task starts only on Shaun's go. approve.mjs records the go from his own chat message; opening a task (Status: ACTIVE) uses it up. Autopilot skips the gate.
export function gateActivation(root, text) {
  if (!/Status:\s*ACTIVE\b/i.test(String(text || '')) || !goRequired(root)) return null;
  if (readTask(root).status === 'ACTIVE' || system(root).autopilot) return null;
  if (readGoAll(root).length) return null; // a standing go covers every task in the batch Shaun approved
  if (readGo(root).length) { consumeGo(root); return null; }
  return deny('A task cannot start yet: Shaun has not said go in chat (sharing information, a quote or a pasted reply is not a go). Name the task in one sentence and stop. When he types go, "option 2", "do it" or "start ...", set Status: ACTIVE.');
}
// Shell commands that write files follow the same rules as edits. Quoted text and heredoc bodies are ignored; a path with a variable or wildcard cannot be checked and is skipped.
const NOISE = (c) => stripInertHeredocs(c).replace(/'[^']*'|"(?:[^"\\]|\\.)*"/g, '""');
const TMP = [os.tmpdir(), '/tmp', '/private/tmp', '/var/tmp', '/var/folders', '/private/var/folders'];
// Where a relative path really lands: after "cd <folder>" (or pushd) the short paths that follow belong to that folder, not to the project root. An unknown folder (a variable, "cd -", a home shortcut) means the relative paths cannot be checked and are skipped.
const INTERPRETER = /^(?:python[0-9.]*|pypy3?|node|nodejs|deno|bun|ruby|irb|perl|php|lua|awk|gawk|mawk|Rscript|tsx|ts-node)$/;
const dropCodeHeredocs = (text) => { // the body of a heredoc fed to an interpreter is that language's code (c=1, a > b), not shell commands
  const lines = String(text || '').split('\n'); const out = [];
  for (let i = 0; i < lines.length; i++) {
    out.push(lines[i]); const m = lines[i].match(/(?<!<)<<(?!<)-?\s*(['"]?)(\w+)\1/); if (!m) continue;
    const feeder = (lines[i].slice(0, m.index).split(/&&|\|\||[;|&]/).pop().trim().replace(/^(?:(?:sudo|env|time|command)\s+|\w+=\S*\s+)+/, '').split(/\s+/)[0] || '').replace(/^.*\//, '');
    if (!INTERPRETER.test(feeder)) continue; let end = -1; for (let k = i + 1; k < lines.length; k++) if (lines[k].trim() === m[2]) { end = k; break; } if (end >= 0) i = end;
  }
  return out.join('\n');
};
export function shellTargets(cmd) {
  const c = NOISE(dropCodeHeredocs(String(cmd || ''))); const out = []; const stack = []; let base = '';
  const at = (raw) => (base === null && !raw.startsWith('/') && !raw.startsWith('~') ? null : (base && !raw.startsWith('/') && !raw.startsWith('~') ? path.join(base, raw) : raw));
  const push = (raw) => { const r = at(raw); if (r) out.push(r); };
  for (const seg of c.split(/&&|\|\||[;&|\n]+/)) {
    const hadOpen = /^\s*\(/.test(seg); if (hadOpen) stack.push(base); const body = seg.replace(/^[\s(]+/, '').replace(/[\s)]+$/, '');
    for (const m of body.matchAll(/(?<!>)(?:\d|&)?>>?(?!&)\s*([^\s;&|<>()"]+)/g)) push(m[1]);
    let a = body.split(/\s+/).filter(Boolean); while (a.length && (/^[A-Za-z_]\w*=\S*$/.test(a[0]) || /^(?:sudo|env|time|command|builtin|nohup)$/.test(a[0]))) a = a.slice(1);
    if (a.length) {
      const cmdName = a[0].replace(/^.*\//, ''); const args = a.slice(1).filter((x) => !x.startsWith('-') && x !== '""' && !/[<>]/.test(x) && !/^[A-Za-z_]\w*=/.test(x));
      if (cmdName === 'cd' || cmdName === 'pushd') { const d = (args[0] || '').replace(/^["']|["']$/g, ''); if (!d || d === '~') base = null; else if (/[$`*?{]|^-$|^~/.test(d)) base = null; else if (d.startsWith('/')) base = d; else if (base === null) base = null; else base = path.join(base || '.', d) === '.' ? '' : path.join(base || '.', d); }
      else if (cmdName === 'tee' || cmdName === 'cp' || cmdName === 'install') { if (args.length) push(args[args.length - 1]); }
      else if (cmdName === 'mv' || cmdName === 'rm') args.forEach(push);
      else if (cmdName === 'sed' && a.some((x) => /^-[a-zA-Z]*i/.test(x)) && args.length) push(args[args.length - 1]);
    }
    if (/\)\s*$/.test(seg) && stack.length) base = stack.pop();
  }
  return out.map((x) => x.replace(/^["']|["']$/g, '')).filter(Boolean);
}
export function checkShellWrites(root, cmd) {
  for (const raw of shellTargets(cmd)) {
    if (/[$*?`{]/.test(raw) || /^\/dev\//.test(raw)) continue;
    const abs = raw.startsWith('~') ? path.join(os.homedir(), raw.slice(1)) : path.resolve(root, raw);
    const r = rel(root, abs); if (r.startsWith('.git/') || r === '.git') continue;
    if (r.startsWith('..') && TMP.some((t) => abs === t || abs.startsWith(t + '/'))) continue;
    const d = checkEdit(root, abs); if (d) return deny(`Shell write to ${raw} is blocked: ${d.hookSpecificOutput.permissionDecisionReason} (Commands that write files follow the same rules as edits. Scratch output goes under /tmp.)`);
  }
  return null;
}
// The master system folder belongs to the master-system chat, never to a project. Reading it and `git pull`/`fetch` are fine; anything that writes into it or changes its git history is denied.
const GIT_WRITE = new Set(['commit', 'push', 'reset', 'checkout', 'switch', 'clean', 'merge', 'rebase', 'apply', 'am', 'rm', 'mv', 'restore', 'stash', 'cherry-pick', 'tag', 'add', 'revert', 'config', 'remote', 'branch', 'init', 'gc', 'worktree']);
const FILE_WRITE = new Set(['cp', 'mv', 'rm', 'tee', 'ln', 'touch', 'mkdir', 'truncate', 'chmod', 'chown', 'dd', 'install', 'rsync', 'rmdir', 'unlink']);
export function checkMasterTouch(root, cmd) {
  const master = masterPathOf(root); const name = path.basename(master); if (!name || path.resolve(master) === path.resolve(root)) return null;
  const text = quiet(String(cmd || '')); const nameL = name.toLowerCase(); if (!text.toLowerCase().includes(nameL)) return null;
  const why = deny('The master system folder is not part of this project. Do not change it from here. If the master needs a fix, tell Shaun in plain English the problem and what you recommend, and give him a ready prompt for his master-system chat.');
  let inMaster = false;
  for (const seg of text.split(/&&|\|\||[;|\n]/)) {
    const toks = seg.trim().split(/\s+/).filter(Boolean); if (!toks.length) continue;
    let k = 0; while (toks[k] === 'sudo' || /^\w+=\S*$/.test(toks[k] || '')) k++; const c0 = (toks[k] || '').replace(/^.*\//, ''); const args = toks.slice(k + 1);
    if (c0 === 'cd' || c0 === 'pushd') { inMaster = args.some((a) => a.toLowerCase().includes(nameL)); continue; }
    const touches = inMaster || seg.toLowerCase().includes(nameL); if (!touches) continue;
    if (c0 === 'git') { let j = 0; while (j < args.length && args[j].startsWith('-')) j += /^-[Cc]$/.test(args[j]) ? 2 : 1; const sub = args[j]; if (GIT_WRITE.has(sub) && !(sub === 'remote' && args[j + 1] === '-v')) return why; }
    if (FILE_WRITE.has(c0)) return why;
    if (c0 === 'sed' && args.some((a) => /^-[a-zA-Z]*i/.test(a))) return why;
    if (new RegExp('>>?\\s*[^\\s;&|]*' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(seg) || (inMaster && /(?<!>)(?:\d|&)?>>?(?!&)\s*[^\s;&|<>()]+/.test(seg) && !/\/dev\/null/.test(seg))) return why;
  }
  return null;
}

// Browsers run in the background only. A visible window, Shaun's own browser, or a page opened on his screen is never allowed.
export function checkBrowser(cmd) {
  const q = quiet(String(cmd || ''));
  const why = 'Browsers run in the background only. Never open a window, never open Shaun\'s own browser or tabs. Use the headless browser tool (playwright), or a headless script: one browser, one reused tab, close it when done.';
  const segs = q.split(/&&|\|\||[;|\n]/).map((x) => x.trim()).filter(Boolean);
  for (const seg of segs) {
    const t = seg.replace(/^(?:sudo\s+|env\s+(?:\w+=\S*\s+)*|\w+=\S*\s+)+/, '');
    const c0 = (t.split(/\s+/)[0] || '').split('/').pop().toLowerCase();
    if (/^(open|xdg-open|gnome-open|wslview|sensible-browser|x-www-browser|firefox|safari|brave|brave-browser|opera|vivaldi|arc)$/.test(c0) && /(https?:|file:|\.html?\b|-a\s|--args|\s)/.test(' ' + t.slice(c0.length))) return deny(why);
    if (c0 === 'start' && /https?:/.test(t)) return deny(why);
    if (c0 === 'cmd' && /start\s+\S*\s*https?:/.test(t)) return deny(why);
    if (c0 === 'osascript' && /(chrome|safari|firefox|brave|arc|edge|browser)/i.test(t)) return deny(why);
    if (/^(google-chrome|google-chrome-stable|chrome|chromium|chromium-browser|msedge|microsoft-edge)$/.test(c0) && !/--headless/.test(t)) return deny(why);
    if (/google chrome|chromium|microsoft edge/i.test(t) && /\/(?:contents\/macos\/)?(?:google chrome|chromium|microsoft edge)\b/i.test(t) && !/--headless/.test(t) && /^["']?\//.test(t)) return deny(why);
  }
  if (/headless\s*[:=]\s*(false|False|0)\b|--headed\b|\bheadless\s*=\s*False\b|\bplaywright\s+(open|codegen|show-trace)\b|\bpuppeteer\.launch\([^)]*headless\s*:\s*false|channel\s*[:=]\s*['"]chrome['"]/.test(q)) return deny(why);
  if (/--remote-debugging-port/.test(q) && !/--headless/.test(q)) return deny(why);
  if (/\bwebbrowser\.open|\bwebbrowser\.get\(|\bopen\(\s*['"]https?:|\bopenurl\b|require\(['"]open['"]\)|from\s+['"]open['"]|import\s+open\s+from/.test(q)) return deny(why);
  return null;
}

// Design work is trusted only when the session's own record proves it (design-gate.mjs). Three guards: (1) a file that decides how a customer site looks can only change under a Type: DESIGN card;
// (2) a DESIGN card cannot be marked DONE until the gate passes; (3) an ACTIVE DESIGN card cannot be relabelled as another type; (4) no headless Claude run with the skills switched off.
const designOn = (root) => system(root).designGate !== false;
export function designEdit(root, filePath) {
  if (!designOn(root)) return null;
  const pats = Array.isArray(system(root).designPaths) ? system(root).designPaths : []; const r = rel(root, filePath || '');
  if (!pats.length || r.startsWith('..') || r.startsWith('docs/design/') || r === 'docs/TASK.md') return null;
  if (!pats.some((g) => globRe(g).test(r))) return null;
  const t = readTask(root); if (t.type === 'DESIGN') return null;
  if (/^Design edit:\s*small/mi.test(taskCardText(root)) && fs.existsSync(path.resolve(root, r))) return null; // a small change to a page that already exists (text, colour, spacing, a bug); a new page or a redesign is DESIGN
  return deny(`${r} decides how a customer site looks. Work like this needs a card with "Type: DESIGN" plus "Design:", "Trade:" and "Site:" lines, and the design process (same-trade references, design skills, concept, renders, critic rounds). Open that card first. (A small change to an existing page, such as wording, colour, spacing or a bug, can stay a BUILD card with the line "Design edit: small".)`);
}
export function designCardEdit(root, newText, transcriptPath) {
  if (!designOn(root)) return null;
  const cur = readTask(root); const txt = String(newText || '');
  if (cur.type === 'DESIGN' && cur.status === 'ACTIVE' && /^Type:\s*(?!DESIGN\b)\w+/mi.test(txt)) return deny('This is a DESIGN task; its type cannot be changed while it is active. Finish it through the design process.');
  if (cur.type === 'DESIGN' && /^Status:\s*DONE\b/mi.test(txt)) { const g = designGate(root, transcriptPath); if (g) return deny(`Not DONE yet. ${g}`); }
  return null;
}
const HEADLESS_OFF = /\bclaude\b[^\n;|&]*(?:\s-p\b|\s--print\b)[^\n;|&]*(?:--disable-slash-commands|--setting-sources\s*(?:=\s*)?(?:''|""|\s))|\bclaude\b[^\n;|&]*(?:--disable-slash-commands|--setting-sources\s*(?:=\s*)?(?:''|""))[^\n;|&]*(?:\s-p\b|\s--print\b)/;
const MEDIA_TOOL = /^mcp__.*(?:generate|create|text_to)_[a-z_]*(?:image|video|audio|speech|music|clips?|story_assets)/i;
const MEDIA_SLUG = /(?:image|video|audio|speech|music)[a-z_]*(?:generate|create)|(?:generate|create)[a-z_]*(?:image|video|audio|speech|music)/i;
const MEDIA_SCRIPT = /\b(?:ffmpeg|ffprobe|magick|remotion)\b|\b(?:from|import)\s+PIL\b|require\(['"]sharp['"]\)|from ['"]sharp['"]/;
const MEASURING = /(?:^|\/)(?:photo-check|filmstrip|audit-site|design-check|test-hooks|scan-library|find-in-library)\./;
// a script file that runs media tools counts as a media command (node/python/bash <file>)
function scriptIsMedia(root, c) { const m = quiet(c).match(/(?:^|[;&|(\n]\s*)(?:node|python3?|bash|sh)\s+(?:-[\w-]+\s+)*["']?([\w.\/~-]+\.(?:mjs|js|cjs|py|sh))["']?/); if (!m) return false; const f = path.resolve(root, m[1].replace(/^~/, os.homedir())); if (MEASURING.test(f)) return false; try { return MEDIA_SCRIPT.test(fs.readFileSync(f, 'utf8').slice(0, 200000)); } catch { return false; } }
// media work (commands, script files, image/video/audio generation tools) needs an active, complete card and the library search
function mediaCheck(root, transcriptPath, what) { const t = readTask(root); if (t.status !== 'ACTIVE') return deny(`No ACTIVE task in docs/TASK.md (status ${t.status}). ${what} needs a card first, with the model chosen and the Considered section filled in.`); const cp = consideredProblem(root, t, true); if (cp) return deny(`${what} needs the card decided first. ${cp}`); const lp = librarySearchProof(root, t, transcriptPath); if (lp) return deny(lp); const mp = modelProblem(root, t, transcriptPath); if (mp) return deny(mp); return null; }
const MEDIA_CMD = /(?:^|[;&|(\n]\s*|\b(?:sudo|npx|xargs|time|nice)\s+)(?:ffmpeg|ffprobe|magick|remotion)\b|\bpython3?\b[\s\S]*\b(?:from|import)\s+PIL\b/;
export function checkBash(root, cmd, transcriptPath) {
  const c = String(cmd || '');
  { const b = checkBrowser(c); if (b) return b; }
  { const fp = freshStartProblem(root, c); if (fp) return deny(fp); }
  // the approved install helper: exactly "node <path>/scripts/install-library-item.mjs <name>" and only for a name Shaun approved in chat ("yes, install <name>")
  { const m = c.match(/^\s*node\s+(?:~|\$HOME|\/[\w.\/-]*)\/(?:[\w.-]+\/)*scripts\/install-library-item\.mjs\s+["']?([A-Za-z0-9][\w.-]{0,79})["']?(?:\s+--library\s+\S+)?\s*$/);
    if (m) return readApprovals(root).includes(m[1].toLowerCase()) ? null : deny(`"${m[1]}" is not approved yet. Ask Shaun in one line ("Install ${m[1]}? It does <what it does>.") and wait for him to type: yes, install ${m[1]}. Then run the same command again.`); }
  // media tools (video, images, audio) only under a complete Considered card, whatever the task type
  if (MEDIA_CMD.test(quiet(c)) || scriptIsMedia(root, c)) { const m = mediaCheck(root, transcriptPath, 'Media work (ffmpeg, image libraries, remotion)'); if (m) return m; }
  // never poll for a helper's answer: it arrives by itself. A timer loop that waits on a reviewer, a helper agent or the session record wastes the whole wait.
  if (/\b(until|while)\b[\s\S]*\bsleep\s+\d/.test(c) && /(reviewer|subagents?|agent-|\.jsonl|transcript|task-notification|VERDICT)/i.test(c)) return deny('Do not wait for a reviewer or helper with a timer loop: its answer arrives by itself. Launch it, do any other useful work, and when there is nothing else, end your turn (or run it in the foreground so the answer comes straight back). A wait on a timer is a defect.');
  if (designOn(root) && HEADLESS_OFF.test(quiet(c))) return deny('Do not run a separate headless Claude with the design skills switched off to make customer designs. Design in this session (or with Agent helpers), using the design skills, so the work can be checked.');
  if (/TASK\.md/.test(c) && /Status:\s*DONE/i.test(c) && /(>>?|\btee\b|\bsed\s+-\w*i|\bpython3?\b|\bnode\b|\bperl\b|\bawk\b)/.test(c)) { const g = designCardEdit(root, c, transcriptPath); if (g) return g; }
  { const m = checkMasterTouch(root, c); if (m) return m; }
  const inst = checkInstall(root, c); if (inst) return inst;
  if (/TASK\.md/.test(c) && /Status:\s*ACTIVE/i.test(c) && /(>>?|\btee\b|\bsed\s+-\w*i|\bpython3?\b|\bnode\b|\bperl\b|\bawk\b)/.test(c)) { const g = gateActivation(root, c); if (g) return g; }
  if (discussionOn(root) && /\bgit\s+(?:commit|push|add|merge|rebase|stash|tag|cherry-pick)\b/.test(c)) return deny('Discussion mode is on: no commits or pushes until Shaun says go (or "task mode").');
  if (/\bgit\s+push\b/.test(c)) {
    if (/\s(-f|--force|--force-with-lease)\b|\s\+\w/.test(c)) return deny('Force push is never allowed.');
    const toMain = /\bmain\b|\bmaster\b/.test(c) || !/\bgit\s+push\s+\S+\s+\S+/.test(c);
    if (toMain) { const t = readTask(root); if (t.status !== 'DONE' || t.evidence === 0 || !verdictOk(root, t)) return deny(`Push to main is allowed only when docs/TASK.md is DONE with Evidence and a Reviewer verdict PASS (now: ${t.status}, ${t.evidence} evidence lines, verdict "${t.verdict || 'none'}").`); }
  }
  if (/\brm\s+-[a-zA-Z]*r[a-zA-Z]*f|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r|\bgit\s+reset\s+--hard|\bgit\s+checkout\s+--\s+\.|\bgit\s+clean\s+-[a-zA-Z]*f|\bdb\s+reset\b|\bdrop\s+(table|schema|database)\b|\btruncate\s+table\b/i.test(c)) return deny('Destructive command blocked (rm -rf, git reset --hard, git clean, db reset, DROP, TRUNCATE). Ask Shaun.');
  const q = quiet(c); const mentionsSelf = (x) => { const xl = String(x).toLowerCase(); return [...SELF, ...SELF_DIRS].some((s) => xl.includes(s.toLowerCase())); };
  const redirectToSelf = [...q.matchAll(/(?<!>)(?:\d|&)?>>?(?!&)\s*["']?([^\s;&|<>()"']+)/g)].some((m) => mentionsSelf(m[1]));
  if (redirectToSelf || (mentionsSelf(q) && /(\btee\b|\bsed\s+-i|\bmv\b|\bcp\b|\brm\b|<<)/.test(q)) || (mentionsSelf(c) && /\bwriteFile/.test(c))) return deny('Shell writes to CLAUDE.md, PROTECTED.md or .claude/ are not allowed. Only Shaun edits the rules.');
  return checkShellWrites(root, c);
}
export function check(input) {
  const root = projectRoot(input?.cwd); TP = String(input?.transcript_path || ''); const clk = tickClock(root); const name = String(input?.tool_name || ''); const ti = input?.tool_input || {};
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(name)) {
    if (rel(root, ti.file_path || '') === 'docs/TASK.md') { const body = [ti.new_string, ti.content, ...(Array.isArray(ti.edits) ? ti.edits.map((e) => e.new_string) : [])].filter(Boolean).join('\n'); const g = gateActivation(root, body); if (g) return g; const dc = designCardEdit(root, body, input?.transcript_path); if (dc) return dc; }
    { const de = designEdit(root, ti.file_path || ti.notebook_path); if (de) return de; }
    return checkEdit(root, ti.file_path || ti.notebook_path);
  }
  if (name === 'Bash') return checkBash(root, ti.command, input?.transcript_path);
  if (MEDIA_TOOL.test(name) || (/^mcp__.*MULTI_EXECUTE_TOOL$/i.test(name) && MEDIA_SLUG.test(JSON.stringify(ti)))) return mediaCheck(root, input?.transcript_path, 'Making images, video or audio with a connector');
  return null;
}
if (import.meta.url === `file://${process.argv[1]}`) { try { const r = check(JSON.parse(fs.readFileSync(0, 'utf8') || '{}')); if (r) process.stdout.write(JSON.stringify(r)); } catch { /* fail open */ } }
