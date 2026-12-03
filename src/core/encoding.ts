import type { RequestParameters } from './request-options.ts';

/**
 * Returns the JSON body with the extra body parameters added last, replacing fields of the same
 * name. A `null` value is sent as JSON `null`; an `undefined` value is ignored.
 */
export function mergeExtraBodyParameters(
  body: Record<string, unknown>,
  extraBodyParameters: RequestParameters | undefined,
): Record<string, unknown> {
  if (extraBodyParameters === undefined) return body;
  const merged = { ...body };
  for (const [name, value] of Object.entries(extraBodyParameters)) {
    if (value === undefined) continue;
    merged[name] = value;
  }
  return merged;
}

/**
 * Converts body fields to form parameters, as for the multipart document request: arrays are
 * joined with commas, other values converted to strings.
 */
export function toFormParameters(body: Record<string, unknown>): URLSearchParams {
  const data = new URLSearchParams();
  for (const [name, value] of Object.entries(body)) {
    data.append(name, Array.isArray(value) ? value.join(',') : String(value));
  }
  return data;
}

/**
 * Sets the extra body parameters on form parameters, replacing parameters of the same name; a
 * `null` value removes the parameter. Call it after all other parameters are set.
 */
export function setExtraBodyParameters(
  data: URLSearchParams,
  extraBodyParameters: RequestParameters | undefined,
): void {
  if (extraBodyParameters === undefined) return;
  for (const [name, value] of Object.entries(extraBodyParameters)) {
    if (value === undefined) continue;
    if (value === null) {
      data.delete(name);
    } else if (typeof value === 'string') {
      data.set(name, value);
    } else if (Array.isArray(value)) {
      data.set(name, value.join(','));
    } else if (typeof value === 'object') {
      data.set(name, JSON.stringify(value));
    } else {
      data.set(name, String(value));
    }
  }
}
