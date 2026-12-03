# 移植进度

基准：deepl-node **2.0.0**（commit `b207056`）。参考测试一列是 deepl-node `tests/offline/` 下对应的测试文件。

状态：⬜ 未开始 · 🟨 进行中 · ✅ 完成

## 基础设施

| 模块                                                             | 参考测试                     | 状态 |
| ---------------------------------------------------------------- | ---------------------------- | ---- |
| 错误类（`DeepLError` 及子类）                                    | `errors.test.ts`             | 🟨   |
| HTTP 客户端（重试、退避、超时、错误映射）                        | `httpClient.test.ts`         | 🟨   |
| 客户端选项（serverUrl、:fx、headers、appInfo、sendPlatformInfo） | `deeplClientOptions.test.ts` | 🟨   |
| 取消（`AbortSignal`）                                            | `cancellation.test.ts`       | 🟨   |
| 代理（Bun / Deno / Node 提示）                                   | `realApi/proxy.test.ts`      | ⬜   |
| `isFreeAccountAuthKey`                                           | —                            | ✅   |
| `GlossaryEntries`                                                | `glossaries.test.ts`         | ✅   |

## DeepLClient

### usage

| 方法       | 参考测试        | 状态 |
| ---------- | --------------- | ---- |
| `getUsage` | `usage.test.ts` | ✅   |

### languages

| 方法                       | 参考测试            | 状态 |
| -------------------------- | ------------------- | ---- |
| `getSourceLanguages`       | `languages.test.ts` | ✅   |
| `getTargetLanguages`       | `languages.test.ts` | ✅   |
| `getGlossaryLanguagePairs` | `languages.test.ts` | ✅   |
| `getLanguageResources`     | `languages.test.ts` | ✅   |
| `getLanguagesForResource`  | `languages.test.ts` | ✅   |

### translate

| 方法            | 参考测试                | 状态 |
| --------------- | ----------------------- | ---- |
| `translateText` | `translateText.test.ts` | ✅   |

### write

| 方法           | 参考测试               | 状态 |
| -------------- | ---------------------- | ---- |
| `rephraseText` | `rephraseText.test.ts` | ✅   |
| `correctText`  | `correctText.test.ts`  | ✅   |

### document

| 方法                             | 参考测试                    | 状态 |
| -------------------------------- | --------------------------- | ---- |
| `translateDocumentUpload`        | `translateDocument.test.ts` | ✅   |
| `translateDocumentGetStatus`     | `translateDocument.test.ts` | ✅   |
| `translateDocumentWaitUntilDone` | `translateDocument.test.ts` | ✅   |
| `translateDocumentDownload`      | `translateDocument.test.ts` | ✅   |
| `translateDocument`              | `translateDocument.test.ts` | ✅   |

### glossary（v2）

| 方法                    | 参考测试             | 状态 |
| ----------------------- | -------------------- | ---- |
| `createGlossary`        | `glossaries.test.ts` | ✅   |
| `createGlossaryWithCsv` | `glossaries.test.ts` | ✅   |
| `getGlossary`           | `glossaries.test.ts` | ✅   |
| `listGlossaries`        | `glossaries.test.ts` | ✅   |
| `getGlossaryEntries`    | `glossaries.test.ts` | ✅   |
| `deleteGlossary`        | `glossaries.test.ts` | ✅   |

### multilingual-glossary（v3）

| 方法                                           | 参考测试                         | 状态 |
| ---------------------------------------------- | -------------------------------- | ---- |
| `createMultilingualGlossary`                   | `multilingualGlossaries.test.ts` | ✅   |
| `createMultilingualGlossaryFromCsv`            | `multilingualGlossaries.test.ts` | ✅   |
| `getMultilingualGlossary`                      | `multilingualGlossaries.test.ts` | ✅   |
| `getMultilingualGlossaryDictionaryEntries`     | `multilingualGlossaries.test.ts` | ✅   |
| `listMultilingualGlossaries`                   | `multilingualGlossaries.test.ts` | ✅   |
| `deleteMultilingualGlossary`                   | `multilingualGlossaries.test.ts` | ✅   |
| `deleteMultilingualGlossaryDictionary`         | `multilingualGlossaries.test.ts` | ✅   |
| `replaceMultilingualGlossaryDictionary`        | `multilingualGlossaries.test.ts` | ✅   |
| `replaceMultilingualGlossaryDictionaryFromCsv` | `multilingualGlossaries.test.ts` | ✅   |
| `updateMultilingualGlossary`                   | `multilingualGlossaries.test.ts` | ✅   |
| `updateMultilingualGlossaryName`               | `multilingualGlossaries.test.ts` | ✅   |
| `updateMultilingualGlossaryDictionary`         | `multilingualGlossaries.test.ts` | ✅   |
| `updateMultilingualGlossaryDictionaryFromCsv`  | `multilingualGlossaries.test.ts` | ✅   |

### spoken-terms

