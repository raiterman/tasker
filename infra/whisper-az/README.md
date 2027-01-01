# Free Self-Hosted Azerbaijani Whisper (Zero API Cost)

Tasker speaks the OpenAI-compatible `/v1/audio/transcriptions` protocol via `STT_BASE_URL`.
Recommended free open-source Azerbaijani fine-tunes:

| Model | Base | Notes |
| --- | --- | --- |
| **`hasan0v/whisper-turbo-az`** | `whisper-large-v3-turbo` (~0.8B) | ~10.9% WER / 2.86% CER on FLEURS-az. Supports `faster-whisper` (CTranslate2). Best speed/accuracy balance. |
| **`BuzzASR/azerbaijani`** | `whisper-large-v3` (~2B) | SOTA monolingual AZ model (EMNLP). Best accuracy if GPU is available. |
| **`LocalDoc/azerbaijani-whisper-small`** | `whisper-small` (~242M) | Best lightweight CPU model. GGML variant: `mirza234/azerbaijani-whisper-small-ggml` (`whisper.cpp`). |

## Option A — Groq Free Tier (Zero Setup, Cloud)
Set in **AI ayarları → Səs**:
- Base URL: `https://api.groq.com/openai/v1`
- Model: `whisper-large-v3-turbo`
Tasker automatically fails over to `whisper-large-v3` on `429` (combining both free per-model daily quotas).

## Option B — Local `speaches` / `faster-whisper` (Unlimited & Private)
```bash
docker run -d --name whisper-az -p 8000:8000 \
  ghcr.io/speaches-ai/speaches:latest-cpu
```
Then set Tasker's environment:
```bash
STT_BASE_URL=http://127.0.0.1:8000/v1
STT_MODEL=hasan0v/whisper-turbo-az
```
