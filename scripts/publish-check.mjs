#!/usr/bin/env node
// The last check before a customer sample site goes live. Run it on the exact folder that is about to be published, after every repair and every edit.
// Usage: node ~/my-ai-system/scripts/publish-check.mjs <site-folder>     (exit 0 = nothing wrong, exit 1 = problems listed in plain words)
// Why it exists (Shaun, 2026-12-01): the checks ran in the middle of the build, a later repair step changed the page, and what went live was never checked.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';

export function publishCheck(dir, evidenceText = null) {
  const problems = []; const root = path.resolve(dir);
  const index = path.join(root, 'index.html'); if (!fs.existsSync(index)) return [`There is no index.html in ${dir}.`];
  const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (!/^(node_modules|\.git)$/.test(e.name)) walk(p); } else files.push(p); } }; walk(root);
  const html = files.filter((f) => /\.html?$/i.test(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  const visible = html.replace(/<(script|style|svg|noscript)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  // 1. every local picture, video and poster must exist and not be empty
  const refs = new Set(); for (const m of html.matchAll(/\b(?:src|poster)\s*=\s*["']([^"']+)["']/gi)) { const u = m[1].split(/[?#]/)[0]; if (/^(?:https?:)?\/\//i.test(u) || /^(?:data|mailto|tel|javascript):/i.test(u) || !/\.(jpe?g|png|webp|avif|gif|mp4|webm|svg)$/i.test(u)) continue; refs.add(u); }
  const imgs = [];
  for (const u of refs) { const f = path.resolve(root, decodeURIComponent(u)); let st; try { st = fs.statSync(f); } catch { problems.push(`The page uses ${u}, but that file does not exist.`); continue; } if (!st.size) { problems.push(`${u} is an empty file.`); continue; } if (/\.(jpe?g|png|webp|avif|gif)$/i.test(u) && st.size >= 5000) imgs.push({ u, f }); }
  // 2. the same picture is never used twice on a page: identical files, or crops of one source photo in several places
  const sha = (f) => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex'); const seen = new Map();
  for (const i of imgs) { const h = sha(i.f); if (seen.has(h)) problems.push(`The same photo appears twice on the page (${seen.get(h)} and ${i.u}). A page may not repeat a photo; use fewer photos instead.`); else seen.set(h, i.u); }
  const byBase = new Map(); for (const i of imgs) { const b = path.basename(i.u).replace(/\.[a-z]+$/i, ''); const [base, variant = ''] = b.split('__'); if (!byBase.has(base)) byBase.set(base, []); byBase.get(base).push(variant); }
  for (const [base, vs] of byBase) { const slots = new Set(vs.map((v) => (/^hero-(desktop|phone)$/.test(v) ? 'hero' : v || 'plain'))); if (slots.size >= 2) problems.push(`One source photo (${base}) is used in ${slots.size} places on the page (${[...slots].join(', ')}). Use it once.`); }
  // the same picture file placed in several <img> tags is also a repeat
  { const count = new Map(); for (const m of html.matchAll(/<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/gi)) { const u = m[1].split(/[?#]/)[0]; count.set(u, (count.get(u) || 0) + 1); }
    for (const i of imgs) { const n = count.get(i.u) || 0; if (n >= 2) problems.push(`${i.u} is placed ${n} times on the page. A photo appears once; use fewer photos instead.`); } }
  // 3. no placeholder text
  const PLACEHOLDERS = [/tu precio aqu[ií]/i, /precio por confirmar/i, /por confirmar/i, /\bto be confirmed\b/i, /\btbd\b/i, /lorem ipsum/i, /placeholder/i, /\binsert (?:text|photo|image)\b/i, /pr[oó]ximamente/i];
  for (const r of PLACEHOLDERS) { const m = visible.match(r); if (m) problems.push(`The page shows placeholder text ("${m[0]}"). Leave out what is not known, or send the visitor to WhatsApp.`); }
  // 3b. no invented statements in the business's voice about its intent, history or values: each needs to appear in the research
  const CLAIMS = [/es nuestra manera de[^.]{0,80}/i, /nuestra (?:misi[o\u00f3]n|visi[o\u00f3]n|historia|filosof[i\u00ed]a|pasi[o\u00f3]n)[^.]{0,60}/i, /nuestros valores/i, /m[a\u00e1]s de \d+ a[\u00f1n]os[^.]{0,40}/i, /desde (?:hace )?(?:el )?\d{4}/i, /fundad[oa] en[^.]{0,30}/i, /creemos (?:en|que)[^.]{0,60}/i, /nos apasiona[^.]{0,60}/i, /nacimos[^.]{0,60}/i, /con (?:amor|pasi[o\u00f3]n) y dedicaci[o\u00f3]n/i];
  const ev = evidenceText === null ? '' : String(evidenceText).toLowerCase().replace(/\s+/g, ' ');
  for (const r of CLAIMS) { const m = visible.match(r); if (m && !(ev && ev.includes(m[0].toLowerCase().trim()))) problems.push(`The page says, in the business's own voice, "${m[0].slice(0, 90)}". The research does not state this. Remove it, or quote what the business itself wrote (pass the research text with --evidence).`); }
  // 4. a page that uses stand-in photos says so on the page
  const usesStandin = [...refs].some((u) => /stand-?in/i.test(u)); if (usesStandin && !/foto de ejemplo|imagen de ejemplo|foto de muestra|imagen de muestra|ejemplo/i.test(visible)) problems.push('The page uses stand-in photos but has no visible example-photo label.');
  return problems;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2]; if (!dir) { console.error('Usage: node publish-check.mjs <site-folder> [--evidence <research-text-file-or-folder>]'); process.exit(2); }
  const ei = process.argv.indexOf('--evidence'); let evidence = null; if (ei > 0) { const ep = process.argv[ei + 1]; evidence = ''; const rd = (f) => { try { evidence += fs.readFileSync(f, 'utf8') + '\n'; } catch { /* skip */ } }; try { if (fs.statSync(ep).isDirectory()) { const walkE = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, e.name); if (e.isDirectory()) walkE(q); else if (/\.(md|txt|json)$/i.test(e.name)) rd(q); } }; walkE(ep); } else rd(ep); } catch { /* no evidence */ } }
  const p = publishCheck(dir, evidence); if (!p.length) { console.log('publish-check: nothing wrong. Safe to publish.'); process.exit(0); }
  console.log(`publish-check: ${p.length} problem${p.length === 1 ? '' : 's'} found. Do not publish.\n` + p.map((x, i) => `${i + 1}. ${x}`).join('\n')); process.exit(1);
}
