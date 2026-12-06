"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  DEFAULT_SYNTAX_SETTINGS,
  type SyntaxAnimationMode,
  type SyntaxFontWeight,
  type SyntaxIntensity,
  type SyntaxLanguageId,
  type SyntaxSettings,
  type SyntaxThemeId,
} from "@/templates/syntax/settings";
import { SYNTAX_THEMES, SYNTAX_THEME_OPTIONS } from "@/templates/syntax/themes";

type Props = {
  open: boolean;
  onClose: () => void;
  settings: SyntaxSettings;
  onChange: (next: SyntaxSettings) => void;
};

const MODE_OPTIONS: { id: SyntaxAnimationMode; label: string }[] = [
  { id: "both", label: "Both" },
  { id: "floating", label: "Floating" },
  { id: "wave", label: "Wave" },
  { id: "off", label: "Off" },
];

const INTENSITY_OPTIONS: { id: SyntaxIntensity; label: string }[] = [
  { id: "subtle", label: "Subtle" },
  { id: "medium", label: "Medium" },
  { id: "intense", label: "Intense" },
];

const WEIGHT_OPTIONS: SyntaxFontWeight[] = [500, 600, 700, 800];
const LANGUAGE_OPTIONS: { id: SyntaxLanguageId; name: string }[] = [
  { id: "c", name: "C" },
  { id: "cpp", name: "C++" },
  { id: "java", name: "Java" },
  { id: "javascript", name: "JavaScript" },
  { id: "python", name: "Python" },
  { id: "html", name: "HTML template" },
  { id: "rust", name: "Rust" },
  { id: "go", name: "Go" },
  { id: "ruby", name: "Ruby" },
];

/**
 * Floating Apple-glass customization panel for Syntax Flow animation modes,
 * themes, typography, and motion effects.
 */
