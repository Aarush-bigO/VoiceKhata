"""Concurrent observe/listen/infer/execute runtime for computer-use agents."""

from .capture import downsample_bgra_to_grid, mss_available, synthetic_screen_stream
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
from .playwright_adapter import AXNode, AXSnapshotStore, playwright_available
from .safety_probe import ProbeDecision, RiskLevel, SafetyProbe
from .stream_parser import IncrementalActionParser
from .vad import EnergyVadDetector, VadEvent, silero_available

__all__ = [
    "AXNode",
    "AXSnapshotStore",
    "ActionCommand",
    "AgentMetrics",
    "ConcurrentComputerUseAgent",
    "EnergyVadDetector",
    "Frame",
    "IncrementalActionParser",
    "IntentChunk",
    "IntentState",
    "LatestFrameSlot",
    "ProbeDecision",
    "RiskLevel",
    "SafetyProbe",
    "SequentialComputerUseAgent",
    "SnapshotRef",
    "VadEvent",
    "compute_dhash",
    "dhash_hex",
    "downsample_bgra_to_grid",
    "hamming_distance",
    "is_visually_changed",
    "mss_available",
    "perceptual_fingerprint",
    "playwright_available",
    "silero_available",
    "synthesize_ui_grid",
    "synthetic_screen_stream",
]
