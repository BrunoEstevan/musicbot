import type { Innertube } from 'youtubei.js';
import { PassThrough, type Readable } from 'node:stream';
import { PoTokenCache } from '../youtubeSmart/poTokenCache.js';
import { startSabrStreamWithTokenRotation } from '../youtubeSmart/streaming/googlevideoSabr.js';

export async function createSabrStream(innertube: Innertube, videoId: string): Promise<Readable> {
  const outputStream = new PassThrough();
  const poTokenCache = new PoTokenCache(() => innertube);
  startSabrStreamWithTokenRotation({ innertube, videoId, poTokenCache, outputStream })
    .catch(error => outputStream.destroy(error));
  return outputStream;
}
