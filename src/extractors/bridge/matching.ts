import type { Track } from "discord-player";
import type { BridgeSearchOptions } from "../HybridYoutubeBridge.js";

export function extractBridgeOptions(track: Track): BridgeSearchOptions {
  const artist = cleanArtistName(track.author);
  const title = cleanTitle(track.cleanTitle || track.title);
  const duration = parseDuration(track.duration);

  return { artist, title, duration };
}

export function getBridgeStrategies(
  options: BridgeSearchOptions
): Array<{ query: string; mode: "strict" | "normal" | "loose" }> {
  const { artist, title } = options;

  return [
    { query: `${artist} - ${title}`, mode: "strict" },
    { query: `${artist} ${title} official audio topic`, mode: "strict" },
    { query: `${artist} ${title} official video`, mode: "strict" },
    { query: `${artist} ${title} audio`, mode: "normal" },
    { query: `${artist} ${title}`, mode: "normal" },
    { query: `${title} ${artist}`, mode: "loose" },
  ];
}

export function findBestMatch(
  spotifyOptions: BridgeSearchOptions,
  ytTracks: Track[],
  mode: "strict" | "normal" | "loose"
): { match: Track | null; score: number } {
  const { artist, title, duration } = spotifyOptions;

  if (!artist || !title) {
    return { match: null, score: 0 };
  }

  let bestScore = 0;
  let bestMatch: Track | null = null;

  const spotifyTitleNorm = normalize(title);
  const spotifyArtistNorm = normalize(artist);

  for (const ytTrack of ytTracks) {
    let score = 0;

    const ytTitle = normalize(ytTrack.title);
    const ytAuthor = normalize(ytTrack.author);
    const ytDuration = parseDuration(ytTrack.duration);

    if (ytTitle === spotifyTitleNorm) {
      score += 60;
    } else if (
      ytTitle.includes(spotifyTitleNorm) ||
      spotifyTitleNorm.includes(ytTitle)
    ) {
      score += 50; // Match parcial bom
    } else {
      const spotifyWords = spotifyTitleNorm
        .split(/\s+/)
        .filter((w) => w.length > 2);
      const ytWords = ytTitle.split(/\s+/);
      const commonWords = spotifyWords.filter((word) =>
        ytWords.some((yw) => yw.includes(word) || word.includes(yw))
      );

      if (commonWords.length > 0) {
        score += (commonWords.length / spotifyWords.length) * 30;
      }
    }

    if (
      ytAuthor.includes(spotifyArtistNorm) ||
      spotifyArtistNorm.includes(ytAuthor)
    ) {
      score += 30;
    } else {
      const artistWords = spotifyArtistNorm
        .split(/\s+/)
        .filter((w) => w.length > 2);
      const matchedArtistWords = artistWords.filter((word) =>
        ytAuthor.includes(word)
      );
      score += (matchedArtistWords.length / artistWords.length) * 20;
    }

    if (duration && ytDuration) {
      const durationDiff = Math.abs(duration - ytDuration);
      if (durationDiff <= 2) {
        score += 20;
      } else if (durationDiff <= 5) {
        score += 15;
      } else if (durationDiff <= 10) {
        score += 10;
      } else if (durationDiff <= 20) {
        score += 5;
      }
    }

    if (/\b(official|audio|video|topic|vevo)\b/i.test(ytTitle)) {
      score += 20;
    }
    if (
      /\b(topic|vevo|records|official|provided to youtube by)\b/i.test(
        ytAuthor + " " + ytTitle
      )
    ) {
      score += 30;
    }
    if (ytAuthor.endsWith('- topic') || ytAuthor.endsWith(' topic')) {
      score += 40;
    }
    if (/\b(cover|remix|live|acoustic|piano|guitar|karaoke|instrumental|mashup|slowed|reverb|sped up|nightcore)\b/i.test(ytTitle)) {
      score -= 65;
    }
    if (
      /\b(lyric|letra|version|versao|extended|radio edit)\b/i.test(ytTitle)
    ) {
      score -= 15;
    }
    if (/\b(reaction|review|tutorial|how to)\b/i.test(ytTitle)) {
      score -= 50;
    }
    if (mode === "strict") {
      if (score < 70) score = 0;
    } else if (mode === "loose") {
      score *= 0.9;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = ytTrack;
    }
  }

  return { match: bestMatch, score: bestScore };
}

function cleanArtistName(artist: string): string {
  return artist
    .split(/[,&]/)[0]
    .replace(/\bfeat\.?\b.*/i, "")
    .replace(/\bft\.?\b.*/i, "")
    .trim();
}

function cleanTitle(title: string): string {
  return title
    .replace(/\s*[\(\[].*?[\)\]]\s*/g, "")
    .replace(/\s*-\s*remaster(ed)?\s*/gi, "")
    .replace(/\s*-\s*(single|album|ep)\s*/gi, "")
    .replace(/\s*\|\s*.*$/g, "")
    .trim();
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parseDuration(duration: string | number | null | undefined): number | null {
  if (duration == null) return null;

  if (typeof duration === 'number') {
      // assume que já está em segundos se for < 1000*60*60*24, senão ms
      return duration > 24 * 3600 ? Math.round(duration / 1000) : Math.round(duration);
  }

  const hhmmss = duration.match(/(?:(\d+):)?(\d+):(\d+)/); // HH:MM:SS ou MM:SS
  if (hhmmss) {
      const hours = hhmmss[1] ? parseInt(hhmmss[1]) : 0;
      const minutes = parseInt(hhmmss[2]);
      const seconds = parseInt(hhmmss[3]);
      return hours * 3600 + minutes * 60 + seconds;
  }

  const mmss = duration.match(/(\d+):(\d+)/);
  if (mmss) {
      const minutes = parseInt(mmss[1]);
      const seconds = parseInt(mmss[2]);
      return minutes * 60 + seconds;
  }

  return null;
}
