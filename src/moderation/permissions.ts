import { PermissionFlagsBits as P, PermissionsBitField, type GuildMember, type Role } from 'discord.js';

export const profiles = {
  admin: { name: 'Administrador', permissions: [P.Administrator] },
  owner: { name: 'Administração máxima', permissions: [P.Administrator] },
  mod: { name: 'Moderador', permissions: [P.ModerateMembers, P.KickMembers, P.BanMembers,
    P.ManageMessages, P.ManageThreads, P.ManageNicknames, P.ViewAuditLog,
    P.MuteMembers, P.DeafenMembers, P.MoveMembers] },
  manager: { name: 'Gestor', permissions: [P.ManageGuild, P.ManageRoles, P.ManageChannels,
    P.ManageWebhooks, P.ManageGuildExpressions, P.ManageEvents, P.ViewAuditLog] },
  voice: { name: 'Gestor de voz', permissions: [P.Connect, P.Speak, P.MuteMembers,
    P.DeafenMembers, P.MoveMembers, P.PrioritySpeaker, P.ManageChannels] }
};

export function parsePermissions(input: string): bigint[] {
  const names = [...new Set(input.split(/[,\s]+/).filter(Boolean))];
  if (!names.length) throw new Error('Informe os nomes das permissões, separados por vírgula.');
  return names.map(name => {
    if (!Object.hasOwn(P, name)) throw new Error(`Permissão desconhecida "${name}". Use nomes como ManageRoles, BanMembers ou Administrator.`);
    return P[name as keyof typeof P];
  });
}

export function checkGrant(bot: GuildMember, permissions: readonly bigint[]) {
  if (!bot.permissions.has(P.ManageRoles)) throw new Error('O bot precisa de ManageRoles.');
  const missing = new PermissionsBitField(permissions).toArray().filter(name => !bot.permissions.has(P[name]));
  if (missing.length) throw new Error('O bot não pode conceder permissões que não possui. Faltam ' + missing.join(', '));
}

export function checkRole(role: Role, bot: GuildMember) {
  if (role.id === role.guild.id || role.managed || role.comparePositionTo(bot.roles.highest) >= 0)
    throw new Error('Esse cargo é automático, @everyone ou está acima/na mesma posição do cargo do bot.');
}

export const moderationPermissions = [P.Administrator, P.ModerateMembers, P.KickMembers,
  P.BanMembers, P.ManageMessages, P.ManageRoles, P.ManageGuild, P.ManageChannels,
  P.ManageWebhooks, P.MuteMembers, P.DeafenMembers, P.MoveMembers, P.ManageThreads];
