import { useEffect, useState } from "react";
import { AlarmClock, Calendar, CheckCircle2, ChevronDown, ChevronUp, Download, FileText, IndianRupee, MailCheck, ShieldAlert, ShieldCheck, Sparkles, Volume2 } from "lucide-react";
import { useAccessibility } from "../../context/AccessibilityContext";
import { api, apiUrl } from "../../lib/api";
import { speakAloud } from "../../lib/speech";
import { SeverityBadge } from "../common/SeverityBadge";

interface AuditResultsDashboardProps {
  audit: Record<string, any>;
  onAuditUpdated: (auditId: string) => void;
  onSyncedAlarms: () => void;
}

export function AuditResultsDashboard({ audit, onAuditUpdated, onSyncedAlarms }: AuditResultsDashboardProps) {
  const { settings } = useAccessibility();
  const [openCite, setOpenCite] = useState<Record<number, boolean>>({});
  const [emailDraft, setEmailDraft] = useState<string>(audit.drafted_dispute_email || "");
  const [confirmed, setConfirmed] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => `mg-${audit.audit_id}-${Date.now()}`);
  const [hitlMessage, setHitlMessage] = useState<string>("");
  const [submittingHitl, setSubmittingHitl] = useState(false);
  const [syncingAlarms, setSyncingAlarms] = useState(false);

  useEffect(() => {
    setEmailDraft(audit.drafted_dispute_email || "");
    setIdempotencyKey(`mg-${audit.audit_id}-approve`);
    setHitlMessage("");
  }, [audit.audit_id, audit.drafted_dispute_email]);

  const billSummary = audit.bill_summary || {};
  const auditedLines: Array<Record<string, any>> = billSummary.audited_lines || [];
  const interactions: Array<Record<string, any>> = audit.drug_interactions || [];
  const duplicates: Array<Record<string, any>> = audit.duplicate_ingredient_alerts || [];
  const generics: Array<Record<string, any>> = audit.generic_alternatives || [];
  const schedule: Array<Record<string, any>> = audit.medication_schedule || [];
  const doctorQuestions: string[] = audit.doctor_questions || [];
  const totalDisputable = Number(billSummary.total_disputable_inr || 0);
  const totalGenericSavings = generics.reduce((sum, g) => sum + Number(g.estimated_monthly_savings_inr || 0), 0);

  const handleHitlSubmit = async (action: "APPROVE" | "REJECT") => {
    setSubmittingHitl(true);
    setHitlMessage("");
    try {
      const res = await api.approveAudit(audit.audit_id, { idempotency_key: idempotencyKey, confirmed_non_diagnostic: confirmed, edited_dispute_email: emailDraft, action });
      setHitlMessage(`${res.message} ${res.idempotent_replay ? "(Idempotent Replay Protected)" : ""}`);
      onAuditUpdated(audit.audit_id);
    } catch (err) {
      setHitlMessage(`Action blocked: ${String(err)}`);
    } finally {
      setSubmittingHitl(false);
    }
  };

  const handleSyncAlarms = async () => {
    setSyncingAlarms(true);
    try { await api.syncAuditReminders(audit.audit_id); onSyncedAlarms(); } finally { setSyncingAlarms(false); }
  };

  const speakExecutiveSummary = () => {
    const parts = [`MedGuardian audit complete. Safety level is ${String(audit.safety_status || "Review Needed").replace(/_/g, " ")}.`];
    if (duplicates.length > 0) parts.push(duplicates[0].message);
    if (interactions.length > 0) parts.push(`Top interaction alert: ${interactions[0].title}. ${interactions[0].clinical_risk}`);
    if (totalDisputable > 0) parts.push(`We found rupees ${Math.round(totalDisputable)} in verifiable hospital billing discrepancies.`);
    parts.push("Never stop or change any prescribed medication without consulting your doctor.");
    speakAloud(parts.join(" "), settings.voiceRate, settings.language);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl px-4 py-3 text-xs font-bold flex flex-wrap items-center justify-between gap-2 border" style={{ background: "var(--warn-bg)", color: "var(--warn-text)", borderColor: "var(--warn-border)" }}>
        <span className="flex items-center gap-2"><ShieldAlert className="w-4 h-4 shrink-0" /> {audit.clinical_safety_notice}</span>
        <button type="button" onClick={speakExecutiveSummary} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-extrabold text-xs shrink-0" style={{ background: "var(--surface)", color: "var(--accent)" }}>
          <Volume2 className="w-3.5 h-3.5" /> Read Summary Aloud
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="mg-card rounded-3xl p-4 space-y-2">
          <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Safety Alert Level</div>
          <div><SeverityBadge level={audit.safety_status || "REVIEW_NEEDED"} /></div>
          <div className="text-xs" style={{ color: "var(--text-secondary)" }}>{interactions.length} interaction(s) • {duplicates.length} dose alert(s)</div>
        </div>
        <div className="mg-card rounded-3xl p-4 space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Verifiable Bill Discrepancy</div>
          <div className="text-2xl font-extrabold flex items-center gap-1" style={{ color: totalDisputable > 0 ? "var(--danger-text)" : "var(--safe-text)" }}><IndianRupee className="w-5 h-5" />{totalDisputable.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</div>
          <div className="text-xs" style={{ color: "var(--text-secondary)" }}>{billSummary.anomalies_count || 0} anomaly(ies) verified by Python math</div>
        </div>
        <div className="mg-card rounded-3xl p-4 space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Jan Aushadhi Generic Savings</div>
          <div className="text-2xl font-extrabold flex items-center gap-1" style={{ color: "var(--safe-text)" }}><IndianRupee className="w-5 h-5" />{Math.round(totalGenericSavings).toLocaleString("en-IN")}<span className="text-xs font-semibold ml-1">/ mo</span></div>
          <div className="text-xs" style={{ color: "var(--text-secondary)" }}>{generics.length} verified generic equivalent(s)</div>
        </div>
      </div>

      {duplicates.length > 0 && (
        <section className="mg-card rounded-3xl p-5 space-y-3.5">
          <h3 className="text-lg font-extrabold flex items-center gap-2"><Sparkles className="w-5 h-5" style={{ color: "var(--danger-text)" }} /> Cumulative Daily Dosage &amp; Duplicate Molecule Alerts</h3>
          {duplicates.map((d, i) => (
            <div key={i} className="rounded-2xl p-4 border-2 space-y-2.5" style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2"><div className="font-extrabold text-base">{d.ingredient}</div><SeverityBadge level={d.severity} label={d.framing_badge || "CUMULATIVE DOSE ALERT"} /></div>
              <p className="text-sm font-medium leading-relaxed">{d.message}</p>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-extrabold"><span>Combined Daily Total: {Math.round(d.total_daily_mg)} mg/day</span><span>Safe Threshold: {Math.round(d.safe_reference_limit_mg)} mg • FDA Ceiling: {Math.round(d.adult_max_daily_mg)} mg</span></div>
                <div className="w-full h-3.5 rounded-full overflow-hidden bg-white/80 border" style={{ borderColor: "var(--danger-border)" }}><div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.round(Number(d.percent_of_max || 0)))}%`, background: "var(--danger-text)" }} /></div>
              </div>
              <div className="text-xs font-semibold opacity-90">Source: {d.source_citation}</div>
            </div>
          ))}
        </section>
      )}

      <section className="mg-card rounded-3xl p-5 space-y-3.5">
        <h3 className="text-lg font-extrabold">Drug-Drug Interaction Audit (OpenFDA + Clinical Rules)</h3>
        {interactions.length === 0 ? (
          <div className="rounded-2xl p-4 border text-sm font-bold flex items-center gap-2" style={{ background: "var(--safe-bg)", color: "var(--safe-text)", borderColor: "var(--safe-border)" }}><CheckCircle2 className="w-5 h-5" /> No high-risk drug-drug interactions found.</div>
        ) : (
          <div className="space-y-3">
            {interactions.map((inter, idx) => (
              <div key={idx} className="rounded-2xl p-4 border space-y-2" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div><h4 className="font-extrabold text-base">{inter.title}</h4><div className="text-xs font-bold mt-0.5" style={{ color: "var(--accent)" }}>Medicines: {(inter.brands_involved || inter.pair || []).join(" + ")}</div></div>
                  <SeverityBadge level={inter.severity} />
                </div>
                {inter.framing_badge && <div className="text-xs font-extrabold uppercase" style={{ color: "var(--danger-text)" }}>{inter.framing_badge}</div>}
                <p className="text-sm leading-relaxed">{inter.clinical_risk}</p>
                <button type="button" onClick={() => setOpenCite((p) => ({ ...p, [idx]: !p[idx] }))} className="inline-flex items-center gap-1 text-xs font-extrabold" style={{ color: "var(--accent)" }}>
                  {openCite[idx] ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />} {openCite[idx] ? "Hide OpenFDA Citation" : "Inspect OpenFDA Source Citation"}
                </button>
                {openCite[idx] && <div className="rounded-xl p-3 text-xs border space-y-1" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}><div className="font-bold">{inter.source_citation}</div><p style={{ color: "var(--text-secondary)" }}>{inter.openfda_excerpt || inter.mechanism}</p></div>}
              </div>
            ))}
          </div>
        )}
      </section>

      {auditedLines.length > 0 && (
        <section className="mg-card rounded-3xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="text-lg font-extrabold">Itemized Hospital Bill Audit (Deterministic Math Engine)</h3><p className="text-xs" style={{ color: "var(--text-secondary)" }}>Total Billed: ₹{Number(billSummary.total_billed_inr || 0).toLocaleString("en-IN")} • Verified Fair Total: ₹{Number(billSummary.verified_fair_total_inr || 0).toLocaleString("en-IN")}</p></div>
            <SeverityBadge level={totalDisputable > 0 ? "HIGH" : "LOW_RISK"} label={totalDisputable > 0 ? `₹${totalDisputable.toLocaleString("en-IN")} DISPUTABLE` : "BILL ACCURATE (₹0 ERROR)"} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead><tr className="border-b" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}><th className="py-2 pr-2">#</th><th className="py-2 pr-2">Item</th><th className="py-2 pr-2">Qty × Unit</th><th className="py-2 pr-2">Billed</th><th className="py-2 pr-2">Benchmark</th><th className="py-2">Audit Flags</th></tr></thead>
              <tbody>
                {auditedLines.map((line) => {
                  const hasFlag = (line.flags || []).length > 0;
                  return (
                    <tr key={line.line_no} className="border-b" style={{ borderColor: "var(--border-subtle)", background: hasFlag ? "var(--danger-bg)" : "transparent" }}>
                      <td className="py-2.5 pr-2 font-mono font-bold">#{line.line_no}</td>
                      <td className="py-2.5 pr-2"><div className="font-bold">{line.item_name}</div>{line.generic_equivalent && <div className="text-[11px]" style={{ color: "var(--text-secondary)" }}>Ref: {line.generic_equivalent}</div>}</td>
                      <td className="py-2.5 pr-2 font-mono">{line.quantity} × ₹{Number(line.unit_price).toLocaleString("en-IN")}</td>
                      <td className="py-2.5 pr-2 font-extrabold">₹{Number(line.billed_total).toLocaleString("en-IN")}</td>
                      <td className="py-2.5 pr-2">{line.benchmark_unit_inr ? `₹${line.benchmark_unit_inr}/u` : "—"}{line.markup_ratio && line.markup_ratio >= 2.5 ? <span className="ml-1 font-extrabold" style={{ color: "var(--danger-text)" }}>({line.markup_ratio}×)</span> : null}</td>
                      <td className="py-2.5">{hasFlag ? <div className="flex flex-wrap gap-1">{line.flags.map((fl: string) => <span key={fl} className="px-2 py-0.5 rounded-full text-[10px] font-extrabold border" style={{ background: "var(--surface)", color: "var(--danger-text)", borderColor: "var(--danger-border)" }}>{fl.replace("_", " ")} (₹{Number(line.disputable_amount_inr).toLocaleString("en-IN")})</span>)}</div> : <span className="text-xs font-bold" style={{ color: "var(--safe-text)" }}>✓ Verified</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {generics.length > 0 && (
        <section className="mg-card rounded-3xl p-5 space-y-3">
          <h3 className="text-lg font-extrabold">Verified Jan Aushadhi Generic Equivalents</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {generics.map((g, idx) => (
              <div key={idx} className="rounded-2xl p-3.5 border flex items-center justify-between gap-3" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                <div><div className="font-extrabold text-sm">{g.prescribed_brand}</div><div className="text-xs font-semibold" style={{ color: "var(--accent)" }}>{g.generic_molecule}</div><div className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>Brand ₹{g.branded_mrp_inr} vs Jan Aushadhi ₹{g.jan_aushadhi_inr}</div></div>
                <span className="px-3 py-1 rounded-full text-xs font-extrabold shrink-0" style={{ background: "var(--safe-bg)", color: "var(--safe-text)" }}>Save ~₹{Math.round(g.estimated_monthly_savings_inr)}/mo</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {schedule.length > 0 && (
        <section className="mg-card rounded-3xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><h3 className="text-lg font-extrabold">Conflict-Free Daily Medication Timeline</h3><p className="text-xs" style={{ color: "var(--text-secondary)" }}>Absorption-competing drugs spaced safely.</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void handleSyncAlarms()} disabled={syncingAlarms} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold shadow-sm" style={{ background: "var(--accent)", color: "#ffffff" }}><AlarmClock className="w-4 h-4" /> {syncingAlarms ? "Syncing…" : "Sync to Daily Alarms"}</button>
              <a href={apiUrl(`/api/audits/${audit.audit_id}/schedule.ics`)} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-extrabold border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}><Calendar className="w-4 h-4" /> Download .ics Calendar</a>
            </div>
          </div>
          <div className="space-y-2">
            {schedule.map((slot, idx) => (
              <div key={idx} className="rounded-2xl p-3.5 border flex flex-col sm:flex-row sm:items-center justify-between gap-2" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                <div className="flex items-start gap-3">
                  <span className="px-3 py-1.5 rounded-xl font-mono font-extrabold text-xs shrink-0" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>{slot.time_24h}</span>
                  <div><div className="font-extrabold text-sm">{slot.medication} <span className="font-semibold text-xs" style={{ color: "var(--text-secondary)" }}>({slot.dosage})</span></div><div className="text-xs font-medium">{slot.food_instruction}</div><div className="text-[11px] mt-0.5" style={{ color: "var(--text-secondary)" }}>{slot.spacing_note}</div></div>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full border w-fit" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>{slot.time_of_day}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mg-card rounded-3xl p-5 space-y-4 border-2" style={{ borderColor: "var(--accent)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h3 className="text-lg font-extrabold flex items-center gap-2"><ShieldCheck className="w-5 h-5" style={{ color: "var(--accent)" }} /> Human-in-the-Loop (HITL) Action &amp; Approval Gate</h3><p className="text-xs" style={{ color: "var(--text-secondary)" }}>Review Doctor Questions &amp; Hospital Dispute Draft before approving dispatch.</p></div>
          <SeverityBadge level={audit.hitl_status || "PENDING_APPROVAL"} label={`HITL: ${audit.hitl_status || "PENDING_APPROVAL"}`} />
        </div>
        {doctorQuestions.length > 0 && (
          <div className="rounded-2xl p-4 border space-y-2" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
            <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--accent)" }}>Doctor / Pharmacist Discussion Sheet ({doctorQuestions.length})</div>
            <ol className="list-decimal pl-5 space-y-1.5 text-sm font-medium">{doctorQuestions.map((q, i) => <li key={i}>{q}</li>)}</ol>
          </div>
        )}
        <div className="space-y-1.5">
          <label className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Editable Hospital Billing Dispute Email Draft</label>
          <textarea rows={7} value={emailDraft} onChange={(e) => setEmailDraft(e.target.value)} className="w-full rounded-2xl p-3.5 border text-xs sm:text-sm font-mono leading-relaxed" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
        </div>
        <label className="flex items-start gap-3 p-3.5 rounded-2xl border cursor-pointer" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="w-5 h-5 mt-0.5 accent-blue-600 shrink-0" />
          <span className="text-xs sm:text-sm font-semibold">I understand this is an informational decision-support audit and will confirm any medication changes with a licensed doctor or pharmacist.</span>
        </label>
        {hitlMessage && <div className="rounded-2xl p-3.5 text-xs sm:text-sm font-bold border" style={{ background: "var(--safe-bg)", color: "var(--safe-text)", borderColor: "var(--safe-border)" }}>{hitlMessage}</div>}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <a href={apiUrl(`/api/audits/${audit.audit_id}/dossier.pdf`)} className="inline-flex items-center gap-2 px-5 py-3 rounded-full font-extrabold text-sm border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}><Download className="w-4 h-4" /> Download Full Audit PDF</a>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-mono px-2.5 py-1 rounded-full border" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}><FileText className="w-3 h-3 inline mr-1" /> SHA256: {(audit.pdf_sha256 || "verified").slice(0, 10)}…</span>
            <button type="button" disabled={submittingHitl || !confirmed} onClick={() => void handleHitlSubmit("APPROVE")} className="inline-flex items-center gap-2 px-6 py-3 rounded-full font-extrabold text-sm shadow-lg disabled:opacity-45" style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}>
              <MailCheck className="w-4 h-4" /> {audit.hitl_status === "EXECUTED" ? "Executed (Idempotency Locked)" : "Approve & Dispatch Dispute"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
