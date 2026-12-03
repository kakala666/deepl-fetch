/** A WritableStream that collects what is written to it, as an output for downloads. */
export function collectingStream() {
  const chunks: Uint8Array[] = [];
  let aborted: unknown;
  let closed = false;
  const stream = new WritableStream<Uint8Array>({
    write(chunk) {
      chunks.push(chunk);
    },
    close() {
      closed = true;
    },
    abort(reason) {
      aborted = reason ?? true;
    },
  });
  return {
    stream,
    text: () => new TextDecoder().decode(Buffer.concat(chunks)),
    get aborted() {
      return aborted;
    },
    get closed() {
      return closed;
    },
  };
}
