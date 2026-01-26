import { Command } from "#base";
import { res } from "#functions";
import { menus } from "#menus";
import { brBuilder, limitText } from "@magicyan/discord";
import { SearchQueryType, QueryType, QueueRepeatMode } from "discord-player";
import { ApplicationCommandOptionType } from "discord.js";

new Command({
  name: "music",
  description: "Music command",
  options: [
    {
      name: "play",
      description: "Play a song",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "query",
          description: "paste a URL or name of the song to play",
          type: ApplicationCommandOptionType.String,
          required: true,
          autocomplete: true,
        },
        {
          name: "engine",
          description: "Search engine (optional)",
          type: ApplicationCommandOptionType.String,
          choices: [
            ...Object.values(QueryType)
              .filter(
                (type) =>
                  type === "youtube" ||
                  type === "youtubePlaylist" ||
                  type === "youtubeVideo" ||
                  type === "spotifyAlbum" ||
                  type === "spotifyPlaylist" ||
                  type === "spotifySong" ||
                  type === "soundcloudSearch" ||
                  type === "soundcloudTrack" ||
                  type === "soundcloudPlaylist" ||
                  type === "soundcloud"
              )
              .map((type) => ({
                name: type,
                value: type,
              })),
            { name: "deezer", value: "deezer" },
          ],
          required: false,
        },
        {
          name: "volume",
          description: "Initial volume level (0 to 200)",
          type: ApplicationCommandOptionType.Integer,
          minValue: 0,
          maxValue: 200,
        },
        {
          name: "panel",
          description: "Open the music control panel",
          type: ApplicationCommandOptionType.Boolean,
        },
      ],
    },
    {
      name: "pause",
      description: "Pause the current song",
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "resume",
      description: "Resume the current song",
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "stop",
      description: "Stop the current song",
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "repeat",
      description: "Repeat the current song",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "mode",
          description: "Repeat mode",
          type: ApplicationCommandOptionType.String,
          choices: [
            { name: "repeatON", value: "track" },
            { name: "off", value: "off" },
          ],
          required: true,
        },
      ],
    },
    {
      name: "autoplay",
      description: "Toggle autoplay",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "mode",
          description: "autoplay mode",
          type: ApplicationCommandOptionType.String,
          choices: [
            { name: "autoplayON", value: "auto" },
            { name: "autoplayOFF", value: "off" },
          ],
          required: true,
        },
      ],
    },
    {
      name: "skip",
      description: "Skip songs in the queue",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "amount",
          description: "Number of songs to skip",
          type: ApplicationCommandOptionType.Integer,
          minValue: 1,
        },
      ],
    },
    {
      name: "queue",
      description: "Show the current queue",
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "shuffle",
      description: "Shuffle the queue",
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "clear",
      description: "Clear the current queue",
      type: ApplicationCommandOptionType.Subcommand,
    },
    {
      name: "volume",
      description: "Adjusts the music volume for everyone in the call",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "nivel",
          description: "Desired volume level (0 to 200)",
          type: ApplicationCommandOptionType.Integer,
          required: true,
          minValue: 0,
          maxValue: 200,
        },
      ],
    },
    {
      name: "select",
      description: "Skip to a specific song in the queue",
      type: ApplicationCommandOptionType.Subcommand,
      options: [
        {
          name: "song",
          description: "Select the song",
          type: ApplicationCommandOptionType.String,
          required: true,
          autocomplete: true,
        },
      ],
    },
  ],
  async autocomplete(interaction) {
    const {
      options,
      guild,
      client: { player },
    } = interaction;
    
    if (!guild) return;
    const queue = player.queues.cache.get(guild.id);

    switch (options.getSubcommand(true)) {
      case "play": {
        const searchEngine =
          options.getString("engine", false) || QueryType.AUTO;
        const focused = options.getFocused();
      
         
        if (!focused) return interaction.respond([]);

        try {
          const results = await player.search(focused, {
            searchEngine: searchEngine as SearchQueryType,
          });
          if (!results.hasTracks()) {
            interaction.respond([]);
            return;
          }
          interaction.respond(
            results.tracks
              .map((track) => ({
                name: limitText(
                  `${track.source || "N/A"} - ${track.duration} - ${
                    track.title
                  }`,
                  100
                ),
                value: track.url,
              }))
              .slice(0, 24)
          );
        } catch (err) {
          console.error("[AutoComplete Error Search]", err);
          interaction.respond([]);
        }
        return;
      }
    }

    switch (options.getSubcommand(true)) {
      case "select": {
        if (!queue || queue.size < 1) {
          interaction.respond([]);
          return;
        }
        const choices = queue.tracks.map((track, index) => ({
          name: limitText(`${index + 1}) ${track.title}`, 100),
          value: track.id,
        }));
        interaction.respond(choices.slice(0, 24));
        return;
      }
    }
  },
  async run(interaction) {
    const { options, member, guild, channel, client } = interaction;

    if (!member || !guild || !channel) {
      interaction.reply(
        res.danger(
          "An error occurred while processing the command. Please try again."
        )
      );
      return;
    }

    const voiceChannel = member.voice.channel;
    if (!voiceChannel) {
      interaction.reply(
        res.danger("You need to be in a voice channel to use this command!")
      );
      return;
    }

    const metadata = {
      channel,
      client,
      guild,
      voiceChannel,
    };
    const player = client.player;

    await interaction.deferReply({ ephemeral: false });

    const subCommand = options.getSubcommand(true);

    if (!guild || !member.voice.channel) {
      return;
    }

    const queue = player.queues.cache.get(guild.id);

    if (subCommand === "volume") {
      if (!queue) {
        return interaction.editReply(
          res.danger("There is no music playing to adjust the volume.")
        );
      }

      // Safe voice channel check
      if (member.voice.channelId !== queue.channel?.id) {
        return interaction.editReply(
          res.danger("You need to be in the same voice channel as me.")
        );
      }

      const volume = options.getInteger("nivel", true);
      queue.node.setVolume(volume);

      const volumeBar = () => {
        const barSize = 10;
        const barFill = Math.round(volume / 20);
        const filled = "🟩".repeat(Math.min(barFill, barSize));
        const empty = "⬜".repeat(Math.max(0, barSize - barFill));
        return filled + empty;
      };

      return interaction.editReply(
        res.success(
          `🔊 Volume set to **${volume}%**!\n${volumeBar()}${
            volume > 100 ? " (Boosted!)" : ""
          }`
        )
      );
    }

    if (subCommand === "play") {
      let query = options.getString("query", true);
      const initialSearchEngine = options.getString("engine") as
        | SearchQueryType
        | "deezer"
        | null;
      const volume = options.getInteger("volume");
      const panel = options.getBoolean("panel");
      const isSpotifyUrl = query.includes("spotify.com");
      const isSpotifyTrack = isSpotifyUrl && query.includes("/track/");
      const isSpotifyPlaylist = isSpotifyUrl && query.includes("/playlist/");

      let track, searchResult;
      let success = false;

      if (
        /^https?:\/\/music\.youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/.test(
          query
        )
      ) {
        const id = query.match(/v=([a-zA-Z0-9_-]{11})/)![1];
        query = `https://www.youtube.com/watch?v=${id}`;
      }

      if (isSpotifyUrl) {
        try {
          const hybridBridge = Array.from(
            player.extractors.store.values()
          ).find((ext) => ext.constructor.name === "HybridYoutubeBridge");

          if (!hybridBridge) {
            throw new Error("HybridYoutubeBridge not registered");
          }

          const bridgeResult = await hybridBridge.handle(query, {
            requestedBy: interaction.user.id as any,
            query,
            type: isSpotifyTrack
              ? QueryType.SPOTIFY_SONG
              : isSpotifyPlaylist
              ? QueryType.SPOTIFY_PLAYLIST
              : QueryType.SPOTIFY_ALBUM,
          } as any);

          if (bridgeResult.tracks.length > 0) {
            const isPlaylist = bridgeResult.playlist != null;

            const currentQueue =
              player.queues.cache.get(guild.id) ??
              player.queues.create(guild.id, {
                metadata,
                selfDeaf: true,
              });

            if (isPlaylist) {
              try {
                await currentQueue.connect(voiceChannel as any);
              } catch (e) {
                await interaction.editReply(res.danger('Could not connect to the voice channel.'));
                return;
              }

              const first = bridgeResult.tracks[0];
              await currentQueue.addTrack(first);
              if (!currentQueue.node.isPlaying()) {
                await currentQueue.node.play();
              }

              for (const lazyTrack of bridgeResult.tracks.slice(1)) {
                await currentQueue.addTrack(lazyTrack);
              }

              track = first;
              searchResult = bridgeResult;
              success = true;
            } else {
              const single = bridgeResult.tracks[0];
              const q =
                player.queues.cache.get(guild.id) ??
                player.queues.create(guild.id, {
                  metadata,
                  selfDeaf: true,
                });

              try {
                await q.connect(voiceChannel as any);
              } catch (e) {
                await interaction.editReply(res.danger('Could not connect to the voice channel.'));
                return;
              }

              await q.addTrack(single);
              if (!q.node.isPlaying()) {
                await q.node.play();
              }

              track = single;
              searchResult = bridgeResult;
              success = true;
            }

          } else {
            
          }
        } catch (err: any) {
          
        }

        // If the bridge failed, return an error
        if (!success || !track) {
          await interaction.editReply(
            res.danger(
              "Could not play this Spotify track/playlist. The bridge may not have found matches on YouTube."
            )
          );
          return;
        }

        // Set volume if specified - USE THE STANDARD QUEUE
        const currentQueue = player.queues.cache.get(guild.id);
        if (volume !== null && currentQueue) {
          currentQueue.node.setVolume(volume);
        }

        // Show panel if requested
        if (panel && currentQueue) {
          const controlsMenu = menus.music.controls(currentQueue, voiceChannel);
          await interaction.editReply(controlsMenu);
          return;
        }

        // Build response
        const display: string[] = [];
        if (searchResult?.playlist) {
          const {
            tracks: playlistTracks,
            title: playlistTitle,
            url: playlistUrl,
          } = searchResult.playlist;
          display.push(
            `🎵 Added ${
              playlistTracks.length
            } songs from Spotify playlist [${limitText(
              playlistTitle,
              60
            )}](${playlistUrl})`,
            ...playlistTracks
              .map((t: any) => `➥ ${limitText(t.title, 70)}`)
              .slice(0, 8)
          );
          if (playlistTracks.length > 8) {
            display.push(`... and ${playlistTracks.length - 8} more.`);
          }
        } else {
          const isQueuePopulated =
            currentQueue &&
            (currentQueue.tracks.size > 0 ||
              (currentQueue.currentTrack &&
                currentQueue.currentTrack.id !== track.id) ||
              currentQueue.history.tracks.size > 0);

          // Show Spotify metadata if available
          const spotifyMeta = (track as any).spotifyMetadata;
          const displayTitle = spotifyMeta
            ? `${spotifyMeta.author} - ${spotifyMeta.title}`
            : track.title;

          display.push(
            `${
              isQueuePopulated ? "🎵 Added to queue" : "▶️ Now playing"
            }: ${limitText(displayTitle, 70)} (${track.duration})`
          );

          if (spotifyMeta) {
            display.push(`🔗 Spotify: [Link](${spotifyMeta.url})`);
          }
        }

        await interaction.editReply(res.success(brBuilder(display)));
        return;
      }
      // */

      // =========================
      // 2) Fallback for other engines (YouTube/SoundCloud/etc)
      // =========================

      const enginesToTryBase: (SearchQueryType | "deezer" | null)[] = [];

      if (initialSearchEngine) {
        enginesToTryBase.push(initialSearchEngine as SearchQueryType);
      }

      enginesToTryBase.push(
        QueryType.YOUTUBE,
        QueryType.YOUTUBE_PLAYLIST,
        QueryType.YOUTUBE_VIDEO,
        QueryType.YOUTUBE_SEARCH,
        QueryType.SPOTIFY_SEARCH,
        "deezer",
        QueryType.SOUNDCLOUD,
        QueryType.SOUNDCLOUD_TRACK,
        QueryType.SOUNDCLOUD_PLAYLIST,
        QueryType.SOUNDCLOUD_SEARCH
      );

      const enginesToTry = [
        ...new Set(
          enginesToTryBase.filter((e): e is QueryType | "deezer" => e != null)
        ),
      ];

      if (!initialSearchEngine && !enginesToTry.includes(QueryType.YOUTUBE)) {
        enginesToTry.push(QueryType.YOUTUBE);
      }
      if (enginesToTry.length === 0) {
        enginesToTry.push(QueryType.YOUTUBE);
      }

      console.log(
        `[DEBUG] Guild: ${guild.id}, User: ${
          member.user.id
        }, Query: "${query}", Initial Engine: ${initialSearchEngine}, Engines to try: ${enginesToTry.join(
          ", "
        )}`
      );

      for (const engine of enginesToTry) {
        try {
          const result = await player.play(voiceChannel as never, query, {
            searchEngine: engine as SearchQueryType,
            nodeOptions: {
              metadata,
              volume: volume ?? undefined,
            },
          });

          if (result && result.track) {
            track = result.track;
            searchResult = result.searchResult;
            success = true;
            console.log(
              `[Player] Guild: ${guild.id}, Successfully found track "${track.title}" (Duration: ${track.duration}) with engine: ${engine}`
            );
            break;
          } else {
            console.warn(
              `[Player] Guild: ${guild.id}, Engine ${engine} returned no track for query "${query}".`
            );
          }
        } catch (err: any) {
          console.warn(
            `[Player] Guild: ${guild.id}, Failed to play query "${query}" with engine ${engine}. Error: ${err.message}`
          );
        }
      }

      if (!success || !track) {
        interaction.editReply(
          res.danger(
            "Could not play the song after trying multiple sources. Please check the name or link provided."
          )
        );

        const currentQueueAfterFailure = player.queues.cache.get(guild.id);
        if (
          !currentQueueAfterFailure ||
          (currentQueueAfterFailure.tracks.size === 0 &&
            !currentQueueAfterFailure.currentTrack)
        ) {
          console.log(
            `[Player] Guild: ${guild.id}, Queue is empty after failing to find a song.`
          );
        }
        return;
      }

      const currentQueue = player.queues.cache.get(guild.id);

      if (volume !== null && currentQueue) {
        try {
          currentQueue.node.setVolume(volume);
          console.log(
            `[Player] Guild: ${guild.id}, Volume set to ${volume} for queue.`
          );
        } catch (volErr: any) {
          console.warn(
            `[Player] Guild: ${guild.id}, Could not set volume to ${volume} on the queue: ${volErr.message}`
          );
        }
      }

      if (panel && currentQueue) {
        const controlsMenu = menus.music.controls(currentQueue, voiceChannel);
        await interaction.editReply(controlsMenu);
        return;
      }

      const display: string[] = [];
      if (searchResult && searchResult.playlist) {
        const {
          tracks: playlistTracks,
          title: playlistTitle,
          url: playlistUrl,
        } = searchResult.playlist;
        display.push(
          `Added ${playlistTracks.length} songs from playlist [${limitText(
            playlistTitle,
            60
          )}](${playlistUrl})`,
          ...playlistTracks
            .map((t) => `➥ ${limitText(t.title, 70)}`)
            .slice(0, 8)
        );
        if (playlistTracks.length > 8) {
          display.push(`... and ${playlistTracks.length - 8} more.`);
        }
      } else {
        const isQueuePopulated =
          currentQueue &&
          (currentQueue.tracks.size > 0 ||
            (currentQueue.currentTrack &&
              currentQueue.currentTrack.id !== track.id) ||
            currentQueue.history.tracks.size > 0);
        display.push(
          `${isQueuePopulated ? "Added to queue" : "Now playing"} ${limitText(
            track.title,
            70
          )} (${track.duration})`
        );
      }
      interaction.editReply(res.success(brBuilder(display)));
      return;
    }

    if (!queue) {
      interaction.editReply(res.danger("No music playing or active queue!"));
      return;
    }
    switch (options.getSubcommand(true)) {
      case "pause": {
        if (queue.node.isPaused()) {
          interaction.editReply(res.danger("Current song is already paused!"));
          return;
        }
        queue.node.pause();
        interaction.editReply(res.success("Current song has been paused!"));
        return;
      }
      case "resume": {
        if (!queue.node.isPaused()) {
          interaction.editReply(res.danger("Current song is not paused!"));
          return;
        }
        queue.node.resume();
        interaction.editReply(res.success("Current song has been resumed!"));
        return;
      }
      case "stop": {
        queue.node.stop();
        interaction.editReply(
          res.success("Music has been stopped and queue cleared!")
        );
        return;
      }
      case "skip": {
        const amount = options.getInteger("amount") ?? 1;

        if (!queue.currentTrack) {
          interaction.editReply(res.warning("No song to skip!"));
          return;
        }

        if (amount === 1) {
          if (
            queue.tracks.size === 0 &&
            queue.repeatMode === QueueRepeatMode.OFF
          ) {
            queue.node.stop();
            interaction.editReply(res.success("Song skipped. Queue is empty."));
          } else {
            const skippedTrack = queue.currentTrack;
            queue.node.skip();
            interaction.editReply(
              res.success(`Skipped: ${limitText(skippedTrack.title, 50)}`)
            );
          }
        } else {
          if (queue.tracks.size < amount - 1) {
            interaction.editReply(
              res.danger(`There aren't ${amount} songs in the queue to skip.`)
            );
            return;
          }
          let skippedCount = 0;
          for (let i = 0; i < amount; i++) {
            if (!queue.currentTrack && queue.tracks.size === 0) break;
            queue.node.skip();
            skippedCount++;
          }
          interaction.editReply(
            res.success(`${skippedCount} song(s) skipped!`)
          );
        }
        return;
      }
      case "queue": {
        interaction.editReply(menus.music.queue(queue, 0));
        return;
      }
      case "shuffle": {
        if (queue.tracks.size < 2) {
          interaction.editReply(
            res.warning("Not enough songs in the queue to shuffle.")
          );
          return;
        }
        queue.tracks.shuffle();
        interaction.editReply(res.success("Queue has been shuffled!"));
        return;
      }
      case "clear": {
        if (queue.tracks.size === 0) {
          interaction.editReply(res.warning("Queue is already empty."));
          return;
        }
        queue.tracks.clear();
        interaction.editReply(res.success("Queue has been cleared!"));
        return;
      }
      case "select": {
        const trackId = options.getString("song", true);
        try {
          const targetTrack = queue.tracks.find((t) => t.id === trackId);
          if (!targetTrack) {
            interaction.editReply(
              res.danger("Song not found in the queue with that ID.")
            );
            return;
          }
          const skipped = queue.node.skipTo(targetTrack);
          interaction.editReply(
            skipped
              ? res.success(`Skipping to: ${limitText(targetTrack.title, 50)}!`)
              : res.danger("No song was skipped!")
          );
        } catch (err: any) {
          console.error(
            `[Select Command Error] Guild: ${guild.id}, TrackID: ${trackId}, Error: ${err.message}`
          );
          interaction.editReply(
            res.danger("Could not skip to the selected song.")
          );
        }
        return;
      }
      case "repeat": {
        if (!queue.currentTrack) {
          interaction.editReply(res.danger("No music playing to repeat!"));
          return;
        }
        const mode = interaction.options.getString("mode", true);
        let repeatModeToSet: QueueRepeatMode;
        let modeName = "";

        if (mode === "track") {
          if (queue.repeatMode === QueueRepeatMode.TRACK) {
            interaction.editReply(
              res.danger("Current song repeat is already enabled!")
            );
            return;
          }
          repeatModeToSet = QueueRepeatMode.TRACK;
          modeName = "Current Song";
        } else if (mode === "off") {
          if (queue.repeatMode === QueueRepeatMode.OFF) {
            interaction.editReply(
              res.danger("Repeat mode is already disabled!")
            );
            return;
          }
          repeatModeToSet = QueueRepeatMode.OFF;
          modeName = "Disabled";
        } else {
          interaction.editReply(res.danger("Invalid repeat mode."));
          return;
        }
        queue.setRepeatMode(repeatModeToSet);
        interaction.editReply(
          res.success(
            `Repeat mode changed to: **${modeName}**.` +
              (repeatModeToSet === QueueRepeatMode.TRACK
                ? ` Repeating: ${limitText(queue.currentTrack.title, 40)}`
                : "")
          )
        );
        return;
      }
      case "autoplay": {
        if (!queue.currentTrack) {
          interaction.editReply(
            res.danger("No music playing to enable autoplay!")
          );
          return;
        }
        const mode = interaction.options.getString("mode", true);
        let autoPlayModeToSet: QueueRepeatMode;
        let modeName = "";

        console.log('\n[AUTOPLAY CMD] ====================');
        console.log('[AUTOPLAY CMD] Guild:', guild.id);
        console.log('[AUTOPLAY CMD] RepeatMode atual:', queue.repeatMode);
        console.log('[AUTOPLAY CMD] Comando:', mode);

        if (mode === "auto") {
          if (queue.repeatMode === QueueRepeatMode.AUTOPLAY) {
            interaction.editReply(res.danger("Autoplay is already enabled!"));
            return;
          }
          autoPlayModeToSet = QueueRepeatMode.AUTOPLAY;
          modeName = "Autoplay Enabled";
        } else if (mode === "off") {
          if (
            queue.repeatMode !== QueueRepeatMode.AUTOPLAY &&
            queue.repeatMode === QueueRepeatMode.OFF
          ) {
            interaction.editReply(
              res.danger(
                "Autoplay is already disabled (no repeat mode active)!"
              )
            );
            return;
          }
          if (queue.repeatMode !== QueueRepeatMode.AUTOPLAY) {
            interaction.editReply(
              res.danger(
                "Autoplay is not active to be disabled. Current mode: " +
                  queue.repeatMode
              )
            );
            return;
          }
          autoPlayModeToSet = QueueRepeatMode.OFF;
          modeName = "Autoplay Disabled";
        } else {
          interaction.editReply(res.danger("Invalid autoplay mode."));
          return;
        }
        queue.setRepeatMode(autoPlayModeToSet);
        
        console.log('[AUTOPLAY CMD] ✅ RepeatMode setado para:', autoPlayModeToSet);
        console.log('[AUTOPLAY CMD] Novo RepeatMode:', queue.repeatMode);
        console.log('[AUTOPLAY CMD] Track atual:', queue.currentTrack?.title);
        console.log('[AUTOPLAY CMD] Extractor da track:', (queue.currentTrack as any)?.extractor?.constructor?.name || 'NONE');
        console.log('[AUTOPLAY CMD] ====================\n');
        
        interaction.editReply(
          res.success(
            `${modeName}.` +
              (autoPlayModeToSet === QueueRepeatMode.AUTOPLAY
                ? ` Will play similar songs after queue ends.`
                : "")
          )
        );
        return;
      }
    }

    // To ensure all code paths have a return
    return;
  },
});
