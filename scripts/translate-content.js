#!/usr/bin/env node
// translate-content.js — 使用 Claude API 为内容生成中文摘要
// 用法: echo '<json>' | node translate-content.js
// 需要环境变量: ANTHROPIC_API_KEY 或 ANTHROPIC_AUTH_TOKEN

import { readFileSync } from 'fs';
import { execSync } from 'child_process';

const PROXY_URL = process.env.PROXY_URL || '';

const API_KEY = process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || '';
const BASE_URL = process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';

if (!API_KEY) {
  // 无 API key 时直接透传，不翻译
  process.stderr.write('[translate] 未设置 ANTHROPIC_API_KEY，跳过翻译\n');
  const input = readFileSync('/dev/stdin', 'utf-8');
  process.stdout.write(input);
  process.exit(0);
}

function callClaude(prompt) {
  const body = JSON.stringify({
    model: process.env.TRANSLATE_MODEL || 'claude-sonnet-4-6',
    max_tokens: 8192,
    messages: [{ role: 'user', content: prompt }]
  });

  // 使用 curl 调用 API（支持代理）
  const proxyArg = PROXY_URL ? `-x ${PROXY_URL}` : '';
  const escapedBody = body.replace(/'/g, "'\\''");

  try {
    const result = execSync(
      `curl -sS --max-time 60 ${proxyArg} "${BASE_URL}/v1/messages" ` +
      `-H "content-type: application/json" ` +
      `-H "x-api-key: ${API_KEY}" ` +
      `-H "anthropic-version: 2023-06-01" ` +
      `-d '${escapedBody}'`,
      { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 1024 * 1024 * 10 }
    );
    const resp = JSON.parse(result);
    if (resp.content && resp.content[0]) {
      return resp.content[0].text;
    }
    process.stderr.write(`[translate] API 返回异常: ${result.slice(0, 200)}\n`);
    return null;
  } catch (err) {
    process.stderr.write(`[translate] API 调用失败: ${err.message}\n`);
    return null;
  }
}

function buildTweetBatchPromptForItems(builders, items) {
  let prompt = '请逐条翻译以下推文为中文。要求：\n';
  prompt += '1. 翻译要自然流畅，保留关键术语和专有名词（AI, LLM, GPU, API, agent, token 等）\n';
  prompt += '2. @用户名、URL 链接等保持原样不翻译\n';
  prompt += '3. 极短的推文（如"Cmon man"）也要翻译\n';
  prompt += '4. 多段内容用 | 分隔各段翻译\n\n';
  prompt += '严格按以下格式返回，每条一行，不要添加任何其他文字：\n';
  prompt += '===TRANSLATION===\n';
  prompt += '<key>:::<中文翻译，多段用 | 分隔>\n';
  prompt += '===END===\n\n';
  prompt += '待翻译内容：\n\n';

  for (const { bi, ti } of items) {
    const b = builders[bi];
    const text = (b.tweets[ti].text || b.tweets[ti].content || '').slice(0, 500);
    if (text.trim()) {
      prompt += `[${bi}-${ti}] ${b.name || b.username}: ${text}\n\n`;
    }
  }
  return prompt;
}

function buildTweetBatchPrompt(builders) {
  let prompt = '请逐条翻译以下推文为中文。要求：\n';
  prompt += '1. 逐段翻译，保持与原文相同的段落结构（用 \\n\\n 分段）\n';
  prompt += '2. 翻译要自然流畅，保留关键术语和专有名词\n';
  prompt += '3. @用户名、URL 链接等保持原样不翻译\n';
  prompt += '4. 极短的推文（如"Cmon man"）也要翻译\n';
  prompt += '严格按以下 JSON 格式返回，不要添加其他文字：\n';
  prompt += '{"translations": {"<builder_index>-<tweet_index>": "中文翻译（多段用\\n\\n分隔）", ...}}\n\n';

  for (let bi = 0; bi < builders.length; bi++) {
    const b = builders[bi];
    const tweets = b.tweets || [];
    for (let ti = 0; ti < tweets.length; ti++) {
      const text = (tweets[ti].text || tweets[ti].content || '').slice(0, 500);
      if (text.trim()) {
        prompt += `[${bi}-${ti}] ${b.name || b.username}: ${text}\n\n`;
      }
    }
  }
  return prompt;
}

function buildPodcastBatchPrompt(podcasts) {
  let prompt = '请为以下播客节目逐条生成简洁的中文摘要（两三句话）。\n';
  prompt += '严格按以下 JSON 格式返回：\n';
  prompt += '{"summaries": {"<index>": "中文摘要", ...}}\n\n';

  for (let i = 0; i < podcasts.length; i++) {
    const p = podcasts[i];
    const content = (p.transcript || p.title || '').slice(0, 800);
    prompt += `[${i}] ${p.name || p.show || ''}: ${p.title || ''}\n${content}\n\n`;
  }
  return prompt;
}

function buildBlogBatchPrompt(blogs) {
  let prompt = '请为以下博客文章逐条生成简洁的中文摘要（两三句话）。\n';
  prompt += '严格按以下 JSON 格式返回：\n';
  prompt += '{"summaries": {"<index>": "中文摘要", ...}}\n\n';

  for (let i = 0; i < blogs.length; i++) {
    const b = blogs[i];
    const content = (b.content || b.summary || b.title || '').slice(0, 800);
    prompt += `[${i}] ${b.author || b.name || ''}: ${b.title || ''}\n${content}\n\n`;
  }
  return prompt;
}

function parseResult(text) {
  if (!text) return {};
  const result = {};

  // 新格式：===TRANSLATION=== ... key:::value ... ===END===
  const blockMatch = text.match(/===TRANSLATION===([\s\S]*?)===END===/);
  if (blockMatch) {
    const lines = blockMatch[1].trim().split('\n');
    for (const line of lines) {
      const sepIdx = line.indexOf(':::');
      if (sepIdx > 0) {
        const key = line.slice(0, sepIdx).trim();
        const value = line.slice(sepIdx + 3).trim().replace(/\s*\|\s*/g, '\n\n');
        if (key && value) result[key] = value;
      }
    }
    if (Object.keys(result).length > 0) return result;
  }

  // 兼容旧 JSON 格式
  let cleaned = text.replace(/```(?:json)?\s*/g, '').replace(/```\s*/g, '');
  try {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      return parsed.translations || parsed.summaries || parsed;
    }
  } catch (e) {
    process.stderr.write(`[translate] JSON 解析失败: ${e.message.slice(0, 100)}\n`);
  }
  return {};
}

