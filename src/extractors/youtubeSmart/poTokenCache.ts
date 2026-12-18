import type { Innertube } from 'youtubei.js';
import { getWebPoMinter, invalidatePoMinter } from '../util/poTokenGenerator.js';

export class PoTokenCache {
  #cache = new Map<string, { poToken: string; createdAt: number }>();
  #pending = new Map<string, Promise<string | null>>();

  constructor(private readonly getInnertube: () => Innertube | null) {}

  invalidate(identifier: string) {
    this.#cache.delete(identifier);
  }

  async getOrMint(identifier: string): Promise<string | null> {
    const cached = this.#cache.get(identifier);
    const now = Date.now();

    // cache curto pra evitar flood (PoToken tem validade curta e muda com experimento)
    if (cached && now - cached.createdAt < 5 * 60 * 1000) {
      console.log('[PoTokenCache] Cache HIT para:', identifier.substring(0, 20));
      return cached.poToken;
    }

    const pending = this.#pending.get(identifier);
    if (pending) return pending;

    const p = (async () => {
      try {
        const innertube = this.getInnertube();
        if (!innertube) {
          console.warn('[PoTokenCache] Innertube não disponível, retornando null');
          return null;
        }
        const minter = await getWebPoMinter(innertube);
        const poToken = await minter.mint(identifier);
        if (!poToken) {
          console.warn('[PoTokenCache] minter.mint() retornou null para:', identifier.substring(0, 20));
          return null;
        }
        console.log('[PoTokenCache] Token mintado com sucesso para:', identifier.substring(0, 20));
        this.#cache.set(identifier, { poToken, createdAt: Date.now() });
        return poToken;
      } catch (err: any) {
        console.error('[PoTokenCache] Erro ao mintar token para:', identifier.substring(0, 20), '|', String(err?.message ?? err));
        return null;
      }
    })().finally(() => {
      this.#pending.delete(identifier);
    });

    this.#pending.set(identifier, p);
    return p;
  }

  async forceMint(identifier: string): Promise<string | null> {
    try {
      const innertube = this.getInnertube();
      if (!innertube) return null;

      invalidatePoMinter();
      this.invalidate(identifier);

      const minter = await getWebPoMinter(innertube, true);
      const poToken = await minter.mint(identifier);
      if (!poToken) return null;

      this.#cache.set(identifier, { poToken, createdAt: Date.now() });
      return poToken;
    } catch {
      return null;
    }
  }
}
