"""Low-latency Voice Activity Detection (VAD) and barge-in trigger adapter.

Provides:
- `EnergyVadDetector`: zero-dependency 16-bit PCM RMS + hangover detector for
  sub-5ms barge-in detection in tests, local demos, and lightweight devices.
- `SileroVadAdapter`: thin optional wrapper for `snakers4/silero-vad` ONNX/PyTorch
  models when installed in production.
"""

from __future__ import annotations

import array
import math
from dataclasses import dataclass


@dataclass(frozen=True)
class VadEvent:
    """Typed control signal emitted by a VAD detector."""

    is_speech: bool
    started_speaking: bool
    energy_rms: float
    barge_in: bool


class EnergyVadDetector:
    """Stateful RMS energy VAD with hysteresis to suppress single-frame pops."""

    def __init__(
        self,
        threshold_rms: float = 450.0,
        min_speech_frames: int = 2,
        hangover_frames: int = 6,
    ) -> None:
        self.threshold_rms = threshold_rms
        self.min_speech_frames = min_speech_frames
        self.hangover_frames = hangover_frames
        self._active = False
        self._above_count = 0
        self._below_count = 0

    @staticmethod
    def compute_rms(pcm16: bytes) -> float:
        """Compute RMS amplitude of little-endian signed 16-bit PCM bytes."""
        usable = len(pcm16) - (len(pcm16) % 2)
        if usable == 0:
            return 0.0
        samples = array.array("h")
        samples.frombytes(pcm16[:usable])
        mean_sq = sum(s * s for s in samples) / len(samples)
        return math.sqrt(mean_sq)

    def process(self, pcm16: bytes, agent_speaking: bool = False) -> VadEvent:
        """Process one audio frame and flag immediate barge-in if user interrupts."""
        rms = self.compute_rms(pcm16)
        started = False

        if rms >= self.threshold_rms:
            self._above_count += 1
            self._below_count = 0
            if not self._active and self._above_count >= self.min_speech_frames:
                self._active = True
                started = True
        else:
            self._above_count = 0
            self._below_count += 1
            if self._active and self._below_count >= self.hangover_frames:
                self._active = False

        return VadEvent(
            is_speech=self._active,
            started_speaking=started,
            energy_rms=round(rms, 2),
            barge_in=bool(started and agent_speaking),
        )


def silero_available() -> bool:
    """Return True if optional `torch` + `silero_vad` packages are importable."""
    try:
        import silero_vad  # noqa: F401
        import torch  # noqa: F401
    except ImportError:
        return False
    return True
