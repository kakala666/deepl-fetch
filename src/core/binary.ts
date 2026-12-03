import { ArgumentError } from './errors.ts';

/**
 * File content given to the library: bytes (a Node Buffer is a Uint8Array), a Blob or File, or
 * a stream of bytes. File paths are accepted only by the functions of `deepl-fetch/fs`.
 */
export type BinaryInput = Blob | ArrayBuffer | ArrayBufferView | ReadableStream<Uint8Array>;

/**
 * Converts the input to a Blob. Throws ArgumentError for a string: deepl-node reads a string
 * as a file path, and sending the path as content would fail silently.
 */
export async function toBlob(input: BinaryInput, name: string): Promise<Blob> {
  if (typeof input === 'string') {
    throw new ArgumentError(
      `${name} must be file content (Uint8Array, ArrayBuffer, Blob or ReadableStream), not a ` +
        'string; to read a file path, use the functions of deepl-fetch/fs',
    );
  }
  if (input instanceof Blob) return input;
  if (input instanceof ArrayBuffer) return new Blob([input]);
  if (ArrayBuffer.isView(input)) {
    // Copied: a Blob part must be backed by an ArrayBuffer, not a SharedArrayBuffer.
    return new Blob([new Uint8Array(input.buffer, input.byteOffset, input.byteLength).slice()]);
  }
  if (input instanceof ReadableStream) {
    return new Response(input).blob();
  }
  throw new ArgumentError(
    `${name} must be a Uint8Array, ArrayBuffer, Blob or ReadableStream of bytes`,
  );
}

/** Reads the input as UTF-8 text. */
export async function readAsText(input: BinaryInput, name: string): Promise<string> {
  return (await toBlob(input, name)).text();
}
