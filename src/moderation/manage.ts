import { PermissionFlagsBits as P, PermissionsBitField, type ChatInputCommandInteraction, type GuildMember } from 'discord.js';
import { checkGrant, checkRole, moderationPermissions, parsePermissions, profiles } from './permissions.js';

export async function managePermissions(interaction: ChatInputCommandInteraction, target: GuildMember, action: string) {
  const guild = target.guild;
  const bot = await guild.members.fetchMe();
  const reason = (`modchange por ${interaction.user.id} para ${target.id} — ` +
    (interaction.options.getString('motivo') || action)).slice(0, 512);
  const finish = (content: string) => interaction.editReply({ content, allowedMentions: { parse: [] } });

  if (action === 'diagnose') {
    const editable = guild.roles.cache.filter(r => r.id !== guild.id && !r.managed && r.comparePositionTo(bot.roles.highest) < 0);
    return finish(`Bot — ${bot.roles.highest.name}\nGerenciar cargos — ${bot.permissions.has(P.ManageRoles) ? 'sim' : 'não'}\n` +
      `Cargos abaixo do bot — ${editable.size}\nAlvo gerenciável — ${target.manageable ? 'sim' : 'não'}\n` +
      `Permissões efetivas do alvo — ${target.permissions.toArray().join(', ')}\n` +
      'Administrator concede permissões gerais. Propriedade do servidor e hierarquia de cargos continuam independentes.');
  }
  if (action === 'view_roles') {
    const rows = guild.roles.cache.filter(r => r.id !== guild.id).sort((a, b) => b.comparePositionTo(a))
      .map(r => `${r.editable ? '✅' : '❌'} ${r.name} — ${r.id}`);
    const chunks: string[] = ['Cargos do servidor\n'];
    for (const row of rows) {
      if (chunks[chunks.length - 1].length + row.length > 1800) chunks.push('');
      chunks[chunks.length - 1] += row + '\n';
    }
    await finish(chunks[0]);
    for (const content of chunks.slice(1)) await interaction.followUp({ content, ephemeral: true, allowedMentions: { parse: [] } });
    return;
  }
  if (!bot.permissions.has(P.ManageRoles)) throw new Error('O bot precisa de Gerenciar cargos.');
  if (!target.manageable) throw new Error('O alvo está protegido pela hierarquia. O cargo do bot precisa ficar acima do cargo do alvo.');

  if (action === 'add_specific_role' || action === 'remove_specific_role') {
    const input = interaction.options.getString('cargo')?.trim();
    if (!input) throw new Error('Informe o cargo por nome, ID ou menção.');
    const id = input.replace(/^<@&(\d+)>$/, '$1');
    const matches = guild.roles.cache.filter(r => r.name.toLowerCase() === input.toLowerCase());
    const role = guild.roles.cache.get(id) ?? (matches.size === 1 ? matches.first() : undefined);
    if (!role) throw new Error('Cargo não encontrado ou nome ambíguo. Informe o ID ou a menção.');
    checkRole(role, bot);
    if (action === 'add_specific_role') {
      checkGrant(bot, [role.permissions.bitfield]);
      await target.roles.add(role, reason);
    } else await target.roles.remove(role, reason);
    return finish(`Cargo ${role.name} ${action === 'add_specific_role' ? 'adicionado' : 'removido'} para ${target.user.username}.`);
  }
  if (action === 'remove' || action === 'simulate_kick') {
    const selected = target.roles.cache.filter(r => r.id !== guild.id &&
      (action === 'simulate_kick' || moderationPermissions.some(p => r.permissions.has(p))));
    const removable = selected.filter(r => !r.managed && r.comparePositionTo(bot.roles.highest) < 0);
    if (removable.size) await target.roles.remove([...removable.keys()], reason);
    return finish(`Cargos removidos — ${removable.size}. Cargos preservados por restrição — ${selected.size - removable.size}.\n` +
      'Permissões concedidas por @everyone ou por canais não são removidas por esta ação.');
  }

  const profile = profiles[action as keyof typeof profiles];
  if (!profile && action !== 'custom') throw new Error('Ação inválida.');
  const permissions = profile?.permissions ?? parsePermissions(interaction.options.getString('permissoes') || '');
  checkGrant(bot, permissions);
  const bits = new PermissionsBitField(permissions);
  const name = profile?.name ?? `Personalizado ${target.id}`;
  let role = guild.roles.cache.filter(r => !r.managed && r.id !== guild.id &&
    r.comparePositionTo(bot.roles.highest) < 0 && r.permissions.bitfield === bits.bitfield)
    .sort((a, b) => b.comparePositionTo(a)).first();
  const created = !role;
  if (!role) role = await guild.roles.create({ name, permissions: bits, reason });
  try {
    if (created && action === 'owner' && role.position < bot.roles.highest.position - 1)
      role = await role.setPosition(bot.roles.highest.position - 1, { reason });
    await target.roles.add(role, reason);
  } catch (error) {
    if (created) await role.delete(reason).catch(cleanup => console.error('[modchange] Cargo criado não removido', cleanup));
    throw error;
  }
  return finish(`${target.user.username} recebeu ${role.name}.\nPermissões — ${bits.toArray().join(', ')}.\n` +
    'Os outros cargos foram preservados. Esta ação não transfere a propriedade do servidor.');
}
