"""Concurrent observe/listen/infer/execute runtime for computer-use agents."""

from .dhash import (
    SnapshotRef,
    compute_dhash,
    dhash_hex,
    hamming_distance,
    is_visually_changed,
    synthesize_ui_grid,
)
from .engine import (
    ActionCommand,
    AgentMetrics,
    ConcurrentComputerUseAgent,
    Frame,
    IntentChunk,
    IntentState,
    LatestFrameSlot,
    SequentialComputerUseAgent,
    perceptual_fingerprint,
)
from .stream_parser import IncrementalActionParser

__all__ = [
    "ActionCommand",
    "AgentMetrics",
    "ConcurrentComputerUseAgent",
    "Frame",
    "IncrementalActionParser",
    "IntentChunk",
    "IntentState",
    "LatestFrameSlot",
    "SequentialComputerUseAgent",
    "SnapshotRef",
    "compute_dhash",
    "dhash_hex",
    "hamming_distance",
    "is_visually_changed",
    "perceptual_fingerprint",
    "synthesize_ui_grid",
]
