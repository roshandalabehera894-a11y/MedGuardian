<div align="center">

# MedGuardian
### Autonomous Multi-Agent Medical Bill, Prescription & Safety Auditor

**Co-Built by Roshan Dalabehera (`@roshandalabehera894-a11y`) & Google Antigravity**

[![Live Web App](https://img.shields.io/badge/Live_Web_App-medguardian--1xej.onrender.com-2563EB?style=for-the-badge&logo=render&logoColor=white)](https://medguardian-1xej.onrender.com)
[![Android APK](https://img.shields.io/badge/Android_APK-MedGuardian.apk-047857?style=for-the-badge&logo=android&logoColor=white)](https://github.com/roshandalabehera894-a11y/MedGuardian/releases/latest/download/MedGuardian.apk)
[![Tests](https://img.shields.io/badge/Pytest-9%2F9_Passing-10B981?style=for-the-badge&logo=pytest&logoColor=white)](#verification--automated-testing)
[![LangGraph](https://img.shields.io/badge/LangGraph-6--Node_Cyclic_Agent-1E3A8A?style=for-the-badge)](https://github.com/roshandalabehera894-a11y/MedGuardian/tree/main/backend/app/agent)
[![Gemini API](https://img.shields.io/badge/Google_Gemini-Vision_%26_Reasoning-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](#tech-stack--tools-used)

*Solving two overlooked everyday healthcare crises for seniors (60+) and families—silent multi-prescription drug conflicts and unchecked hospital billing errors—with a stateful, cyclic, self-correcting AI agent system.*

[**Launch Live Web App**](https://medguardian-1xej.onrender.com) &nbsp;•&nbsp; [**Download Android APK (`MedGuardian.apk`)**](https://github.com/roshandalabehera894-a11y/MedGuardian/releases/latest/download/MedGuardian.apk) &nbsp;•&nbsp; [**Interactive API Docs**](https://medguardian-1xej.onrender.com/docs) &nbsp;•&nbsp; [**60-Second Judge Demo Guide**](#60-second-judge-evaluation-guide)

</div>

---

## The Overlooked Real-World Problem

Every day, millions of elderly patients (60+) and caregivers face two silent hazards that no standard chatbot solves:

| Hazard | Real-World Failure Mode | How MedGuardian Solves It |
|---|---|---|
| **1. Multi-Doctor Prescription Conflicts** | Specialist A prescribes *Ecosprin 75 + Clopitab 75*; Specialist B writes *Combiflam* (often handwritten/misspelled as *"Combflam"*) + *Dolo 650*. Patients unknowingly stack **2,925+ mg/day Paracetamol** and mix **NSAIDs with Dual Antiplatelet Therapy (GI bleeding risk)**. | **Cyclic Self-Correcting Multi-Agent Audit:** Unpacks hidden combination brands via NIH RxNorm + regional brand DB, checks live **OpenFDA Drug Labels**, calculates exact cumulative daily mg in **deterministic Python**, and generates a Doctor Discussion Sheet. |
| **2. Opaque Hospital Billing & Markups** | Itemized discharge bills routinely contain **duplicate diagnostic tests**, **quantity × rate math errors**, and **3×–5× markups** above Jan Aushadhi / NPPA / CGHS ceilings. | **Deterministic Python Accounting Engine:** Audits every line with `Decimal` arithmetic (never LLM mental math), benchmarks against SQLite **Jan Aushadhi / NPPA / CGHS** tariffs, and drafts an itemized billing dispute email paused behind a **Human-in-the-Loop (HITL)** gate. |
| **3. Senior Usability & Accessibility Gap** | Complex dashboards alienate elders (60+) and users with color-vision deficiency (colorblindness). | **Luxury Senior-First UI + CVD Accessibility Studio:** 1-tap Camera Scan with plain-language spoken answers directly beneath the scan box, Interactive Talking Voice AI (English & Hindi), **5 colorblind-safe themes**, shape+icon redundancy, and spoken Daily Medicine & Check-Up Alarms. |

---

## 60-Second Judge Evaluation Guide

Open **[https://medguardian-1xej.onrender.com](https://medguardian-1xej.onrender.com)** and verify every engineering claim live in under 60 seconds:

1. **Watch the Autonomous Self-Correction Loop Fire Live:**
   - Click the first card: ***"Elderly Parent: Dual Prescriptions + Inflated Hospital Bill (Flagship Demo)"***.
   - Look at the right-hand **Live Agent Brain** panel:
     - **Iteration 1:** RxNorm fails to resolve the misspelled regional combo brand **`Combflam`**.
     - **Amber `SELF_CORRECTION_LOOP` Banner & Animated Loopback Arc:** The Clinical Safety Critic resolves `Combflam` → **`Combiflam` (`Ibuprofen 400mg + Acetaminophen 325mg`)** and loops back to the Planner for **Iteration 2**.
     - **Iteration 2:** Re-queries OpenFDA & deterministic calculators → flags **NSAID + Aspirin/Clopidogrel GI Bleeding (`HIGH ALERT`)**, computes **2,925 mg/day cumulative Paracetamol** across `Dolo 650` + `Combiflam`, and exposes **₹9,070 in verifiable hospital bill errors** (duplicate CBC, multiplication error, and 4× markups).
2. **Inspect Beneath-the-Scan Senior Experience:**
   - Directly beneath the Scan Station, click **"Listen to This Answer Aloud"** to hear the plain-language senior summary, or tap **Talk to MedGuardian** and ask: *"Can I take Combiflam with my Ecosprin heart tablet?"*.
3. **Test Accessibility (CVD) & Daily Care Alarms:**
   - Click **Color & Size** (top bar) → switch to **Red-Green Safe (Protanopia / Deuteranopia)** and **60+ XL** text scale.
   - Open **Alarms & Check-Ups** → click **"Test Alarm Now (Chime + Voice)"** to hear the chime + spoken alert with giant **Taken / Snooze / Skip** controls.
4. **Verify HITL Idempotency, PDF Dossier & `.ics` Export:**
   - Check the mandatory non-diagnostic confirmation box → click **Approve & Dispatch Dispute** → download the **SHA-256 stamped ReportLab Audit PDF** and **`.ics` Calendar**.

---

## System Architecture (6-Node Cyclic LangGraph + 3-Tier Knowledge Base)

```mermaid
flowchart LR
    subgraph CLIENT["Web App (React 18) & Native Android APK (MedGuardian.apk)"]
        SCAN["1-Tap Scan Station<br/>Camera • Voice • PDF/Image • Text"]
        ANS["Immediate Beneath-Scan Answer<br/>Plain-Language Digest + Voice Player"]
        TALK["Interactive Talking AI<br/>Speech-to-Text + Spoken Replies"]
        ALARM["Daily Medicine Alarms &<br/>Weekly/Monthly Check-Ups"]
        AUTH["Account System<br/>Google • Facebook • Apple • Email"]
        A11Y["CVD Accessibility Studio<br/>5 Safe Palettes • 60+ XL • Font"]
        BRAIN["Live Agent Brain<br/>Animated 6-Node Graph + SSE Trace"]
    end

    subgraph API["FastAPI + SSE Gateway"]
        GW["/api/audits • /api/auth • /api/voice<br/>/api/reminders • /api/knowledge"]
    end

    subgraph GRAPH["LangGraph Cyclic StateGraph (Hard Cap: max_iterations = 3)"]
        N1["1. Multimodal Intake<br/>XML Prompt Fence + OCR Flags"]
        N2["2. Audit Planner<br/>Dynamic Tool Selection"]
        N3["3. Parallel Tool Executor<br/>6s Timeouts + Latency Logs"]
        N4["4. Clinical Safety Critic<br/>Self-Correction + Safety Lock"]
        N5["5. Care Plan Composer<br/>Report • Dispute • .ics • PDF"]
        N6["6. HITL Approval Gate<br/>SQLite + Idempotency Lock"]

        N1 --> N2 --> N3 --> N4
        N4 -- "SELF_CORRECTION_LOOP<br/>(Misspelled / Combo Brand)" --> N2
        N4 -- "Verified & Guarded" --> N5 --> N6
    end

    subgraph KNOWLEDGE["3-Tier Medical Knowledge & Deterministic Engines"]
        T1["Tier 1: Live Biomedical APIs<br/>NIH RxNorm • OpenFDA Drug Labels"]
        T2["Tier 2: Deterministic Python & SQLite<br/>Decimal Bill Math • Daily mg • Jan Aushadhi"]
        T3["Tier 3: Clinical Monographs (FTS5)<br/>Adult & Senior 60+ Dosing Guidelines"]
        EXP["Exporters: ReportLab SHA-256 PDF + RFC 5545 .ics"]
    end

    CLIENT <--> GW
    GW <--> GRAPH
    N3 <--> T1
    N3 <--> T2
    N3 <--> T3
    N5 --> EXP
```

---

## Engineering Highlights & Safety Guardrails

- **True Cyclic Multi-Agent Reasoning (Not a Linear Prompt Chain):** Compiled LangGraph `StateGraph` with conditional routing from `clinical_safety_and_audit_critic` back to `audit_planner_agent`, emitting live amber `SELF_CORRECTION_LOOP` SSE events.
- **Zero LLM Mental Math:** Every hospital invoice subtotal, line-item multiplication (`qty × unit_price`), duplicate line check, benchmark markup ratio, and cumulative daily mg dosage runs in **100% deterministic Python (`Decimal`)**.
- **Hard Non-Diagnostic Clinical Safety Lock:** Deterministic regex + policy post-processor intercepts and rewrites any directive telling a user to unilaterally *"stop taking"*, *"discontinue"*, *"skip"*, or *"change dosage"*, framing every high-severity finding as an evidence-cited **"Urgent Question to Verify With Your Doctor/Pharmacist"**.
- **Prompt Injection Defense:** All untrusted OCR/PDF/pasted document text is isolated inside `<untrusted_document>` XML tags prior to LLM invocation.
- **Venue Wi-Fi Resilience:** Live NIH RxNorm & OpenFDA HTTP calls execute with 5-second timeouts and automatic fallback to verified local snapshots—displaying transparent `Live API`, `Python Math`, or `Verified Local` badges in the Agent Brain trace.
- **Idempotent HITL Approval Gate:** Persists `PENDING_APPROVAL` in SQLite; `POST /api/audits/{id}/approve` requires explicit confirmation + `idempotency_key` so retries never double-dispatch external emails.

---

## Tech Stack & Tools Used

### Co-Built Collaboration (Human + AI Engineering)
- **Roshan Dalabehera (`@roshandalabehera894-a11y`) & Google Antigravity** — Co-engineered end-to-end as a true human + AI partnership: combining Roshan’s real-world healthcare vision, senior-friendly (60+) luxury UI/UX direction, accessibility & daily care requirements, and hackathon leadership with **Google Antigravity** as the AI engineering partner across LangGraph orchestration, biomedical tooling, automated testing, native Android APK compilation, GitHub structuring, and live cloud deployment.

### Core Stack

| Layer | Technologies & Tools |
|---|---|
| **AI & Multi-Agent** | Google Gemini API (`google-genai` SDK — Vision OCR, structured JSON, conversational voice), LangGraph (`StateGraph`), deterministic non-diagnostic safety guardrails |
| **Live Biomedical APIs** | NIH RxNorm REST API (`rxcui.json`, `approximateTerm.json`, `drugs.json` — no retired 2024 endpoints), OpenFDA Drug Label API (`api.fda.gov/drug/label.json`) |
| **Backend & Knowledge DB** | Python 3.12 (`uv`), FastAPI, Uvicorn, Server-Sent Events (SSE), `httpx`, Pydantic, SQLite + `aiosqlite` + FTS5 (brand catalog, clinical monographs, interaction rules, Jan Aushadhi/NPPA/CGHS pricing, PBKDF2 + OAuth accounts, alarms & adherence) |
| **Parsing & Exports** | `pypdf` (PDF parsing), `reportlab` (SHA-256 Audit PDF Dossier), `icalendar` (RFC 5545 `.ics` calendar with `VALARM`) |
| **Frontend Web App** | React 18, TypeScript, Vite, Tailwind CSS, `lucide-react`, animated SVG state graph, Web Speech API, Web Audio API, `getUserMedia` camera scanner, 5 CVD-safe themes + `Atkinson Hyperlegible` |
| **Native Android App** | Java + Android SDK (`aapt2`, `d8`, `zipalign`, `apksigner`, Temurin JDK 21) → verified v2+v3 signed `releases/MedGuardian.apk` |
| **QA, VCS & Cloud** | `pytest`, `pytest-asyncio`, Git & GitHub, Docker, Render (`render.yaml`) |

---

## Cleanly Separated Repository Structure

```text
MedGuardian/
├── README.md                              # Judge guide, architecture, links & technical map
├── Dockerfile & render.yaml               # Production single-container HTTPS deployment
├── releases/MedGuardian.apk               # Signed, verified Android APK (API 26+)
├── backend/                               # Python 3.12 + FastAPI + LangGraph + SQLite + Pytest
│   ├── app/agent/                         # Cyclic 6-node StateGraph, Gemini client, safety guard
│   ├── app/tools/                         # RxNorm, OpenFDA, Decimal bill auditor, scheduler, generics
│   ├── app/db/                            # SQLite schema, FTS5 clinical monographs & seed data
│   ├── app/services/                      # SSE manager, ReportLab PDF, voice AI, 3 demo scenarios
│   ├── app/routes/                        # audits, auth, hitl, voice, reminders & knowledge APIs
│   └── tests/                             # 9 automated pytest verification tests
├── frontend/                              # React 18 + Vite + Tailwind Luxury Healthcare Web App
│   └── src/                               # Bento hero, beneath-scan output, Agent Brain SVG,
│                                          # Talking AI, Alarms, Medical DB, Auth & CVD Studio
└── android/                               # Native Android Studio / SDK project + build_apk.sh
```

---

## Verification & Automated Testing

| Verification Check | Command | Result |
|---|---|---|
| **Backend Multi-Agent & Safety Suite** | `cd backend && uv run pytest -v` | **9 / 9 Passed** (`0.83s`) — Self-correction loop (`Combflam`), `max_iterations=3` cap, bill math/duplicates/markups, calibration control (₹0 false positives), cumulative Paracetamol mg, non-diagnostic safety rewriter, HITL idempotency, `.ics`/PDF exports, alarms, voice AI, and Auth |
| **Frontend TypeScript + Vite Build** | `cd frontend && npm run build` | **0 Errors, 0 Warnings** |
| **Signed Android APK Build** | `bash android/build_apk.sh` | **`MedGuardian.apk` Verified** (APK Signature Scheme v2 & v3) |
| **Live Production Cloud Deployment** | `https://medguardian-1xej.onrender.com` | **Live HTTPS** (Docker + Render Blueprint) |

---

## Local Quickstart

```bash
# 1. Clone & configure environment (optional: add GEMINI_API_KEY for live Gemini Vision/LLM)
git clone https://github.com/roshandalabehera894-a11y/MedGuardian.git
cd MedGuardian && cp .env.example .env

# 2. Run Backend & Automated Tests (Python 3.12 via uv)
cd backend && uv sync --python 3.12 && uv run pytest -v
uv run uvicorn app.main:app --reload --port 8000

# 3. Build & Run Frontend (or visit http://localhost:8000 directly)
cd ../frontend && npm install && npm run build && npm run dev

# 4. Rebuild Signed Android APK
cd .. && bash android/build_apk.sh
```

---

> **Clinical Safety Notice:** MedGuardian is an informational decision-support and healthcare billing transparency platform. It does **not** diagnose medical conditions or replace licensed physicians or pharmacists. Always consult your doctor before stopping, skipping, or modifying any prescribed medication.
