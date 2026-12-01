export function getDataApiConfig(path: 'conversation' | 'parcours') {
  const baseUrl = process.env.DATA_API_BASE_URL;
  const timeout = Number(process.env.DATA_API_TIMEOUT_MS ?? 30_000);
  if (
    !baseUrl ||
    !Number.isInteger(timeout) ||
    timeout < 1 ||
    timeout > 120_000
  )
    throw new Error('Invalid Data configuration');

  const url = new URL(`${baseUrl.replace(/\/+$/, '')}/${path}`);
  if (!['http:', 'https:'].includes(url.protocol))
    throw new Error('Invalid protocol');

  return { url: url.href, timeout };
}

export function postDataJson(
  url: string,
  payload: Record<string, unknown>,
  signal: AbortSignal,
): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
    },
    body: JSON.stringify(payload),
    signal,
  });
}

export function dataRequestTimedOut(
  signal: AbortSignal,
  error: unknown,
): boolean {
  return (
    signal.aborted ||
    (error instanceof Error &&
      ['TimeoutError', 'AbortError'].includes(error.name))
  );
}
