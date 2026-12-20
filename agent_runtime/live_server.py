"""Zero-dependency HTTP server exposing live agent status and benchmark execution.

Run with:
    python3 -m agent_runtime.live_server
Then open http://127.0.0.1:8765/
"""

from __future__ import annotations

import asyncio
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .benchmark import run_benchmarks
from .capture import mss_available
from .playwright_adapter import playwright_available
from .vad import silero_available

ROOT = Path(__file__).resolve().parent


def runtime_capabilities() -> dict[str, bool]:
    return {
        "python_mss_capture": mss_available(),
        "silero_vad_onnx": silero_available(),
        "playwright_axtree": playwright_available(),
        "zero_dep_dhash": True,
        "zero_dep_streaming_parser": True,
        "zero_dep_safety_probe": True,
        "zero_dep_energy_vad": True,
    }


class AgentDemoHandler(BaseHTTPRequestHandler):
    def _send_json(self, payload: dict[str, object], status: int = 200) -> None:
        raw = json.dumps(payload, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:  # noqa: N802
        if self.path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return

        if self.path in ("/", "/demo.html"):
            html = (ROOT / "demo.html").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(html)))
            self.end_headers()
            self.wfile.write(html)
            return

        if self.path == "/api/status":
            self._send_json({"ok": True, "capabilities": runtime_capabilities()})
            return

        if self.path == "/api/benchmark":
            report = asyncio.run(run_benchmarks())
            self._send_json(report)
            return

        self._send_json({"error": "not_found"}, status=404)

    def log_message(self, format: str, *args: object) -> None:
        return


def main(host: str = "127.0.0.1", port: int = 8765) -> None:
    server = ThreadingHTTPServer((host, port), AgentDemoHandler)
    print(f"VoiceKhata concurrent agent demo server running at http://{host}:{port}/")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
