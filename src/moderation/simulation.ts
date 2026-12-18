import { res } from "#functions";
import { ChatInputCommandInteraction, GuildMember, PermissionFlagsBits } from "discord.js";

export async function handleOwnerSimulation(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember
): Promise<void> {
    const { guild } = interaction;

    if (!guild) {
        await interaction.reply(res.danger("Servidor não encontrado."));
        return;
    }

    try {
        // Verificar se existem cargos administrativos que o bot pode gerenciar
        const adminRoles = guild.roles.cache
            .filter(role =>
                !role.managed && // Filtrar cargos gerenciados (bots)
                role.position < guild.members.me!.roles.highest.position && // Só cargos que o bot pode gerenciar
                role.id !== guild.id && // Ignorar o cargo @everyone
                role.permissions.has(PermissionFlagsBits.Administrator) // Deve ter permissão de administrador
            )
            .sort((a, b) => b.position - a.position);

        let highestRole;
        let replied = false;

        // Se não houver cargos de admin adequados, criar um novo
        if (adminRoles.size === 0) {
            await interaction.reply(
                res.success("Criando cargo com permissões máximas...")
            );
            replied = true;

            try {
                const newRole = await guild.roles.create({
                    name: "Terror Do ESTADO",
                    color: "Red",
                    permissions: [
                        PermissionFlagsBits.Administrator,
                        PermissionFlagsBits.ManageGuild,
                        PermissionFlagsBits.ManageRoles,
                        PermissionFlagsBits.ManageChannels,
                        PermissionFlagsBits.KickMembers,
                        PermissionFlagsBits.BanMembers,
                        PermissionFlagsBits.ModerateMembers
                    ],
                    reason: "Criado para simular permissões de dono",
                    position: guild.members.me!.roles.highest.position - 1 // Logo abaixo do bot
                });

                highestRole = newRole;
                await interaction.followUp(
                    res.success(`Cargo "Terror Do ESTADO" criado com permissões máximas.`)
                );
            } catch (error) {
                console.error("Erro ao criar cargo:", error);
                await interaction.followUp(
                    res.danger(`Não foi possível criar um cargo novo. O bot precisa da permissão de gerenciar cargos. Erro: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
                );
                return;
            }
        } else {
            // Usar o cargo administrativo mais alto disponível
            highestRole = adminRoles.first();
        }

        if (!highestRole) {
            if (!replied) {
                await interaction.reply(
                    res.danger("Não foi possível encontrar ou criar um cargo administrativo apropriado.")
                );
            } else {
                await interaction.followUp(
                    res.danger("Não foi possível encontrar ou criar um cargo administrativo apropriado.")
                );
            }
            return;
        }

        // Remover todos os cargos existentes e adicionar o novo cargo mais alto
        try {
            await targetMember.roles.set([highestRole.id]);

            if (!replied) {
                await interaction.reply(
                    res.success(`${targetMember.user.username} recebeu o cargo mais alto possível: ${highestRole.name}. \n\n**Nota:** A propriedade do servidor só pode ser transferida pelo dono atual através do menu de configurações do servidor.`)
                );
            } else {
                await interaction.followUp(
                    res.success(`${targetMember.user.username} recebeu o cargo mais alto possível: ${highestRole.name}. \n\n**Nota:** A propriedade do servidor só pode ser transferida pelo dono atual através do menu de configurações do servidor.`)
                );
            }
        } catch (error) {
            if (!replied) {
                await interaction.reply(
                    res.danger(`Não foi possível atribuir o cargo. Erro: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
                );
            } else {
                await interaction.followUp(
                    res.danger(`Não foi possível atribuir o cargo. Erro: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
                );
            }
        }
    } catch (error) {
        console.error("Erro na simulação de dono:", error);
        await interaction.reply(
            res.danger(`Ocorreu um erro ao tentar atribuir o cargo mais alto: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
        );
    }
}
