import { Platform, type Types } from 'youtubei.js';

export function setupYoutubeJsEvaluator() {
  Platform.shim.eval = async (
    data: Types.BuildScriptResult,
    env: Record<string, Types.VMPrimative>
  ) => {
    const props: string[] = [];
    if (env.n) props.push(`n: exportedVars.nFunction("${env.n}")`);
    if (env.sig) props.push(`sig: exportedVars.sigFunction("${env.sig}")`);
    const code = `${data.output}\nreturn { ${props.join(', ')} }`;
    console.log('[Evaluator] eval chamado | n:', !!env.n, '| sig:', !!env.sig, '| code length:', code.length);
    try {
      const result = new Function(code)();
      console.log('[Evaluator] eval resultado: n=', result?.n ? String(result.n).substring(0,20) + '...' : 'N/A', '| sig=', result?.sig ? String(result.sig).substring(0,20) + '...' : 'N/A');
      return result;
    } catch (err: any) {
      console.error('[Evaluator] ERRO ao executar decipher function:', err?.message ?? err);
      throw err;
    }
  };
}
