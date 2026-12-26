import { useEffect, useRef, useState } from "react";
import {
  AlarmClock,
  Bell,
  BookOpen,
  Heart,
  Home,
  LogIn,
  Mic,
  Settings,
  Shield,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { BOTANICAL_BG_IMG } from "./assets/luxuryArt";
import { DOC_CARDIO_IMG } from "./assets/doctorPortraits";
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

function BotanicalSproutLogo() {
  return (
    <svg viewBox="0 0 38 38" className="w-9 h-9" aria-hidden="true">
      <path d="M19 31V17" stroke="#456EB0" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M19 23C12.5 23 9.5 18 9.5 12.5C14.8 12.5 19 15.8 19 23Z" fill="#638FD0" />
      <path d="M19 21C25.5 21 28.5 16 28.5 10.5C23.2 10.5 19 13.8 19 21Z" fill="#3C65A7" />
      <path
        d="M19 14.5C19 14.5 15.6 12.2 15.6 9.8C15.6 8.3 16.8 7.3 18.1 7.8C18.6 8 18.9 8.4 19 8.9C19.1 8.4 19.4 8 19.9 7.8C21.2 7.3 22.4 8.3 22.4 9.8C22.4 12.2 19 14.5 19 14.5Z"
        fill="#4D79BD"
      />
      <path d="M10.5 31.2C14 29.2 24 29.2 27.5 31.2" stroke="#85A7DA" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function MedGuardianShell() {
  const { settings, updateSettings } = useAccessibility();
  const { state: stream, attachStream, refreshAudit } = useAuditStream();

  const [section, setSection] = useState<NavSection>("audit");
  const [demos, setDemos] = useState<DemoScenario[]>([]);
  const [adherencePercent, setAdherencePercent] = useState<number>(96);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [cameraImages, setCameraImages] = useState<Array<{ name: string; dataUrl: string }>>([]);
  const [patientContext, setPatientContext] = useState({
    age_group: "Senior 65+",
    allergies: [] as string[],
    existing_conditions: [] as string[],
  });
  const [launchError, setLaunchError] = useState<string | null>(null);
  const scanOutputRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api.getDemos().then((res) => setDemos(res.scenarios || [])).catch(() => {});
    api.getReminders().then((res) => {
      if (typeof res.adherence?.adherence_percent === "number") {
        setAdherencePercent(res.adherence.adherence_percent);
      }
    }).catch(() => {});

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
      window.setTimeout(() => {
        scanOutputRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 150);
    }
  }, [stream.running, stream.auditData?.audit_id]);

  const handleAuthSuccess = (token: string, profile: UserProfile) => {
    setUser(profile);
    try { localStorage.setItem(AUTH_TOKEN_KEY, token); } catch {}
    if (profile.age_group) setPatientContext((prev) => ({ ...prev, age_group: profile.age_group }));
  };

  const handleLogout = () => {
    try {
      const tok = localStorage.getItem(AUTH_TOKEN_KEY);
      if (tok) void api.authLogout(tok);
      localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {}
    setUser(null);
  };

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
        docs.push({ filename: img.name, doc_type: "auto", mime_type: "image/jpeg", base64_content: img.dataUrl, prescriber_hint: "Camera Scan" });
      }
      for (const f of files.slice(0, Math.max(0, 3 - docs.length))) {
        docs.push({ filename: f.name, doc_type: "auto", mime_type: f.type || "text/plain", text_content: await f.text(), prescriber_hint: f.name });
      }
      const res = await api.startCustomAudit({ documents: docs, raw_text: rawText, patient_context: patientContext });
      attachStream(res.audit_id);
    } catch (err) {
      setLaunchError(`Upload audit failed: ${String(err)}`);
    }
  };

  const isSplit = settings.layoutMode === "split" && section === "audit";
  const showBotanicalWallpaper = settings.theme === "luminous" || settings.theme === "deuteranopia" || settings.theme === "tritanopia";

  return (
    <div
      className="min-h-screen w-full p-2.5 sm:p-5 lg:p-6 pb-24 md:pb-6 transition-all"
      style={
        showBotanicalWallpaper
          ? {
              backgroundImage: `linear-gradient(155deg, rgba(154, 182, 222, 0.34) 0%, rgba(206, 220, 244, 0.44) 100%), url(${BOTANICAL_BG_IMG})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              backgroundAttachment: "fixed",
            }
          : { background: "var(--bg-canvas)" }
      }
    >
      {/* FLOATING CRISP-WHITE LUXURY TABLET CANVAS (1-to-1 match to reference photo!) */}
      <div
        className="max-w-[1380px] mx-auto rounded-[34px] sm:rounded-[40px] shadow-[0_32px_90px_-16px_rgba(28,56,128,0.34)] border flex items-start"
        style={{ background: "var(--surface)", borderColor: "rgba(255,255,255,0.85)" }}
      >
        {/* LEFT CRISP-WHITE STICKY VERTICAL ICON RAIL (All icons always visible above the fold!) */}
        <aside
          className="hidden md:flex flex-col items-center justify-between w-[80px] shrink-0 sticky top-5 h-[calc(100vh-3rem)] max-h-[820px] min-h-[600px] py-6 border-r rounded-l-[40px]"
          style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}
          aria-label="MedGuardian Sidebar"
        >
          {/* Top Botanical Heart-Sprout Mark */}
          <button
            type="button"
            onClick={() => setSection("audit")}
            className="w-12 h-12 rounded-2xl flex items-center justify-center hover:scale-105 transition-transform"
            title="MedGuardian Home"
          >
            <BotanicalSproutLogo />
          </button>

          {/* Center Minimal Line Icons matching photo (Home, Activity/Brain, Heart/Voice, Shield/DB, Bell/Alarms) */}
          <nav className="flex flex-col items-center gap-3.5">
            <button
              type="button"
              onClick={() => setSection("audit")}
              title="Health Overview & Scan"
              className="w-11 h-11 rounded-[16px] flex items-center justify-center transition-all"
              style={{
                background: section === "audit" ? "#EEF3FC" : "transparent",
                color: section === "audit" ? "#3B68A8" : "#64748B",
              }}
            >
              <Home className="w-[21px] h-[21px]" strokeWidth={1.85} />
            </button>

            <button
              type="button"
              onClick={() => {
                setSection("audit");
                updateSettings({ layoutMode: settings.layoutMode === "split" ? "elder" : "split" });
              }}
              title={settings.layoutMode === "split" ? "Hide Live Agent Brain" : "Show Live Agent Brain"}
              className="w-11 h-11 rounded-[16px] flex items-center justify-center transition-all"
              style={{
                background: isSplit ? "#EEF3FC" : "transparent",
                color: isSplit ? "#3B68A8" : "#64748B",
              }}
            >
              <TrendingUp className="w-[21px] h-[21px]" strokeWidth={1.85} />
            </button>

            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              title="Talk to MedGuardian AI"
              className="w-11 h-11 rounded-[16px] flex items-center justify-center transition-all hover:bg-blue-50"
              style={{ color: "#475569" }}
            >
              <Heart className="w-[21px] h-[21px]" strokeWidth={1.85} />
            </button>

            <button
              type="button"
              onClick={() => setSection("knowledge")}
              title="Medical & Drug Knowledge DB"
              className="w-11 h-11 rounded-[16px] flex items-center justify-center transition-all"
              style={{
                background: section === "knowledge" ? "#EEF3FC" : "transparent",
                color: section === "knowledge" ? "#3B68A8" : "#64748B",
              }}
            >
              <Shield className="w-[21px] h-[21px]" strokeWidth={1.85} />
            </button>

            <button
              type="button"
              onClick={() => setSection("reminders")}
              title="Daily Medicine Alarms & Check-Ups"
              className="w-11 h-11 rounded-[16px] flex items-center justify-center transition-all"
              style={{
                background: section === "reminders" ? "#EEF3FC" : "transparent",
                color: section === "reminders" ? "#3B68A8" : "#64748B",
              }}
            >
              <Bell className="w-[21px] h-[21px]" strokeWidth={1.85} />
            </button>
          </nav>

          {/* Bottom Settings Gear + Circular Profile Portrait Avatar */}
          <div className="flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Color Vision (CVD) & 60+ Display Settings"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-slate-100 transition-colors"
              style={{ color: "#64748B" }}
            >
              <Settings className="w-[21px] h-[21px]" strokeWidth={1.8} />
            </button>

            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              title={user ? `${user.full_name} — Account` : "Sign In (Google / Facebook / Email)"}
              className="w-11 h-11 rounded-full overflow-hidden shadow-md ring-2 ring-blue-100 hover:scale-105 transition-transform flex items-center justify-center bg-slate-800 text-white text-xs font-bold"
            >
              {user ? (
                <span>{user.full_name.slice(0, 2).toUpperCase()}</span>
              ) : (
                <img src={DOC_CARDIO_IMG} alt="Sign in profile" className="w-full h-full object-cover" />
              )}
            </button>
          </div>
        </aside>

        {/* RIGHT CANVAS INSIDE WHITE LUXURY FRAME — FLUSH CLEAN TOP ALIGNMENT LIKE PHOTO! */}
        <div className="flex-1 flex flex-col min-w-0 p-3.5 sm:p-5 lg:p-6 gap-5">
          {/* Mobile-only compact brand header */}
          <div className="flex md:hidden items-center justify-between gap-2 pb-1">
            <div className="flex items-center gap-2">
              <BotanicalSproutLogo />
              <span className="font-extrabold text-base tracking-tight">MedGuardian</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="p-2 rounded-full border"
                style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}
                aria-label="Accessibility settings"
              >
                <Settings className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="px-3 py-1.5 rounded-full text-xs font-bold"
                style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}
              >
                {user ? user.full_name.split(" ")[0] : "Sign In"}
              </button>
            </div>
          </div>

          {launchError && (
            <div
              className="rounded-2xl p-3.5 text-sm font-bold border"
              style={{ background: "var(--danger-bg)", color: "var(--danger-text)", borderColor: "var(--danger-border)" }}
            >
              {launchError}
            </div>
          )}

          {/* MAIN WORKSPACE */}
          {section === "audit" && (
            <div className="space-y-6">
              <HeroAndIntakeHub
                user={user}
                demos={demos}
                stream={stream}
                adherencePercent={adherencePercent}
                isSplit={isSplit}
                patientContext={patientContext}
                onPatientContextChange={setPatientContext}
                onRunDemo={(id) => void handleRunDemo(id)}
                onRunUploadAudit={(f, txt, imgs) => void handleRunCustomUpload(f, txt, imgs)}
                onOpenVoice={() => setVoiceOpen(true)}
                onOpenCamera={() => setCameraOpen(true)}
                onOpenAlarms={() => setSection("reminders")}
                onOpenAuth={() => setAuthOpen(true)}
                onOpenSettings={() => setSettingsOpen(true)}
                onToggleSplit={() => updateSettings({ layoutMode: settings.layoutMode === "split" ? "elder" : "split" })}
                cameraImages={cameraImages}
                onRemoveCameraImage={(idx) => setCameraImages((prev) => prev.filter((_, i) => i !== idx))}
                scanOutputRef={scanOutputRef}
              />

              {/* Split-Screen Detailed Audit Dossier + Live Agent Brain Below */}
              {(stream.auditData || stream.running || isSplit) && (
                <div className={isSplit ? "grid grid-cols-1 lg:grid-cols-12 gap-6 items-start" : "space-y-6"}>
                  {stream.auditData && (
                    <div className={isSplit ? "lg:col-span-7" : ""}>
                      <AuditResultsDashboard
                        audit={stream.auditData}
                        onAuditUpdated={(id) => void refreshAudit(id)}
                        onSyncedAlarms={() => setSection("reminders")}
                      />
                    </div>
                  )}
                  {isSplit && (
                    <div className={stream.auditData ? "lg:col-span-5" : "lg:col-span-12"}>
                      <AgentBrainPanel stream={stream} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {section === "reminders" && <RemindersHub activeAuditId={stream.auditId} />}
          {section === "knowledge" && <KnowledgeHub />}

          {/* Calm Subtle Footer */}
          <footer className="mt-auto pt-4 border-t text-center text-xs" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}>
            <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: "var(--text-primary)" }}>
              <ShieldCheck className="w-4 h-4" style={{ color: "var(--accent)" }} />
              MedGuardian — Non-Diagnostic Decision Support
            </span>
            <span className="mx-2">•</span>
            Co-built by Roshan Dalabehera &amp; Google Antigravity
          </footer>
        </div>
      </div>

      {/* Mobile Bottom App Navigation */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 mg-glass border-t px-2 py-2 grid grid-cols-5 gap-1"
        style={{ borderColor: "var(--border-subtle)" }}
        aria-label="Mobile navigation"
      >
        <button type="button" onClick={() => setSection("audit")} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: section === "audit" ? "var(--accent)" : "var(--text-secondary)" }}>
          <Home className="w-5 h-5 mb-0.5" /> Overview
        </button>
        <button type="button" onClick={() => setVoiceOpen(true)} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: "var(--accent)" }}>
          <Mic className="w-5 h-5 mb-0.5" /> Talk AI
        </button>
        <button type="button" onClick={() => setSection("reminders")} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: section === "reminders" ? "var(--accent)" : "var(--text-secondary)" }}>
          <AlarmClock className="w-5 h-5 mb-0.5" /> Alarms
        </button>
        <button type="button" onClick={() => setSection("knowledge")} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: section === "knowledge" ? "var(--accent)" : "var(--text-secondary)" }}>
          <BookOpen className="w-5 h-5 mb-0.5" /> Med DB
        </button>
        <button type="button" onClick={() => setAuthOpen(true)} className="flex flex-col items-center py-1 rounded-xl text-[10px] font-bold" style={{ color: "var(--text-secondary)" }}>
          <LogIn className="w-5 h-5 mb-0.5" /> {user ? "Profile" : "Sign In"}
        </button>
      </nav>

      {/* Modals & Drawers */}
      <AccessibilityDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} user={user} onAuthSuccess={handleAuthSuccess} onLogout={handleLogout} />
      <TalkingAgentDrawer open={voiceOpen} onClose={() => setVoiceOpen(false)} auditId={stream.auditId} patientContext={patientContext} />
      <CameraScannerModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptureAndAudit={(dataUrl, name) => {
          const updated = [...cameraImages, { name, dataUrl }].slice(0, 3);
          setCameraImages(updated);
          void handleRunCustomUpload([], "", updated);
        }}
        onAttachOnly={(dataUrl, name) => setCameraImages((prev) => [...prev, { name, dataUrl }].slice(0, 3))}
      />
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
