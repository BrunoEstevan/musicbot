import test from "node:test";
import assert from "node:assert/strict";
import { QueueRepeatMode as Mode, Track, GuildQueueEvent } from "discord-player";
import { EventEmitter } from "node:events";
import { setPaused, skip } from "../build/music/playback.js";
import { voiceProtection } from "../build/moderation/voice.js";
import { musicOptions } from "../build/discord/music/options.js";

for (const key of ["BOT_TOKEN", "GOOGLE_CSE_ID", "GEMINI_API_KEY", "GOOGLE_API_KEY"]) process.env[key] = "offline";
delete process.env.WEBHOOK_LOGS_URL;
const { handleMusicButton } = await import("../build/discord/music/buttons.js");
const { play, searchOrder, normalizeQuery } = await import("../build/music/play.js");
const { HybridYoutubeBridge } = await import("../build/extractors/HybridYoutubeBridge.js");
const { setupLazyBridge } = await import("../build/discord/events/music/lazyBridge.js");

function queue(size = 0) {
  return {
    currentTrack: { title: "Test" }, tracks: { size }, repeatMode: Mode.OFF,
    setRepeatMode(mode) { this.repeatMode = mode; },
    node: {
      paused: false, skipped: 0, stopped: false,
      isPaused() { return this.paused; },
      pause() { this.paused = true; },
      resume() { this.paused = false; },
      stop() { this.stopped = true; },
      skip() { this.skipped++; }
    }
  };
}

test("music conserva os doze subcomandos", () => {
  assert.deepEqual(musicOptions.map(o => o.name), ["play","pause","resume","stop","repeat",
    "autoplay","skip","queue","shuffle","clear","volume","select"]);
});

test("pausa e retomada idempotentes", () => {
  const q = queue();
  assert.equal(setPaused(q, true), true);
  assert.equal(setPaused(q, true), false);
  assert.equal(setPaused(q, false), true);
  assert.equal(q.node.paused, false);
});

test("skip no fim da fila respeita o modo", () => {
  const q = queue();
  assert.equal(skip(q).status, "stopped");
  assert.equal(q.node.stopped, true);
  const auto = queue();
  auto.repeatMode = Mode.AUTOPLAY;
  assert.equal(skip(auto).status, "skipped");
  assert.equal(auto.node.stopped, false);
});

test("skip valida quantidade antes de alterar a fila", () => {
  const q = queue(2);
  assert.equal(skip(q, 4).status, "invalid");
  assert.equal(q.node.skipped, 0);
  assert.equal(skip(q, 2).count, 2);
  assert.equal(q.node.skipped, 2);
});

test("botao skip usa uma resposta inicial e um aviso adicional", async () => {
  const q = queue();
  q.node.skip = () => { q.currentTrack = null; };
  const calls = [];
  await handleMusicButton({
    customId: "music/control/skip", guild: { id: "1" }, member: { voice: { channel: {} } },
    client: { player: { queues: { cache: new Map([["1", q]]) } } },
    reply: () => calls.push("reply"), update: () => calls.push("update"),
    followUp: () => calls.push("followUp")
  });
  assert.deepEqual(calls, ["update", "followUp"]);
  assert.equal(q.repeatMode, Mode.AUTOPLAY);
});

test("protecoes de voz independentes por servidor", () => {
  voiceProtection("a").protectedUsers.add("person");
  voiceProtection("a").userLastChannels.set("person", "channel");
  assert.equal(voiceProtection("b").protectedUsers.has("person"), false);
  assert.equal(voiceProtection("b").userLastChannels.get("person"), undefined);
});

test("YouTube Music e ordem das fontes", () => {
  assert.equal(normalizeQuery("https://music.youtube.com/watch?v=e_DTZHiJaBk&list=1"),
    "https://www.youtube.com/watch?v=e_DTZHiJaBk");
  const order = searchOrder("soundcloud");
  assert.equal(order[0], "soundcloud");
  assert.equal(new Set(order).size, order.length);
});

test("playlist Spotify conecta uma vez e inicia pela primeira faixa", async () => {
  const calls = [];
  const q = { connect: id => calls.push(id), addTrack: t => calls.push(t.title),
    node: { isPlaying: () => false, play: () => calls.push("play") } };
  const bridge = { handle: async () => ({ tracks: [{title:"one"}, {title:"two"}], playlist: {} }) };
  const player = { extractors: { store: new Map([[HybridYoutubeBridge.identifier, bridge]]) },
    queues: { cache: new Map(), create: () => q } };
  const result = await play({ client: {player}, guild:{id:"1"}, voiceChannel:{id:"voice"} },
    {}, "https://open.spotify.com/playlist/123", null, null);
  assert.equal(result.spotify, true);
  assert.deepEqual(calls, ["voice", "one", "play", "two"]);
});

test("cache Spotify gera uma Track por pedido sem trocar o solicitante", async () => {
  let searches = 0;
  const player = { search: async (_, options) => {
    searches++;
    return { tracks: [new Track(player, {title:"Example", author:"Artist", duration:"3:32",
      url:"https://youtu.be/e_DTZHiJaBk", requestedBy:options.requestedBy, source:"youtube"})] };
  }};
  const bridge = new HybridYoutubeBridge({player});
  const spotify = new Track(player, {title:"Example", author:"Artist", duration:"3:32", url:"https://open.spotify.com/track/1"});
  const a = await bridge.bridgeTrack(spotify, {requestedBy:{id:"A"}});
  const count = searches;
  const b = await bridge.bridgeTrack(spotify, {requestedBy:{id:"B"}});
  assert.ok(a && b);
  assert.notEqual(a,b);
  assert.equal(searches,count);
  assert.equal(a.requestedBy.id, "A");
  assert.equal(b.requestedBy.id, "B");
  assert.equal(a.url,b.url);
  player.events = new EventEmitter();
  player.extractors = {store:new Map([[HybridYoutubeBridge.identifier, bridge]])};
  setupLazyBridge(player);
  await player.events.listeners(GuildQueueEvent.AudioTrackAdd)[0]({player}, spotify);
  assert.equal(spotify.source, "youtube");
  assert.equal(spotify.url, a.url);
});
