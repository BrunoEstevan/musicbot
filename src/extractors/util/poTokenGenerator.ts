import { BG, GOOG_API_KEY, USER_AGENT, buildURL } from "bgutils-js";
import { JSDOM } from "jsdom";
import { createCanvas, ImageData as CanvasImageData } from "@napi-rs/canvas";
import type { Innertube } from "youtubei.js";

const REQUEST_KEY = "O43z0dpjhgX20SCx4KAo";

let domWindow: any;
let webPoMinter: any;
let botguardClient: any;
let activeScriptId: string | null = null;
let initializing: Promise<any> | null = null;
let canvasPatched = false;

function patchCanvasSupport(window: any) {
  if (canvasPatched) return;

  const HTMLCanvasElement = window?.HTMLCanvasElement;
  if (!HTMLCanvasElement?.prototype) return;

  if (!Object.prototype.hasOwnProperty.call(HTMLCanvasElement.prototype, '_napiCanvasState')) {
    Object.defineProperty(HTMLCanvasElement.prototype, '_napiCanvasState', {
      configurable: true,
      enumerable: false,
      writable: true,
      value: null
    });
  }

  HTMLCanvasElement.prototype.getContext = function getContext(type: string, options?: any) {
    if (type !== '2d') return null;

    const width = Number.isFinite((this as any).width) && (this as any).width > 0 ? Number((this as any).width) : 300;
    const height = Number.isFinite((this as any).height) && (this as any).height > 0 ? Number((this as any).height) : 150;

    const state = (this as any)._napiCanvasState || {};

    if (!state.canvas) {
      state.canvas = createCanvas(width, height);
    } else if (state.canvas.width !== width || state.canvas.height !== height) {
      state.canvas.width = width;
      state.canvas.height = height;
    }

    state.context = state.canvas.getContext('2d', options);
    (this as any)._napiCanvasState = state;
    return state.context;
  };

  HTMLCanvasElement.prototype.toDataURL = function toDataURL(...args: any[]) {
    if (!(this as any)._napiCanvasState?.canvas) {
      const width = Number.isFinite((this as any).width) && (this as any).width > 0 ? Number((this as any).width) : 300;
      const height = Number.isFinite((this as any).height) && (this as any).height > 0 ? Number((this as any).height) : 150;
      (this as any)._napiCanvasState = {
        canvas: createCanvas(width, height),
        context: null
      };
    }
    return (this as any)._napiCanvasState.canvas.toDataURL(...args);
  };

  if (!window.ImageData) window.ImageData = CanvasImageData;
  if (!Reflect.has(globalThis, 'ImageData')) {
    Object.defineProperty(globalThis, 'ImageData', {
      configurable: true,
      enumerable: false,
      writable: true,
      value: CanvasImageData
    });
  }

  canvasPatched = true;
}

function setupDOM(userAgent: string) {
  if (domWindow) return;

  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "https://www.youtube.com/",
    userAgent
  });

  domWindow = dom.window;

  const globalAssignments: Record<string, any> = {
    window: domWindow,
    document: domWindow.document,
    location: domWindow.location,
    origin: domWindow.origin,
    navigator: domWindow.navigator,
    HTMLElement: domWindow.HTMLElement,
    atob: domWindow.atob,
    btoa: domWindow.btoa,
    crypto: domWindow.crypto,
    performance: domWindow.performance,
    HTMLCanvasElement: domWindow.HTMLCanvasElement
  };

  for (const [key, value] of Object.entries(globalAssignments)) {
    if (!Reflect.has(globalThis, key)) {
      Object.defineProperty(globalThis, key, {
        configurable: true,
        enumerable: false,
        writable: true,
        value
      });
    }
  }

  if (!Reflect.has(globalThis, 'self')) {
    Object.defineProperty(globalThis, 'self', {
      configurable: true,
      enumerable: false,
      writable: true,
      value: globalThis
    });
  }

  patchCanvasSupport(domWindow);

  // O jsdom tenta usar o pacote `canvas` (node-canvas) internamente e, quando não existe,
  // o HTMLCanvasElement.getContext dispara "Not implemented".
  // Em vez de depender do node-canvas, interceptamos a criação do elemento canvas e
  // injetamos um getContext próprio baseado em @napi-rs/canvas.
  const originalCreateElement = domWindow.document.createElement.bind(domWindow.document);
  domWindow.document.createElement = ((tagName: string, ...args: any[]) => {
    const el = originalCreateElement(tagName, ...args);
    if (String(tagName).toLowerCase() === 'canvas') {
      Object.defineProperty(el, 'getContext', {
        configurable: true,
        writable: true,
        value: function (contextId: string) {
          if (contextId !== '2d') return null;

          const width = (this as any).width || 300;
          const height = (this as any).height || 150;

          let canvas = (this as any).__napiCanvas;
          if (!canvas) {
            canvas = createCanvas(width, height);
            (this as any).__napiCanvas = canvas;
          } else {
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
          }

          return canvas.getContext('2d');
        }
      });
    }
    return el;
  }) as any;
}

