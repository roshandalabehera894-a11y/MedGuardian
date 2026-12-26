import { useEffect, useState } from "react";
import { BookOpen, Search, Volume2 } from "lucide-react";
import { useAccessibility } from "../../context/AccessibilityContext";
import { api } from "../../lib/api";
import { speakAloud } from "../../lib/speech";

export function KnowledgeHub() {
  const { settings } = useAccessibility();
  const [query, setQuery] = useState("");
  const [data, setData] = useState<{ brands: Array<Record<string, any>>; monographs: Array<Record<string, any>>; pricing: Array<Record<string, any>> }>({ brands: [], monographs: [], pricing: [] });
  const [loading, setLoading] = useState(false);

  const runSearch = async (q: string) => {
    setLoading(true);
    try {
      const res = await api.searchKnowledge(q);
      setData({ brands: res.brands, monographs: res.monographs, pricing: res.pricing });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void runSearch(""); }, []);

  return (
    <div className="space-y-5">
      <div className="mg-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <BookOpen className="w-6 h-6" style={{ color: "var(--accent)" }} />
          <div>
            <h2 className="text-2xl font-extrabold">Medical &amp; Drug Knowledge Base</h2>
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Search verified drug monographs, safe adult &amp; senior 60+ daily doses, timing rules, and Jan Aushadhi reference prices.</p>
          </div>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); void runSearch(query); }} className="flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 opacity-50" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search e.g. Combiflam, Acetaminophen, Ibuprofen, Levothyroxine, Ecosprin, Metformin…" className="w-full pl-11 pr-4 py-3.5 rounded-2xl border text-sm font-medium" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }} />
          </div>
          <button type="submit" className="px-6 py-3.5 rounded-2xl font-extrabold text-sm" style={{ background: "var(--cta-dark)", color: "var(--cta-dark-text)" }}>{loading ? "Searching…" : "Search Database"}</button>
        </form>
        <div className="flex flex-wrap gap-2">
          {["Combiflam", "Acetaminophen", "Levothyroxine", "Clopidogrel", "Metformin", "Calcium"].map((chip) => (
            <button key={chip} type="button" onClick={() => { setQuery(chip); void runSearch(chip); }} className="px-3 py-1 rounded-full text-xs font-bold border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)", color: "var(--accent)" }}>{chip}</button>
          ))}
        </div>
      </div>

      {data.brands.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {data.brands.map((b) => (
            <div key={b.id} className="mg-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between"><span className="font-extrabold text-base">{b.brand_name}</span><span className="text-xs font-mono px-2 py-0.5 rounded-full" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}>RxCUI {b.rxcui}</span></div>
              <div className="text-xs font-bold" style={{ color: "var(--accent)" }}>{b.drug_class} • {b.total_strength_desc}</div>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>{b.notes}</p>
            </div>
          ))}
        </div>
      )}

      {data.monographs.length > 0 && (
        <div className="grid grid-cols-1 gap-4">
          {data.monographs.map((m) => (
            <div key={m.id} className="mg-card rounded-3xl p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><h4 className="text-lg font-extrabold">{m.generic_name}</h4><span className="text-xs font-bold" style={{ color: "var(--accent)" }}>{m.drug_class}</span></div>
                <button type="button" onClick={() => speakAloud(`${m.generic_name}. Standard dose: ${m.standard_adult_dose}. Timing: ${m.timing_food_rule}.`, settings.voiceRate, settings.language)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border" style={{ borderColor: "var(--border-subtle)" }}>
                  <Volume2 className="w-4 h-4" style={{ color: "var(--accent)" }} /> Listen
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                <div className="p-3 rounded-2xl border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                  <div className="text-xs font-extrabold uppercase mb-1" style={{ color: "var(--text-secondary)" }}>Standard Dose &amp; Daily Ceiling</div>
                  <p className="font-semibold">{m.standard_adult_dose}</p>
                  {m.max_daily_mg && <p className="text-xs mt-1" style={{ color: "var(--text-secondary)" }}>Adult Max: {m.max_daily_mg} mg/day • Senior 60+ Cap: {m.geriatric_max_daily_mg} mg/day</p>}
                </div>
                <div className="p-3 rounded-2xl border" style={{ background: "var(--surface-muted)", borderColor: "var(--border-subtle)" }}>
                  <div className="text-xs font-extrabold uppercase mb-1" style={{ color: "var(--text-secondary)" }}>Timing &amp; Food Guidance</div>
                  <p>{m.timing_food_rule}</p>
                </div>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}><strong style={{ color: "var(--text-primary)" }}>Senior 60+ Precautions:</strong> {m.geriatric_precautions}</p>
              {m.boxed_warning && <div className="p-3 rounded-2xl border text-xs font-bold" style={{ background: "var(--danger-bg)", color: "var(--danger-text)", borderColor: "var(--danger-border)" }}>{m.boxed_warning}</div>}
              <div className="text-[11px] font-semibold" style={{ color: "var(--accent)" }}>Reference: {m.source_citation}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
