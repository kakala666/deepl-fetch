# deepl-fetch 架构设计

deepl-fetch 是 [deepl-node](https://github.com/DeepLcom/deepl-node)（MIT）的非官方移植版本：

- **对外 API 与 deepl-node 兼容**：类名、方法签名、错误类、类型名保持一致，迁移时只需改 import。
- **零运行时依赖**：核心层只使用 Web 标准 API（`fetch`、`FormData`、`Blob`、`URLSearchParams`、`AbortSignal`、`ReadableStream`、`TextEncoder`）。
- **跨运行时**：Bun、Node.js ≥ 20、Deno、Cloudflare Workers / Vercel Edge 等服务端与边缘环境。浏览器不在支持范围内（DeepL API 不允许跨域请求，且不应在前端暴露 Key）。
- **在 Bun 上使用 Bun 内置能力**：通过 package.json 条件导出（`"bun"` 条件）选择实现，例如文件读写使用 `Bun.file()` / `Bun.write()`，代理使用 `fetch(url, { proxy })`。

移植基准：deepl-node **2.0.0**（commit `b207056`）。

## 分层

```
┌──────────────────────────────────────────────┐
│ adapters  deepl-fetch/fs  文件路径版的便利方法  │ 只依赖公共 API
├──────────────────────────────────────────────┤
│ clients   DeepLClient / DeepLAdminClient     │ 门面类，每个方法一行委托
├──────────────────────────────────────────────┤
│ domains   translate / document / glossary …  │ 每个领域：组装请求 → 发送 → 解析
├──────────────────────────────────────────────┤
│ shared    语言码、ID 提取、CSV                 │
│ core      HTTP、重试、超时、错误、编码、平台信息   │ 只用 Web 标准 API
└──────────────────────────────────────────────┘
```

依赖规则（由 `tests/architecture.test.ts` 强制检查）：

1. `core` 不引用 `shared`、`domains`、`clients`、`fs`。
2. `shared` 只能引用 `core`。
3. `domains/<a>` 不引用 `domains/<b>`；需要共用的放进 `shared`。一个领域的选项若要接受另一个领域的资源（例如翻译选项接受 `GlossaryInfo`），该资源的信息类型放在 `shared/resources.ts`，由所属领域重新导出。
4. 只有 `clients` 组合多个领域。
5. `fs` 只依赖包的公共出口（`src/index.ts`）。

## 目录

```
src/
├─ index.ts                  # 公共出口，导出内容与 deepl-node 的 index 一致
├─ types.ts                  # 汇总并重新导出所有领域的公开类型
├─ core/
│  ├─ http-client.ts         # 请求流程：拼 URL、加 headers、调用 fetch、超时、重试、错误映射
│  ├─ retry.ts               # 退避策略（可注入时钟和 sleep）
│  ├─ errors.ts              # DeepLError 及其子类
│  ├─ status.ts              # HTTP 状态码 → 错误类型
│  ├─ encoding.ts            # 表单、查询串、JSON、额外请求参数
│  ├─ binary.ts              # 统一处理二进制输入，流相关工具
│  ├─ platform.ts            # 运行时检测、User-Agent
│  ├─ proxy.ts               # 代理：Bun 用 fetch 的 proxy 选项，Deno 用 createHttpClient，其余提示注入 fetch
│  ├─ logger.ts              # 可注入的 logger（替代 loglevel）
│  └─ options.ts             # 客户端选项、默认值、免费版 Key（:fx）选服务器地址
├─ shared/
│  ├─ language.ts            # 语言码的标准化和校验
│  ├─ language-codes.ts      # 语言码类型
│  ├─ ids.ts                 # 资源 ID 与引用类型（ID 或信息对象）、extractXxxId
│  ├─ resources.ts           # 被其他领域引用的资源信息类型（GlossaryInfo、StyleRuleInfo 等）
│  ├─ glossary-entries.ts    # GlossaryEntries（v2 与多语言术语表共用）
│  ├─ texts.ts               # 文本数组的校验（translate 与 write 共用）
│  └─ translation.ts         # 文本与文档翻译共用的请求体字段
├─ domains/
│  ├─ translate/             # /v2/translate
│  ├─ write/                 # /v2/write/rephrase、/v2/write/correct
│  ├─ document/              # /v2/document
│  ├─ glossary/              # /v2/glossaries，以及 GlossaryEntries
│  ├─ multilingual-glossary/ # /v3/glossaries
│  ├─ languages/             # /v3/languages、/v3/languages/resources
│  ├─ usage/                 # /v2/usage
│  ├─ style-rules/           # /v3/style_rules
│  ├─ style-profiles/        # /v3/style_profiles
│  ├─ translation-memory/    # /v3/translation_memories
│  ├─ spoken-terms/          # /v3/spoken-terms
│  └─ admin/                 # /v2/admin/developer-keys、/v2/admin/analytics
├─ clients/
│  ├─ http.ts                # 搭建 API 客户端与存储客户端（不带认证 Key）
│  ├─ deepl-client.ts
│  └─ admin-client.ts
└─ fs/
   ├─ index.ts               # 类型出口
   ├─ port.ts                # FileSystemPort 接口
   ├─ operations.ts          # 文件路径版方法（依赖 port）
   ├─ bun.ts                 # Bun.file / Bun.write
   ├─ node.ts                # node:fs/promises（Node、Deno）
   └─ unsupported.ts         # Workers 等无文件系统的环境
tests/
├─ helpers/                  # fake fetch、测试客户端工厂
├─ fixtures/                 # 预设的 API 响应与文档样本
├─ architecture.test.ts      # 分层依赖规则
├─ integration/              # 对 deepl-mock / 真实 API 运行（移植自 deepl-node 的 realApi 测试）
└─ runtime/                  # 用构建产物在 Node、Deno 上做冒烟测试
```

### 领域模块内部

| 文件            | 职责                                                    |
| --------------- | ------------------------------------------------------- |
| `types.ts`      | 公开类型（选项、结果）和内部使用的原始 API 响应类型     |
| `request.ts`    | 选项 → 请求体，参数校验（不合法时抛 `ArgumentError`）   |
| `parse.ts`      | 原始 JSON → 公开的数据模型                              |
| `operations.ts` | `(http, ...args) => Promise<T>`：request → http → parse |

门面类只做委托：

```ts
translateText(texts, sourceLang, targetLang, options) {
  return translate.translateText(this.http, texts, sourceLang, targetLang, options);
}
```

## core 的关键接口

```ts
interface HttpRequest {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  query?: Record<string, string | string[]>;
  body?: { form: URLSearchParams } | { json: unknown } | { multipart: FormData };
  responseType?: 'json' | 'text' | 'stream';
  errorContext?: 'glossary' | 'document' | 'document-download' | 'translation-memory';
  signal?: AbortSignal;
}

interface ClientOptions {
  serverUrl?: string;
  headers?: Record<string, string>;
  maxRetries?: number;
  minTimeout?: number;
  proxy?: ProxyConfig | string; // Bun、Deno 原生支持；Node 上抛出错误并提示改用 fetch 注入
  fetch?: typeof fetch; // 注入点：测试、代理、自定义 agent
  logger?: Logger;
  sendPlatformInfo?: boolean;
  appInfo?: AppInfo;
}
```

## 运行时差异的处理

按运行时区分的实现通过 package.json 条件导出选择，不在运行时用 `if` 判断：

```jsonc
"./fs": {
  "types":   "./dist/fs/index.d.ts",
  "bun":     "./dist/fs/bun.js",
  "workerd": "./dist/fs/unsupported.js",
  "import":  "./dist/fs/node.js"
}
```

同一接口的多个实现跑同一组契约测试。发布到 JSR 时（不支持条件导出），改用 `typeof Bun !== 'undefined'` 加动态 import 作为兜底。

## 测试策略

- **主要接缝**：`DeepLClient` / `DeepLAdminClient` 的公共方法，注入 fake `fetch`（等同于 deepl-node 离线测试中的 nock）。断言发出的请求（方法、路径、请求头、请求体）与解析后的结果。
- **`deepl-fetch/fs`**：对两个实现跑同一组契约测试，使用临时目录。
- **集成测试**：设置 `DEEPL_SERVER_URL` 指向 deepl-mock，或使用真实 Key 时运行；未配置时跳过。
- **跨运行时冒烟测试**：构建后在 Node、Deno 上加载 `dist` 跑核心用例。
- **架构测试**：扫描 import，检查上面的分层依赖规则。

## 与 deepl-node 的差异

见 [MIGRATION.md](./MIGRATION.md)。