async function main() {
  const input = readFileSync('/dev/stdin', 'utf-8');
  const data = JSON.parse(input);

  // 翻译推文（分批，每批最多 10 条）
  if (data.x && data.x.length > 0) {
    const totalTweets = data.stats?.totalTweets || 0;
    process.stderr.write(`[translate] 正在翻译 ${totalTweets} 条推文...\n`);

    // 收集所有 (bi, ti) 对
    const items = [];
    for (let bi = 0; bi < data.x.length; bi++) {
      const tweets = data.x[bi].tweets || [];
      for (let ti = 0; ti < tweets.length; ti++) {
        items.push({ bi, ti });
      }
    }

    const BATCH_SIZE = 10;
    for (let start = 0; start < items.length; start += BATCH_SIZE) {
      const batch = items.slice(start, start + BATCH_SIZE);
      const batchBuilders = [];
      const indexMap = new Map(); // original key -> batch key

      for (const { bi, ti } of batch) {
        indexMap.set(`${bi}-${ti}`, `${bi}-${ti}`);
      }

      const prompt = buildTweetBatchPromptForItems(data.x, batch);
      const result = callClaude(prompt);
      const translations = parseResult(result);

      for (const { bi, ti } of batch) {
        const key = `${bi}-${ti}`;
        if (translations[key]) {
          data.x[bi].tweets[ti].zhTranslation = translations[key];
        }
      }

      if (start + BATCH_SIZE < items.length) {
        process.stderr.write(`[translate] 已翻译 ${Math.min(start + BATCH_SIZE, items.length)}/${items.length} 条\n`);
      }
    }
  }

  // 翻译播客
  if (data.podcasts && data.podcasts.length > 0) {
    process.stderr.write(`[translate] 正在翻译 ${data.podcasts.length} 个播客...\n`);
    const prompt = buildPodcastBatchPrompt(data.podcasts);
    const result = callClaude(prompt);
    const summaries = parseResult(result);

    for (let i = 0; i < data.podcasts.length; i++) {
      if (summaries[String(i)]) {
        data.podcasts[i].zhSummary = summaries[String(i)];
      }
    }
  }

  // 翻译博客
  if (data.blogs && data.blogs.length > 0) {
    process.stderr.write(`[translate] 正在翻译 ${data.blogs.length} 篇博客...\n`);
    const prompt = buildBlogBatchPrompt(data.blogs);
    const result = callClaude(prompt);
    const summaries = parseResult(result);

    for (let i = 0; i < data.blogs.length; i++) {
      if (summaries[String(i)]) {
        data.blogs[i].zhSummary = summaries[String(i)];
      }
    }
  }

  process.stdout.write(JSON.stringify(data, null, 2));
}

main();
