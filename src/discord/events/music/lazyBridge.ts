import { GuildQueue, GuildQueueEvent, Track, Player } from 'discord-player';
import type { HybridYoutubeBridge } from '#extractors';

export function setupLazyBridge(player: Player) {
  let bridgedCount = 0;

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
        
        // Copiar o extractor do Sabr que foi setado no bridge
        if ((bridged as any).extractor) {
          (track as any).extractor = (bridged as any).extractor;
        }
        
        bridgedCount++;
      }
    } catch {
      // Silent on error too
    }
  });

  player.events.on(GuildQueueEvent.AudioTracksAdd, (_queue: GuildQueue) => {
    bridgedCount = 0;
  });

  player.events.on(GuildQueueEvent.PlayerStart, async (queue, track) => {
    // BUSCAR RELATED TRACKS IMEDIATAMENTE (mesmo com autoplay OFF)
    
    try {
      // Tentar buscar com YoutubeSmartExtractor
      const smartExtractor = Array.from(queue.player.extractors.store.values()).find(
        (ext) => ext.constructor?.name === 'YoutubeSmartExtractor'
      );
      
      if (smartExtractor && typeof (smartExtractor as any).getRelatedTracks === 'function') {
        const result = await (smartExtractor as any).getRelatedTracks(track, queue.history);
        
        if (result?.tracks && result.tracks.length > 0) {
          (queue as any)._cachedRelatedTracks = result.tracks;
        }
      } 
    } catch (error) {
      console.error('[PlayerStart] Erro ao buscar related:', error);
    }
  });

  console.log('[LazyBridge] ✅ Eventos configurados');
}