import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, ShieldCheck, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { useAccessibility } from "../../context/AccessibilityContext";
import { api } from "../../lib/api";
import { speakAloud, stopSpeaking } from "../../lib/speech";
import { SeverityBadge } from "../common/SeverityBadge";

interface TalkingAgentDrawerProps {
  open: boolean;
  onClose: () => void;
  auditId: string | null;
  patientContext: Record<string, any>;
}

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  evidenceCards?: Array<Record<string, any>>;
  followups?: string[];
}

const QUICK_PROMPTS = [
  "Can I take Combiflam with my Ecosprin heart tablet?",
  "How much Paracetamol is safe per day for seniors 65+?",
  "When should I take Thyronorm and Shelcal Calcium?",
  "Explain my hospital bill overcharges in simple words",
];

export function TalkingAgentDrawer({ open, onClose, auditId, patientContext }: TalkingAgentDrawerProps) {
  const { settings } = useAccessibility();
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: "assistant",
      text: "Namaste! I am MedGuardian, your interactive medical safety and billing voice assistant. Tap the microphone to speak or choose a quick question below.",
      followups: QUICK_PROMPTS.slice(0, 3),
    },
  ]);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const recRef = useRef<any>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [turns, thinking]);
  useEffect(() => {
    if (!open) {
      stopSpeaking();
      setSpeaking(false);
      if (recRef.current) { try { recRef.current.stop(); } catch {} }
      setListening(false);
    }
  }, [open]);

  if (!open) return null;

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || thinking) return;
    setTurns((prev) => [...prev, { role: "user", text: clean }]);
    setInput("");
    setThinking(true);
    stopSpeaking();
    try {
      const res = await api.converseVoice({
        message: clean,
        audit_id: auditId,
        language: settings.language.startsWith("hi") ? "hi" : "en",
        patient_context: patientContext,
      });
      const reply = res.reply_text || "Please confirm this with your doctor or pharmacist.";
      setTurns((prev) => [...prev, { role: "assistant", text: reply, evidenceCards: res.evidence_cards || [], followups: res.suggested_followups || [] }]);
      if (settings.autoSpeak) {
        setSpeaking(true);
        speakAloud(res.spoken_text || reply, settings.voiceRate, settings.language);
        window.setTimeout(() => setSpeaking(false), 7000);
      }
    } catch (err) {
      setTurns((prev) => [...prev, { role: "assistant", text: `Could not reach verification engine (${String(err)}).` }]);
    } finally {
      setThinking(false);
    }
  };

  const toggleVoiceInput = () => {
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setTurns((prev) => [...prev, { role: "assistant", text: "Voice recognition isn't supported in this browser—type or tap a quick prompt below, and I will still speak replies aloud!" }]);
      return;
    }
    if (listening && recRef.current) { recRef.current.stop(); setListening(false); return; }
    stopSpeaking();
    const rec = new SpeechRec();
    rec.lang = settings.language;
    rec.interimResults = false;
    rec.onstart = () => setListening(true);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    rec.onresult = (event: any) => { const t = event.results?.[0]?.[0]?.transcript || ""; if (t) void sendMessage(t); };
    recRef.current = rec;
    rec.start();
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-sm">
      <div className="w-full max-w-lg h-full flex flex-col shadow-2xl border-l" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }} role="dialog">
        <div className="p-5 border-b flex items-center justify-between gap-3" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-3">
            <div className="relative">
              {(listening || speaking || thinking) && <span className="absolute inset-0 rounded-full animate-pulse-ring" style={{ background: "var(--accent)" }} />}
              <div className="relative w-12 h-12 rounded-full flex items-center justify-center shadow-md" style={{ background: "var(--accent)", color: "#ffffff" }}><Sparkles className="w-6 h-6" /></div>
            </div>
            <div>
              <h2 className="text-lg font-extrabold leading-tight">Talk to MedGuardian AI</h2>
              <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
                {listening ? "Listening to your voice…" : thinking ? "Checking RxNorm & OpenFDA clinical database…" : speaking ? "Speaking aloud…" : "Voice-first elder assistant • Verified medical evidence"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => { stopSpeaking(); setSpeaking(false); }} className="p-2.5 rounded-full border" style={{ borderColor: "var(--border-subtle)" }}><VolumeX className="w-4 h-4" /></button>
            <button type="button" onClick={onClose} className="p-2.5 rounded-full border" style={{ borderColor: "var(--border-subtle)" }}><X className="w-5 h-5" /></button>
          </div>
        </div>

        <div className="px-4 py-2 text-xs font-bold flex items-center gap-2 border-b" style={{ background: "var(--safe-bg)", color: "var(--safe-text)", borderColor: "var(--safe-border)" }}>
          <ShieldCheck className="w-4 h-4 shrink-0" /> Grounded in RxNorm, OpenFDA &amp; Clinical Monographs — Non-Diagnostic Lock Active
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {turns.map((turn, idx) => (
            <div key={idx} className={`flex flex-col ${turn.role === "user" ? "items-end" : "items-start"}`}>
              <div className="max-w-[90%] rounded-3xl px-4 py-3 text-sm leading-relaxed shadow-sm border" style={turn.role === "user" ? { background: "var(--accent)", color: "#ffffff", borderColor: "var(--accent)" } : { background: "var(--surface-muted)", color: "var(--text-primary)", borderColor: "var(--border-subtle)" }}>
                <p>{turn.text}</p>
                {turn.role === "assistant" && (
                  <button type="button" onClick={() => speakAloud(turn.text, settings.voiceRate, settings.language)} className="mt-2 inline-flex items-center gap-1 text-xs font-bold" style={{ color: "var(--accent)" }}>
                    <Volume2 className="w-3.5 h-3.5" /> Read Aloud
                  </button>
                )}
              </div>
              {turn.evidenceCards && turn.evidenceCards.length > 0 && (
                <div className="mt-2 w-[92%] space-y-2">
                  {turn.evidenceCards.map((c, ci) => (
                    <div key={ci} className="rounded-2xl p-3 border text-xs" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
                      <div className="flex items-center justify-between gap-2 mb-1"><span className="font-extrabold">{c.title}</span><SeverityBadge level={c.severity} /></div>
                      <p style={{ color: "var(--text-secondary)" }}>{c.detail}</p>
                      <p className="mt-1 text-[11px] font-semibold" style={{ color: "var(--accent)" }}>Source: {c.citation}</p>
                    </div>
                  ))}
                </div>
              )}
              {turn.followups && turn.followups.length > 0 && idx === turns.length - 1 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {turn.followups.map((q) => (
                    <button key={q} type="button" onClick={() => void sendMessage(q)} className="text-xs font-semibold px-3 py-1.5 rounded-full border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)", color: "var(--accent)" }}>{q}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
          {thinking && <div className="rounded-2xl px-4 py-3 text-sm font-semibold border w-fit" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>Checking verified biomedical &amp; dosage references…</div>}
          <div ref={endRef} />
        </div>

        <div className="p-4 border-t space-y-3" style={{ borderColor: "var(--border-subtle)" }}>
          <button type="button" onClick={toggleVoiceInput} className="w-full py-4 rounded-2xl font-extrabold text-base flex items-center justify-center gap-3 shadow-lg" style={{ background: listening ? "var(--danger-text)" : "var(--accent)", color: "#ffffff" }}>
            {listening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            {listening ? "Listening… Tap to Stop" : "Tap & Speak to MedGuardian"}
          </button>
          <form onSubmit={(e) => { e.preventDefault(); void sendMessage(input); }} className="flex items-center gap-2">
            <input type="text" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Or type any medicine, dose, or bill question…" className="flex-1 px-4 py-3 rounded-2xl border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
            <button type="submit" disabled={!input.trim() || thinking} className="p-3.5 rounded-2xl font-bold disabled:opacity-40" style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}><Send className="w-5 h-5" /></button>
          </form>
        </div>
      </div>
    </div>
  );
}
