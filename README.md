# Ascend

A personal self-improvement app: daily habits, short/medium/long-term goals, and an AI coach powered by Claude.

- **Installable PWA**: open the site in Safari on iPhone, tap Share → Add to Home Screen. Works offline.
- **Private by design**: all data lives on your device (IndexedDB). Use Settings → Download backup to keep a copy.
- **AI coach**: add your Anthropic API key in Settings. The key is stored only on your device and sent only to Anthropic.

## Develop

```bash
npm install
npm run dev
```

Pushing to `main` builds and deploys to GitHub Pages via `.github/workflows/deploy.yml`.

## Later: App Store

The app is a standard Vite + React build, so it can be wrapped with [Capacitor](https://capacitorjs.com/) for the App Store without a rewrite.
