import { extractBridgeOptions, getBridgeStrategies, findBestMatch } from "./bridge/matching.js";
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


function spotifyInfo({ title, author, duration, url, thumbnail }: Track) {
  return { title, author, duration, url, thumbnail };
}

export class HybridYoutubeBridge extends BaseExtractor {
  static override identifier = "com.musicbot.hybrid-youtube-bridge";

  private readonly engines = QueryType.YOUTUBE;
  private spotifyExt!: SpotifyExtractor;
  private youtubeExt!: YoutubeSabrExtractor;
  private smartYoutubeExt?: YoutubeSmartExtractor;
  private bridgeCache = new Map<string, {
    expires: number;
    url: string;
    duration: string;
    views: number;
  }>();

  override async activate(): Promise<void> {
    const { store } = this.context;
    const spotify = store.get(SpotifyExtractor.identifier);
    const sabr = store.get(YoutubeSabrExtractor.identifier);
    const smart = store.get(YoutubeSmartExtractor.identifier);
    if (!(spotify instanceof SpotifyExtractor)) {
      throw new Error(
        "SpotifyExtractor must be registered before HybridYoutubeBridge"
      );
    }

    if (!(sabr instanceof YoutubeSabrExtractor)) {
      throw new Error(
        "YoutubeSabrExtractor must be registered before HybridYoutubeBridge"
      );
    }

    this.spotifyExt = spotify;
    this.youtubeExt = sabr;
    this.smartYoutubeExt = smart instanceof YoutubeSmartExtractor ? smart : undefined;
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

          return Object.assign(spotifyTrack, {
            needsBridging: true, spotifyMetadata: spotifyInfo(spotifyTrack)
          });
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
    const cached = this.bridgeCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) {
      const track = new Track(this.context.player, {
        title: spotifyTrack.title, author: spotifyTrack.author, thumbnail: spotifyTrack.thumbnail,
        duration: cached.duration, url: cached.url, views: cached.views,
        requestedBy: context.requestedBy ?? undefined, source: "youtube",
      });
      track.extractor = this.smartYoutubeExt ?? this.youtubeExt;
      track.setMetadata({ bridge: { from: "spotify", original: spotifyInfo(spotifyTrack) } });
      return track;
    }
    this.bridgeCache.delete(cacheKey);

    try {
      const bridgeOptions = extractBridgeOptions(spotifyTrack);

      const strategies = getBridgeStrategies(bridgeOptions);

      let bestMatch: Track | null = null;
      let bestScore = 0;

      for (const strategy of strategies) {
        const ytResults = await this.searchYoutube(strategy.query, context);

        if (ytResults.length > 0) {
          const { match, score } = findBestMatch(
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
            original: spotifyInfo(spotifyTrack),
          },
        });

        bestMatch.extractor = this.smartYoutubeExt ?? this.youtubeExt;

        if (this.bridgeCache.size >= 500) {
          const oldest = this.bridgeCache.keys().next().value;
          if (oldest !== undefined) this.bridgeCache.delete(oldest);
        }
        this.bridgeCache.set(cacheKey, {
          expires: Date.now() + 30 * 60_000,
          url: bestMatch.url, duration: bestMatch.duration, views: bestMatch.views,
        });
        bestMatch.title = spotifyTrack.title;
        bestMatch.author = spotifyTrack.author;
        bestMatch.thumbnail = spotifyTrack.thumbnail;
        return bestMatch;
      } else {
        return null;
      }
    } catch (err: any) {
      return null;
    }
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

}
