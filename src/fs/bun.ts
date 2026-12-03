// deepl-fetch/fs for Bun, with Bun.file. Selected by the "bun" export condition.

import { fileFunctions } from './operations.ts';
import { type FileSystemPort, fsError } from './port.ts';

export const bunFileSystem: FileSystemPort = {
  async readFile(path) {
    const file = Bun.file(path);
    const stats = await file.stat().catch((error: unknown) => {
      throw (error as { code?: unknown })?.code === 'ENOENT'
        ? fsError('ENOENT', 'no such file or directory', path)
        : error;
    });
    if (stats.isDirectory()) {
      throw fsError('EISDIR', 'illegal operation on a directory', path);
    }
    return file;
  },

  async createFile(path) {
    // Bun.write and FileSink overwrite an existing file, so it is checked first. Between the
    // check and the write another process could still create the file.
    if (await Bun.file(path).exists()) {
      throw fsError('EEXIST', 'file already exists', path);
    }
    const sink = Bun.file(path).writer();
    // Created now, so a later check finds it, even if nothing is written.
    sink.flush();
    let ended = false;
    const end = async () => {
      if (ended) return;
      ended = true;
      await sink.end();
    };
    return {
      stream: new WritableStream<Uint8Array>({
        async write(chunk) {
          sink.write(chunk);
          await sink.flush();
        },
        close: end,
        async abort() {
          await end().catch(() => {});
        },
      }),
      async remove() {
        await end().catch(() => {});
        await Bun.file(path)
          .delete()
          .catch(() => {});
      },
    };
  },

  async exists(path) {
    return Bun.file(path)
      .stat()
      .then(
        () => true,
        () => false,
      );
  },

  async checkWritableDirectory(path) {
    const stats = await Bun.file(path)
      .stat()
      .catch(() => {
        throw fsError('ENOENT', 'no such file or directory', path);
      });
    if (!stats.isDirectory()) {
      throw fsError('ENOTDIR', 'not a directory', path);
    }
  },
};

export const {
  translateDocument,
  translateDocumentUpload,
  translateDocumentDownload,
  createGlossaryWithCsv,
  importTranslationMemoryFromFilepath,
  exportTranslationMemoryToFilepath,
  downloadTranslationMemoryExport,
} = fileFunctions(bunFileSystem);
