"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { LyricWord } from "@/lib/types";
import { splitLetters } from "@/templates/shared";
import { animateTo, poseTransform, resolveTiming, REST } from "@/templates/waapi";
import { syntaxWordColor, syntaxWordHighlight, syntaxWordShadow } from "./format";
import { startCharWaveMotion, startWordAmbientMotion } from "./motion";
import { INTENSITY_MULTIPLIERS, type SyntaxSettings } from "./settings";
import type { SyntaxThemePalette } from "./themes";

type SyntaxWordProps = {
  word: LyricWord;
  wordIndex: number;
  lineSeed: number;
  isLineActive: boolean;
  isNearActive: boolean;
  isPastLine: boolean;
  isRevealed: boolean;
  isCurrentWord: boolean;
  showCursorAfter?: boolean;
  theme: SyntaxThemePalette;
  settings: SyntaxSettings;
  reducedMotion: boolean;
  liteMode: boolean;
  measureFit?: boolean;
};

/**
 * Single syntax-highlighted lyric word.
 * Uses nested compositor-only layers:
 *   - outer `ambientRef`: continuous Floating / Wave / Both WAAPI loop
 *   - inner `revealRef` + trailing ghosts: typing reveal + motion blur trail
 */
export const SyntaxWord = memo(function SyntaxWord({
  word,
  wordIndex,
  lineSeed,
  isLineActive,
  isNearActive,
  isPastLine,
  isRevealed,
  isCurrentWord,
  showCursorAfter = false,
  theme,
  settings,
  reducedMotion,
  liteMode,
  measureFit = false,
}: SyntaxWordProps) {
  const ambientRef = useRef<HTMLSpanElement>(null);
  const revealRef = useRef<HTMLSpanElement>(null);
  const ghostARef = useRef<HTMLSpanElement>(null);
  const ghostBRef = useRef<HTMLSpanElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const wasRevealedRef = useRef(false);

  const mult = INTENSITY_MULTIPLIERS[settings.intensity];
  const color = syntaxWordColor(word, wordIndex, lineSeed, theme);
  const shadow = syntaxWordShadow(color, settings.glowIntensity * mult.glow, isCurrentWord, isRevealed);

  const letters = useMemo(
    () => (isCurrentWord && (settings.mode === "wave" || settings.mode === "both") ? splitLetters(word.text) : null),
    [isCurrentWord, settings.mode, word.text],
  );

  // Target visual opacity based on line & word state
  const targetOpacity = isLineActive ? (isRevealed ? 1 : 0) : isPastLine ? 0.42 : 0;

  // Set initial resting transform/opacity before paint so re-renders never jump
  useLayoutEffect(() => {
    const el = revealRef.current;
    if (!el) return;
    // Begin every newly mounted, already-timed word hidden so the first
    // on-time render can use the same arc entrance as subsequent words.
    el.style.opacity = String(isLineActive && isRevealed ? 0 : targetOpacity);
    el.style.transform = isCurrentWord && !reducedMotion ? "scale(1.04)" : "scale(1)";
    if (ghostARef.current) ghostARef.current.style.opacity = "0";
    if (ghostBRef.current) ghostBRef.current.style.opacity = "0";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Word typing/reveal transition + compositor motion-blur ghost trail
  useEffect(() => {
    const el = revealRef.current;
    if (!el) return;
    const prevRevealed = wasRevealedRef.current;
    wasRevealedRef.current = isRevealed;

    const targetScale = isCurrentWord && !reducedMotion ? 1.045 : 1;
    const targetTransform = poseTransform({ ...REST, scale: targetScale });

    if (reducedMotion) {
      animateTo(el, { transform: targetTransform, opacity: targetOpacity }, { easing: "linear", duration: 0, delay: 0 });
      return;
    }

    const revealMs = Math.max(110, Math.round(240 / Math.max(0.5, settings.typingSpeed)));
    if (isLineActive && isRevealed && !prevRevealed) {
      // Each word follows a small alternating arc, like a graph trace without
      // drawing a connecting line or exposing the next word early.
      const arcDirection = wordIndex % 2 === 0 ? -1 : 1;
      const fromTransform = poseTransform({
        ...REST,
        x: arcDirection * (0.28 + (wordIndex % 3) * 0.05),
        y: 0.28 + (wordIndex % 2) * 0.08,
        scaleX: 0.78,
        scaleY: 0.78,
        rotate: arcDirection * 10,
      });
      el.style.transform = fromTransform;
      el.style.opacity = "0";
      const timing = resolveTiming({ duration: revealMs / 1000, ease: [0.16, 1, 0.3, 1] });
      animateTo(el, { transform: targetTransform, opacity: targetOpacity }, timing);

      if (settings.motionBlur > 0.05 && !liteMode) {
        const peak = 0.34 * settings.motionBlur;
        [ghostARef.current, ghostBRef.current].forEach((ghost, idx) => {
          if (!ghost) return;
          ghost.getAnimations().forEach((a) => a.cancel());
          ghost.style.transform = fromTransform;
          animateTo(
            ghost,
            { transform: targetTransform, opacity: 0 },
            { ...timing, delay: idx === 0 ? 18 : 40 },
            [{ offset: 0.18, value: idx === 0 ? peak : peak * 0.55 }],
          );
        });
      }
    } else {
      const timing = resolveTiming({ duration: 0.22, ease: [0.22, 1, 0.36, 1] });
      animateTo(el, { transform: targetTransform, opacity: targetOpacity }, timing);
    }
  }, [isLineActive, isRevealed, isCurrentWord, wordIndex, targetOpacity, settings.typingSpeed, settings.motionBlur, reducedMotion, liteMode]);

  // Continuous Floating / Wave / Both ambient motion on the outer compositor layer
  useEffect(() => {
    const el = ambientRef.current;
    if (!el || !isNearActive) return;
    const wordSeed = (lineSeed ^ ((wordIndex + 1) * 0x85ebca6b)) >>> 0;
    const handle = startWordAmbientMotion(el, {
      settings,
      wordSeed,
      wordIndex,
      isActiveLine: isLineActive,
      reducedMotion,
      liteMode,
    });
    return () => {
      handle?.cancel();
      el.style.transform = "";
      el.style.opacity = "";
    };
  }, [isNearActive, isLineActive, lineSeed, wordIndex, settings, reducedMotion, liteMode]);

  // Character-level wave on the currently sung word in Wave / Both modes
  useEffect(() => {
    if (!letters || reducedMotion || liteMode) return;
    const handles: { cancel: () => void }[] = [];
    charRefs.current.forEach((charEl, ci) => {
      if (!charEl) return;
      const h = startCharWaveMotion(charEl, {
        settings,
        charIndex: wordIndex * 4 + ci,
        reducedMotion,
        liteMode,
      });
      if (h) handles.push(h);
    });
    return () => {
      handles.forEach((h) => h.cancel());
    };
  }, [letters, wordIndex, settings, reducedMotion, liteMode]);

  const showTrail = settings.motionBlur > 0.05 && !reducedMotion && !liteMode && isLineActive;

  return (
    <span
      ref={ambientRef}
      data-fit={measureFit ? "" : undefined}
      className="relative inline-flex items-baseline whitespace-nowrap"
      style={{
        fontStyle: word.backing ? "italic" : undefined,
      }}
    >
      {showTrail && (
        <>
          <span
            ref={ghostBRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 select-none"
            style={{ color, opacity: 0, textShadow: "none" }}
          >
            {word.text}
          </span>
          <span
            ref={ghostARef}
            aria-hidden
            className="pointer-events-none absolute inset-0 select-none"
            style={{ color, opacity: 0, textShadow: "none" }}
          >
            {word.text}
          </span>
        </>
      )}
      <span
        ref={revealRef}
        className="relative inline-block"
        style={{
          color,
          textShadow: shadow,
          backgroundColor: isCurrentWord && isRevealed ? syntaxWordHighlight(color) : "transparent",
          borderRadius: "0.18em",
          paddingInline: isCurrentWord && isRevealed ? "0.08em" : undefined,
        }}
      >
        {letters
          ? letters.map((ch, ci) => (
              <span
                key={ci}
                ref={(node) => {
                  charRefs.current[ci] = node;
                }}
                className="inline-block"
              >
                {ch}
              </span>
            ))
          : word.text}
      </span>
      {showCursorAfter && (
        <span
          aria-hidden
          className="sf-cursor ml-[0.12em] inline-block self-center rounded-[1px]"
          style={{
            width: "0.11em",
            height: "1.05em",
            backgroundColor: theme.cursor,
            boxShadow: `0 0 10px ${theme.cursor}`,
          }}
        />
      )}
    </span>
  );
});
