# deepl-fetch

> **Unofficial.** Not affiliated with or endorsed by DeepL SE.

A dependency-free [DeepL API](https://developers.deepl.com/) client built on web-standard
`fetch`. It is an API-compatible port of the official
[deepl-node](https://github.com/DeepLcom/deepl-node) library (2.0.0) and runs on Bun, Node.js
(≥ 20), Deno and edge runtimes such as Cloudflare Workers.

- **Same API as deepl-node**: `DeepLClient`, `DeepLAdminClient`, the same method names, options,
  result types and error classes. Migrating is mostly a change of the import.
- **No dependencies**: `fetch`, `FormData`, `Blob`, `ReadableStream` and `AbortSignal` only.
- **File paths are optional**: the client takes bytes, Blobs and streams; functions that take
  file paths live in `deepl-fetch/fs`, which uses `Bun.file` on Bun and `node:fs` elsewhere.

## Installation

```sh
bun add deepl-fetch
# or: npm install deepl-fetch
```

## Usage

```ts
import * as deepl from 'deepl-fetch';

const client = new deepl.DeepLClient(process.env.DEEPL_AUTH_KEY!);

const result = await client.translateText('Hello, world!', null, 'de');
console.log(result.text); // Hallo, Welt!

const results = await client.translateText(['Hello', 'Goodbye'], 'en', 'fr', {
  formality: 'more',
});
```

Keys ending in `:fx` use the DeepL API Free server automatically.

### Documents

The client reads the document from bytes, a `Blob` or `File`, or a `ReadableStream`, and writes
the translation into a `WritableStream`:

```ts
const output = new WritableStream<Uint8Array>({
  write(chunk) {
    /* … */
  },
});
const status = await client.translateDocument(new File([bytes], 'report.docx'), output, 'en', 'de');
console.log(status.billedCharacters);
```

With a file system, `deepl-fetch/fs` takes paths, like deepl-node:

```ts
import { translateDocument } from 'deepl-fetch/fs';

await translateDocument(client, 'report.docx', 'report.de.docx', 'en', 'de');
```

`deepl-fetch/fs` also offers `translateDocumentUpload`, `translateDocumentDownload`,
`createGlossaryWithCsv`, `importTranslationMemoryFromFilepath`,
`exportTranslationMemoryToFilepath` and `downloadTranslationMemoryExport`.

### Everything else

All methods of deepl-node are available: glossaries (v2 and multilingual), `rephraseText` and
`correctText`, languages and language resources, style rules, style profiles, translation
memories, spoken terms, usage, and the `DeepLAdminClient` for usage analytics and developer keys.
See the [deepl-node documentation](https://github.com/DeepLcom/deepl-node#readme) and the type
declarations of this package.

## Options

```ts
const client = new deepl.DeepLClient(authKey, {
  serverUrl: 'https://api.deepl.com', // default: chosen by the key
  maxRetries: 5, // retries of 429, 5xx and network failures
  minTimeout: 10_000, // per attempt, in milliseconds
  headers: { 'X-Custom': 'value' },
  appInfo: { appName: 'my-app', appVersion: '1.2.3' },
  logger: console, // default: no logging
  fetch: myFetch, // default: the global fetch
  proxy: 'http://user:pass@proxy.example.com:3128', // Bun and Deno
});
```

Every method takes a `signal` to cancel it:

```ts
await client.translateText('Hello', null, 'de', { signal: AbortSignal.timeout(5000) });
```

### Proxies

On Bun and Deno, the `proxy` option is passed to their `fetch`. On Node.js, `fetch` has no proxy
option; pass a fetch that uses a proxy agent, or set `HTTPS_PROXY` and `NODE_USE_ENV_PROXY=1`:

```ts
import { fetch as undiciFetch, ProxyAgent } from 'undici';

const dispatcher = new ProxyAgent('http://proxy.example.com:3128');
const client = new deepl.DeepLClient(authKey, {
  fetch: (input, init) => undiciFetch(input, { ...init, dispatcher }),
});
```

## Migrating from deepl-node

See [docs/MIGRATION.md](docs/MIGRATION.md). In short: streams and bytes instead of Node streams
and Buffers, and file paths through `deepl-fetch/fs`.

## Development

```sh
bun install
bun run check   # typecheck, lint, tests
bun run build   # dist/
```

- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Porting status: [docs/PORTING.md](docs/PORTING.md)

## License

MIT. Includes code ported from deepl-node, © DeepL SE, under the MIT license; see
[NOTICE](NOTICE).
