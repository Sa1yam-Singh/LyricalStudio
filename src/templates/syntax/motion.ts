import { rng } from "@/templates/shared";
import { INTENSITY_MULTIPLIERS, type SyntaxSettings } from "./settings";

export type MotionHandle = {
  cancel: () => void;
};

/**
 * Build compositor-only WAAPI keyframe loops for word-level Floating, Wave,
 * and Combined ("both") modes. Uses strictly 2D transform (`translate` + `rotate`)
 * and `opacity` — never CSS blur filters or JS per-frame loops.
 */
export function startWordAmbientMotion(
  el: HTMLElement,
  opts: {
    settings: SyntaxSettings;
    wordSeed: number;
    wordIndex: number;
    isActiveLine: boolean;
    reducedMotion: boolean;
    liteMode: boolean;
  },
): MotionHandle | null {
  const { settings, wordSeed, wordIndex, isActiveLine, reducedMotion, liteMode } = opts;
  if (reducedMotion || settings.mode === "off") return null;

  const mult = INTENSITY_MULTIPLIERS[settings.intensity];
  const r = rng(wordSeed);

  // Keep the currently sung line tighter and crystal clear while nearby lines float more freely
  const lineFactor = isActiveLine ? 0.55 : 1.0;
  const steps = liteMode ? 8 : 14;
  const keyframes: Keyframe[] = [];

  const doFloat = settings.mode === "floating" || settings.mode === "both";
  const doWave = settings.mode === "wave" || settings.mode === "both";

  // Seeded directional float vector per word (different words drift in different directions)
  const angle = r() * Math.PI * 2;
  const floatDist = (6 + r() * 8) * mult.float * lineFactor;
  const floatDx = Math.cos(angle) * floatDist;
  const floatDy = Math.sin(angle) * floatDist * 0.85;
  const floatRot = (r() - 0.5) * 3.2 * mult.float * (isActiveLine ? 0.45 : 1.0);
  // Subtle depth layering on inactive lines
  const depthMin = isActiveLine || !doFloat ? 1 : 0.82 + r() * 0.14;

  // Wave parameters
  const waveAmp = 5.5 * settings.waveAmplitude * mult.wave * lineFactor;
  const waveShiftX = 2.0 * settings.waveAmplitude * mult.wave * lineFactor;
  const wavePhase = wordIndex * 0.65;

  for (let s = 0; s <= steps; s++) {
    const u = s / steps;
    const rad = u * Math.PI * 2;
    let x = 0;
    let y = 0;
    let rot = 0;
    let scale = 1;
    let opacity = 1;

    if (doFloat) {
      // Smooth closed Lissajous orbit so loop wraps seamlessly at 0 and 1
      x += Math.sin(rad) * floatDx;
      y += Math.sin(rad + Math.PI * 0.35) * floatDy;
      rot += Math.sin(rad) * floatRot;
      if (!isActiveLine) {
        const depthT = (Math.sin(rad) + 1) * 0.5;
        scale = 0.97 + depthT * 0.04;
        opacity = depthMin + depthT * (1 - depthMin);
      }
    }

    if (doWave) {
      y += Math.sin(rad + wavePhase) * waveAmp;
      x += Math.cos(rad + wavePhase) * waveShiftX;
      rot += Math.cos(rad + wavePhase) * 0.9 * mult.wave * (isActiveLine ? 0.5 : 1.0);
    }

    const frame: Keyframe = {
      offset: u,
      transform: `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(3)})`,
    };
    if (opacity !== 1) frame.opacity = opacity.toFixed(3);
    keyframes.push(frame);
  }

  const basePeriod =
    settings.mode === "wave"
      ? 2400 / Math.max(0.4, settings.floatingSpeed * mult.speed)
      : settings.mode === "floating"
        ? (3600 + r() * 1400) / Math.max(0.4, settings.floatingSpeed * mult.speed)
        : (2800 + r() * 900) / Math.max(0.4, settings.floatingSpeed * mult.speed);

  const duration = Math.max(900, Math.round(basePeriod));
  const negativeDelay = -Math.round((wordIndex * 180 + r() * 600) % duration);

  const anim = el.animate(keyframes, {
    duration,
    delay: negativeDelay,
    iterations: Infinity,
    easing: "linear",
  });

  return {
    cancel: () => anim.cancel(),
  };
}

/**
 * Character-level continuous wave for active-line graphemes in Wave & Combined modes.
 * Split via `splitLetters()` so Indic/Japanese clusters never break.
 */
export function startCharWaveMotion(
  el: HTMLElement,
  opts: {
    settings: SyntaxSettings;
    charIndex: number;
    reducedMotion: boolean;
    liteMode: boolean;
  },
): MotionHandle | null {
  const { settings, charIndex, reducedMotion, liteMode } = opts;
  if (reducedMotion || liteMode) return null;
  if (settings.mode !== "wave" && settings.mode !== "both") return null;

  const mult = INTENSITY_MULTIPLIERS[settings.intensity];
  const amp = 3.2 * settings.waveAmplitude * mult.wave * (settings.mode === "both" ? 0.95 : 1.0);
  const period = Math.max(900, Math.round(1800 / Math.max(0.4, settings.floatingSpeed * mult.speed)));
  const delay = -Math.round((charIndex * 95) % period);

  const keyframes: Keyframe[] = [
    { offset: 0, transform: "translate(0px, 0px)" },
    { offset: 0.25, transform: `translate(0px, ${(-amp).toFixed(2)}px)` },
    { offset: 0.5, transform: "translate(0px, 0px)" },
    { offset: 0.75, transform: `translate(0px, ${amp.toFixed(2)}px)` },
    { offset: 1, transform: "translate(0px, 0px)" },
  ];

  const anim = el.animate(keyframes, {
    duration: period,
    delay,
    iterations: Infinity,
    easing: "ease-in-out",
  });

  return {
    cancel: () => anim.cancel(),
  };
}
