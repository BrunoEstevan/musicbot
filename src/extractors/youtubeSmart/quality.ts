import { pushToGenres } from './genres.js';
import type { Track } from 'discord-player';

export function normalizeArtist(artist: string): string {
  return artist
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*-\s*topic\s*$/i, '')
    .replace(/\s*-\s*vevo\s*$/i, '')
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function detectGenres(text: string, genres: string[] = []): string[] {
  return pushToGenres(text, genres);
}

/**
 * Calcula score de qualidade do vídeo (baseado no HybridYoutubeBridge)
 * Retorna valor negativo se o vídeo deve ser rejeitado
 */
export function calculateBestVideo(
  title: string,
  author: string,
  currentTrack?: Track
): number {
  let score = 0;

  // BÔNUS: Mesmo artista da música atual
  if (currentTrack) {
    const currentAuthorLower = normalizeArtist(currentTrack.author);
    const candidateAuthorLower = normalizeArtist(author);

    if (currentAuthorLower === candidateAuthorLower) {
      score += 55;
    } else if (
      candidateAuthorLower.includes(currentAuthorLower) ||
      currentAuthorLower.includes(candidateAuthorLower)
    ) {
      score += 50;
    }

    // BÔNUS: Mesmo gênero musical (detectado por keywords)
    const currentGenres = detectGenres(currentTrack.title + ' ' + currentTrack.author);
    const candidateGenres = detectGenres(title + ' ' + author);

    const commonGenres = currentGenres.filter((g) => candidateGenres.includes(g));
    if (commonGenres.length > 0) {
      score += 25 * commonGenres.length;
    }
  }

  // BÔNUS: Vídeos oficiais
  if (/\b(official|audio|video|topic|vevo)\b/i.test(title)) {
    score += 20;
  }
  if (/\b(topic|vevo|records|official|provided to youtube by)\b/i.test(author + ' ' + title)) {
    score += 30;
  }
  if (author.endsWith('- topic') || author.endsWith(' topic')) {
    score += 40;
  }

  // PENALIDADES: Conteúdo indesejado
  if (
    /\b(cover|remix|live|acoustic|piano|guitar|karaoke|instrumental|mashup|slowed|reverb|sped up|nightcore)\b/i.test(
      title
    )
  ) {
    score -= 65;
  }
  if (/\b(lyric|letra|lyrics|version|versao|extended|radio edit)\b/i.test(title)) {
    score -= 15;
  }
  if (/\b(reaction|review|tutorial|how to|analysis|explained)\b/i.test(title)) {
    score -= 50;
  }

  // REJEITAR: Mix/Playlist no título
  if (/\bmix\b/i.test(title) && !/\b(remix)\b/i.test(title)) {
    score -= 100;
  }

  if (/\b(as melhores|best of|top \d+|compilation|greatest hits)\b/i.test(title)) {
    score -= 80;
  }

  return score;
}
