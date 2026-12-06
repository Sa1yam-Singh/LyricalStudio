import type { LyricsResult } from "@/lib/types";

/**
 * Lyrics for recently played songs, kept in this browser so they still show when the
 * lyrics service (LRCLIB) is slow or down. Keeps the most recent 150 songs.
 */
// v2: lyrics saved before LRCLIB became the main source (and lrcmux had to agree with
// it) may have poor timing, so they're dropped and fetched again
// v3: Lastwave Lyrics added as a word-timing source; refetch so cached songs can pick it up
const PREFIX = "ls:lyrics:v3:";
const INDEX = `${PREFIX}index`;
/** older caches: [index key, entry prefix] */
const OLD_CACHES = [
  ["ls:lyrics:index", "ls:lyrics:"],
  ["ls:lyrics:v2:index", "ls:lyrics:v2:"],
] as const;
const MAX = 150;

/** Remove the old (v1, v2) lyrics caches once. */
function dropOldCache() {
  for (const [index, prefix] of OLD_CACHES) {
    const old = localStorage.getItem(index);
    if (old === null) continue;
    for (const k of JSON.parse(old) as string[]) localStorage.removeItem(`${prefix}${k}`);
    localStorage.removeItem(index);
  }
}

export function readCachedLyrics(key: string): LyricsResult | null {
  try {
    const raw = localStorage.getItem(`${PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as LyricsResult) : null;
  } catch {
    return null;
  }
}

export function writeCachedLyrics(key: string, lyrics: LyricsResult) {
  try {
    dropOldCache();
    const index = (JSON.parse(localStorage.getItem(INDEX) ?? "[]") as string[]).filter((k) => k !== key);
    index.unshift(key);
    for (const old of index.splice(MAX)) localStorage.removeItem(`${PREFIX}${old}`);
    localStorage.setItem(`${PREFIX}${key}`, JSON.stringify(lyrics));
    localStorage.setItem(INDEX, JSON.stringify(index));
  } catch {
    // storage full or unavailable: caching is best-effort
  }
}
