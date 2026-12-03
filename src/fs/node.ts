// deepl-fetch/fs for runtimes with node:fs: Node.js and Deno (Bun, too, though it gets bun.ts).

import { constants } from 'node:fs';
import { access, open, readFile, stat, unlink } from 'node:fs/promises';
import { fileFunctions } from './operations.ts';
import type { FileSystemPort } from './port.ts';

export const nodeFileSystem: FileSystemPort = {
  async readFile(path) {
    return new Blob([await readFile(path)]);
  },

  async createFile(path) {
    const handle = await open(path, 'wx');
    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      await handle.close();
    };
    return {
      stream: new WritableStream<Uint8Array>({
        async write(chunk) {
          await handle.write(chunk);
        },
        close,
        async abort() {
          await close().catch(() => {});
        },
      }),
      async remove() {
        await close().catch(() => {});
        await unlink(path).catch(() => {});
      },
    };
  },

  async exists(path) {
    return stat(path).then(
      () => true,
      () => false,
    );
  },

  async checkWritableDirectory(path) {
    await access(path, constants.W_OK);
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
} = fileFunctions(nodeFileSystem);
