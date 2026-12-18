import { res } from "#functions";
import { ChatInputCommandInteraction, GuildMember, PermissionFlagsBits, Role } from "discord.js";

export async function handleRoleRemoval(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember
): Promise<void> {

    // Identificar cargos de moderação
    const modRoles = targetMember.roles.cache.filter(
        (role: Role) => role.permissions.has(PermissionFlagsBits.ModerateMembers) ||
                role.permissions.has(PermissionFlagsBits.Administrator)
    );

    if (!modRoles.size) {
        await interaction.reply(
            res.warning(`${targetMember.user.username} não possui nenhum cargo de moderação para ser removido.`)
        );
        return;
    }

    // Remove todos os cargos de moderação
    await targetMember.roles.remove([...modRoles.keys()]);

    await interaction.reply(
        res.success(`Todos os cargos de moderação foram removidos de ${targetMember.user.username}.`)
    );
}

export async function handleSimulatedKick(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember
): Promise<void> {
    const { guild } = interaction;

    if (!guild) {
        await interaction.reply(res.danger("Servidor não encontrado."));
        return;
    }

    try {
        // Verificar se o usuário tem cargos para remover
        const userRoles = targetMember.roles.cache.filter(role => role.id !== guild.id); // Filtra o cargo @everyone

        if (userRoles.size === 0) {
            await interaction.reply(
                res.warning(`${targetMember.user.username} não possui nenhum cargo para remover.`)
            );
            return;
        }

        // Lista todos os cargos que serão removidos
        const roleNames = userRoles.map(role => role.name).join(", ");

        // Remove todos os cargos, mantendo apenas @everyone
        await targetMember.roles.remove([...userRoles.keys()]);

        // Notifica sobre a "simulação de expulsão"
        await interaction.reply(
            res.success(`Simulação de expulsão concluída. Todos os cargos foram removidos de ${targetMember.user.username}.\n\nCargos removidos: ${roleNames}\n\n**Nota:** O dono do servidor não pode ser realmente expulso pela API do Discord. Esta ação apenas removeu seus cargos.`)
        );
    } catch (error) {
        console.error("Erro na simulação de expulsão:", error);
        await interaction.reply(
            res.danger(`Ocorreu um erro ao tentar remover os cargos: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
        );
    }
}

export async function handleViewRoles(
    interaction: ChatInputCommandInteraction
): Promise<void> {
    const { guild } = interaction;

    if (!guild) {
        await interaction.reply(res.danger("Servidor não encontrado."));
        return;
    }

    try {
        // Busca todos os cargos do servidor, exceto @everyone
        const roles = guild.roles.cache
            .filter(role => role.id !== guild.id) // Remove @everyone
            .sort((a, b) => b.position - a.position); // Ordena por posição (mais alto primeiro)

        if (roles.size === 0) {
            await interaction.reply(
                res.warning("Este servidor não possui nenhum cargo além do @everyone.")
            );
            return;
        }

        // Criar lista formatada dos cargos
        const roleList = roles.map(role => {
            const manageable = role.position < guild.members.me!.roles.highest.position ? "✅" : "❌";
            const permissions = [];

            if (role.permissions.has(PermissionFlagsBits.Administrator)) permissions.push("Admin");
            if (role.permissions.has(PermissionFlagsBits.ModerateMembers)) permissions.push("Mod");
            if (role.permissions.has(PermissionFlagsBits.ManageGuild)) permissions.push("Gerenciar");

            const permText = permissions.length > 0 ? ` [${permissions.join(", ")}]` : "";

            return `${manageable} **${role.name}** (ID: \`${role.id}\`)${permText}\n   └ Posição: ${role.position} | Membros: ${role.members.size}`;
        }).join("\n\n");

        // Dividir em chunks se for muito longo
        const chunks = [];
        let currentChunk = "**📋 Cargos do Servidor:**\n\n";
        currentChunk += "✅ = Bot pode gerenciar | ❌ = Bot não pode gerenciar\n\n";

        const lines = roleList.split("\n\n");

        for (const line of lines) {
            if ((currentChunk + line + "\n\n").length > 1900) {
                chunks.push(currentChunk);
                currentChunk = line + "\n\n";
            } else {
                currentChunk += line + "\n\n";
            }
        }

        if (currentChunk.trim()) {
            chunks.push(currentChunk);
        }

        // Enviar primeiro chunk como reply
        await interaction.reply({
            content: chunks[0],
            ephemeral: false
        });

        // Enviar chunks adicionais como followUp
        for (let i = 1; i < chunks.length; i++) {
            await interaction.followUp({
                content: chunks[i],
                ephemeral: false
            });
        }

    } catch (error) {
        console.error("Erro ao visualizar cargos:", error);
        await interaction.reply(
            res.danger(`Ocorreu um erro ao buscar os cargos: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
        );
    }
}

export async function handleAddSpecificRole(
    interaction: ChatInputCommandInteraction,
    targetMember: GuildMember,
    roleInput: string | null
): Promise<void> {
    const { guild } = interaction;

    if (!guild) {
        await interaction.reply(res.danger("Servidor não encontrado."));
        return;
    }

    if (!roleInput) {
        await interaction.reply(
            res.danger("Você precisa especificar o nome ou ID do cargo que deseja adicionar ao usuário.\n\nUse a opção 'Visualizar cargos do servidor' para ver os cargos disponíveis.")
        );
        return;
    }

    try {
        // Tentar encontrar o cargo por ID primeiro, depois por nome
        let targetRole = guild.roles.cache.get(roleInput);

        if (!targetRole) {
            // Buscar por nome (case insensitive)
            targetRole = guild.roles.cache.find(role =>
                role.name.toLowerCase() === roleInput.toLowerCase()
            );
        }

        if (!targetRole) {
            await interaction.reply(
                res.danger(`Cargo "${roleInput}" não encontrado no servidor.\n\nUse a opção 'Visualizar cargos do servidor' para ver os cargos disponíveis.`)
            );
            return;
        }

        // Verificar se é o cargo @everyone
        if (targetRole.id === guild.id) {
            await interaction.reply(
                res.danger("Não é possível adicionar o cargo @everyone a um usuário (todos já o possuem automaticamente).")
            );
            return;
        }

        // Verificar se o bot pode gerenciar este cargo
        if (targetRole.position >= guild.members.me!.roles.highest.position) {
            await interaction.reply(
                res.danger(`Não posso gerenciar o cargo "${targetRole.name}" pois ele está acima ou na mesma posição do meu cargo mais alto.\n\nPara resolver isso, mova meu cargo para uma posição mais alta nas configurações do servidor.`)
            );
            return;
        }

        // Verificar se o cargo é gerenciado por bot
        if (targetRole.managed) {
            await interaction.reply(
                res.danger(`O cargo "${targetRole.name}" é gerenciado automaticamente (provavelmente por outro bot) e não pode ser atribuído manualmente.`)
            );
            return;
        }

        // Verificar se o usuário já possui este cargo
        if (targetMember.roles.cache.has(targetRole.id)) {
            await interaction.reply(
                res.warning(`${targetMember.user.username} já possui o cargo "${targetRole.name}".`)
            );
            return;
        }

        // Adicionar o cargo ao usuário
        await targetMember.roles.add(targetRole);

        await interaction.reply(
            res.success(`✅ Cargo "${targetRole.name}" adicionado com sucesso a ${targetMember.user.username}!\n\n📊 **Informações do cargo:**\n└ Posição: ${targetRole.position}\n└ Membros com este cargo: ${targetRole.members.size}\n└ Cor: ${targetRole.hexColor}`)
        );

    } catch (error) {
        console.error("Erro ao adicionar cargo específico:", error);
        await interaction.reply(
            res.danger(`Ocorreu um erro ao tentar adicionar o cargo: ${error instanceof Error ? error.message : 'Erro desconhecido'}`)
        );
    }
}
