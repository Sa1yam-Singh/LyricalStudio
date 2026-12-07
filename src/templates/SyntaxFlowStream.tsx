"use client";

import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useReducedMotionConfig } from "motion/react";
import type { LyricLine, Track } from "@/lib/types";
import type { LyricsStatus } from "@/lib/lyrics/useTrackData";
import { hashString, type Palette } from "@/lib/theme/palette";
import { useLiteMode } from "@/lib/perf/useLiteMode";
import { langAttr } from "./shared";
import { SYNTAX_FONT_FAMILY } from "./SyntaxFlow";
import { buildLineDecor, formatTabFilename } from "./syntax/format";
import type { SyntaxLanguageId, SyntaxSettings } from "./syntax/settings";
import { SyntaxWord } from "./syntax/SyntaxWord";
import { resolveSyntaxTheme, type SyntaxThemePalette } from "./syntax/themes";
import { animateTo, resolveTiming } from "./waapi";

type StreamProps = {
  track: Track;
  lines: LyricLine[];
  current: number;
  mode: "intro" | "line" | "gap" | "outro";
  revealed: number;
  palette: Palette;
  seed: number;
  status: LyricsStatus;
  settings: SyntaxSettings;
  onSeek?: (seconds: number) => void;
  onOpenSettings?: () => void;
};

type CodePart = string | { timestamp: true };
const HISTORY_LINES = 3;

type CodeFrame = {
  header: CodePart[][];
  lyricPrefix: string;
  lyricSuffix: string;
  closing: string[];
  waiting: string[];
};

