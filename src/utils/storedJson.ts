export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Lê um JSON que a própria aplicação salvou no navegador. O que está ausente,
 * cortado ou em outro formato vale `fallback`, como se nunca tivesse sido salvo.
 */
export function readStoredJson<T>(
  storage: Storage,
  key: string,
  isValid: (value: unknown) => value is T,
  fallback: T,
): T {
  try {
    const value: unknown = JSON.parse(storage.getItem(key) ?? 'null');
    return isValid(value) ? value : fallback;
  } catch {
    return fallback;
  }
}
