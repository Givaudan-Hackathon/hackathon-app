import process from 'node:process';
import { URL } from 'node:url';

export function dataServiceAuth(baseUrl) {
  const secret = process.env.DATA_API_SECRET;
  if (!secret || !/^[a-f0-9]{64}$/.test(secret))
    throw new Error('DATA_API_SECRET manquante ou invalide.');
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
  return { Authorization: `Bearer ${secret}` };
}
