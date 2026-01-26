import { PassThrough } from 'node:stream';
import type { Innertube } from 'youtubei.js';
import { extractVideoId } from '../ids.js';
import { PoTokenCache } from '../poTokenCache.js';
import { startInnertubeDownloadFallback, startSabrStreamWithTokenRotation } from './googlevideoSabr.js';

export function createYoutubeAudioStream(args: {
  innertube: Innertube;
  poTokenCache: PoTokenCache;
  trackUrl: string;
  disableSabrUntil: { get(): number; set(v: number): void };
}): PassThrough {
  const { innertube, poTokenCache, trackUrl, disableSabrUntil } = args;

  const videoId = extractVideoId(trackUrl);
  if (!videoId) throw new Error('URL do YouTube inválida');

  const outputStream = new PassThrough();

  (async () => {
    const now = Date.now();

    // Se o SABR estiver instável, pula direto pro fallback por alguns minutos.
    if (now < disableSabrUntil.get()) {
      console.warn('[YoutubeSmartExtractor] SABR desabilitado temporariamente; usando fallback (Innertube.download)');
      await startInnertubeDownloadFallback({ innertube, videoId, outputStream });
      return;
    }

    try {
      await startSabrStreamWithTokenRotation({
        innertube,
        poTokenCache,
        videoId,
        outputStream,
        onSpsLog: (s) => console.log(`[YoutubeSmartExtractor] [SABR] Stream protection status: ${s}`)
      });
      return;
    } catch (err: any) {
      const msg = String(err?.message ?? err);
      const lower = msg.toLowerCase();
      const attestation = lower.includes('attestation required');
      const noMedia = lower.includes('no media parts or protocol updates');

      if (attestation || noMedia) {
        if (noMedia) poTokenCache.invalidate(videoId);
        console.warn('[YoutubeSmartExtractor] SABR instável (attestation/no-media); usando fallback (Innertube.download)');
        disableSabrUntil.set(Date.now() + 10 * 60 * 1000);

        try {
          await startInnertubeDownloadFallback({ innertube, videoId, outputStream });
          return;
        } catch (fallbackErr) {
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
