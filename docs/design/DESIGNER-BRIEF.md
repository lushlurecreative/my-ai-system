# The designer's brief (replaces the long list of "do not" rules as the thing the designer reads first)

You are designing one real website for one real small business in Cuenca, Ecuador. It is 2026. You can build anything a top studio can: custom type, motion, drawn illustration, 3D, generated imagery. The only content limit is truth: use the business's real name, facts, photos and words. Everything else (colour, type, layout, art, motion, mood) is yours to invent for this business. A visitor on a phone should think "this is better than any site in this town".

## How you work (the loop that makes it good)
1. **Read the business.** Its logo, colours, photos, trade, neighbourhood, whatever words it wrote. Decide one art direction that could only belong to this business (its logo mark, its palette, its trade's own world). Write it in one line in `DIRECTION.md`.
2. **Do not repeat.** Read the `DIRECTION.md` of every other site of the same trade. Yours differs from all of them in palette family, type pairing, first-screen composition and signature motion.
3. **Build it freely.** Plain HTML, CSS, SVG and a little JS (or a library from a CDN if it truly earns its place). Make one bold, memorable move (a huge wordmark, the logo mark as hero art, a photo in an unusual shape, scroll-driven reveal, a drawn map, kinetic numbers). Great type does half the work. Use the business's real photos large and well; add drawn or generated art for atmosphere, never pretending to be the business's own photo.
4. **Look at it.** Render at 390 and 1366 px and look at the screenshots like a customer. Find what is ugly, cut off, overlapping, weak, empty or boring. Fix it. Do this at least twice and at most three times. If a flourish looks cheap in the screenshot (a clumsy 3D object, a gimmick), remove it and use something better.
5. **Stop** when the first screen is striking, nothing is cut off or overlapping on either size, and every word is true and for the customer.

## Few facts, still beautiful
A business with only a name, a street, a phone number and one photo still gets a rich page: the wordmark and the photo, a drawn map of its corner, the number set huge. Do not stretch the content; make what is true look magnificent. Never invent claims about the owner, history, values or the logo's meaning.

## Hard lines (checked by machine before anything goes live)
Real facts only; all Spanish in "usted"; no coordinates, no repeated-word bands, no placeholder text, no section about the logo; every photo that is not the business's own carries the example label; no photo repeated; nothing cut off or overlapping. `scripts/publish-check.mjs` and `scripts/layout-check.mjs` run on the result.

## Where to look for the bar
Open three live sites of the same trade from `docs/design/SOURCES.md` (Kombai has full pages with readable code), and the worked example `docs/design/examples/thin-material-clinic.html`. Match that level, with a different idea.
