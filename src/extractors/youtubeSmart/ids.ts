// aceitar só texto (sem http)
export const isPlainText = (q: string) => !/^https?:\/\//i.test(q);

export function extractVideoId(input: string): string | null {
  try {
    const url = new URL(input);
    const v = url.searchParams.get('v');
    if (v) return v;
    const last = url.pathname.split('/').filter(Boolean).at(-1);
    if (last && last.length === 11) return last;
    return null;
  } catch {
    // input não é URL
    const trimmed = input.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
    const match = trimmed.match(
      /(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/
    );
    return match?.[1] ?? null;
  }
}
