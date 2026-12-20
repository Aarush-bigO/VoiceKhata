"""Real-time 30+ FPS screen capture adapter (python-mss compatible).

Uses `mss` (BoboTiG/python-mss) when installed to grab real desktop frames on
a worker thread via `asyncio.to_thread`, downsampling BGRA pixels straight into
a 9x8 grayscale grid for 64-bit dHash perceptual diffing. Falls back cleanly
when `mss` is not installed so tests and headless CI stay zero-dependency.
"""

from __future__ import annotations

import asyncio
import time
from collections.abc import AsyncIterator

from .dhash import compute_dhash, synthesize_ui_grid
from .engine import Frame


def downsample_bgra_to_grid(
    bgra: bytes,
    width: int,
    height: int,
    hash_size: int = 8,
) -> list[int]:
    """Nearest-neighbor downsample BGRA buffer into a (hash_size + 1) x hash_size luma grid."""
    cols = hash_size + 1
    rows = hash_size
    if width <= 0 or height <= 0 or len(bgra) < width * height * 4:
        raise ValueError("Invalid BGRA buffer dimensions")

    grid: list[int] = []
    for r in range(rows):
        src_y = min(height - 1, int((r + 0.5) * height / rows))
        row_offset = src_y * width * 4
        for c in range(cols):
            src_x = min(width - 1, int((c + 0.5) * width / cols))
            idx = row_offset + src_x * 4
            b = bgra[idx]
            g = bgra[idx + 1]
            red = bgra[idx + 2]
            # Fast integer BT.601 luminance approximation.
            luma = (77 * red + 150 * g + 29 * b) >> 8
            grid.append(luma)
    return grid


def mss_available() -> bool:
    """Return True if optional `mss` dependency is importable."""
    try:
        import mss  # noqa: F401
    except ImportError:
        return False
    return True


async def live_screen_stream(
    target_fps: float = 30.0,
    max_frames: int | None = None,
    monitor_index: int = 1,
) -> AsyncIterator[Frame]:
    """Stream real desktop frames at `target_fps` via python-mss.

    Raises RuntimeError with an actionable install hint if `mss` is absent.
    """
    try:
        import mss
    except ImportError as exc:
        raise RuntimeError("Install optional screen capture dependency: pip install mss") from exc

    interval = 1.0 / max(1.0, target_fps)
    frame_id = 0
    with mss.mss() as sct:
        monitor = sct.monitors[monitor_index]
        while max_frames is None or frame_id < max_frames:
            started = time.monotonic()
            shot = await asyncio.to_thread(sct.grab, monitor)
            grid = downsample_bgra_to_grid(bytes(shot.raw), shot.width, shot.height)
            dh = compute_dhash(grid)
            yield Frame.from_state(
                frame_id=frame_id,
                payload=f"{dh:016x}".encode(),
                layout_version=frame_id,
                target_coords=(shot.width // 2, shot.height // 2),
                action_label="observe",
                grayscale_grid=grid,
            )
            frame_id += 1
            elapsed = time.monotonic() - started
            if elapsed < interval:
                await asyncio.sleep(interval - elapsed)


async def synthetic_screen_stream(
    total_frames: int = 60,
    target_fps: float = 30.0,
) -> AsyncIterator[Frame]:
    """Deterministic fallback stream for headless demos and CI runs."""
    interval = 1.0 / max(1.0, target_fps)
    changes = {0, 12, 24, 42}
    layout_version = 0
    for idx in range(total_frames):
        if idx in changes:
            layout_version += 1
        jitter = idx if idx % 5 == 0 else 0
        yield Frame.from_state(
            frame_id=idx,
            payload=f"voicekhata:v{layout_version}:j={jitter}".encode(),
            layout_version=layout_version,
            target_coords=(420 + layout_version * 24, 240),
            action_label="click_save_entry",
            grayscale_grid=synthesize_ui_grid(layout_version, jitter_seed=jitter),
        )
        await asyncio.sleep(interval)
