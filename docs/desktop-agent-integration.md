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
2. Local companion service: authenticated loopback API, health/capability status, queued chat jobs, and desktop-agent dispatch. It binds only to 127.0.0.1 and uses a random local token. Desktop actions run on the PC and keep the friend's terminal confirmation prompts visible.
3. Web pairing: a sidebar Desktop Companion panel and modal now pair by token; it stores the token in sessionStorage only. Browser local-network access to localhost is browser-dependent and needs user permission/testing.
4. Shared tool routing: likely desktop-action prompts route from web chat to localhost, enqueue a job, poll the result, and return it into the current chat. If disconnected, Glitch returns a connection message.
5. Capability groups in this order: status/pairing + desktop screen/vision; mouse/keyboard/app/file operations; browser and VS Code; voice/buddy; Gmail/documents/reminders; YouTube/games/image tools.
6. Test each capability on a clean Windows machine. Validate permissions, timeouts, cancellation, app-specific failures, privacy disclosure, and confirmations before making the integration broadly available.

## Current status
- Source ZIP inspected statically; the Python files passed syntax compilation without running the app.
- Portable standalone package built with secrets excluded and a template included. Launcher now uses its own directory and creates a local virtual environment.
- Web pairing panel, token session storage, capability check, desktop prompt routing, and local queued chat dispatch are implemented in source. Desktop module execution still depends on local setup and agent/provider configuration.
- API keys are not copied into source, package, Git, or deployment configuration. Enter a provider key locally in the companion .env; rotate previously exposed keys. No production deployment or live-PC test is verified yet.
