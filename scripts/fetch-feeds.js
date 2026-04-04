#!/usr/bin/env node
// fetch-feeds.js — 获取 follow-builders feed 数据，支持 HTTP 代理
// 输出与 prepare-digest.js 相同格式的 JSON
// 使用 child_process 调用 curl 来支持代理

import { execSync } from 'child_process';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';

const PROXY_URL = process.env.PROXY_URL || '';
const USER_DIR = join(homedir(), '.follow-builders');
const CONFIG_PATH = join(USER_DIR, 'config.json');

const FEED_X_URL = 'https://raw.githubusercontent.com/zarazhangrui/follow-builders/main/feed-x.json';
const FEED_PODCASTS_URL = 'https://raw.githubusercontent.com/zarazhangrui/follow-builders/main/feed-podcasts.json';
const FEED_BLOGS_URL = 'https://raw.githubusercontent.com/zarazhangrui/follow-builders/main/feed-blogs.json';

const PROMPTS_BASE = 'https://raw.githubusercontent.com/zarazhangrui/follow-builders/main/prompts';
const PROMPT_FILES = [
  'summarize-podcast.md',
  'summarize-tweets.md',
  'summarize-blogs.md',
  'digest-intro.md',
  'translate.md'
];

function curlFetch(url) {
  try {
    const proxyArg = PROXY_URL ? `-x ${PROXY_URL}` : '';
    const result = execSync(
      `curl -sS --max-time 30 ${proxyArg} "${url}"`,
      { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] }
    );
    return result;
  } catch {
    return null;
  }
}

function curlJSON(url) {
  const text = curlFetch(url);
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function main() {
  const errors = [];

  // 1. Read user config
  let config = { language: 'en', frequency: 'daily', delivery: { method: 'stdout' } };
  if (existsSync(CONFIG_PATH)) {
    try {
      config = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8'));
    } catch (err) {
      errors.push(`Could not read config: ${err.message}`);
    }
  }

  // 2. Fetch feeds via curl
  const feedX = curlJSON(FEED_X_URL);
  const feedPodcasts = curlJSON(FEED_PODCASTS_URL);
  const feedBlogs = curlJSON(FEED_BLOGS_URL);

  if (!feedX) errors.push('Could not fetch tweet feed');
  if (!feedPodcasts) errors.push('Could not fetch podcast feed');
  if (!feedBlogs) errors.push('Could not fetch blog feed');

  // 3. Load prompts
  const scriptDir = new URL('.', import.meta.url).pathname;
  const skillPromptsDir = join(scriptDir, '..', '..', '.claude', 'skills', 'follow-builders', 'prompts');
  const userPromptsDir = join(USER_DIR, 'prompts');
  const prompts = {};

  for (const filename of PROMPT_FILES) {
    const key = filename.replace('.md', '').replace(/-/g, '_');
    const userPath = join(userPromptsDir, filename);

    // Priority 1: user custom
    if (existsSync(userPath)) {
      prompts[key] = readFileSync(userPath, 'utf-8');
      continue;
    }

    // Priority 2: remote
    const remote = curlFetch(`${PROMPTS_BASE}/${filename}`);
    if (remote) {
      prompts[key] = remote;
      continue;
    }

    errors.push(`Could not load prompt: ${filename}`);
  }

  // 4. Build output
  const output = {
    status: 'ok',
    generatedAt: new Date().toISOString(),
    config: {
      language: config.language || 'en',
      frequency: config.frequency || 'daily',
      delivery: config.delivery || { method: 'stdout' }
    },
    podcasts: feedPodcasts?.podcasts || [],
    x: feedX?.x || [],
    blogs: feedBlogs?.blogs || [],
    stats: {
      podcastEpisodes: feedPodcasts?.podcasts?.length || 0,
      xBuilders: feedX?.x?.length || 0,
      totalTweets: (feedX?.x || []).reduce((sum, a) => sum + (a.tweets?.length || 0), 0),
      blogPosts: feedBlogs?.blogs?.length || 0,
      feedGeneratedAt: feedX?.generatedAt || feedPodcasts?.generatedAt || null
    },
    prompts,
    errors: errors.length > 0 ? errors : undefined
  };

  console.log(JSON.stringify(output, null, 2));
}

main();