function codeFrame(language: SyntaxLanguageId, lineIndex: number): CodeFrame {
  const n = lineIndex + 1;
  const i = lineIndex;
  const at = { timestamp: true } as const;
  const meta = (comment: string, end = ""): CodePart[] => [`${comment} line ${n} @ `, at, end];
  const choose = (forms: CodeFrame[]) => forms[lineIndex % forms.length];

  switch (language) {
    case "c":
      return choose([
        { header: [meta("//"), [`printf("`]], lyricPrefix: "", lyricSuffix: `\\n");`, closing: [], waiting: ["// waiting for the next timed line"] },
        { header: [meta("//"), [`char line_${n}[] = "`]], lyricPrefix: "", lyricSuffix: `";`, closing: [`puts(line_${n});`], waiting: ["// wait_for_next_beat();"] },
        { header: [meta("//"), [`void sing_${n}(void) {`]], lyricPrefix: `    printf("`, lyricSuffix: `");`, closing: ["}"], waiting: ["// return when the beat arrives"] },
        { header: [meta("//"), [`if (playback_time >= line_start[${i}]) {`]], lyricPrefix: `    puts("`, lyricSuffix: `");`, closing: ["}"], waiting: ["// else: wait_for_next_beat();"] },
        { header: [meta("//"), [`for (size_t word = 0; word < lyric_word_count[${i}]; ++word) {`]], lyricPrefix: `    printf("`, lyricSuffix: `");`, closing: ["}"], waiting: ["// next beat"] },
      ]);
    case "cpp":
      return choose([
        { header: [meta("//"), [`std::cout << "`]], lyricPrefix: "", lyricSuffix: `" << '\\n';`, closing: [], waiting: ["// wait_for_next_beat();"] },
        { header: [meta("//"), [`const std::string line_${n} = "`]], lyricPrefix: "", lyricSuffix: `";`, closing: [`std::cout << line_${n} << '\\n';`], waiting: ["// next beat"] },
        { header: [meta("//"), [`auto sing_${n} = [] {`]], lyricPrefix: `    return std::string("`, lyricSuffix: `");`, closing: ["};", `std::cout << sing_${n}() << '\\n';`], waiting: ["// next beat"] },
        { header: [meta("//"), [`if (playbackTime >= starts[${i}]) {`]], lyricPrefix: `    std::cout << "`, lyricSuffix: `\\n";`, closing: ["}"], waiting: ["// else: waitForNextBeat();"] },
        { header: [meta("//"), [`for (const auto& word : lyrics[${i}]) {`]], lyricPrefix: `    std::cout << "`, lyricSuffix: `";`, closing: ["}"], waiting: ["// next beat"] },
      ]);
    case "java":
      return choose([
        { header: [meta("//"), [`System.out.println("`]], lyricPrefix: "", lyricSuffix: `");`, closing: [], waiting: ["// waitForNextBeat();"] },
        { header: [meta("//"), [`String line${n} = "`]], lyricPrefix: "", lyricSuffix: `";`, closing: [`System.out.println(line${n});`], waiting: ["// next beat"] },
        { header: [meta("//"), [`String verse${n}() {`]], lyricPrefix: `    return "`, lyricSuffix: `";`, closing: ["}"], waiting: ["// next beat"] },
        { header: [meta("//"), [`if (playbackTime >= starts[${i}]) {`]], lyricPrefix: `    System.out.println("`, lyricSuffix: `");`, closing: ["}"], waiting: ["// else: waitForNextBeat();"] },
        { header: [meta("//"), [`for (String word : lyrics[${i}]) {`]], lyricPrefix: `    System.out.print("`, lyricSuffix: `");`, closing: ["}"], waiting: ["// next beat"] },
      ]);
    case "javascript":
      return choose([
        { header: [meta("//"), [`console.log("`]], lyricPrefix: "", lyricSuffix: `");`, closing: [], waiting: ["// await nextBeat()"] },
        { header: [meta("//"), [`const line${n} = "`]], lyricPrefix: "", lyricSuffix: `";`, closing: [`console.log(line${n});`], waiting: ["// next beat"] },
        { header: [meta("//"), [`function verse${n}() {`]], lyricPrefix: `  return "`, lyricSuffix: `";`, closing: ["}"], waiting: ["// next beat"] },
        { header: [meta("//"), [`if (playback.time >= starts[${i}]) {`]], lyricPrefix: `  render("`, lyricSuffix: `");`, closing: ["}"], waiting: ["} else {", "  await nextBeat();", "}"] },
        { header: [meta("//"), [`for (const word of lyrics[${i}]) {`]], lyricPrefix: `  print("`, lyricSuffix: `");`, closing: ["}"], waiting: ["// next beat"] },
        { header: [meta("//"), [`lyrics[${i}] = "`]], lyricPrefix: "", lyricSuffix: `";`, closing: [`playback.show(lyrics[${i}]);`], waiting: ["// next beat"] },
      ]);
    case "python":
      return choose([
        { header: [meta("#"), [`print("`]], lyricPrefix: "", lyricSuffix: `")`, closing: [], waiting: ["# await next_beat()"] },
        { header: [meta("#"), [`line_${n} = "`]], lyricPrefix: "", lyricSuffix: `"`, closing: [`print(line_${n})`], waiting: ["# next beat"] },
        { header: [meta("#"), [`def verse_${n}():`]], lyricPrefix: `    return "`, lyricSuffix: `"`, closing: [], waiting: ["# next beat"] },
        { header: [meta("#"), [`if playback_time >= starts[${i}]:`]], lyricPrefix: `    print("`, lyricSuffix: `")`, closing: [], waiting: ["else:", "    await next_beat()"] },
        { header: [meta("#"), [`for word in lyrics[${i}]:`]], lyricPrefix: `    print("`, lyricSuffix: `")`, closing: [], waiting: ["# next beat"] },
        { header: [meta("#"), [`lyrics[${i}] = "`]], lyricPrefix: "", lyricSuffix: `"`, closing: [`display(lyrics[${i}])`], waiting: ["# next beat"] },
      ]);
    case "html":
      return choose([
        { header: [meta("<!--", " -->"), [`<p data-line="${n}">`]], lyricPrefix: "", lyricSuffix: "</p>", closing: [], waiting: ["<!-- next beat -->"] },
        { header: [meta("<!--", " -->"), [`<strong class="lyric-${n}">`]], lyricPrefix: "", lyricSuffix: "</strong>", closing: [], waiting: ["<!-- next beat -->"] },
        { header: [meta("<!--", " -->"), [`<template id="verse-${n}">`]], lyricPrefix: "  <span>", lyricSuffix: "</span>", closing: ["</template>"], waiting: ["<!-- next beat -->"] },
        { header: [meta("<!--", " -->"), [`<p data-line="${n}" data-start="`, at, `">`]], lyricPrefix: "", lyricSuffix: "</p>", closing: [], waiting: ["<!-- render on the next beat -->"] },
      ]);
    case "rust":
      return choose([
        { header: [meta("//"), [`println!("`]], lyricPrefix: "", lyricSuffix: `");`, closing: [], waiting: ["// wait_for_next_beat().await"] },
        { header: [meta("//"), [`let line_${n} = "`]], lyricPrefix: "", lyricSuffix: `";`, closing: [`println!("{}", line_${n});`], waiting: ["// next beat"] },
        { header: [meta("//"), [`fn verse_${n}() -> &'static str {`]], lyricPrefix: `    "`, lyricSuffix: `"`, closing: ["}"], waiting: ["// next beat"] },
        { header: [meta("//"), [`if playback_time >= starts[${i}] {`]], lyricPrefix: `    println!("`, lyricSuffix: `");`, closing: ["}"], waiting: ["} else {", "    wait_for_next_beat().await;", "}"] },
        { header: [meta("//"), [`for word in lyrics[${i}].iter() {`]], lyricPrefix: `    print!("`, lyricSuffix: `");`, closing: ["}"], waiting: ["// next beat"] },
      ]);
    case "go":
      return choose([
        { header: [meta("//"), [`fmt.Println("`]], lyricPrefix: "", lyricSuffix: `")`, closing: [], waiting: ["// waitForNextBeat()"] },
        { header: [meta("//"), [`line${n} := "`]], lyricPrefix: "", lyricSuffix: `"`, closing: [`fmt.Println(line${n})`], waiting: ["// next beat"] },
        { header: [meta("//"), [`func verse${n}() string {`]], lyricPrefix: `  return "`, lyricSuffix: `"`, closing: ["}"], waiting: ["// next beat"] },
        { header: [meta("//"), [`if playbackTime >= starts[${i}] {`]], lyricPrefix: `  fmt.Println("`, lyricSuffix: `")`, closing: ["}"], waiting: ["} else {", "  waitForNextBeat()", "}"] },
        { header: [meta("//"), [`for _, word := range lyrics[${i}] {`]], lyricPrefix: `  fmt.Print("`, lyricSuffix: `")`, closing: ["}"], waiting: ["// next beat"] },
      ]);
    case "ruby":
      return choose([
        { header: [meta("#"), [`puts "`]], lyricPrefix: "", lyricSuffix: `"`, closing: [], waiting: ["# wait_for_next_beat"] },
        { header: [meta("#"), [`line_${n} = "`]], lyricPrefix: "", lyricSuffix: `"`, closing: [`puts line_${n}`], waiting: ["# next beat"] },
        { header: [meta("#"), [`def verse_${n}`]], lyricPrefix: `  "`, lyricSuffix: `"`, closing: ["end"], waiting: ["# next beat"] },
        { header: [meta("#"), [`if playback_time >= starts[${i}]`]], lyricPrefix: `  puts "`, lyricSuffix: `"`, closing: ["end"], waiting: ["else", "  wait_for_next_beat", "end"] },
        { header: [meta("#"), [`lyrics[${i}].each do |word|`]], lyricPrefix: `  print "`, lyricSuffix: `"`, closing: ["end"], waiting: ["# next beat"] },
      ]);
  }
}

