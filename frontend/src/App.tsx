import { useEffect, useRef, useState } from "react";
import {
  AlarmClock,
  Bell,
  BookOpen,
  Cpu,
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
    <svg viewBox="0 0 36 36" className="w-8 h-8" aria-hidden="true">
      <path d="M18 30V16" stroke="#3b68a8" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M18 22C12 22 9 17 9 12C14 12 18 15 18 22Z" fill="#5e88c9" />
      <path d="M18 20C24 20 27 15 27 10C22 10 18 13 18 20Z" fill="#3b68a8" />
      <circle cx="18" cy="11" r="3" fill="#82ace3" />
      <path d="M10 30C13 28.2 23 28.2 26 30" stroke="#7c9fd1" strokeWidth="1.8" strokeLinecap="round" />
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
      className="min-h-screen w-full p-2 sm:p-5 lg:p-7 pb-24 md:pb-7 transition-all"
      style={
        showBotanicalWallpaper
          ? {
              backgroundImage: `linear-gradient(155deg, rgba(164, 190, 224, 0.45) 0%, rgba(212, 224, 244, 0.55) 100%), url(${BOTANICAL_BG_IMG})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              backgroundAttachment: "fixed",
            }
          : { background: "var(--bg-canvas)" }
      }
    >
      {/* FLOATING CRISP-WHITE LUXURY TABLET FRAME (exact tribute to reference photo!) */}
      <div
        className="max-w-[1440px] mx-auto rounded-[32px] sm:rounded-[40px] shadow-[0_30px_90px_-20px_rgba(30,58,138,0.32)] border overflow-hidden flex min-h-[calc(100vh-3.5rem)]"
        style={{ background: "var(--surface)", borderColor: "rgba(255,255,255,0.75)" }}
      >
        {/* LEFT CRISP-WHITE VERTICAL ICON RAIL (exact match to photo sidebar!) */}
        <aside
          className="hidden md:flex flex-col items-center justify-between w-20 shrink-0 py-7 border-r"
          style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}
          aria-label="MedGuardian Sidebar"
        >
          {/* Top Botanical Heart-Leaf Mark */}
          <button
            type="button"
            onClick={() => setSection("audit")}
            className="w-12 h-12 rounded-2xl flex items-center justify-center hover:scale-105 transition-transform"
            title="MedGuardian Home"
          >
            <BotanicalSproutLogo />
          </button>

          {/* Center Minimal Line Icons matching photo (Home, Trends/Brain, Heart/Voice, Shield/DB, Bell/Alarms) */}
          <nav className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => setSection("audit")}
              title="Health Overview & Scan"
              className="w-11 h-11 rounded-2xl flex items-center justify-center transition-all"
              style={{
                background: section === "audit" ? "var(--accent-soft)" : "transparent",
                color: section === "audit" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Home className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSection("audit");
                updateSettings({ layoutMode: settings.layoutMode === "split" ? "elder" : "split" });
              }}
              title={settings.layoutMode === "split" ? "Hide Live Agent Brain" : "Show Live Agent Brain"}
              className="w-11 h-11 rounded-2xl flex items-center justify-center transition-all"
              style={{
                background: isSplit ? "var(--accent-soft)" : "transparent",
                color: isSplit ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <TrendingUp className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setVoiceOpen(true)}
              title="Talk to MedGuardian AI"
              className="w-11 h-11 rounded-2xl flex items-center justify-center transition-all hover:opacity-85"
              style={{ color: "var(--accent)" }}
            >
              <Heart className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSection("knowledge")}
              title="Medical & Drug Knowledge DB"
              className="w-11 h-11 rounded-2xl flex items-center justify-center transition-all"
              style={{
                background: section === "knowledge" ? "var(--accent-soft)" : "transparent",
                color: section === "knowledge" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Shield className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSection("reminders")}
              title="Daily Medicine Alarms & Check-Ups"
              className="w-11 h-11 rounded-2xl flex items-center justify-center transition-all"
              style={{
                background: section === "reminders" ? "var(--accent-soft)" : "transparent",
                color: section === "reminders" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Bell className="w-5 h-5" />
            </button>
          </nav>

          {/* Bottom Settings Gear + Circular Profile Avatar */}
          <div className="flex flex-col items-center gap-3.5">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Color Vision (CVD) & 60+ Display Settings"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
            >
              <Settings className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              title={user ? `${user.full_name} — Account` : "Sign In (Google / Facebook / Email)"}
              className="w-11 h-11 rounded-full flex items-center justify-center text-xs font-extrabold text-white shadow-md ring-2 ring-blue-100"
              style={{ background: user ? "var(--luxury-botanical)" : "linear-gradient(135deg,#3b68a8,#1e3a8a)" }}
            >
              {user ? user.full_name.slice(0, 2).toUpperCase() : <LogIn className="w-4 h-4" />}
            </button>
          </div>
        </aside>

        {/* RIGHT CANVAS AREA INSIDE THE WHITE LUXURY FRAME */}
        <div className="flex-1 flex flex-col min-w-0 p-4 sm:p-6 lg:p-7 gap-5">
          {/* Minimal Clean Top Utility Strip */}
          <header className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="md:hidden"><BotanicalSproutLogo /></div>
              <div>
                <span className="font-extrabold text-lg tracking-tight">MedGuardian</span>
                <span className="ml-2 text-xs font-semibold hidden sm:inline" style={{ color: "var(--text-secondary)" }}>
                  Autonomous Medical Safety, Bill &amp; Senior Care
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {section === "audit" && (
                <button
                  type="button"
                  onClick={() => updateSettings({ layoutMode: settings.layoutMode === "split" ? "elder" : "split" })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border"
                  style={{
                    background: isSplit ? "var(--accent-soft)" : "var(--surface-muted)",
                    color: isSplit ? "var(--accent)" : "var(--text-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  {isSplit ? "Agent Brain: ON" : "Show Agent Brain"}
                </button>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border"
                style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}
              >
                <Settings className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                <span className="hidden sm:inline">Color &amp; 60+ Size</span>
              </button>

              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold shadow-sm"
                style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}
              >
                {user ? (
                  <>
                    <span className="w-5 h-5 rounded-full bg-blue-500 text-white text-[10px] flex items-center justify-center font-black">
                      {user.full_name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="max-w-[100px] truncate">{user.full_name}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-3.5 h-3.5" />
                    Sign In
                  </>
                )}
              </button>
            </div>
          </header>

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
              {/* Full-Width Un-Squished Luxury Bento Dashboard + Immediate Beneath-Scan Answer */}
              <HeroAndIntakeHub
                user={user}
                demos={demos}
                stream={stream}
                adherencePercent={adherencePercent}
                patientContext={patientContext}
                onPatientContextChange={setPatientContext}
                onRunDemo={(id) => void handleRunDemo(id)}
                onRunUploadAudit={(f, txt, imgs) => void handleRunCustomUpload(f, txt, imgs)}
                onOpenVoice={() => setVoiceOpen(true)}
                onOpenCamera={() => setCameraOpen(true)}
                onOpenAlarms={() => setSection("reminders")}
                onOpenAuth={() => setAuthOpen(true)}
                cameraImages={cameraImages}
                onRemoveCameraImage={(idx) => setCameraImages((prev) => prev.filter((_, i) => i !== idx))}
                scanOutputRef={scanOutputRef}
              />

              {/* Split-Screen Detailed Audit Dossier (55%) + Live Agent Brain (45%) Below */}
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
