import { PassThrough } from 'node:stream';
import type { Innertube } from 'youtubei.js';
import { extractVideoId } from '../ids.js';
import { PoTokenCache } from '../poTokenCache.js';
import { startInnertubeDownloadFallback, startSabrStreamWithTokenRotation } from './googlevideoSabr.js';

export function createYoutubeAudioStream(args: {
  innertube: Innertube;
  poTokenCache: PoTokenCache;
  trackUrl: string;
}): PassThrough {
  const { innertube, poTokenCache, trackUrl } = args;

  const videoId = extractVideoId(trackUrl);
  console.log('[AudioStream] extractVideoId:', videoId, 'de URL:', trackUrl);
  if (!videoId) throw new Error('URL do YouTube inválida');

  const outputStream = new PassThrough();

  let started = false;

  (async () => {
    try {
      console.log('[AudioStream] Iniciando SABR stream para videoId:', videoId);
      await startSabrStreamWithTokenRotation({
        innertube,
        poTokenCache,
        videoId,
        outputStream,
        onFirstChunk: () => { started = true; },
        onSpsLog: (s) => console.log(`[YoutubeSmartExtractor] [SABR] Stream protection status: ${s}`)
      });
      console.log('[AudioStream] SABR stream completado com sucesso para:', videoId);
      return;
    } catch (err: any) {
      console.error('[AudioStream] SABR stream ERRO para videoId:', videoId, '| Mensagem:', String(err?.message ?? err));
      const msg = String(err?.message ?? err);
      const lower = msg.toLowerCase();
      const attestation = lower.includes('attestation required');
      const noMedia = lower.includes('no media parts or protocol updates');
      const noDecipher = lower.includes('no valid url to decipher');
      const unplayable = lower.includes('unplayable') || lower.includes("this content isn't available");
      const streamingUnavailable = lower.includes('streaming url not available') || lower.includes('streaming configuration not available');

      const shouldFallback = attestation || noMedia || noDecipher || unplayable || streamingUnavailable;

      if (outputStream.destroyed) return;
      if (shouldFallback && !started) {
        if (noMedia || noDecipher || unplayable) poTokenCache.invalidate(videoId);
        console.warn('[YoutubeSmartExtractor] SABR falhou (' + (unplayable ? 'UNPLAYABLE' : noDecipher ? 'NO_DECIPHER' : attestation ? 'ATTESTATION' : noMedia ? 'NO_MEDIA' : 'STREAMING_UNAVAILABLE') + '); tentando fallback (Innertube.download)');

        try {
          console.log('[AudioStream] Tentando fallback Innertube.download para:', videoId);
          await startInnertubeDownloadFallback({ innertube, videoId, outputStream });
          console.log('[AudioStream] Fallback Innertube.download completado para:', videoId);
          return;
        } catch (fallbackErr: any) {
          console.error('[AudioStream] Fallback Innertube.download TAMBÉM FALHOU:', String(fallbackErr?.message ?? fallbackErr));
          if (!outputStream.destroyed) outputStream.destroy(fallbackErr as any);
          return;
        }
      }

      if (!outputStream.destroyed) outputStream.destroy(err);
      return;
    }
  })().catch((err) => {
    if (!outputStream.destroyed) outputStream.destroy(err);
  });

  return outputStream;
}
