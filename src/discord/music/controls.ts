import { res } from "#functions";
import { menus } from "#menus";
import { limitText } from "@magicyan/discord";
import { QueueRepeatMode, type GuildQueue } from "discord-player";
import type { ChatInputCommandInteraction } from "discord.js";
import { setPaused, setVolume, setRepeat, skip } from "../../music/playback.js";

export async function handleControls(interaction: ChatInputCommandInteraction<"cached">, queue: GuildQueue | undefined) {
  const { guild, member, options } = interaction;
  const subCommand = options.getSubcommand(true);
  if (subCommand === "volume") {
    if (!queue) {
      return interaction.editReply(
        res.danger("There is no music playing to adjust the volume.")
      );
    }

    // Safe voice channel check
    if (member.voice.channelId !== queue.channel?.id) {
      return interaction.editReply(
        res.danger("You need to be in the same voice channel as me.")
      );
    }

    const volume = options.getInteger("nivel", true);
    setVolume(queue, volume);

    const volumeBar = () => {
      const barSize = 10;
      const barFill = Math.round(volume / 20);
      const filled = "🟩".repeat(Math.min(barFill, barSize));
      const empty = "⬜".repeat(Math.max(0, barSize - barFill));
      return filled + empty;
    };

    return interaction.editReply(
      res.success(
        `🔊 Volume set to **${volume}%**!\n${volumeBar()}${
          volume > 100 ? " (Boosted!)" : ""
        }`
      )
    );
  }

  if (!queue) {
    await interaction.editReply(res.danger("No music playing or active queue!"));
    return;
  }
  switch (subCommand) {
    case "pause": {
      if (!setPaused(queue, true)) {
        await interaction.editReply(res.danger("Current song is already paused!"));
        return;
      }
      await interaction.editReply(res.success("Current song has been paused!"));
      return;
    }
    case "resume": {
      if (!setPaused(queue, false)) {
        await interaction.editReply(res.danger("Current song is not paused!"));
        return;
      }
      await interaction.editReply(res.success("Current song has been resumed!"));
      return;
    }
    case "stop": {
      queue.node.stop();
      await interaction.editReply(
        res.success("Music has been stopped and queue cleared!")
      );
      return;
    }
    case "skip": {
      const amount = options.getInteger("amount") ?? 1;
      const result = skip(queue, amount);
      if (result.status === "empty") return interaction.editReply(res.warning("No song to skip!"));
      if (result.status === "invalid") return interaction.editReply(res.danger(`There aren't ${amount} songs in the queue to skip.`));
      if (result.status === "stopped") return interaction.editReply(res.success("Song skipped. Queue is empty."));
      return interaction.editReply(res.success(amount === 1 ? "Skipped: " + limitText(result.title, 50)
        : result.count + " song(s) skipped!"));
    }
    case "queue": {
      await interaction.editReply(menus.music.queue(queue, 0));
      return;
    }
    case "shuffle": {
      if (queue.tracks.size < 2) {
        await interaction.editReply(
          res.warning("Not enough songs in the queue to shuffle.")
        );
        return;
      }
      queue.tracks.shuffle();
      await interaction.editReply(res.success("Queue has been shuffled!"));
      return;
    }
    case "clear": {
      if (queue.tracks.size === 0) {
        await interaction.editReply(res.warning("Queue is already empty."));
        return;
      }
      queue.tracks.clear();
      await interaction.editReply(res.success("Queue has been cleared!"));
      return;
    }
    case "select": {
      const trackId = options.getString("song", true);
      try {
        const targetTrack = queue.tracks.find((t) => t.id === trackId);
        if (!targetTrack) {
          await interaction.editReply(
            res.danger("Song not found in the queue with that ID.")
          );
          return;
        }
        const skipped = queue.node.skipTo(targetTrack);
        await interaction.editReply(
          skipped
            ? res.success(`Skipping to: ${limitText(targetTrack.title, 50)}!`)
            : res.danger("No song was skipped!")
        );
      } catch (err: any) {
        console.error(
          `[Select Command Error] Guild: ${guild.id}, TrackID: ${trackId}, Error: ${err.message}`
        );
        await interaction.editReply(
          res.danger("Could not skip to the selected song.")
        );
      }
      return;
    }
    case "repeat": {
      if (!queue.currentTrack) {
        await interaction.editReply(res.danger("No music playing to repeat!"));
        return;
      }
      const mode = interaction.options.getString("mode", true);
      let repeatModeToSet: QueueRepeatMode;
      let modeName = "";

      if (mode === "track") {
        if (queue.repeatMode === QueueRepeatMode.TRACK) {
          await interaction.editReply(
            res.danger("Current song repeat is already enabled!")
          );
          return;
        }
        repeatModeToSet = QueueRepeatMode.TRACK;
        modeName = "Current Song";
      } else if (mode === "off") {
        if (queue.repeatMode === QueueRepeatMode.OFF) {
          await interaction.editReply(
            res.danger("Repeat mode is already disabled!")
          );
          return;
        }
        repeatModeToSet = QueueRepeatMode.OFF;
        modeName = "Disabled";
      } else {
        await interaction.editReply(res.danger("Invalid repeat mode."));
        return;
      }
      setRepeat(queue, repeatModeToSet);
      await interaction.editReply(
        res.success(
          `Repeat mode changed to: **${modeName}**.` +
            (repeatModeToSet === QueueRepeatMode.TRACK
              ? ` Repeating: ${limitText(queue.currentTrack.title, 40)}`
              : "")
        )
      );
      return;
    }
    case "autoplay": {
      if (!queue.currentTrack) {
        await interaction.editReply(
          res.danger("No music playing to enable autoplay!")
        );
        return;
      }
      const mode = interaction.options.getString("mode", true);
      let autoPlayModeToSet: QueueRepeatMode;
      let modeName = "";

      if (mode === "auto") {
        if (queue.repeatMode === QueueRepeatMode.AUTOPLAY) {
          await interaction.editReply(res.danger("Autoplay is already enabled!"));
          return;
        }
        autoPlayModeToSet = QueueRepeatMode.AUTOPLAY;
        modeName = "Autoplay Enabled";
      } else if (mode === "off") {
        if (
          queue.repeatMode !== QueueRepeatMode.AUTOPLAY &&
          queue.repeatMode === QueueRepeatMode.OFF
        ) {
          await interaction.editReply(
            res.danger(
              "Autoplay is already disabled (no repeat mode active)!"
            )
          );
          return;
        }
        if (queue.repeatMode !== QueueRepeatMode.AUTOPLAY) {
          await interaction.editReply(
            res.danger(
              "Autoplay is not active to be disabled. Current mode: " +
                queue.repeatMode
            )
          );
          return;
        }
        autoPlayModeToSet = QueueRepeatMode.OFF;
        modeName = "Autoplay Disabled";
      } else {
        await interaction.editReply(res.danger("Invalid autoplay mode."));
        return;
      }
      setRepeat(queue, autoPlayModeToSet);

      await interaction.editReply(
        res.success(
          `${modeName}.` +
            (autoPlayModeToSet === QueueRepeatMode.AUTOPLAY
              ? ` Will play similar songs after queue ends.`
              : "")
        )
      );
      return;
    }
  }

  // To ensure all code paths have a return
  return;
}
