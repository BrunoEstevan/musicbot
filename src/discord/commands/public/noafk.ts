import { Command } from "#base";
import { 
    ApplicationCommandOptionType, 
    PermissionFlagsBits, 
    GuildMember,
    ChatInputCommandInteraction,
    ChannelType,
    VoiceState
} from "discord.js";

// Sistema de monitoramento ativo
const protectedUsers = new Set<string>(); // IDs dos usuários protegidos
const userLastChannels = new Map<string, string>(); // Último canal não-AFK do usuário

new Command({
    name: "noafk",
    description: "Gerenciar usuários que não devem ser movidos para AFK",
    options: [
        {
            name: "usuario",
            description: "O usuário que terá a proteção contra AFK alterada",
            type: ApplicationCommandOptionType.User,
            required: true
        },
        {
            name: "acao",
            description: "Ação a ser executada",
            type: ApplicationCommandOptionType.String,
            required: true,
            choices: [
                { name: "Ativar proteção anti-AFK", value: "enable" },
                { name: "Remover proteção anti-AFK", value: "disable" },
                { name: "Verificar status", value: "status" },
                { name: "Listar usuários protegidos", value: "list" }
            ]
        }
    ],
    async run(interaction: ChatInputCommandInteraction) {
        // Verifica se o comando foi usado em um servidor
        if (!interaction.guild) {
            return interaction.reply({
                content: "Este comando só pode ser usado em servidores!",
                ephemeral: false
            });
        }
        
        // Verificação para permitir apenas o usuário específico
        const ALLOWED_USER_ID = "736677238472179753";
        if (interaction.user.id !== ALLOWED_USER_ID) {
            return interaction.reply({
                content: "Você não tem permissão para usar este comando.",
                ephemeral: false
            });
        }
        
        const { options, guild } = interaction;
        const action = options.getString("acao");
        
        if (action === "list") {
            await handleListProtectedUsers(interaction);
            return;
        }
        
        const targetUser = options.getUser("usuario");
        
        if (!targetUser) {
            return interaction.reply({
                content: "Usuário não especificado corretamente.",
                ephemeral: false
            });
        }
        
        // Obtém o membro do servidor
        const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
        
        if (!targetMember) {
            return interaction.reply({
                content: `Não foi possível encontrar o usuário ${targetUser.username} no servidor.`,
                ephemeral: false
            });
        }
        
        // Verificar se o bot tem permissões necessárias
        if (!guild.members.me?.permissions.has([PermissionFlagsBits.MoveMembers])) {
            return interaction.reply({
                content: "O bot precisa da permissão 'Mover Membros' para funcionar!",
                ephemeral: false
            });
        }
        
        try {
            switch (action) {
                case "enable":
                    await handleEnableNoAFK(interaction, targetMember);
                    break;
                case "disable":
                    await handleDisableNoAFK(interaction, targetMember);
                    break;
                case "status":
                    await handleCheckStatus(interaction, targetMember);
                    break;
                default:
                    return interaction.reply({
                        content: "Ação inválida selecionada.",
                        ephemeral: false
                    });
            }
        } catch (error: unknown) {
            console.error("Erro ao gerenciar NoAFK:", error);
            const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
            return interaction.reply({
                content: `Ocorreu um erro: ${errorMessage}`,
                ephemeral: false
            });
        }
        
        return undefined;
    }
});

async function handleEnableNoAFK(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember
): Promise<void> {
    const userId = targetMember.id;
    
    if (protectedUsers.has(userId)) {
        await interaction.reply({
            content: `⚠️ ${targetMember.user.username} já possui proteção anti-AFK ativa!`,
            ephemeral: false
        });
        return;
    }
    
    // Adicionar à lista de usuários protegidos
    protectedUsers.add(userId);
    
    // Se o usuário estiver em um canal de voz, salvar como último canal
    if (targetMember.voice.channel && !isAFKChannel(targetMember.voice.channel)) {
        userLastChannels.set(userId, targetMember.voice.channel.id);
    }
    
    await interaction.reply({
        content: `✅ Proteção anti-AFK ativada para ${targetMember.user.username}!\n\n🔹 **Sistema ativo:** O usuário será automaticamente movido de volta se for para AFK\n🔹 **Status:** Monitoramento contínuo ativado\n🔹 **Proteção:** Funciona 24/7 enquanto o bot estiver online`,
        ephemeral: false
    });
    
    console.log(`[NoAFK] Proteção ativada para ${targetMember.user.tag} (${userId})`);
}

