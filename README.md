# Snag · Import Recipe App

- `ext/` — the Chrome/Edge extension (right-click › Add to › Import Recipe App · Snag it!).
- `web/` — the iPhone/iPad version. `python3 web/build.py` builds it from the shared extension code into `web/dist`; copy that to `docs/`, which GitHub Pages serves.
- Phone app: https://michaelgaylan.github.io/snag-recipes/ · setup steps: https://michaelgaylan.github.io/snag-recipes/#setup
- `test/` — sync test (`node test/sync-test.js`) and Playwright tests.
