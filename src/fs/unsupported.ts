// deepl-fetch/fs for runtimes without a file system, such as Cloudflare Workers. Selected by the
// "workerd" export condition: every function rejects, pointing to the content-based methods.

import { DeepLError } from '../index.ts';
import type { FileFunctions } from './operations.ts';

function unsupported(name: string) {
  return async (): Promise<never> => {
    throw new DeepLError(
      `deepl-fetch/fs ${name}() needs a file system, which this runtime does not have; use the ` +
        'DeepLClient method that takes content or a stream instead',
    );
  };
}

export const translateDocument: FileFunctions['translateDocument'] =
  unsupported('translateDocument');
export const translateDocumentUpload: FileFunctions['translateDocumentUpload'] =
  unsupported('translateDocumentUpload');
export const translateDocumentDownload: FileFunctions['translateDocumentDownload'] = unsupported(
  'translateDocumentDownload',
);
export const createGlossaryWithCsv: FileFunctions['createGlossaryWithCsv'] =
  unsupported('createGlossaryWithCsv');
export const importTranslationMemoryFromFilepath: FileFunctions['importTranslationMemoryFromFilepath'] =
  unsupported('importTranslationMemoryFromFilepath');
export const exportTranslationMemoryToFilepath: FileFunctions['exportTranslationMemoryToFilepath'] =
  unsupported('exportTranslationMemoryToFilepath');
export const downloadTranslationMemoryExport: FileFunctions['downloadTranslationMemoryExport'] =
  unsupported('downloadTranslationMemoryExport');
