import { Track } from 'discord-player';
import type { ExtractorSearchContext } from 'discord-player';
import type { VideoData } from '../types.js';
import { formatDurationSeconds } from '../duration.js';

export function createTrackFromVideoData(
  player: any,
  videoData: VideoData,
  requestedBy: ExtractorSearchContext['requestedBy'],
  raw: unknown
): Track {
  const duration = formatDurationSeconds(videoData.duration?.seconds || 0);

  const track = new Track(player, {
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

  return track;
}
