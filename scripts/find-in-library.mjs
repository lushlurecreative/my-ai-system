#!/usr/bin/env node
// Search the whole global library (skills, agents, plugins, MCP configs, stored repos), not just what is installed.
// Usage: node ~/my-ai-system/scripts/find-in-library.mjs "<job keywords>" [--type skill|agent|plugin|mcp-config|repo] [--top 12] [--json] [--rebuild] [--library <path>]
// The library path is AIS_LIBRARY, --library, or "globalLibrary" in .claude/system.json (default ~/Downloads/Global AI Tools).
// The index is a cache file in ~/.cache/ai-system/ (rebuilt when missing, older than 7 days, or with --rebuild). Read-only on the library.
// A hook checks the session record shows this ran before the first edit of a task (see librarySearchProof in .claude/hooks/common.mjs), and "do we have X?" is answered from this, not from the loaded list.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const SKIP = new Set(['node_modules', '.git', '.next', 'dist', 'build', '__pycache__', '.venv']);
const STOP = new Set('a an the and or of for to in on with by from at is are be this that it as we you our your use using do does have has can need needs make makes get new'.split(' '));
const expand = (p) => String(p || '').replace(/^~(?=$|\/)/, os.homedir());
const fm = (text) => { const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/); if (!m) return {}; const g = (k) => ((m[1].match(new RegExp(`^${k}:\\s*(.+)$`, 'm')) || [])[1] || '').trim().replace(/^["']|["']$/g, ''); return { name: g('name'), description: g('description') }; };
const clean = (u) => String(u).replace(/\/\/[^/@\s]+@/, '//');

export function libraryPath(root, explicit) {
  let cfg = {}; for (const r of [root, path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')]) { try { cfg = JSON.parse(fs.readFileSync(path.join(r, '.claude/system.json'), 'utf8')); if (cfg.globalLibrary) break; } catch { /* next */ } }
  return path.resolve(expand(explicit || process.env.AIS_LIBRARY || cfg.globalLibrary || '~/Downloads/Global AI Tools'));
}
export const cacheFile = (lib) => { const h = Buffer.from(lib).toString('base64').replace(/[^A-Za-z0-9]/g, '').slice(-24); return path.join(process.env.AIS_CACHE_DIR || path.join(os.homedir(), '.cache', 'ai-system'), `library-index-${h}.json`); };

export function buildIndex(lib) {
  const items = [];
  const walk = (dir, depth) => {
    let ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    if (ents.some((e) => e.name === '.git')) { let url = ''; try { url = clean((fs.readFileSync(path.join(dir, '.git/config'), 'utf8').match(/url\s*=\s*(\S+)/) || [])[1] || ''); } catch { /* none */ } let readme = ''; for (const n of ['README.md', 'readme.md']) { try { readme = fs.readFileSync(path.join(dir, n), 'utf8').replace(/[#>*`|\[\]()!-]+/g, ' ').replace(/\s+/g, ' ').slice(0, 300); break; } catch { /* next */ } } items.push({ type: 'repo', name: path.basename(dir), where: path.relative(lib, dir) || '.', detail: `${url} ${readme}`.trim() }); }
    for (const e of ents) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (!SKIP.has(e.name) && depth < 7) walk(p, depth + 1); continue; }
      if (!e.isFile()) continue; const r = path.relative(lib, p);
      try {
        if (e.name === 'SKILL.md') { const f = fm(fs.readFileSync(p, 'utf8').slice(0, 4000)); items.push({ type: 'skill', name: f.name || path.basename(dir), where: r, detail: f.description || '' }); }
        else if (/\.md$/.test(e.name) && path.basename(dir) === 'agents') { const f = fm(fs.readFileSync(p, 'utf8').slice(0, 4000)); if (f.name) items.push({ type: 'agent', name: f.name, where: r, detail: f.description || '' }); }
        else if (e.name === 'plugin.json') { const j = JSON.parse(fs.readFileSync(p, 'utf8')); items.push({ type: 'plugin', name: j.name || path.basename(dir), where: r, detail: j.description || '' }); }
        else if (/^(\.mcp\.json|mcp\.json|claude_desktop_config\.json)$/.test(e.name)) { const j = JSON.parse(fs.readFileSync(p, 'utf8')); const names = Object.keys(j.mcpServers || j.servers || {}); if (names.length) items.push({ type: 'mcp-config', name: names.join(', '), where: r, detail: `MCP servers: ${names.join(', ')}` }); }
      } catch { /* an unreadable file is skipped */ }
    }
  };
  walk(lib, 0);
  const seen = new Set(); const out = items.filter((i) => { const k = `${i.type}|${i.name}|${i.where}`; if (seen.has(k)) return false; seen.add(k); return true; });
  return { lib, built: Date.now(), count: out.length, items: out };
}
export function loadIndex(lib, { rebuild = false } = {}) {
  const f = cacheFile(lib);
  if (!rebuild) { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); if (j.lib === lib && Date.now() - j.built < 7 * 24 * 3600 * 1000) return { ...j, fromCache: true }; } catch { /* rebuild */ } }
  const idx = buildIndex(lib); try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(idx)); } catch { /* an unwritable cache only costs speed */ }
  return { ...idx, fromCache: false };
}
const tokens = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 1 && !STOP.has(w));
const stem = (w) => w.replace(/(ing|ers|er|ed|es|s)$/, '');
export function search(index, query, { type = '', top = 12 } = {}) {
  const q = [...new Set(tokens(query).map(stem))].filter((w) => w.length > 1); if (!q.length) return [];
  const docs = index.items.filter((i) => !type || i.type === type).map((i) => ({ i, name: new Set(tokens(i.name).map(stem)), nameStr: String(i.name).toLowerCase(), words: tokens(`${i.detail} ${i.where.replace(/[\\/_.-]+/g, ' ')}`).map(stem) }));
  const df = {}; for (const w of q) df[w] = docs.filter((d) => d.name.has(w) || d.words.includes(w) || d.nameStr.includes(w)).length;
  const N = Math.max(docs.length, 1); const scored = [];
  for (const d of docs) {
    let s = 0; let hit = 0;
    for (const w of q) {
      const idf = Math.log(1 + N / (1 + df[w])); let h = 0;
      if (d.name.has(w)) h += 6; else if (d.nameStr.includes(w)) h += 3.5;
      const c = d.words.filter((x) => x === w).length; if (c) h += Math.min(c, 3) * 1.2;
      if (h) { s += h * idf; hit++; }
    }
    if (!hit) continue; s *= 1 + (hit / q.length); if (d.i.type === 'skill') s *= 1.1; scored.push({ ...d.i, score: Math.round(s * 10) / 10, matched: hit });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, top);
}
// where a skill is already installed (project or user level), so the shortlist says "installed" or "in library only"
export function installedSkills(root) { const set = new Set(); for (const d of [path.join(root || process.cwd(), '.claude/skills'), path.join(os.homedir(), '.claude/skills')]) { try { for (const n of fs.readdirSync(d)) set.add(n.toLowerCase()); } catch { /* none */ } } return set; }

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const args = process.argv.slice(2); const val = (f) => { const i = args.indexOf(f); return i >= 0 ? args[i + 1] : undefined; };
  const flagVals = new Set(['--type', '--top', '--library']); const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && flagVals.has(args[i - 1])));
  const root = process.env.CLAUDE_PROJECT_DIR || process.cwd(); const lib = libraryPath(root, val('--library'));
  if (!fs.existsSync(lib) || !fs.statSync(lib).isDirectory()) { console.error(`Library folder not found: ${lib}\nThis search runs on the computer that has the global library (system.json "globalLibrary" or AIS_LIBRARY).`); process.exit(2); }
  const idx = loadIndex(lib, { rebuild: args.includes('--rebuild') });
  const query = pos.join(' ').trim();
  if (!query) { const by = {}; for (const i of idx.items) by[i.type] = (by[i.type] || 0) + 1; console.log(`Library index: ${idx.count} items (${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', ')}), ${idx.fromCache ? 'cached' : 'just rebuilt'}.\nGive the job in a few words: node find-in-library.mjs "<keywords>"`); process.exit(0); }
  const res = search(idx, query, { type: val('--type') || '', top: Number(val('--top')) || 12 }); const inst = installedSkills(root);
  if (args.includes('--json')) { console.log(JSON.stringify(res.map((r) => ({ ...r, installed: r.type === 'skill' && inst.has(String(r.name).toLowerCase()) })), null, 2)); process.exit(0); }
  console.log(`Library search for "${query}": ${res.length} match${res.length === 1 ? '' : 'es'} of ${idx.count} items (${idx.fromCache ? 'cached index' : 'index rebuilt'}).`);
  res.forEach((r, n) => { const st = r.type === 'skill' ? (inst.has(String(r.name).toLowerCase()) ? ' [installed]' : ' [in library only: "yes, install ' + String(r.name).toLowerCase() + '" gets it]') : ''; console.log(`${n + 1}. ${r.type}: ${r.name}${st}  (score ${r.score})\n   ${String(r.detail || '').replace(/\s+/g, ' ').slice(0, 200)}\n   ${r.where}`); });
  if (!res.length) console.log('Nothing fits. Say so in the card as "none fit: <why>" so the monthly scout can look for one.');
}
