import { Client } from "discord.js";
import { Player, QueryType } from "discord-player";
import { SpotifyExtractor } from "@discord-player/extractor";
import { YoutubeSabrExtractor } from "discord-player-googlevideo";
import { HybridYoutubeBridge } from "../src/extractors/HybridYoutubeBridge.js";

// Ajuste suas credenciais via ambiente antes de executar
const clientId = process.env.SPOTIFY_CLIENT_ID!;
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET!;

if (!clientId || !clientSecret) {
  console.error("Defina SPOTIFY_CLIENT_ID e SPOTIFY_CLIENT_SECRET no ambiente.");
  process.exit(1);
}

const query = process.argv.slice(2).join(" ");
if (!query) {
  console.error("Uso: tsx scripts/spotify-probe.ts \"<spotify url ou nome>\"");
  process.exit(1);
}

// Detecta engine spotify correta
const isSpotify = query.includes("spotify.com");
const engine = isSpotify
  ? query.includes("/track/")
    ? QueryType.SPOTIFY_SONG
    : query.includes("/playlist/")
    ? QueryType.SPOTIFY_PLAYLIST
    : QueryType.SPOTIFY_ALBUM
  : QueryType.SPOTIFY_SEARCH;

async function main() {
  console.log(`Testing query: ${query}`);
  console.log(`Engine: ${engine}\n`);

  const discordClient = new Client({ intents: [] });
  const player = Player.create(discordClient, {});

  await player.extractors.register(YoutubeSabrExtractor, {});
  await player.extractors.register(SpotifyExtractor, { clientId, clientSecret });
  await player.extractors.register(HybridYoutubeBridge, {});

  // Usa o Hybrid direto para URLs do Spotify
  if (isSpotify) {
    const hybrid = Array.from(player.extractors.store.values()).find(
      (e) => e.constructor.name === "HybridYoutubeBridge"
    )!;
    const result = await hybrid.handle(query, {
      requestedBy: null as any,
      query,
      type: engine
    } as any);

    // imprime resultado
    if (!result.tracks.length) {
      console.log("Nenhuma faixa bridged.");
      return;
    }
    console.log(`Bridged ${result.tracks.length} track(s)`);
    for (const t of result.tracks.slice(0, 5)) {
      console.log(`[${t.duration}] ${t.author} - ${t.title} | ${t.url}`);
    }
    return;
  }

  // fallback normal
  const res = await player.search(query, { searchEngine: engine });

  if (!res.hasTracks()) {
    console.log("Nenhuma faixa encontrada.");
    return;
  }

  if (res.playlist) {
    console.log(`\n=== PLAYLIST RESULT ===`);
    console.log(`Title: ${res.playlist.title}`);
    console.log(`Tracks: ${res.tracks.length}`);
    console.log(`URL: ${res.playlist.url}\n`);
    
    for (const t of res.tracks.slice(0, 10)) {
      console.log(`[${t.duration}] ${t.author} - ${t.title}`);
      console.log(`  Source: ${t.source} | ${t.url}\n`);
    }
  } else {
    const t = res.tracks[0];
    console.log("\n=== TOP MATCH ===");
    console.log(`Title: ${t.title}`);
    console.log(`Author: ${t.author}`);
    console.log(`Duration: ${t.duration}`);
    console.log(`Source: ${t.source}`);
    console.log(`URL: ${t.url}`);
    
    // Mostra metadados do Spotify se existirem
    if ((t as any).spotifyMetadata) {
      console.log('\nSpotify Metadata:');
      console.log((t as any).spotifyMetadata);
    }
    
    // Mostra alternativas
    const alts = res.tracks.slice(1, 5);
    if (alts.length) {
      console.log("\n=== ALTERNATIVES ===");
      alts.forEach((x, i) => {
        console.log(`\n${i + 1}. ${x.title}`);
        console.log(`   Author: ${x.author}`);
        console.log(`   Duration: ${x.duration}`);
        console.log(`   Source: ${x.source}`);
        console.log(`   URL: ${x.url}`);
      });
    }
  }
}

main().catch((e) => {
  console.error("\n❌ Erro no probe:", e);
  process.exit(1);
});