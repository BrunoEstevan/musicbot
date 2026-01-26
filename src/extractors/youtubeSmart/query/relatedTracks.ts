import { Track, type GuildQueueHistory } from 'discord-player';
import type { Innertube } from 'youtubei.js';
import { calculateBestVideo } from '../quality.js';
import { formatDurationSeconds } from '../duration.js';

export async function getYoutubeRelatedTracks(args: {
  innertube: Innertube;
  sabrExtractor: any | null;
  track: Track;
  history: GuildQueueHistory;
  player: any;
  attachExtractor: (t: Track) => void;
}): Promise<Track[]> {
  const { innertube, sabrExtractor, track, history, player, attachExtractor } = args;

  // STEP 1: Chamar Sabr.getRelatedTracks para pegar os IDs
  if (sabrExtractor && typeof sabrExtractor.getRelatedTracks === 'function') {
    try {
      const sabrResult = await sabrExtractor.getRelatedTracks(track, history);

      if (sabrResult.tracks && sabrResult.tracks.length > 0) {
        const enrichedTracks: Track[] = [];

        for (const sabrTrack of sabrResult.tracks) {
          try {
            const videoId =
              new URL(sabrTrack.url).searchParams.get('v') || sabrTrack.url.split('/').at(-1)?.split('?').at(0);

            if (!videoId) continue;

            // IGNORAR PLAYLISTS
            if (
              videoId.startsWith('RD') ||
              videoId.startsWith('PL') ||
              videoId.startsWith('UU') ||
              videoId.startsWith('OL') ||
              videoId.startsWith('FL')
            ) {
              continue;
            }

            // IGNORAR se já está no histórico (evitar repetições)
            const videoUrl = `https://youtube.com/watch?v=${videoId}`;
            const isInHistory = history.tracks.some((t) => t.url === videoUrl);
            if (isInHistory) continue;

            const videoInfo = await innertube.getInfo(videoId);
            const videoData = videoInfo.basic_info;

            const title = videoData.title || sabrTrack.title;
            const author = videoData.author || sabrTrack.author;

            const qualityScore = calculateBestVideo(title, author, track);
            if (qualityScore < 0) continue;

            const enrichedTrack = new Track(player, {
              title,
              author,
              url: sabrTrack.url,
              duration: videoData.duration || sabrTrack.duration,
              thumbnail: videoData.thumbnail?.[0]?.url || sabrTrack.thumbnail,
              views: videoData.view_count || 0,
              requestedBy: track.requestedBy,
              source: 'youtube',
              raw: videoInfo
            });

            attachExtractor(enrichedTrack);
            (enrichedTrack as any).qualityScore = qualityScore;
            enrichedTracks.push(enrichedTrack);
          } catch {
            // ignora
          }
        }

        enrichedTracks.sort((a, b) => ((b as any).qualityScore || 0) - ((a as any).qualityScore || 0));
        return enrichedTracks.slice(0, 5);
      }
    } catch {
      // Fallback silencioso
    }
  }

  // STEP 3: Fallback - usar lógica custom com LockupView
  try {
    let id = new URL(track.url).searchParams.get('v');
    if (!id) id = track.url.split('/').at(-1)?.split('?').at(0) || null;

    if (!id) return [];

    const videoInfo = await innertube.getInfo(id);
    const next = (videoInfo as any).watch_next_feed;

    if (!next || next.length === 0) return [];

    const recommended = next.filter((v: any) => {
      const isValidType = v.type === 'LockupView' || v.type === 'CompactVideo';
      const videoId = (v as any).id || (v as any).content_id || (v as any).video_id || (v as any).video?.id;

      if (!isValidType || !videoId) return false;

      // IGNORAR PLAYLISTS
      if (
        videoId.startsWith('RD') ||
        videoId.startsWith('PL') ||
        videoId.startsWith('UU') ||
        videoId.startsWith('OL') ||
        videoId.startsWith('FL')
      ) {
        return false;
      }

      if ((v as any).content_type === 'PLAYLIST') return false;

      const videoUrl = `https://youtube.com/watch?v=${videoId}`;
      const inHistory = history.tracks.some((x) => x.url === videoUrl);

      return !inHistory;
    });

    if (!recommended || recommended.length === 0) return [];

    const trackConstruct: Array<Track & { qualityScore: number }> = [];

    for (const v of recommended) {
      const videoId = (v as any).id || (v as any).content_id || (v as any).video_id || (v as any).video?.id;
      const videoTitle =
        (v as any).metadata?.title?.text || (v as any).metadata?.title?.runs?.[0]?.text || 'Unknown';

      let videoAuthor = 'Unknown';
      const rows = (v as any).metadata?.metadata?.metadata_rows as any[] | undefined;
      if (rows?.[0]?.metadata_parts?.[0]?.text?.text) {
        videoAuthor = rows[0].metadata_parts[0].text.text;
      }

      const qualityScore = calculateBestVideo(videoTitle, videoAuthor, track);
      if (qualityScore < 0) continue;

      let videoDuration = '0:00';
      try {
        const videoInfo = await innertube.getInfo(videoId);
        const videoData = videoInfo.basic_info;
        videoDuration = formatDurationSeconds(videoData.duration || 0);
      } catch {
        videoDuration = track.duration;
      }

      const videoThumbnail =
        (v as any).content_image?.image?.[0]?.url || (v as any).content_image?.image?.[1]?.url || null;

      const relatedTrack = new Track(player, {
        title: videoTitle,
        thumbnail: videoThumbnail || undefined,
        author: videoAuthor,
        requestedBy: track.requestedBy,
        url: `https://youtube.com/watch?v=${videoId}`,
        views: 0,
        duration: videoDuration,
        source: 'youtube',
        raw: v
      }) as Track & { qualityScore: number };

      attachExtractor(relatedTrack);
      relatedTrack.qualityScore = qualityScore;
      trackConstruct.push(relatedTrack);
    }

    trackConstruct.sort((a, b) => b.qualityScore - a.qualityScore);
    return trackConstruct.slice(0, 5);
  } catch {
    return [];
  }
}
