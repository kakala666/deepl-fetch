import { DeepLError } from './errors.ts';

/**
 * Parses a response body as JSON and converts it; any failure, malformed JSON or an unexpected
 * shape that makes `convert` throw, becomes a DeepLError. A DeepLError that `convert` throws to
 * describe the problem is passed through.
 */
export function parseResponse<T>(content: string, convert: (body: unknown) => T): T {
  try {
    return convert(JSON.parse(content));
  } catch (error) {
    if (error instanceof DeepLError) throw error;
    throw new DeepLError(`Error parsing response JSON: ${error}`);
  }
}
