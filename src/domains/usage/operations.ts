import type { HttpClient } from '../../core/http-client.ts';
import { parseResponse } from '../../core/json.ts';
import type { RequestOptions } from '../../core/request-options.ts';
import { parseUsage } from './parse.ts';
import type { Usage } from './types.ts';

export async function getUsage(http: HttpClient, options?: RequestOptions): Promise<Usage> {
  const content = await http.request({
    method: 'GET',
    path: '/v2/usage',
    signal: options?.signal,
  });
  return parseResponse(content, parseUsage);
}
