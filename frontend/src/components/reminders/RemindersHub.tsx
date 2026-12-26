import { useCallback, useEffect, useState } from "react";
import { AlarmClock, BellRing, CalendarCheck, CheckCircle2, Clock, Download, Pill, Plus, Trash2, Volume2, XCircle } from "lucide-react";
import { useAccessibility } from "../../context/AccessibilityContext";
import { api, apiUrl, type AdherenceSummary, type ReminderItem } from "../../lib/api";
import { playMedicineAlarmChime, speakAloud, stopSpeaking } from "../../lib/speech";

interface RemindersHubProps {
  activeAuditId: string | null;
}

export function RemindersHub({ activeAuditId }: RemindersHubProps) {
  const { settings } = useAccessibility();
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [adherence, setAdherence] = useState<AdherenceSummary | null>(null);
  const [tab, setTab] = useState<"medicine" | "checkup">("medicine");
  const [ringing, setRinging] = useState<ReminderItem | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [syncMessage, setSyncMessage] = useState("");

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [dosageOrPrep, setDosageOrPrep] = useState("");
  const [scheduleTime, setScheduleTime] = useState("08:30");
  const [timeOfDay, setTimeOfDay] = useState("Morning");
  const [recurrence, setRecurrence] = useState<"daily" | "weekly" | "monthly">("daily");
  const [dayOfWeek, setDayOfWeek] = useState("Sunday");
  const [dayOfMonth, setDayOfMonth] = useState(15);
  const [foodInstruction, setFoodInstruction] = useState("After breakfast with water");

  const loadData = useCallback(async () => {
    try {
      const res = await api.getReminders();
      setReminders(res.reminders || []);
      setAdherence(res.adherence || null);
    } catch {}
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  useEffect(() => {
    const firedToday = new Set<string>();
    const interval = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const dayKey = `${now.toDateString()}-${hhmm}`;
      const match = reminders.find((r) => r.active && r.schedule_time === hhmm && !firedToday.has(`${r.id}-${dayKey}`));
      if (match) { firedToday.add(`${match.id}-${dayKey}`); triggerAlarm(match); }
    }, 15000);
    return () => window.clearInterval(interval);
  }, [reminders, settings.voiceRate, settings.language]);

  const triggerAlarm = (item: ReminderItem) => {
    setRinging(item);
    playMedicineAlarmChime();
    const spoken = item.voice_prompt || `Attention! It is ${item.schedule_time}. Time for ${item.title}. ${item.food_instruction || item.dosage_or_prep}.`;
    if (settings.autoSpeak) speakAloud(spoken, settings.voiceRate, settings.language);
  };

  const handleAlarmAction = async (status: "TAKEN" | "SNOOZED" | "SKIPPED") => {
    if (!ringing) return;
    stopSpeaking();
    const item = ringing;
    setRinging(null);
    try {
      const res = await api.logAdherence(item.id, status, `${status} via MedGuardian Alarm`);
      setAdherence(res.adherence);
      setSyncMessage(status === "SNOOZED" ? `Snoozed "${item.title}" for 10 minutes.` : `Marked "${item.title}" as ${status}.`);
    } catch {}
  };

  const handleSyncFromAudit = async () => {
    if (!activeAuditId) return;
    const res = await api.syncAuditReminders(activeAuditId);
    setSyncMessage(`Synced ${res.synced_count} conflict-free daily medicine alarm(s) from your latest audit!`);
    await loadData();
    setTab("medicine");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await api.createReminder({
      kind: tab, title: title.trim(), subtitle: subtitle.trim(), dosage_or_prep: dosageOrPrep.trim(),
      schedule_time: scheduleTime, time_of_day: timeOfDay, recurrence: tab === "medicine" ? "daily" : recurrence,
      day_of_week: dayOfWeek, day_of_month: dayOfMonth, food_instruction: foodInstruction,
      voice_prompt: `Hello! It is ${scheduleTime}. Time for ${title.trim()}. ${foodInstruction || dosageOrPrep}.`,
    });
    setTitle(""); setSubtitle(""); setDosageOrPrep(""); setShowAdd(false);
    await loadData();
  };

  const filtered = reminders.filter((r) => r.kind === tab);
  const demoAlarmTarget = reminders.find((r) => r.kind === "medicine" && r.active) || reminders[0] || {
    id: "demo-alarm", kind: "medicine" as const, title: "Thyronorm 50mcg", subtitle: "Levothyroxine Sodium",
    dosage_or_prep: "50 mcg — 1 tablet", time_of_day: "Before Breakfast", schedule_time: "06:30",
    recurrence: "daily" as const, day_of_week: "", day_of_month: 1,
    food_instruction: "Take on an empty stomach with plain water, 30–60 min before breakfast",
    voice_prompt: "Good morning! It is 6:30 AM. Time to take Thyronorm 50 micrograms on an empty stomach before breakfast.",
    doctor_notes: "Spaced 7 hours away from Shelcal Calcium.", active: 1, created_at: "",
  };
  const adherencePct = adherence?.adherence_percent ?? 100;

  return (
    <div className="space-y-5">
      <div className="mg-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider px-3 py-1 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <AlarmClock className="w-3.5 h-3.5" /> Elder-Friendly Alarms &amp; Check-Up Planner
          </div>
          <h2 className="text-2xl font-extrabold">Daily Medicine Alarms &amp; Check-Up Sessions</h2>
          <p className="text-sm max-w-2xl" style={{ color: "var(--text-secondary)" }}>Spoken voice alarms for conflict-free daily pills plus recurring weekly &amp; monthly doctor or lab check-ups.</p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <button type="button" onClick={() => triggerAlarm(demoAlarmTarget)} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full font-extrabold text-sm shadow-md" style={{ background: "var(--accent)", color: "#ffffff" }}>
              <BellRing className="w-4 h-4" /> Test Alarm Now (Chime + Voice)
            </button>
            {activeAuditId && (
              <button type="button" onClick={() => void handleSyncFromAudit()} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full font-bold text-sm border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                <Pill className="w-4 h-4" style={{ color: "var(--accent)" }} /> Sync Latest Audited Schedule
              </button>
            )}
            <a href={apiUrl("/api/reminders/export.ics")} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full font-bold text-sm border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
              <Download className="w-4 h-4" /> Export All (.ics)
            </a>
          </div>
        </div>
        <div className="flex items-center gap-4 px-5 py-4 rounded-3xl border shrink-0" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
          <div className="relative w-20 h-20">
            <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
              <circle cx="40" cy="40" r="32" fill="none" stroke="var(--border-subtle)" strokeWidth="8" />
              <circle cx="40" cy="40" r="32" fill="none" stroke="var(--safe-text)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(adherencePct / 100) * 201} 201`} />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center font-extrabold text-base">{Math.round(adherencePct)}%</div>
          </div>
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>7-Day Adherence</div>
            <div className="text-sm font-bold mt-1">Taken: {adherence?.taken_count ?? 0}</div>
            <div className="text-xs" style={{ color: "var(--text-secondary)" }}>Snoozed: {adherence?.snoozed_count ?? 0} • Skipped: {adherence?.skipped_count ?? 0}</div>
          </div>
        </div>
      </div>

      {syncMessage && <div className="rounded-2xl px-4 py-3 text-sm font-bold border" style={{ background: "var(--safe-bg)", color: "var(--safe-text)", borderColor: "var(--safe-border)" }}>{syncMessage}</div>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1.5 rounded-full border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
          <button type="button" onClick={() => setTab("medicine")} className="px-5 py-2.5 rounded-full text-sm font-extrabold flex items-center gap-2" style={{ background: tab === "medicine" ? "var(--cta-dark)" : "transparent", color: tab === "medicine" ? "var(--cta-dark-text)" : "var(--text-primary)" }}>
            <Pill className="w-4 h-4" /> Daily Medicine Alarms ({reminders.filter((r) => r.kind === "medicine").length})
          </button>
          <button type="button" onClick={() => setTab("checkup")} className="px-5 py-2.5 rounded-full text-sm font-extrabold flex items-center gap-2" style={{ background: tab === "checkup" ? "var(--cta-dark)" : "transparent", color: tab === "checkup" ? "var(--cta-dark-text)" : "var(--text-primary)" }}>
            <CalendarCheck className="w-4 h-4" /> Weekly &amp; Monthly Check-Ups ({reminders.filter((r) => r.kind === "checkup").length})
          </button>
        </div>
        <button type="button" onClick={() => { setRecurrence(tab === "medicine" ? "daily" : "monthly"); setShowAdd((s) => !s); }} className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full font-bold text-sm border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
          <Plus className="w-4 h-4" /> Add {tab === "medicine" ? "Medicine Alarm" : "Check-Up Session"}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="mg-card rounded-3xl p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tab === "medicine" ? "Medicine Name" : "Check-Up Name"} className="px-4 py-3 rounded-2xl border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
          <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder={tab === "medicine" ? "Active Molecule / Doctor" : "Doctor or Clinic"} className="px-4 py-3 rounded-2xl border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
          <input value={dosageOrPrep} onChange={(e) => setDosageOrPrep(e.target.value)} placeholder={tab === "medicine" ? "Dosage (e.g., 1 tablet)" : "Prep notes (e.g., 10-hr fasting)"} className="px-4 py-3 rounded-2xl border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
          <div className="flex gap-2">
            <input type="time" value={scheduleTime} onChange={(e) => setScheduleTime(e.target.value)} className="px-4 py-3 rounded-2xl border text-sm font-bold" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
            <select value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value)} className="flex-1 px-3 py-3 rounded-2xl border text-sm font-semibold" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
              <option>Before Breakfast</option><option>Morning</option><option>Afternoon</option><option>Evening</option><option>Bedtime</option>
            </select>
          </div>
          {tab === "checkup" && (
            <div className="flex gap-2">
              <select value={recurrence} onChange={(e) => setRecurrence(e.target.value as any)} className="flex-1 px-3 py-3 rounded-2xl border text-sm font-semibold" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                <option value="weekly">Weekly Session</option><option value="monthly">Monthly Session</option>
              </select>
              {recurrence === "weekly" ? (
                <select value={dayOfWeek} onChange={(e) => setDayOfWeek(e.target.value)} className="flex-1 px-3 py-3 rounded-2xl border text-sm font-semibold" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                  {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d) => <option key={d}>{d}</option>)}
                </select>
              ) : (
                <input type="number" min={1} max={28} value={dayOfMonth} onChange={(e) => setDayOfMonth(Number(e.target.value))} className="w-28 px-3 py-3 rounded-2xl border text-sm font-semibold" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
              )}
            </div>
          )}
          <input value={foodInstruction} onChange={(e) => setFoodInstruction(e.target.value)} placeholder="Food / Timing Instruction" className="px-4 py-3 rounded-2xl border text-sm" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
          <div className="md:col-span-2 flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2.5 rounded-full border text-sm font-bold" style={{ borderColor: "var(--border-subtle)" }}>Cancel</button>
            <button type="submit" className="px-6 py-2.5 rounded-full text-sm font-extrabold" style={{ background: "var(--accent)", color: "#ffffff" }}>Save Alarm</button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => (
          <div key={item.id} className="mg-card rounded-3xl p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold px-2.5 py-1 rounded-full mb-2" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
                    <Clock className="w-3.5 h-3.5" /> {item.schedule_time} • {item.time_of_day}
                    {item.recurrence === "weekly" && item.day_of_week ? ` • Every ${item.day_of_week}` : ""}
                    {item.recurrence === "monthly" ? ` • Monthly (Day ${item.day_of_month})` : ""}
                  </div>
                  <h3 className="text-lg font-extrabold">{item.title}</h3>
                  {item.subtitle && <p className="text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>{item.subtitle}</p>}
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => triggerAlarm(item)} className="p-2 rounded-full border" style={{ borderColor: "var(--border-subtle)" }}><Volume2 className="w-4 h-4" style={{ color: "var(--accent)" }} /></button>
                  <button type="button" onClick={async () => { await api.deleteReminder(item.id); await loadData(); }} className="p-2 rounded-full border" style={{ borderColor: "var(--border-subtle)" }}><Trash2 className="w-4 h-4" style={{ color: "var(--danger-text)" }} /></button>
                </div>
              </div>
              {item.dosage_or_prep && <p className="text-sm font-semibold mt-2">{item.dosage_or_prep}</p>}
              {item.food_instruction && <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>Timing: {item.food_instruction}</p>}
              {item.doctor_notes && <p className="text-xs mt-2 p-2.5 rounded-xl border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>{item.doctor_notes}</p>}
            </div>
            <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <button type="button" onClick={async () => { const res = await api.logAdherence(item.id, "TAKEN"); setAdherence(res.adherence); setSyncMessage(`Logged "${item.title}" as Taken!`); }} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold" style={{ background: "var(--safe-bg)", color: "var(--safe-text)", border: "1px solid var(--safe-border)" }}>
                <CheckCircle2 className="w-4 h-4" /> Mark Taken
              </button>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <span>{item.active ? "Alarm ON" : "Paused"}</span>
                <input type="checkbox" checked={Boolean(item.active)} onChange={async (e) => { await api.toggleReminder(item.id, e.target.checked); await loadData(); }} className="w-4 h-4 accent-blue-600" />
              </label>
            </div>
          </div>
        ))}
      </div>

      {ringing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-md p-4">
          <div className="w-full max-w-md rounded-3xl p-7 text-center shadow-2xl border-4 space-y-5" style={{ background: "var(--surface)", borderColor: "var(--accent)" }} role="alertdialog">
            <div className="mx-auto w-20 h-20 rounded-full flex items-center justify-center shadow-lg" style={{ background: "var(--accent)", color: "#ffffff" }}><BellRing className="w-10 h-10 animate-bounce" /></div>
            <div>
              <div className="text-sm font-extrabold uppercase tracking-wider" style={{ color: "var(--accent)" }}>{ringing.schedule_time} • {ringing.time_of_day} Alarm</div>
              <h3 className="text-2xl font-extrabold mt-1">{ringing.title}</h3>
              <p className="text-base font-semibold mt-1">{ringing.dosage_or_prep}</p>
              <p className="text-sm mt-2" style={{ color: "var(--text-secondary)" }}>{ringing.food_instruction || ringing.doctor_notes}</p>
            </div>
            <div className="space-y-2.5 pt-2">
              <button type="button" onClick={() => void handleAlarmAction("TAKEN")} className="w-full py-4 rounded-2xl font-extrabold text-lg flex items-center justify-center gap-2 shadow-md" style={{ background: "var(--safe-text)", color: "#ffffff" }}><CheckCircle2 className="w-6 h-6" /> Taken Now</button>
              <div className="grid grid-cols-2 gap-2.5">
                <button type="button" onClick={() => void handleAlarmAction("SNOOZED")} className="py-3.5 rounded-2xl font-extrabold text-sm border-2 flex items-center justify-center gap-1.5" style={{ background: "var(--warn-bg)", color: "var(--warn-text)", borderColor: "var(--warn-border)" }}><Clock className="w-4 h-4" /> Snooze 10m</button>
                <button type="button" onClick={() => void handleAlarmAction("SKIPPED")} className="py-3.5 rounded-2xl font-extrabold text-sm border-2 flex items-center justify-center gap-1.5" style={{ background: "var(--danger-bg)", color: "var(--danger-text)", borderColor: "var(--danger-border)" }}><XCircle className="w-4 h-4" /> Skip / Log</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
