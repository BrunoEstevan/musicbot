import {
  BaseExtractor,
  type ExtractorInfo,
  type ExtractorSearchContext,
  type ExtractorStreamable,
  type SearchQueryType,
  Track,
  type GuildQueueHistory,
} from 'discord-player';
import {
  Innertube,
  UniversalCache,
} from 'youtubei.js';

import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { setupYoutubeJsEvaluator } from './youtubeSmart/evaluator.js';
import { isPlainText } from './youtubeSmart/ids.js';
import { PoTokenCache } from './youtubeSmart/poTokenCache.js';
import { createYoutubeAudioStream } from './youtubeSmart/streaming/audioStream.js';
import { handleYoutubeQuery } from './youtubeSmart/query/handleQuery.js';
import { getYoutubeRelatedTracks } from './youtubeSmart/query/relatedTracks.js';

export class YoutubeSmartExtractor extends BaseExtractor {
  static override identifier = 'com.github.local.youtube-smart' as const;
  #innertube: Innertube | null = null;
  #sabrExtractor: any | null = null;
  #poTokenCache: PoTokenCache | null = null;
  #disableSabrUntil = 0;

  override async activate(): Promise<void> {
    setupYoutubeJsEvaluator();
    this.#innertube = await Innertube.create({
      cache: new UniversalCache(true, join(tmpdir(), 'youtubei-cache'))
    });

    this.#poTokenCache = new PoTokenCache(() => this.#innertube);

    // Garantir que este extractor ganhe do YoutubeSabrExtractor
    // (assim o stream usa nossa rotação de PoToken)
    this.priority = 20;
    
    // Procurar o YoutubeSabrExtractor para usar getRelatedTracks dele
    const extractors = Array.from(this.context.store.values());
    this.#sabrExtractor = extractors.find(
      (ext) => ext.constructor.name === 'YoutubeSabrExtractor'
    ) || null;
    
    this.protocols = ['ytsearch', 'youtube', 'ytmsearch'];
  }

  override async deactivate(): Promise<void> {
    this.#innertube = null;
    this.#poTokenCache = null;
  }

  // Aceita URLs do YouTube e texto simples
  override async validate(query: string, type?: SearchQueryType | null): Promise<boolean> {
    if (type === 'arbitrary') return false;
    
    // Aceitar URLs do YouTube (vídeos)
    if (query.includes('youtube.com/watch') || query.includes('youtu.be/')) return true;
    
    // Aceitar playlists do YouTube
    if (query.includes('youtube.com/playlist') || query.includes('music.youtube.com/playlist')) return true;
    
    // Aceitar texto simples
    if (isPlainText(query)) return true;
    
    // Aceitar prefixos
    if (query.startsWith('youtube:') || query.startsWith('ytsearch:') || query.startsWith('ytmsearch:')) return true;
    
    return false;
  }

  override async handle(query: string, context: ExtractorSearchContext): Promise<ExtractorInfo> {
    if (!this.#innertube) throw new Error('YoutubeSmartExtractor não inicializado');

    const { playlist, tracks } = await handleYoutubeQuery({
      innertube: this.#innertube,
      query,
      context,
      player: this.context.player,
      attachExtractor: (t) => ((t as any).extractor = this)
    });

    return this.createResponse(playlist, tracks);
  }
  override async getRelatedTracks(track: Track, history: GuildQueueHistory): Promise<ExtractorInfo> {
    if (!this.#innertube) {
      console.error('[YoutubeSmartExtractor] Innertube não inicializado');
      return this.createResponse();
    }

    const tracks = await getYoutubeRelatedTracks({
      innertube: this.#innertube,
      sabrExtractor: this.#sabrExtractor,
      track,
      history,
      player: this.context.player,
      attachExtractor: (t) => ((t as any).extractor = this)
    });

    return this.createResponse(null, tracks);
  }

  override async stream(track: Track): Promise<ExtractorStreamable> {
    if (!this.#innertube) throw new Error('YoutubeSmartExtractor não inicializado');
    if (!this.#poTokenCache) throw new Error('YoutubeSmartExtractor PoTokenCache não inicializado');

    return createYoutubeAudioStream({
      innertube: this.#innertube,
      poTokenCache: this.#poTokenCache,
      trackUrl: track.url,
      disableSabrUntil: {
        get: () => this.#disableSabrUntil,
        set: (v) => (this.#disableSabrUntil = v)
      }
    });
  }
}