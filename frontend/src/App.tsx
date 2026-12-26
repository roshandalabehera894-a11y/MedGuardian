import { useEffect, useRef, useState } from "react";
import { AlarmClock, BookOpen, Cpu, HeartPulse, Home, LogIn, Mic, ShieldCheck, Sliders } from "lucide-react";
import { AccessibilityProvider, useAccessibility } from "./context/AccessibilityContext";
import { useAuditStream } from "./hooks/useAuditStream";
import { api, type DemoScenario, type UserProfile } from "./lib/api";
import { AuditResultsDashboard } from "./components/audit/AuditResultsDashboard";
import { AuthModal } from "./components/auth/AuthModal";
import { AgentBrainPanel } from "./components/brain/AgentBrainPanel";
import { CameraScannerModal } from "./components/intake/CameraScannerModal";
import { HeroAndIntakeHub } from "./components/intake/HeroAndIntakeHub";
import { KnowledgeHub } from "./components/knowledge/KnowledgeHub";
import { RemindersHub } from "./components/reminders/RemindersHub";
import { AccessibilityDrawer } from "./components/settings/AccessibilityDrawer";
import { TalkingAgentDrawer } from "./components/voice/TalkingAgentDrawer";

type NavSection = "audit" | "reminders" | "knowledge";
const AUTH_TOKEN_KEY = "medguardian_auth_token_v1";

