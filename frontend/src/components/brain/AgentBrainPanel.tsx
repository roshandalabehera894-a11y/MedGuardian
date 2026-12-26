import { useState } from "react";
import { Activity, ChevronDown, ChevronRight, Cpu, Database, RefreshCw, ShieldCheck, Timer } from "lucide-react";
import type { AuditStreamState } from "../../hooks/useAuditStream";
import { CyclicStateGraph } from "./CyclicStateGraph";

interface AgentBrainPanelProps {
  stream: AuditStreamState;
}

export function AgentBrainPanel({ stream }: AgentBrainPanelProps) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  const toolEvents = stream.events.filter((e) => e.event_type === "TOOL_RESULT");
  const externalApis = toolEvents.filter(
    (e) => e.payload?.tool_name === "normalize_drug_rxnorm" || e.payload?.tool_name === "check_openfda_interactions_and_warnings"
  ).length;
  const deterministicChecks = toolEvents.filter(
    (e) =>
      e.payload?.source === "deterministic_python" ||
      e.payload?.tool_name === "audit_hospital_bill_math_and_prices" ||
      e.payload?.tool_name === "generate_conflict_free_schedule" ||
      e.payload?.tool_name === "lookup_generic_alternatives"
  ).length;
  const loopEvents = stream.events.filter((e) => e.event_type === "SELF_CORRECTION_LOOP");

  return (
    <aside className="mg-card rounded-3xl p-4 sm:p-5 flex flex-col gap-4 h-fit lg:sticky lg:top-20" aria-label="Live Agent Brain Observability Panel">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>
            <Cpu className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold leading-tight">Live Agent Brain</h2>
            <p className="text-xs" style={{ color: "var(--text-secondary)" }}>Real-time SSE reasoning, API latencies &amp; cyclic trace</p>
          </div>
        </div>
        <span
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border"
          style={{
            background: stream.running ? "var(--accent-soft)" : "var(--safe-bg)",
            color: stream.running ? "var(--accent)" : "var(--safe-text)",
            borderColor: stream.running ? "var(--accent)" : "var(--safe-border)",
          }}
        >
          <span className={`w-2 h-2 rounded-full ${stream.running ? "animate-ping" : ""}`} style={{ background: stream.running ? "var(--accent)" : "var(--safe-text)" }} />
          {stream.running ? "Streaming SSE" : stream.auditId ? "Paused @ HITL" : "Standby"}
        </span>
      </div>

      <CyclicStateGraph activeNode={stream.activeNode} completedNodes={stream.completedNodes} selfCorrectionTriggered={stream.selfCorrectionTriggered} running={stream.running} />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="rounded-2xl p-2.5 border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}><RefreshCw className="w-3.5 h-3.5" /> Iteration</div>
          <div className="text-base font-extrabold mt-0.5">{stream.iteration} / {stream.maxIterations}</div>
        </div>
        <div className="rounded-2xl p-2.5 border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}><Database className="w-3.5 h-3.5" /> Bio APIs</div>
          <div className="text-base font-extrabold mt-0.5">{externalApis}</div>
        </div>
        <div className="rounded-2xl p-2.5 border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}><Activity className="w-3.5 h-3.5" /> Det. Checks</div>
          <div className="text-base font-extrabold mt-0.5">{deterministicChecks}</div>
        </div>
        <div className="rounded-2xl p-2.5 border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-1 text-[11px] font-semibold" style={{ color: "var(--text-secondary)" }}><Timer className="w-3.5 h-3.5" /> Elapsed</div>
          <div className="text-base font-extrabold mt-0.5">{stream.elapsedMs} ms</div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl border text-xs font-bold" style={{ background: "var(--safe-bg)", color: "var(--safe-text)", borderColor: "var(--safe-border)" }}>
        <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 shrink-0" /> Safety Guardrail: Non-Diagnostic Lock Active</span>
        <span className="opacity-80">XML Prompt Fence ON</span>
      </div>

      {loopEvents.map((le, i) => (
        <div key={i} className="rounded-2xl p-3.5 border-2 text-xs leading-relaxed" style={{ background: "var(--warn-bg)", color: "var(--warn-text)", borderColor: "var(--warn-border)" }}>
          <div className="font-extrabold flex items-center gap-1.5 mb-1"><RefreshCw className="w-4 h-4" /> AUTONOMOUS SELF-CORRECTION LOOP TRIGGERED</div>
          <p className="font-medium">{le.summary}</p>
        </div>
      ))}

      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>Execution Trace Timeline ({stream.events.length})</h3>
          {stream.auditId && <span className="text-[11px] font-mono" style={{ color: "var(--text-secondary)" }}>{stream.auditId}</span>}
        </div>
        <div className="max-h-[430px] overflow-y-auto pr-1 space-y-2">
          {stream.events.length === 0 ? (
            <div className="rounded-2xl p-6 text-center text-sm border border-dashed" style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}>
              Launch one of the 3 Demo Scenarios or scan a prescription/bill to watch MedGuardian’s 6-node cyclic agent reason live.
            </div>
          ) : (
            stream.events.map((ev, idx) => {
              const isOpen = expandedIdx === idx;
              const isLoop = ev.event_type === "SELF_CORRECTION_LOOP";
              const sourceBadge = ev.payload?.source;
              return (
                <div key={idx} className="rounded-2xl border p-2.5" style={{ background: isLoop ? "var(--warn-bg)" : "var(--surface-muted)", borderColor: isLoop ? "var(--warn-border)" : "var(--border-subtle)" }}>
                  <button type="button" onClick={() => setExpandedIdx(isOpen ? null : idx)} className="w-full text-left flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full" style={{ background: isLoop ? "var(--warn-border)" : "var(--accent-soft)", color: isLoop ? "#111827" : "var(--accent)" }}>{ev.event_type}</span>
                        <span className="text-[11px] font-mono font-semibold truncate" style={{ color: "var(--text-secondary)" }}>{ev.node}</span>
                        {sourceBadge && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>{sourceBadge === "live_api" ? "Live API" : sourceBadge === "deterministic_python" ? "Python Math" : "Verified Local"}</span>}
                        {typeof ev.latency_ms === "number" && <span className="text-[10px] font-mono" style={{ color: "var(--text-secondary)" }}>{ev.latency_ms}ms</span>}
                      </div>
                      <p className="text-xs leading-snug font-medium">{ev.summary}</p>
                    </div>
                    {isOpen ? <ChevronDown className="w-4 h-4 shrink-0 mt-0.5" /> : <ChevronRight className="w-4 h-4 shrink-0 mt-0.5" />}
                  </button>
                  {isOpen && ev.payload && Object.keys(ev.payload).length > 0 && (
                    <pre className="mt-2 p-2.5 rounded-xl text-[11px] overflow-x-auto max-h-52 font-mono border" style={{ background: "var(--surface)", borderColor: "var(--border-subtle)" }}>
                      {JSON.stringify(ev.payload, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
