import { GuildQueue, GuildQueueEvent, Track, Player } from 'discord-player';
import { HybridYoutubeBridge } from '#extractors';

export function setupLazyBridge(player: Player) {

  player.events.on(GuildQueueEvent.AudioTrackAdd, async (queue: GuildQueue, track: Track) => {
    try {
      const url = track.url ?? '';


      if (!url.includes('spotify.com')) return;

      const bridge = queue.player.extractors.store.get(HybridYoutubeBridge.identifier);
      if (!(bridge instanceof HybridYoutubeBridge)) return;

      const bridged = await bridge.bridgeTrack(track, {
        requestedBy: track.requestedBy ?? null,
        type: null
      });

      if (bridged?.url && !bridged.url.includes('spotify.com')) {
        track.url = bridged.url;
        track.raw = { ...bridged.raw, source: "youtube" };
        track.extractor = bridged.extractor;

      }
    } catch (error) {
      console.warn("[LazyBridge]", error instanceof Error ? error.message : error);
    }
  });

  console.log('[LazyBridge] ✅ Eventos configurados');
}
