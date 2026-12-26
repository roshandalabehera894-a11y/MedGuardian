# MedGuardian — Autonomous Medical Bill, Prescription & Safety Auditor

> **A stateful, cyclic multi-agent healthcare safety, hospital billing audit, and elder-care companion** co-built by **Roshan Dalabehera & Google Antigravity** for seniors (60+), families, and caregivers — combining live biomedical APIs, deterministic financial & dosage verification, an interactive talking AI agent, daily medicine & check-up alarms, Google/Facebook/Apple/Email accounts, and color-vision-accessible luxury design.

---

## Live Links & Android App (`MedGuardian`)

| Resource | Link |
|---|---|
| **GitHub Repository** | https://github.com/roshandalabehera894-a11y/MedGuardian |
| **Web App (Live Hosted on Render)** | **https://medguardian-1xej.onrender.com** (API Docs: https://medguardian-1xej.onrender.com/docs) |
| **One-Click Cloud Deploy** | [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/roshandalabehera894-a11y/MedGuardian) |
| **Web App (Local Full-Stack Server)** | `http://localhost:8000` (API Docs: `http://localhost:8000/docs`) |
| **Android App APK (`MedGuardian.apk`)** | [Download MedGuardian.apk](https://github.com/roshandalabehera894-a11y/MedGuardian/releases/latest/download/MedGuardian.apk) (`releases/MedGuardian.apk` — Android 8.0+ / API 26+, v2+v3 signed, wired to `https://medguardian-1xej.onrender.com`) |
| **Backend Source Code** | [`/backend`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/backend) |
| **Frontend Web App Source Code** | [`/frontend`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/frontend) |
| **Android App Source Code** | [`/android`](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/android) |

---

## Why MedGuardian?

Elderly patients and their families routinely manage prescriptions from multiple specialists alongside complex itemized hospital bills. Two overlooked real-world problems happen every day:
1. **Silent Medication Conflicts & Cumulative Overdoses:** Regional brand names conceal overlapping active molecules (e.g., *Combiflam* + *Dolo 650* stacking daily Paracetamol/Acetaminophen, or NSAIDs colliding with dual blood thinners like *Ecosprin 75* + *Clopitab 75*).
2. **Unchecked Hospital Billing Errors & Brand Markups:** Duplicate diagnostic charges, multiplication errors, and 3×–5× markups over verified **Jan Aushadhi / NPPA / CGHS** reference rates go unchallenged.

**MedGuardian** solves both with a **stateful, cyclic 6-node LangGraph multi-agent system** that ingests up to 3 prescriptions/bills via **voice, live camera, photo, PDF, or text**, queries live NIH/FDA databases, runs 100% deterministic Python accounting & dosage math, autonomously self-corrects misspelled regional combo brands, reveals a plain-language spoken answer right beneath the scan station, sets daily medicine & check-up alarms, and enforces a strict **Human-in-the-Loop (HITL)** approval gate before any external action.

---

## Tech Stack & Tools Used

### Co-Built Collaboration (Human + AI Engineering)
- **Roshan Dalabehera (`@roshandalabehera894-a11y`) & Google Antigravity** — Built collaboratively from concept to production: combining Roshan’s product vision, elder-first (60+) accessibility & luxury UI direction, daily care workflow design, and hackathon strategy with **Google Antigravity** as our AI engineering partner for multi-agent LangGraph implementation, biomedical API integration, automated verification (`pytest`), native Android APK packaging, GitHub management, and cloud deployment.

### AI Models, Multimodal Vision, Voice & Orchestration
- **Google Gemini API (`google-genai` SDK)** — Multimodal Vision OCR & structured JSON extraction for prescriptions/bills, reasoning, and conversational elder-friendly voice responses (with `<untrusted_document>` prompt-injection fencing and resilient deterministic fallback).
- **LangGraph (`StateGraph`)** — Stateful cyclic multi-agent orchestration with conditional edges, autonomous Critic self-correction loops (`max_iterations = 3`), and a Human-in-the-Loop (HITL) execution gate.
- **Web Speech API & Web Audio API** — Low-latency browser speech recognition, spoken elder voice readouts, and pleasant medicine alarm chimes.

### Live Biomedical APIs & 3-Tier Medical Knowledge Base
- **NIH RxNorm REST API** — Real-time drug name normalization, active ingredient unpacking, and RxCUI resolution (`rxcui.json`, `approximateTerm.json`, `drugs.json` — strictly avoiding the retired 2024 `/interaction/list.json` endpoint).
- **OpenFDA Drug Label API** — Live FDA drug interaction warnings, boxed warnings, and dosing safety excerpts (`https://api.fda.gov/drug/label.json`) with transparent `live_api` vs `verified_local_fallback` source badges.
- **SQLite + `aiosqlite` + FTS5** — Deterministic local medical knowledge base containing 32+ Indian & global brand-to-generic mappings, FTS5 clinical dosing & geriatric 60+ monographs, high-risk drug-drug interaction rules, Jan Aushadhi / NPPA / CGHS reference prices, user accounts/sessions, audit sessions, HITL idempotency keys, daily alarms, and adherence logs.

### Backend, Document Parsing & Exporters
- **Python 3.12 + `uv`** — Fast, reproducible Python runtime and package management.
- **FastAPI + Uvicorn + Server-Sent Events (SSE)** — Async REST API, salted PBKDF2 + OAuth account system (Google / Facebook / Apple / Email / Guest), and live real-time agent reasoning/telemetry streaming.
- **`httpx` & Pydantic** — Parallel async biomedical tool execution with 6-second per-tool timeouts and strict typed schemas.
- **`pypdf`** — Digital PDF hospital bill & prescription text extraction.
- **`reportlab`** — Downloadable Patient Safety & Hospital Bill Audit PDF dossier stamped with a SHA-256 verification digest.
- **`icalendar` (RFC 5545 `.ics`)** — Conflict-free daily medication schedules and weekly/monthly check-up reminders with built-in `VALARM` notifications.

### Frontend Web App, Android App & Accessibility
- **React 18 + Vite + Tailwind CSS + `lucide-react`** — Luxury glassmorphic sapphire-botanical bento interface with vertical icon rail, immediate beneath-the-scan plain-language spoken answer card, and instant toggling between **Elder (60+) Guided Mode** and **Split-Screen Live Agent Brain Mode**.
- **Color-Vision Deficiency (CVD) & Senior Accessibility Studio** — Scientifically tuned palettes (*Luminous Healthcare*, *Protanopia/Deuteranopia Red-Green Safe*, *Tritanopia Blue-Yellow Safe*, *Ultra High-Contrast Light*, *Calm Clinical Dark*), shape + icon + text badge redundancy, 60+ text scale (`Normal / Large / XL`), `Atkinson Hyperlegible` font toggle, reduced motion, and adjustable voice speed (`0.75×–1.2×`).
- **Native Android App (`/android` → `releases/MedGuardian.apk`)** — Compiled with Temurin JDK 21 & Android SDK (`aapt2`, `d8`, `zipalign`, `apksigner`), bundling the full Luxury UI offline with native Camera, Microphone, File Picker, Notification permissions, and pre-wired to `https://medguardian-1xej.onrender.com`.

### Testing, Version Control & Deployment
- **`pytest` + `pytest-asyncio`** — 9/9 automated tests verifying the Critic self-correction loop, `max_iterations` cap, deterministic bill math, cumulative Paracetamol dose math, non-diagnostic safety guardrails, HITL idempotency, `.ics`/PDF exports, reminders, talking voice AI, and auth flows.
- **Git & GitHub + Docker + Render (`render.yaml`)** — Cleanly separated monorepo hosting and single-container HTTPS cloud deployment.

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

## Quick Local Run & Verification

```bash
# 1. Configure environment
cp .env.example .env

# 2. Run Backend (Python 3.12 via uv)
cd backend
uv sync --python 3.12
uv run pytest -v
uv run uvicorn app.main:app --reload --port 8000

# 3. Run Frontend Dev Server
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
