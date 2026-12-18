import { bootstrapApp } from "#base";
import { GatewayIntentBits, ActivityType } from "discord.js";
import { Log as YoutubeJsLog } from "youtubei.js";
import { spawn } from "node:child_process";
import { initializePlayer } from "./music/player.js";
import { setupVoiceStateMonitoring } from "./moderation/voice.js";

YoutubeJsLog.setLevel(YoutubeJsLog.Level.ERROR);

await bootstrapApp({
  workdir: import.meta.dirname,
  commands: {
    guilds: [
      "1037734705753247764",
      "1252034169903779920",
      "739845524361969764",
      "1170830808886550588",
      "981733220817207316",
      "858859024618487828",
      "1330749640152191076",
      "1366848355061338183",
      "1440710849357414465",
      "1177398048314372146",
      "1515086263034839092",
      "866483001407832064",
    ],
  },
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration
  ],
  beforeLoad: initializePlayer,
  whenReady(client) {
    client.user.setActivity("Commands: /music 🤖, /musicplayer 🎵", {
      type: ActivityType.Custom,
    });
    console.log("Bot online", client.user.tag);
    setupVoiceStateMonitoring(client);
  }
});

process.on('exit', (code) => {
  console.log(`Bot process is exiting with code ${code}. Checking for restart...`);

  if (code === 0) {
    // If there's a clean exit with code 0, try to run the restart script
    // This is executed in a detached process to allow this process to exit
    const child = spawn('npm', ['run', 'restart'], {
      detached: true,
      stdio: 'ignore',
      cwd: process.cwd(),
    });
    child.unref();
  }
});