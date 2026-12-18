import { Readable, type PassThrough } from 'node:stream';
import { SabrStream } from 'googlevideo/sabr-stream';
import { buildSabrFormat, EnabledTrackTypes } from 'googlevideo/utils';
import { Constants, type Innertube } from 'youtubei.js';
import { generateColdStartPoToken } from '../../util/poTokenGenerator.js';
import { PoTokenCache } from '../poTokenCache.js';

async function makePlayerRequest(
  innertube: Innertube,
  videoId: string,
  serviceIntegrityPoToken?: string | null,
  reloadPlaybackContext?: unknown
): Promise<any> {
  const requestPayload: any = {
    videoId,
    playbackContext: {
      reloadPlaybackContext,
      contentPlaybackContext: {
        vis: 0,
        splay: false,
        lactMilliseconds: '-1',
        signatureTimestamp: innertube.session.player?.signature_timestamp
      }
    },
    contentCheckOk: true,
    racyCheckOk: true
  };

  if (serviceIntegrityPoToken) {
    requestPayload.serviceIntegrityDimensions = { poToken: serviceIntegrityPoToken };
  }

  console.log('[SABR] makePlayerRequest via actions.execute("/player") para videoId:', videoId);

  const response = await innertube.actions.execute('/player', {
    ...requestPayload,
    parse: true
  });

  return response;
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
  onFirstChunk?: () => void;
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

  console.log('[SABR] playerResponse.playabilityStatus:', JSON.stringify({
    status: playerResponse?.playability_status?.status ?? playerResponse?.playabilityStatus?.status ?? 'N/A',
    reason: playerResponse?.playability_status?.reason ?? playerResponse?.playabilityStatus?.reason ?? 'N/A'
  }));
  console.log('[SABR] streaming_data presente:', !!playerResponse?.streaming_data);
  console.log('[SABR] server_abr_streaming_url presente:', !!playerResponse?.streaming_data?.server_abr_streaming_url);
  console.log('[SABR] adaptive_formats count:', playerResponse?.streaming_data?.adaptive_formats?.length ?? 0);
  console.log('[SABR] player signature_timestamp:', innertube.session.player?.signature_timestamp);


  async function streamingData(response: any) {
    const url = response.streaming_data?.server_abr_streaming_url;
    const serverAbrStreamingUrl = url && await innertube.session.player?.decipher(url);
    const videoPlaybackUstreamerConfig =
      response.player_config?.media_common_config?.media_ustreamer_request_config?.video_playback_ustreamer_config;
    if (!serverAbrStreamingUrl) throw new Error('Streaming URL not available');
    if (!videoPlaybackUstreamerConfig) throw new Error('Streaming configuration not available');
    return { serverAbrStreamingUrl, videoPlaybackUstreamerConfig };
  }

  const client = innertube.session.context.client;
  const serverAbrStream = new SabrStream({
    videoId,
    ...await streamingData(playerResponse),
    formats: (playerResponse.streaming_data.adaptive_formats ?? []).map((format: any) => buildSabrFormat(format)),
    poToken: await poTokenCache.getOrMint(videoId) || generateColdStartPoToken(videoId),
    clientInfo: {
      clientName: Number((Constants.CLIENT_NAME_IDS as Record<string, string>)[client.clientName]),
      clientVersion: client.clientVersion
    },
    callbacks: {
      onReloadPlayerResponse: async context =>
        streamingData(await makePlayerRequest(innertube, videoId, serviceIntegrityPoToken, context)),
      onMintPoToken: async () => {
        poTokenCache.invalidate(videoId);
        const token = await poTokenCache.getOrMint(videoId) || await poTokenCache.forceMint(videoId);
        if (!token) throw new Error('Falha ao renovar o token de audio');
        return Buffer.from(token, 'base64url');
      }
    }
  });

  serverAbrStream.on('streamProtectionStatusUpdate', ({ status }) => onSpsLog?.(Number(status)));
  if (outputStream.destroyed) return;
  const { audioStream } = serverAbrStream.start({
    audioPreferences: { quality: 'AUDIO_QUALITY_MEDIUM', preferredAudioCodec: 'opus' },
    enabledTrackTypes: EnabledTrackTypes.AUDIO_ONLY,
    isPostLiveDvr: false
  });
  const source = Readable.fromWeb(audioStream as any);
  const cancel = () => source.destroy();
  outputStream.once('close', cancel);
  try {
    let first = true;
    for await (const chunk of source) {
      if (outputStream.destroyed) return;
      if (first) { args.onFirstChunk?.(); first = false; }
      if (!outputStream.write(chunk)) {
        await new Promise<void>(resolve => {
          const resume = () => {
            outputStream.off('close', resume);
            outputStream.off('drain', resume);
            resolve();
          };
          outputStream.once('close', resume);
          outputStream.once('drain', resume);
        });
      }
    }
    outputStream.end();
  } finally {
    outputStream.off('close', cancel);
    await serverAbrStream.abort();
  }
}

export async function startInnertubeDownloadFallback(args: {
  innertube: Innertube;
  videoId: string;
  outputStream: PassThrough;
}): Promise<void> {
  const { innertube, videoId, outputStream } = args;

  console.log('[Fallback] Iniciando innertube.download() para videoId:', videoId);
  const webStream = await innertube.download(
    videoId,
    {
      type: 'audio',
      quality: 'best',
      codec: 'opus'
    } as any
  );
  console.log('[Fallback] innertube.download() retornou stream com sucesso');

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
