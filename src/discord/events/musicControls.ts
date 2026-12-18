import { Event } from "#base";
import { handleMusicButton } from "../music/buttons.js";
import { handleMusicModal } from "../music/modals.js";

new Event({
  name: "MusicControls",
  event: "interactionCreate",
  async run(interaction) {
    if (interaction.isButton()) await handleMusicButton(interaction);
    if (interaction.isModalSubmit()) await handleMusicModal(interaction);
  }
});