function MedGuardianShell() {
  const { settings, updateSettings } = useAccessibility();
  const { state: stream, attachStream, refreshAudit } = useAuditStream();

  const [section, setSection] = useState<NavSection>("audit");
  const [demos, setDemos] = useState<DemoScenario[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cameraImages, setCameraImages] = useState<Array<{ name: string; dataUrl: string }>>([]);
  const [patientContext, setPatientContext] = useState({ age_group: "Senior 65+", allergies: [] as string[], existing_conditions: [] as string[] });
  const [launchError, setLaunchError] = useState<string | null>(null);
  const scanOutputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.getDemos().then((res) => setDemos(res.scenarios || [])).catch(() => {});
    try {
      const savedToken = localStorage.getItem(AUTH_TOKEN_KEY);
      if (savedToken) {
        api.authMe(savedToken).then((res) => {
          setUser(res.user);
          if (res.user.age_group) setPatientContext((prev) => ({ ...prev, age_group: res.user.age_group }));
        }).catch(() => localStorage.removeItem(AUTH_TOKEN_KEY));
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (stream.running || stream.auditData) {
      window.setTimeout(() => { scanOutputRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, 150);
    }
  }, [stream.running, stream.auditData?.audit_id]);

  const handleAuthSuccess = (token: string, profile: UserProfile) => {
    setUser(profile);
    try { localStorage.setItem(AUTH_TOKEN_KEY, token); } catch {}
    if (profile.age_group) setPatientContext((prev) => ({ ...prev, age_group: profile.age_group }));
  };

  const handleLogout = () => {
    try { const tok = localStorage.getItem(AUTH_TOKEN_KEY); if (tok) void api.authLogout(tok); localStorage.removeItem(AUTH_TOKEN_KEY); } catch {}
    setUser(null);
  };

  const handleRunDemo = async (scenarioId: string) => {
    setLaunchError(null); setSection("audit");
    try { const res = await api.startDemoAudit(scenarioId, patientContext); attachStream(res.audit_id); }
    catch (err) { setLaunchError(`Could not launch audit: ${String(err)}`); }
  };

  const handleRunCustomUpload = async (files: File[], rawText: string, camImages: Array<{ name: string; dataUrl: string }>) => {
    setLaunchError(null); setSection("audit");
    try {
      if (files.length > 0 && camImages.length === 0) {
        const fd = new FormData();
        files.slice(0, 3).forEach((f) => fd.append("files", f));
        fd.append("raw_text", rawText); fd.append("age_group", patientContext.age_group);
        fd.append("allergies", patientContext.allergies.join(",")); fd.append("conditions", patientContext.existing_conditions.join(","));
        const res = await api.uploadAuditFiles(fd); attachStream(res.audit_id); return;
      }
      const docs: Array<Record<string, any>> = [];
      for (const img of camImages.slice(0, 3)) docs.push({ filename: img.name, doc_type: "auto", mime_type: "image/jpeg", base64_content: img.dataUrl, prescriber_hint: "Camera Scan" });
      for (const f of files.slice(0, Math.max(0, 3 - docs.length))) docs.push({ filename: f.name, doc_type: "auto", mime_type: f.type || "text/plain", text_content: await f.text(), prescriber_hint: f.name });
      const res = await api.startCustomAudit({ documents: docs, raw_text: rawText, patient_context: patientContext });
      attachStream(res.audit_id);
    } catch (err) { setLaunchError(`Upload audit failed: ${String(err)}`); }
  };

  const isSplit = settings.layoutMode === "split" && section === "audit";

  return (
    <div className="min-h-screen flex pb-20 md:pb-0">
      <aside className="hidden md:flex flex-col items-center justify-between w-20 shrink-0 py-6 border-r sticky top-0 h-screen z-30" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
        <button type="button" onClick={() => setSection("audit")} className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg" style={{ background: "var(--luxury-hero)" }} title="MedGuardian Home"><HeartPulse className="w-6 h-6" /></button>
        <nav className="flex flex-col items-center gap-3">
          {[{ id: "audit" as const, icon: Home, label: "Scan & Audit" }, { id: "reminders" as const, icon: AlarmClock, label: "Daily Alarms & Check-Ups" }, { id: "knowledge" as const, icon: BookOpen, label: "Medical Knowledge DB" }].map((item) => {
            const Icon = item.icon; const active = section === item.id;
            return <button key={item.id} type="button" onClick={() => setSection(item.id)} title={item.label} className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: active ? "var(--accent-soft)" : "transparent", color: active ? "var(--accent)" : "var(--text-secondary)" }}><Icon className="w-5 h-5" /></button>;
          })}
          <button type="button" onClick={() => setVoiceOpen(true)} title="Talk to Voice AI" className="w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-md" style={{ background: "var(--accent)" }}><Mic className="w-5 h-5" /></button>
          {section === "audit" && <button type="button" onClick={() => updateSettings({ layoutMode: settings.layoutMode === "split" ? "elder" : "split" })} title="Toggle Live Agent Brain" className="w-12 h-12 rounded-2xl flex items-center justify-center border" style={{ background: settings.layoutMode === "split" ? "var(--accent-soft)" : "transparent", color: settings.layoutMode === "split" ? "var(--accent)" : "var(--text-secondary)", borderColor: "var(--border-subtle)" }}><Cpu className="w-5 h-5" /></button>}
        </nav>
        <div className="flex flex-col items-center gap-3">
          <button type="button" onClick={() => setSettingsOpen(true)} title="Accessibility & Color Vision" className="w-11 h-11 rounded-2xl flex items-center justify-center border" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}><Sliders className="w-5 h-5" /></button>
          <button type="button" onClick={() => setAuthOpen(true)} title={user ? user.full_name : "Sign In"} className="w-11 h-11 rounded-full flex items-center justify-center text-xs font-extrabold text-white shadow-md" style={{ background: user ? "var(--luxury-botanical)" : "var(--cta-dark)" }}>{user ? user.full_name.slice(0, 2).toUpperCase() : <LogIn className="w-4 h-4" />}</button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 mg-glass border-b" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center text-white" style={{ background: "var(--luxury-hero)" }}><HeartPulse className="w-5 h-5" /></div>
              <div><div className="font-extrabold text-lg leading-none tracking-tight">MedGuardian</div><div className="text-[11px] font-semibold hidden sm:block" style={{ color: "var(--text-secondary)" }}>Luxury Senior Care • Autonomous Safety &amp; Bill Auditor</div></div>
            </div>
            <div className="flex items-center gap-2">
              {section === "audit" && <button type="button" onClick={() => updateSettings({ layoutMode: settings.layoutMode === "split" ? "elder" : "split" })} className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border" style={{ background: settings.layoutMode === "split" ? "var(--accent-soft)" : "var(--surface)", color: settings.layoutMode === "split" ? "var(--accent)" : "var(--text-primary)", borderColor: "var(--border-subtle)" }}><Cpu className="w-4 h-4" />{settings.layoutMode === "split" ? "Agent Brain: ON" : "Elder Mode: ON"}</button>}
              <button type="button" onClick={() => setSettingsOpen(true)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-extrabold border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}><Sliders className="w-4 h-4" style={{ color: "var(--accent)" }} /><span className="hidden sm:inline">Color &amp; Size</span></button>
              <button type="button" onClick={() => setAuthOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-extrabold shadow-sm" style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}>
                {user ? <><span className="w-5 h-5 rounded-full bg-blue-500 text-white text-[10px] flex items-center justify-center font-black">{user.full_name.slice(0, 1).toUpperCase()}</span><span className="max-w-[110px] truncate">{user.full_name}</span></> : <><LogIn className="w-4 h-4" /> Sign In</>}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-6 pb-8">
          {launchError && <div className="mb-4 rounded-2xl p-3.5 text-sm font-bold border" style={{ background: "var(--danger-bg)", color: "var(--danger-text)", borderColor: "var(--danger-border)" }}>{launchError}</div>}
          {section === "audit" && (
            <div className={isSplit ? "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" : "max-w-5xl mx-auto space-y-6"}>
              <div className={isSplit ? "lg:col-span-7 space-y-6" : "space-y-6"}>
                <HeroAndIntakeHub user={user} demos={demos} stream={stream} patientContext={patientContext} onPatientContextChange={setPatientContext} onRunDemo={(id) => void handleRunDemo(id)} onRunUploadAudit={(f, txt, imgs) => void handleRunCustomUpload(f, txt, imgs)} onOpenVoice={() => setVoiceOpen(true)} onOpenCamera={() => setCameraOpen(true)} onOpenAlarms={() => setSection("reminders")} onOpenAuth={() => setAuthOpen(true)} cameraImages={cameraImages} onRemoveCameraImage={(idx) => setCameraImages((prev) => prev.filter((_, i) => i !== idx))} scanOutputRef={scanOutputRef} />
                {stream.auditData && <AuditResultsDashboard audit={stream.auditData} onAuditUpdated={(id) => void refreshAudit(id)} onSyncedAlarms={() => setSection("reminders")} />}
              </div>
              {isSplit && <div className="lg:col-span-5"><AgentBrainPanel stream={stream} /></div>}
            </div>
          )}
          {section === "reminders" && <div className="max-w-5xl mx-auto"><RemindersHub activeAuditId={stream.auditId} /></div>}
          {section === "knowledge" && <div className="max-w-5xl mx-auto"><KnowledgeHub /></div>}
        </main>

        <footer className="mt-auto border-t py-5 px-4 text-center text-xs" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}>
          <div className="inline-flex items-center gap-1.5 font-bold mb-1" style={{ color: "var(--text-primary)" }}><ShieldCheck className="w-4 h-4" style={{ color: "var(--accent)" }} /> MedGuardian — Non-Diagnostic Decision Support &amp; Healthcare Transparency</div>
          <p>Powered by LangGraph Cyclic Multi-Agent AI, Google Gemini, NIH RxNorm, OpenFDA &amp; Jan Aushadhi • Built with Google Antigravity</p>
        </footer>
      </div>

      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 mg-glass border-t px-2 py-2 grid grid-cols-5 gap-1" style={{ borderColor: "var(--border-subtle)" }}>
        <button type="button" onClick={() => setSection("audit")} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: section === "audit" ? "var(--accent)" : "var(--text-secondary)" }}><Home className="w-5 h-5 mb-0.5" /> Scan</button>
        <button type="button" onClick={() => setVoiceOpen(true)} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: "var(--accent)" }}><Mic className="w-5 h-5 mb-0.5" /> Talk AI</button>
        <button type="button" onClick={() => setSection("reminders")} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: section === "reminders" ? "var(--accent)" : "var(--text-secondary)" }}><AlarmClock className="w-5 h-5 mb-0.5" /> Alarms</button>
        <button type="button" onClick={() => setSection("knowledge")} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: section === "knowledge" ? "var(--accent)" : "var(--text-secondary)" }}><BookOpen className="w-5 h-5 mb-0.5" /> Med DB</button>
        <button type="button" onClick={() => setAuthOpen(true)} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: "var(--text-secondary)" }}><LogIn className="w-5 h-5 mb-0.5" /> {user ? "Profile" : "Sign In"}</button>
      </nav>

      <AccessibilityDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} user={user} onAuthSuccess={handleAuthSuccess} onLogout={handleLogout} />
      <TalkingAgentDrawer open={voiceOpen} onClose={() => setVoiceOpen(false)} auditId={stream.auditId} patientContext={patientContext} />
      <CameraScannerModal open={cameraOpen} onClose={() => setCameraOpen(false)} onCaptureAndAudit={(dataUrl, name) => { const u = [...cameraImages, { name, dataUrl }].slice(0, 3); setCameraImages(u); void handleRunCustomUpload([], "", u); }} onAttachOnly={(dataUrl, name) => setCameraImages((p) => [...p, { name, dataUrl }].slice(0, 3))} />
    </div>
  );
}

export default function App() {
  return <AccessibilityProvider><MedGuardianShell /></AccessibilityProvider>;
}