function CodeLine({ parts, timestamp, theme }: { parts: CodePart[]; timestamp: string; theme: SyntaxThemePalette }) {
  const isMeta = parts.some((part) => typeof part !== "string");
  return (
    <>
      {parts.map((part, index) =>
        typeof part === "string" ? (
          <span key={index} style={{ color: isMeta ? theme.comment : theme.tokens[3] }}>{part}</span>
        ) : (
          <span key={index} style={{ color: theme.tokens[0] }}>{timestamp}</span>
        ),
      )}
    </>
  );
}

function codeTime(seconds: number) {
  const centiseconds = Math.floor((seconds % 1) * 100);
  const wholeSeconds = Math.floor(seconds);
  const minutes = Math.floor(wholeSeconds / 60);
  return `${String(minutes).padStart(2, "0")}:${String(wholeSeconds % 60).padStart(2, "0")}.${String(centiseconds).padStart(2, "0")}`;
}

const MODE_LABELS: Record<SyntaxSettings["mode"], string> = {
  both: "Floating + Wave",
  floating: "Floating",
  wave: "Wave",
  off: "Static IDE",
};

/**
 * Continuous IDE-style lyric visualizer for Syntax Flow.
 * Preserves exact lyric text and timestamps while wrapping lines in dark
 * programming-editor chrome, bordered active rows, colorful syntax tokens,
 * typing cursor, and smooth GPU-composited scrolling.
 */
