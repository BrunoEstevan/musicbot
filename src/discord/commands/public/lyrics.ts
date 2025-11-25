import { Command } from "#base";
import { res } from "#functions";
import { ApplicationCommandOptionType, ChatInputCommandInteraction, GuildMember } from "discord.js";
import { Client as GeniusClient } from "genius-lyrics";
import fetch from "node-fetch";

const genius = new GeniusClient(process.env.GENIUS_API_KEY || undefined);

new Command({
  name: "lyrics",
  description: "Mostra a letra da música atual ou de uma consulta",
  options: [
    {
      name: "fonte",
      description: "Provedor de letras (padrão: auto)",
      type: ApplicationCommandOptionType.String,
      required: false,
      choices: [
        { name: "Auto", value: "auto" },
        { name: "Genius", value: "genius" },
        { name: "Musixmatch", value: "musixmatch" },
        { name: "Lyrics.ovh (fallback)", value: "ovh" }
      ]
    },
    {
      name: "query",
      description: "Título e/ou artista (se vazio usa a música atual)",
      type: ApplicationCommandOptionType.String,
      required: false
    }
  ],
  async run(interaction: ChatInputCommandInteraction) {
    const { guild, member, client, options } = interaction;

    if (!guild) return interaction.reply(res.danger("Este comando só pode ser usado em servidores!"));

    await interaction.deferReply({ ephemeral: true });

    const forceProvider = (options.getString("fonte") || "auto") as "auto" | "genius" | "musixmatch" | "ovh";
    const manualQuery = options.getString("query") || undefined;

    let title = "";
    let artist = "";
    let searchQuery = "";

    const player = (client as any).player;
    const queue = player?.nodes?.get(guild.id);

    if (!manualQuery) {
      if (!queue || !queue.currentTrack) {
        return interaction.editReply(res.warning("Nenhuma música tocando agora e nenhuma consulta fornecida."));
      }
      title = normalizeTitle(queue.currentTrack.title || "");
      artist = queue.currentTrack.author || "";
      searchQuery = buildQuery(title, artist);
    } else {
      const { t, a } = splitQuery(manualQuery);
      title = t;
      artist = a;
      searchQuery = buildQuery(title, artist);
    }

    try {
      const result = await getLyrics({ title, artist, query: searchQuery, provider: forceProvider });
      if (!result || !result.lyrics) {
        return interaction.editReply(res.warning("Lyrics not found."));
      }

      let lyricsText = result.lyrics
        .split("\n")
        .filter(line => !/^(\d+ Contributors|Lyrics|Embed)$/.test(line.trim()))
        .join("\n");

      const header = `🎶 ${result.title || title} — ${result.artist || artist}${result.provider ? ` • Fonte: ${result.provider}` : ""}${result.url ? `\n🔗 ${result.url}` : ""}\n\n`;
      const chunks = chunk(`${header}${lyricsText}`, 1900);

      await interaction.editReply({ content: chunks[0] });
      for (let i = 1; i < chunks.length; i++) {
        await interaction.followUp({ content: chunks[i], ephemeral: true });
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : "Erro desconhecido";
      console.error("[lyrics] erro:", error);
      return interaction.editReply(res.danger(`Erro ao buscar letras: ${message}`));
    }
  }
});

function normalizeTitle(s: string): string {
  return s
    .replace(/\(.*(official|video|audio|lyrics|lyric|clip|live).*?\)/gi, "")
    .replace(/\[.*(official|video|audio|lyrics|lyric|clip|live).*?\]/gi, "")
    .replace(/(feat\.|ft\.).*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function splitQuery(q: string): { t: string; a: string } {
  const parts = q.split(" - ");
  if (parts.length === 2) {
    // heurística simples
    if (parts[0].length > parts[1].length) return { t: parts[0], a: parts[1] };
    return { t: parts[1], a: parts[0] };
  }
  return { t: q, a: "" };
}

function buildQuery(title: string, artist: string): string {
  return [title, artist].filter(Boolean).join(" ");
}

async function getLyrics(params: {
  title: string;
  artist: string;
  query: string;
  provider: "auto" | "genius" | "musixmatch" | "ovh";
}): Promise<{ lyrics: string; title?: string; artist?: string; provider?: string; url?: string } | null> {
  const order = params.provider === "auto" ? ["genius", "musixmatch", "ovh"] : [params.provider];

  for (const prov of order) {
    try {
      if (prov === "genius") {
        const results = await genius.songs.search(params.query);
        if (results?.length) {
          const song = pickBest(results, params.title, params.artist);
          const lyrics = await song.lyrics();
          if (lyrics) {
            return { lyrics, title: song.title, artist: song.artist?.name, provider: "Genius", url: song.url };
          }
        }
      }

      if (prov === "musixmatch" && process.env.MUSIXMATCH_API_KEY) {
        const url = `https://api.musixmatch.com/ws/1.1/matcher.lyrics.get?q_track=${encodeURIComponent(params.title)}&q_artist=${encodeURIComponent(params.artist)}&apikey=${process.env.MUSIXMATCH_API_KEY}`;
        const r = await fetch(url);
        const j: any = await r.json();
        const body = j?.message?.body?.lyrics?.lyrics_body as string | undefined;
        if (body && body.trim()) {
          return { lyrics: body, title: params.title, artist: params.artist, provider: "Musixmatch" };
        }
      }

      if (prov === "ovh") {
        const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(params.artist || " ")}${params.artist ? "/" : ""}${encodeURIComponent(params.title)}`;
        const r = await fetch(url);
        if (r.ok) {
          const j: any = await r.json();
          if (j?.lyrics) {
            return { lyrics: j.lyrics as string, title: params.title, artist: params.artist, provider: "Lyrics.ovh" };
          }
        }
      }
    } catch {
      // tenta próximo provedor
    }
  }

  return null;
}

function pickBest(results: any[], title: string, artist: string): any {
  const norm = (s: string) => s?.toLowerCase().replace(/[^\w\s]/g, "").trim();
  const t = norm(title);
  const a = norm(artist);
  let best = results[0];
  let bestScore = -1;

  for (const s of results) {
    const st = norm(s.title);
    const sa = norm(s.artist?.name || "");
    const score = (t && st.includes(t) ? 2 : 0) + (a && sa.includes(a) ? 1 : 0);
    if (score > bestScore) {
      best = s;
      bestScore = score;
    }
  }
  return best;
}

function chunk(text: string, max: number): string[] {
  const parts: string[] = [];
  let cur = "";
  for (const line of text.split("\n")) {
    if ((cur + line + "\n").length > max) {
      parts.push(cur);
      cur = "";
    }
    cur += line + "\n";
  }
  if (cur.trim()) parts.push(cur);
  return parts;
}