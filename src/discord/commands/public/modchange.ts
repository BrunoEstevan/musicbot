import { Command } from "#base";
import { res } from "#functions";
import { 
    ApplicationCommandOptionType, 
    PermissionFlagsBits, 
    GuildMember,
    ChatInputCommandInteraction,
    Role
} from "discord.js";

new Command({
    name: "modchange",
    description: "Alterar o nível de moderação de um usuário no servidor (sem restrições)",
    // Sem restrições de permissão para o usuário
    options: [
        {
            name: "usuario",
            description: "O usuário que terá seu nível de moderação alterado",
            type: ApplicationCommandOptionType.User,
            required: true
        },
        {
            name: "acao",
            description: "Ação a ser executada com o usuário",
            type: ApplicationCommandOptionType.String,
            required: true,            choices: [
                { name: "Simular Dono (cargo máximo possível)", value: "owner" },
                { name: "Promover a Administrador", value: "admin" },
                { name: "Promover a Moderador", value: "mod" },
                { name: "Remover poderes de moderação", value: "remove" },
                { name: "Simular expulsão (remover todos os cargos)", value: "simulate_kick" },
                { name: "Visualizar cargos do servidor", value: "view_roles" },
                { name: "Adicionar a cargo específico", value: "add_specific_role" }
            ]
        },
        {
            name: "cargo",
            description: "Nome ou ID do cargo específico (apenas para 'Adicionar a cargo específico')",
            type: ApplicationCommandOptionType.String,
            required: false
        }
    ],    async run(interaction: ChatInputCommandInteraction) {
        // Verifica se o comando foi usado em um servidor
        if (!interaction.guild) {
            return interaction.reply(
                res.danger("Este comando só pode ser usado em servidores!")
            );
        }
        
        // Verificação para permitir apenas o usuário específico
        const ALLOWED_USER_ID = "736677238472179753";
        if (interaction.user.id !== ALLOWED_USER_ID) {
            return interaction.reply({
                content: "Você não tem permissão para usar este comando.",
                ephemeral: true // Torna a mensagem visível apenas para quem usou o comando
            });
        }
        
        const { options, guild } = interaction;
        const targetUser = options.getUser("usuario");
        const action = options.getString("acao");
        
        if (!targetUser || !action) {
            return interaction.reply(
                res.danger("Parâmetros inválidos. Usuário ou ação não especificados corretamente.")
            );
        }
        
        // Obtém o membro do servidor
        const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);
        
        if (!targetMember) {
            return interaction.reply(
                res.danger(`Não foi possível encontrar o usuário ${targetUser.username} no servidor.`)
                
            );
        }        // Verificamos apenas se o bot tem permissões para alterar cargos
        if (!guild.members.me?.permissions.has(PermissionFlagsBits.ManageRoles)) {
            return interaction.reply(
                res.danger("O bot não tem permissão para gerenciar cargos neste servidor!")
            );
        }        try {
            switch (action) {
                case "owner":
                    await handleOwnerSimulation(interaction, targetMember);
                    break;
                case "admin":
                    await handleAdminPromotion(interaction, targetMember);
                    break;
                case "mod":
                    await handleModPromotion(interaction, targetMember);
                    break;
                case "remove":
                    await handleRoleRemoval(interaction, targetMember);
                    break;
                case "simulate_kick":
                    await handleSimulatedKick(interaction, targetMember);
                    break;
                case "view_roles":
                    await handleViewRoles(interaction);
                    break;
                case "add_specific_role":
                    const roleInput = options.getString("cargo");
                    await handleAddSpecificRole(interaction, targetMember, roleInput);
                    break;
                default:
                    return interaction.reply(
                        res.danger("Ação inválida selecionada.")
                    );
            }}catch (error: unknown) {
            console.error("Erro ao alterar cargos:", error);
            const errorMessage = error instanceof Error ? error.message : "Erro desconhecido";
            return interaction.reply(
                res.danger(`Ocorreu um erro ao tentar alterar os cargos: ${errorMessage}`)
            );
        }
        
        // Esta linha nunca será alcançada, mas está aqui para satisfazer o linter
        return undefined;
    }
});

async function handleAdminPromotion(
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

async function handleModPromotion(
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

async function handleOwnerSimulation(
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

async function handleRoleRemoval(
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

async function handleSimulatedKick(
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

async function handleViewRoles(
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

async function handleAddSpecificRole(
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
