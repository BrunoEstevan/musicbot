import type { AutocompleteInteraction } from "discord.js";
import { limitText } from "@magicyan/discord";
import { QueryType, type SearchQueryType } from "discord-player";

export async function autocomplete(interaction: AutocompleteInteraction<"cached">) {
  const {
    options,
    guild,
    client: { player },
  } = interaction;

  if (!guild) return;
  const queue = player.queues.cache.get(guild.id);

  const safeRespond = async (choices: Array<{ name: string; value: string }>) => {
    try {
      if (interaction.responded) return;
      await interaction.respond(choices);
    } catch (err: any) {
      // 40060 = já foi reconhecida/respondida (race de eventos)
      if (err?.code === 40060) return;
      console.error('[AutoComplete Error respond]', err);
    }
  };

  switch (options.getSubcommand(true)) {
    case "play": {
      const searchEngine =
        options.getString("engine", false) || QueryType.AUTO;
      const focused = options.getFocused();


      if (!focused) {
        await safeRespond([]);
        return;
      }

      try {
        const results = await player.search(focused, {
          searchEngine: searchEngine as SearchQueryType,
        });
        if (!results.hasTracks()) {
          await safeRespond([]);
          return;
        }
        await safeRespond(
          results.tracks
            .map((track) => ({
              name: limitText(`${track.source || "N/A"} - ${track.duration} - ${track.title}`, 100),
              value: track.url,
            }))
            .slice(0, 24)
        );
      } catch (err) {
        console.error("[AutoComplete Error Search]", err);
        await safeRespond([]);
      }
      return;
    }
  }

  switch (options.getSubcommand(true)) {
    case "select": {
      if (!queue || queue.size < 1) {
        await safeRespond([]);
        return;
      }
      const choices = queue.tracks.map((track, index) => ({
        name: limitText(`${index + 1}) ${track.title}`, 100),
        value: track.id,
      }));
      await safeRespond(choices.slice(0, 24));
      return;
    }
  }
}