| 方法                     | 参考测试              | 状态 |
| ------------------------ | --------------------- | ---- |
| `createSpokenTerms`      | `spokenTerms.test.ts` | ✅   |
| `listSpokenTerms`        | `spokenTerms.test.ts` | ✅   |
| `getSpokenTerms`         | `spokenTerms.test.ts` | ✅   |
| `updateSpokenTerms`      | `spokenTerms.test.ts` | ✅   |
| `getSpokenTermsEntries`  | `spokenTerms.test.ts` | ✅   |
| `replaceSpokenTermsList` | `spokenTerms.test.ts` | ✅   |
| `deleteSpokenTerms`      | `spokenTerms.test.ts` | ✅   |
| `deleteSpokenTermsList`  | `spokenTerms.test.ts` | ✅   |

### style-rules

| 方法                               | 参考测试             | 状态 |
| ---------------------------------- | -------------------- | ---- |
| `getAllStyleRules`                 | `styleRules.test.ts` | ✅   |
| `createStyleRule`                  | `styleRules.test.ts` | ✅   |
| `getStyleRule`                     | `styleRules.test.ts` | ✅   |
| `updateStyleRuleName`              | `styleRules.test.ts` | ✅   |
| `deleteStyleRule`                  | `styleRules.test.ts` | ✅   |
| `updateStyleRuleConfiguredRules`   | `styleRules.test.ts` | ✅   |
| `createStyleRuleCustomInstruction` | `styleRules.test.ts` | ✅   |
| `getStyleRuleCustomInstruction`    | `styleRules.test.ts` | ✅   |
| `updateStyleRuleCustomInstruction` | `styleRules.test.ts` | ✅   |
| `deleteStyleRuleCustomInstruction` | `styleRules.test.ts` | ✅   |

### style-profiles

| 方法                 | 参考测试                | 状态 |
| -------------------- | ----------------------- | ---- |
| `listStyleProfiles`  | `styleProfiles.test.ts` | ✅   |
| `createStyleProfile` | `styleProfiles.test.ts` | ✅   |
| `getStyleProfile`    | `styleProfiles.test.ts` | ✅   |
| `updateStyleProfile` | `styleProfiles.test.ts` | ✅   |
| `deleteStyleProfile` | `styleProfiles.test.ts` | ✅   |

### translation-memory

| 方法                                | 参考测试                      | 状态 |
| ----------------------------------- | ----------------------------- | ---- |
| `listTranslationMemories`           | `translationMemories.test.ts` | ✅   |
| `getTranslationMemory`              | `translationMemories.test.ts` | ✅   |
| `listTranslationMemorySegments`     | `translationMemories.test.ts` | ✅   |
| `deleteTranslationMemory`           | `translationMemories.test.ts` | ✅   |
| `createTranslationMemoryImport`     | `translationMemories.test.ts` | ✅   |
| `uploadTranslationMemoryFile`       | `translationMemories.test.ts` | ✅   |
| `createTranslationMemoryExport`     | `translationMemories.test.ts` | ✅   |
| `getTranslationMemoryJob`           | `translationMemories.test.ts` | ✅   |
| `waitUntilTranslationMemoryJobDone` | `translationMemories.test.ts` | ✅   |
| `downloadTranslationMemoryExport`   | `translationMemories.test.ts` | ✅   |

## DeepLAdminClient

| 方法                         | 参考测试              | 状态 |
| ---------------------------- | --------------------- | ---- |
| `getUsageAnalytics`          | `adminClient.test.ts` | ✅   |
| `getCustomTagUsageAnalytics` | `adminClient.test.ts` | ✅   |
| `createDeveloperKey`         | `adminClient.test.ts` | ✅   |
| `listDeveloperKeys`          | `adminClient.test.ts` | ✅   |
| `deactivateDeveloperKey`     | `adminClient.test.ts` | ✅   |
| `renameDeveloperKey`         | `adminClient.test.ts` | ✅   |
| `setDeveloperKeyUsageLimits` | `adminClient.test.ts` | ✅   |

## deepl-fetch/fs（文件路径版）

| 方法                                          | 对应 deepl-node                               | 状态 |
| --------------------------------------------- | --------------------------------------------- | ---- |
| `translateDocument`（路径输入输出）           | `DeepLClient.translateDocument`               | ✅   |
| `translateDocumentUpload`（路径输入）         | `DeepLClient.translateDocumentUpload`         | ✅   |
| `translateDocumentDownload`（路径输出）       | `DeepLClient.translateDocumentDownload`       | ✅   |
| `createGlossaryWithCsv`（路径输入）           | `DeepLClient.createGlossaryWithCsv`           | ✅   |
| `importTranslationMemoryFromFilepath`         | 同名方法                                      | ✅   |
| `exportTranslationMemoryToFilepath`           | 同名方法                                      | ✅   |
| `downloadTranslationMemoryExport`（路径输出） | `DeepLClient.downloadTranslationMemoryExport` | ✅   |
| `FileSystemPort` 契约（Bun 实现、标准实现）   | —                                             | ✅   |
