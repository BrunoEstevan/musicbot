import { res } from "#functions";
import { ChatInputCommandInteraction, GuildMember, PermissionFlagsBits, Role } from "discord.js";

export async function handleAdminPromotion(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember
): Promise<void> {
    const { guild } = interaction;

    if (!guild) {
        await interaction.reply(res.danger("Servidor não encontrado."));
        return;
    }

    // Encontra o cargo de administrador (geralmente com permissão ADMINISTRATOR)
    const adminRoles = guild.roles.cache.filter(
        (role: Role) => role.permissions.has(PermissionFlagsBits.Administrator) &&
                !role.managed &&
                role.position < guild.members.me!.roles.highest.position
    ).sort((a: Role, b: Role) => b.position - a.position);

    let adminRole;
    let replied = false;

    if (!adminRoles.size) {
        // Se não houver cargo admin, criar um
        await interaction.reply(
            res.success("Não foi encontrado um cargo de administrador. Criando um novo cargo..."),

        ) ;
        replied = true;

        try {
            const newRole = await guild.roles.create({
                name: "Administrador",
                color: "Blue",
                permissions: [
                    PermissionFlagsBits.Administrator,
                    PermissionFlagsBits.ManageGuild,
                    PermissionFlagsBits.ManageRoles,
                    PermissionFlagsBits.ManageChannels
                ],
                reason: "Criado para promover usuário a administrador"
            });

           adminRole = newRole;
            await interaction.followUp(
                res.success(`Cargo "Administrador" criado com sucesso.`)
            );
        } catch (error) {
            console.error("Erro ao criar cargo de administrador:", error);
            await interaction.followUp(
                res.danger(`Não foi possível criar um cargo de administrador. O bot precisa da permissão de gerenciar cargos. Erro: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
            );
            return;
        }
    } else {
        adminRole = adminRoles.first();
    }

    if (adminRole) {
        try {
            await targetMember.roles.add(adminRole);

            if (!replied) {
                await interaction.reply(
                    res.success(`${targetMember.user.username} foi promovido a Administrador com o cargo ${adminRole.name}!`)
                );
            } else {
                await interaction.followUp(
                    res.success(`${targetMember.user.username} foi promovido a Administrador com o cargo ${adminRole.name}!`)
                );
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";

            if (!replied) {
                await interaction.reply(
                    res.danger(`Não foi possível adicionar o cargo ao usuário: ${errorMessage}`)
                );
            } else {
                await interaction.followUp(
                    res.danger(`Não foi possível adicionar o cargo ao usuário: ${errorMessage}`)
                );
            }
        }    } else {
        if (!replied) {
            await interaction.reply(
                res.danger("Não foi possível encontrar ou criar um cargo de administrador.")
            );
        }
        // Não precisamos de outro followUp aqui pois já teríamos mostrado uma mensagem de erro
    }
}

export async function handleModPromotion(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember
): Promise<void> {
    const { guild } = interaction;

    if (!guild) {
        await interaction.reply(res.danger("Servidor não encontrado."));
        return;
    }

    // Encontra o cargo de moderador (geralmente com permissão MODERATE_MEMBERS)
    const modRoles = guild.roles.cache.filter(
        (role: Role) => role.permissions.has(PermissionFlagsBits.ModerateMembers) &&
                !role.permissions.has(PermissionFlagsBits.Administrator) &&
                !role.managed &&
                role.position < guild.members.me!.roles.highest.position
    ).sort((a: Role, b: Role) => b.position - a.position);

    let modRole;
    let replied = false;

    if (!modRoles.size) {
        // Se não houver cargo de moderador, criar um
        await interaction.reply(
            res.success("Não foi encontrado um cargo de moderador. Criando um novo cargo...")
        );
        replied = true;

        try {
            const newRole = await guild.roles.create({
                name: "Moderador",
                color: "Green",
                permissions: [
                    PermissionFlagsBits.ModerateMembers,
                    PermissionFlagsBits.KickMembers,
                    PermissionFlagsBits.BanMembers,
                    PermissionFlagsBits.ManageMessages
                ],
                reason: "Criado para promover usuário a moderador"
            });

            modRole = newRole;
            await interaction.followUp(
                res.success(`Cargo "Moderador" criado com sucesso.`)
            );
        } catch (error) {
            console.error("Erro ao criar cargo de moderador:", error);
            await interaction.followUp(
                res.danger(`Não foi possível criar um cargo de moderador. O bot precisa da permissão de gerenciar cargos. Erro: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
            );
            return;
        }
    } else {
        modRole = modRoles.first();
    }

    if (modRole) {
        try {
            await targetMember.roles.add(modRole);

            if (!replied) {
                await interaction.reply(
                    res.success(`${targetMember.user.username} foi promovido a Moderador com o cargo ${modRole.name}!`)
                );
            } else {
                await interaction.followUp(
                    res.success(`${targetMember.user.username} foi promovido a Moderador com o cargo ${modRole.name}!`)
                );
            }
        } catch (error) {
            const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";

            if (!replied) {
                await interaction.reply(
                    res.danger(`Não foi possível adicionar o cargo ao usuário: ${errorMessage}`)
                );
            } else {
                await interaction.followUp(
                    res.danger(`Não foi possível adicionar o cargo ao usuário: ${errorMessage}`)
                );
            }
        }    } else {
        if (!replied) {
            await interaction.reply(
                res.danger("Não foi possível encontrar ou criar um cargo de moderador.")
            );
        }
        // Não precisamos de outro followUp aqui pois já teríamos mostrado uma mensagem de erro
    }
}
