import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import { parseUsage } from './parse.ts';
import type { Usage } from './types.ts';

export async function getUsage(http: HttpClient): Promise<Usage> {
  const content = await http.request({ method: 'GET', path: '/v2/usage' });
  return parseResponse(content, parseUsage);
}
