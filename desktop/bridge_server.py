"""Glitch local companion bridge. Bound to loopback; token-authenticated.
Initial remote-chat dispatch uses the friend's process_question/tool loop.
Consequential tool confirmations continue to be handled by the desktop agent.
"""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from os import environ
from pathlib import Path
import json, secrets, threading, uuid, time, io, contextlib, sys
try:
    from dotenv import load_dotenv
    load_dotenv()
except ImportError:
    pass

HOST = "127.0.0.1"
PORT = int(environ.get("GLITCH_BRIDGE_PORT", "8765"))
TOKEN = environ.get("GLITCH_BRIDGE_TOKEN", "").strip()
ROOT = Path(__file__).resolve().parent
DEFAULT_AGENT_ROOT = ROOT if (ROOT / "main.py").exists() else ROOT.parent
AGENT_ROOT = Path(environ.get("GLITCH_AGENT_ROOT", str(DEFAULT_AGENT_ROOT))).resolve()
ALLOWED_ORIGINS = {"https://glitch-k.vercel.app", "https://glitch.vercel.app"}
jobs = {}
jobs_lock = threading.Lock()
agent_lock = threading.Lock()
CAPABILITIES = [
  "pc_control", "screenshot_visual_reasoning", "ocr_ui_detection", "overlay_buddy",
  "voice_conversation", "wake_listen", "mouse_keyboard", "windows_apps_files",
  "local_code_execution", "vscode_automation", "browser_automation", "youtube_search_transcripts",
  "games", "reminders", "gmail", "messaging", "visual_cards_pointing", "screen_zoom"
]

def run_agent_turn(job_id, prompt):
    try:
        if not (AGENT_ROOT / "main.py").exists():
            raise RuntimeError("Agent source not found. Set GLITCH_AGENT_ROOT to the extracted friend-agent folder.")
        with agent_lock:
            sys.path.insert(0, str(AGENT_ROOT))
            import main as agent
            # Agent initialization is lazy; initialize databases on first request.
            try: agent.init_all_mode_databases()
            except Exception: pass
            output = io.StringIO()
            class Tee:
                def __init__(self, real, capture): self.real, self.capture = real, capture
                def write(self, value): self.real.write(value); self.capture.write(value); return len(value)
                def flush(self): self.real.flush(); self.capture.flush()
            scheme = agent.get_color_scheme("default")
            with contextlib.redirect_stdout(Tee(sys.__stdout__, output)), contextlib.redirect_stderr(Tee(sys.__stderr__, output)):
                agent.process_question("Web user", scheme, prompt)
            captured = output.getvalue()
        # Extract a human-readable assistant output from the terminal transcript.
        lines = [line.strip() for line in captured.splitlines() if line.strip()]
        reply = ""
        for i, line in enumerate(lines):
            if line.startswith("Glitch:"):
                reply = line[len("Glitch:"):].strip()
                if not reply and i + 1 < len(lines): reply = lines[i + 1]
        if not reply:
            reply = captured[-6000:] if captured else "Agent completed, but no response text was captured."
        with jobs_lock:
            jobs[job_id].update(status="completed", result=reply[:12000], completed=time.time())
    except Exception as exc:
        with jobs_lock:
            jobs[job_id].update(status="error", error=str(exc)[:1500], completed=time.time())

class Handler(BaseHTTPRequestHandler):
    server_version = "GlitchCompanionBridge/0.2"
    def _origin(self):
        return self.headers.get("Origin", "")
    def _send(self, status, payload, origin=None):
        body=json.dumps(payload).encode()
        self.send_response(status); self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Content-Length",str(len(body))); self.send_header("Cache-Control","no-store")
        if origin in ALLOWED_ORIGINS: self.send_header("Access-Control-Allow-Origin",origin); self.send_header("Vary","Origin")
        self.end_headers(); self.wfile.write(body)
    def _authorized(self):
        return TOKEN and secrets.compare_digest(self.headers.get("Authorization",""),"Bearer "+TOKEN)
    def do_OPTIONS(self):
        o=self._origin()
        if o not in ALLOWED_ORIGINS: return self._send(403,{"error":"origin denied"})
        self.send_response(204); self.send_header("Access-Control-Allow-Origin",o); self.send_header("Vary","Origin")
        self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers","Authorization, Content-Type")
        self.send_header("Access-Control-Max-Age","300"); self.end_headers()
    def do_GET(self):
        o=self._origin()
        if o and o not in ALLOWED_ORIGINS: return self._send(403,{"error":"origin denied"})
        if not self._authorized(): return self._send(401,{"error":"unauthorized"},o)
        if self.path=="/health": return self._send(200,{"ok":True,"service":"Glitch Desktop Companion","version":"0.2","connected":True},o)
        if self.path=="/capabilities": return self._send(200,{"connected":True,"features":CAPABILITIES,"dispatch":"agent tool-loop"},o)
        if self.path.startswith("/jobs/"):
            jid=self.path.split("/",2)[-1]
            with jobs_lock: job=jobs.get(jid)
            return self._send(200,job or {"error":"job not found"},o)
        return self._send(404,{"error":"not found"},o)
    def do_POST(self):
        o=self._origin()
        if o and o not in ALLOWED_ORIGINS: return self._send(403,{"error":"origin denied"})
        if not self._authorized(): return self._send(401,{"error":"unauthorized"},o)
        if self.path!="/chat": return self._send(404,{"error":"not found"},o)
        try:
            length=int(self.headers.get("Content-Length","0"))
            if length<1 or length>20000: return self._send(413,{"error":"request size limit"},o)
            payload=json.loads(self.rfile.read(length))
            prompt=payload.get("prompt","")
            if not isinstance(prompt,str) or not prompt.strip() or len(prompt)>12000: return self._send(400,{"error":"prompt must be 1-12000 characters"},o)
        except Exception: return self._send(400,{"error":"invalid JSON request"},o)
        jid=uuid.uuid4().hex
        with jobs_lock: jobs[jid]={"id":jid,"status":"queued","created":time.time()}
        threading.Thread(target=run_agent_turn,args=(jid,prompt.strip()),daemon=True).start()
        return self._send(202,{"jobId":jid,"status":"queued","poll":"/jobs/"+jid},o)
    def log_message(self,fmt,*args): print("[GlitchBridge]",fmt%args)

if __name__=="__main__":
    if not TOKEN: print("Set GLITCH_BRIDGE_TOKEN before launching."); raise SystemExit(2)
    print("Glitch bridge listening on http://127.0.0.1:%d" % PORT)
    print("Agent source folder:",AGENT_ROOT)
    ThreadingHTTPServer((HOST,PORT),Handler).serve_forever()
