import { menus } from "#menus";
import { QueueRepeatMode } from "discord-player";
import { ActionRowBuilder, type ButtonInteraction, GuildMember, ModalBuilder, TextInputBuilder, TextInputStyle } from "discord.js";
import { setPaused, setRepeat, setVolume, skip } from "../../music/playback.js";

export async function handleMusicButton(buttonInteraction: ButtonInteraction) {
  const [action, type, command, value] = buttonInteraction.customId.split("/");

  if (action !== "music" || type !== "control") return;

  const { guild, member, client } = buttonInteraction;
  if (!guild || !member) return;

  const guildMember = member as GuildMember;
  const voiceChannel = guildMember.voice.channel;

  if (!voiceChannel) {
      await buttonInteraction.reply({
          content: "You need to be in a voice channel to use these controls!",
          ephemeral: true
      });
      return;
  }

  const player = client.player;
  const queue = player.queues.cache.get(guild.id);

  if (!queue) {
      await buttonInteraction.reply({
          content: "There's no music playing right now!",
          ephemeral: true
      });
      return;
  }

  if (command === "volume" && value === "settings") {

      const modal = new ModalBuilder()
          .setCustomId("music/volume/modal")
          .setTitle("Volume Control");

      const volumeInput = new TextInputBuilder()
          .setCustomId("volumeValue")
          .setLabel("Set volume (0-100)")
          .setPlaceholder("Enter a value between 0 and 100")
          .setValue(queue.node.volume.toString())
          .setRequired(true)
          .setStyle(TextInputStyle.Short);

      const firstActionRow = new ActionRowBuilder<TextInputBuilder>().addComponents(volumeInput);
      modal.addComponents(firstActionRow);

      await buttonInteraction.showModal(modal);
      return;
  }

  if (command === "volume" && value && value !== "settings") {
      const volumeLevel = parseInt(value);
      if (!isNaN(volumeLevel)) {
          setVolume(queue, volumeLevel);
          const updatedMenu = menus.music.controls(queue, voiceChannel);
          await buttonInteraction.update(updatedMenu);
          return;
      }
  }

  switch (command) {
      case "previous": {

          if (queue.history.tracks.size === 0) {
              await buttonInteraction.reply({
                  content: "There are no previous tracks to go back to!",
                  ephemeral: true
              });
              return;
          }

          await queue.history.back();

          const updatedMenu = menus.music.controls(queue, voiceChannel);
          await buttonInteraction.update(updatedMenu);
          break;
      }

      case "pause": {

          setPaused(queue, true);

          const updatedMenu = menus.music.controls(queue, voiceChannel);
          await buttonInteraction.update(updatedMenu);
          break;
      }

      case "resume": {

          setPaused(queue, false);

          const updatedMenu = menus.music.controls(queue, voiceChannel);
          await buttonInteraction.update(updatedMenu);
          break;
      }

      case "skip": {
        const result = skip(queue, 1, "autoplay");
        await buttonInteraction.update(menus.music.controls(queue, voiceChannel));
        if (result.status === "skipped" && result.enableAutoplay) {
          await buttonInteraction.followUp({
            content: "Autoplay enabled because there are no more tracks in the queue!",
            ephemeral: true
          });
        }
        break;
      }
      case "autoplayon": {

          setRepeat(queue, QueueRepeatMode.AUTOPLAY);

          const updatedMenu = menus.music.controls(queue, voiceChannel);
          await buttonInteraction.update(updatedMenu);
          break;
      }

      case "autoplayoff": {

          setRepeat(queue, QueueRepeatMode.OFF);

          const updatedMenu = menus.music.controls(queue, voiceChannel);
          await buttonInteraction.update(updatedMenu);
          break;
      }

      case "queue": {

          const queueMenu = menus.music.queue(queue);
          await buttonInteraction.reply(queueMenu);
          break;
      }

      case "seek": {
          // Show modal for specific time input
          const currentTrack = queue.currentTrack;
          if (!currentTrack) {
              await buttonInteraction.reply({
                  content: "There's no music playing right now!",
                  ephemeral: true
              });
              return;
          }

          const modal = new ModalBuilder()
              .setCustomId("music/seek/modal")
              .setTitle("Position Control");

          const seekInput = new TextInputBuilder()
              .setCustomId("seekValue")
              .setLabel(`Set position (example: 1:30 or 90 seconds)`)
              .setPlaceholder("Enter time in MM:SS format or seconds")
              .setValue("")
              .setRequired(true)
              .setStyle(TextInputStyle.Short);

          const firstActionRow = new ActionRowBuilder<TextInputBuilder>().addComponents(seekInput);
          modal.addComponents(firstActionRow);

          await buttonInteraction.showModal(modal);
          break;
      }
  }
}
