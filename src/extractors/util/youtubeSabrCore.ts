import { Constants } from "youtubei.js";
import { SabrStream } from "googlevideo/sabr-stream";
import { buildSabrFormat, EnabledTrackTypes } from "googlevideo/utils";
import { Readable } from "node:stream";
import type { Innertube } from "youtubei.js";
import { getWebPoMinter, invalidatePoMinter } from "../util/poTokenGenerator.js";

export async function createSabrStream(
  innertube: Innertube,
  videoId: string
): Promise<Readable> {

  const minter = await getWebPoMinter(innertube);
  const coldStart = minter.coldStart(videoId);

  const watch: any = await innertube.actions.execute("/player", {
    videoId,
    playbackContext: {
      contentPlaybackContext: {
        signatureTimestamp: innertube.session.player?.signature_timestamp
      }
    },
    contentCheckOk: true,
    racyCheckOk: true
  });

  const abrUrl = await innertube.session.player?.decipher(
    watch.streaming_data?.server_abr_streaming_url
  );

  const ustream =
    watch.player_config.media_common_config
      .media_ustreamer_request_config.video_playback_ustreamer_config;

  const formats = (watch.streaming_data?.adaptive_formats ?? []).map(buildSabrFormat);

  const sabr = new SabrStream({
    formats,
    serverAbrStreamingUrl: abrUrl,
    videoPlaybackUstreamerConfig: ustream,
    poToken: coldStart,
    clientInfo: {
      clientName: Number((Constants as any).CLIENT_NAME_IDS[
        innertube.session.context.client.clientName
      ]),
      clientVersion: innertube.session.context.client.clientVersion
    }
  });

  // IMPORTANT: sem listener de 'error', Node pode derrubar o processo.
  sabr.on('error', () => {
    // o consumidor do Readable deve lidar com falhas; aqui só evitamos crash.
  });

  let rotating = false;
  const rotate = async (forceMinter = false) => {
    if (rotating) return;
    rotating = true;
    try {
      if (forceMinter) invalidatePoMinter();
      sabr.setPoToken(minter.coldStart(videoId));

      try {
        const real = await minter.mint(videoId);
        if (real) sabr.setPoToken(real);
      } catch {
        if (forceMinter) {
          const fresh = await getWebPoMinter(innertube, true);
          const real = await fresh.mint(videoId);
          if (real) sabr.setPoToken(real);
        }
      }
    } finally {
      rotating = false;
    }
  };

  sabr.on("streamProtectionStatusUpdate", async ({ status }) => {
    if (status === 2) {
      rotate(false).catch(() => {});
    }
    if (status === 3) {
      rotate(true).catch(() => {});
    }
  });

  const { audioStream } = await sabr.start({
    audioQuality: "AUDIO_QUALITY_MEDIUM",
    enabledTrackTypes: EnabledTrackTypes.AUDIO_ONLY
  });

  return Readable.fromWeb(audioStream as any);
}
