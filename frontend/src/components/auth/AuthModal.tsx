import { useState } from "react";
import { Lock, LogOut, Mail, ShieldCheck, User, X } from "lucide-react";
import { api, type UserProfile } from "../../lib/api";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  user: UserProfile | null;
  onAuthSuccess: (token: string, user: UserProfile) => void;
  onLogout: () => void;
}

export function AuthModal({ open, onClose, user, onAuthSuccess, onLogout }: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [ageGroup, setAgeGroup] = useState("Senior 65+");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  const handleOAuth = async (provider: "google" | "facebook" | "apple" | "guest") => {
    setBusy(true);
    setError("");
    try {
      const res = await api.authOAuth({
        provider,
        full_name: fullName.trim() || undefined,
        email: email.trim() || undefined,
        age_group: ageGroup,
      });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res =
        mode === "signup"
          ? await api.authRegister({ full_name: fullName, email, password, age_group: ageGroup })
          : await api.authLogin({ email, password });
      onAuthSuccess(res.token, res.user);
      onClose();
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-md p-4">
      <div className="w-full max-w-md rounded-[32px] p-6 sm:p-7 shadow-2xl border relative overflow-hidden" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }} role="dialog" aria-label="MedGuardian Account Sign In">
        <div className="pointer-events-none absolute -top-16 -right-16 w-44 h-44 rounded-full blur-3xl opacity-60" style={{ background: "var(--orb-1)" }} />
        <div className="relative z-10 flex items-center justify-between mb-5">
          <div>
            <h2 className="text-xl font-extrabold">{user ? "Your MedGuardian Account" : "Welcome to MedGuardian"}</h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>
              {user ? "Your prescriptions, alarms & accessibility preferences stay synced." : "Sign in easily with Google, Facebook, Apple, or Email."}
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-full border" style={{ borderColor: "var(--border-subtle)" }}><X className="w-4 h-4" /></button>
        </div>

        {user ? (
          <div className="relative z-10 space-y-4">
            <div className="p-4 rounded-3xl border flex items-center gap-3.5" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
              <div className="w-14 h-14 rounded-full flex items-center justify-center text-xl font-extrabold text-white shadow-md shrink-0" style={{ background: "var(--luxury-hero)" }}>
                {user.full_name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="font-extrabold text-base truncate">{user.full_name}</div>
                <div className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>{user.email}</div>
                <span className="inline-block mt-1 text-[11px] font-extrabold uppercase px-2.5 py-0.5 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                  {user.provider} account • {user.age_group}
                </span>
              </div>
            </div>
            <div className="p-3.5 rounded-2xl border text-xs flex items-center gap-2 font-semibold" style={{ background: "var(--safe-bg)", color: "var(--safe-text)", borderColor: "var(--safe-border)" }}>
              <ShieldCheck className="w-4 h-4 shrink-0" /> Profile connected to your daily medicine alarms &amp; safety profile.
            </div>
            <button type="button" onClick={() => { onLogout(); onClose(); }} className="w-full py-3.5 rounded-2xl font-extrabold text-sm border-2 flex items-center justify-center gap-2" style={{ borderColor: "var(--danger-border)", color: "var(--danger-text)", background: "var(--danger-bg)" }}>
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        ) : (
          <div className="relative z-10 space-y-4">
            <div className="space-y-2.5">
              <button type="button" disabled={busy} onClick={() => void handleOAuth("google")} className="w-full py-3.5 px-4 rounded-2xl border-2 font-extrabold text-sm flex items-center justify-center gap-3 shadow-sm" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
                <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z" />
                  <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1C3.3 21.3 7.3 24 12 24z" />
                  <path fill="#FBBC05" d="M5.3 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.4l4-3.1z" />
                  <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.3 2.7 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
                </svg>
                Continue with Google
              </button>
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" disabled={busy} onClick={() => void handleOAuth("facebook")} className="py-3 px-3 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 text-white shadow-sm" style={{ background: "#1877F2" }}>
                  <span className="font-black text-base leading-none">f</span> Facebook
                </button>
                <button type="button" disabled={busy} onClick={() => void handleOAuth("apple")} className="py-3 px-3 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm" style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}>
                  <span className="text-base leading-none"></span> Apple ID
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs font-bold" style={{ color: "var(--text-secondary)" }}>
              <div className="flex-1 h-px" style={{ background: "var(--border-subtle)" }} /> OR WITH EMAIL <div className="flex-1 h-px" style={{ background: "var(--border-subtle)" }} />
            </div>

            <div className="grid grid-cols-2 p-1 rounded-full border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
              <button type="button" onClick={() => setMode("signin")} className="py-2 rounded-full text-xs font-extrabold" style={{ background: mode === "signin" ? "var(--surface)" : "transparent" }}>Sign In</button>
              <button type="button" onClick={() => setMode("signup")} className="py-2 rounded-full text-xs font-extrabold" style={{ background: mode === "signup" ? "var(--surface)" : "transparent" }}>Create Account</button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {mode === "signup" && (
                <>
                  <div className="relative"><User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" /><input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Full Name" className="w-full pl-10 pr-4 py-3 rounded-2xl border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} /></div>
                  <select value={ageGroup} onChange={(e) => setAgeGroup(e.target.value)} className="w-full px-4 py-3 rounded-2xl border text-sm font-semibold" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                    <option value="Senior 65+">Senior 65+ (Extra-Clear Guidance)</option>
                    <option value="Senior 60+">Senior 60+</option>
                    <option value="Adult">Adult / Family Caregiver</option>
                  </select>
                </>
              )}
              <div className="relative"><Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" /><input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" className="w-full pl-10 pr-4 py-3 rounded-2xl border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} /></div>
              <div className="relative"><Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 opacity-50" /><input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (min 6 characters)" className="w-full pl-10 pr-4 py-3 rounded-2xl border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} /></div>
              {error && <div className="rounded-xl p-2.5 text-xs font-bold border" style={{ background: "var(--danger-bg)", color: "var(--danger-text)", borderColor: "var(--danger-border)" }}>{error}</div>}
              <button type="submit" disabled={busy} className="w-full py-3.5 rounded-2xl font-extrabold text-sm shadow-md text-white disabled:opacity-50" style={{ background: "var(--accent)" }}>
                {busy ? "Please wait…" : mode === "signup" ? "Create Free Account" : "Sign In"}
              </button>
            </form>

            <button type="button" onClick={() => void handleOAuth("guest")} className="w-full py-2.5 text-xs font-extrabold hover:underline" style={{ color: "var(--text-secondary)" }}>
              Continue Instantly as Guest (No Password Needed) →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