async function handleDisableNoAFK(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember
): Promise<void> {
    const userId = targetMember.id;
    
    if (!protectedUsers.has(userId)) {
        await interaction.reply({
            content: `⚠️ ${targetMember.user.username} não possui proteção anti-AFK ativa.`,
            ephemeral: false
        });
        return;
    }
    
    // Remover da lista de usuários protegidos
    protectedUsers.delete(userId);
    userLastChannels.delete(userId);
    
    await interaction.reply({
        content: `❌ Proteção anti-AFK removida de ${targetMember.user.username}!\n\n🔹 **Status:** Monitoramento desativado\n🔹 **Efeito:** O usuário voltará a ser movido para AFK normalmente`,
        ephemeral: false
    });
    
    console.log(`[NoAFK] Proteção removida de ${targetMember.user.tag} (${userId})`);
}

async function handleCheckStatus(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember
): Promise<void> {
    const userId = targetMember.id;
    const hasProtection = protectedUsers.has(userId);
    const isInVoice = targetMember.voice.channel ? `Sim (${targetMember.voice.channel.name})` : "Não";
    const lastChannel = userLastChannels.get(userId);
    
    const statusEmoji = hasProtection ? "🟢" : "🔴";
    const statusText = hasProtection ? "ATIVA" : "INATIVA";
    
    let message = `📊 **Status Anti-AFK de ${targetMember.user.username}:**\n\n`;
    message += `${statusEmoji} **Proteção:** ${statusText}\n`;
    message += `🎤 **Em canal de voz:** ${isInVoice}\n`;
    
    if (hasProtection) {
        message += `⚡ **Sistema:** Monitoramento ativo\n`;
        if (lastChannel) {
            const channel = targetMember.guild.channels.cache.get(lastChannel);
            message += `🏠 **Último canal:** ${channel?.name || 'Canal removido'}\n`;
        }
    }
    
    message += `\n👥 **Total de usuários protegidos:** ${protectedUsers.size}`;
    
    if (!hasProtection) {
        message += `\n\n💡 **Dica:** Use \`/noafk acao:Ativar proteção anti-AFK\` para proteger este usuário.`;
    }
    
    await interaction.reply({
        content: message,
        ephemeral: false
    });
}

async function handleListProtectedUsers(
    interaction: ChatInputCommandInteraction
): Promise<void> {
    if (protectedUsers.size === 0) {
        await interaction.reply({
            content: "📋 **Lista de usuários protegidos:** Nenhum usuário está sendo protegido contra AFK no momento.",
            ephemeral: false
        });
        return;
    }
    
    const guild = interaction.guild!;
    const userList: string[] = [];
    
    for (const userId of protectedUsers) {
        try {
            const member = await guild.members.fetch(userId);
            const status = member.voice.channel ? 
                `🎤 ${member.voice.channel.name}` : 
                "🔇 Não conectado";
            userList.push(`• **${member.user.username}** - ${status}`);
        } catch (error) {
            userList.push(`• ID: ${userId} - ❌ Usuário não encontrado`);
        }
    }
    
    let message = `📋 **Usuários protegidos contra AFK (${protectedUsers.size}):**\n\n`;
    message += userList.join('\n');
    
    await interaction.reply({
        content: message,
        ephemeral: false
    });
}

// Função para verificar se é canal AFK
function isAFKChannel(channel: any): boolean {
    return channel.guild.afkChannelId === channel.id;
}

// Event listener para monitorar mudanças de voz
// Isso deve ser adicionado ao sistema de eventos do seu bot
export function setupVoiceStateMonitoring(client: any) {
    client.on('voiceStateUpdate', async (_oldState: VoiceState, newState: VoiceState) => {
        const userId = newState.id;
        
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
