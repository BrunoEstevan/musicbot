import { Readable, type PassThrough } from 'node:stream';
import { SabrStream } from 'googlevideo/sabr-stream';
import { buildSabrFormat, EnabledTrackTypes } from 'googlevideo/utils';
import { Constants, YTNodes, type Innertube } from 'youtubei.js';
import { generateColdStartPoToken } from '../../util/poTokenGenerator.js';
import { PoTokenCache } from '../poTokenCache.js';

async function makePlayerRequest(
  innertube: Innertube,
  videoId: string,
  serviceIntegrityPoToken?: string | null
): Promise<any> {
  const watchEndpoint = new YTNodes.NavigationEndpoint({
    watchEndpoint: { videoId }
  });

  const playbackContext = {
    contentPlaybackContext: {
      vis: 0,
      splay: false,
      lactMilliseconds: '-1',
      signatureTimestamp: innertube.session.player?.signature_timestamp
    }
  };

  const extraArgs: any = {
    playbackContext: {
      // Alguns builds usam adPlaybackContext para liberar caminhos de playback
      adPlaybackContext: { pyv: true },
      ...playbackContext
    },
    contentCheckOk: true,
    racyCheckOk: true,
    parse: true
  };

  if (serviceIntegrityPoToken) {
    extraArgs.serviceIntegrityDimensions = { poToken: serviceIntegrityPoToken };
  }

  return watchEndpoint.call(innertube.actions as any, extraArgs as any);
}

async function resolveDataSyncId(innertube: Innertube, videoId: string): Promise<string> {
  try {
    // Nem sempre funciona (depende de sessão/experimento), então é best-effort.
    const accountInfo = await (innertube as any).account?.getInfo?.();
    const dataSyncId =
      accountInfo?.contents?.contents?.[0]?.endpoint?.payload?.supportedTokens?.[2]?.datasyncIdToken?.datasyncIdToken;
    if (typeof dataSyncId === 'string' && dataSyncId.length > 0) return dataSyncId;
  } catch {
    // ignore
  }

  const visitorData = (innertube as any).session?.context?.client?.visitorData;
  if (typeof visitorData === 'string' && visitorData.length > 0) return visitorData;

  return videoId;
}

export async function startSabrStreamWithTokenRotation(args: {
  innertube: Innertube;
  poTokenCache: PoTokenCache;
  videoId: string;
  outputStream: PassThrough;
  onSpsLog?: (status: number) => void;
}): Promise<void> {
  const { innertube, poTokenCache, videoId, outputStream, onSpsLog } = args;

  const dataSyncId = await resolveDataSyncId(innertube, videoId);

  let serviceIntegrityPoToken: string | null = null;
  try {
    serviceIntegrityPoToken = await poTokenCache.getOrMint(dataSyncId);
  } catch {
    serviceIntegrityPoToken = null;
  }

  const playerResponse = await makePlayerRequest(innertube, videoId, serviceIntegrityPoToken);

  const serverAbrStreamingUrl = await innertube.session.player?.decipher(
    playerResponse.streaming_data?.server_abr_streaming_url
  );

  const videoPlaybackUstreamerConfig =
    playerResponse.player_config?.media_common_config?.media_ustreamer_request_config?.video_playback_ustreamer_config;

  if (!videoPlaybackUstreamerConfig) throw new Error('Streaming configuration not available');
  if (!serverAbrStreamingUrl) throw new Error('Streaming URL not available');

  const sabrFormats = playerResponse.streaming_data?.adaptive_formats?.map((format: any) => buildSabrFormat(format)) || [];

  const coldStartContentToken = generateColdStartPoToken(videoId);
  let mintedContentPoToken: string | null = await poTokenCache.getOrMint(videoId);

  const serverAbrStream = new SabrStream({
    formats: sabrFormats,
    serverAbrStreamingUrl,
    videoPlaybackUstreamerConfig,
    poToken: coldStartContentToken,
    clientInfo: {
      clientName: Number.parseInt((Constants as any).CLIENT_NAME_IDS[innertube.session.context.client.clientName], 10),
      clientVersion: innertube.session.context.client.clientVersion
    }
  });

  if (mintedContentPoToken) {
    serverAbrStream.setPoToken(mintedContentPoToken);
  }

  let rotating = false;
  let lastSps: number | null = null;

  const rotatePoToken = async (forceMinter = false) => {
    if (rotating) return;
    rotating = true;
    try {
      serverAbrStream.setPoToken(generateColdStartPoToken(videoId));

      poTokenCache.invalidate(videoId);
      const newContent = forceMinter ? await poTokenCache.forceMint(videoId) : await poTokenCache.getOrMint(videoId);
      if (!newContent) return;

      mintedContentPoToken = newContent;
      serverAbrStream.setPoToken(newContent);
    } finally {
      rotating = false;
    }
  };

  serverAbrStream.on('streamProtectionStatusUpdate', (status: any) => {
    const s = Number(status?.status ?? 0);
    if (lastSps !== s) {
      lastSps = s;
      onSpsLog?.(s);
    }

    if (s === 2) {
      rotatePoToken(false).catch(() => {});
    }

    if (s === 3) {
      poTokenCache.invalidate(videoId);
      poTokenCache.invalidate(dataSyncId);
      rotatePoToken(true).catch(() => {});
    }
  });

  const startOptions = {
    audioQuality: 'AUDIO_QUALITY_MEDIUM',
    enabledTrackTypes: (EnabledTrackTypes as any).AUDIO_ONLY
  };

  const { audioStream } = await serverAbrStream.start(startOptions as any);
  const nodeStream = Readable.fromWeb(audioStream as any);

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      try {
        serverAbrStream.abort();
      } catch {}
      serverAbrStream.removeAllListeners('error');
      serverAbrStream.removeAllListeners();
    };

    // IMPORTANT: evitar crash do processo por 'error' não tratado no EventEmitter.
    serverAbrStream.on('error', (err: any) => {
      cleanup();
      reject(err);
    });

    nodeStream.on('data', (chunk) => {
      if (!outputStream.destroyed) outputStream.write(chunk);
    });

    nodeStream.on('end', () => {
      cleanup();
      if (!outputStream.destroyed) outputStream.end();
      resolve();
    });

    nodeStream.on('error', (err) => {
      cleanup();
      reject(err);
    });
  });
}

export async function startInnertubeDownloadFallback(args: {
  innertube: Innertube;
  videoId: string;
  outputStream: PassThrough;
}): Promise<void> {
  const { innertube, videoId, outputStream } = args;

  const webStream = await innertube.download(
    videoId,
    {
      type: 'audio',
      quality: 'best',
      codec: 'opus'
    } as any
  );

  const nodeStream = Readable.fromWeb(webStream as any);

  await new Promise<void>((resolve, reject) => {
    nodeStream.on('data', (chunk) => {
      if (!outputStream.destroyed) outputStream.write(chunk);
    });
    nodeStream.on('end', () => {
      if (!outputStream.destroyed) outputStream.end();
      resolve();
    });
    nodeStream.on('error', (err) => {
      reject(err);
    });
  });
}
