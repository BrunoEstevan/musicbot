import { QueueRepeatMode, type GuildQueue } from 'discord-player';

export function setPaused(queue: GuildQueue, paused: boolean) {
  if (queue.node.isPaused() === paused) return false;
  if (paused) queue.node.pause();
  else queue.node.resume();
  return true;
}

export function setVolume(queue: GuildQueue, volume: number) {
  return queue.node.setVolume(volume);
}

export function setRepeat(queue: GuildQueue, mode: QueueRepeatMode) {
  if (queue.repeatMode !== mode) queue.setRepeatMode(mode);
}

// O painel ativa autoplay no fim da fila. O comando respeita o modo atual.
export function skip(queue: GuildQueue, amount = 1, endPolicy: 'respectMode' | 'autoplay' = 'respectMode') {
  const current = queue.currentTrack;
  if (!current) return { status: 'empty' } as const;
  if (!Number.isInteger(amount) || amount < 1 || amount > queue.tracks.size + 1)
    return { status: 'invalid' } as const;

  const enableAutoplay = queue.tracks.size === 0 && endPolicy === 'autoplay'
    && queue.repeatMode !== QueueRepeatMode.AUTOPLAY;
  if (enableAutoplay) setRepeat(queue, QueueRepeatMode.AUTOPLAY);
  if (queue.tracks.size === 0 && queue.repeatMode === QueueRepeatMode.OFF) {
    queue.node.stop();
    return { status: 'stopped' } as const;
  }

  let count = 0;
  while (count < amount && (queue.currentTrack || queue.tracks.size)) {
    queue.node.skip();
    count++;
  }
  return { status: 'skipped', count, title: current.title, enableAutoplay } as const;
}
