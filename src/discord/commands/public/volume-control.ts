import { Command } from "#base";
import { 
    ApplicationCommandOptionType, 
    PermissionFlagsBits, 
    GuildMember,
    ChatInputCommandInteraction,
    VoiceChannel,
    StageChannel,
    User
} from "discord.js";

new Command({
    name: "voice-control",
    description: "Controlar usuários no seu canal de voz atual",
    options: [
        {
            name: "acao",
            description: "Ação a ser executada",
            type: ApplicationCommandOptionType.String,
            required: true,
            choices: [
                { name: "Mutar todos no canal", value: "mute_all" },
                { name: "Desmutar todos no canal", value: "unmute_all" },
                { name: "Ensurdecer todos no canal", value: "deafen_all" },
                { name: "Desensurdecer todos no canal", value: "undeafen_all" },
                { name: "Mutar usuário específico", value: "mute_user" },
                { name: "Desmutar usuário específico", value: "unmute_user" },
                { name: "Mostrar status do canal", value: "show_status" }
            ]
        },
        {
            name: "usuario",
            description: "Usuário específico (apenas para ações individuais)",
            type: ApplicationCommandOptionType.User,
            required: false
        }
    ],
    async run(interaction: ChatInputCommandInteraction) {
        if (!interaction.guild) {
            return interaction.reply({ content: "Este comando só pode ser usado em servidores!", ephemeral: false });
        }
        
        const ALLOWED_USER_ID = "736677238472179753";
        if (interaction.user.id !== ALLOWED_USER_ID) {
            return interaction.reply({ content: "Você não tem permissão para usar este comando.", ephemeral: false });
        }
        
        const { options, guild, member } = interaction;
        const action = options.getString("acao", true);
        const targetUser = options.getUser("usuario");
        
        if (!(member instanceof GuildMember) || !member.voice.channel) {
            return interaction.reply({ content: "Você precisa estar em um canal de voz para usar este comando!", ephemeral: false });
        }
        
        const voiceChannel = member.voice.channel;
        
        if (!guild.members.me?.permissions.has([PermissionFlagsBits.MuteMembers, PermissionFlagsBits.DeafenMembers])) {
            return interaction.reply({ content: "O bot precisa das permissões 'Silenciar Membros' e 'Ensurdecer Membros'!", ephemeral: false });
        }
        
        try {
            const membersInChannel = voiceChannel.members.filter(m => !m.user.bot && m.id !== interaction.user.id);

            if (action.endsWith('_all')) {
                await handleBulkAction(interaction, membersInChannel, action);
            } else if (action.endsWith('_user')) {
                if (!targetUser) {
                    return interaction.reply({ content: "Você precisa especificar um usuário para esta ação!", ephemeral: false });
                }
                await handleUserAction(interaction, targetUser, action);
            } else if (action === 'show_status') {
                await handleShowStatus(interaction, voiceChannel);
            } else {
                await interaction.reply({ content: "Ação inválida.", ephemeral: false });
            }
        } catch (error: unknown) {
            console.error("Erro ao controlar voz:", error);
            const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
            await interaction.reply({ content: `Ocorreu um erro: ${errorMessage}`, ephemeral: false });
        }

        return;
    }
});

async function handleBulkAction(
    interaction: ChatInputCommandInteraction,
    members: Map<string, GuildMember>,
    action: string
): Promise<void> {
    if (members.size === 0) {
        await interaction.reply({ content: "Não há outros usuários (não-bots) no canal para aplicar a ação.", ephemeral: false });
        return;
    }

    await interaction.deferReply({ ephemeral: false });

    const actionType = action.split('_')[0]; // mute, unmute, deafen, undeafen
    const state = actionType.startsWith('un') ? false : true;
    const results: string[] = [];
    let successCount = 0;

    for (const member of members.values()) {
        try {
            if (actionType.includes('mute')) {
                await member.voice.setMute(state);
            } else if (actionType.includes('deafen')) {
                await member.voice.setDeaf(state);
            }
            results.push(`✅ **${member.user.username}**: Ação aplicada.`);
            successCount++;
        } catch (error) {
            results.push(`❌ **${member.user.username}**: Falha.`);
        }
    }

    const actionText = {
        mute: "Mutados",
        unmute: "Desmutados",
        deafen: "Ensurdecidos",
        undeafen: "Desensurdecidos"
    }[actionType] || "Ação";

    await interaction.editReply({
        content: `🎛️ **${actionText} com sucesso ${successCount}/${members.size} usuário(s):**\n\n${results.join('\n')}`
    });
}

async function handleUserAction(
    interaction: ChatInputCommandInteraction,
    targetUser: User,
    action: string
): Promise<void> {
    const member = await interaction.guild!.members.fetch(targetUser.id).catch(() => null);

    if (!member || !member.voice.channel || member.voice.channelId !== (interaction.member as GuildMember).voice.channelId) {
        await interaction.reply({ content: "O usuário especificado não está no seu canal de voz.", ephemeral: false });
        return;
    }

    const actionType = action.split('_')[0]; // mute, unmute
    const state = actionType.startsWith('un') ? false : true;
    const actionText = state ? "mutado" : "desmutado";
    const emoji = state ? "🔇" : "🔊";

    try {
        await member.voice.setMute(state);
        await interaction.reply({
            content: `${emoji} **${member.user.username}** foi ${actionText} com sucesso!`,
            ephemeral: false
        });
    } catch (error) {
        await interaction.reply({
            content: `❌ Falha ao ${actionType} **${member.user.username}**.`,
            ephemeral: false
        });
    }
}

async function handleShowStatus(
    interaction: ChatInputCommandInteraction,
    voiceChannel: VoiceChannel | StageChannel
): Promise<void> {
    const members = voiceChannel.members;
    if (members.size === 0) {
        await interaction.reply({ content: "Não há ninguém no canal de voz.", ephemeral: false });
        return;
    }

    const statusList = members.map(member => {
        const isMuted = member.voice.serverMute ? "🔇 Mutado (Servidor)" : member.voice.selfMute ? "🎤 Mutado (Próprio)" : "🔊";
        const isDeafened = member.voice.serverDeaf ? "🎧 Ensurdecido (Servidor)" : member.voice.selfDeaf ? "🎧 Ensurdecido (Próprio)" : "👂";
        return `• **${member.user.username}**: ${isMuted} | ${isDeafened}`;
    });

    await interaction.reply({
        content: `📊 **Status do canal de voz "${voiceChannel.name}":**\n\n${statusList.join('\n')}`
    });
}