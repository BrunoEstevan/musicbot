import { res } from "#functions";
import { menus } from "#menus";
import { brBuilder, limitText } from "@magicyan/discord";
import type { ChatInputCommandInteraction } from "discord.js";
import type { QueueMetadata } from "#types";
import { play } from "../../music/play.js";
import { setVolume } from "../../music/playback.js";

const errors = {
  connection: "Could not connect to the voice channel.",
  spotify: "Could not play this Spotify track/playlist. The bridge may not have found matches on YouTube.",
  notFound: "Could not play the song after trying multiple sources. Please check the name or link provided."
};

export async function handlePlay(interaction: ChatInputCommandInteraction<"cached">, metadata: QueueMetadata) {
  const { options, user } = interaction;
  const volume = options.getInteger("volume");
  const result = await play(metadata, user, options.getString("query", true), options.getString("engine"), volume);
  if (result.error) return interaction.editReply(res.danger(errors[result.error]));
  const { track, playlist, spotify } = result;
  const queue = metadata.client.player.queues.cache.get(metadata.guild.id);
  if (queue && volume !== null) {
    try { setVolume(queue, volume); }
    catch (error) { console.warn("[Player] Volume", error); }
  }
  if (queue && options.getBoolean("panel"))
    return interaction.editReply(menus.music.controls(queue, metadata.voiceChannel));

  const display: string[] = [];
  if (playlist) {
    const { tracks, title, url } = playlist;
    const prefix = spotify ? "\u{1F3B5} Added" : "Added";
    display.push(`${prefix} ${tracks.length} songs from ${spotify ? "Spotify " : ""}playlist [${limitText(title, 60)}](${url})`,
      ...tracks.slice(0, 8).map(t => "\u27A5 " + limitText(t.title, 70)));
    if (tracks.length > 8) display.push(`... and ${tracks.length - 8} more.`);
  } else {
    const queued = queue && (queue.tracks.size || queue.history.tracks.size ||
      (queue.currentTrack && queue.currentTrack.id !== track.id));
    const meta = (track as typeof track & { spotifyMetadata?: { author: string; title: string; url: string } }).spotifyMetadata;
    const title = spotify && meta ? meta.author + " - " + meta.title : track.title;
    const action = spotify ? (queued ? "\u{1F3B5} Added to queue:" : "\u25B6\uFE0F Now playing:")
      : (queued ? "Added to queue" : "Now playing");
    display.push(`${action} ${limitText(title, 70)} (${track.duration})`);
    if (spotify && meta) display.push(`\u{1F517} Spotify: [Link](${meta.url})`);
  }
  return interaction.editReply(res.success(brBuilder(display)));
}
