import { useState } from "react";
import {
  AlarmClock,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Download,
  FileUp,
  LogIn,
  Mic,
  Pause,
  Play,
  Plus,
  Settings,
  Smartphone,
  Sparkles,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { BOTANICAL_BG_IMG, BOTANICAL_DARK_IMG, HEART_HERO_IMG } from "../../assets/luxuryArt";
import { DOC_CARDIO_IMG, DOC_INTERNIST_IMG, DOC_SENIOR_IMG } from "../../assets/doctorPortraits";
import { useAccessibility } from "../../context/AccessibilityContext";
import type { AuditStreamState } from "../../hooks/useAuditStream";
import type { DemoScenario, UserProfile } from "../../lib/api";
import { speakAloud, stopSpeaking } from "../../lib/speech";
import { SeverityBadge } from "../common/SeverityBadge";

interface HeroAndIntakeHubProps {
  user: UserProfile | null;
  demos: DemoScenario[];
  stream: AuditStreamState;
  adherencePercent: number;
  isSplit: boolean;
  patientContext: { age_group: string; allergies: string[]; existing_conditions: string[] };
  onPatientContextChange: (ctx: { age_group: string; allergies: string[]; existing_conditions: string[] }) => void;
  onRunDemo: (scenarioId: string) => void;
  onRunUploadAudit: (files: File[], rawText: string, cameraImages: Array<{ name: string; dataUrl: string }>) => void;
  onOpenVoice: () => void;
  onOpenCamera: () => void;
  onOpenAlarms: () => void;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onToggleSplit: () => void;
  cameraImages: Array<{ name: string; dataUrl: string }>;
  onRemoveCameraImage: (idx: number) => void;
  scanOutputRef: React.RefObject<HTMLDivElement>;
}

const CONTEXT_CHIPS = [
  { key: "Senior 65+", type: "age" },
  { key: "Adult", type: "age" },
  { key: "Penicillin Allergy", type: "allergy", value: "Penicillin" },
  { key: "Cardiac Stent", type: "cond" },
  { key: "Diabetes", type: "cond" },
  { key: "Hypothyroidism", type: "cond" },
];

const SPECIALIST_PORTRAITS = [
  { name: "Dr. A. Mehta", specialty: "Cardio + Ortho + Bill", badge: "Flagship Loop", img: DOC_CARDIO_IMG },
  { name: "Dr. P. Nair", specialty: "Thyroid + Generics", badge: "Savings Audit", img: DOC_INTERNIST_IMG },
  { name: "Dr. R. Kulkarni", specialty: "Clean Verification", badge: "Calibration", img: DOC_SENIOR_IMG },
];

export function HeroAndIntakeHub({
  user,
  demos,
  stream,
  adherencePercent,
  isSplit,
  patientContext,
  onPatientContextChange,
  onRunDemo,
  onRunUploadAudit,
  onOpenVoice,
  onOpenCamera,
  onOpenAlarms,
  onOpenAuth,
  onOpenSettings,
  onToggleSplit,
  cameraImages,
  onRemoveCameraImage,
  scanOutputRef,
}: HeroAndIntakeHubProps) {
  const { settings } = useAccessibility();
  const [files, setFiles] = useState<File[]>([]);
  const [rawText, setRawText] = useState("");
  const [showUploadBox, setShowUploadBox] = useState(false);
  const [playingAudio, setPlayingAudio] = useState(false);

  const toggleChip = (chip: (typeof CONTEXT_CHIPS)[number]) => {
    if (chip.type === "age") onPatientContextChange({ ...patientContext, age_group: chip.key });
    else if (chip.type === "allergy") {
      const val = chip.value || chip.key;
      const exists = patientContext.allergies.includes(val);
      onPatientContextChange({
        ...patientContext,
        allergies: exists ? patientContext.allergies.filter((a) => a !== val) : [...patientContext.allergies, val],
      });
    } else {
      const exists = patientContext.existing_conditions.includes(chip.key);
      onPatientContextChange({
        ...patientContext,
        existing_conditions: exists
          ? patientContext.existing_conditions.filter((c) => c !== chip.key)
          : [...patientContext.existing_conditions, chip.key],
      });
    }
  };

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    setFiles((prev) => [...prev, ...Array.from(fileList).slice(0, 3)].slice(0, 3));
    setShowUploadBox(true);
  };

  const canSubmitCustom = files.length > 0 || rawText.trim().length > 0 || cameraImages.length > 0;
  const audit = stream.auditData;
  const billSummary = audit?.bill_summary || {};
  const interactions: Array<Record<string, any>> = audit?.drug_interactions || [];
  const duplicates: Array<Record<string, any>> = audit?.duplicate_ingredient_alerts || [];
  const generics: Array<Record<string, any>> = audit?.generic_alternatives || [];
  const totalDisputable = Number(billSummary.total_disputable_inr || 0);
  const totalGenericSavings = generics.reduce((s, g) => s + Number(g.estimated_monthly_savings_inr || 0), 0);

  const buildPlainScanAnswer = () => {
    if (!audit) {
      return "Welcome to MedGuardian. Tap Scan Camera to photograph any prescription or hospital bill, or tap Talk AI to speak with me in English or Hindi.";
    }
    const lines: string[] = [];
    if (audit.safety_status === "HIGH_ALERT_CONSULT_DOCTOR") {
      lines.push("Important safety check found. Please speak with your doctor or pharmacist before taking these medicines together.");
    } else if (audit.safety_status === "REVIEW_NEEDED") {
      lines.push("Good news: no severe drug conflicts, just a few timing or billing details worth reviewing.");
    } else {
      lines.push("Everything looks clear and low risk. Your medicines and hospital bill passed all checks.");
    }
    if (duplicates.length > 0) lines.push(duplicates[0].message);
    if (interactions.length > 0) lines.push(`${interactions[0].title}: ${interactions[0].clinical_risk}`);
    if (totalDisputable > 0) lines.push(`Hospital bill audit found rupees ${Math.round(totalDisputable)} in verifiable overcharges.`);
    if (totalGenericSavings > 0) lines.push(`Verified Jan Aushadhi generics could save roughly rupees ${Math.round(totalGenericSavings)} per month.`);
    return lines.join(" ");
  };

  const togglePlayScanAnswer = () => {
    if (playingAudio) {
      stopSpeaking();
      setPlayingAudio(false);
      return;
    }
    setPlayingAudio(true);
    speakAloud(buildPlainScanAnswer(), settings.voiceRate, settings.language);
    window.setTimeout(() => setPlayingAudio(false), 12000);
  };

  const isHighContrast = settings.theme === "high-contrast-light" || settings.theme === "high-contrast-dark";
  const heroBg = isHighContrast
    ? "var(--luxury-hero)"
    : "linear-gradient(120deg, #5F8DBB 0%, #7BA3CA 46%, #9BC0DB 100%)";

  const ringStrokeDash = `${Math.round((Math.min(100, Math.max(10, adherencePercent)) / 100) * 289)} 289`;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* ===================================================================== */}
      {/* ROW 1: SIGNATURE CERULEAN "HEALTH SAFETY OVERVIEW" + 3D CRYSTAL HEART */}
      {/* ===================================================================== */}
      <section
        className="relative overflow-hidden rounded-[30px] p-5 sm:p-7 text-white shadow-[0_20px_50px_-18px_rgba(48,88,148,0.45)]"
        style={{ background: heroBg }}
      >
        {/* Top Row: Clean Editorial Title (Left) + Crisp Compact Utility Pills (Right) */}
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4 relative z-20">
          <div>
            <h1 className="text-[28px] sm:text-[34px] font-medium tracking-[-0.02em] leading-[1.1] text-white">
              Health safety
              <br />
              overview
            </h1>
            {user && (
              <p className="text-xs text-white/90 mt-1 font-medium">
                Welcome back, {user.full_name}
              </p>
            )}
          </div>

          {/* Discreet High-Contrast Floating Utility Pills */}
          <div className="hidden md:flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleSplit}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold backdrop-blur-md transition-colors border"
              style={{
                background: isSplit ? "rgba(255,255,255,0.92)" : "rgba(255,255,255,0.22)",
                color: isSplit ? "#1e3a8a" : "#ffffff",
                borderColor: "rgba(255,255,255,0.4)",
              }}
            >
              <Cpu className="w-3.5 h-3.5" />
              {isSplit ? "Agent Brain: ON" : "Agent Brain"}
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/90 hover:bg-white text-slate-800 border border-white text-xs font-semibold shadow-sm transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-blue-600" />
              Color &amp; 60+
            </button>

            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-white text-slate-900 hover:bg-white/95 text-xs font-bold shadow-sm transition-colors"
            >
              <LogIn className="w-3.5 h-3.5 text-blue-600" />
              {user ? user.full_name.split(" ")[0] : "Sign In"}
            </button>
          </div>
        </div>

        {/* Main 3-Column Hero Composition matching Reference Photo */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center relative z-10">
          {/* Left Column: Dreamy Frosted Glass Scan Card */}
          <div className="lg:col-span-5">
            <div className="rounded-[26px] p-4 sm:p-5 bg-white/20 backdrop-blur-xl border border-white/40 shadow-[0_14px_38px_rgba(24,52,112,0.16)] space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="text-[17px] font-medium leading-snug text-white">
                    Scan prescription
                    <br />
                    or hospital bill
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/25 border border-white/40 text-[11px] font-semibold text-white">
                      Camera
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white text-slate-800 text-[11px] font-bold shadow-sm">
                      Voice
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/25 border border-white/40 text-[11px] font-semibold text-white">
                      PDF
                    </span>
                  </div>
                </div>
                {/* Soft Pastel Blue Silk Floral Emblem (exact match to photo's top-right frosted thumbnail!) */}
                <img
                  src={BOTANICAL_BG_IMG}
                  alt="MedGuardian luminous iris emblem"
                  className="w-[70px] h-[70px] rounded-[20px] object-cover border-2 border-white/60 shadow-md shrink-0"
                />
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold text-white">Easy 1-tap care audit for seniors 60+</div>
                <p className="text-xs leading-relaxed text-white/95">
                  Snap any prescription or hospital bill, or speak aloud. Your plain-language answer appears directly beneath.
                </p>
              </div>

              {/* High-Contrast Accessible Action Pills */}
              <div className="flex flex-wrap gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={onOpenCamera}
                  className="flex-1 min-w-[130px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white text-slate-900 font-bold text-xs shadow-md hover:bg-blue-50 transition-transform active:scale-95"
                >
                  <Camera className="w-4 h-4 text-blue-600" />
                  Scan Camera
                  <Plus className="w-3.5 h-3.5 text-slate-500" />
                </button>
                <button
                  type="button"
                  onClick={onOpenVoice}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white/90 hover:bg-white text-blue-800 font-bold text-xs shadow-sm transition-colors"
                >
                  <Mic className="w-3.5 h-3.5" />
                  Talk AI
                </button>
                <button
                  type="button"
                  onClick={() => setShowUploadBox((s) => !s)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full bg-slate-900/35 hover:bg-slate-900/50 border border-white/40 text-white font-semibold text-xs transition-colors"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Upload
                </button>
              </div>
            </div>
          </div>

          {/* Center Column: Sculptural True-Alpha 3D Sapphire-Ruby Crystal Heart */}
          <div className="lg:col-span-4 flex items-center justify-center relative -my-3 lg:-my-8">
            <div className="relative w-64 h-64 sm:w-[290px] sm:h-[290px] lg:w-[320px] lg:h-[320px] flex items-center justify-center">
              <img
                src={HEART_HERO_IMG}
                alt="3D translucent sapphire and ruby crystal anatomical heart"
                className="w-full h-full object-contain select-none pointer-events-none drop-shadow-[0_20px_32px_rgba(22,48,108,0.28)]"
              />
              {/* Delicate glowing anatomical telemetry nodes directly on the glass heart */}
              <span className="absolute top-[19%] left-[53%] w-2 h-2 rounded-full bg-white shadow-[0_0_10px_#fff]" />
              <span className="absolute top-[41%] right-[25%] w-2 h-2 rounded-full bg-white shadow-[0_0_10px_#fff] animate-pulse" />
              <span className="absolute bottom-[25%] left-[44%] w-2 h-2 rounded-full bg-sky-100 shadow-[0_0_10px_#fff]" />
            </div>
          </div>

          {/* Right Column: Safety 99% Pill + White ECG Heart Wave + Frosted Lavender Alert Card */}
          <div className="lg:col-span-3 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <div className="flex justify-end">
                <span className="px-3 py-1 rounded-full bg-white text-slate-800 text-xs font-bold shadow-md">
                  Safety <span className="text-blue-600">99%</span>
                </span>
              </div>
              <svg viewBox="0 0 240 72" className="w-full h-16 overflow-visible" aria-hidden="true">
                <path
                  d="M0 36 Q24 36 42 22 T84 36 T122 52 T164 28 T202 42 L240 32"
                  fill="none"
                  stroke="rgba(255,255,255,0.88)"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                {/* Exact blue heart pulse badge sitting on the ECG wave dip (matching photo!) */}
                <circle cx="122" cy="48" r="11" fill="rgba(255,255,255,0.34)" />
                <circle cx="122" cy="48" r="7.5" fill="#4C8BD1" stroke="#ffffff" strokeWidth="1.5" />
                <path
                  d="M122 51.3 C122 51.3 118.6 49.1 118.6 47.1 C118.6 45.9 119.5 45.1 120.6 45.1 C121.2 45.1 121.7 45.4 122 45.9 C122.3 45.4 122.8 45.1 123.4 45.1 C124.5 45.1 125.4 45.9 125.4 47.1 C125.4 49.1 122 51.3 122 51.3 Z"
                  fill="#ffffff"
                />
              </svg>
            </div>

            {/* Translucent Frosted Lavender Callout (exact match to photo's bottom-right hero box!) */}
            <button
              type="button"
              onClick={() =>
                audit
                  ? scanOutputRef.current?.scrollIntoView({ behavior: "smooth" })
                  : onRunDemo(demos[0]?.id || "flagship_elderly_dual_rx_bill")
              }
              className="text-left rounded-[22px] p-4 border border-white/40 backdrop-blur-xl shadow-lg transition-transform hover:scale-[1.015]"
              style={{ background: "rgba(136, 114, 178, 0.72)" }}
            >
              <div className="text-[14px] font-medium leading-snug text-white">
                {audit
                  ? audit.safety_status === "HIGH_ALERT_CONSULT_DOCTOR"
                    ? "Medication conflict & bill alert detected!"
                    : "Scan complete — review verified report!"
                  : "Hidden drug combo & bill overcharge check!"}
              </div>
              <div className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-white underline underline-offset-4">
                {audit ? "See answer below" : "Run flagship check"}
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* EXPANDABLE UPLOAD / PASTE / CAMERA ATTACHMENTS PANEL */}
      {(showUploadBox || cameraImages.length > 0 || files.length > 0) && (
        <section className="rounded-[26px] p-5 border space-y-4 shadow-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">Upload or Paste Up to 3 Prescriptions &amp; Hospital Bills</h2>
            <button type="button" onClick={() => setShowUploadBox(false)} className="text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
              Close
            </button>
          </div>

          <label className="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed cursor-pointer text-center" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
            <Upload className="w-6 h-6 mb-1.5" style={{ color: "var(--accent)" }} />
            <span className="text-sm font-bold">Tap or Drop Photos, PDFs, or Bills Here</span>
            <span className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>PNG, JPG, PDF, TXT (up to 3 files)</span>
            <input type="file" multiple accept="image/*,.pdf,.txt" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
          </label>

          {(files.length > 0 || cameraImages.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {files.map((f, idx) => (
                <span key={`f-${idx}`} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border" style={{ background: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent)" }}>
                  {f.name}
                  <button type="button" onClick={() => setFiles((p) => p.filter((_, i) => i !== idx))}><X className="w-3.5 h-3.5" /></button>
                </span>
              ))}
              {cameraImages.map((img, idx) => (
                <span key={`c-${idx}`} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border" style={{ background: "var(--safe-bg)", borderColor: "var(--safe-border)", color: "var(--safe-text)" }}>
                  📷 {img.name}
                  <button type="button" onClick={() => onRemoveCameraImage(idx)}><X className="w-3.5 h-3.5" /></button>
                </span>
              ))}
            </div>
          )}

          <textarea
            rows={3}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Or type/paste prescriptions & hospital bill items here…"
            className="w-full rounded-2xl p-3.5 border text-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {CONTEXT_CHIPS.map((chip) => {
                const active =
                  chip.type === "age"
                    ? patientContext.age_group === chip.key
                    : chip.type === "allergy"
                      ? patientContext.allergies.includes(chip.value || chip.key)
                      : patientContext.existing_conditions.includes(chip.key);
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => toggleChip(chip)}
                    className="px-3 py-1.5 rounded-full text-xs font-bold border"
                    style={{
                      background: active ? "var(--accent)" : "var(--surface)",
                      color: active ? "#ffffff" : "var(--text-primary)",
                      borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    }}
                  >
                    {active ? "✓ " : "+ "}
                    {chip.key}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={!canSubmitCustom || stream.running}
              onClick={() => onRunUploadAudit(files, rawText, cameraImages)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-extrabold text-sm shadow-lg disabled:opacity-45 text-white"
              style={{ background: "var(--accent)" }}
            >
              <Sparkles className="w-4 h-4" />
              {stream.running ? "Scanning Now…" : "Scan & Show Answer Below"}
            </button>
          </div>
        </section>
      )}

      {/* ===================================================================== */}
      {/* IMMEDIATELY BENEATH THE SCAN PLAY STATION: LIVE SCAN ANSWER CARD      */}
      {/* ===================================================================== */}
      {(stream.running || audit) && (
        <section
          ref={scanOutputRef}
          id="scan-output-anchor"
          className="rounded-[28px] p-5 sm:p-6 border-2 shadow-lg space-y-4"
          style={{ background: "var(--surface)", borderColor: "var(--accent)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-md"
                style={{ background: heroBg }}
              >
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold">Your Scan Answer</h2>
                <p className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {stream.running
                    ? "Running cyclic multi-agent safety & hospital billing verification…"
                    : "Plain-language verified answer displayed right beneath your scan"}
                </p>
              </div>
            </div>
            {audit && <SeverityBadge level={audit.safety_status || "REVIEW_NEEDED"} />}
          </div>

          {stream.running ? (
            <div className="rounded-2xl p-5 border flex items-center gap-3.5" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
              <div className="w-6 h-6 rounded-full border-4 border-t-transparent animate-spin shrink-0" style={{ borderColor: "var(--accent)", borderTopColor: "transparent" }} />
              <div className="text-sm font-bold">
                {stream.events[stream.events.length - 1]?.summary || "Starting autonomous multi-agent safety check…"}
              </div>
            </div>
          ) : audit ? (
            <div className="space-y-4">
              <div className="rounded-3xl p-4 sm:p-5 border space-y-3" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                <p className="text-base font-semibold leading-relaxed">{buildPlainScanAnswer()}</p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={togglePlayScanAnswer}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full font-extrabold text-sm text-white shadow-md"
                    style={{ background: "var(--accent)" }}
                  >
                    <Volume2 className="w-4 h-4" />
                    {playingAudio ? "Stop Voice Reading" : "Listen to This Answer Aloud"}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenVoice}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-full font-bold text-sm border"
                    style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}
                  >
                    <Mic className="w-4 h-4" style={{ color: "var(--accent)" }} />
                    Ask Follow-Up by Voice
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-2xl p-3.5 border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                  <div className="text-xs font-extrabold uppercase" style={{ color: "var(--text-secondary)" }}>1. Safety Findings</div>
                  <div className="font-extrabold mt-1">
                    {interactions.length + duplicates.length === 0 ? (
                      <span className="inline-flex items-center gap-1" style={{ color: "var(--safe-text)" }}>
                        <CheckCircle2 className="w-4 h-4" /> All Clear
                      </span>
                    ) : (
                      `${interactions.length} Interaction(s), ${duplicates.length} Dose Alert(s)`
                    )}
                  </div>
                </div>
                <div className="rounded-2xl p-3.5 border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                  <div className="text-xs font-extrabold uppercase" style={{ color: "var(--text-secondary)" }}>2. Bill Overcharges</div>
                  <div className="font-extrabold mt-1" style={{ color: totalDisputable > 0 ? "var(--danger-text)" : "var(--safe-text)" }}>
                    ₹{totalDisputable.toLocaleString("en-IN")} Disputable
                  </div>
                </div>
                <div className="rounded-2xl p-3.5 border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                  <div className="text-xs font-extrabold uppercase" style={{ color: "var(--text-secondary)" }}>3. Generic Savings</div>
                  <div className="font-extrabold mt-1" style={{ color: "var(--safe-text)" }}>
                    ~₹{Math.round(totalGenericSavings).toLocaleString("en-IN")} / month
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      )}

      {/* ===================================================================== */}
      {/* ROW 2: PHOTOREALISTIC DOCTOR PORTRAIT CAROUSEL + DARK BOTANICAL CARD  */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Left Wide Iridescent Frosted Portrait Card ("Choose your personal doctor / care audit") */}
        <div
          className="lg:col-span-8 rounded-[30px] p-5 sm:p-6 shadow-md border flex flex-col justify-between gap-4"
          style={{
            background: isHighContrast
              ? "var(--surface-muted)"
              : "linear-gradient(122deg, #5A7DB4 0%, #8EAAD4 34%, #E3CFD8 66%, #F6F8FC 100%)",
            borderColor: "rgba(255,255,255,0.85)",
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2
              className="text-[22px] sm:text-[26px] font-medium tracking-[-0.015em] leading-[1.15]"
              style={{ color: isHighContrast ? "var(--text-primary)" : "#ffffff" }}
            >
              Choose your
              <br />
              instant care audit
            </h2>
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-white/90 text-slate-800 shadow-sm">
              1-Tap Clinical Demos
            </span>
          </div>

          {/* 4 Sleek Rounded Square Portrait Cards (exact visual match to reference photo!) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {demos.slice(0, 3).map((sc, idx) => {
              const p = SPECIALIST_PORTRAITS[idx] || SPECIALIST_PORTRAITS[0];
              return (
                <button
                  key={sc.id}
                  type="button"
                  disabled={stream.running}
                  onClick={() => onRunDemo(sc.id)}
                  className="group relative rounded-[22px] overflow-hidden aspect-[4/4.35] shadow-[0_12px_26px_-8px_rgba(30,58,138,0.28)] border-2 border-white/90 text-left transition-all hover:-translate-y-1 hover:shadow-xl disabled:opacity-50 bg-slate-200"
                >
                  <img
                    src={p.img}
                    alt={`${p.name} — ${sc.title}`}
                    className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-105"
                  />
                  {/* Bottom Gradient Scrim + Crisp Readable Name & Scenario Pill */}
                  <div className="absolute inset-x-0 bottom-0 p-2.5 pt-8 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-transparent text-white">
                    <div className="text-[12px] font-bold leading-tight truncate">{p.name}</div>
                    <div className="text-[10.5px] text-sky-200 font-medium truncate">{p.specialty}</div>
                  </div>
                  <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-slate-900 shadow-sm">
                    {p.badge}
                  </span>
                </button>
              );
            })}

            {/* 4th Interactive Tile: Talk AI Senior Guide */}
            <button
              type="button"
              onClick={onOpenVoice}
              className="group relative rounded-[22px] overflow-hidden aspect-[4/4.35] shadow-[0_12px_26px_-8px_rgba(30,58,138,0.28)] border-2 border-white/90 text-left transition-all hover:-translate-y-1 hover:shadow-xl"
              style={{
                backgroundImage: `linear-gradient(160deg, rgba(24,52,112,0.52) 0%, rgba(12,24,64,0.88) 100%), url(${BOTANICAL_DARK_IMG})`,
                backgroundSize: "cover",
                backgroundPosition: "center",
              }}
            >
              <div className="absolute inset-0 flex flex-col items-center justify-center pb-8 text-white">
                <div className="w-12 h-12 rounded-full bg-white/20 backdrop-blur-md border border-white/40 flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                  <Mic className="w-5 h-5 text-white" />
                </div>
              </div>
              <div className="absolute inset-x-0 bottom-0 p-2.5 pt-7 bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-transparent text-white">
                <div className="text-[12px] font-bold leading-tight truncate">MedGuardian AI</div>
                <div className="text-[10.5px] text-sky-200 font-medium truncate">Voice &amp; Hindi Guide</div>
              </div>
              <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/95 text-blue-700 shadow-sm">
                Live Voice
              </span>
            </button>
          </div>

          {/* Subtle Carousel Dots + Helper matching Photo */}
          <div className="flex items-center justify-center gap-2 pt-0.5">
            <span className="w-2 h-2 rounded-full bg-white shadow-sm" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500/40" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500/40" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500/40" />
            <span className="ml-2 text-[11px] font-semibold text-slate-700/80">
              Tap any specialist portrait to run an audit
            </span>
          </div>
        </div>

        {/* Right Deep Midnight Botanical Card ("Daily medicine & check-ups" — exact photo twin!) */}
        <div
          className="lg:col-span-4 relative overflow-hidden rounded-[30px] p-5 sm:p-6 text-white shadow-lg min-h-[250px] flex flex-col justify-between"
          style={{
            backgroundImage: isHighContrast
              ? undefined
              : `linear-gradient(180deg, rgba(8,16,42,0.42) 0%, rgba(8,16,42,0.16) 52%, rgba(8,16,42,0.74) 100%), url(${BOTANICAL_DARK_IMG})`,
            backgroundColor: "#0c1838",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[22px] font-medium tracking-[-0.015em] leading-[1.15] drop-shadow text-white">
                Daily medicine
                <br />
                &amp; check-ups
              </h2>
              <p className="text-xs text-white/90 mt-1.5 font-medium drop-shadow-sm">Gentle voice alarms for elders</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onOpenAlarms}
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/30 flex items-center justify-center text-white"
                title="Open Medicine Alarms"
              >
                <AlarmClock className="w-4 h-4" />
              </button>
              <a
                href="https://github.com/roshandalabehera894-a11y/MedGuardian/releases/latest/download/MedGuardian.apk"
                target="_blank"
                rel="noreferrer"
                className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/30 flex items-center justify-center text-white"
                title="Download Android APK"
              >
                <Smartphone className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-8">
            <a
              href="https://github.com/roshandalabehera894-a11y/MedGuardian/releases/latest/download/MedGuardian.apk"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md border border-white/35 text-white font-semibold text-xs transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download app
            </a>
            <button
              type="button"
              onClick={onOpenAlarms}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/95 hover:bg-white text-slate-900 font-bold text-xs shadow-md transition-colors"
            >
              <AlarmClock className="w-3.5 h-3.5 text-blue-600" />
              Open Alarms
            </button>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* ROW 3: FLOATING WHITE AUDIO PILL PETAL CARD + ADHERENCE GOAL RING     */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5">
        {/* Left Deep Midnight Petal Card with Signature Floating Crisp-White Audio Pill */}
        <div
          className="md:col-span-7 relative overflow-hidden rounded-[30px] p-5 sm:p-6 min-h-[205px] flex flex-col justify-between shadow-md"
          style={{
            backgroundImage: isHighContrast
              ? undefined
              : `linear-gradient(155deg, rgba(8,15,38,0.34) 0%, rgba(8,15,38,0.68) 100%), url(${BOTANICAL_DARK_IMG})`,
            backgroundColor: "#0c1a3e",
            backgroundSize: "cover",
            backgroundPosition: "center 32%",
          }}
        >
          <div className="flex items-center justify-between text-white">
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white/20 backdrop-blur-md border border-white/30">
              Calm Elder Voice Companion • English &amp; Hindi
            </span>
            <button
              type="button"
              onClick={onOpenVoice}
              className="text-xs font-semibold underline underline-offset-4 text-white/95 hover:text-white"
            >
              Open Voice Chat →
            </button>
          </div>

          {/* Floating Pure-White Pill Audio Bar (exact match to photo's Rustle of petals bar!) */}
          <div className="space-y-2.5">
            <div className="bg-white/95 text-slate-900 rounded-full p-2 pl-2.5 pr-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.32)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={BOTANICAL_DARK_IMG}
                  alt="Voice guide emblem"
                  className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200"
                />
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {audit ? "Your Spoken Scan Answer" : "Guided Medication & Safety Voice"}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {playingAudio ? "Speaking calmly aloud…" : "Tap play to listen hands-free"}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                  {settings.voiceRate.toFixed(1)}×
                </span>
                <button
                  type="button"
                  onClick={togglePlayScanAnswer}
                  className="w-9 h-9 rounded-full bg-slate-900 hover:bg-slate-800 text-white flex items-center justify-center shadow transition-transform active:scale-95"
                  aria-label="Play or pause spoken guide"
                >
                  {playingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-white" />
              <span className="w-1.5 h-1.5 rounded-full bg-white/40" />
            </div>
          </div>
        </div>

        {/* Right Crisp Soft-Ice "Adherence goal" Circular Gradient Ring (exact twin of Recovery goal!) */}
        <button
          type="button"
          onClick={onOpenAlarms}
          className="md:col-span-5 rounded-[30px] p-5 sm:p-6 border shadow-sm flex flex-col justify-between text-left hover:shadow-md transition-shadow min-h-[205px]"
          style={{
            background: isHighContrast ? "var(--surface-muted)" : "#F4F7FD",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <h3 className="text-[20px] font-medium tracking-[-0.015em] leading-[1.15]">
              Adherence
              <br />
              goal
            </h3>
            <span
              className="px-3.5 py-1 rounded-full text-xs font-semibold shadow-sm border"
              style={{ background: "var(--surface)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              7 Days ▾
            </span>
          </div>

          <div className="flex items-center justify-center py-1">
            <div className="relative w-36 h-36">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <defs>
                  <linearGradient id="mgGoalRing" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#9BC2FA" />
                    <stop offset="100%" stopColor="#587EE8" />
                  </linearGradient>
                </defs>
                <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="10" />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="url(#mgGoalRing)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={ringStrokeDash}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                  Stay on track
                </span>
                <span className="text-xl font-semibold tracking-tight" style={{ color: "#4D73D8" }}>
                  +{Math.round(adherencePercent)}%
                </span>
              </div>
            </div>
          </div>
        </button>
      </section>
    </div>
  );
}
