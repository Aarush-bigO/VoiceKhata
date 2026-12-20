"""Zero-dependency incremental JSON action stream parser.

Inspired by partial-json-parser and streaming tool-call executors: accepts
arbitrary token deltas (even split mid-key or mid-coordinate) and emits each
complete action object the instant its closing brace arrives, without waiting
for the rest of the model response or trailing prose.
"""

from __future__ import annotations

import json
from typing import Any


class IncrementalActionParser:
    """Incrementally extracts complete top-level JSON objects from streamed text."""

    def __init__(self) -> None:
        self._buffer: str = ""
        self._cursor: int = 0
        self._depth: int = 0
        self._start: int = -1
        self._in_string: bool = False
        self._escape: bool = False

    def feed(self, delta: str) -> list[dict[str, Any]]:
        """Append a streamed token delta and return any newly completed JSON objects."""
        if not delta:
            return []
        self._buffer += delta
        emitted: list[dict[str, Any]] = []

        while self._cursor < len(self._buffer):
            ch = self._buffer[self._cursor]
            self._cursor += 1

            if self._in_string:
                if self._escape:
                    self._escape = False
                elif ch == "\\":
                    self._escape = True
                elif ch == '"':
                    self._in_string = False
                continue

            if ch == '"':
                if self._depth > 0:
                    self._in_string = True
                continue

            if ch == "{":
                if self._depth == 0:
                    self._start = self._cursor - 1
                self._depth += 1
                continue

            if ch == "}" and self._depth > 0:
                self._depth -= 1
                if self._depth == 0 and self._start >= 0:
                    raw = self._buffer[self._start : self._cursor]
                    self._start = -1
                    try:
                        parsed = json.loads(raw)
                    except json.JSONDecodeError:
                        continue
                    if isinstance(parsed, dict) and "action" in parsed:
                        emitted.append(parsed)

        # Compact consumed prefix when no object is open so memory stays bounded.
        if self._depth == 0 and self._cursor > 0:
            self._buffer = self._buffer[self._cursor :]
            self._cursor = 0

        return emitted
