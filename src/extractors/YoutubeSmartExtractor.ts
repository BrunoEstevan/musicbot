import {
  BaseExtractor,
  type ExtractorInfo,
  type ExtractorSearchContext,
  type SearchQueryType,
  Track
} from 'discord-player';
import {
  Innertube,
  Platform,
  type Types,
  UniversalCache
} from 'youtubei.js';

const MAX_SEARCH_RESULTS = 10;
// aceitar só texto (sem http)
const isPlainText = (q: string) => !/^https?:\/\//i.test(q);

function setupYoutubeJsEvaluator() {
  Platform.shim.eval = async (
    data: Types.BuildScriptResult,
    env: Record<string, Types.VMPrimative>
  ) => {
    const props: string[] = [];
    if (env.n) props.push(`n: exportedVars.nFunction("${env.n}")`);
    if (env.sig) props.push(`sig: exportedVars.sigFunction("${env.sig}")`);
    const code = `${data.output}\nreturn { ${props.join(', ')} }`;
    return new Function(code)();
  };
}

type VideoData = {
  id: string;
  title?: { text?: string };
  author?: { name?: string };
  duration?: { seconds?: number };
  thumbnails?: Array<{ url?: string }>;
  view_count?: { text?: string };
};

export class YoutubeSmartExtractor extends BaseExtractor {
  static override identifier = 'com.github.local.youtube-smart' as const;
  #innertube: Innertube | null = null;

  override async activate(): Promise<void> {
    setupYoutubeJsEvaluator();
    this.#innertube = await Innertube.create({
      cache: new UniversalCache(true, '/tmp/.cache')
    });
    
    this.protocols = ['ytsearch', 'youtube', 'ytmsearch'];
  }

  override async deactivate(): Promise<void> {
    this.#innertube = null;
  }

  // Só valida texto simples ou prefixos de busca; não valida URLs
  override async validate(query: string, type?: SearchQueryType | null): Promise<boolean> {
    if (type === 'arbitrary') return false;
    if (isPlainText(query)) return true;
    if (query.startsWith('youtube:') || query.startsWith('ytsearch:') || query.startsWith('ytmsearch:')) return true;
    return false;
  }

  override async handle(query: string, context: ExtractorSearchContext): Promise<ExtractorInfo> {
    if (!this.#innertube) throw new Error('YoutubeSmartExtractor não inicializado');
    const clean = query.replace(/^(youtube:|ytsearch:|ytmsearch:)/, '').trim();

    try {
      const results = await this.#innertube.search(clean, { type: 'video' });
      const tracks: Track[] = [];
      for (const video of results.videos.slice(0, MAX_SEARCH_RESULTS)) {
        if (!('id' in video)) continue;
        const vd = video as VideoData;
        const t = this.#createTrackFromVideoData(vd, context.requestedBy, video);
        // Não fixe extractor aqui; deixe o DP escolher (Sabr) pelo URL
        tracks.push(t);
      }
      return this.createResponse(null, tracks);
    } catch (e) {
      console.error('[YoutubeSmartExtractor] Falha busca:', e);
      return this.createResponse();
    }
  }

  // Não implementa stream: como não setamos track.extractor = this,
  // o discord-player escolherá o extractor registrado (Sabr) para stream.

  override async getRelatedTracks(): Promise<ExtractorInfo> {
    // Opcional: pode deixar vazio ou implementar com innertube se quiser.
    return this.createResponse();
  }

  #createTrackFromVideoData(
    videoData: VideoData,
    requestedBy: ExtractorSearchContext['requestedBy'],
    raw: unknown
  ): Track {
    const seconds = videoData.duration?.seconds || 0;
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    const duration = h > 0
      ? `${h}:${m.toString().padStart(2,'0')}:${s.toString().padStart(2,'0')}`
      : `${m}:${s.toString().padStart(2,'0')}`;

    const track = new Track(this.context.player, {
      title: videoData.title?.text || 'Desconhecido',
      author: videoData.author?.name || 'Desconhecido',
      url: `https://youtube.com/watch?v=${videoData.id}`,
      duration,
      thumbnail: videoData.thumbnails?.[0]?.url,
      views: Number.parseInt(videoData.view_count?.text?.replace(/\D/g, '') || '0', 10),
      requestedBy,
      source: 'youtube',
      raw
    });

    // Importante: NÃO setar track.extractor = this;
    // Assim o DP usará o YoutubeSabrExtractor para stream.
    return track;
  }
}