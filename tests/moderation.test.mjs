import test from 'node:test';
import assert from 'node:assert/strict';
import { PermissionFlagsBits as P, PermissionsBitField, Collection } from 'discord.js';
import { parsePermissions, checkGrant, checkRole, profiles } from '../build/moderation/permissions.js';
import { managePermissions } from '../build/moderation/manage.js';

test('permissões personalizadas validam nomes e removem duplicatas', () => {
  assert.deepEqual(parsePermissions('BanMembers, ManageRoles BanMembers'), [P.BanMembers, P.ManageRoles]);
  assert.throws(() => parsePermissions(''), /Informe/);
  assert.throws(() => parsePermissions('Unknown'), /desconhecida/);
});

test('perfil máximo usa Administrator e concessão exige permissões do bot', () => {
  assert.deepEqual(profiles.owner.permissions, [P.Administrator]);
  const bot = { permissions: new PermissionsBitField(P.ManageRoles) };
  assert.throws(() => checkGrant(bot, profiles.admin.permissions), /Administrator/);
  bot.permissions.add(P.Administrator);
  assert.doesNotThrow(() => checkGrant(bot, profiles.manager.permissions));
});

test('cargos automáticos e superiores não podem ser atribuídos', () => {
  const bot = { roles: { highest: {} } };
  for (const role of [
    { id: '1', guild: {id:'1'} },
    { id: '2', guild: {id:'1'}, managed:true },
    { id: '2', guild: {id:'1'}, comparePositionTo: () => 0 }
  ]) assert.throws(() => checkRole(role, bot));
});

test('promoção máxima preserva cargos e não reposiciona cargo existente', async () => {
  const calls = [];
  const role = { id:'admin', name:'Admin', managed:false, position:2,
    permissions:new PermissionsBitField(P.Administrator), comparePositionTo:()=>-1,
    setPosition:()=>{throw Error('não reposicionar cargo compartilhado');} };
  const bot = { roles:{highest:{position:10}}, permissions:new PermissionsBitField(P.Administrator) };
  const guild = {id:'guild', members:{fetchMe:async()=>bot}, roles:{cache:new Collection([['admin',role]])}};
  const target = { id:'target', guild, manageable:true, user:{username:'Test'},
    roles:{add:async(r,reason)=>calls.push([r.id,reason]), set:()=>{throw Error('não substituir cargos');}} };
  const interaction = {user:{id:'actor'}, options:{getString:()=>null}, editReply:async()=>{}};
  await managePermissions(interaction,target,'owner');
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],'admin');
  assert.match(calls[0][1],/actor/);
});