function reset() {
  try { botguardClient?.shutdown?.(); } catch {}
  if (activeScriptId)
    domWindow?.document?.getElementById(activeScriptId)?.remove();

  botguardClient = null;
  webPoMinter = null;
  activeScriptId = null;
  initializing = null;
}

async function initBotguard(innertube: Innertube, force = false) {
  if (webPoMinter && !force) return webPoMinter;
  if (initializing) return initializing;

  initializing = (async () => {
    console.log('[PoToken] Inicializando BotGuard...');
    setupDOM(innertube.session.context.client.userAgent || USER_AGENT);

    const res = await innertube.getAttestationChallenge(
      "ENGAGEMENT_TYPE_UNBOUND"
    );

    const challenge = res?.bg_challenge;
    if (!challenge) {
      console.error('[PoToken] Nenhum BotGuard challenge recebido! Resposta:', JSON.stringify(res).substring(0, 200));
      throw new Error("No BotGuard challenge");
    }
    console.log('[PoToken] BotGuard challenge recebido, program length:', challenge.program?.length ?? 0);

    const scriptUrl =
      challenge.interpreter_url
        ?.private_do_not_access_or_else_trusted_resource_url_wrapped_value;

    if (!domWindow.document.getElementById(scriptUrl)) {
      const js = await (await fetch(`https:${scriptUrl}`)).text();
      const script = domWindow.document.createElement("script");
      script.id = scriptUrl;
      script.textContent = js;
      domWindow.document.head.appendChild(script);
      activeScriptId = script.id;
      new domWindow.Function(js)();
    }

    botguardClient = await BG.BotGuardClient.create({
      program: challenge.program,
      globalName: challenge.global_name,
      globalObj: globalThis
    });

    const webPoSignalOutput: any[] = [];
    const snapshot = await botguardClient.snapshot({ webPoSignalOutput });

    const it = await fetch(buildURL("GenerateIT", true), {
      method: "POST",
      headers: {
        "content-type": "application/json+protobuf",
        "x-goog-api-key": GOOG_API_KEY
      },
      body: JSON.stringify([REQUEST_KEY, snapshot])
    });

    const token = ((await it.json()) as any)?.[0];
    console.log('[PoToken] IntegrityToken obtido:', token ? 'OK (length: ' + token.length + ')' : 'FALHOU');
    webPoMinter = await BG.WebPoMinter.create(
      { integrityToken: token },
      webPoSignalOutput
    );
    console.log('[PoToken] WebPoMinter criado com sucesso');

    return webPoMinter;
  })().finally(() => (initializing = null));

  return initializing;
}

export function generateColdStartPoToken(binding: string): string {
  return BG.PoToken.generateColdStartToken(binding);
}

export async function getWebPoMinter(innertube: Innertube, force = false) {
  const minter = await initBotguard(innertube, force);

  return {
    coldStart(binding: string) {
      return generateColdStartPoToken(binding);
    },
    async mint(binding: string) {
      return minter.mintAsWebsafeString(binding);
    }
  };
}

export function invalidatePoMinter() {
  reset();
}
