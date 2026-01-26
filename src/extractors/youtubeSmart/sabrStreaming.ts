import type { Innertube } from 'youtubei.js';
import type { Readable } from 'node:stream';
import { PoTokenCache } from './poTokenCache.js';
import { generateColdStartPoToken, invalidatePoMinter } from '../util/poTokenGenerator.js';

export type SabrStartResult = {
  stream: Readable;
  usedSabr: boolean;
};

export type SabrOptions = {
  identifier: string;
  language?: string;
  quality?: 'best' | 'high' | 'medium' | 'low';
  disableSabrUntilRef: { value: number };
  poTokenCache: PoTokenCache;
  onLog?: (message: string, extra?: unknown) => void;
};

function qualityToClientValue(q?: SabrOptions['quality']): string | undefined {
  switch (q) {
    case 'best':
      return 'hd2160';
    case 'high':
      return 'hd1080';
    case 'medium':
      return 'hd720';
    case 'low':
      return 'medium';
    default:
      return undefined;
  }
}

export async function startSabrStreamWithTokenRotation(
  // Este helper é opcional e não é usado pelo fluxo principal hoje.
  // Mantemos tipagem permissiva para não acoplar ao tipo real do youtubei.js.
  video: any,
  _innertube: Innertube,
  opts: SabrOptions
): Promise<SabrStartResult | null> {
  const now = Date.now();
  if (opts.disableSabrUntilRef.value > now) {
    opts.onLog?.(`[SABR] Desabilitado temporariamente (até ${new Date(opts.disableSabrUntilRef.value).toISOString()})`);
    return null;
  }

  // token inicial (pode estar cacheado)
  let poToken = await opts.poTokenCache.getOrMint(opts.identifier);

  // Se falhou, tenta cold-start pra destravar fluxo.
  if (!poToken) {
    generateColdStartPoToken(opts.identifier);
    poToken = await opts.poTokenCache.forceMint(opts.identifier);
  }

  if (!poToken) {
    opts.onLog?.('[SABR] Falha ao obter PoToken; caindo para fallback');
    return null;
  }

  const spsListener = async (status: number) => {
    // 1 = ok, 2 = precisa renovar, 3 = token inválido/expirou
    opts.onLog?.(`[SABR] Stream protection status: ${status}`);

    if (status === 2) {
      generateColdStartPoToken(opts.identifier);
      const refreshed = await opts.poTokenCache.forceMint(opts.identifier);
      if (refreshed) poToken = refreshed;
    }

    if (status === 3) {
      invalidatePoMinter();
      opts.poTokenCache.invalidate(opts.identifier);
      // backoff pequeno pra não ficar em loop de reinit
      opts.disableSabrUntilRef.value = Date.now() + 30_000;
    }
  };

  try {
    const stream: Readable = await video.download({
      type: 'audio',
      quality: qualityToClientValue(opts.quality),
      client: 'WEB',
      format: 'mp4',
      po_token: poToken,
      // language no youtubei.js é usado em alguns requests; mantemos por compat
      language: opts.language,
    });

    // O stream retornado é um SabrStream (Readable). Eventos são úteis.
    // Evita crash em 'error' não tratado.
    stream.on('error', (err: unknown) => {
      opts.onLog?.('[SABR] Stream error; desabilitando temporariamente', err);
      opts.disableSabrUntilRef.value = Date.now() + 60_000;
    });

    // youtubei.js/stream pode emitir SPS updates
    (stream as any).on('streamProtectionStatusUpdate', (status: number) => {
      void spsListener(status);
    });

    return { stream, usedSabr: true };
  } catch (err) {
    opts.onLog?.('[SABR] Erro ao iniciar stream SABR; fallback', err);
    opts.disableSabrUntilRef.value = Date.now() + 60_000;
    return null;
  }
}
