import { Command } from "#base";
import { res } from "#functions";
import { musicOptions } from "../../music/options.js";
import { autocomplete } from "../../music/autocomplete.js";
import { handleControls } from "../../music/controls.js";
import { handlePlay } from "../../music/play.js";

new Command({
  name: "music",
  description: "Music command",
  options: musicOptions,
  autocomplete,
  async run(interaction) {
    const { options, member, guild, channel, client } = interaction;

    if (!member || !guild || !channel) {
      await interaction.reply(
        res.danger(
          "An error occurred while processing the command. Please try again."
        )
      );
      return;
    }

    const voiceChannel = member.voice.channel;
    if (!voiceChannel) {
      await interaction.reply(
        res.danger("You need to be in a voice channel to use this command!")
      );
      return;
    }

    await interaction.deferReply();
    if (options.getSubcommand(true) === "play")
      return handlePlay(interaction, { channel, guild, client, voiceChannel });
    return handleControls(interaction, client.player.queues.cache.get(guild.id));
  },
});
