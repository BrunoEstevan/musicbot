import { Command } from "#base";
import { res } from "#functions";
import {
    ApplicationCommandOptionType,
    PermissionFlagsBits,
    type ChatInputCommandInteraction
} from "discord.js";

import { managePermissions } from "../../../moderation/manage.js";

new Command({
    name: "modchange",
    description: "Gerenciar cargos, perfis e permissões de um membro",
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
            required: true,
            choices: [
                { name: "Perfil de gestão", value: "manager" },
                { name: "Perfil de gestão de voz", value: "voice" },
                { name: "Permissões personalizadas", value: "custom" },
                { name: "Diagnóstico de permissões", value: "diagnose" },
                { name: "Remover cargo específico", value: "remove_specific_role" },
                { name: "Administração máxima (preservar cargos)", value: "owner" },
                { name: "Promover a Administrador", value: "admin" },
                { name: "Promover a Moderador", value: "mod" },
                { name: "Remover poderes de moderação", value: "remove" },
                { name: "Remover cargos gerenciáveis", value: "simulate_kick" },
                { name: "Visualizar cargos do servidor", value: "view_roles" },
                { name: "Adicionar a cargo específico", value: "add_specific_role" }
            ]
        },
        {
            name: "cargo",
            description: "Nome, ID ou menção do cargo a adicionar ou remover",
            type: ApplicationCommandOptionType.String,
            required: false
        },
        {
            name: "permissoes",
            description: "Perfil personalizado, ex. ManageRoles, BanMembers (separados por vírgula)",
            type: ApplicationCommandOptionType.String,
            maxLength: 1000
        },
        {
            name: "motivo",
            description: "Motivo para o log de auditoria do Discord",
            type: ApplicationCommandOptionType.String,
            maxLength: 300
        }
    ],
    async run(interaction: ChatInputCommandInteraction) {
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
        await interaction.deferReply({ ephemeral: true });
        try {
            const actor = await guild.members.fetch(interaction.user.id);
            if (actor.id !== guild.ownerId && !actor.permissions.has(PermissionFlagsBits.Administrator)) {
                return interaction.editReply("Sua conta precisa de Administrador neste servidor para conceder esses perfis.");
            }
            await guild.roles.fetch();
            const target = await guild.members.fetch(options.getUser("usuario", true).id);
            if (target.id !== actor.id && actor.id !== guild.ownerId &&
                (target.id === guild.ownerId || actor.roles.highest.comparePositionTo(target.roles.highest) <= 0)) {
                return interaction.editReply("O alvo precisa estar abaixo do seu cargo mais alto.");
            }
            return await managePermissions(interaction, target, options.getString("acao", true));
        } catch (error) {
            const message = error instanceof Error ? error.message : "Erro desconhecido";
            console.error("[modchange]", message);
            return interaction.editReply({ content: ("Não foi possível concluir a ação. " + message).slice(0, 1900),
                allowedMentions: { parse: [] } });
        }
    }
});
