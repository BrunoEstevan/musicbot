import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { Client } from "discord.js";
import { SpotifyExtractor, SoundCloudExtractor } from "@discord-player/extractor";
import { YoutubeSabrExtractor } from "discord-player-googlevideo";

test("inicializa extratores e carrega os comandos antes do login", async t => {
  for (const key of ["BOT_TOKEN", "GOOGLE_CSE_ID", "GEMINI_API_KEY", "GOOGLE_API_KEY"]) process.env[key] = "offline";
  delete process.env.WEBHOOK_LOGS_URL;
  const { YoutubeSmartExtractor, HybridYoutubeBridge } = await import("#extractors");
  const { Command } = await import("#base");
  const started = [];
  const listeners = new Map(["exit", "uncaughtException", "unhandledRejection"].map(key => [key, process.listeners(key)]));
  let client;
  t.after(async () => {
    // O teste nao deve disparar o reinicio automatico do bot.
    for (const [key, previous] of listeners)
      for (const fn of process.listeners(key)) if (!previous.includes(fn)) process.off(key, fn);
    await client?.player.destroy();
    await client?.destroy();
  });
  for (const provider of [YoutubeSmartExtractor, YoutubeSabrExtractor, SpotifyExtractor, SoundCloudExtractor]) {
    t.mock.method(provider.prototype, "activate", async () => {
      await new Promise(resolve => setImmediate(resolve));
      started.push(provider.identifier);
    });
    t.mock.method(provider.prototype, "deactivate", async () => {});
  }
  t.mock.method(Client.prototype, "login", async function () {
    client = this;
    assert.equal(started.length, 4);
    assert.ok(this.player.extractors.store.has(HybridYoutubeBridge.identifier));
    return "offline";
  });
  await import("../build/index.js");
  assert.ok(client);
  const names = [];
  await Command.register({
    client: { guilds: { cache: new Map() }, application: { commands: { set: async commands => {
      names.push(...commands.map(command => command.name));
      return {size:names.length};
    } } } },
    addMessage() {}
  });
  const expected = ["lyrics", "music", "musicplayer", "regiao", "restart", "voice-control"];
  for (const [file, name] of [["cristianoronaldo", "cris"], ["modchange", "modchange"], ["noafk", "noafk"]]) {
    if (existsSync(new URL(`../src/discord/commands/public/${file}.ts`, import.meta.url))) expected.push(name);
  }
  assert.deepEqual(names.sort(), expected.sort());
});
