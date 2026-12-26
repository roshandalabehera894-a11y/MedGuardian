import { useEffect, useState } from "react";
import {
  AlarmClock,
  BookOpen,
  Cpu,
  HeartPulse,
  Mic,
  ShieldCheck,
  Sliders,
  Stethoscope,
} from "lucide-react";
import { AccessibilityProvider, useAccessibility } from "./context/AccessibilityContext";
import { useAuditStream } from "./hooks/useAuditStream";
import { api, type DemoScenario } from "./lib/api";
import { AuditResultsDashboard } from "./components/audit/AuditResultsDashboard";
import { AgentBrainPanel } from "./components/brain/AgentBrainPanel";
import { CameraScannerModal } from "./components/intake/CameraScannerModal";
import { HeroAndIntakeHub } from "./components/intake/HeroAndIntakeHub";
import { KnowledgeHub } from "./components/knowledge/KnowledgeHub";
import { RemindersHub } from "./components/reminders/RemindersHub";
import { AccessibilityDrawer } from "./components/settings/AccessibilityDrawer";
import { TalkingAgentDrawer } from "./components/voice/TalkingAgentDrawer";

type NavSection = "audit" | "reminders" | "knowledge";

function MedGuardianShell() {
  const { settings, updateSettings } = useAccessibility();
  const { state: stream, attachStream, refreshAudit } = useAuditStream();

  const [section, setSection] = useState<NavSection>("audit");
  const [demos, setDemos] = useState<DemoScenario[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraImages, setCameraImages] = useState<Array<{ name: string; dataUrl: string }>>([]);
  const [patientContext, setPatientContext] = useState({
    age_group: "Senior 65+",
    allergies: [] as string[],
    existing_conditions: [] as string[],
  });
  const [launchError, setLaunchError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getDemos()
      .then((res) => setDemos(res.scenarios || []))
      .catch(() => {});
  }, []);

  const handleRunDemo = async (scenarioId: string) => {
    setLaunchError(null);
    setSection("audit");
    try {
      const res = await api.startDemoAudit(scenarioId, patientContext);
      attachStream(res.audit_id);
    } catch (err) {
      setLaunchError(`Could not launch audit: ${String(err)}`);
    }
  };

  const handleRunCustomUpload = async (
    files: File[],
    rawText: string,
    camImages: Array<{ name: string; dataUrl: string }>
  ) => {
    setLaunchError(null);
    setSection("audit");
    try {
      if (files.length > 0 && camImages.length === 0) {
        const fd = new FormData();
        files.slice(0, 3).forEach((f) => fd.append("files", f));
        fd.append("raw_text", rawText);
        fd.append("age_group", patientContext.age_group);
        fd.append("allergies", patientContext.allergies.join(","));
        fd.append("conditions", patientContext.existing_conditions.join(","));
        const res = await api.uploadAuditFiles(fd);
        attachStream(res.audit_id);
        return;
      }

      const docs: Array<Record<string, any>> = [];
      for (const img of camImages.slice(0, 3)) {
        docs.push({
          filename: img.name,
          doc_type: "auto",
          mime_type: "image/jpeg",
          base64_content: img.dataUrl,
          prescriber_hint: "Camera Scan",
        });
      }
      for (const f of files.slice(0, Math.max(0, 3 - docs.length))) {
        const text = await f.text();
        docs.push({
          filename: f.name,
          doc_type: "auto",
          mime_type: f.type || "text/plain",
          text_content: text,
          prescriber_hint: f.name,
        });
      }

      const res = await api.startCustomAudit({
        documents: docs,
        raw_text: rawText,
        patient_context: patientContext,
      });
      attachStream(res.audit_id);
    } catch (err) {
      setLaunchError(`Upload audit failed: ${String(err)}`);
    }
  };

  const isSplit = settings.layoutMode === "split" && section === "audit";

  return (
    <div className="min-h-screen flex flex-col pb-20 md:pb-8">
      <header className="sticky top-0 z-30 mg-glass border-b" style={{ borderColor: "var(--border-subtle)" }}>
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button type="button" onClick={() => setSection("audit")} className="flex items-center gap-2.5 text-left">
            <div className="w-10 h-10 rounded-2xl flex items-center justify-center shadow-md" style={{ background: "var(--accent)", color: "#ffffff" }}>
              <HeartPulse className="w-5 h-5" />
            </div>
            <div>
              <div className="font-extrabold text-lg leading-none tracking-tight">MedGuardian</div>
              <div className="text-[11px] font-semibold hidden sm:block" style={{ color: "var(--text-secondary)" }}>
                Autonomous Safety, Bill &amp; Elder Care AI
              </div>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-1 p-1 rounded-full border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
            {[
              { id: "audit" as const, label: "Safety & Bill Audit", icon: Stethoscope },
              { id: "reminders" as const, label: "Alarms & Check-Ups", icon: AlarmClock },
              { id: "knowledge" as const, label: "Medical DB", icon: BookOpen },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className="px-4 py-2 rounded-full text-xs font-extrabold flex items-center gap-1.5 transition-all"
                  style={{
                    background: active ? "var(--cta-dark)" : "transparent",
                    color: active ? "var(--cta-dark-text)" : "var(--text-primary)",
                  }}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {section === "audit" && (
              <button
                type="button"
                onClick={() => updateSettings({ layoutMode: settings.layoutMode === "split" ? "elder" : "split" })}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border"
                style={{
                  background: settings.layoutMode === "split" ? "var(--accent-soft)" : "var(--surface)",
                  color: settings.layoutMode === "split" ? "var(--accent)" : "var(--text-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Cpu className="w-4 h-4" />
                {settings.layoutMode === "split" ? "Agent Brain: ON" : "Elder Mode: ON"}
              </button>
            )}

            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold shadow-sm"
              style={{ background: "var(--accent)", color: "#ffffff" }}
            >
              <Mic className="w-4 h-4" />
              <span className="hidden sm:inline">Talk AI</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border"
              style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}
              aria-label="Open Accessibility and Color Vision Settings"
            >
              <Sliders className="w-4 h-4" style={{ color: "var(--accent)" }} />
              <span className="hidden lg:inline">Accessibility</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-6">
        {launchError && (
          <div className="mb-4 rounded-2xl p-3.5 text-sm font-bold border" style={{ background: "var(--danger-bg)", color: "var(--danger-text)", borderColor: "var(--danger-border)" }}>
            {launchError}
          </div>
        )}

        {section === "audit" && (
          <div className={isSplit ? "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" : "max-w-5xl mx-auto space-y-6"}>
            <div className={isSplit ? "lg:col-span-7 space-y-6" : "space-y-6"}>
              <HeroAndIntakeHub
                demos={demos}
                running={stream.running}
                patientContext={patientContext}
                onPatientContextChange={setPatientContext}
                onRunDemo={(id) => void handleRunDemo(id)}
                onRunUploadAudit={(f, txt, imgs) => void handleRunCustomUpload(f, txt, imgs)}
                onOpenVoice={() => setVoiceOpen(true)}
                onOpenCamera={() => setCameraOpen(true)}
                cameraImages={cameraImages}
                onRemoveCameraImage={(idx) => setCameraImages((prev) => prev.filter((_, i) => i !== idx))}
              />

              {stream.auditData && (
                <AuditResultsDashboard
                  audit={stream.auditData}
                  onAuditUpdated={(id) => void refreshAudit(id)}
                  onSyncedAlarms={() => setSection("reminders")}
                />
              )}
            </div>

            {isSplit && (
              <div className="lg:col-span-5">
                <AgentBrainPanel stream={stream} />
              </div>
            )}
          </div>
        )}

        {section === "reminders" && (
          <div className="max-w-5xl mx-auto">
            <RemindersHub activeAuditId={stream.auditId} />
          </div>
        )}

        {section === "knowledge" && (
          <div className="max-w-5xl mx-auto">
            <KnowledgeHub />
          </div>
        )}
      </main>

      <footer className="mt-10 border-t py-6 px-4 text-center text-xs" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}>
        <div className="inline-flex items-center gap-1.5 font-bold mb-1" style={{ color: "var(--text-primary)" }}>
          <ShieldCheck className="w-4 h-4" style={{ color: "var(--accent)" }} />
          MedGuardian — Non-Diagnostic Decision Support &amp; Healthcare Transparency
        </div>
        <p>
          Powered by LangGraph Cyclic Multi-Agent AI, Google Gemini, NIH RxNorm, OpenFDA &amp; Jan Aushadhi Benchmarks • Built with Google Antigravity
        </p>
      </footer>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 mg-glass border-t px-2 py-2 grid grid-cols-4 gap-1" style={{ borderColor: "var(--border-subtle)" }}>
        <button type="button" onClick={() => setSection("audit")} className="flex flex-col items-center py-1 rounded-xl text-[11px] font-bold" style={{ color: section === "audit" ? "var(--accent)" : "var(--text-secondary)" }}>
          <Stethoscope className="w-5 h-5 mb-0.5" />
          Audit
        </button>
        <button type="button" onClick={() => setVoiceOpen(true)} className="flex flex-col items-center py-1 rounded-xl text-[11px] font-bold" style={{ color: "var(--accent)" }}>
          <Mic className="w-5 h-5 mb-0.5" />
          Talk AI
        </button>
        <button type="button" onClick={() => setSection("reminders")} className="flex flex-col items-center py-1 rounded-xl text-[11px] font-bold" style={{ color: section === "reminders" ? "var(--accent)" : "var(--text-secondary)" }}>
          <AlarmClock className="w-5 h-5 mb-0.5" />
          Alarms
        </button>
        <button type="button" onClick={() => setSettingsOpen(true)} className="flex flex-col items-center py-1 rounded-xl text-[11px] font-bold" style={{ color: "var(--text-secondary)" }}>
          <Sliders className="w-5 h-5 mb-0.5" />
          Display
        </button>
      </nav>

      <AccessibilityDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <TalkingAgentDrawer open={voiceOpen} onClose={() => setVoiceOpen(false)} auditId={stream.auditId} patientContext={patientContext} />
      <CameraScannerModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCapture={(dataUrl, name) => setCameraImages((prev) => [...prev, { name, dataUrl }].slice(0, 3))} />
    </div>
  );
}

export default function App() {
  return (
    <AccessibilityProvider>
      <MedGuardianShell />
    </AccessibilityProvider>
  );
}
