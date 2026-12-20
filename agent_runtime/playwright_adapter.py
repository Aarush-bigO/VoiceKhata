"""Playwright AXTree snapshot adapter (browser-use / playwright-python pattern).

Builds compact snapshot-qualified element references (`element_id@snap-N`) from
DOM/accessibility nodes and verifies target freshness right before clicking so
stale coordinates fail closed. Works with optional `playwright` installed or
against in-memory snapshots in unit tests.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Any

from .dhash import SnapshotRef


@dataclass(frozen=True)
class AXNode:
    """Compact accessibility node sent to the model instead of raw HTML."""

    element_id: str
    role: str
    name: str
    x: int
    y: int
    snapshot_id: int

    @property
    def ref(self) -> SnapshotRef:
        return SnapshotRef(element_id=self.element_id, snapshot_id=self.snapshot_id)

    def to_prompt_line(self) -> str:
        return f"[{self.ref.format()}] {self.role} \"{self.name}\" @ ({self.x}, {self.y})"


class AXSnapshotStore:
    """Tracks the latest accessibility snapshot and rejects stale element refs."""

    def __init__(self) -> None:
        self.snapshot_id: int = 0
        self.state_hash: str = ""
        self._nodes: dict[str, AXNode] = {}

    def ingest(self, raw_elements: list[dict[str, Any]]) -> list[AXNode]:
        """Store a new UI snapshot; bumps snapshot_id only if structure changed."""
        canonical = json.dumps(raw_elements, sort_keys=True, separators=(",", ":"))
        digest = hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]
        if digest == self.state_hash:
            return list(self._nodes.values())

        self.snapshot_id += 1
        self.state_hash = digest
        self._nodes = {}
        nodes: list[AXNode] = []
        for idx, item in enumerate(raw_elements):
            eid = str(item.get("id") or f"el_{idx}")
            node = AXNode(
                element_id=eid,
                role=str(item.get("role", "button")),
                name=str(item.get("name", "")),
                x=int(item.get("x", 0)),
                y=int(item.get("y", 0)),
                snapshot_id=self.snapshot_id,
            )
            self._nodes[eid] = node
            nodes.append(node)
        return nodes

    def verify_ref(self, ref_str: str) -> tuple[bool, AXNode | None, str]:
        """Verify `element_id@snap-N` against the current live snapshot."""
        if "@snap-" not in ref_str:
            return False, None, "malformed_ref"
        element_id, snap_part = ref_str.rsplit("@snap-", 1)
        try:
            snap_id = int(snap_part)
        except ValueError:
            return False, None, "invalid_snapshot_id"

        if snap_id != self.snapshot_id:
            return False, None, f"stale_snapshot:{snap_id}!={self.snapshot_id}"
        node = self._nodes.get(element_id)
        if node is None:
            return False, None, f"missing_element:{element_id}"
        return True, node, "ok"


def playwright_available() -> bool:
    """Return True if optional `playwright` package is importable."""
    try:
        import playwright.async_api  # noqa: F401
    except ImportError:
        return False
    return True
