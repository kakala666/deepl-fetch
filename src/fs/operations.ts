// The file path versions of the client methods, built on a FileSystemPort. They behave like the
// methods of deepl-node that take file paths. Like any user of the library, they use only its
// public API.

import {
  ArgumentError,
  type BinaryInput,
  type DeepLClient,
  type DocumentHandle,
  type DocumentStatus,
  type DocumentTranslateOptions,
  DocumentTranslationError,
  type GlossaryInfo,
  type ImportTranslationMemoryOptions,
  type LanguageCodeInput,
  type RequestOptions,
  type SourceLanguageCodeInput,
  type TargetLanguageCodeInput,
  type TranslationMemoryId,
  type TranslationMemoryInfo,
  type TranslationMemoryJob,
  TranslationMemoryJobError,
  type WaitOptions,
} from '../index.ts';
import { baseName, dirName, errorCode, type FileSystemPort, type OutputFile } from './port.ts';

/** A job that downloadTranslationMemoryExport() can read the download URL from. */
type ExportJob = Omit<TranslationMemoryJob, 'done' | 'ok' | 'creationTime' | 'updatedTime'>;

/** The file path functions of deepl-fetch/fs. */
export interface FileFunctions {
  /**
   * Translates the document at the input path, or the given content, into a new file at the
   * output path: uploads it, waits for the translation and downloads the result.
   * @throws {ArgumentError} If the input file does not exist; no request is sent.
   * @throws {DocumentTranslationError} For any other failure, including an unreadable input
   *     file, an existing output file or a missing output directory (checked before any
   *     request). A created output file is removed on failure.
   */
  translateDocument(
    client: DeepLClient,
    input: string | BinaryInput,
    outputPath: string,
    sourceLang: SourceLanguageCodeInput | null,
    targetLang: TargetLanguageCodeInput,
    options?: DocumentTranslateOptions,
  ): Promise<DocumentStatus>;

  /**
   * Uploads the document at the input path for translation. options.filename defaults to the
   * base name of the path.
   * @throws {ArgumentError} If the input file does not exist; no request is sent.
   */
  translateDocumentUpload(
    client: DeepLClient,
    inputPath: string,
    sourceLang: SourceLanguageCodeInput | null,
    targetLang: TargetLanguageCodeInput,
    options?: DocumentTranslateOptions,
  ): Promise<DocumentHandle>;

  /**
   * Downloads a translated document into a new file at the output path. An existing file fails
   * with EEXIST before the download; the file is removed if the download fails.
   */
  translateDocumentDownload(
    client: DeepLClient,
    handle: DocumentHandle,
    outputPath: string,
    options?: RequestOptions,
  ): Promise<void>;

  /** Creates a v2 glossary from the CSV file at the path. */
  createGlossaryWithCsv(
    client: DeepLClient,
    name: string,
    sourceLang: LanguageCodeInput,
    targetLang: LanguageCodeInput,
    csvPath: string,
    options?: RequestOptions,
  ): Promise<GlossaryInfo>;

  /**
   * Imports the TMX file at the input path, or the given content, as a new translation memory.
   * options.fileName defaults to the base name of the path.
   * @throws {ArgumentError} If the input file does not exist; no request is sent.
   * @throws {TranslationMemoryJobError} For any other failure.
   */
  importTranslationMemoryFromFilepath(
    client: DeepLClient,
    input: string | BinaryInput,
    options?: ImportTranslationMemoryOptions,
  ): Promise<TranslationMemoryJob>;

  /**
   * Exports a translation memory as a TMX file into a new file at the output path.
   * @throws {TranslationMemoryJobError} For any failure, including an existing output file or a
   *     missing output directory, checked before the export job is created.
   */
  exportTranslationMemoryToFilepath(
    client: DeepLClient,
    translationMemory: TranslationMemoryId | TranslationMemoryInfo,
    outputPath: string,
    options?: WaitOptions,
  ): Promise<TranslationMemoryJob>;

  /**
   * Downloads the TMX file of a completed export job into a new file at the output path. An
   * existing file fails with EEXIST before the download; the file is removed if it fails.
   */
  downloadTranslationMemoryExport(
    client: DeepLClient,
    job: ExportJob,
    outputPath: string,
    options?: RequestOptions,
  ): Promise<void>;
}

/** Reads an input file; a missing file becomes an ArgumentError carrying the node:fs error. */
async function readInput(fs: FileSystemPort, path: string): Promise<Blob> {
  try {
    return await fs.readFile(path);
  } catch (error) {
    if (errorCode(error) === 'ENOENT') {
      throw new ArgumentError(`input file '${path}' does not exist`, error as Error);
    }
    throw error;
  }
}

