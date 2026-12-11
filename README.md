[English](#english) | [中文](#中文)

<a id="english"></a>
# RetrievalProof

**Saved bytes are not saved evidence.** RetrievalProof is a deterministic acceptance test for context compression, RAG pipelines, and agent tool-output retrieval. Give it a document corpus and questions with exact expected evidence; it reports whether that evidence survives a UTF-8 byte budget.

It does not call a model, embed documents, send telemetry, or upload your corpus. The same engine runs in your terminal, CI, browser console, or Docker.

## Why

Context-mode popularized a compelling promise in December 2026: keep 99% of tool output out of an agent's context window. Memory products and RAG frameworks are growing for the same reason. But **byte reduction is an input metric, not an answer-quality metric**.

A pipeline can retrieve the right document and still cut off the one sentence that answers the question. It can also score perfectly against a broken test whose expected sentence never existed in the source. RetrievalProof makes both failures visible.

## Features

- Exact **evidence recall**, stricter than document recall@5.
- Byte-budget frontier: compare 128 B to 64 KB in one run.
- Critical-evidence findings, snippet-clipping detection, and broken-fixture detection.
- BM25-style lexical ranking with title/tag boosts; CJK token support.
- Bilingual corpus support and UTF-8-safe clipping.
- Local web console with three calibrated examples and JSON import.
- CLI JSON output and non-zero exit on failure for CI.
- Zero runtime dependencies; no API keys.

## Quick start

Requirements: Node.js 22+.

```bash
git clone https://github.com/Eileenes/RetrievalProof.git
cd RetrievalProof
npm install
npm run build
npm start
# open http://127.0.0.1:8787
```

Or use Docker:

```bash
docker compose up --build
# open http://127.0.0.1:8787
```

Run the included examples:

```bash
npm run demo                  # clean runbook
node dist/cli.js demo clipped # expected to exit 1
node dist/cli.js audit examples/clean.json --json
```

`PORT` and `HOST` are supported by the server (`PORT=8787 HOST=0.0.0.0 npm start`).

## Corpus format and API

A corpus contains `documents` and `cases`. Each case names evidence that must survive retrieval. `critical: true` upgrades missing or clipped evidence to an error.

```json
{
  "name": "support-kb",
  "budgets": [256, 512, 1024],
  "documents": [
    { "id": "refund", "title": "Refund policy", "tags": ["billing"],
      "text": "Refunds are available within 30 days of delivery." }
  ],
  "cases": [
    { "id": "window", "query": "What is the refund window?",
      "needles": [{ "docId": "refund", "text": "within 30 days", "critical": true }] }
  ]
}
```

### HTTP endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Health/version check |
| GET | `/api/demos` | List built-in examples |
| GET | `/api/demo/:id` | Load and audit `clean`, `clipped`, or `broken` |
| POST | `/api/audit` | Audit a JSON corpus; max request size 2 MB |
| GET | `/` | Local web console |

```bash
curl http://localhost:8787/api/health
curl -X POST http://localhost:8787/api/audit \
  -H 'Content-Type: application/json' \
  --data-binary @examples/clean.json
```

### Programmatic use

```js
import { audit } from 'retrievalproof';
const report = audit(corpus);
if (report.verdict === 'fail') process.exit(1);
```

### Scoring and rules

The score is `70% evidence recall + 30% document recall@5` at the best budget. Any error caps it at 45; warnings cap it at 70. Grades: A ≥90, B ≥78, C ≥66, D ≥52, F otherwise.

| Rule | Meaning |
|---|---|
| R101 | Expected evidence is absent from its source document: the fixture is broken |
| R102 | Expected document/evidence is missing from returned context |
| R103 | Correct document returned, but snippet clipping removed the exact witness |
| R104 | No expected document ranked for the query |
| R105 | Returned bytes exceeded the budget |

The ranker is intentionally lexical and deterministic. It is a repeatable baseline, not a claim that BM25 is optimal for every language. Matching normalizes case and whitespace; it does not perform semantic paraphrase matching. Use exact quotes from your source as needles. This makes the tool useful for regression tests, not a replacement for human answer-quality evaluation.

## Tech stack

- TypeScript 5.7, strict mode
- Node.js 22 built-in HTTP and filesystem APIs
- Vanilla HTML/CSS/JavaScript console
- Vitest test suite
- Multi-stage Docker image, non-root runtime

## Project layout

```text
src/core/     deterministic ranking, byte packing, scoring
src/server.ts HTTP API and static hosting
src/cli.ts    CLI entry point
src/demos.ts  calibrated example corpora
static/       browser console
examples/     standalone JSON corpora
tests/        core and HTTP tests
```

## License

MIT © 2026 Eileenes

---

<a id="中文"></a>
# RetrievalProof

**省下的字节，不等于保住的证据。** 这是一个面向上下文压缩、RAG 和 Agent 工具输出检索的确定性验收工具。输入语料和带标准证据的问题，它检查关键证据在 UTF-8 字节预算下是否真的还能找回来。

不调用模型、不做向量化、不上传语料、无遥测。同一套引擎可跑在终端、CI、浏览器控制台或 Docker。

## 为什么做

2026 年 12 月，context-mode 把“工具输出缩减 99%”推上 GitHub 日榜；Hindsight、LangBot、Hermes 等记忆与检索项目也在快速增长。但**压缩率是输入侧指标，不是回答质量指标**。

检索到了正确文档，不代表保住了回答问题的那一句；测试写了源文档里根本不存在的“标准答案”，更会得出虚假的高分。RetrievalProof 把这两类问题直接变成可执行的失败规则。

## 功能列表

- 精确**证据召回率**，比“文档 recall@5”更严格。
- 字节预算前沿：一次比较 128 B 到 64 KB。
- 关键证据丢失、摘要截断、错误测试样本检测。
- BM25 风格确定性排序，标题与标签加权，支持中英文。
- 本地 Web 控制台，JSON 导入，三组标定示例。
- CLI 支持 JSON 输出，失败时非零退出，可直接接入 CI。
- 零运行时依赖，不需要 API Key。

## 快速开始

要求 Node.js 22+。

```bash
git clone https://github.com/Eileenes/RetrievalProof.git
cd RetrievalProof
npm install
npm run build
npm start
# 打开 http://127.0.0.1:8787
```

Docker 部署：

```bash
docker compose up --build
# 打开 http://127.0.0.1:8787
```

运行示例：

```bash
npm run demo                  # 干净示例
node dist/cli.js demo clipped # 预期退出码 1
node dist/cli.js audit examples/clean.json --json
```

服务支持 `PORT` 和 `HOST` 环境变量。

## 语料格式与 API

每条 `case` 用 `needles` 指定必须保住的原文。`critical: true` 表示关键证据，丢失或截断会升级为 error。

```json
{
  "name": "support-kb",
  "budgets": [256, 512, 1024],
  "documents": [
    { "id": "refund", "title": "退款政策", "tags": ["售后"],
      "text": "签收后 30 天内可以申请退款。" }
  ],
  "cases": [
    { "id": "window", "query": "退款期限是多久？",
      "needles": [{ "docId": "refund", "text": "签收后 30 天", "critical": true }] }
  ]
}
```

### HTTP 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查与版本 |
| GET | `/api/demos` | 内置示例列表 |
| GET | `/api/demo/:id` | 加载并审计 `clean`、`clipped` 或 `broken` |
| POST | `/api/audit` | 审计 JSON 语料，请求上限 2 MB |
| GET | `/` | 本地控制台 |

```bash
curl http://localhost:8787/api/health
curl -X POST http://localhost:8787/api/audit \
  -H 'Content-Type: application/json' \
  --data-binary @examples/clean.json
```

### 编程调用

```js
import { audit } from 'retrievalproof';
const report = audit(corpus);
if (report.verdict === 'fail') process.exit(1);
```

### 评分与规则

取最佳预算下的分数：`证据召回率 × 70% + 文档 recall@5 × 30%`。存在 error 时总分封顶 45，仅有 warning 时封顶 70。等级：A ≥90，B ≥78，C ≥66，D ≥52，其余 F。

| 规则 | 含义 |
|---|---|
| R101 | 标准证据不存在于源文档：测试样本本身错误 |
| R102 | 应返回的文档或证据缺失 |
| R103 | 文档正确，但片段截断删掉了目标证据 |
| R104 | 没有任何期望文档进入排序结果 |
| R105 | 返回内容超出字节预算 |

排序器刻意采用可复现的词法基线，并不声称 BM25 适合所有语言。匹配只归一化大小写和空白，不做语义改写匹配。建议 needles 直接引用源文档原文。本工具适合做回归验收，不替代人工评估回答质量。

## 技术栈

- TypeScript 5.7 严格模式
- Node.js 22 内置 HTTP / 文件系统
- 原生 HTML/CSS/JavaScript 控制台
- Vitest 测试
- 多阶段 Docker，非 root 运行

## 目录结构

```text
src/core/     确定性排序、字节装箱、评分
src/server.ts HTTP API 与静态资源
src/cli.ts     CLI 入口
src/demos.ts  标定示例
static/       浏览器控制台
examples/     独立 JSON 语料
tests/        核心与 HTTP 测试
```

## License

MIT © 2026 Eileenes
