"""Zero-dependency 64-bit perceptual difference hash (dHash) and SnapshotRef guard.

Replaces naive SHA-256 byte hashing so minor pixel noise (blinking cursors,
clock ticks, anti-aliasing shimmer) does not trigger wasted VLM calls.
"""

from __future__ import annotations

from dataclasses import dataclass


def compute_dhash(grayscale_grid: list[int], hash_size: int = 8) -> int:
    """Compute a 64-bit dHash from a flattened (hash_size + 1) x hash_size grayscale grid."""
    expected = (hash_size + 1) * hash_size
    if len(grayscale_grid) != expected:
        raise ValueError(f"Expected {expected} grayscale pixels for {hash_size + 1}x{hash_size} grid, got {len(grayscale_grid)}")

    value = 0
    row_width = hash_size + 1
    for row in range(hash_size):
        offset = row * row_width
        for col in range(hash_size):
            if grayscale_grid[offset + col + 1] > grayscale_grid[offset + col]:
                value |= 1 << (row * hash_size + col)
    return value


def dhash_hex(hash_value: int) -> str:
    """Format a 64-bit dHash integer as a fixed 16-char hex string."""
    return f"{hash_value:016x}"


def hamming_distance(a: int, b: int) -> int:
    """Return the bit-level Hamming distance between two 64-bit integer hashes."""
    return (a ^ b).bit_count()


def is_visually_changed(prev_hash: int | None, next_hash: int, threshold: int = 4) -> bool:
    """Return True only when the Hamming distance exceeds the noise threshold."""
    if prev_hash is None:
        return True
    return hamming_distance(prev_hash, next_hash) > threshold


def synthesize_ui_grid(
    layout_version: int,
    jitter_seed: int = 0,
    hash_size: int = 8,
) -> list[int]:
    """Generate a deterministic 9x8 grayscale UI frame grid for reproducible benchmarks.

    `layout_version` changes structural gradients (simulating modals, page loads,
    or row shifts). `jitter_seed` injects small local pixel noise (simulating a
    blinking cursor or spinner) that should stay under the dHash threshold.
    """
    row_width = hash_size + 1
    grid: list[int] = []
    for row in range(hash_size):
        for col in range(row_width):
            # Structural gradient shifts markedly when layout_version changes.
            base = ((row * 29 + col * 37 + layout_version * 73) ^ (layout_version * 41)) & 0xFF
            # Minor cursor/clock shimmer flips at most 1-2 bits (below threshold=4).
            if jitter_seed and row == 0 and col in (0, 1):
                if col == 0:
                    base = 200 if (jitter_seed % 2) else 100
                else:
                    base = 100 if (jitter_seed % 2) else 200
            grid.append(base)
    return grid


@dataclass(frozen=True)
class SnapshotRef:
    """Snapshot-qualified accessibility element reference (fail-closed on shift)."""

    element_id: str
    snapshot_id: int

    def format(self) -> str:
        return f"{self.element_id}@snap-{self.snapshot_id}"

    def is_valid_for(self, current_snapshot_id: int) -> bool:
        return self.snapshot_id == current_snapshot_id