export function SyntaxFlowStream({
  track,
  lines,
  current,
  mode,
  revealed,
  palette,
  seed,
  status,
  settings,
  onSeek,
  onOpenSettings,
}: StreamProps) {
  const reducedMotion = useReducedMotionConfig() ?? false;
  const liteMode = useLiteMode();
  const theme = useMemo(() => resolveSyntaxTheme(settings.theme, palette), [settings.theme, palette]);

  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<(HTMLDivElement | null)[]>([]);
  const mountedScrollRef = useRef(false);
  const [viewportWidth, setViewportWidth] = useState(0);

  const activeIdx = mode === "intro" ? 0 : Math.max(0, Math.min(lines.length - 1, current));

  // Track viewport resize so scroll centering stays exact across window sizes
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const measure = () => setViewportWidth(vp.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(vp);
    return () => ro.disconnect();
  }, []);

  // Center the active lyric line smoothly using a 2D compositor transform
  useLayoutEffect(() => {
    const vp = viewportRef.current;
    const tr = trackRef.current;
    const activeEl = lineRefs.current[activeIdx];
    if (!vp || !tr || !activeEl) return;

    const vpH = vp.clientHeight;
    const targetY = Math.round(vpH * 0.45 - (activeEl.offsetTop + activeEl.offsetHeight / 2));
    const scrollMs = Math.max(180, Math.round(460 / Math.max(0.5, settings.scrollSpeed)));

    const duration = !mountedScrollRef.current || reducedMotion ? 0 : scrollMs / 1000;
    animateTo(
      tr,
      { transform: `translate(0px, ${targetY}px)` },
      resolveTiming({ duration, ease: "easeOut" }),
    );
    mountedScrollRef.current = true;
  }, [activeIdx, lines.length, viewportWidth, settings.fontSize, settings.lineSpacing, settings.charSpacing, settings.scrollSpeed, reducedMotion, mode]);

  // Reset scroll snap flag when track changes
  useEffect(() => {
    mountedScrollRef.current = false;
  }, [track.videoId]);


  const basePx = Math.max(15, Math.min(28, (viewportWidth || 880) * 0.025)) * settings.fontSize;
  const filename = useMemo(() => formatTabFilename(track.title, track.artist), [track.title, track.artist]);
  const syncLabel = status === "unsynced" ? "ESTIMATED" : "SYNCED";

  return (
    <div
      className="relative flex h-full w-full flex-col overflow-hidden rounded-[22px] normal-case shadow-[0_24px_70px_rgba(0,0,0,0.6)]"
      style={{
        backgroundColor: theme.editorBg,
        border: `1px solid ${theme.editorBorder}`,
        fontFamily: SYNTAX_FONT_FAMILY,
      }}
      data-testid="syntax-flow-editor"
    >
      {/* IDE Window Chrome / Tab Bar */}
      <div
        className="relative flex shrink-0 items-center justify-between gap-3 px-4 py-2.5 text-[12px]"
        style={{
          backgroundColor: theme.editorChromeBg,
          borderBottom: `1px solid ${theme.editorBorder}`,
        }}
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex shrink-0 items-center gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-[#ff5f57]/85" />
            <span className="size-2.5 rounded-full bg-[#febc2e]/85" />
            <span className="size-2.5 rounded-full bg-[#28c840]/85" />
          </span>
          <div className="flex min-w-0 items-center gap-2 rounded-lg bg-white/5 px-2.5 py-1">
            <span className="text-[10px]" style={{ color: theme.gutterActiveText }} aria-hidden>
              ◈
            </span>
            <span className="truncate font-semibold" style={{ color: theme.baseText }}>
              {filename}
            </span>
          </div>
          <span className="hidden truncate text-[11px] sm:inline" style={{ color: theme.comment }}>
            {track.artist} — {track.title}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-[11px]">
          <span
            className="hidden rounded-md px-2 py-0.5 font-medium sm:inline"
            style={{
              backgroundColor: "rgba(255,255,255,0.05)",
              color: theme.comment,
            }}
          >
            {syncLabel}
          </span>
          {onOpenSettings ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="rounded-md px-2.5 py-0.5 font-semibold transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white/70"
              style={{
                backgroundColor: theme.activeLineBg,
                border: `1px solid ${theme.activeLineBorder}`,
                color: theme.gutterActiveText,
              }}
              title="Customize Syntax Flow animation and theme"
            >
              {MODE_LABELS[settings.mode]} · {theme.name}
            </button>
          ) : (
            <span
              className="rounded-md px-2.5 py-0.5 font-semibold"
              style={{
                backgroundColor: theme.activeLineBg,
                border: `1px solid ${theme.activeLineBorder}`,
                color: theme.gutterActiveText,
              }}
            >
              {MODE_LABELS[settings.mode]} · {theme.name}
            </span>
          )}
        </div>

      </div>

      {/* Scrolling Editor Buffer */}
      <div ref={viewportRef} className="relative min-h-0 flex-1 overflow-hidden px-2 sm:px-4">
        {/* Subtle top & bottom gradient masks inside the editor buffer */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-14"
          style={{
            background: `linear-gradient(to bottom, ${theme.editorBg}, rgba(0,0,0,0))`,
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-16"
          style={{
            background: `linear-gradient(to top, ${theme.editorBg}, rgba(0,0,0,0))`,
          }}
        />

        <div ref={trackRef} className="py-12">
          {mode === "intro" && (
            <div className="mb-3 flex items-center gap-4 px-3 py-1.5 text-[13px]" style={{ color: theme.comment }}>
              <span className="w-8 shrink-0 text-right opacity-50">00</span>
              <span>{"// ♪ intro — standby for first line…"}</span>
            </div>
          )}

          {lines.map((line, i) => {
            // Keep a few completed lines for editor-style scroll context, but
            // never mount lyrics that have not reached their playback time.
            if ((mode !== "line" && mode !== "gap") || i > activeIdx || i < activeIdx - HISTORY_LINES) return null;
            const isActive = mode === "line" && i === current;
            const isPast = !isActive;
            const isNear = isActive;

            return (
              <Fragment key={`${i}-${line.start}`}>
                <div
                  ref={(node) => {
                    lineRefs.current[i] = node;
                  }}
                >
                  <SyntaxLineRow
                    line={line}
                    lineIndex={i}
                    seed={seed}
                    isActive={isActive}
                    isNear={isNear}
                    isPast={isPast}
                    revealed={isActive ? revealed : line.words.length}
                    theme={theme}
                    settings={settings}
                    basePx={basePx}
                    reducedMotion={reducedMotion}
                    liteMode={liteMode}
                    onClick={onSeek ? () => onSeek(line.start) : undefined}
                  />
                </div>
              </Fragment>
            );
          })}

          {mode === "gap" && (
            <div className="my-2 flex items-center gap-4 px-3 py-2 text-[14px]" style={{ color: theme.comment }}>
              <span className="w-8 shrink-0 text-right text-[0.8em] select-none">·</span>
              <div className="min-w-0 flex-1 font-semibold">
                {codeFrame(settings.language, activeIdx).waiting.map((text, index) => (
                  <p key={`${index}-${text}`} className="text-[0.78em]" style={{ color: index === 0 ? theme.tokens[1] : theme.comment }}>
                    {text}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom IDE Status Bar */}
      <div
        className="flex shrink-0 items-center justify-between px-4 py-1.5 text-[11px]"
        style={{
          backgroundColor: theme.editorChromeBg,
          borderTop: `1px solid ${theme.editorBorder}`,
          color: theme.comment,
        }}
      >
        <div className="flex items-center gap-3">
          <span>
            Ln {Math.min(lines.length, activeIdx + 1)}/{lines.length}
          </span>
          <span className="hidden sm:inline">Intensity: {settings.intensity}</span>
        </div>
        <div className="flex items-center gap-3">
          {onSeek && <span className="hidden md:inline">Click the active line to seek</span>}
          <span style={{ color: theme.gutterActiveText }}>UTF-8 · LF</span>
        </div>
      </div>
    </div>
  );
}

type LineRowProps = {
  line: LyricLine;
  lineIndex: number;
  seed: number;
  isActive: boolean;
  isNear: boolean;
  isPast: boolean;
  revealed: number;
  theme: SyntaxThemePalette;
  settings: SyntaxSettings;
  basePx: number;
  reducedMotion: boolean;
  liteMode: boolean;
  onClick?: () => void;
};

const SyntaxLineRow = memo(function SyntaxLineRow({
  line,
  lineIndex,
  seed,
  isActive,
  isNear,
  isPast,
  revealed,
  theme,
  settings,
  basePx,
  reducedMotion,
  liteMode,
  onClick,
}: LineRowProps) {
  const lineSeed = (seed ^ hashString(line.text) ^ (lineIndex * 2654435761)) >>> 0;
  const decor = useMemo(() => buildLineDecor(line, lineIndex, seed), [line, lineIndex, seed]);
  const frame = codeFrame(settings.language, lineIndex);
  const activeWordIndex = Math.max(0, Math.min(line.words.length - 1, revealed - 1));
  const rowFontPx = isActive ? basePx * 1.08 : basePx * 0.94;

  return (
    <div
      data-line={isActive ? lineIndex : undefined}
      lang={langAttr(line.lang)}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `Seek to line ${lineIndex + 1}: ${line.text}` : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`group flex items-baseline gap-3 sm:gap-4 rounded-lg px-3 transition-[background-color,border-color] duration-200 ${
        onClick ? "cursor-pointer hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70" : ""
      } ${isActive ? "my-2 py-2" : "py-2"}`}
      style={{
        backgroundColor: isActive ? theme.activeLineBg : "transparent",
        borderTop: isActive ? `1px solid ${theme.activeLineBorder}` : "1px solid transparent",
        borderBottom: isActive ? `1px solid ${theme.activeLineBorder}` : "1px solid transparent",
        fontSize: `${rowFontPx}px`,
        fontWeight: settings.fontWeight,
        letterSpacing: `${settings.charSpacing}em`,
        lineHeight: settings.lineSpacing,
      }}
    >
      {/* Line number gutter */}
      <span
        aria-hidden
        className="flex w-8 shrink-0 items-center justify-end gap-1 text-[0.68em] tabular-nums select-none"
        style={{ color: isActive ? theme.gutterActiveText : theme.gutterText }}
      >
        {isActive && <span className="text-[0.85em]">▸</span>}
        <span>{String(lineIndex + 1).padStart(2, "0")}</span>
      </span>

      <div className="min-w-0 flex-1">
        {isActive && frame.header.map((parts, index) => (
          <p key={index} className={`whitespace-pre text-[0.72em] ${index > 0 ? "ml-5" : ""}`}>
            <CodeLine parts={parts} timestamp={codeTime(line.start)} theme={theme} />
          </p>
        ))}

        <div className={`flex flex-wrap items-baseline ${line.lang === "ja" ? "gap-x-[0.18em]" : "gap-x-[0.38em]"} gap-y-[0.16em] ${isActive ? "" : "ml-10"}`}>
          {isActive && frame.lyricPrefix && (
            <span aria-hidden className="whitespace-pre" style={{ color: theme.tokens[4] }}>{frame.lyricPrefix}</span>
          )}
          {decor.openBracket && (!isActive || revealed > 0) && (
            <span aria-hidden style={{ color: theme.punctuation, opacity: isActive ? 0.9 : 0.45 }}>
              {decor.openBracket}
            </span>
          )}

          {line.words.map((w, wi) => {
            const wordRevealed = isActive ? wi < revealed : isPast;
            const isCurrentWord = isActive && revealed > 0 && wi === activeWordIndex;
            const sep = decor.separators[wi];
            return (
              <Fragment key={wi}>
                {sep && (!isActive || wi < revealed) && (
                  <span aria-hidden style={{ color: theme.punctuation, opacity: isActive ? 0.78 : 0.35 }}>
                    {sep}
                  </span>
                )}
                <SyntaxWord
                  word={w}
                  wordIndex={wi}
                  lineSeed={lineSeed}
                  isLineActive={isActive}
                  isNearActive={isNear}
                  isPastLine={isPast}
                  isRevealed={wordRevealed}
                  isCurrentWord={isCurrentWord}
                  showCursorAfter={isCurrentWord}
                  theme={theme}
                  settings={settings}
                  reducedMotion={reducedMotion}
                  liteMode={liteMode}
                  measureFit={isActive}
                />
              </Fragment>
            );
          })}

          {isActive && frame.lyricSuffix && (
            <span aria-hidden className="whitespace-pre" style={{ color: theme.tokens[4] }}>{frame.lyricSuffix}</span>
          )}

          {decor.closeBracket && (!isActive || revealed >= line.words.length) && (
            <span aria-hidden style={{ color: theme.punctuation, opacity: isActive ? 0.9 : 0.45 }}>
              {decor.closeBracket}
            </span>
          )}
          {decor.trailing && (!isActive || revealed >= line.words.length) && (
            <span aria-hidden style={{ color: theme.punctuation, opacity: isActive ? 0.85 : 0.4 }}>
              {decor.trailing}
            </span>
          )}
        </div>

        {isActive && frame.closing.map((text, index) => (
          <p key={`${index}-${text}`} className={index === 0 ? "ml-5 mt-0.5 text-[0.72em]" : "text-[0.72em]"} style={{ color: theme.punctuation }}>
            {text}
          </p>
        ))}

        {/* Romanization / subtitle line rendered like a muted code comment */}
        {(isPast || (isActive && revealed >= line.words.length)) && line.sub && (
          <p className="mt-1.5 text-[0.58em] font-medium" style={{ color: theme.comment }}>
            {"// "}
            {line.sub}
          </p>
        )}
      </div>
    </div>
  );
});
