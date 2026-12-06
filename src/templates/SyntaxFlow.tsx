import { Fragment } from "react";
import { hashString } from "@/lib/theme/palette";
import { fitFontLen, visualLength, type TemplateProps } from "./shared";
import { buildLineDecor, syntaxWordColor, syntaxWordShadow } from "./syntax/format";
import { DEFAULT_SYNTAX_SETTINGS, type SyntaxSettings } from "./syntax/settings";
import { resolveSyntaxTheme } from "./syntax/themes";

/** System monospace stack with CJK & Devanagari fallbacks; no bundled SF Pro. */
export const SYNTAX_FONT_FAMILY =
  'ui-monospace, "SF Mono", "JetBrains Mono", "Cascadia Code", "Fira Code", Menlo, Consolas, var(--font-noto-jp), var(--font-noto-devanagari), monospace';

/**
 * Single-line renderer used by `TEMPLATES` and `/dev/fit` layout verification.
 * Continuous multi-line scrolling lives in `SyntaxFlowStream.tsx`.
 */
export function SyntaxFlow({
  line,
  revealed,
  palette,
  seed,
  settings = DEFAULT_SYNTAX_SETTINGS,
}: TemplateProps & { settings?: SyntaxSettings }) {
  const theme = resolveSyntaxTheme(settings.theme, palette);
  const lineSeed = (seed ^ hashString(line.text)) >>> 0;
  const decor = buildLineDecor(line, 0, seed);
  const total = line.words.reduce((acc, w) => acc + visualLength(w.text) + 0.5, 0) + 4;
  const rows = Math.min(3, Math.max(1, Math.ceil(total / 22)));
  const fontSize = fitFontLen(total / rows + 2, rows + 1, { widthVw: 78, maxVw: 5.5, heightVh: 52 });
  const activeIdx = Math.max(0, Math.min(line.words.length - 1, revealed - 1));

  return (
    <div
      className="flex w-[86cqw] max-w-[86cqw] items-baseline gap-3 rounded-xl px-4 py-3 normal-case"
      style={{
        backgroundColor: theme.editorBg,
        borderTop: `1px solid ${theme.activeLineBorder}`,
        borderBottom: `1px solid ${theme.activeLineBorder}`,
        borderLeft: `3px solid ${theme.gutterActiveText}`,
        fontFamily: SYNTAX_FONT_FAMILY,
        fontSize,
        fontWeight: settings.fontWeight,
        letterSpacing: `${settings.charSpacing}em`,
        lineHeight: settings.lineSpacing,
      }}
    >
      <span aria-hidden className="shrink-0 select-none text-[0.72em]" style={{ color: theme.gutterActiveText }}>
        01
      </span>
      <p className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-[0.35em] gap-y-[0.18em]">
        {decor.openBracket && (
          <span aria-hidden style={{ color: theme.punctuation }}>
            {decor.openBracket}
          </span>
        )}
        {line.words.map((word, index) => {
          const color = syntaxWordColor(word, index, lineSeed, theme);
          const sung = index < revealed;
          const isCurrent = revealed > 0 && index === activeIdx;
          return (
            <Fragment key={index}>
              {decor.separators[index] && (
                <span aria-hidden style={{ color: theme.punctuation }}>
                  {decor.separators[index]}
                </span>
              )}
              <span
                data-fit=""
                style={{
                  color: sung ? color : theme.comment,
                  textShadow: syntaxWordShadow(color, settings.glowIntensity, isCurrent, sung),
                  opacity: sung ? 1 : 0.28,
                }}
              >
                {word.text}
              </span>
            </Fragment>
          );
        })}
        {decor.closeBracket && (
          <span aria-hidden style={{ color: theme.punctuation }}>
            {decor.closeBracket}
          </span>
        )}
        {decor.trailing && (
          <span aria-hidden style={{ color: theme.punctuation }}>
            {decor.trailing}
          </span>
        )}
      </p>
    </div>
  );
}
