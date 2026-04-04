# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Daily News 是一个自动化日报生成系统，从 [follow-builders](https://github.com/zarazhangrui/follow-builders) 获取 AI 行业动态（Twitter/X、播客、博客），生成中英双语 Markdown 日报，并构建自包含的 HTML 阅览器。

## Commands

```bash
# 生成今日 digest
cd scripts && ./generate-digest.sh

# 指定日期生成
cd scripts && ./generate-digest.sh 2026-03-25

# 补漏（默认最近 7 天）
cd scripts && ./catchup.sh

# 从指定日期开始补漏
cd scripts && ./catchup.sh 2026-03-20

# 重新构建 digest.html 阅览器
python3 scripts/build_manifest.py

# 查看 launchd 定时任务状态
launchctl list | grep dailynews
```

无测试套件。

## Architecture

数据流是一条 shell 管道，由 `generate-digest.sh` 编排：

```
fetch-feeds.js (curl+proxy 获取 GitHub JSON)
    → translate-content.js (Claude Haiku API 中文翻译)
    → format-digest.js (JSON → 双语 Markdown)
    → build_manifest.py (扫描所有 .md，嵌入 index.html 生成 digest.html)
```

- **无 package.json / 无 npm 依赖** — 全部使用 Node.js 内建模块 + curl
- 脚本间通过 **stdin/stdout JSON** 传递数据
- 翻译步骤在无 API key 时静默跳过

## Key Environment Variables

- `PROXY_URL` — HTTP 代理，默认 `http://127.0.0.1:7897`
- `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN` — 翻译所需，缺失则跳过翻译
- `ANTHROPIC_BASE_URL` — 可选，默认 `https://api.anthropic.com`

## External Config

- `~/.follow-builders/config.json` — feed 语言/频率/投递设置
- `~/.follow-builders/prompts/` — 自定义 prompt 覆盖

## Output Structure

日报按 `YYYY-MM/week-NN/YYYY-MM-DD.md` 组织。`digest.html` 是自包含的阅览器，将所有 .md 内容作为 JSON 嵌入 `index.html` 模板中，客户端用 marked.js 渲染。

## Scheduling

macOS launchd (`com.dailynews.digest`) 每天 09:00 通过 `launchd-wrapper.sh` 运行，先生成当天日报，再用 `catchup.sh` 补跑最近 3 天缺失的日期。
