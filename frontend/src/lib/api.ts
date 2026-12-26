export type CvdTheme =
  | "luminous"
  | "deuteranopia"
  | "tritanopia"
  | "high-contrast-light"
  | "high-contrast-dark";

export type TextScale = "normal" | "large" | "elder";
export type LayoutMode = "split" | "elder";

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  provider: string;
  avatar_url?: string;
  age_group: string;
  allergies: string[];
  existing_conditions: string[];
}

export interface DemoScenario {
  id: string;
  title: string;
  badge: string;
  description: string;
  patient_context: {
    age_group: string;
    allergies: string[];
    existing_conditions: string[];
    language: string;
  };
  document_count: number;
}

export interface AgentEvent {
  timestamp: string;
  audit_id?: string;
  node: string;
  event_type: string;
  iteration: number;
  latency_ms?: number | null;
  summary: string;
  payload?: Record<string, any>;
}

export interface ReminderItem {
  id: string;
  audit_id?: string | null;
  kind: "medicine" | "checkup";
  title: string;
  subtitle: string;
  dosage_or_prep: string;
  time_of_day: string;
  schedule_time: string;
  recurrence: "daily" | "weekly" | "monthly";
  day_of_week: string;
  day_of_month: number;
  food_instruction: string;
  voice_prompt: string;
  doctor_notes: string;
  active: number;
  created_at: string;
}

export interface AdherenceSummary {
  taken_count: number;
  snoozed_count: number;
  skipped_count: number;
  adherence_percent: number;
  recent_logs: Array<{
    id: number;
    reminder_id: string;
    title: string;
    status: string;
    note: string;
    logged_at: string;
  }>;
}

const API_BASE =
  (typeof window !== "undefined" && (window as any).__MEDGUARDIAN_API_BASE__) ||
  import.meta.env.VITE_API_BASE ||
  "";

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(apiUrl(path), init);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => fetchJson<Record<string, any>>("/api/health"),
  getDemos: () => fetchJson<{ scenarios: DemoScenario[] }>("/api/demos"),

  startDemoAudit: (demo_scenario_id: string, patient_context: Record<string, any> = {}) =>
    fetchJson<{ audit_id: string; status: string; stream_url: string }>("/api/audits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demo_scenario_id, patient_context, sync: false }),
    }),

  startCustomAudit: (payload: {
    raw_text?: string;
    documents?: Array<Record<string, any>>;
    patient_context?: Record<string, any>;
  }) =>
    fetchJson<{ audit_id: string; status: string; stream_url: string }>("/api/audits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, sync: false }),
    }),

  uploadAuditFiles: async (formData: FormData) => {
    const res = await fetch(apiUrl("/api/audits/upload"), {
      method: "POST",
      body: formData,
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json() as Promise<{ audit_id: string; status: string; stream_url: string }>;
  },

  getAudit: (auditId: string) => fetchJson<Record<string, any>>(`/api/audits/${auditId}`),

  approveAudit: (
    auditId: string,
    body: {
      idempotency_key: string;
      confirmed_non_diagnostic: boolean;
      edited_dispute_email: string;
      action: "APPROVE" | "REJECT";
    }
  ) =>
    fetchJson<Record<string, any>>(`/api/audits/${auditId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  converseVoice: (body: {
    message: string;
    audit_id?: string | null;
    language?: string;
    image_base64?: string;
    image_mime?: string;
    patient_context?: Record<string, any>;
  }) =>
    fetchJson<Record<string, any>>("/api/voice/converse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  getReminders: (kind?: "medicine" | "checkup") =>
    fetchJson<{ reminders: ReminderItem[]; adherence: AdherenceSummary }>(
      kind ? `/api/reminders?kind=${kind}` : "/api/reminders"
    ),

  createReminder: (body: Record<string, any>) =>
    fetchJson<{ reminder: ReminderItem }>("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  syncAuditReminders: (auditId: string) =>
    fetchJson<{ synced_count: number; reminders: ReminderItem[] }>(`/api/reminders/sync/${auditId}`, {
      method: "POST",
    }),

  toggleReminder: (id: string, active: boolean) =>
    fetchJson<{ reminder: ReminderItem }>(`/api/reminders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active }),
    }),

  deleteReminder: (id: string) =>
    fetchJson<{ deleted: boolean }>(`/api/reminders/${id}`, { method: "DELETE" }),

  logAdherence: (id: string, status: "TAKEN" | "SNOOZED" | "SKIPPED", note = "") =>
    fetchJson<{ logged: Record<string, any>; adherence: AdherenceSummary }>(`/api/reminders/${id}/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note }),
    }),

  searchKnowledge: (q: string) =>
    fetchJson<{
      query: string;
      brands: Array<Record<string, any>>;
      monographs: Array<Record<string, any>>;
      pricing: Array<Record<string, any>>;
    }>(`/api/knowledge/search?q=${encodeURIComponent(q)}`),

  authRegister: (body: { full_name: string; email: string; password: string; age_group?: string }) =>
    fetchJson<{ token: string; user: UserProfile }>("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  authLogin: (body: { email: string; password: string }) =>
    fetchJson<{ token: string; user: UserProfile }>("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  authOAuth: (body: { provider: "google" | "facebook" | "apple" | "guest"; full_name?: string; email?: string; age_group?: string }) =>
    fetchJson<{ token: string; user: UserProfile }>("/api/auth/oauth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  authMe: (token: string) =>
    fetchJson<{ user: UserProfile }>("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    }),

  authLogout: (token: string) =>
    fetchJson<{ ok: boolean }>("/api/auth/logout", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }),
};
