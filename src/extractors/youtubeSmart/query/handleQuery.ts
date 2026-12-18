import { Playlist, Track, type ExtractorSearchContext } from 'discord-player';
import type { Innertube } from 'youtubei.js';
import type { VideoData } from '../types.js';
import { formatDurationSeconds } from '../duration.js';
import { createTrackFromVideoData } from './tracks.js';

const MAX_SEARCH_RESULTS = 10;

export type HandleResult = { playlist: Playlist | null; tracks: Track[] };

export async function handleYoutubeQuery(args: {
  innertube: Innertube;
  query: string;
  context: ExtractorSearchContext;
  player: any;
  attachExtractor: (t: Track) => void;
}): Promise<HandleResult> {
  const { innertube, query, context, player, attachExtractor } = args;

  // Se for PLAYLIST do YouTube
  if (query.includes('youtube.com/playlist') || query.includes('music.youtube.com/playlist')) {
    try {
      const url = new URL(query);
      const playlistId = url.searchParams.get('list');

      if (!playlistId) {
        console.error('[YoutubeSmartExtractor] Playlist ID não encontrado na URL');
        return { playlist: null, tracks: [] };
      }

      console.log('[YoutubeSmartExtractor] 📋 Buscando playlist:', playlistId);

      const playlist = await innertube.getPlaylist(playlistId);
      const tracks: Track[] = [];

      // Pegar até 100 vídeos da playlist
      const videos = playlist.videos.slice(0, 100);

      for (const video of videos) {
        if (!('id' in video) || !video.id) continue;

        try {
          const videoInfo = await innertube.getInfo(video.id);
          const videoData = videoInfo.basic_info;

          const title =
            videoData.title || ('title' in video && video.title ? (video as any).title.text : undefined) || 'Unknown';

          const author =
            videoData.author ||
            ('author' in video && (video as any).author ? (video as any).author.name : undefined) ||
            'Unknown';

          const thumbnail =
            videoData.thumbnail?.[0]?.url ||
            ('thumbnails' in video && (video as any).thumbnails?.[0] ? (video as any).thumbnails[0].url : undefined);

          const track = new Track(player, {
            title,
            author,
            url: `https://youtube.com/watch?v=${video.id}`,
            duration: formatDurationSeconds(videoData.duration || 0),
            thumbnail,
            views: videoData.view_count || 0,
            requestedBy: context.requestedBy,
            source: 'youtube',
            raw: videoInfo
          });

          attachExtractor(track);
          (track as any).playlistInfo = {
            title: playlist.info.title || 'Unknown Playlist',
            url: query,
            thumbnail: playlist.info.thumbnails?.[0]?.url
          };

          tracks.push(track);
        } catch (e) {
          console.error('[YoutubeSmartExtractor] Erro ao buscar vídeo da playlist:', (video as any).id, e);
          continue;
        }
      }

      console.log('[YoutubeSmartExtractor] ✅ Playlist carregada:', tracks.length, 'músicas');

      const playlistObj = new Playlist(player, {
        title: playlist.info.title || 'Unknown Playlist',
        description: playlist.info.description || '',
        thumbnail: playlist.info.thumbnails?.[0]?.url || '',
        type: 'playlist',
        source: 'youtube',
        author: {
          name: playlist.info.author?.name || 'Unknown',
          url: playlist.info.author?.url || ''
        },
        id: playlistId,
        url: query,
        tracks
      });

      return { playlist: playlistObj, tracks };
    } catch (e) {
      console.error('[YoutubeSmartExtractor] Erro ao buscar playlist:', e);
      return { playlist: null, tracks: [] };
    }
  }

  // Se for URL direta do YouTube (vídeo individual)
  if (query.includes('youtube.com/watch') || query.includes('youtu.be/')) {
    try {
      let videoId: string | null = null;

      if (query.includes('youtube.com/watch')) {
        videoId = new URL(query).searchParams.get('v');
      } else if (query.includes('youtu.be/')) {
        videoId = query.split('youtu.be/')[1]?.split('?')[0];
      }

      if (videoId) {
        const videoInfo = await innertube.getInfo(videoId);
        const videoData = videoInfo.basic_info;

        const track = new Track(player, {
          title: videoData.title || 'Unknown',
          author: videoData.author || 'Unknown',
          url: `https://youtube.com/watch?v=${videoId}`,
          duration: formatDurationSeconds(videoData.duration || 0),
          thumbnail: videoData.thumbnail?.[0]?.url,
          views: videoData.view_count || 0,
          requestedBy: context.requestedBy,
          source: 'youtube',
          raw: videoInfo
        });

        attachExtractor(track);
        return { playlist: null, tracks: [track] };
      }
    } catch (e) {
      console.error('[YoutubeSmartExtractor] Erro ao buscar URL direta:', e);
    }
  }

  // Busca normal por texto
  const clean = query.replace(/^(youtube:|ytsearch:|ytmsearch:)/, '').trim();

  if (!clean) {
    console.warn('[YoutubeSmartExtractor] Query vazia após limpeza, ignorando busca');
    return { playlist: null, tracks: [] };
  }

  try {
    const results = await innertube.search(clean, { type: 'video' });
    const tracks: Track[] = [];

    for (const video of results.videos.slice(0, MAX_SEARCH_RESULTS)) {
      if (!('id' in video)) continue;
      const vd = video as VideoData;
      const t = createTrackFromVideoData(player, vd, context.requestedBy, video);
      attachExtractor(t);
      tracks.push(t);
    }

    return { playlist: null, tracks };
  } catch (e) {
    console.error('[YoutubeSmartExtractor] Falha busca:', e);
    return { playlist: null, tracks: [] };
  }
}
