# Developer Installation Guide

Welcome to **APoRia VoxTrace**. Follow these steps to set up the project locally on your machine.

## Prerequisites

- **Python 3.12+** (tested with Python 3.12 on Windows)
- **Git**
- An **Azure AI Speech** API key and region (`centralindia`)
- A working microphone (optional — only needed for live mic tests)

## 1. Clone the Repository

```bash
git clone https://github.com/Lavaonice/VoxTrace-by-APoRia-.git
cd VoxTrace-by-APoRia-
```

## 2. Set Up a Virtual Environment (Recommended)

**Windows (PowerShell):**
```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
```

## 3. Install Python Dependencies

```bash
pip install -r backend/requirements.txt
```

Installed packages:
- `python-dotenv`
- `azure-cognitiveservices-speech`

## 4. Configure Local Environment Variables

Copy the template file to `.env`:

**PowerShell:**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux:**
```bash
cp .env.example .env
```

Open `.env` and fill in your real credentials:

```dotenv
AZURE_SPEECH_KEY=your_actual_api_key
AZURE_SPEECH_REGION=centralindia
```

> **Security rule:** Never commit `.env` (or any copy containing real keys) to Git, even while the repository is private. `.gitignore` already excludes `.env` and `.env.*` while keeping `.env.example`.

## 5. Verify Your Azure Speech Connection

```bash
python backend/speech_config.py
```

Expected output:
```text
Azure SpeechConfig initialized for region: centralindia
```

*(Note: this verifies `.env` loading and SDK config initialization; it does not call the live Azure endpoint.)*

## 6. Run the Live API Benchmark Scripts

These scripts call the live Azure Speech API to check connectivity, inspect response schemas, and run synthetic benchmarks (they are exploratory benchmarks, not automated pass/fail unit tests). Use `-X utf8` on Windows so non-Latin scripts (Korean, Chinese, Arabic, Hindi, etc.) render cleanly.

```bash
# Automated API check via Azure Neural TTS (no microphone required)
python -X utf8 tests/test_pronunciation_en.py --mode synth
python -X utf8 tests/test_pronunciation_ko.py --mode synth

# Interactive microphone test (read the printed sentence aloud)
python -X utf8 tests/test_pronunciation_en.py
python -X utf8 tests/test_pronunciation_ko.py

# Assess a pre-recorded WAV file
python -X utf8 tests/test_pronunciation_en.py --mode file --file path/to/audio.wav

# 10-language capability check (or pass specific locales)
python -X utf8 tests/test_pronunciation_multilang.py
python -X utf8 tests/test_pronunciation_multilang.py zh-CN fa-IR ps-AF

# 12-language scenario suite (baseline, mispronunciation, omission, insertion, slow pauses, 5x consistency)
python -X utf8 tests/test_scenarios_12lang.py
```

## Troubleshooting

- **`Missing AZURE_SPEECH_KEY or AZURE_SPEECH_REGION`**: Make sure `.env` exists in the repo root (same level as `README.md`) and both variables are set.
- **Garbled Korean/Hindi/Arabic output in Windows terminal**: Run Python with `-X utf8`.
- **Microphone / `NoMatch`**: Verify your OS default recording device is active and permitted for terminal apps.
- **Live Azure TTS/STT quota**: Batch scripts (`test_pronunciation_multilang.py`, `test_scenarios_12lang.py`) run sequentially to avoid throttling; the 12-language scenario suite makes ~100+ API calls.

## Repository Structure

```text
VoxTrace-by-APoRia-/
├── README.md                         # Project overview and doc index
├── DEVELOPER_INSTALLATION_GUIDE.md   # This setup guide
├── CONTRIBUTORS.md
├── AI_DISCLOSURE.md
├── docs/                             # v0.3 engineering & research documentation
│   ├── README.md                     # Documentation index (start here)
│   ├── PROJECT_VISION.md
│   ├── ARCHITECTURE.md
│   ├── AGENT_DESIGN.md
│   ├── MEMORY_DESIGN.md
│   ├── API_AND_DATA_CONTRACTS.md
│   ├── SPEECH_ASSESSMENT.md
│   ├── EVALUATION.md
│   ├── DEPLOYMENT.md
│   ├── SECURITY_AND_PRIVACY.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── RESEARCH_ROADMAP.md
│   ├── SOURCES.md
│   ├── CHANGELOG.md
│   └── benchmarks/                   # Compact benchmark JSON summaries & CSV tables
├── frontend/
├── backend/
│   ├── requirements.txt
│   └── speech_config.py
├── tests/                            # Live API benchmark/experiment scripts (raw JSON outputs gitignored)
│   ├── pronunciation_helper.py
│   ├── test_pronunciation_en.py
│   ├── test_pronunciation_ko.py
│   ├── test_pronunciation_multilang.py
│   ├── test_pronunciation_scenarios.py
│   └── test_scenarios_12lang.py
├── .env                              # Local only (gitignored)
├── .env.example                      # Safe template for GitHub
└── .gitignore
```
