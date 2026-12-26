import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiUrl, type AgentEvent } from "../lib/api";

export interface AuditStreamState {
  auditId: string | null;
  running: boolean;
  activeNode: string | null;
  completedNodes: string[];
  selfCorrectionTriggered: boolean;
  iteration: number;
  maxIterations: number;
  elapsedMs: number;
  events: AgentEvent[];
  auditData: Record<string, any> | null;
  error: string | null;
}

export function useAuditStream() {
  const [state, setState] = useState<AuditStreamState>({
    auditId: null,
    running: false,
    activeNode: null,
    completedNodes: [],
    selfCorrectionTriggered: false,
    iteration: 1,
    maxIterations: 3,
    elapsedMs: 0,
    events: [],
    auditData: null,
    error: null,
  });

  const esRef = useRef<EventSource | null>(null);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  const cleanup = useCallback(() => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const attachStream = useCallback(
    (auditId: string) => {
      cleanup();
      startTimeRef.current = performance.now();

      setState({
        auditId,
        running: true,
        activeNode: "multimodal_intake_agent",
        completedNodes: [],
        selfCorrectionTriggered: false,
        iteration: 1,
        maxIterations: 3,
        elapsedMs: 0,
        events: [],
        auditData: null,
        error: null,
      });

      timerRef.current = window.setInterval(() => {
        setState((prev) =>
          prev.running ? { ...prev, elapsedMs: Math.round(performance.now() - startTimeRef.current) } : prev
        );
      }, 90);

      const es = new EventSource(apiUrl(`/api/audits/${auditId}/stream`));
      esRef.current = es;

      const handleEvent = (rawEvent: MessageEvent) => {
        try {
          const ev: AgentEvent = JSON.parse(rawEvent.data);
          setState((prev) => {
            const completed = new Set(prev.completedNodes);
            if (ev.event_type === "NODE_COMPLETE" || ev.event_type === "HITL_PAUSED") {
              completed.add(ev.node);
            }
            const loopHit = prev.selfCorrectionTriggered || ev.event_type === "SELF_CORRECTION_LOOP";
            const nextIter =
              ev.event_type === "SELF_CORRECTION_LOOP"
                ? Number(ev.payload?.next_iteration || ev.iteration + 1)
                : Math.max(prev.iteration, Number(ev.iteration || 1));

            return {
              ...prev,
              activeNode: ev.event_type === "AUDIT_COMPLETE" ? "human_in_the_loop_gate" : ev.node,
              completedNodes: Array.from(completed),
              selfCorrectionTriggered: loopHit,
              iteration: nextIter,
              events: [...prev.events, ev],
            };
          });

          if (ev.event_type === "AUDIT_COMPLETE" || ev.event_type === "AUDIT_ERROR") {
            cleanup();
            api
              .getAudit(auditId)
              .then((full) => {
                setState((prev) => ({
                  ...prev,
                  running: false,
                  elapsedMs: Math.round(performance.now() - startTimeRef.current),
                  auditData: full,
                  activeNode: "human_in_the_loop_gate",
                }));
              })
              .catch((err) => {
                setState((prev) => ({ ...prev, running: false, error: String(err) }));
              });
          }
        } catch {
          // ignore
        }
      };

      [
        "NODE_START",
        "NODE_COMPLETE",
        "TOOL_RESULT",
        "SELF_CORRECTION_LOOP",
        "HITL_PAUSED",
        "AUDIT_COMPLETE",
        "AUDIT_ERROR",
      ].forEach((type) => es.addEventListener(type, handleEvent));

      es.onerror = () => {
        cleanup();
        api
          .getAudit(auditId)
          .then((full) => {
            setState((prev) => ({ ...prev, running: false, auditData: full }));
          })
          .catch(() => {
            setState((prev) => ({ ...prev, running: false, error: "Live stream disconnected." }));
          });
      };
    },
    [cleanup]
  );

  const refreshAudit = useCallback(async (auditId: string) => {
    const full = await api.getAudit(auditId);
    setState((prev) => ({ ...prev, auditData: full }));
  }, []);

  return { state, attachStream, refreshAudit };
}