export function SyntaxSettingsPopover({ open, onClose, settings, onChange }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"style" | "typography" | "effects">("style");

  // Keep the panel above the player tile. Its parent control bar has a lower
  // stacking context than the YouTube tile, so render it in the document body.
  useLayoutEffect(() => {
    if (!open) return;

    const tile = document.querySelector<HTMLElement>("[data-youtube-tile='true']");
    const updatePlacement = () => {
      const panel = panelRef.current;
      if (!panel) return;
      const tileRect = tile?.getBoundingClientRect();
      const footerTop = document.querySelector("footer")?.getBoundingClientRect().top ?? window.innerHeight;
      const top = 80;
      const availableWidth = tileRect ? tileRect.left - 32 : window.innerWidth - 32;
      const width = Math.max(160, Math.min(360, window.innerWidth - 32, availableWidth));
      const clearsVideoHorizontally = !tileRect || 16 + width + 12 <= tileRect.left;
      const bottomLimit = clearsVideoHorizontally ? footerTop : Math.min(footerTop, tileRect?.top ?? footerTop);
      const maxHeight = Math.max(120, Math.min(520, window.innerHeight - top - 16, bottomLimit - top - 12));
      panel.style.top = `${top}px`;
      panel.style.width = `${width}px`;
      panel.style.maxHeight = `${maxHeight}px`;
    };

    updatePlacement();
    window.addEventListener("resize", updatePlacement);
    const resizeObserver = tile ? new ResizeObserver(updatePlacement) : null;
    if (tile) resizeObserver?.observe(tile);
    const mutationObserver = tile ? new MutationObserver(updatePlacement) : null;
    if (tile) mutationObserver?.observe(tile, { attributes: true, attributeFilter: ["class", "style"] });

    return () => {
      window.removeEventListener("resize", updatePlacement);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!panelRef.current?.contains(target) && !target.closest('[data-syntax-trigger="true"]')) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open, onClose]);

  const update = <K extends keyof SyntaxSettings>(key: K, value: SyntaxSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          role="dialog"
          aria-label="Syntax Flow settings"
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.16 } }}
          transition={{ type: "spring", stiffness: 400, damping: 32 }}
          className="glass fixed left-4 z-[70] flex w-[min(360px,calc(100vw-32px))] flex-col overflow-hidden rounded-[24px] p-4 shadow-2xl"
          style={{
            top: 80,
            maxHeight: 520,
            transformOrigin: "top left",
            backgroundColor: "rgba(12, 14, 20, 0.96)",
            border: "1px solid rgba(255, 255, 255, 0.16)",
          }}
        >
          <div className="flex items-center justify-between pb-3">
            <div>
              <h3 className="text-[15px] font-bold tracking-tight">Syntax Flow</h3>
              <p className="text-[11px] text-secondary">Editor motion, theme &amp; typography</p>
            </div>
            <button
              type="button"
              onClick={() => onChange({ ...DEFAULT_SYNTAX_SETTINGS })}
              className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-secondary transition hover:bg-white/10 hover:text-foreground"
            >
              Reset
            </button>
          </div>

          {/* Section tabs keep the popover compact and scannable */}
          <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-white/5 p-1" role="tablist" aria-label="Settings sections">
            {(
              [
                ["style", "Motion & Theme"],
                ["typography", "Typography"],
                ["effects", "Effects"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
                  tab === id ? "bg-white/15 text-foreground shadow-sm" : "text-secondary hover:text-foreground"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-0.5">
            {tab === "style" && (
              <>
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-semibold tracking-wide text-secondary uppercase">Code Language</span>
                  <select
                    aria-label="Code language"
                    value={settings.language}
                    onChange={(event) => update("language", event.target.value as SyntaxLanguageId)}
                    className="w-full rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-[12px] font-semibold text-foreground outline-none focus-visible:border-white/40"
                  >
                    {LANGUAGE_OPTIONS.map((language) => (
                      <option key={language.id} value={language.id} className="bg-[#15171b] text-white">
                        {language.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold tracking-wide text-secondary uppercase">Animation Mode</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {MODE_OPTIONS.map((opt) => (
                      <PillButton
                        key={opt.id}
                        active={settings.mode === opt.id}
                        onClick={() => update("mode", opt.id)}
                      >
                        {opt.label}
                      </PillButton>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold tracking-wide text-secondary uppercase">Intensity</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {INTENSITY_OPTIONS.map((opt) => (
                      <PillButton
                        key={opt.id}
                        active={settings.intensity === opt.id}
                        onClick={() => update("intensity", opt.id)}
                      >
                        {opt.label}
                      </PillButton>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold tracking-wide text-secondary uppercase">Color Theme</span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {SYNTAX_THEME_OPTIONS.map((opt) => {
                      const active = settings.theme === opt.id;
                      const swatches =
                        opt.id === "dynamic"
                          ? ["var(--art-primary)", "var(--art-secondary)", "var(--art-tertiary)"]
                          : SYNTAX_THEMES[opt.id].tokens.slice(0, 4);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => update("theme", opt.id as SyntaxThemeId)}
                          className={`flex items-center justify-between rounded-xl px-3 py-2 text-left text-[12px] font-medium transition ${
                            active
                              ? "border border-white/30 bg-white/15 text-foreground"
                              : "border border-white/10 bg-white/[0.04] text-secondary hover:bg-white/10 hover:text-foreground"
                          }`}
                        >
                          <span>{opt.name}</span>
                          <span className="flex items-center gap-1" aria-hidden>
                            {swatches.map((c, idx) => (
                              <span
                                key={idx}
                                className="size-2.5 rounded-full"
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {tab === "typography" && (
              <div className="space-y-3.5">
                <SliderField
                  label="Font Size"
                  valueLabel={`${Math.round(settings.fontSize * 100)}%`}
                  min={0.8}
                  max={1.45}
                  step={0.05}
                  value={settings.fontSize}
                  onChange={(v) => update("fontSize", v)}
                />
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold tracking-wide text-secondary uppercase">Font Weight</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {WEIGHT_OPTIONS.map((w) => (
                      <PillButton key={w} active={settings.fontWeight === w} onClick={() => update("fontWeight", w)}>
                        {w}
                      </PillButton>
                    ))}
                  </div>
                </div>
                <SliderField
                  label="Character Spacing"
                  valueLabel={`${settings.charSpacing.toFixed(2)}em`}
                  min={-0.02}
                  max={0.12}
                  step={0.01}
                  value={settings.charSpacing}
                  onChange={(v) => update("charSpacing", v)}
                />
                <SliderField
                  label="Line Spacing"
                  valueLabel={`${settings.lineSpacing.toFixed(2)}`}
                  min={1.2}
                  max={2.2}
                  step={0.05}
                  value={settings.lineSpacing}
                  onChange={(v) => update("lineSpacing", v)}
                />
              </div>
            )}

            {tab === "effects" && (
              <div className="space-y-3.5">
                <SliderField
                  label="Glow Intensity"
                  valueLabel={`${Math.round(settings.glowIntensity * 100)}%`}
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={settings.glowIntensity}
                  onChange={(v) => update("glowIntensity", v)}
                />
                <SliderField
                  label="Typing Speed"
                  valueLabel={`${settings.typingSpeed.toFixed(1)}x`}
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={settings.typingSpeed}
                  onChange={(v) => update("typingSpeed", v)}
                />
                <SliderField
                  label="Scroll Speed"
                  valueLabel={`${settings.scrollSpeed.toFixed(1)}x`}
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={settings.scrollSpeed}
                  onChange={(v) => update("scrollSpeed", v)}
                />
                <SliderField
                  label="Wave Amplitude"
                  valueLabel={`${settings.waveAmplitude.toFixed(1)}x`}
                  min={0.2}
                  max={2.0}
                  step={0.1}
                  value={settings.waveAmplitude}
                  onChange={(v) => update("waveAmplitude", v)}
                />
                <SliderField
                  label="Floating Speed"
                  valueLabel={`${settings.floatingSpeed.toFixed(1)}x`}
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  value={settings.floatingSpeed}
                  onChange={(v) => update("floatingSpeed", v)}
                />
                <SliderField
                  label="Motion Blur"
                  valueLabel={`${Math.round(settings.motionBlur * 100)}%`}
                  min={0}
                  max={1.0}
                  step={0.05}
                  value={settings.motionBlur}
                  onChange={(v) => update("motionBlur", v)}
                />
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

function PillButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl py-1.5 text-[12px] font-semibold transition ${
        active
          ? "bg-[var(--system-cyan)] text-black shadow-sm"
          : "border border-white/10 bg-white/5 text-secondary hover:bg-white/10 hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function SliderField({
  label,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block space-y-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="font-medium text-foreground/90">{label}</span>
        <span className="font-mono text-[11px] text-secondary tabular-nums">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="range"
        style={{ "--fill": `${pct}%` } as React.CSSProperties}
      />
    </label>
  );
}
