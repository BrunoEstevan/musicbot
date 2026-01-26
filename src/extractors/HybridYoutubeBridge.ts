import {
  BaseExtractor,
  ExtractorInfo,
  ExtractorSearchContext,
  Track,
  SearchQueryType,
  QueryType,
} from "discord-player";
import { SpotifyExtractor } from "@discord-player/extractor";
import { YoutubeSabrExtractor } from "discord-player-googlevideo";
import { YoutubeSmartExtractor } from "./YoutubeSmartExtractor.js";

export interface BridgeSearchOptions {
  artist?: string;
  title?: string;
  duration?: number | null;
}


export class HybridYoutubeBridge extends BaseExtractor {
  static override identifier = "com.musicbot.hybrid-youtube-bridge";

  private engines = QueryType.YOUTUBE || QueryType.YOUTUBE_VIDEO || QueryType.YOUTUBE_SEARCH;
  private spotifyExt!: SpotifyExtractor;
  private youtubeExt!: YoutubeSabrExtractor;
  private smartYoutubeExt?: YoutubeSmartExtractor;
  private bridgeCache = new Map<string, Track>();

  override async activate(): Promise<void> {
    const extractors = Array.from(this.context.store.values());

    this.spotifyExt = extractors.find(
      (ext) =>
        (ext as any).identifier === SpotifyExtractor.identifier ||
        ext.constructor.name === "SpotifyExtractor"
    ) as SpotifyExtractor | undefined as any;

    this.youtubeExt = extractors.find(
      (ext) =>
        (ext as any).identifier === YoutubeSabrExtractor.identifier ||
        ext.constructor.name === "YoutubeSabrExtractor"
    ) as YoutubeSabrExtractor | undefined as any;

    // Preferir o SmartExtractor para streaming (tem rotação de PoToken)
    this.smartYoutubeExt = extractors.find(
      (ext) =>
        (ext as any).identifier === (YoutubeSmartExtractor as any).identifier ||
        ext.constructor?.name === "YoutubeSmartExtractor"
    ) as YoutubeSmartExtractor | undefined;

    if (!this.spotifyExt) {
      throw new Error(
        "SpotifyExtractor must be registered before HybridYoutubeBridge"
      );
    }

    if (!this.youtubeExt) {
      throw new Error(
        "YoutubeSabrExtractor must be registered before HybridYoutubeBridge"
      );
    }

    this.priority = 10;
  }

  override async validate(
    query: string,
    _type?: SearchQueryType | null
  ): Promise<boolean> {
    return query.includes("spotify.com");
  }

  override async handle(
    query: string,
    context: ExtractorSearchContext
  ): Promise<ExtractorInfo> {
    const spotifyResult = await this.spotifyExt.handle(query, context);

    if (!spotifyResult.tracks.length) {
      return { playlist: null, tracks: [] };
    }

    const isPlaylist = spotifyResult.playlist != null;

    if (isPlaylist) {
      const firstTrack = spotifyResult.tracks[0];
      const bridgedFirst = await this.bridgeTrack(firstTrack, context);

      if (!bridgedFirst) {
        return { playlist: null, tracks: [] };
      }

      const remainingTracks = spotifyResult.tracks
        .slice(1)
        .map((spotifyTrack) => {
          
          const lazyTrack = Object.assign({}, spotifyTrack);
          (lazyTrack as any).needsBridging = true;
             (lazyTrack as any).spotifyMetadata = {
                    title: spotifyTrack.title,
                    author: spotifyTrack.author,
                    duration: spotifyTrack.duration,
                    url: spotifyTrack.url,
                    thumbnail: spotifyTrack.thumbnail
                };

          return lazyTrack;
        });

      return {
        playlist: spotifyResult.playlist,
        tracks: [bridgedFirst, ...remainingTracks],
      };
    }

    const spotifyTrack = spotifyResult.tracks[0];
    const bridgedTrack = await this.bridgeTrack(spotifyTrack, context);

    if (!bridgedTrack) {
      return spotifyResult;
    }

    return {
      playlist: null,
      tracks: [bridgedTrack],
    };
  }

