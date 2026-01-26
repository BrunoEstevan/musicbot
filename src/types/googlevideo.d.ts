declare module 'googlevideo/sabr-stream' {
  import { EventEmitter } from 'node:events';
  export interface SabrStartResult {
    audioStream: ReadableStream<Uint8Array>;
  }
  export class SabrStream extends EventEmitter {
    constructor(options: any);
    start(opts: Record<string, unknown>): Promise<SabrStartResult>;
    setPoToken(poToken: string): void;
    abort(): void;
  }
}
declare module 'googlevideo/utils' {
  export const EnabledTrackTypes: {
    AUDIO_ONLY: 'AUDIO_ONLY';
  };
  export function buildSabrFormat(format: any): any;
}