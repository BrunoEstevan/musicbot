import { GuildQueue, GuildQueueEvent, Track, Player } from 'discord-player';
import type { HybridYoutubeBridge } from '#extractors';

export function setupLazyBridge(player: Player) {
  let bridgedCount = 0;
  let totalTracksInBatch = 0;

  player.events.on(GuildQueueEvent.AudioTrackAdd, async (queue: GuildQueue, track: Track) => {
    try {
      const url = track.url ?? '';
      
      if ((track as any)._bridgedToYoutube) return;
      
      if (!url.includes('spotify.com')) return;

      const bridge = Array.from(queue.player.extractors.store.values()).find(
        (ext): ext is HybridYoutubeBridge => ext.constructor?.name === 'HybridYoutubeBridge'
      );
      
      if (!bridge) return;

      const bridged = await (bridge as any).bridgeTrack(track, {
        requestedBy: track.requestedBy ?? null,
        query: url,
        type: null
      });

      if (bridged?.url && !bridged.url.includes('spotify.com')) {
        (track as any).url = bridged.url;
        (track as any).raw = bridged.raw;
        (track as any).source = 'youtube';
        (track as any)._bridgedToYoutube = true;
        
        bridgedCount++;
      }
    } catch {
      // Silent on error too
    }
  });

  player.events.on(GuildQueueEvent.AudioTracksAdd, (_queue: GuildQueue, tracks: Track[]) => {
    totalTracksInBatch = tracks.length;
    bridgedCount = 0;
    
    setTimeout(() => {
      if (totalTracksInBatch > 1 && bridgedCount > 0) {
        console.log(`[LazyBridge] 🎵 ${bridgedCount}/${totalTracksInBatch} tracks converted to YouTube`);
      }
      totalTracksInBatch = 0;
    }, 2000);
  });

  player.events.on(GuildQueueEvent.PlayerStart, (_q, track) => {
    const source = (track as any).source || 'unknown';
    const isBridged = (track as any)._bridgedToYoutube;
    
    if (isBridged) {
      console.log(`[LazyBridge] ▶️ Playing (bridged): ${track.title} | ${track.url}`);
    } else {
      console.log(`[LazyBridge] ▶️ Playing: ${track.title} | Source: ${source}`);
    }
  });
}