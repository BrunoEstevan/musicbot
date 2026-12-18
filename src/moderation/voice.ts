import { PermissionFlagsBits, ChannelType, type Client, type VoiceState } from "discord.js";

type VoiceProtection = {
    protectedUsers: Set<string>;
    userLastChannels: Map<string, string>;
};

const servers = new Map<string, VoiceProtection>();

export function voiceProtection(guildId: string): VoiceProtection {
    let state = servers.get(guildId);
    if (!state) {
        state = { protectedUsers: new Set(), userLastChannels: new Map() };
        servers.set(guildId, state);
    }
    return state;
}

export function isAFKChannel(channel: any): boolean {
    return channel.guild.afkChannelId === channel.id;
}

// Event listener para monitorar mudanças de voz
// Isso deve ser adicionado ao sistema de eventos do seu bot
export function setupVoiceStateMonitoring(client: Client) {
    client.on('voiceStateUpdate', async (_oldState: VoiceState, newState: VoiceState) => {
        const userId = newState.id;
        const { protectedUsers, userLastChannels } = voiceProtection(newState.guild.id);

        // Só processar usuários protegidos
        if (!protectedUsers.has(userId)) return;

        const guild = newState.guild;
        const member = newState.member;

        if (!member) return;

        // Se o usuário foi movido PARA o canal AFK
        if (newState.channel && isAFKChannel(newState.channel)) {
            console.log(`[NoAFK] ${member.user.tag} foi movido para AFK, tentando recuperar...`);

            // Tentar obter o último canal do usuário
            let targetChannelId = userLastChannels.get(userId);
            let targetChannel = null;

            if (targetChannelId) {
                targetChannel = guild.channels.cache.get(targetChannelId);
            }

            // Se não tiver canal salvo ou o canal não existir mais, procurar um canal disponível
            if (!targetChannel) {
                const voiceChannels = guild.channels.cache.filter((ch: any) =>
                    ch.type === ChannelType.GuildVoice &&
                    !isAFKChannel(ch) &&
                    ch.permissionsFor(member)?.has(PermissionFlagsBits.Connect)
                );

                targetChannel = voiceChannels.first();
            }

            if (targetChannel && targetChannel.type === ChannelType.GuildVoice) {
                try {
                    await member.voice.setChannel(targetChannel);
                    console.log(`[NoAFK] ${member.user.tag} movido de volta para ${(targetChannel as any).name}`);

                    // Opcional: Enviar mensagem no canal atual (se houver)
                    // Você pode descomentar isso se quiser notificações
                    /*
                    if (interaction.channel) {
                        interaction.channel.send(`🔄 ${member.user.username} foi automaticamente movido de volta do AFK para ${targetChannel.name}`);
                    }
                    */
                } catch (error) {
                    console.error(`[NoAFK] Erro ao mover ${member.user.tag} de volta:`, error);
                }
            } else {
                console.warn(`[NoAFK] Não foi possível encontrar canal disponível para ${member.user.tag}`);
            }
        }

        // Se o usuário se moveu para um canal normal (não AFK), salvar como último canal
        else if (newState.channel && !isAFKChannel(newState.channel)) {
            userLastChannels.set(userId, newState.channel.id);
            console.log(`[NoAFK] Último canal atualizado para ${member.user.tag}: ${newState.channel.name}`);
        }
    });
}
