import type { Innertube } from 'youtubei.js';

export type PlayerRequestArgs = {
  videoId: string;
  language?: string;
  poToken?: string;
};

export async function makePlayerRequest(innertube: Innertube, args: PlayerRequestArgs) {
  // Mantém o request com o mesmo shape usado antes no Smart extractor
  // (isso ajuda a não mudar comportamento de seleção de formatos/decipher).
  const response = await innertube.actions.execute('/player', {
    videoId: args.videoId,
    context: {
      client: {
        clientName: 'WEB',
        clientVersion: '2.20241218.01.00',
        hl: args.language ?? 'pt',
      },
    },
    playbackContext: {
      contentPlaybackContext: {
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        signatureTimestamp: (innertube as any)?.session?.player?.sts,
      },
    },
    poToken: args.poToken,
  });

  return response;
}

export async function resolveDataSyncId(innertube: Innertube): Promise<string | null> {
  try {
    // youtubei.js expõe data_sync_id na sessão
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    const dsi = (innertube as any)?.session?.context?.client?.data_sync_id;
    if (typeof dsi === 'string' && dsi.length) return dsi;
    return null;
  } catch {
    return null;
  }
}
