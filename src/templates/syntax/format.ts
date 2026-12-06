import type { LyricLine, LyricWord } from "@/lib/types";
import { hashString } from "@/lib/theme/palette";
import { parseColor, rng } from "@/templates/shared";
import type { SyntaxThemePalette } from "./themes";

export type LineDecor = {
  openBracket: string;
  closeBracket: string;
  /** Decorative separator before a word index, if any (e.g. ".", "::", "·") */
  separators: Record<number, string>;
  /** Trailing punctuation at the end of the line (e.g. ";", ",") */
  trailing: string;
};

const BRACKET_PAIRS: readonly [string, string][] = [
  ["[", "]"],
  ["(", ")"],
  ["{", "}"],
  ["<", ">"],
  ["", ""],
];

const SEPARATORS = [".", "·", "::", "=>", "—"];
const TRAILERS = [";", ",", "", ";", ""];
const FUNCTION_WORDS = new Set([
  "a", "an", "the", "to", "of", "in", "on", "at", "by", "for", "and", "or", "but", "so",
  "is", "am", "are", "be", "was", "i", "me", "my", "we", "it", "you", "that", "this",
  "ka", "ki", "ke", "ko", "se", "hai", "ne", "na",
]);

/**
 * Purely presentational programming-editor punctuation for a lyric line.
 * Never alters `line.text` or `line.words[i].text`.
 */
export function buildLineDecor(line: LyricLine, lineIndex: number, songSeed: number): LineDecor {
  const lineSeed = (songSeed ^ hashString(line.text) ^ (lineIndex * 2654435761)) >>> 0;
  const r = rng(lineSeed);
  const [openBracket, closeBracket] = BRACKET_PAIRS[Math.floor(r() * BRACKET_PAIRS.length)];
  const trailing = openBracket ? TRAILERS[Math.floor(r() * TRAILERS.length)] : ";";
  const separators: Record<number, string> = {};

  if (line.words.length >= 3) {
    // Sprinkle 1-2 subtle syntax separators between words for editor cadence
    const stride = line.words.length >= 6 ? 3 : 2;
    for (let i = stride; i < line.words.length; i += stride) {
      if (r() < 0.65) {
        separators[i] = SEPARATORS[Math.floor(r() * SEPARATORS.length)];
      }
    }
  }

  return { openBracket, closeBracket, separators, trailing };
}

/**
 * Assign a syntax-highlight color to a word from the active theme.
 * Short connective words stay crisp white so main content words pop in yellow,
 * orange, pink, purple, and cyan.
 */
export function syntaxWordColor(
  word: LyricWord,
  wordIndex: number,
  lineSeed: number,
  theme: SyntaxThemePalette,
): string {
  if (word.backing) return theme.comment;
  const normalized = word.text.toLowerCase().replace(/[^\p{L}']/gu, "");
  if (word.emphasis) {
    // Emphasis words always get a vivid non-white token
    return theme.tokens[(lineSeed + wordIndex) % 5];
  }
  if (FUNCTION_WORDS.has(normalized) && ((lineSeed + wordIndex) & 1) === 0) {
    return theme.baseText;
  }
  const slot = (lineSeed ^ (wordIndex * 0x9e3779b1) ^ hashString(word.text)) >>> 0;
  // ~22% crisp white, ~78% colorful syntax tokens
  if (slot % 9 === 0 || slot % 9 === 4) return theme.baseText;
  return theme.tokens[slot % theme.tokens.length];
}

/**
 * Compute text-shadow glow in JS (never CSS color-mix) scaled by glowIntensity
 * and whether the word is the currently sung active word.
 */
export function syntaxWordShadow(color: string, glowIntensity: number, isActiveWord: boolean, isRevealed: boolean): string {
  const depth = "0 2px 10px rgba(0, 0, 0, 0.72)";
  if (glowIntensity <= 0.01 || !isRevealed) return depth;
  const [r, g, b] = parseColor(color);
  const strength = Math.min(1.6, glowIntensity * (isActiveWord ? 1.25 : 0.45));
  const innerAlpha = Math.min(0.95, 0.42 * strength);
  const outerAlpha = Math.min(0.65, 0.24 * strength);
  if (isActiveWord) {
    return `${depth}, 0 0 12px rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${innerAlpha.toFixed(2)}), 0 0 28px rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${outerAlpha.toFixed(2)})`;
  }
  return `${depth}, 0 0 10px rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${outerAlpha.toFixed(2)})`;
}

/** Soft token backdrop for the word currently being sung. */
export function syntaxWordHighlight(color: string): string {
  const [r, g, b] = parseColor(color);
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, 0.24)`;
}

/** Sanitize track title/artist into a clean IDE tab filename (visual only). */
export function formatTabFilename(title: string, artist: string): string {
  const clean = `${artist}_${title}`
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 36);
  return `${clean || "track"}.lyrics`;
}
