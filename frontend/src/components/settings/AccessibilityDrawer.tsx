import { Eye, Layout, RotateCcw, Sliders, Type, Volume2, X } from "lucide-react";
import { useAccessibility } from "../../context/AccessibilityContext";
import type { CvdTheme, TextScale } from "../../lib/api";

interface AccessibilityDrawerProps {
  open: boolean;
  onClose: () => void;
}

const THEME_OPTIONS: Array<{ id: CvdTheme; name: string; desc: string; swatches: string[] }> = [
  { id: "luminous", name: "Luminous Healthcare (Default)", desc: "Soft mist periwinkle & crisp white cards", swatches: ["#DCE4F6", "#2563EB", "#047857", "#BE123C"] },
  { id: "deuteranopia", name: "Red-Green Safe (Protanopia / Deuteranopia)", desc: "Okabe-Ito Blue, Warm Amber & Plum — zero red/green overlap", swatches: ["#DDE7F6", "#0072B2", "#E69F00", "#8C1C5A"] },
  { id: "tritanopia", name: "Blue-Yellow Safe (Tritanopia)", desc: "High-separation Crimson, Deep Teal & Charcoal", swatches: ["#F3ECEE", "#0D7A72", "#B91C1C", "#9D174D"] },
  { id: "high-contrast-light", name: "Ultra High-Contrast Light (WCAG AAA)", desc: "Pure white canvas with bold black borders for low vision", swatches: ["#FFFFFF", "#000000", "#0039A6", "#990000"] },
  { id: "high-contrast-dark", name: "Calm Clinical Dark", desc: "Low-glare deep navy for night reading", swatches: ["#0B1120", "#60A5FA", "#34D399", "#FB7185"] },
];

