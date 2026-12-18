import { Command } from "#base";
import { res } from "#functions";
import {
  ApplicationCommandOptionType,
  ChannelType,
  PermissionFlagsBits,
} from "discord.js";

// Opção especial: deixa o Discord escolher a melhor região automaticamente.
const AUTO_VALUE = "auto";

new Command({
  name: "regiao",
  description: "Muda a região (localização) do canal de voz em que você está",
  options: [
    {
      name: "local",
      description: "Região do canal de voz (ou 'auto' pra deixar o Discord escolher)",
      type: ApplicationCommandOptionType.String,
      required: true,
      autocomplete: true,
    },
  ],
  async autocomplete(interaction) {
    const { guild, client } = interaction;
    if (!guild) return interaction.respond([]);

    const focused = interaction.options.getFocused().toLowerCase();

    try {
      const regions = await client.fetchVoiceRegions();

      const choices = [
        { name: "🌐 Automático (Discord escolhe)", value: AUTO_VALUE },
        ...regions
          .filter((region) => !region.deprecated)
          .map((region) => ({
            name: `${region.optimal ? "⭐ " : ""}${region.name}${
              region.custom ? " (custom)" : ""
            }`,
            value: region.id,
          })),
      ];

      const filtered = choices
        .filter((choice) => choice.name.toLowerCase().includes(focused))
        .slice(0, 25);

      await interaction.respond(filtered);
    } catch (err) {
      console.error("[Regiao AutoComplete Error]", err);
      await interaction.respond([{ name: "🌐 Automático", value: AUTO_VALUE }]);
    }
  },
  async run(interaction) {
    const { member, guild } = interaction;

    if (!guild || !member || !("voice" in member)) {
      return interaction.reply(
        res.danger("Este comando só pode ser usado dentro de um servidor.")
      );
    }

    const voiceChannel = member.voice.channel;
    if (!voiceChannel || voiceChannel.type !== ChannelType.GuildVoice) {
      return interaction.reply(
        res.danger("Você precisa estar em um canal de voz para usar este comando!")
      );
    }

    // O bot precisa de "Gerenciar Canais" nesse canal pra editar a região.
    const me = guild.members.me;
    if (
      !me ||
      !voiceChannel
        .permissionsFor(me)
        ?.has(PermissionFlagsBits.ManageChannels)
    ) {
      return interaction.reply(
        res.danger(
          "Não tenho a permissão **Gerenciar Canais** neste canal de voz, então não consigo mudar a região."
        )
      );
    }

    const input = interaction.options.getString("local", true);
    const newRegion = input === AUTO_VALUE ? null : input;

    await interaction.deferReply({ ephemeral: false });

    try {
      await voiceChannel.setRTCRegion(
        newRegion,
        `Região alterada por ${interaction.user.tag}`
      );

      const label = newRegion ?? "Automático (Discord escolhe)";
      return interaction.editReply(
        res.success(
          `📡 Região do canal **${voiceChannel.name}** alterada para \`${label}\`.`
        )
      );
    } catch (err: any) {
      console.error("[Regiao Command Error]", err);
      return interaction.editReply(
        res.danger(
          `Não consegui mudar a região. Verifique se \`${input}\` é uma região válida.\nErro: ${
            err?.message ?? "desconhecido"
          }`
        )
      );
    }
  },
});
