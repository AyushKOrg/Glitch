# Glitch Desktop Agent Integration

## Scope
The friend-provided Windows Python agent is the capability source for desktop automation. The current Glitch web app remains the primary cloud product and is not replaced by a terminal program.

## Feature migration inventory
- Desktop interaction: screenshot-based reasoning, OCR/UIA clickable element identification, screen zoom, pointer movement, clicks, drag, scrolling, keyboard actions, open applications/files, VS Code operations.
- Desktop agent UX: floating buddy/orb, overlay cards, pointing/annotations, voice input/output, wake/listen and push-to-talk interactions.
- Browser automation: browser opening, tabs, navigation, form filling, element interaction.
- Productivity: Gmail search/read/draft/send, documents and PDF extraction, Word notes, YouTube search/transcripts, reminders/commitments.
- Additional: games, image/PDF analysis, red-mark detection, web search.
- Safety: port the source's action confirmations, chat guards, and existing safety modules; do not weaken those defaults or expose secrets.

## Existing web product to preserve
Existing Vercel site, UI, guest/auth flows, Free/VIP/Dev, memory/history, Library, image/presentation tools, connectors, PWA, analytics, and mobile support remain intact.

## Integration architecture
1. Standalone Windows companion package: staged in the downloadable archive, with a relative launcher and local environment template. It currently runs independently.
2. Local companion service: expose a small authenticated local API, health/status, and action dispatch from the running companion. Bind only to loopback; use per-install pairing tokens, short expirations, replay protection, and explicit action permissions.
3. Web pairing: add a settings connection panel without redesigning existing UI. Browser-to-local communication needs a supported secure-origin strategy and browser compatibility tests; don't assume HTTPS website can freely call a plain HTTP localhost endpoint.
4. Shared tool routing: website chat should request desktop actions only when paired and online; companion executes them and returns structured results. The cloud app should degrade gracefully when companion is offline.
5. Capability groups in this order: status/pairing + desktop screen/vision; mouse/keyboard/app/file operations; browser and VS Code; voice/buddy; Gmail/documents/reminders; YouTube/games/image tools.
6. Test each capability on a clean Windows machine. Validate permissions, timeouts, cancellation, app-specific failures, privacy disclosure, and confirmations before making the integration broadly available.

## Current status
- Source ZIP inspected statically; the Python files passed syntax compilation without running the app.
- Portable standalone package built with secrets excluded and a template included. Launcher now uses its own directory and creates a local virtual environment.
- Website pairing and in-chat desktop dispatch are NOT implemented yet.
- API keys from the uploaded environment file are not copied into source, package, Git, or deployment configuration. Rotate exposed credentials.
