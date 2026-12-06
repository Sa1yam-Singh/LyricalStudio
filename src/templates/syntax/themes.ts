import type { Palette } from "@/lib/theme/palette";
import { parseColor, pastel, vivid } from "@/templates/shared";
import type { SyntaxThemeId } from "./settings";

export type SyntaxThemePalette = {
  id: SyntaxThemeId;
  name: string;
  editorBg: string;
  editorChromeBg: string;
  editorBorder: string;
  activeLineBg: string;
  activeLineBorder: string;
  gutterText: string;
  gutterActiveText: string;
  punctuation: string;
  comment: string;
  cursor: string;
  baseText: string;
  /** Yellow, orange, pink, purple, cyan, crisp accent syntax tokens */
  tokens: readonly [string, string, string, string, string, string];
};

export const SYNTAX_THEMES: Record<Exclude<SyntaxThemeId, "dynamic">, SyntaxThemePalette> = {
  "neon-matrix": {
    id: "neon-matrix",
    name: "Neon Matrix",
    editorBg: "rgba(7, 11, 16, 0.92)",
    editorChromeBg: "rgba(12, 18, 25, 0.95)",
    editorBorder: "rgba(56, 246, 255, 0.18)",
    activeLineBg: "rgba(24, 42, 54, 0.62)",
    activeLineBorder: "rgba(0, 255, 163, 0.45)",
    gutterText: "rgba(126, 152, 168, 0.42)",
    gutterActiveText: "#00ffa3",
    punctuation: "rgba(148, 179, 198, 0.62)",
    comment: "rgba(164, 188, 200, 0.56)",
    cursor: "#00ffa3",
    baseText: "#f4fbff",
    tokens: ["#ffe64d", "#ff9e44", "#ff4da6", "#c084fc", "#38f6ff", "#00ffa3"],
  },
  cyberpunk: {
    id: "cyberpunk",
    name: "Cyberpunk",
    editorBg: "rgba(9, 8, 21, 0.92)",
    editorChromeBg: "rgba(16, 13, 34, 0.95)",
    editorBorder: "rgba(255, 42, 133, 0.24)",
    activeLineBg: "rgba(44, 20, 62, 0.58)",
    activeLineBorder: "rgba(0, 240, 255, 0.52)",
    gutterText: "rgba(155, 146, 196, 0.42)",
    gutterActiveText: "#00f0ff",
    punctuation: "rgba(182, 166, 224, 0.65)",
    comment: "rgba(184, 175, 214, 0.55)",
    cursor: "#ff2a85",
    baseText: "#f8f7ff",
    tokens: ["#fcee0a", "#ff8c24", "#ff2a85", "#b86bff", "#00f0ff", "#ffffff"],
  },
  synthwave: {
    id: "synthwave",
    name: "Synthwave",
    editorBg: "rgba(14, 8, 24, 0.92)",
    editorChromeBg: "rgba(24, 14, 40, 0.95)",
    editorBorder: "rgba(255, 126, 219, 0.22)",
    activeLineBg: "rgba(56, 24, 72, 0.56)",
    activeLineBorder: "rgba(255, 126, 219, 0.5)",
    gutterText: "rgba(188, 152, 208, 0.42)",
    gutterActiveText: "#ff7edb",
    punctuation: "rgba(202, 174, 222, 0.62)",
    comment: "rgba(196, 172, 212, 0.56)",
    cursor: "#36f9f6",
    baseText: "#fdf8ff",
    tokens: ["#fede5d", "#ff8b3d", "#ff7edb", "#c792ea", "#36f9f6", "#ffffff"],
  },
  "warm-syntax": {
    id: "warm-syntax",
    name: "Warm Syntax",
    editorBg: "rgba(16, 12, 11, 0.92)",
    editorChromeBg: "rgba(26, 20, 18, 0.95)",
    editorBorder: "rgba(255, 180, 84, 0.22)",
    activeLineBg: "rgba(56, 38, 26, 0.58)",
    activeLineBorder: "rgba(255, 180, 84, 0.5)",
    gutterText: "rgba(198, 170, 148, 0.42)",
    gutterActiveText: "#ffb454",
    punctuation: "rgba(214, 186, 162, 0.62)",
    comment: "rgba(204, 182, 166, 0.55)",
    cursor: "#ffb454",
    baseText: "#fffaf5",
    tokens: ["#ffd166", "#ff8c42", "#ff5d8f", "#c77dff", "#64dfdf", "#ffffff"],
  },
};

export const SYNTAX_THEME_OPTIONS: { id: SyntaxThemeId; name: string }[] = [
  { id: "neon-matrix", name: "Neon Matrix" },
  { id: "cyberpunk", name: "Cyberpunk" },
  { id: "synthwave", name: "Synthwave" },
  { id: "warm-syntax", name: "Warm Syntax" },
  { id: "dynamic", name: "Album Art" },
];

function rgbaString(color: string, alpha: number): string {
  const [r, g, b] = parseColor(color);
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${alpha})`;
}

/**
 * Resolve a Syntax Flow theme. "dynamic" derives a dark IDE surface and bright
 * syntax token palette directly from the current song's extracted album palette.
 */
export function resolveSyntaxTheme(themeId: SyntaxThemeId, albumPalette: Palette): SyntaxThemePalette {
  if (themeId !== "dynamic") return SYNTAX_THEMES[themeId];
  const a0 = vivid(albumPalette.accents[0], 0.72);
  const a1 = vivid(albumPalette.accents[1], 0.72);
  const a2 = vivid(albumPalette.accents[2], 0.72);
  const soft0 = pastel(albumPalette.accents[0], 0.8);
  const [br, bg, bb] = parseColor(albumPalette.base);
  return {
    id: "dynamic",
    name: "Album Art",
    editorBg: `rgba(${Math.max(6, Math.round(br * 0.45))}, ${Math.max(8, Math.round(bg * 0.45))}, ${Math.max(12, Math.round(bb * 0.5))}, 0.92)`,
    editorChromeBg: `rgba(${Math.max(10, Math.round(br * 0.7))}, ${Math.max(12, Math.round(bg * 0.7))}, ${Math.max(18, Math.round(bb * 0.75))}, 0.95)`,
    editorBorder: rgbaString(a0, 0.25),
    activeLineBg: rgbaString(a1, 0.16),
    activeLineBorder: rgbaString(a0, 0.55),
    gutterText: "rgba(186, 198, 212, 0.42)",
    gutterActiveText: a0,
    punctuation: rgbaString(soft0, 0.65),
    comment: "rgba(190, 200, 214, 0.56)",
    cursor: a0,
    baseText: "#ffffff",
    tokens: [a0, "#ffd166", a1, "#ff9e44", a2, "#64d2ff"],
  };
}
