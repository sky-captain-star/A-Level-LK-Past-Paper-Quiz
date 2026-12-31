from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import json, os

ROOT = Path(__file__).resolve().parent
QUESTIONS = ROOT / "questions"

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)
    def do_GET(self):
        if self.path == "/api/question-files":
            files = sorted(p.name for p in QUESTIONS.glob("*.json") if p.is_file())
            body = json.dumps({"files": files}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

if __name__ == "__main__":
    os.chdir(ROOT)
    server = ThreadingHTTPServer(("127.0.0.1", 8000), Handler)
    print("Paper Practice Quiz is running at http://127.0.0.1:8000")
    print("Keep this window open. Press Ctrl+C to stop.")
    server.serve_forever()
