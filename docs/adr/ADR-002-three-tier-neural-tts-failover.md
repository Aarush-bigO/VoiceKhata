# ADR-002: 3-Tier Human Neural Voice Synthesis Failover Ladder

- **Status:** Accepted  
- **Context:** Paid cloud TTS providers (ElevenLabs, OpenAI Audio, Cartesia) introduce per-character billing walls and network latency that make free-tier merchant usage unsustainable. Simultaneously, our 5-avatar WebGL interface (`Three.js TalkingHead`) needs distinct, clear Hindi/Hinglish/English voices with audio buffer access for real-time facial viseme lip-syncing.  
- **Decision:** Implement a 3-tier zero-key audio waterfall in `backend/kokoro_tts.py` and `backend/main.py` (`/api/tts`), backed by an in-memory 64-entry LRU audio cache:  
  1. **Tier 1 (`Kokoro-82M FP16`):** Local ONNX weights (`backend/tts_models/kokoro-v1.0.fp16.onnx`) synthesizing `24 kHz` uncompressed WAV with RMS loudness normalization (`target_rms=0.135`) and Hinglish-to-Devanagari phonetic routing across 5 character voice recipes (`Riya`, `Chetana`, `Kabir`, `Meera`, `Kalpana`).  
  2. **Tier 2 (`Edge Neural HD`):** Automatic zero-key fallback (`SwaraNeural`, `NeerjaExpressiveNeural`, `MadhurNeural`, `NeerjaNeural`, `JennyNeural`).  
  3. **Tier 3 (`Native OS / Browser TTS`):** Local `macOS say` (`LEI16@22050` WAV) and browser Web Speech `SpeechSynthesis` offline safety net.  
- **Consequences:** Audio replies cost `$0/mo` with zero paid API keys, fail over automatically when offline or unconfigured, and play identically on cached repeat queries.
