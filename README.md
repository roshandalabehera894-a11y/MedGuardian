# MedGuardian — Autonomous Medical Bill, Prescription & Safety Auditor

> **A stateful, cyclic multi-agent healthcare safety, hospital billing audit, and elder-care companion** built for seniors (60+), families, and caregivers — combining live biomedical APIs, deterministic financial & dosage verification, an interactive talking AI agent, daily medicine & check-up alarms, and color-vision-accessible design.

---

## Live Links & Android App (`MedGuardian`)

| Resource | Link |
|---|---|
| **GitHub Repository** | https://github.com/roshandalabehera894-a11y/MedGuardian |
| **Web App (Live Cloud Deploy — One-Click Render)** | [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/roshandalabehera894-a11y/MedGuardian) (`https://medguardian-ai.onrender.com`) |
| **Web App (Local Full-Stack Server)** | `http://localhost:8000` (API Docs: `http://localhost:8000/docs`) |
| **Android App APK (`MedGuardian.apk`)** | [Download MedGuardian.apk](https://github.com/roshandalabehera894-a11y/MedGuardian/releases/latest/download/MedGuardian.apk) (`releases/MedGuardian.apk` — Android 8.0+ / API 26+, v2+v3 signed) |
| **Backend Source Code** | [`/backend`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/backend) |
| **Frontend Web App Source Code** | [`/frontend`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/frontend) |
| **Android App Source Code** | [`/android`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/android) |

---

## Why MedGuardian?

Elderly patients and their families routinely manage prescriptions from multiple specialists alongside complex itemized hospital bills. Two overlooked real-world problems happen every day:
1. **Silent Medication Conflicts & Cumulative Overdoses:** Regional brand names conceal overlapping active molecules (e.g., *Combiflam* + *Dolo 650* stacking daily Paracetamol/Acetaminophen, or NSAIDs colliding with dual blood thinners like *Ecosprin 75* + *Clopitab 75*).
2. **Unchecked Hospital Billing Errors & Brand Markups:** Duplicate diagnostic charges, multiplication errors, and 3×–5× markups over verified **Jan Aushadhi / NPPA / CGHS** reference rates go unchallenged.

**MedGuardian** solves both with a **stateful, cyclic 6-node LangGraph multi-agent system** that ingests up to 3 prescriptions/bills via **voice, live camera, photo, PDF, or text**, queries live NIH/FDA databases, runs 100% deterministic Python accounting & dosage math, autonomously self-corrects misspelled regional combo brands, speaks back clearly to elders, sets daily medicine & check-up alarms, and enforces a strict **Human-in-the-Loop (HITL)** approval gate before any external action.

---

## Tech Stack & Tools Used

### AI Development & Agent Engineering
- **Google Antigravity** — Primary agentic development environment used for end-to-end architecture, multi-agent engineering, automated verification, Android APK compilation, GitHub organization, and deployment setup.

### AI Models, Multimodal Vision, Voice & Orchestration
- **Google Gemini API (`google-genai` SDK)** — Multimodal Vision OCR & structured JSON extraction for prescriptions/bills, reasoning, and conversational elder-friendly voice responses (with `<untrusted_document>` prompt-injection fencing and resilient deterministic fallback).
- **LangGraph (`StateGraph`)** — Stateful cyclic multi-agent orchestration with conditional edges, autonomous Critic self-correction loops (`max_iterations = 3`), and a Human-in-the-Loop (HITL) execution gate.
- **Web Speech API & Web Audio API** — Low-latency browser speech recognition, spoken elder voice readouts, and pleasant medicine alarm chimes.

### Live Biomedical APIs & 3-Tier Medical Knowledge Base
- **NIH RxNorm REST API** — Real-time drug name normalization, active ingredient unpacking, and RxCUI resolution (`rxcui.json`, `approximateTerm.json`, `drugs.json` — strictly avoiding the retired 2024 `/interaction/list.json` endpoint).
- **OpenFDA Drug Label API** — Live FDA drug interaction warnings, boxed warnings, and dosing safety excerpts (`https://api.fda.gov/drug/label.json`) with transparent `live_api` vs `verified_local_fallback` source badges.
- **SQLite + `aiosqlite` + FTS5** — Deterministic local medical knowledge base containing 32+ Indian & global brand-to-generic mappings, FTS5 clinical dosing & geriatric 60+ monographs, high-risk drug-drug interaction rules, Jan Aushadhi / NPPA / CGHS reference prices, audit sessions, HITL idempotency keys, daily alarms, and adherence logs.

### Backend, Document Parsing & Exports
- **Python 3.12 + `uv`** — Fast, reproducible Python runtime and package management.
- **FastAPI + Uvicorn + Server-Sent Events (SSE)** — Async REST API and live real-time agent reasoning/telemetry streaming.
- **`httpx` & Pydantic** — Parallel async biomedical tool execution with 6-second per-tool timeouts and strict typed schemas.
- **`pypdf`** — Digital PDF hospital bill & prescription text extraction.
- **`reportlab`** — Downloadable Patient Safety & Hospital Bill Audit PDF dossier stamped with a SHA-256 verification digest.
- **`icalendar` (RFC 5545 `.ics`)** — Conflict-free daily medication schedules and weekly/monthly check-up reminders with built-in `VALARM` notifications.

### Frontend Web App, Android App & Accessibility
- **React 18 + Vite + Tailwind CSS + `lucide-react`** — Luminous Healthcare interface with instant toggling between **Elder (60+) Guided Mode** and **Split-Screen Live Agent Brain Mode** (animated 6-node cyclic SVG graph + SSE execution trace).
- **Color-Vision Deficiency (CVD) & Senior Accessibility Studio** — Scientifically tuned palettes (*Luminous Healthcare*, *Protanopia/Deuteranopia Red-Green Safe*, *Tritanopia Blue-Yellow Safe*, *Ultra High-Contrast Light*, *Calm Clinical Dark*), shape + icon + text badge redundancy, 60+ text scale (`Normal / Large / XL`), `Atkinson Hyperlegible` font toggle, reduced motion, and adjustable voice speed (`0.75×–1.2×`).
- **Native Android App (`/android` → `releases/MedGuardian.apk`)** — Compiled with Temurin JDK 21 & Android SDK (`aapt2`, `d8`, `zipalign`, `apksigner`), bundling the full Luminous Healthcare UI offline with native Camera, Microphone, File Picker, Notification permissions, and configurable API server endpoint.

### Testing, Version Control & Deployment
- **`pytest` + `pytest-asyncio`** — Automated test suite verifying the Critic self-correction loop, `max_iterations` cap, deterministic bill math, cumulative Paracetamol dose math, non-diagnostic safety guardrails, HITL idempotency, `.ics`/PDF exports, reminders, and talking voice AI.
- **Git & GitHub + Docker + Render (`render.yaml`)** — Cleanly separated monorepo hosting and single-container HTTPS cloud deployment.

---

## System Architecture Map

```mermaid
flowchart LR
    subgraph UI["Frontend Web & Android App (Elder 60+ Mode & Split-Screen Agent Brain)"]
        IN["Multimodal Intake<br/>Voice • Live Camera • PDF/Image • Text"]
        TALK["Interactive Talking AI<br/>Speech Input + Spoken Replies"]
        ALARM["Daily Medicine Alarms &<br/>Weekly/Monthly Check-Ups"]
        A11Y["Accessibility Studio<br/>CVD Palettes • 60+ Scale • Layout"]
        BRAIN["Live Agent Brain Panel<br/>Animated 6-Node Graph + SSE Trace"]
    end

    subgraph API["FastAPI Backend + SSE Stream"]
        GW["REST & SSE Gateway<br/>/api/audits • /api/voice • /api/reminders • /api/knowledge"]
    end

    subgraph GRAPH["LangGraph Cyclic StateGraph (max_iterations = 3)"]
        N1["1. Multimodal Intake Agent"]
        N2["2. Audit Planner Agent"]
        N3["3. Biomedical & Billing Tool Executor"]
        N4["4. Clinical Safety & Audit Critic"]
        N5["5. Care Plan & Dispute Composer"]
        N6["6. Human-in-the-Loop (HITL) Gate"]

        N1 --> N2 --> N3 --> N4
        N4 -- "Self-Correction Loop<br/>(Combo drug / OCR fix)" --> N2
        N4 -- "Verified & Safe" --> N5 --> N6
    end

    subgraph DATA["3-Tier Knowledge Base & Deterministic Engines"]
        T1["Tier 1: Live Biomedical APIs<br/>NIH RxNorm • OpenFDA Drug Labels"]
        T2["Tier 2: Deterministic Python & SQLite<br/>Brand Map • Dose Math • Bill Auditor • Jan Aushadhi"]
        T3["Tier 3: Clinical Monographs (FTS5)<br/>Dosing Limits • Geriatric 60+ Guidance"]
        EXP["Exporters: ReportLab PDF Dossier + .ics Alarms"]
    end

    UI <--> GW
    GW <--> GRAPH
    N3 <--> T1
    N3 <--> T2
    N3 <--> T3
    N5 --> EXP
```

---

## Repository Structure (Cleanly Separated)

```text
MedGuardian/
├── README.md                              # Complete project map, tools, links & setup guide
├── .env.example                           # Environment template (GEMINI_API_KEY, CLINICAL_API_MODE)
├── Dockerfile                             # Single-container production HTTPS build
├── render.yaml                            # One-click Render deployment manifest
├── releases/
│   └── MedGuardian.apk                    # Signed, verified Android APK (API 26+)
├── backend/                               # Python 3.12 + FastAPI + LangGraph + SQLite
│   ├── pyproject.toml
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                        # FastAPI server + static SPA mount
│   │   ├── config.py                      # Settings & timeouts
│   │   ├── db/                            # SQLite schema, FTS5 monographs, seed data & CRUD
│   │   ├── agent/                         # StateGraph, 6 nodes, Gemini client & safety guard
│   │   ├── tools/                         # RxNorm, OpenFDA, bill auditor, scheduler & generics
│   │   ├── services/                      # SSE broker, ReportLab PDF, demos & talking voice AI
│   │   └── routes/                        # audits, hitl, voice, reminders & knowledge routes
│   └── tests/                             # Full pytest + pytest-asyncio verification suite
├── frontend/                              # React 18 + Vite + Tailwind CSS Web App
│   ├── package.json
│   └── src/
│       ├── styles/themes.css              # 5 CVD-safe & Luminous Healthcare palettes
│       ├── context/AccessibilityContext.tsx
│       ├── hooks/useAuditStream.ts        # Live SSE stream client
│       └── components/                    # Hero/Intake, Audit Results, Agent Brain, Voice,
│                                          # Alarms/Check-ups, Knowledge DB, Camera, Settings
└── android/                               # Native Android Studio / SDK project
    ├── settings.gradle
    ├── build.gradle
    ├── build_apk.sh                       # Reproducible signed APK build script
    └── app/src/main/                      # AndroidManifest, MainActivity.java, icons & assets
```

---

## Built-In One-Click Hackathon Demo Scenarios

1. **Elderly Parent: Dual Prescriptions + Inflated Hospital Bill (Flagship Demo):**
   - Cardiology (`Ecosprin 75`, `Clopitab 75`, `Atorva 20`) + Ortho (`Combflam` OCR typo, `Dolo 650 TID`, `Shelcal 500`) + Hospital Bill (duplicate CBC charge, multiplication error `2 × ₹3,500` billed as `₹10,500`, and 4× consumable/IV markups).
   - Triggers **Critic Self-Correction Loop (Iter 1 → Iter 2)** → unpacks `Combflam` → `Combiflam` (`Ibuprofen 400mg + Acetaminophen 325mg`), flags **NSAID + Dual Antiplatelet GI bleeding risk**, computes **2,925 mg/day cumulative Paracetamol**, and exposes **₹9,070 in verifiable hospital bill errors**.
2. **Thyroid & Antibiotic Timing Conflict + Generic Savings:**
   - `Thyronorm 50mcg` + `Shelcal 500` + `Augmentin 625` + `Pan-D` → resolves 4-hour Calcium/Thyroid absorption conflict, syncs to daily spoken alarms / `.ics`, and calculates Jan Aushadhi generic savings.
3. **Clean Prescription & Accurate Bill (Calibration Control):**
   - `Telma 40` + `Glycomet 500` + accurate clinic bill → stays calibrated with `LOW_RISK`, ₹0 false-positive billing alerts, and a clean daily timeline.

---

## Quick Local Run & Verification

```bash
# 1. Configure environment (optional — works out-of-the-box with resilient fallback; add GEMINI_API_KEY for live Gemini Vision/LLM)
cp .env.example .env

# 2. Run Backend (Python 3.12 via uv)
cd backend
uv sync --python 3.12
uv run pytest -v
uv run uvicorn app.main:app --reload --port 8000

# 3. Run Frontend Dev Server (or open http://localhost:8000 directly after building)
cd frontend
npm install
npm run build
npm run dev

# 4. Rebuild Signed Android APK (releases/MedGuardian.apk)
bash android/build_apk.sh
```

---

## Clinical Safety Notice
MedGuardian is an **informational decision-support and billing transparency tool**. It does **not** diagnose medical conditions or replace a licensed physician or pharmacist. Never stop, skip, or change a prescribed medication without consulting your doctor.
