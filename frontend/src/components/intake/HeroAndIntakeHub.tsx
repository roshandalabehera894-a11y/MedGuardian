import { useState } from "react";
import { ArrowRight, Camera, FileUp, Mic, Play, ShieldCheck, Sparkles, Upload, X } from "lucide-react";
import type { DemoScenario } from "../../lib/api";

interface HeroAndIntakeHubProps {
  demos: DemoScenario[];
  running: boolean;
  patientContext: { age_group: string; allergies: string[]; existing_conditions: string[] };
  onPatientContextChange: (ctx: { age_group: string; allergies: string[]; existing_conditions: string[] }) => void;
  onRunDemo: (scenarioId: string) => void;
  onRunUploadAudit: (files: File[], rawText: string, cameraImages: Array<{ name: string; dataUrl: string }>) => void;
  onOpenVoice: () => void;
  onOpenCamera: () => void;
  cameraImages: Array<{ name: string; dataUrl: string }>;
  onRemoveCameraImage: (idx: number) => void;
}

const CONTEXT_CHIPS = [
  { key: "Senior 65+", type: "age" },
  { key: "Adult", type: "age" },
  { key: "Penicillin Allergy", type: "allergy", value: "Penicillin" },
  { key: "Sulfa Allergy", type: "allergy", value: "Sulfa" },
  { key: "Cardiac Stent", type: "cond" },
  { key: "Diabetes", type: "cond" },
  { key: "Hypothyroidism", type: "cond" },
];

