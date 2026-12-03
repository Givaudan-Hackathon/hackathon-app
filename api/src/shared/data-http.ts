export function getDataApiConfig(path: 'conversation' | 'parcours') {
  const baseUrl = process.env.DATA_API_BASE_URL;
  const secret = process.env.DATA_API_SECRET;
  const timeout = Number(process.env.DATA_API_TIMEOUT_MS ?? 30_000);
  if (
    !baseUrl ||
    !secret ||
    !/^[a-f0-9]{64}$/.test(secret) ||
    !Number.isInteger(timeout) ||
    timeout < 1 ||
    timeout > 120_000
  )
    throw new Error(
      'Configuration Data invalide : vérifier DATA_API_BASE_URL, DATA_API_SECRET et DATA_API_TIMEOUT_MS.',
    );

  const url = URL.parse(baseUrl);
  if (
    !url ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    (url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]', 'data'].includes(url.hostname)
      ))
  )
    throw new Error('URL Data invalide : HTTPS requis hors réseau local.');
  url.pathname = url.pathname.replace(/\/+$/, '') + '/' + path;

  return { url: url.href, timeout, secret };
}

export function postDataJson(
  url: string,
  payload: Record<string, unknown>,
  signal: AbortSignal,
  secret: string,
): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secret}`,
      'ngrok-skip-browser-warning': 'true',
    },
    body: JSON.stringify(payload),
    signal,
    redirect: 'error',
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
