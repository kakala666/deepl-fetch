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
