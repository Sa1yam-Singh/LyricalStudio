import "server-only";
import type { LyricsResult } from "@/lib/types";
import { cleanArtist, cleanTitle, findLyricsSafe } from "@/lib/lyrics/lrclib";
import { parseLrc } from "@/lib/lyrics/parse";

const UA = "LyricalStudio/0.1 (https://github.com/arijit-debug/LyricalStudio)";

/**
 * Lyrics, LRCLIB first:
 *   - LRCLIB (https://lrclib.net) is the main source: community-timed, line-synced.
 *   - Word-by-word timing comes from Lastwave Lyrics (https://clashgram.org) first, then
 *     lrcmux (https://lrcmux.dev). Either is used only when its line timing agrees with
 *     LRCLIB's (or LRCLIB has no synced lyrics to check against). Their line-only results
 *     are never used: they can be badly off (e.g. merged lines, a different recording).
 * Sources with no timing at all (guessed timing) aren't used.
 */
export async function findLyricsAnySource(opts: {
  title: string;
  artist: string;
  album?: string;
  duration?: number;
}): Promise<{ lyrics: LyricsResult | null; unavailable: boolean }> {
  const [lrclib, lastwave, lrcmux] = await Promise.all([
    findLyricsSafe(opts),
    lastwaveWordSynced(opts).catch((e: unknown) => {
      // timeouts and network errors (logged so blocks from the hosting network show up)
      console.warn(`[lyrics] Lastwave request failed: ${e instanceof Error ? e.name : String(e)}`);
      return null;
    }),
    lrcmuxWordSynced(opts).catch(() => null),
  ]);
  const lrclibSynced = lrclib.lyrics?.synced ? lrclib.lyrics : null;

  for (const words of [lastwave, lrcmux]) {
    if (words && (!lrclibSynced || timingAgrees(words.raw, lrclibSynced.raw))) {
      return { lyrics: words, unavailable: false };
    }
  }
  if (lrclib.lyrics) return { lyrics: lrclib.lyrics, unavailable: false };
  return { lyrics: null, unavailable: lrclib.unavailable };
}

/**
 * Do two LRC files time the same lines the same way? Every LRCLIB line must have an
 * lrcmux line starting within 1.5 s, the first lines within 2 s, and the line counts close.
 */
export function timingAgrees(candidate: string, reference: string): boolean {
  const a = parseLrc(candidate).filter((l) => l.text).map((l) => l.start);
  const b = parseLrc(reference).filter((l) => l.text).map((l) => l.start);
  if (!a.length || !b.length) return false;
  if (Math.abs(a.length - b.length) > Math.max(2, b.length * 0.2)) return false;
  if (Math.abs(a[0] - b[0]) > 2) return false;
  const matched = b.filter((t) => a.some((s) => Math.abs(s - t) <= 1.5)).length;
  return matched / b.length >= 0.85;
}

type LastwaveWord = { text: string; start: number; end?: number };
type LastwaveLine = { start: number; end?: number; text: string; isBg?: boolean; words?: LastwaveWord[] };
type LastwaveResponse = { durationMs?: number; syncType?: "word" | "line"; lines?: LastwaveLine[] };

/** ms → LRC "mm:ss.xx" */
function lrcTime(ms: number): string {
  const cs = Math.max(0, Math.round(ms / 10));
  const m = Math.floor(cs / 6000);
  const s = (cs % 6000) / 100;
  return `${String(m).padStart(2, "0")}:${s.toFixed(2).padStart(5, "0")}`;
}

/**
 * Lastwave Lyrics (https://clashgram.org, JSON with ms timings) as enhanced LRC; returns
 * lyrics only when they carry word-by-word timing for a recording of about the same length.
 * Background-vocal lines (isBg) are dropped: they overlap the main lines, and the stage
 * shows one line at a time.
 */
async function lastwaveWordSynced(opts: { title: string; artist: string; album?: string; duration?: number }): Promise<LyricsResult | null> {
  const q = new URLSearchParams({ artist: cleanArtist(opts.artist), title: cleanTitle(opts.title) });
  if (opts.album) q.set("album", opts.album);
  if (opts.duration) q.set("duration", String(Math.round(opts.duration)));
  const res = await fetch(`https://clashgram.org/v1/lyrics?${q}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    // 404 = not in the catalog; anything else (403 block, Cloudflare challenge, 429) is logged
    if (res.status !== 404) {
      const h = res.headers;
      console.warn(
        `[lyrics] Lastwave ${res.status}` +
          ` cf-mitigated=${h.get("cf-mitigated") ?? "-"} retry-after=${h.get("retry-after") ?? "-"} type=${h.get("content-type") ?? "-"}`,
      );
    }
    return null;
  }
  const data = (await res.json()) as LastwaveResponse;
  if (data.syncType !== "word" || !Array.isArray(data.lines)) return null;
  // a different recording (radio edit, live, short version) times the lines differently
  if (opts.duration && data.durationMs && Math.abs(data.durationMs / 1000 - opts.duration) > 10) return null;

  const rows: string[] = [];
  let multiWord = 0;
  for (const line of data.lines) {
    if (line.isBg || typeof line.start !== "number" || !line.text?.trim()) continue;
    const words = (line.words ?? []).filter((w) => typeof w.start === "number" && w.text);
    if (words.length > 1) multiWord++;
    const body = words.length ? words.map((w) => `<${lrcTime(w.start)}>${w.text}`).join("") : line.text;
    rows.push(`[${lrcTime(line.start)}]${body}`);
  }
  // "word" sync with one timed chunk per line is really line timing: leave it to lrcmux/LRCLIB
  if (!rows.length || multiWord < rows.length / 2) return null;
  return { source: "lastwave", synced: true, wordSynced: true, raw: rows.join("\n"), instrumental: false, credit: "Lastwave Lyrics" };
}

/** lrcmux as enhanced LRC; returns lyrics only when they carry word-by-word timing. */
async function lrcmuxWordSynced(opts: { title: string; artist: string; album?: string; duration?: number }): Promise<LyricsResult | null> {
  const q = new URLSearchParams({ artist: cleanArtist(opts.artist), title: cleanTitle(opts.title), format: "lrc" });
  if (opts.album) q.set("album", opts.album);
  if (opts.duration) q.set("duration", String(Math.round(opts.duration)));
  const res = await fetch(`https://api.lrcmux.dev/get?${q}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const text = (await res.text()).trim();
  const wordTimed = res.headers.get("x-sync-level") === "word" || /<\d+:\d+(?:\.\d+)?>/.test(text);
  if (!text || !wordTimed || !/^\[\d+:\d+(?:\.\d+)?\]/m.test(text)) return null;
  const provider = res.headers.get("x-source");
  const credit = provider ? `${provider[0].toUpperCase()}${provider.slice(1)} via lrcmux` : "lrcmux";
  return { source: "lrcmux", synced: true, wordSynced: true, raw: text, instrumental: false, credit };
}
