#!/usr/bin/env node
// Install one skill from the global library into this project: copies its folder to <project>/.claude/skills/<name>.
// Usage: node ~/my-ai-system/scripts/install-library-item.mjs <name> [--library <path>] [--project <path>]
// It only works after Shaun typed "yes, install <name>" in chat (a hook records that in .claude/approvals.json; valid 24 hours). No Terminal paste, no guessing.
// Skills only. Plugins, MCP servers and stored repos need Shaun (they run code or need keys) and are refused here with the reason.
import fs from 'node:fs'; import path from 'node:path';
import { readApprovals } from '../.claude/hooks/common.mjs';
import { libraryPath, loadIndex, installedSkills } from './find-in-library.mjs';

const args = process.argv.slice(2); const val = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
const flagVals = new Set(['--library', '--project']); const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && flagVals.has(args[i - 1])));
const fail = (m, code = 1) => { console.error(m); process.exit(code); };
const name = String(pos[0] || '').trim(); if (!/^[A-Za-z0-9][\w.-]{0,79}$/.test(name)) fail('Give the skill name exactly as the library search shows it, for example: node install-library-item.mjs frontend-design');
const root = path.resolve(val('--project') || process.env.CLAUDE_PROJECT_DIR || process.cwd());
if (!readApprovals(root).includes(name.toLowerCase())) fail(`"${name}" is not approved. Ask Shaun in one line ("Install ${name}? It does <what it does>.") and wait for him to type: yes, install ${name}\nThe approval lasts 24 hours.`, 3);
const lib = libraryPath(root, val('--library')); if (!fs.existsSync(lib)) fail(`Library folder not found: ${lib}`, 2);
const idx = loadIndex(lib);
const hits = idx.items.filter((i) => String(i.name).toLowerCase() === name.toLowerCase() || (i.type === 'skill' && path.basename(path.dirname(i.where)).toLowerCase() === name.toLowerCase()));
if (!hits.length) fail(`"${name}" is not in the library index. Search it first: node ~/my-ai-system/scripts/find-in-library.mjs "${name}"`, 4);
const skills = hits.filter((h) => h.type === 'skill');
if (!skills.length) fail(`"${name}" is in the library as ${hits[0].type}, not as a skill. Only skills install through this helper; a plugin, MCP server or stored repo needs Shaun (it runs code or needs keys). Tell him what it is and what it would give the project.`, 5);
const sized = skills.map((s) => { const dir = path.dirname(path.join(lib, s.where)); let size = 0; try { size = fs.statSync(path.join(dir, 'SKILL.md')).size; } catch { /* keep 0 */ } return { s, dir, size }; }).sort((a, b) => b.size - a.size);
const pick = sized[0]; const real = fs.realpathSync(pick.dir); const libReal = fs.realpathSync(lib);
if (real !== libReal && !real.startsWith(libReal + path.sep)) fail('That skill folder is outside the library. Refused.', 6);
const target = path.join(root, '.claude/skills', name.toLowerCase());
if (fs.existsSync(target)) { console.log(`Already installed: ${path.relative(root, target)}. Nothing changed.`); process.exit(0); }
let n = 0;
fs.cpSync(pick.dir, target, { recursive: true, filter: (src) => { const b = path.basename(src); if (['.git', 'node_modules', '.DS_Store'].includes(b)) return false; try { if (fs.lstatSync(src).isSymbolicLink()) return false; } catch { return false; } n++; return true; } });
if (!fs.existsSync(path.join(target, 'SKILL.md'))) { fs.rmSync(target, { recursive: true, force: true }); fail('The copy had no SKILL.md; removed it.', 7); }
console.log(`Installed skill "${name}" (${n} entries) into ${path.relative(root, target)}${sized.length > 1 ? `; ${sized.length} library entries share that name, the fullest one was used` : ''}. It is available on the next turn; if it does not appear, start a new chat in this project.`);
