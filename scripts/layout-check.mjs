#!/usr/bin/env node
// Looks at a live page the way a customer does, in a real browser, at phone and desktop size. Flags text that is cut off, text pushed outside the screen, sideways scrolling, and pictures that did not load.
// Usage: node ~/my-ai-system/scripts/layout-check.mjs <page-url>      (needs puppeteer or playwright, which the pipeline already has)
// Exit 0 = nothing wrong, 1 = problems listed in plain words, 2 = no browser available.
const url = process.argv[2]; if (!url) { console.error('Usage: node layout-check.mjs <page-url>'); process.exit(2); }
import { createRequire } from 'node:module'; import path from 'node:path'; import { execSync } from 'node:child_process';
let globalRoot = ''; try { globalRoot = execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* none */ }
let lib = null; for (const base of [process.cwd(), globalRoot, '/opt/node22/lib/node_modules'].filter(Boolean)) { for (const n of ['puppeteer', 'playwright']) { try { const req = createRequire(path.join(base, 'noop.js')); lib = { name: n, mod: req(n) }; break; } catch { /* next */ } } if (lib) break; }
if (!lib) { console.error('layout-check: no browser library (puppeteer or playwright) found.'); process.exit(2); }
const m = lib.mod.default || lib.mod; const launched = lib.name === 'playwright' ? await m.chromium.launch() : await m.launch({ headless: 'new', args: ['--no-sandbox'] });
const problems = [];
for (const [w, h, tag] of [[390, 844, 'phone'], [1366, 800, 'desktop']]) {
  const page = await launched.newPage(); await page.setViewport?.({ width: w, height: h }); await page.setViewportSize?.({ width: w, height: h });
  await page.goto(url, { waitUntil: 'networkidle2' in {} ? 'networkidle2' : 'networkidle', timeout: 60000 }).catch(() => page.goto(url, { waitUntil: 'load', timeout: 60000 }));
  await new Promise((r) => setTimeout(r, 2500));
  const r = await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 150)); } window.scrollTo(0, 0); await new Promise((r) => setTimeout(r, 1000));
    const off = [], cut = []; for (const el of document.querySelectorAll('h1,h2,h3,h4,p,a,button,li,span,label')) { if (el.children.length > 2) continue; const t = (el.innerText || '').trim(); if (!t) continue; const rc = el.getBoundingClientRect(); if (rc.width === 0 || rc.height === 0) continue; const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue; if (rc.right > innerWidth + 2 || rc.left < -2) off.push(t.slice(0, 40)); if (el.scrollWidth > el.clientWidth + 2 && /hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis') cut.push(t.slice(0, 40)); }
    const broken = [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.src).map((i) => i.src.slice(-50)); return { off: [...new Set(off)].slice(0, 5), cut: [...new Set(cut)].slice(0, 5), broken, sideways: document.documentElement.scrollWidth > innerWidth + 2 }; });
  if (r.off.length) problems.push(`${tag}: text runs off the edge of the screen ("${r.off.join('", "')}").`); if (r.cut.length) problems.push(`${tag}: text is cut off ("${r.cut.join('", "')}").`);
  if (r.broken.length) problems.push(`${tag}: ${r.broken.length} picture(s) did not load (${r.broken.join(', ')}).`); if (r.sideways) problems.push(`${tag}: the page scrolls sideways.`);
  await page.close(); }
await launched.close();
if (!problems.length) { console.log('layout-check: nothing cut off or outside the screen.'); process.exit(0); }
console.log(`layout-check: ${problems.length} problem${problems.length === 1 ? '' : 's'}.\n` + problems.map((x, i) => `${i + 1}. ${x}`).join('\n')); process.exit(1);
