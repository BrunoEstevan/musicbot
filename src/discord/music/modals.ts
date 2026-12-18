import { menus } from "#menus";
import { GuildMember, type ModalSubmitInteraction } from "discord.js";
import { setVolume } from "../../music/playback.js";

export async function handleMusicModal(modalInteraction: ModalSubmitInteraction) {

  // Check if it's the volume modal
  if (modalInteraction.customId === "music/volume/modal") {
      const volumeValue = modalInteraction.fields.getTextInputValue("volumeValue");
      const volumeLevel = parseInt(volumeValue);

      if (isNaN(volumeLevel) || volumeLevel < 0 || volumeLevel > 200) {
          await modalInteraction.reply({
              content: "Please enter a valid volume value between 0 and 200.",
              ephemeral: true
          });
          return;
      }

      const { guild, member, client } = modalInteraction;
      if (!guild || !member) return;


      const guildMember = member as GuildMember;
      const voiceChannel = guildMember.voice.channel;

      if (!voiceChannel) {
          await modalInteraction.reply({
              content: "You need to be in a voice channel to use these controls!",
              ephemeral: true
          });
          return;
      }

      const player = client.player;
      const queue = player.queues.cache.get(guild.id);

      if (!queue) {
          await modalInteraction.reply({
              content: "There's no music playing right now!",
              ephemeral: true
          });
          return;
      }


      setVolume(queue, volumeLevel);


      const controlsMenu = menus.music.controls(queue, voiceChannel);
      await modalInteraction.reply({
          content: `Volume set to ${volumeLevel}%`,
          ephemeral: true
      });


      try {
          const originalMessage = await modalInteraction.channel?.messages.fetch(modalInteraction.message?.id || '');
          if (originalMessage && originalMessage.editable) {
              await originalMessage.edit(controlsMenu);
          }
      } catch (error) {
          // Ignore errors when trying to update the message
      }
  }

  // Handle the seek modal
  if (modalInteraction.customId === "music/seek/modal") {
      const seekValue = modalInteraction.fields.getTextInputValue("seekValue");
      let seekTimeInSeconds = 0;

      // Try to interpret the value as MM:SS or as seconds
      if (seekValue.includes(":")) {
          const [minutes, seconds] = seekValue.split(":");
          seekTimeInSeconds = (parseInt(minutes) * 60) + parseInt(seconds);
      } else {
          seekTimeInSeconds = parseInt(seekValue);
      }

      if (isNaN(seekTimeInSeconds) || seekTimeInSeconds < 0) {
          await modalInteraction.reply({
              content: "Please enter a valid time in MM:SS format or in seconds.",
              ephemeral: true
          });
          return;
      }

      const { guild, member, client } = modalInteraction;
      if (!guild || !member) return;

      const guildMember = member as GuildMember;
      const voiceChannel = guildMember.voice.channel;

      if (!voiceChannel) {
          await modalInteraction.reply({
              content: "You need to be in a voice channel to use these controls!",
              ephemeral: true
          });
          return;
      }

      const player = client.player;
      const queue = player.queues.cache.get(guild.id);

      if (!queue) {
          await modalInteraction.reply({
              content: "There's no music playing right now!",
              ephemeral: true
          });
          return;
      }

      // Check if the time is within the limits of the song
      const currentTrack = queue.currentTrack;
      if (!currentTrack) {
          await modalInteraction.reply({
              content: "No track is currently playing!",
              ephemeral: true
          });
          return;
      }

      const totalTimeMs = currentTrack.durationMS;
      const totalTimeSeconds = Math.floor(totalTimeMs / 1000);

      if (seekTimeInSeconds > totalTimeSeconds) {
          await modalInteraction.reply({
              content: `Time exceeds the duration of the song (${formatTime(totalTimeMs)}). Please enter a valid time value.`,
              ephemeral: true
          });
          return;
      }

      try {
          // Convert to milliseconds and seek
          await queue.node.seek(seekTimeInSeconds * 1000);

          // Inform the user
          await modalInteraction.reply({
              content: `Song advanced to ${formatTime(seekTimeInSeconds * 1000)}`,
              ephemeral: true
          });

          // Update the control menu
          const controlsMenu = menus.music.controls(queue, voiceChannel);

          // Try to update the original message
          try {
              const originalMessage = await modalInteraction.channel?.messages.fetch(modalInteraction.message?.id || '');
              if (originalMessage && originalMessage.editable) {
                  await originalMessage.edit(controlsMenu);
              }
          } catch (error) {
              // Ignore errors when trying to update the message
          }
      } catch (error) {
          console.error("Error seeking the song:", error);
          await modalInteraction.reply({
              content: "An error occurred while trying to advance the song.",
              ephemeral: true
          });
      }
  }
}

function formatTime(milliseconds: number): string {
    if (!milliseconds || isNaN(milliseconds)) return "0:00";

    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
