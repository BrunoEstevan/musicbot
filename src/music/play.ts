import { QueryType, type SearchQueryType, type ExtractorSearchContext } from "discord-player";
import type { User } from "discord.js";
import type { QueueMetadata } from "#types";
import { HybridYoutubeBridge } from "../extractors/HybridYoutubeBridge.js";

const sources = [
  QueryType.YOUTUBE, QueryType.YOUTUBE_PLAYLIST, QueryType.YOUTUBE_VIDEO,
  QueryType.YOUTUBE_SEARCH, QueryType.SPOTIFY_SEARCH, "deezer",
  QueryType.SOUNDCLOUD, QueryType.SOUNDCLOUD_TRACK,
  QueryType.SOUNDCLOUD_PLAYLIST, QueryType.SOUNDCLOUD_SEARCH
] as const;

export function searchOrder(preferred: string | null) {
  return [...new Set(preferred ? [preferred, ...sources] : sources)];
}

export function normalizeQuery(query: string) {
  const id = query.match(/^https?:\/\/music\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/)?.[1];
  return id ? "https://www.youtube.com/watch?v=" + id : query;
}

async function enqueueSpotify(metadata: QueueMetadata, query: string, requestedBy: User) {
  const { guild, voiceChannel, client: { player } } = metadata;
  const bridge = player.extractors.store.get(HybridYoutubeBridge.identifier);
  if (!bridge) throw new Error("HybridYoutubeBridge not registered");
  const result = await bridge.handle(query, {
    requestedBy: requestedBy as unknown as ExtractorSearchContext["requestedBy"],
    type: query.includes("/track/") ? QueryType.SPOTIFY_SONG
      : query.includes("/playlist/") ? QueryType.SPOTIFY_PLAYLIST : QueryType.SPOTIFY_ALBUM,
  });
  const [track, ...rest] = result.tracks;
  if (!track) return null;
  const queue = player.queues.cache.get(guild.id) ??
    player.queues.create(guild.id, { metadata, selfDeaf: true });
  try {
    await queue.connect(voiceChannel.id);
  } catch {
    return { error: "connection" } as const;
  }
  await queue.addTrack(track);
  if (!queue.node.isPlaying()) await queue.node.play();
  for (const next of rest) await queue.addTrack(next);
  return { track, playlist: result.playlist, spotify: true };
}

export async function play(metadata: QueueMetadata, requestedBy: User, input: string,
  engine: string | null, volume: number | null) {
  const { client: { player }, guild, voiceChannel } = metadata;
  const query = normalizeQuery(input);
  if (query.includes("spotify.com")) {
    try {
      const result = await enqueueSpotify(metadata, query, requestedBy);
      if (result) return result;
    } catch (error) {
      console.warn("[Spotify]", error instanceof Error ? error.message : error);
    }
    return { error: "spotify" } as const;
  }

  for (const source of searchOrder(engine)) {
    try {
      const result = await player.play(voiceChannel.id, query, {
        searchEngine: source as SearchQueryType,
        nodeOptions: { metadata, volume: volume ?? undefined }
      });
      if (result?.track) return { track: result.track, playlist: result.searchResult?.playlist, spotify: false };
    } catch (error) {
      console.warn("[Player]", guild.id, source, error instanceof Error ? error.message : error);
    }
  }
  return { error: "notFound" } as const;
}
