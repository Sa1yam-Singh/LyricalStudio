/**
 * User-configurable settings and persistence for the Syntax Flow lyric template.
 * Stored locally in the browser (`ls:syntax-settings:v1`), matching the rest of
 * LyricalStudio's guest-only localStorage persistence model.
 */

export type SyntaxAnimationMode = "floating" | "wave" | "both" | "off";
export type SyntaxIntensity = "subtle" | "medium" | "intense";
export type SyntaxThemeId = "neon-matrix" | "cyberpunk" | "synthwave" | "warm-syntax" | "dynamic";
export type SyntaxLanguageId = "c" | "cpp" | "java" | "javascript" | "python" | "html" | "rust" | "go" | "ruby";
export type SyntaxFontWeight = 500 | 600 | 700 | 800;

export type SyntaxSettings = {
  mode: SyntaxAnimationMode;
  intensity: SyntaxIntensity;
  theme: SyntaxThemeId;
  language: SyntaxLanguageId;
  fontSize: number;
  fontWeight: SyntaxFontWeight;
  charSpacing: number;
  lineSpacing: number;
  glowIntensity: number;
  typingSpeed: number;
  scrollSpeed: number;
  waveAmplitude: number;
  floatingSpeed: number;
  motionBlur: number;
};

export const SYNTAX_SETTINGS_KEY = "ls:syntax-settings:v1";

export const DEFAULT_SYNTAX_SETTINGS: SyntaxSettings = {
  mode: "both",
  intensity: "intense",
  theme: "neon-matrix",
  language: "javascript",
  fontSize: 1.0,
  fontWeight: 700,
  charSpacing: 0.02,
  lineSpacing: 1.55,
  glowIntensity: 1.0,
  typingSpeed: 1.1,
  scrollSpeed: 1.0,
  waveAmplitude: 1.1,
  floatingSpeed: 1.0,
  motionBlur: 0.7,
};

export const INTENSITY_MULTIPLIERS: Record<
  SyntaxIntensity,
  { wave: number; float: number; speed: number; glow: number }
> = {
  subtle: { wave: 0.45, float: 0.45, speed: 0.8, glow: 0.6 },
  medium: { wave: 0.85, float: 0.85, speed: 1.0, glow: 0.9 },
  intense: { wave: 1.35, float: 1.3, speed: 1.2, glow: 1.25 },
};

const VALID_MODES = new Set<SyntaxAnimationMode>(["floating", "wave", "both", "off"]);
const VALID_INTENSITIES = new Set<SyntaxIntensity>(["subtle", "medium", "intense"]);
const VALID_THEMES = new Set<SyntaxThemeId>(["neon-matrix", "cyberpunk", "synthwave", "warm-syntax", "dynamic"]);
const VALID_LANGUAGES = new Set<SyntaxLanguageId>(["c", "cpp", "java", "javascript", "python", "html", "rust", "go", "ruby"]);
const VALID_WEIGHTS = new Set<SyntaxFontWeight>([500, 600, 700, 800]);

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
}

/** Validate and clamp arbitrary parsed JSON into safe SyntaxSettings. */
export function normalizeSyntaxSettings(raw: unknown): SyntaxSettings {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_SYNTAX_SETTINGS };
  const s = raw as Partial<SyntaxSettings>;
  return {
    mode: VALID_MODES.has(s.mode as SyntaxAnimationMode) ? (s.mode as SyntaxAnimationMode) : DEFAULT_SYNTAX_SETTINGS.mode,
    intensity: VALID_INTENSITIES.has(s.intensity as SyntaxIntensity)
      ? (s.intensity as SyntaxIntensity)
      : DEFAULT_SYNTAX_SETTINGS.intensity,
    theme: VALID_THEMES.has(s.theme as SyntaxThemeId) ? (s.theme as SyntaxThemeId) : DEFAULT_SYNTAX_SETTINGS.theme,
    language: VALID_LANGUAGES.has(s.language as SyntaxLanguageId)
      ? (s.language as SyntaxLanguageId)
      : DEFAULT_SYNTAX_SETTINGS.language,
    fontSize: clampNum(s.fontSize, 0.8, 1.45, DEFAULT_SYNTAX_SETTINGS.fontSize),
    fontWeight: VALID_WEIGHTS.has(s.fontWeight as SyntaxFontWeight)
      ? (s.fontWeight as SyntaxFontWeight)
      : DEFAULT_SYNTAX_SETTINGS.fontWeight,
    charSpacing: clampNum(s.charSpacing, -0.02, 0.12, DEFAULT_SYNTAX_SETTINGS.charSpacing),
    lineSpacing: clampNum(s.lineSpacing, 1.2, 2.2, DEFAULT_SYNTAX_SETTINGS.lineSpacing),
    glowIntensity: clampNum(s.glowIntensity, 0, 1.5, DEFAULT_SYNTAX_SETTINGS.glowIntensity),
    typingSpeed: clampNum(s.typingSpeed, 0.5, 2.0, DEFAULT_SYNTAX_SETTINGS.typingSpeed),
    scrollSpeed: clampNum(s.scrollSpeed, 0.5, 2.0, DEFAULT_SYNTAX_SETTINGS.scrollSpeed),
    waveAmplitude: clampNum(s.waveAmplitude, 0.2, 2.0, DEFAULT_SYNTAX_SETTINGS.waveAmplitude),
    floatingSpeed: clampNum(s.floatingSpeed, 0.5, 2.0, DEFAULT_SYNTAX_SETTINGS.floatingSpeed),
    motionBlur: clampNum(s.motionBlur, 0, 1.0, DEFAULT_SYNTAX_SETTINGS.motionBlur),
  };
}

export function readSyntaxSettings(): SyntaxSettings {
  if (typeof window === "undefined") return { ...DEFAULT_SYNTAX_SETTINGS };
  try {
    const raw = localStorage.getItem(SYNTAX_SETTINGS_KEY);
    return raw ? normalizeSyntaxSettings(JSON.parse(raw)) : { ...DEFAULT_SYNTAX_SETTINGS };
  } catch {
    return { ...DEFAULT_SYNTAX_SETTINGS };
  }
}

export function writeSyntaxSettings(settings: SyntaxSettings): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(SYNTAX_SETTINGS_KEY, JSON.stringify(normalizeSyntaxSettings(settings)));
  } catch {
    // storage full or restricted: best-effort persistence
  }
}
