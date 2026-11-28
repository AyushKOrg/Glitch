"""Minimal localhost-only Glitch companion bridge (status/capability discovery).
No desktop actions are exposed by this initial bridge. Uses stdlib only.
"""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from os import environ
import json, secrets

HOST = "127.0.0.1"
PORT = int(environ.get("GLITCH_BRIDGE_PORT", "8765"))
TOKEN = environ.get("GLITCH_BRIDGE_TOKEN", "").strip()
ALLOWED_ORIGINS = {"https://glitch-k.vercel.app", "https://glitch.vercel.app"}

class Handler(BaseHTTPRequestHandler):
    server_version = "GlitchCompanionBridge/0.1"
    def _origin_ok(self):
        origin = self.headers.get("Origin", "")
        return not origin or origin in ALLOWED_ORIGINS
    def _send(self, status, payload, origin=None):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)
    def do_OPTIONS(self):
        origin = self.headers.get("Origin", "")
        if origin not in ALLOWED_ORIGINS:
            return self._send(403, {"error": "origin denied"})
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Vary", "Origin")
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.send_header("Access-Control-Max-Age", "300")
        self.end_headers()
    def do_GET(self):
        origin = self.headers.get("Origin", "")
        if not self._origin_ok():
            return self._send(403, {"error": "origin denied"}, origin)
        if self.path not in ("/health", "/status", "/capabilities"):
            return self._send(404, {"error": "not found"}, origin)
        if not TOKEN:
            return self._send(503, {"error": "bridge token is not configured"}, origin)
        supplied = self.headers.get("Authorization", "")
        if not secrets.compare_digest(supplied, "Bearer " + TOKEN):
            return self._send(401, {"error": "unauthorized"}, origin)
        if self.path == "/health":
            payload = {"ok": True, "service": "Glitch Desktop Companion", "version": "0.1", "bridge": "status-only"}
        else:
            payload = {"connected": True, "bridge": "status-only", "features": [], "notYetConnected": [
                "screen capture and visual reasoning", "OCR and UI element detection", "mouse and keyboard actions",
                "app/file operations", "browser automation", "voice and overlay", "Gmail and messaging", "reminders", "games"
            ], "note": "This bridge currently reports status only; no remote desktop actions are enabled."}
        return self._send(200, payload, origin)
    def log_message(self, fmt, *args):
        print("[GlitchBridge]", fmt % args)

if __name__ == "__main__":
    if not TOKEN:
        print("Set GLITCH_BRIDGE_TOKEN in your environment before launching.")
        raise SystemExit(2)
    print(f"Glitch companion status bridge listening on http://{HOST}:{PORT}")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
