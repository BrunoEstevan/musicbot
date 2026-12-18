import { Player } from "discord-player";
import type { Client } from "discord.js";
import { SpotifyExtractor, SoundCloudExtractor } from "@discord-player/extractor";
import { YoutubeSabrExtractor } from "discord-player-googlevideo";
import { YoutubeSmartExtractor, HybridYoutubeBridge } from "#extractors";
import { SoundCloudclientId } from "../auth/soundcloud.js";
import { spotifyCredentials } from "#auth";
import { setupLazyBridge } from "../discord/events/music/lazyBridge.js";

export async function initializePlayer(client: Client) {
  const player = Player.create(client as unknown as Parameters<typeof Player.create>[0]);
  Object.assign(client, { player });
  player.extractors.on("error", (_, extractor, error) => {
    console.error("[Extractor]", extractor.constructor.name, error.message);
  });
  player.events.on("error", (_, error) => console.error("[Player]", error.message));
  player.events.on("playerError", (queue, error) => console.error("[Player]", queue.guild.id, error.message));
  player.events.on("debug", (_, message) => console.log("[Player:debug]", message));
  player.on("debug", message => console.log("[Player:global:debug]", message));
  player.events.on("emptyQueue", queue => console.log("[Player] Fila vazia:", queue.guild.name));
  player.events.on("playerStart", (_, track) => console.log("[Player] playerStart:", track.title, track.url));

  const { clientId, clientSecret } = spotifyCredentials;
  const smart = await player.extractors.register(YoutubeSmartExtractor, {});
  const sabr = await player.extractors.register(YoutubeSabrExtractor, {});
  if (!smart && !sabr) throw new Error("Nenhum extrator do YouTube disponivel");
  const spotify = await player.extractors.register(SpotifyExtractor, { clientId, clientSecret });
  if (spotify && sabr) await player.extractors.register(HybridYoutubeBridge, {});
  await player.extractors.register(SoundCloudExtractor, { clientId: SoundCloudclientId });
  setupLazyBridge(player);
}
