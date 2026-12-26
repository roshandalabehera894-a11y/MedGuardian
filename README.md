# MedGuardian — Autonomous Medical Bill, Prescription & Safety Auditor

> **A stateful, cyclic multi-agent healthcare safety, hospital billing audit, and elder-care companion** co-built by **Roshan Dalabehera (`@roshandalabehera894-a11y`) & Google Antigravity** for seniors (60+), families, and caregivers — combining live biomedical verification, deterministic financial & dosage math, an interactive talking AI agent, daily medicine & check-up alarms, Google/Facebook/Apple/Email accounts, and color-vision-accessible luxury design.

---

## Live Links & Android App (`MedGuardian`)

| Resource | Link |
|---|---|
| **GitHub Repository** | https://github.com/roshandalabehera894-a11y/MedGuardian |
| **Web App (Live Hosted on Render)** | **https://medguardian-1xej.onrender.com** (API Docs: https://medguardian-1xej.onrender.com/docs) |
| **Android App APK (`MedGuardian.apk`)** | [Download MedGuardian.apk (Release v1.0.0)](https://github.com/roshandalabehera894-a11y/MedGuardian/releases/latest/download/MedGuardian.apk) (`Android 8.0+ / API 26+`, v2+v3 signed, connected to `https://medguardian-1xej.onrender.com`) |
| **Web App (Local Full-Stack Server)** | `http://localhost:8000` (API Docs: `http://localhost:8000/docs`) |
| **Backend Source Code** | [`/backend`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/backend) |
| **Frontend Web App Source Code** | [`/frontend`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/frontend) |
| **Android App Source Code** | [`/android`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/android) |

---

## Why MedGuardian?

Elderly patients (60+) and their families routinely juggle prescriptions from multiple specialists alongside complex, opaque itemized hospital bills. Two overlooked real-world problems happen every day:

1. **Silent Medication Conflicts & Cumulative Overdoses:** Regional and combination brand names conceal overlapping active molecules (for example, *Combiflam* + *Dolo 650* stacking **2,925+ mg/day** of Paracetamol/Acetaminophen, or NSAIDs colliding with dual blood thinners like *Ecosprin 75* + *Clopitab 75*, elevating gastrointestinal bleeding risk).
2. **Unchecked Hospital Billing Errors & Brand Markups:** Duplicate diagnostic tests, quantity × unit-rate arithmetic mistakes, and 3×–5× markups over published **Jan Aushadhi / NPPA / CGHS** ceilings routinely go unnoticed and unchallenged.

**MedGuardian** addresses both with a **stateful, cyclic 6-node LangGraph multi-agent system**—not a simple chatbot or linear prompt chain. It ingests up to 3 prescriptions and bills via **live camera, voice, photo, PDF, or text**, verifies active ingredients against live NIH RxNorm & OpenFDA APIs, runs **100% deterministic Python accounting and dosage math**, autonomously self-corrects misspelled regional combo brands through a Critic feedback loop, speaks plain-language answers right beneath the scan box, schedules daily medicine & check-up alarms, and pauses at an **idempotent Human-in-the-Loop (HITL) approval gate** before any external dispatch.

---

## Tech Stack & Tools Used

### Co-Built Collaboration (Human + AI Engineering)
- **Roshan Dalabehera (`@roshandalabehera894-a11y`) & Google Antigravity** — Co-engineered collaboratively from idea to live production: combining Roshan’s real-world healthcare problem vision, senior-first (60+) luxury UI/UX direction, accessibility & daily care workflow design, and hackathon strategy with **Google Antigravity** as our AI engineering partner across cyclic LangGraph orchestration, biomedical tooling, automated verification (`9/9 pytest`), native Android APK packaging, GitHub organization, and cloud deployment.

### AI Models, Multimodal Vision, Voice & Orchestration
- **Google Gemini API (`google-genai` SDK)** — Multimodal Vision OCR & structured JSON extraction for handwritten/printed prescriptions and hospital bills, clinical reasoning, and natural elder-friendly spoken responses (with `<untrusted_document>` prompt-injection fencing and resilient deterministic fallback).
- **LangGraph (`StateGraph`)** — Stateful cyclic multi-agent orchestration featuring conditional edges, autonomous Critic self-correction loops (`max_iterations = 3`), and a Human-in-the-Loop (HITL) execution gate.
- **Web Speech API & Web Audio API** — Low-latency browser speech recognition, clear elder-paced spoken answers (`0.75×–1.2×`), and pleasant medicine alarm chimes.

### Live Biomedical APIs & 3-Tier Medical Knowledge Base
- **NIH RxNorm REST API** — Live drug name normalization, active molecule unpacking, and RxCUI resolution (`rxcui.json`, `approximateTerm.json`, `drugs.json` — strictly avoiding the retired 2024 `/interaction/list.json` endpoint).
- **OpenFDA Drug Label API** — Live FDA drug interaction warnings, boxed warnings, and dosing safety excerpts (`https://api.fda.gov/drug/label.json`) with transparent `Live API`, `Python Math`, and `Verified Local` source badges.
- **SQLite + `aiosqlite` + FTS5** — Local deterministic medical database containing 32+ Indian & global brand-to-generic mappings, FTS5 clinical dosing & senior (60+) monographs, high-risk interaction rules, Jan Aushadhi / NPPA / CGHS reference pricing, user accounts/sessions, audit sessions, HITL idempotency keys, daily alarms, and 7-day adherence logs.

### Backend, Document Parsing & Exporters
- **Python 3.12 + `uv`** — Fast, reproducible Python runtime and package management.
- **FastAPI + Uvicorn + Server-Sent Events (SSE)** — Async REST API, salted PBKDF2 + OAuth account system (Google, Facebook, Apple, Email, Guest), and real-time agent reasoning/telemetry streaming.
- **`httpx` & Pydantic** — Parallel async biomedical tool execution with 6-second per-tool timeouts and strict typed schemas.
- **`pypdf`** — Digital PDF hospital bill & prescription text extraction.
- **`reportlab`** — Downloadable Patient Safety & Hospital Bill Audit PDF dossier stamped with a SHA-256 verification digest.
- **`icalendar` (RFC 5545 `.ics`)** — Conflict-free daily medication schedules and weekly/monthly check-up reminders with built-in `VALARM` notifications.

### Frontend Web App, Android App & Accessibility
- **React 18 + Vite + Tailwind CSS + `lucide-react`** — Luxury glassmorphic sapphire-botanical bento interface featuring a crisp vertical icon rail, immediate beneath-the-scan plain-language answer & audio player, and one-click toggling between **Elder (60+) Guided Mode** and **Split-Screen Live Agent Brain Mode**.
- **Color-Vision Deficiency (CVD) & Senior Accessibility Studio** — 5 scientifically tuned themes (*Luminous Healthcare*, *Protanopia/Deuteranopia Red-Green Safe*, *Tritanopia Blue-Yellow Safe*, *Ultra High-Contrast Light*, *Calm Clinical Dark*), shape + icon + text redundancy, 60+ XL text scaling, `Atkinson Hyperlegible` font toggle, reduced motion, and adjustable voice speed.
- **Native Android App (`/android` → `MedGuardian.apk`)** — Compiled with Temurin JDK 21 & Android SDK (`aapt2`, `d8`, `zipalign`, `apksigner`), bundling the full Luxury UI offline with native Camera, Microphone, File Picker, and Notification permissions pre-wired to `https://medguardian-1xej.onrender.com`.

### Testing, Version Control & Deployment
- **`pytest` + `pytest-asyncio`** — **9/9 passing automated tests** verifying the Critic self-correction loop, `max_iterations` cap, deterministic bill math, cumulative Paracetamol dose math, non-diagnostic safety guardrails, HITL idempotency, `.ics`/PDF exports, reminders, talking voice AI, and authentication flows.
- **Git & GitHub + Docker + Render (`render.yaml`)** — Cleanly separated monorepo hosting and single-container live HTTPS cloud deployment.

---

## System Architecture Map

```mermaid
flowchart LR
    subgraph UI["Frontend Web & Android App (Luxury Elder 60+ Mode & Split-Screen Agent Brain)"]
        IN["1-Tap Scan Station<br/>Live Camera • Voice • PDF/Image • Text"]
        ANS["Immediate Beneath-Scan Answer<br/>Plain-Language Summary + Audio Player"]
        TALK["Interactive Talking AI<br/>Speech Input + Spoken Replies"]
        ALARM["Daily Medicine Alarms &<br/>Weekly/Monthly Check-Ups"]
        AUTH["Account System<br/>Google • Facebook • Apple • Email • Guest"]
        A11Y["Accessibility Studio<br/>CVD Palettes • 60+ Scale • Layout"]
        BRAIN["Live Agent Brain Panel<br/>Animated 6-Node Graph + SSE Trace"]
    end

    subgraph API["FastAPI Backend + SSE Stream"]
        GW["REST & SSE Gateway<br/>/api/audits • /api/auth • /api/voice • /api/reminders • /api/knowledge"]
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
├── README.md                              # Complete project overview, architecture, links & setup
├── .env.example                           # Environment template (GEMINI_API_KEY, CLINICAL_API_MODE)
├── Dockerfile                             # Single-container production HTTPS build
├── render.yaml                            # Render Blueprint deployment configuration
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
│   │   └── routes/                        # audits, auth, hitl, voice, reminders & knowledge routes
│   └── tests/                             # 9/9 passing pytest + pytest-asyncio verification suite
├── frontend/                              # React 18 + Vite + Tailwind CSS Luxury Web App
│   ├── package.json
│   └── src/
│       ├── styles/themes.css              # 5 CVD-safe & Luxury Botanical Healthcare palettes
│       ├── context/AccessibilityContext.tsx
│       ├── hooks/useAuditStream.ts        # Live SSE stream client
│       └── components/                    # Luxury Hero, Beneath-Scan Output, Agent Brain SVG,
│                                          # Talking AI, Alarms, Knowledge DB, Auth, Camera & CVD
└── android/                               # Native Android Studio / SDK project
    ├── settings.gradle
    ├── build.gradle
    ├── build_apk.sh                       # Reproducible v2+v3 signed APK build script
    └── app/src/main/                      # AndroidManifest, MainActivity.java, icons & assets
```

---

## Built-In One-Click Hackathon Demo Scenarios

1. **Elderly Parent: Dual Prescriptions + Inflated Hospital Bill (Flagship Demo):**
   - Cardiology (`Ecosprin 75`, `Clopitab 75`, `Atorva 20`) + Orthopedics (`Combflam` OCR typo, `Dolo 650 TID`, `Shelcal 500`) + Hospital Discharge Bill (duplicate CBC test, `2 × ₹3,500` billed as `₹10,500`, and 4× consumable/IV markups).
   - Triggers **Critic Self-Correction Loop (Iteration 1 → Iteration 2)** → repairs `Combflam` → `Combiflam` (`Ibuprofen 400mg + Acetaminophen 325mg`), flags **NSAID + Dual Antiplatelet GI bleeding risk**, calculates **2,925 mg/day cumulative Paracetamol**, and exposes **₹9,070 in verifiable hospital bill errors**.
2. **Thyroid & Antibiotic Timing Conflict + Generic Savings:**
   - `Thyronorm 50mcg` + `Shelcal 500` + `Augmentin 625` + `Pan-D` → separates Calcium 7 hours from Levothyroxine, syncs directly into daily spoken alarms / `.ics`, and identifies verified Jan Aushadhi generic savings.
3. **Clean Prescription & Accurate Bill (Calibration Control):**
   - `Telma 40` + `Glycomet 500` + accurate clinic invoice → confirms strict calibration with `LOW_RISK`, ₹0 false-positive billing alerts, and a clean daily timeline.

---

## Quick Local Run & Verification

```bash
# 1. Configure environment (optional — add GEMINI_API_KEY for live Gemini Vision/LLM)
cp .env.example .env

# 2. Run Backend & Automated Test Suite (Python 3.12 via uv)
cd backend
uv sync --python 3.12
uv run pytest -v
uv run uvicorn app.main:app --reload --port 8000

# 3. Build & Run Frontend (or visit http://localhost:8000 directly)
cd frontend
npm install
npm run build
npm run dev

# 4. Rebuild Signed Android APK (releases/MedGuardian.apk)
bash android/build_apk.sh
```

---

## Clinical Safety Notice
MedGuardian is an **informational decision-support and healthcare billing transparency tool**. It does **not** diagnose medical conditions or replace a licensed physician or pharmacist. Never stop, skip, or change any prescribed medication without consulting your doctor.
