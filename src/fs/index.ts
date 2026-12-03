// Type entry of deepl-fetch/fs. At run time, package.json's export conditions select bun.ts on
// Bun, unsupported.ts on Cloudflare Workers and node.ts elsewhere; all export these functions.

export {
  createGlossaryWithCsv,
  downloadTranslationMemoryExport,
  exportTranslationMemoryToFilepath,
  importTranslationMemoryFromFilepath,
  translateDocument,
  translateDocumentDownload,
  translateDocumentUpload,
} from './node.ts';
export type { FileFunctions } from './operations.ts';
