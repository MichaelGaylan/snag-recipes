# Snag · Import Recipe App

- `ext/` — the Chrome/Edge extension (right-click › Add to › Import Recipe App · Snag it!).
- `web/` — the phone version (iPhone/iPad via a Shortcut; Android via Install + Share › Snag, which reads shared links through the r.jina.ai reader). `python3 web/build.py` builds it from the shared extension code into `web/dist`; copy that to `docs/`, which GitHub Pages serves.
- Phone app: https://michaelgaylan.github.io/snag-recipes/ · setup steps: https://michaelgaylan.github.io/snag-recipes/#setup
- 0.11.0: `ext/cook.js` (cook mode), `ext/grocery.js` (grocery list), `ext/share.js` (share by link: recipe packed after `#see=`, read on the Pages site), `ext/sound.js` (made-on-the-spot sounds). Tests: `node test/features-test.js phone|computer` (web/dist on 8766), `node test/snag-moment-test.js` (needs test/ext-test).
- `test/` — sync test (`node test/sync-test.js`) and Playwright tests (`web-test.js` iPhone, `android-test.js` Android share).
- Report a problem / My tickets (`ext/support.js`, both versions): tickets go to Gaylan's one support desk on the Tallward relay (app tag `snag`, per-install `dev_` key; contract in MichaelGaylan/tipline FORMAT.md → Support desk → "Personal apps with no business"). `ext/guide.js` is Snag's user guide, sent to the desk once per version; update it when a screen or button changes. Test with a practice desk: `node test/support-test.js` (serve `docs/` on 8766 first).