export function AccessibilityDrawer({ open, onClose }: AccessibilityDrawerProps) {
  const { settings, updateSettings, resetSettings } = useAccessibility();
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-sm">
      <div className="w-full max-w-md h-full overflow-y-auto p-6 shadow-2xl flex flex-col gap-6" style={{ background: "var(--surface)", color: "var(--text-primary)" }} role="dialog" aria-label="Accessibility, Color Vision & Layout Settings">
        <div className="flex items-center justify-between border-b pb-4" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5" style={{ color: "var(--accent)" }} />
            <div>
              <h2 className="text-lg font-extrabold">Accessibility &amp; Display</h2>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>Color-vision safe palettes, 60+ text scale &amp; voice speed</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 rounded-full border" style={{ borderColor: "var(--border-subtle)" }}><X className="w-5 h-5" /></button>
        </div>

        <section>
          <div className="flex items-center gap-2 mb-3"><Eye className="w-4 h-4" style={{ color: "var(--accent)" }} /><h3 className="text-sm font-extrabold uppercase tracking-wider">Color Vision &amp; Theme Adjustment</h3></div>
          <div className="space-y-2.5">
            {THEME_OPTIONS.map((t) => {
              const selected = settings.theme === t.id;
              return (
                <button key={t.id} type="button" onClick={() => updateSettings({ theme: t.id })} className="w-full text-left p-3.5 rounded-2xl border-2 flex items-center justify-between gap-3" style={{ background: selected ? "var(--accent-soft)" : "var(--surface-muted)", borderColor: selected ? "var(--accent)" : "var(--border-subtle)" }}>
                  <div>
                    <div className="font-bold text-sm">{t.name}</div>
                    <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{t.desc}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">{t.swatches.map((hex) => <span key={hex} className="w-5 h-5 rounded-full border border-black/15" style={{ backgroundColor: hex }} />)}</div>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <div className="flex items-center gap-2 mb-3"><Layout className="w-4 h-4" style={{ color: "var(--accent)" }} /><h3 className="text-sm font-extrabold uppercase tracking-wider">Workspace Layout</h3></div>
          <div className="grid grid-cols-2 gap-2.5">
            {[{ id: "elder" as const, title: "Elder Guided (60+)", sub: "Simple, calm, big buttons" }, { id: "split" as const, title: "Split Agent Brain", sub: "Workspace + live graph" }].map((m) => (
              <button key={m.id} type="button" onClick={() => updateSettings({ layoutMode: m.id })} className="p-3 rounded-2xl border-2 text-left" style={{ background: settings.layoutMode === m.id ? "var(--accent-soft)" : "var(--surface-muted)", borderColor: settings.layoutMode === m.id ? "var(--accent)" : "var(--border-subtle)" }}>
                <div className="font-bold text-sm">{m.title}</div>
                <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{m.sub}</div>
              </button>
            ))}
          </div>
        </section>

        <section>
          <div className="flex items-center gap-2 mb-3"><Type className="w-4 h-4" style={{ color: "var(--accent)" }} /><h3 className="text-sm font-extrabold uppercase tracking-wider">Reading &amp; Text Size</h3></div>
          <div className="grid grid-cols-3 gap-2 mb-3">
            {([{ id: "normal", label: "Standard" }, { id: "large", label: "Large" }, { id: "elder", label: "60+ XL" }] as Array<{ id: TextScale; label: string }>).map((sc) => (
              <button key={sc.id} type="button" onClick={() => updateSettings({ textScale: sc.id })} className="py-2.5 px-3 rounded-xl border-2 font-bold text-sm" style={{ background: settings.textScale === sc.id ? "var(--accent)" : "var(--surface-muted)", color: settings.textScale === sc.id ? "#ffffff" : "var(--text-primary)", borderColor: settings.textScale === sc.id ? "var(--accent)" : "var(--border-subtle)" }}>
                {sc.label}
              </button>
            ))}
          </div>
          <label className="flex items-center justify-between p-3 rounded-2xl border cursor-pointer mb-2" style={{ borderColor: "var(--border-subtle)" }}>
            <div><div className="font-bold text-sm">Atkinson Hyperlegible Font</div><div className="text-xs" style={{ color: "var(--text-secondary)" }}>Distinct letter shapes designed for seniors</div></div>
            <input type="checkbox" checked={settings.legibleFont} onChange={(e) => updateSettings({ legibleFont: e.target.checked })} className="w-5 h-5 accent-blue-600" />
          </label>
          <label className="flex items-center justify-between p-3 rounded-2xl border cursor-pointer" style={{ borderColor: "var(--border-subtle)" }}>
            <div><div className="font-bold text-sm">Reduce Motion &amp; Animations</div><div className="text-xs" style={{ color: "var(--text-secondary)" }}>Pauses pulsing effects and animated graph dashes</div></div>
            <input type="checkbox" checked={settings.reducedMotion} onChange={(e) => updateSettings({ reducedMotion: e.target.checked })} className="w-5 h-5 accent-blue-600" />
          </label>
        </section>

        <section>
          <div className="flex items-center gap-2 mb-3"><Volume2 className="w-4 h-4" style={{ color: "var(--accent)" }} /><h3 className="text-sm font-extrabold uppercase tracking-wider">Talking AI Voice Controls</h3></div>
          <div className="p-3.5 rounded-2xl border space-y-3" style={{ borderColor: "var(--border-subtle)" }}>
            <div>
              <div className="flex justify-between text-xs font-bold mb-1"><span>Speaking Speed</span><span>{settings.voiceRate.toFixed(2)}×</span></div>
              <input type="range" min={0.75} max={1.2} step={0.05} value={settings.voiceRate} onChange={(e) => updateSettings({ voiceRate: parseFloat(e.target.value) })} className="w-full accent-blue-600" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Voice Language</span>
              <div className="flex gap-1.5">
                {(["en-IN", "hi-IN"] as const).map((lang) => (
                  <button key={lang} type="button" onClick={() => updateSettings({ language: lang })} className="px-3 py-1 rounded-full text-xs font-bold border" style={{ background: settings.language === lang ? "var(--accent)" : "var(--surface-muted)", color: settings.language === lang ? "#ffffff" : "var(--text-primary)", borderColor: "var(--border-subtle)" }}>
                    {lang === "en-IN" ? "English" : "Hindi"}
                  </button>
                ))}
              </div>
            </div>
            <label className="flex items-center justify-between cursor-pointer pt-1">
              <span className="text-sm font-bold">Auto-Speak AI Replies &amp; Alarms</span>
              <input type="checkbox" checked={settings.autoSpeak} onChange={(e) => updateSettings({ autoSpeak: e.target.checked })} className="w-5 h-5 accent-blue-600" />
            </label>
          </div>
        </section>

        <button type="button" onClick={resetSettings} className="mt-auto inline-flex items-center justify-center gap-2 py-3 rounded-2xl border font-bold text-sm" style={{ borderColor: "var(--border-subtle)" }}>
          <RotateCcw className="w-4 h-4" /> Reset Display Defaults
        </button>
      </div>
    </div>
  );
}
