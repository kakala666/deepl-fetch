/**
 * Extra request parameters to be passed with requests. In a JSON body each value is sent with
 * its JSON type, `null` as JSON `null`; in a form body a `null` value removes the parameter of
 * that name. An `undefined` value is ignored.
 */
export type RequestParameters = Record<string, unknown>;

/** Options accepted by every request method. */
export interface RequestOptions {
  /**
   * Cancels the call when aborted: the HTTP request in flight, any retry not yet sent and, for
   * polling methods, the wait between status checks. The returned promise then rejects with the
   * signal's abort reason (an `AbortError` DOMException unless `abort()` was given a reason),
   * never wrapped in a DeepLError. Aborting does not undo what the API already processed.
   */
  signal?: AbortSignal;
}

/** Options for methods that poll until an operation completes. */
export interface WaitOptions extends RequestOptions {
  /**
   * Maximum time to wait in milliseconds; when it expires, the method rejects with a
   * DeepLError. Status is polled every 5 seconds. If unset, the method waits without limit.
   */
  timeoutMs?: number;
}

/** Options for requests that send a body, extended by the options of each operation. */
export interface BaseRequestOptions extends RequestOptions {
  /**
   * Extra parameters to be added to the request body.
   * Keys in this object will be added to the request body, and can override built-in parameters.
   * Values keep their JSON type in JSON bodies; `null` is sent as JSON `null` in JSON bodies
   * and removes the parameter of that name in the document upload's form body.
   * This is mostly used by DeepL employees to test functionality, or for beta programs.
   */
  extraBodyParameters?: RequestParameters;
}