  async bridgeTrack(
    spotifyTrack: Track,
    context: ExtractorSearchContext
  ): Promise<Track | null> {
    const cacheKey = spotifyTrack.url;
    if (this.bridgeCache.has(cacheKey)) {
      return this.bridgeCache.get(cacheKey)!;
    }

    try {
      const bridgeOptions = this.extractBridgeOptions(spotifyTrack);

      const strategies = this.getBridgeStrategies(bridgeOptions);

      let bestMatch: Track | null = null;
      let bestScore = 0;

      for (const strategy of strategies) {
        const ytResults = await this.searchYoutube(strategy.query, context);

        if (ytResults.length > 0) {
          const { match, score } = this.findBestMatch(
            bridgeOptions,
            ytResults,
            strategy.mode
          );

          if (score > bestScore) {
            bestScore = score;
            bestMatch = match;
          }

          if (bestScore >= 90) {
            break;
          }
        }
      }

      if (bestMatch) {
        bestMatch.setMetadata({
          ...(bestMatch.metadata ?? {}),
          bridge: {
            from: "spotify",
            original: {
              title: spotifyTrack.title,
              author: spotifyTrack.author,
              duration: spotifyTrack.duration,
              url: spotifyTrack.url,
              thumbnail: spotifyTrack.thumbnail
            },
          },
        });

        // Associar ao SmartExtractor quando disponível (stream com rotação PoToken)
        // Fallback para o SABR extractor antigo se o Smart não estiver registrado.
        (bestMatch as any).extractor = this.smartYoutubeExt ?? this.youtubeExt;

        this.bridgeCache.set(cacheKey, bestMatch);
        bestMatch.title = spotifyTrack.title;
        bestMatch.author = spotifyTrack.author;
        (bestMatch as any).thumbnail = spotifyTrack.thumbnail;
        return bestMatch;
      } else {
        return null;
      }
    } catch (err: any) {
      return null;
    }
  }

  private extractBridgeOptions(track: Track): BridgeSearchOptions {
    const artist = this.cleanArtistName(track.author);
    const title = this.cleanTitle(track.cleanTitle || track.title);
    const duration = this.parseDuration(track.duration);

    return { artist, title, duration };
  }

  private getBridgeStrategies(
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

  private async searchYoutube(
    query: string,
    context: ExtractorSearchContext
  ): Promise<Track[]> {
    try {
      const result = await this.context.player.search(query, {
        searchEngine: this.engines,
        requestedBy: context.requestedBy ?? undefined,
      });

      return result.tracks.slice(0, 10);
    } catch (err: any) {
      return [];
    }
  }

  private findBestMatch(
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

    const spotifyTitleNorm = this.normalize(title);
    const spotifyArtistNorm = this.normalize(artist);

    for (const ytTrack of ytTracks) {
      let score = 0;

      const ytTitle = this.normalize(ytTrack.title);
      const ytAuthor = this.normalize(ytTrack.author);
      const ytDuration = this.parseDuration(ytTrack.duration);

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

  private cleanArtistName(artist: string): string {
    return artist
      .split(/[,&]/)[0]
      .replace(/\bfeat\.?\b.*/i, "")
      .replace(/\bft\.?\b.*/i, "")
      .trim();
  }

  private cleanTitle(title: string): string {
    return title
      .replace(/\s*[\(\[].*?[\)\]]\s*/g, "")
      .replace(/\s*-\s*remaster(ed)?\s*/gi, "")
      .replace(/\s*-\s*(single|album|ep)\s*/gi, "")
      .replace(/\s*\|\s*.*$/g, "")
      .trim();
  }

  private normalize(str: string): string {
    return str
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  private parseDuration(duration: string | number | null | undefined): number | null {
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
}
