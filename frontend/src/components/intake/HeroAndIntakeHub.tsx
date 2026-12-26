import { useState } from "react";
import {
  AlarmClock,
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  FileUp,
  Mic,
  Pause,
  Play,
  Plus,
  Sparkles,
  Stethoscope,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { BOTANICAL_DARK_IMG, HEART_HERO_IMG } from "../../assets/luxuryArt";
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
  patientContext: { age_group: string; allergies: string[]; existing_conditions: string[] };
  onPatientContextChange: (ctx: { age_group: string; allergies: string[]; existing_conditions: string[] }) => void;
  onRunDemo: (scenarioId: string) => void;
  onRunUploadAudit: (files: File[], rawText: string, cameraImages: Array<{ name: string; dataUrl: string }>) => void;
  onOpenVoice: () => void;
  onOpenCamera: () => void;
  onOpenAlarms: () => void;
  onOpenAuth: () => void;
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

const SPECIALIST_META = [
  { name: "Dr. Mehta & Verma", role: "Cardio + Ortho + Bill", initials: "MV", bg: "from-sky-500 to-indigo-700" },
  { name: "Dr. P. Nair", role: "Thyroid + Generics", initials: "PN", bg: "from-teal-500 to-blue-700" },
  { name: "Dr. R. Kulkarni", role: "Clean Calibration", initials: "RK", bg: "from-slate-600 to-slate-800" },
];

export function HeroAndIntakeHub({
  user,
  demos,
  stream,
  adherencePercent,
  patientContext,
  onPatientContextChange,
  onRunDemo,
  onRunUploadAudit,
  onOpenVoice,
  onOpenCamera,
  onOpenAlarms,
  onOpenAuth,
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
    : "linear-gradient(125deg, #6A95C0 0%, #7BA3CA 48%, #91B5D6 100%)";

  const ringStrokeDash = `${Math.round((Math.min(100, Math.max(10, adherencePercent)) / 100) * 289)} 289`;

  return (
    <div className="space-y-5">
      {/* ===================================================================== */}
      {/* ROW 1: SIGNATURE LUXURY "HEALTH & SAFETY OVERVIEW" HERO + 3D HEART    */}
      {/* ===================================================================== */}
      <section
        className="relative overflow-hidden rounded-[28px] p-5 sm:p-7 text-white shadow-xl"
        style={{ background: heroBg }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center relative z-10">
          {/* Left Column: Title + Translucent Frosted Scan Sub-Card (exact match to photo!) */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h1 className="text-2xl sm:text-[32px] font-semibold tracking-tight leading-[1.12]">
                  Health safety
                  <br />
                  overview
                </h1>
                {user && (
                  <p className="text-xs text-white/85 mt-1 font-medium">
                    Signed in as {user.full_name}
                  </p>
                )}
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-3.5 py-1.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/30 text-xs font-semibold transition-colors"
                >
                  Sign In
                </button>
              )}
            </div>

            {/* Frosted Glass Translucent Card inside Hero */}
            <div className="rounded-[24px] p-4 sm:p-5 bg-white/20 backdrop-blur-xl border border-white/30 shadow-lg space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-2">
                  <div className="text-base font-semibold leading-snug">
                    Scan prescription
                    <br />
                    or hospital bill
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold">Camera</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white text-slate-800 text-[11px] font-bold">Voice</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] font-semibold">PDF</span>
                  </div>
                </div>
                <img
                  src={BOTANICAL_DARK_IMG}
                  alt="MedGuardian floral wellness emblem"
                  className="w-16 h-16 rounded-2xl object-cover border border-white/40 shadow-md shrink-0"
                />
              </div>

              <div className="space-y-1">
                <div className="text-xs font-semibold text-white">Easy 1-tap audit for seniors 60+</div>
                <p className="text-[11.5px] leading-relaxed text-white/85">
                  Snap a photo, speak aloud, or upload up to 3 prescriptions &amp; bills. Your plain-language spoken answer appears directly underneath.
                </p>
              </div>

              {/* Action Pills inside the Frosted Card */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={onOpenCamera}
                  className="flex-1 min-w-[125px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-white text-slate-900 font-bold text-xs shadow-md hover:bg-white/95 transition-transform active:scale-95"
                >
                  <Camera className="w-4 h-4 text-blue-600" />
                  Scan Camera
                  <Plus className="w-3.5 h-3.5 opacity-70" />
                </button>
                <button
                  type="button"
                  onClick={onOpenVoice}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-white/25 hover:bg-white/35 border border-white/35 text-white font-semibold text-xs backdrop-blur-md transition-colors"
                >
                  <Mic className="w-4 h-4" />
                  Talk AI
                </button>
                <button
                  type="button"
                  onClick={() => setShowUploadBox((s) => !s)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white font-semibold text-xs transition-colors"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  Upload / Type
                </button>
              </div>
            </div>
          </div>

          {/* Center Column: Sculptural 3D Translucent Glass Heart (exact hero centerpiece!) */}
          <div className="lg:col-span-4 flex items-center justify-center relative py-1">
            <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
              <img
                src={HEART_HERO_IMG}
                alt="3D translucent crystal heart biometric visual"
                className="w-full h-full object-contain select-none pointer-events-none"
                style={{
                  WebkitMaskImage: "radial-gradient(closest-side at center, rgba(0,0,0,1) 80%, rgba(0,0,0,0) 100%)",
                  maskImage: "radial-gradient(closest-side at center, rgba(0,0,0,1) 80%, rgba(0,0,0,0) 100%)",
                }}
              />
              {/* Subtle floating biometric indicator dots */}
              <span className="absolute top-12 right-14 w-3 h-3 rounded-full bg-white shadow-[0_0_12px_#fff] animate-pulse" />
              <span className="absolute bottom-16 left-14 w-2.5 h-2.5 rounded-full bg-sky-100 shadow-[0_0_10px_#fff]" />
            </div>
          </div>

          {/* Right Column: Live ECG Wave + SpO2/Safety Badge + Frosted Lavender Callout */}
          <div className="lg:col-span-3 flex flex-col justify-between gap-4">
            <div className="space-y-2">
              <div className="flex justify-end">
                <span className="px-3 py-1 rounded-full bg-white text-slate-800 text-xs font-bold shadow-md">
                  Safety <span className="text-blue-600">99%</span>
                </span>
              </div>
              <svg viewBox="0 0 240 68" className="w-full h-16 overflow-visible" aria-hidden="true">
                <path
                  d="M0 38 Q30 38 48 26 T92 38 T130 52 T168 30 T204 42 L240 34"
                  fill="none"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle cx="130" cy="48" r="9" fill="rgba(255,255,255,0.28)" />
                <circle cx="130" cy="48" r="4.5" fill="#ffffff" />
              </svg>
            </div>

            {/* Translucent Lavender Alert Callout Card (matching photo bottom-right inside hero!) */}
            <button
              type="button"
              onClick={() => (audit ? scanOutputRef.current?.scrollIntoView({ behavior: "smooth" }) : onRunDemo(demos[0]?.id || "flagship_elderly_dual_rx_bill"))}
              className="text-left rounded-[22px] p-4 border border-white/30 backdrop-blur-xl shadow-lg transition-transform hover:scale-[1.01]"
              style={{ background: "rgba(166, 146, 194, 0.52)" }}
            >
              <div className="text-sm font-semibold leading-snug text-white">
                {audit
                  ? audit.safety_status === "HIGH_ALERT_CONSULT_DOCTOR"
                    ? "Medication conflict & bill alert detected!"
                    : "Scan complete — review verified report!"
                  : "Check hidden drug conflicts & bill markups!"}
              </div>
              <div className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-white/95 underline underline-offset-4">
                {audit ? "View answer below" : "Run Flagship Demo"}
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* EXPANDABLE UPLOAD / PASTE / CAMERA ATTACHMENTS PANEL (WHEN OPENED) */}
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
      {/* ROW 2: "CHOOSE YOUR CARE AUDIT" FROSTED CARD + DARK BOTANICAL ALARMS  */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Wide Frosted Iridescent Card (matches "Choose your personal doctor") */}
        <div
          className="lg:col-span-8 rounded-[28px] p-5 sm:p-6 shadow-md border flex flex-col justify-between gap-4"
          style={{
            background: isHighContrast
              ? "var(--surface-muted)"
              : "linear-gradient(125deg, #6282B4 0%, #9BB4D6 36%, #E5D6DC 68%, #F4F7FC 100%)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold leading-tight" style={{ color: isHighContrast ? "var(--text-primary)" : "#ffffff" }}>
                Choose your
                <br />
                instant care audit
              </h2>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-white/85 text-slate-800 shadow-sm">
              1-Tap Clinical Demos
            </span>
          </div>

          {/* Rounded Specialist / Demo Portrait Cards Carousel (mirrors the 4 rounded cards in photo!) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {demos.map((sc, idx) => {
              const meta = SPECIALIST_META[idx] || SPECIALIST_META[0];
              return (
                <button
                  key={sc.id}
                  type="button"
                  disabled={stream.running}
                  onClick={() => onRunDemo(sc.id)}
                  className="group rounded-[22px] p-3.5 bg-white/88 hover:bg-white text-slate-900 backdrop-blur-md border border-white shadow-md text-left flex flex-col justify-between gap-2.5 transition-all hover:-translate-y-0.5 disabled:opacity-55"
                >
                  <div className="flex items-center gap-2.5">
                    <div className={`w-11 h-11 rounded-2xl bg-gradient-to-br ${meta.bg} text-white flex items-center justify-center font-extrabold text-sm shadow-sm shrink-0`}>
                      {meta.initials}
                    </div>
                    <div className="min-w-0">
                      <div className="font-extrabold text-xs truncate">{meta.name}</div>
                      <div className="text-[11px] text-slate-500 truncate">{meta.role}</div>
                    </div>
                  </div>
                  <div className="text-xs font-bold leading-snug text-slate-800 line-clamp-2">
                    {sc.title}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-blue-600 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <Stethoscope className="w-3.5 h-3.5" />
                      {idx === 0 ? "Flagship Loop" : "Run Audit"}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Deep Midnight Botanical Card (matches "Personal sleep tracking" in photo!) */}
        <div
          className="lg:col-span-4 relative overflow-hidden rounded-[28px] p-5 sm:p-6 text-white shadow-lg min-h-[225px] flex flex-col justify-between"
          style={{
            backgroundImage: isHighContrast
              ? undefined
              : `linear-gradient(180deg, rgba(10,18,45,0.45) 0%, rgba(10,18,45,0.22) 55%, rgba(10,18,45,0.72) 100%), url(${BOTANICAL_DARK_IMG})`,
            backgroundColor: "#0d1a3a",
            backgroundSize: "cover",
            backgroundPosition: "center",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-semibold leading-tight drop-shadow">
                Daily medicine
                <br />
                &amp; check-ups
              </h2>
              <p className="text-xs text-white/85 mt-1">Spoken chime alarms for elders</p>
            </div>
            <button
              type="button"
              onClick={onOpenAlarms}
              className="w-9 h-9 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/30 flex items-center justify-center"
              title="Open Daily Alarms"
            >
              <AlarmClock className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-6">
            <button
              type="button"
              onClick={onOpenAlarms}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/95 text-slate-900 font-bold text-xs shadow-md"
            >
              <AlarmClock className="w-3.5 h-3.5 text-blue-600" />
              Open Alarms
            </button>
            <a
              href="https://github.com/roshandalabehera894-a11y/MedGuardian/releases/latest/download/MedGuardian.apk"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-black/35 hover:bg-black/50 backdrop-blur-md border border-white/30 text-white font-semibold text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Download app
            </a>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* ROW 3: FLOATING AUDIO PETAL CARD + "ADHERENCE GOAL" CIRCULAR GAUGE    */}
      {/* ===================================================================== */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Left Deep Botanical Voice Companion Card with Floating White Pill Audio Player */}
        <div
          className="md:col-span-7 relative overflow-hidden rounded-[28px] p-5 min-h-[180px] flex flex-col justify-between shadow-md"
          style={{
            backgroundImage: isHighContrast
              ? undefined
              : `linear-gradient(160deg, rgba(9,16,38,0.35) 0%, rgba(9,16,38,0.68) 100%), url(${BOTANICAL_DARK_IMG})`,
            backgroundColor: "#0e1d42",
            backgroundSize: "cover",
            backgroundPosition: "center 35%",
          }}
        >
          <div className="flex items-center justify-between text-white">
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25">
              Interactive Talking AI • English &amp; Hindi
            </span>
            <button
              type="button"
              onClick={onOpenVoice}
              className="text-xs font-bold underline underline-offset-4 text-white/95 hover:text-white"
            >
              Open Voice Chat →
            </button>
          </div>

          {/* Exact Floating Crisp-White Pill Audio Bar (from bottom-left of reference photo!) */}
          <div className="bg-white/95 text-slate-900 rounded-full p-2 pl-2.5 pr-3 shadow-xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={BOTANICAL_DARK_IMG}
                alt="Voice track cover"
                className="w-10 h-10 rounded-full object-cover shrink-0 border border-slate-200"
              />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-extrabold truncate">
                  {audit ? "Listen to Your Scan Answer" : "Calm Elder Voice Companion"}
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {playingAudio ? "Speaking calmly aloud…" : "Tap play to hear safety & dose guidance"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-mono text-slate-400 hidden sm:inline">
                {settings.voiceRate.toFixed(1)}×
              </span>
              <button
                type="button"
                onClick={togglePlayScanAnswer}
                className="w-9 h-9 rounded-full bg-slate-900 text-white flex items-center justify-center shadow"
                aria-label="Play or pause spoken guide"
              >
                {playingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Right Crisp White "Adherence & Recovery Goal" Circular Gauge (exact match to photo!) */}
        <button
          type="button"
          onClick={onOpenAlarms}
          className="md:col-span-5 rounded-[28px] p-5 border shadow-sm flex flex-col justify-between text-left hover:shadow-md transition-shadow"
          style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-start justify-between gap-2 w-full">
            <div>
              <h3 className="text-lg font-semibold leading-tight">
                Adherence
                <br />
                goal
              </h3>
            </div>
            <span
              className="px-3 py-1 rounded-full text-xs font-semibold border"
              style={{ background: "var(--surface)", borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              7 Days ▾
            </span>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="relative w-32 h-32">
              <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                <defs>
                  <linearGradient id="mgGoalRing" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#93c5fd" />
                    <stop offset="100%" stopColor="#3b82f6" />
                  </linearGradient>
                </defs>
                <circle cx="60" cy="60" r="46" fill="none" stroke="var(--border-subtle)" strokeWidth="9" />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="url(#mgGoalRing)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringStrokeDash}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                <span className="text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}>
                  Stay on track
                </span>
                <span className="text-lg font-extrabold" style={{ color: "var(--accent)" }}>
                  {Math.round(adherencePercent)}%
                </span>
              </div>
            </div>
          </div>
        </button>
      </section>
    </div>
  );
}