/** Writes into a new file with `write`, removing the file if it fails. */
async function writeNewFile(
  fs: FileSystemPort,
  path: string,
  write: (stream: WritableStream<Uint8Array>) => Promise<void>,
): Promise<void> {
  const file: OutputFile = await fs.createFile(path);
  try {
    await write(file.stream);
  } catch (error) {
    await file.remove();
    throw error;
  }
}

export function fileFunctions(fs: FileSystemPort): FileFunctions {
  return {
    async translateDocument(client, input, outputPath, sourceLang, targetLang, options) {
      let content: BinaryInput = input as BinaryInput;
      let filename = options?.filename;
      let file: OutputFile | undefined;
      try {
        if (typeof input === 'string') {
          content = await readInput(fs, input);
          filename ??= baseName(input);
        }
        file = await fs.createFile(outputPath);
        return await client.translateDocument(content, file.stream, sourceLang, targetLang, {
          ...options,
          ...(filename !== undefined ? { filename } : {}),
        });
      } catch (error) {
        await file?.remove();
        // A missing input file is the one failure that is not wrapped, as in deepl-node.
        const passThrough =
          error instanceof DocumentTranslationError ||
          (error instanceof ArgumentError && errorCode(error.error) === 'ENOENT');
        if (options?.signal?.aborted || passThrough) throw error;
        const cause = error instanceof Error ? error : undefined;
        throw new DocumentTranslationError(
          `Error occurred while translating document: ${cause?.message || error}`,
          undefined,
          cause,
        );
      }
    },

    async translateDocumentUpload(client, inputPath, sourceLang, targetLang, options) {
      const content = await readInput(fs, inputPath);
      return client.translateDocumentUpload(content, sourceLang, targetLang, {
        ...options,
        filename: options?.filename ?? baseName(inputPath),
      });
    },

    async translateDocumentDownload(client, handle, outputPath, options) {
      await writeNewFile(fs, outputPath, (stream) =>
        client.translateDocumentDownload(handle, stream, options),
      );
    },

    async createGlossaryWithCsv(client, name, sourceLang, targetLang, csvPath, options) {
      const csv = await readInput(fs, csvPath);
      return client.createGlossaryWithCsv(name, sourceLang, targetLang, csv, options);
    },

    async importTranslationMemoryFromFilepath(client, input, options) {
      if (typeof input !== 'string') {
        return client.importTranslationMemory(input, options);
      }
      let content: Blob;
      try {
        content = await readInput(fs, input);
      } catch (error) {
        if (error instanceof ArgumentError || options?.signal?.aborted) throw error;
        throw new TranslationMemoryJobError(
          error instanceof Error ? error.message : String(error),
          undefined,
          undefined,
          error instanceof Error ? error : undefined,
        );
      }
      return client.importTranslationMemory(content, {
        ...options,
        fileName: options?.fileName ?? baseName(input),
      });
    },

    async exportTranslationMemoryToFilepath(client, translationMemory, outputPath, options) {
      try {
        if (await fs.exists(outputPath)) {
          throw new TranslationMemoryJobError(`output file '${outputPath}' already exists`);
        }
        await fs.checkWritableDirectory(dirName(outputPath));
      } catch (error) {
        if (error instanceof TranslationMemoryJobError) throw error;
        throw new TranslationMemoryJobError(
          error instanceof Error ? error.message : String(error),
          undefined,
          undefined,
          error instanceof Error ? error : undefined,
        );
      }
      // The file is created when the download writes to it, after the export completed, so a
      // failed export leaves no file behind; it is created exclusively, so one that appeared
      // meanwhile is not overwritten.
      let file: OutputFile | undefined;
      let writer: WritableStreamDefaultWriter<Uint8Array> | undefined;
      const open = async () => {
        if (!writer) {
          file = await fs.createFile(outputPath);
          writer = file.stream.getWriter();
        }
        return writer;
      };
      const output = new WritableStream<Uint8Array>({
        async write(chunk) {
          await (await open()).write(chunk);
        },
        async close() {
          await (await open()).close();
        },
        async abort(reason) {
          await writer?.abort(reason).catch(() => {});
          await file?.remove();
        },
      });
      return client.exportTranslationMemory(translationMemory, output, options);
    },

    async downloadTranslationMemoryExport(client, job, outputPath, options) {
      await writeNewFile(fs, outputPath, (stream) =>
        client.downloadTranslationMemoryExport(job, stream, options),
      );
    },
  };
}
