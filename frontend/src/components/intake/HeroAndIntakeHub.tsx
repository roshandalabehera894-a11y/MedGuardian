import { useState } from "react";
import { AlarmClock, ArrowRight, Camera, CheckCircle2, FileUp, HeartPulse, Mic, Pause, Play, ShieldCheck, Sparkles, Upload, Volume2, X } from "lucide-react";
import { useAccessibility } from "../../context/AccessibilityContext";
import type { AuditStreamState } from "../../hooks/useAuditStream";
import type { DemoScenario, UserProfile } from "../../lib/api";
import { speakAloud, stopSpeaking } from "../../lib/speech";
import { SeverityBadge } from "../common/SeverityBadge";

interface HeroAndIntakeHubProps {
  user: UserProfile | null;
  demos: DemoScenario[];
  stream: AuditStreamState;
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

export function HeroAndIntakeHub({
  user, demos, stream, patientContext, onPatientContextChange, onRunDemo, onRunUploadAudit,
  onOpenVoice, onOpenCamera, onOpenAlarms, onOpenAuth, cameraImages, onRemoveCameraImage, scanOutputRef,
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
      onPatientContextChange({ ...patientContext, allergies: exists ? patientContext.allergies.filter((a) => a !== val) : [...patientContext.allergies, val] });
    } else {
      const exists = patientContext.existing_conditions.includes(chip.key);
      onPatientContextChange({ ...patientContext, existing_conditions: exists ? patientContext.existing_conditions.filter((c) => c !== chip.key) : [...patientContext.existing_conditions, chip.key] });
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
    if (!audit) return "Welcome to MedGuardian. Tap Scan Camera to photograph any prescription or hospital bill, or tap Talk to AI to ask a question aloud.";
    const lines: string[] = [];
    if (audit.safety_status === "HIGH_ALERT_CONSULT_DOCTOR") lines.push("Important safety check found. Please talk to your doctor or pharmacist before taking these medicines together.");
    else if (audit.safety_status === "REVIEW_NEEDED") lines.push("Good news: no severe conflicts, just a few timing or billing details worth reviewing.");
    else lines.push("Everything looks clear and low risk. Your medicines and bill passed every safety check.");
    if (duplicates.length > 0) lines.push(duplicates[0].message);
    if (interactions.length > 0) lines.push(`${interactions[0].title}: ${interactions[0].clinical_risk}`);
    if (totalDisputable > 0) lines.push(`Hospital bill audit found rupees ${Math.round(totalDisputable)} in overcharges that you can dispute.`);
    if (totalGenericSavings > 0) lines.push(`You may also save around rupees ${Math.round(totalGenericSavings)} per month with verified Jan Aushadhi generics.`);
    return lines.join(" ");
  };

  const togglePlayScanAnswer = () => {
    if (playingAudio) { stopSpeaking(); setPlayingAudio(false); return; }
    setPlayingAudio(true);
    speakAloud(buildPlainScanAnswer(), settings.voiceRate, settings.language);
    window.setTimeout(() => setPlayingAudio(false), 12000);
  };

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 relative overflow-hidden rounded-[32px] p-6 sm:p-7 text-white shadow-2xl flex flex-col justify-between min-h-[270px]" style={{ background: "var(--luxury-hero)" }}>
          <svg viewBox="0 0 600 120" className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-[85%] opacity-25" aria-hidden="true">
            <path d="M0 65 L140 65 L165 65 L182 22 L202 98 L220 45 L235 65 L355 65 L380 65 L398 18 L418 102 L436 42 L452 65 L600 65" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="pointer-events-none absolute -right-12 -bottom-12 w-60 h-60 rounded-full bg-white/15 blur-2xl" />
          <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-md space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md text-xs font-bold border border-white/25">
                <ShieldCheck className="w-3.5 h-3.5" /> {user ? `Hello, ${user.full_name}` : "Senior-Friendly Care • Non-Diagnostic Lock"}
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight">Health &amp; Safety Overview</h1>
              <p className="text-sm text-white/90 leading-relaxed">Scan any prescription or hospital bill, ask a question aloud, and get crystal-clear verified answers right underneath.</p>
            </div>
            <div className="hidden sm:flex flex-col items-end gap-2">
              <div className="px-3.5 py-2 rounded-2xl bg-white/20 backdrop-blur-md border border-white/30 text-right">
                <div className="text-[11px] font-bold text-white/80">Safety Engine</div>
                <div className="text-base font-extrabold flex items-center gap-1.5"><HeartPulse className="w-4 h-4 text-rose-200" /> 99.8% Verified</div>
              </div>
              <div className="px-3 py-1.5 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-[11px] font-bold">RxNorm • OpenFDA • Jan Aushadhi</div>
            </div>
          </div>

          <div className="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="bg-white/95 text-slate-900 rounded-full pl-2.5 pr-4 py-2 shadow-xl flex items-center gap-3 max-w-md">
              <button type="button" onClick={togglePlayScanAnswer} className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-md" style={{ background: "var(--accent)" }} aria-label="Play voice guide">
                {playingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <div className="min-w-0">
                <div className="text-xs font-extrabold truncate">{audit ? "Listen to Your Latest Scan Summary" : "MedGuardian Voice Guide"}</div>
                <div className="text-[11px] text-slate-500 truncate">{playingAudio ? "Speaking calmly at senior speed…" : "Tap play to hear clear instructions aloud"}</div>
              </div>
            </div>
            {!user && (
              <button type="button" onClick={onOpenAuth} className="px-4 py-2.5 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/35 text-xs font-extrabold">Sign In (Google / Facebook) →</button>
            )}
          </div>
        </div>

        <div className="xl:col-span-4 rounded-[32px] p-6 text-white shadow-xl relative overflow-hidden flex flex-col justify-between min-h-[270px]" style={{ background: "var(--luxury-botanical)" }}>
          <div className="pointer-events-none absolute -top-10 -right-10 w-44 h-44 rounded-full bg-blue-400/20 blur-2xl" />
          <div className="relative z-10 flex items-center justify-between">
            <div><div className="text-xs font-bold text-white/75 uppercase tracking-wider">Daily Care Goal</div><h2 className="text-xl font-extrabold mt-0.5">Medicine Alarms</h2></div>
            <button type="button" onClick={onOpenAlarms} className="p-2.5 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/20"><AlarmClock className="w-5 h-5" /></button>
          </div>
          <div className="relative z-10 flex items-center gap-4 my-4">
            <div className="relative w-20 h-20 shrink-0">
              <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
                <circle cx="40" cy="40" r="32" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="7" />
                <circle cx="40" cy="40" r="32" fill="none" stroke="#93c5fd" strokeWidth="7" strokeLinecap="round" strokeDasharray="176 201" />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center font-extrabold text-base">On Track</div>
            </div>
            <div className="text-xs text-white/85 space-y-1"><div className="font-bold text-white">Spoken Chime Reminders</div><p>Daily pill times + Weekly BP &amp; Monthly Doctor Check-Ups.</p></div>
          </div>
          <button type="button" onClick={onOpenAlarms} className="relative z-10 w-full py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-xs font-extrabold flex items-center justify-center gap-2"><AlarmClock className="w-4 h-4" /> Open Daily Alarms &amp; Check-Ups</button>
        </div>
      </section>

      <section className="mg-card rounded-[32px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="text-xl font-extrabold">Easy Scan &amp; Voice Station</h2><p className="text-sm" style={{ color: "var(--text-secondary)" }}>Tap one big button below — your answer appears right underneath!</p></div>
          <span className="text-xs font-extrabold px-3 py-1.5 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>Designed for 60+ Seniors &amp; Families</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <button type="button" onClick={onOpenCamera} className="p-5 rounded-3xl text-left text-white shadow-lg flex flex-col justify-between gap-3 min-h-[132px]" style={{ background: "var(--accent)" }}>
            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center"><Camera className="w-6 h-6" /></div>
            <div><div className="text-lg font-extrabold leading-tight">1. Scan with Camera</div><div className="text-xs text-white/90 mt-0.5">Snap prescription, pill strip, or bill</div></div>
          </button>
          <button type="button" onClick={onOpenVoice} className="p-5 rounded-3xl text-left border-2 flex flex-col justify-between gap-3 min-h-[132px]" style={{ background: "var(--surface-muted)", borderColor: "var(--accent)" }}>
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Mic className="w-6 h-6" /></div>
            <div><div className="text-lg font-extrabold leading-tight">2. Talk to MedGuardian</div><div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>Ask in English or Hindi — speaks back</div></div>
          </button>
          <button type="button" onClick={() => setShowUploadBox((s) => !s)} className="p-5 rounded-3xl text-left border-2 flex flex-col justify-between gap-3 min-h-[132px]" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}><FileUp className="w-6 h-6" /></div>
            <div><div className="text-lg font-extrabold leading-tight">3. Upload PDF / Type</div><div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>Drop up to 3 bills or prescriptions</div></div>
          </button>
        </div>

        {(showUploadBox || cameraImages.length > 0 || files.length > 0) && (
          <div className="pt-4 border-t space-y-4" style={{ borderColor: "var(--border-subtle)" }}>
            <label className="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed cursor-pointer text-center" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
              <Upload className="w-6 h-6 mb-1.5" style={{ color: "var(--accent)" }} />
              <span className="text-sm font-extrabold">Tap or Drop Prescription Photos, PDFs, or Hospital Bills</span>
              <span className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>Up to 3 documents simultaneously (PNG, JPG, PDF, TXT)</span>
              <input type="file" multiple accept="image/*,.pdf,.txt" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
            </label>
            {(files.length > 0 || cameraImages.length > 0) && (
              <div className="flex flex-wrap gap-2">
                {files.map((f, idx) => <span key={`f-${idx}`} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border" style={{ background: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent)" }}>{f.name} <button type="button" onClick={() => setFiles((p) => p.filter((_, i) => i !== idx))}><X className="w-3.5 h-3.5" /></button></span>)}
                {cameraImages.map((img, idx) => <span key={`c-${idx}`} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border" style={{ background: "var(--safe-bg)", borderColor: "var(--safe-border)", color: "var(--safe-text)" }}>📷 {img.name} <button type="button" onClick={() => onRemoveCameraImage(idx)}><X className="w-3.5 h-3.5" /></button></span>)}
              </div>
            )}
            <textarea rows={3} value={rawText} onChange={(e) => setRawText(e.target.value)} placeholder="Or type/paste medicine names or hospital bill lines here…" className="w-full rounded-2xl p-3.5 border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {CONTEXT_CHIPS.map((chip) => {
                  const active = chip.type === "age" ? patientContext.age_group === chip.key : chip.type === "allergy" ? patientContext.allergies.includes(chip.value || chip.key) : patientContext.existing_conditions.includes(chip.key);
                  return <button key={chip.key} type="button" onClick={() => toggleChip(chip)} className="px-3 py-1.5 rounded-full text-xs font-bold border" style={{ background: active ? "var(--accent)" : "var(--surface)", color: active ? "#ffffff" : "var(--text-primary)", borderColor: active ? "var(--accent)" : "var(--border-subtle)" }}>{active ? "✓ " : "+ "}{chip.key}</button>;
                })}
              </div>
              <button type="button" disabled={!canSubmitCustom || stream.running} onClick={() => onRunUploadAudit(files, rawText, cameraImages)} className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-extrabold text-sm shadow-lg disabled:opacity-45 text-white" style={{ background: "var(--accent)" }}>
                <Sparkles className="w-4 h-4" /> {stream.running ? "Scanning Now…" : "Scan & Show Answer Below"}
              </button>
            </div>
          </div>
        )}

        <div className="pt-3 border-t space-y-2.5" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Or Try Instant 1-Tap Clinical &amp; Billing Demos</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {demos.map((sc, idx) => (
              <button key={sc.id} type="button" disabled={stream.running} onClick={() => onRunDemo(sc.id)} className="rounded-2xl p-4 text-left border-2 flex flex-col justify-between gap-2 transition-all hover:-translate-y-0.5 disabled:opacity-50" style={{ background: "var(--surface-muted)", borderColor: idx === 0 ? "var(--accent)" : "var(--border-subtle)" }}>
                <div>
                  <span className="inline-block text-[10px] font-extrabold px-2.5 py-0.5 rounded-full mb-1.5" style={{ background: idx === 0 ? "var(--warn-bg)" : "var(--accent-soft)", color: idx === 0 ? "var(--warn-text)" : "var(--accent)" }}>{sc.badge}</span>
                  <div className="font-extrabold text-sm leading-snug">{sc.title}</div>
                </div>
                <div className="flex items-center justify-between text-xs font-extrabold pt-1" style={{ color: "var(--accent)" }}><span>Scan &amp; Audit</span><ArrowRight className="w-3.5 h-3.5" /></div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {(stream.running || audit) && (
        <section ref={scanOutputRef} id="scan-output-anchor" className="mg-card rounded-[32px] p-5 sm:p-6 border-2 space-y-4" style={{ borderColor: "var(--accent)" }}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-md" style={{ background: "var(--luxury-hero)" }}><Sparkles className="w-5 h-5" /></div>
              <div>
                <h2 className="text-xl font-extrabold">Your Scan Answer</h2>
                <p className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                  {stream.running ? "Analyzing prescriptions, FDA interactions & hospital bill math right now…" : "Verified plain-language summary directly beneath your scan"}
                </p>
              </div>
            </div>
            {audit && <SeverityBadge level={audit.safety_status || "REVIEW_NEEDED"} />}
          </div>

          {stream.running ? (
            <div className="rounded-2xl p-5 border flex items-center gap-3.5" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
              <div className="w-6 h-6 rounded-full border-4 border-t-transparent animate-spin shrink-0" style={{ borderColor: "var(--accent)", borderTopColor: "transparent" }} />
              <div className="text-sm font-bold">{stream.events[stream.events.length - 1]?.summary || "Starting autonomous multi-agent safety check…"}</div>
            </div>
          ) : audit ? (
            <div className="space-y-4">
              <div className="rounded-3xl p-4 sm:p-5 border space-y-3" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                <p className="text-base font-semibold leading-relaxed">{buildPlainScanAnswer()}</p>
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button type="button" onClick={togglePlayScanAnswer} className="inline-flex items-center gap-2 px-5 py-3 rounded-full font-extrabold text-sm text-white shadow-md" style={{ background: "var(--accent)" }}>
                    <Volume2 className="w-4 h-4" /> {playingAudio ? "Stop Voice Reading" : "Listen to This Answer Aloud"}
                  </button>
                  <button type="button" onClick={onOpenVoice} className="inline-flex items-center gap-2 px-5 py-3 rounded-full font-bold text-sm border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
                    <Mic className="w-4 h-4" style={{ color: "var(--accent)" }} /> Ask a Follow-Up Question
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div className="rounded-2xl p-3.5 border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
                  <div className="text-xs font-extrabold uppercase" style={{ color: "var(--text-secondary)" }}>1. Safety Findings</div>
                  <div className="font-extrabold mt-1">{interactions.length + duplicates.length === 0 ? <span className="inline-flex items-center gap-1" style={{ color: "var(--safe-text)" }}><CheckCircle2 className="w-4 h-4" /> All Clear</span> : `${interactions.length} Interaction(s), ${duplicates.length} Dose Alert(s)`}</div>
                </div>
                <div className="rounded-2xl p-3.5 border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
                  <div className="text-xs font-extrabold uppercase" style={{ color: "var(--text-secondary)" }}>2. Bill Overcharges</div>
                  <div className="font-extrabold mt-1" style={{ color: totalDisputable > 0 ? "var(--danger-text)" : "var(--safe-text)" }}>₹{totalDisputable.toLocaleString("en-IN")} Disputable</div>
                </div>
                <div className="rounded-2xl p-3.5 border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
                  <div className="text-xs font-extrabold uppercase" style={{ color: "var(--text-secondary)" }}>3. Generic Savings</div>
                  <div className="font-extrabold mt-1" style={{ color: "var(--safe-text)" }}>~₹{Math.round(totalGenericSavings).toLocaleString("en-IN")} / month</div>
                </div>
              </div>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
}
