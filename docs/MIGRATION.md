# 从 deepl-node 迁移

大多数情况下只需修改 import：

```diff
- import * as deepl from 'deepl-node';
+ import * as deepl from 'deepl-fetch';
```

## 差异

| deepl-node                                                                                                                                                   | deepl-fetch                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `Buffer`、Node 流（`fs.ReadStream` 等）                                                                                                                      | `Uint8Array`、`ArrayBuffer`、`Blob`、`ReadableStream`                                                             |
| 接受文件路径的方法（`translateDocument` 传路径、`createGlossaryWithCsv` 传路径、`importTranslationMemoryFromFilepath`、`exportTranslationMemoryToFilepath`） | 核心方法接受二进制数据；文件路径版本从 `deepl-fetch/fs` 导入                                                      |
| 文件参数传字符串表示文件路径                                                                                                                                 | 核心方法传字符串会抛出 `ArgumentError`（避免把路径本身当作文件内容发送）                                          |
| `proxy` 选项（axios 实现）                                                                                                                                   | 保留同样的格式。Bun、Deno 原生支持；Node 上请注入 `fetch`（见下文）                                               |
| `loglevel` 日志                                                                                                                                              | 通过 `logger` 选项注入                                                                                            |
| —                                                                                                                                                            | 新增 `fetch` 选项，可注入自定义的 `fetch` 实现                                                                    |
| `loglevel` 的 `deepl` logger 控制日志级别                                                                                                                    | 传入 `logger: console` 即可输出；默认不输出任何日志                                                               |
| `translateDocument(input, outputFile, …)`、`translateDocumentDownload(handle, outputFile)` 输出到路径或 Node 可写流                                          | 核心方法输出到 Web 标准的 `WritableStream<Uint8Array>`；写入文件路径用 `deepl-fetch/fs`                           |
| `downloadTranslationMemoryExport(job, outputFile)` 输出到路径或 Node 可写流                                                                                  | 核心方法输出到 `WritableStream<Uint8Array>`；写入文件路径用 `deepl-fetch/fs`                                      |
| `importTranslationMemoryFromFilepath(input)` 也接受 `Buffer` 和流                                                                                            | 核心层新增 `importTranslationMemory(content, options)`，接受字节、`Blob`/`File` 或流；路径版本在 `deepl-fetch/fs` |
| `exportTranslationMemoryToFilepath(tm, outputFile)`                                                                                                          | 核心层新增 `exportTranslationMemory(tm, output, options)`，输出到 `WritableStream`；路径版本在 `deepl-fetch/fs`   |

> 本文件会在移植过程中持续补充。
