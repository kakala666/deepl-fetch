/**
 * The file system operations the file path functions need. Each runtime gets its own
 * implementation: Bun uses Bun.file, other runtimes node:fs/promises.
 */
export interface FileSystemPort {
  /**
   * Reads the file at the path. Fails like node:fs: with code 'ENOENT' for a missing file and
   * 'EISDIR' for a directory.
   */
  readFile(path: string): Promise<Blob>;

  /**
   * Creates the file for writing, failing with code 'EEXIST' if it exists. Returns a stream
   * that writes to it, and a function that removes it.
   */
  createFile(path: string): Promise<OutputFile>;

  /** True if something exists at the path. */
  exists(path: string): Promise<boolean>;

  /** Fails, like node:fs access(), unless the directory exists and is writable. */
  checkWritableDirectory(path: string): Promise<void>;
}

/** A file being written. */
export interface OutputFile {
  stream: WritableStream<Uint8Array>;
  /** Removes the file, ignoring failures; for a write that failed part way. */
  remove(): Promise<void>;
}

/** The error code of a file system error, as node:fs sets it. */
export function errorCode(error: unknown): string | undefined {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

/** An error like the ones node:fs throws, with a code and the path. */
export function fsError(code: string, message: string, path: string): Error {
  return Object.assign(new Error(`${code}: ${message}, '${path}'`), { code, path });
}

/** The last part of a path, with / or \ as separator. */
export function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/** The directory part of a path, with / or \ as separator; '.' for a bare file name. */
export function dirName(path: string): string {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  if (index < 0) return '.';
  return index === 0 ? path.slice(0, 1) : path.slice(0, index);
}