export function HeroAndIntakeHub({
  demos, running, patientContext, onPatientContextChange, onRunDemo,
  onRunUploadAudit, onOpenVoice, onOpenCamera, cameraImages, onRemoveCameraImage,
}: HeroAndIntakeHubProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [rawText, setRawText] = useState("");
  const [showUploadBox, setShowUploadBox] = useState(false);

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

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden mg-card rounded-[32px] p-6 sm:p-8 text-center">
        <div className="pointer-events-none absolute -top-16 -left-14 w-64 h-64 rounded-full blur-3xl opacity-75" style={{ background: "var(--orb-1)" }} />
        <div className="pointer-events-none absolute -bottom-16 -right-12 w-72 h-72 rounded-full blur-3xl opacity-75" style={{ background: "var(--orb-2)" }} />
        <div className="relative z-10 max-w-2xl mx-auto space-y-3">
          <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-extrabold border" style={{ background: "var(--surface-glass)", borderColor: "var(--border-subtle)", color: "var(--accent)" }}>
            <ShieldCheck className="w-4 h-4" /> Autonomous Cyclic Multi-Agent Safety &amp; Hospital Bill Auditor
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
            Healthcare Safety, <span style={{ color: "var(--accent)" }}>Clarified.</span>
          </h1>
          <p className="text-sm sm:text-base max-w-xl mx-auto" style={{ color: "var(--text-secondary)" }}>
            Speak, snap a photo, or upload up to 3 prescriptions &amp; hospital bills. MedGuardian unpacks hidden drug combinations, flags overcharges with exact math, and sets elder-friendly voice alarms.
          </p>
          <div className="mt-5 mg-glass rounded-full p-2 shadow-xl flex flex-wrap items-center justify-between gap-2 max-w-xl mx-auto">
            <button type="button" onClick={onOpenVoice} className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full font-extrabold text-sm" style={{ background: "var(--accent)", color: "#ffffff" }}><Mic className="w-4 h-4" /> Talk to AI</button>
            <button type="button" onClick={onOpenCamera} className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full font-bold text-sm border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}><Camera className="w-4 h-4" style={{ color: "var(--accent)" }} /> Scan Camera</button>
            <button type="button" onClick={() => setShowUploadBox((s) => !s)} className="flex-1 min-w-[120px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full font-bold text-sm" style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}><FileUp className="w-4 h-4" /> Upload / Text</button>
          </div>
        </div>
      </section>

      {(showUploadBox || cameraImages.length > 0 || files.length > 0) && (
        <section className="mg-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold">Multi-Document Intake Hub (Up to 3 Prescriptions / Bills)</h2>
            <button type="button" onClick={() => setShowUploadBox(false)} className="text-xs font-bold" style={{ color: "var(--text-secondary)" }}>Hide</button>
          </div>
          <label className="flex flex-col items-center justify-center p-5 rounded-2xl border-2 border-dashed cursor-pointer text-center" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
            <Upload className="w-6 h-6 mb-1.5" style={{ color: "var(--accent)" }} />
            <span className="text-sm font-extrabold">Drop Prescription Photos, PDFs, or Hospital Bills here</span>
            <span className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>Supports PNG, JPG, PDF, TXT (up to 3 documents simultaneously)</span>
            <input type="file" multiple accept="image/*,.pdf,.txt" className="hidden" onChange={(e) => handleFiles(e.target.files)} />
          </label>
          {(files.length > 0 || cameraImages.length > 0) && (
            <div className="flex flex-wrap gap-2">
              {files.map((f, idx) => (
                <span key={`f-${idx}`} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border" style={{ background: "var(--accent-soft)", borderColor: "var(--accent)", color: "var(--accent)" }}>
                  {f.name} <button type="button" onClick={() => setFiles((p) => p.filter((_, i) => i !== idx))}><X className="w-3.5 h-3.5" /></button>
                </span>
              ))}
              {cameraImages.map((img, idx) => (
                <span key={`c-${idx}`} className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-bold border" style={{ background: "var(--safe-bg)", borderColor: "var(--safe-border)", color: "var(--safe-text)" }}>
                  📷 {img.name} <button type="button" onClick={() => onRemoveCameraImage(idx)}><X className="w-3.5 h-3.5" /></button>
                </span>
              ))}
            </div>
          )}
          <textarea rows={4} value={rawText} onChange={(e) => setRawText(e.target.value)} placeholder="Or paste prescriptions & hospital bill items here…" className="w-full rounded-2xl p-3.5 border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
          <div className="flex flex-wrap gap-2">
            {CONTEXT_CHIPS.map((chip) => {
              const active = chip.type === "age" ? patientContext.age_group === chip.key : chip.type === "allergy" ? patientContext.allergies.includes(chip.value || chip.key) : patientContext.existing_conditions.includes(chip.key);
              return (
                <button key={chip.key} type="button" onClick={() => toggleChip(chip)} className="px-3 py-1.5 rounded-full text-xs font-bold border" style={{ background: active ? "var(--accent)" : "var(--surface)", color: active ? "#ffffff" : "var(--text-primary)", borderColor: active ? "var(--accent)" : "var(--border-subtle)" }}>
                  {active ? "✓ " : "+ "}{chip.key}
                </button>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button type="button" disabled={!canSubmitCustom || running} onClick={() => onRunUploadAudit(files, rawText, cameraImages)} className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-extrabold text-sm shadow-lg disabled:opacity-45" style={{ background: "var(--accent)", color: "#ffffff" }}>
              <Play className="w-4 h-4" /> {running ? "Running Multi-Agent Audit…" : "Run Autonomous Safety & Bill Audit"}
            </button>
          </div>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg font-extrabold flex items-center gap-2"><Sparkles className="w-5 h-5" style={{ color: "var(--accent)" }} /> One-Click Clinical &amp; Billing Demo Scenarios</h2>
          <span className="text-xs font-semibold hidden sm:inline" style={{ color: "var(--text-secondary)" }}>Live SSE • Self-Correction Loop • Real Math</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {demos.map((sc, idx) => (
            <button key={sc.id} type="button" disabled={running} onClick={() => onRunDemo(sc.id)} className="mg-card rounded-3xl p-5 text-left flex flex-col justify-between gap-3 transition-all hover:-translate-y-0.5 disabled:opacity-55" style={idx === 0 ? { borderColor: "var(--accent)", borderWidth: "2px" } : undefined}>
              <div className="space-y-2">
                <span className="inline-block text-[11px] font-extrabold px-2.5 py-1 rounded-full" style={{ background: idx === 0 ? "var(--warn-bg)" : "var(--accent-soft)", color: idx === 0 ? "var(--warn-text)" : "var(--accent)" }}>{sc.badge}</span>
                <h3 className="font-extrabold text-base leading-snug">{sc.title}</h3>
                <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{sc.description}</p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t text-xs font-extrabold" style={{ borderColor: "var(--border-subtle)", color: "var(--accent)" }}>
                <span>Run Live Audit ({sc.document_count} docs)</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
