import type { HttpClient } from '../../core/http-client.ts';
import { parseUsage } from './parse.ts';
import type { Usage } from './types.ts';

export async function getUsage(http: HttpClient): Promise<Usage> {
  const body = await http.request({ method: 'GET', path: '/v2/usage' });
  return parseUsage(JSON.parse(body));
}
