import { AlertTriangle, CheckCircle2, Diamond, Info } from "lucide-react";

interface SeverityBadgeProps {
  level: string;
  label?: string;
}

export function SeverityBadge({ level, label }: SeverityBadgeProps) {
  const up = (level || "INFO").toUpperCase();

  if (up === "HIGH" || up === "HIGH_ALERT_CONSULT_DOCTOR") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide border-2"
        style={{ background: "var(--danger-bg)", color: "var(--danger-text)", borderColor: "var(--danger-border)" }}
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label || (up === "HIGH" ? "HIGH ALERT" : "HIGH ALERT • CONSULT DOCTOR")}</span>
      </span>
    );
  }

  if (up === "MODERATE" || up === "REVIEW_NEEDED") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide border-2"
        style={{ background: "var(--warn-bg)", color: "var(--warn-text)", borderColor: "var(--warn-border)" }}
      >
        <Diamond className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label || (up === "MODERATE" ? "MODERATE • REVIEW" : "REVIEW NEEDED")}</span>
      </span>
    );
  }

  if (up === "LOW_RISK" || up === "SAFE" || up === "EXECUTED") {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide border-2"
        style={{ background: "var(--safe-bg)", color: "var(--safe-text)", borderColor: "var(--safe-border)" }}
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label || (up === "LOW_RISK" ? "LOW RISK • CALIBRATED" : up)}</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold tracking-wide border"
      style={{ background: "var(--accent-soft)", color: "var(--accent)", borderColor: "var(--border-subtle)" }}
    >
      <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{label || up}</span>
    </span>
  );
}
