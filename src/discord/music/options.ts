import { QueryType } from "discord-player";
import { ApplicationCommandOptionType, type ChatInputApplicationCommandData } from "discord.js";

export const musicOptions: ChatInputApplicationCommandData["options"] = [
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
];
