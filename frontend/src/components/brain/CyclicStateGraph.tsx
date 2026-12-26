interface CyclicStateGraphProps {
  activeNode: string | null;
  completedNodes: string[];
  selfCorrectionTriggered: boolean;
  running: boolean;
}

const NODES = [
  { id: "multimodal_intake_agent", short: "1. Intake", sub: "Vision / PDF / OCR", x: 75, y: 88 },
  { id: "audit_planner_agent", short: "2. Planner", sub: "Dynamic Tool Plan", x: 225, y: 88 },
  { id: "biomedical_and_billing_tool_executor", short: "3. Bio & Bill Tools", sub: "RxNorm • FDA • Math", x: 390, y: 88 },
  { id: "clinical_safety_and_audit_critic", short: "4. Safety Critic", sub: "Loop + Guardrail", x: 555, y: 88 },
  { id: "care_plan_and_dispute_composer", short: "5. Composer", sub: "Report • .ics • PDF", x: 390, y: 205 },
  { id: "human_in_the_loop_gate", short: "6. HITL Gate", sub: "Idempotent Lock", x: 555, y: 205 },
];

export function CyclicStateGraph({
  activeNode,
  completedNodes,
  selfCorrectionTriggered,
  running,
}: CyclicStateGraphProps) {
  const isCompleted = (id: string) => completedNodes.includes(id);
  const isActive = (id: string) => activeNode === id;

  return (
    <div className="rounded-2xl p-3 border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
      <div className="flex items-center justify-between mb-1 px-1">
        <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--text-secondary)" }}>
          LangGraph Cyclic State Machine
        </span>
        {selfCorrectionTriggered && (
          <span
            className="text-[11px] font-bold px-2.5 py-0.5 rounded-full border"
            style={{ background: "var(--warn-bg)", color: "var(--warn-text)", borderColor: "var(--warn-border)" }}
          >
            ↺ Self-Correction Loop Fired
          </span>
        )}
      </div>

      <svg viewBox="0 0 640 265" className="w-full h-auto select-none" role="img" aria-label="MedGuardian 6-node cyclic agent graph">
        <defs>
          <marker id="arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
          </marker>
          <marker id="arrow-loop" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#d97706" />
          </marker>
        </defs>

        <line x1="138" y1="88" x2="156" y2="88" stroke="var(--accent)" strokeWidth="2.5" markerEnd="url(#arrow-default)" />
        <line x1="292" y1="88" x2="314" y2="88" stroke="var(--accent)" strokeWidth="2.5" markerEnd="url(#arrow-default)" />
        <line x1="466" y1="88" x2="482" y2="88" stroke="var(--accent)" strokeWidth="2.5" markerEnd="url(#arrow-default)" />
        <path d="M 555 122 C 555 152, 390 140, 390 170" fill="none" stroke="var(--accent)" strokeWidth="2.5" markerEnd="url(#arrow-default)" />
        <line x1="466" y1="205" x2="482" y2="205" stroke="var(--accent)" strokeWidth="2.5" markerEnd="url(#arrow-default)" />

        <path
          d="M 555 54 C 555 10, 225 10, 225 50"
          fill="none"
          stroke={selfCorrectionTriggered ? "#d97706" : "var(--border-subtle)"}
          strokeWidth={selfCorrectionTriggered ? "3.2" : "2"}
          className={selfCorrectionTriggered ? "animate-dash-flow" : ""}
          strokeDasharray={selfCorrectionTriggered ? undefined : "5 5"}
          markerEnd={selfCorrectionTriggered ? "url(#arrow-loop)" : "url(#arrow-default)"}
        />
        <rect x="306" y="8" width="172" height="22" rx="11" fill={selfCorrectionTriggered ? "var(--warn-bg)" : "var(--surface)"} stroke={selfCorrectionTriggered ? "#d97706" : "var(--border-subtle)"} strokeWidth="1.2" />
        <text x="392" y="23" textAnchor="middle" fontSize="10" fontWeight="700" fill={selfCorrectionTriggered ? "var(--warn-text)" : "var(--text-secondary)"}>
          ↺ Critic Self-Correction Loop
        </text>

        {NODES.map((n) => {
          const active = isActive(n.id);
          const done = isCompleted(n.id);
          const fill = active ? "var(--accent)" : done ? "var(--safe-bg)" : "var(--surface)";
          const stroke = active ? "var(--accent)" : done ? "var(--safe-border)" : "var(--border-subtle)";
          const titleFill = active ? "#ffffff" : "var(--text-primary)";
          const subFill = active ? "rgba(255,255,255,0.88)" : "var(--text-secondary)";

          return (
            <g key={n.id} transform={`translate(${n.x - 68}, ${n.y - 30})`}>
              {active && running && <rect x="-4" y="-4" width="144" height="68" rx="18" fill="none" stroke="var(--accent)" strokeWidth="2.5" opacity="0.45" />}
              <rect width="136" height="60" rx="15" fill={fill} stroke={stroke} strokeWidth={active || done ? "2.2" : "1.4"} />
              <text x="68" y="25" textAnchor="middle" fontSize="11.5" fontWeight="800" fill={titleFill}>{n.short}</text>
              <text x="68" y="43" textAnchor="middle" fontSize="9.2" fontWeight="500" fill={subFill}>{n.sub}</text>
            </g>
          );
        })}

        <g transform="translate(18, 178)">
          <rect width="275" height="68" rx="14" fill="var(--surface)" stroke="var(--border-subtle)" strokeWidth="1.2" />
          <text x="14" y="21" fontSize="10" fontWeight="800" fill="var(--text-primary)">Safety &amp; Verification Guarantees</text>
          <text x="14" y="38" fontSize="9.2" fill="var(--text-secondary)">• Hard Cap: max_iterations = 3 (no infinite loops)</text>
          <text x="14" y="54" fontSize="9.2" fill="var(--text-secondary)">• 100% Deterministic Python Bill &amp; Daily mg Math</text>
        </g>
      </svg>
    </div>
  );
}
