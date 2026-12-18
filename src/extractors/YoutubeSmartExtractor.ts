import { YoutubeSabrExtractor } from 'discord-player-googlevideo';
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
  private get sabrExtractor() {
    // O player registra o extrator SABR depois deste.
    return this.context.store.get(YoutubeSabrExtractor.identifier);
  }
  #poTokenCache: PoTokenCache | null = null;

  override async activate(): Promise<void> {
    setupYoutubeJsEvaluator();
    console.log('[YoutubeSmartExtractor] Criando Innertube...');
    this.#innertube = await Innertube.create({
      cache: new UniversalCache(true, join(tmpdir(), 'youtubei-cache'))
      // player_id: '9f4cc5e4'
    } as any);
    console.log('[YoutubeSmartExtractor] Innertube criado com sucesso');
    console.log('[YoutubeSmartExtractor] Player signature_timestamp:', this.#innertube.session.player?.signature_timestamp);
    console.log('[YoutubeSmartExtractor] Client:', this.#innertube.session.context.client.clientName, this.#innertube.session.context.client.clientVersion);

    this.#poTokenCache = new PoTokenCache(() => this.#innertube);

    // Priorizar a busca personalizada.
    this.priority = 20;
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
      sabrExtractor: this.sabrExtractor,
      track,
      history,
      player: this.context.player,
      attachExtractor: (t) => ((t as any).extractor = this)
    });

    return this.createResponse(null, tracks);
  }

  override async stream(track: Track): Promise<ExtractorStreamable> {
    if (!this.#innertube) throw new Error('YoutubeSmartExtractor não inicializado');
    const sabr = this.sabrExtractor;
    if (sabr) return sabr.stream(track);

    if (!this.#poTokenCache) throw new Error('YoutubeSmartExtractor PoTokenCache não inicializado');

    console.log('[YoutubeSmartExtractor] stream() chamado para:', track.title, '|', track.url);
    console.log('[YoutubeSmartExtractor] Extractor atribuído à track:', (track as any).extractor?.constructor?.name ?? 'N/A');

    return createYoutubeAudioStream({
      innertube: this.#innertube,
      poTokenCache: this.#poTokenCache,
      trackUrl: track.url
    });
  }
}