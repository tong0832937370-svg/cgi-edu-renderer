# cgi-edu-renderer

Bounded standalone 1080×1920 educational Reel renderer (`Playwright` + `Three.js` + `FFmpeg` + open-source `Vazirmatn`/`Estedad` fonts).

- **Boundary:** Contains NO prompts, NO director/verification logic, NO news/history data, and NO character pose images.
- Triggered via `workflow_dispatch` with an already-directed `plan_json` payload.
- Fetches private character assets ephemerally at runtime using encrypted secret `PRIVATE_ASSETS_TOKEN`.
