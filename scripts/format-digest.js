#!/usr/bin/env node
// format-digest.js — 将 JSON 输出转为中英双语 Markdown
// 用法: echo '<json>' | node format-digest.js [YYYY-MM-DD]

import { readFileSync } from 'fs';

const targetDate = process.argv[2] || new Date().toISOString().slice(0, 10);

const raw = readFileSync('/dev/stdin', 'utf-8');
// Strip control characters (except \n \r \t) that break JSON.parse
const input = raw.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
const data = JSON.parse(input);

const lines = [];

// 标题
lines.push(`# AI 构建者日报 / AI Builders Digest — ${targetDate}`);
lines.push('');
lines.push(`> 生成时间: ${targetDate} | 构建者: ${data.stats?.xBuilders || 0} | 推文: ${data.stats?.totalTweets || 0} | 播客: ${data.stats?.podcastEpisodes || 0} | 博客: ${data.stats?.blogPosts || 0}`);
lines.push('');
lines.push('---');
lines.push('');

// X/Twitter 部分
if (data.x && data.x.length > 0) {
  lines.push('## 推文动态 / X (Twitter)');
  lines.push('');

  for (const builder of data.x) {
    const name = builder.name || builder.username || 'Unknown';
    lines.push(`### ${name}`);
    lines.push('');

    // 简介用引用块，保持简洁
    if (builder.bio) {
      const shortBio = builder.bio.length > 80 ? builder.bio.slice(0, 80) + '...' : builder.bio;
      lines.push(`> *${shortBio}*`);
      lines.push('');
    }

    if (builder.tweets && builder.tweets.length > 0) {
      for (const tweet of builder.tweets) {
        const text = tweet.text || tweet.content || '';
        const zhText = tweet.zhTranslation || '';
        const url = tweet.url || '';

        const cleanText = text.replace(/\n{3,}/g, '\n\n').trim();

        if (zhText) {
          // 中英交替：逐段对照
          const enParagraphs = cleanText.split(/\n{2,}/);
          const zhParagraphs = zhText.split(/\n{2,}/);

          for (let i = 0; i < enParagraphs.length; i++) {
            const en = enParagraphs[i].trim();
            const zh = zhParagraphs[i]?.trim() || '';
            if (en) {
              lines.push(en);
              if (zh) {
                lines.push(`*${zh}*`);
              }
              lines.push('');
            }
          }
        } else if (tweet.zhSummary) {
          // 有摘要但无逐句翻译：摘要 + 原文
          const enParagraphs = cleanText.split(/\n{2,}/);
          const zhParagraphs = tweet.zhSummary.split(/\n{2,}/);

          for (let i = 0; i < enParagraphs.length; i++) {
            const en = enParagraphs[i].trim();
            const zh = zhParagraphs[i]?.trim() || '';
            if (en) {
              lines.push(en);
              if (zh) {
                lines.push(`*${zh}*`);
              }
              lines.push('');
            }
          }
        } else {
          // 无翻译：仅原文
          lines.push(cleanText);
          lines.push('');
        }

        if (url) {
          lines.push(`[原文 / Link](${url})`);
          lines.push('');
        }
        lines.push('---');
        lines.push('');
      }
    }
  }
}

// Podcast 部分
if (data.podcasts && data.podcasts.length > 0) {
  lines.push('## 播客节目 / Podcasts');
  lines.push('');

  for (const podcast of data.podcasts) {
    const title = podcast.title || 'Untitled Episode';
    const showName = podcast.name || podcast.show || '';

    lines.push(`### ${showName ? showName + ': ' : ''}${title}`);
    lines.push('');

    if (podcast.zhSummary) {
      lines.push(`*${podcast.zhSummary}*`);
      lines.push('');
    }

    if (podcast.url) {
      lines.push(`[收听 / Listen](${podcast.url})`);
      lines.push('');
    }

    if (podcast.transcript) {
      const preview = podcast.transcript.slice(0, 2000);
      lines.push('<details>');
      lines.push('<summary>文字稿预览 / Transcript Preview</summary>');
      lines.push('');
      lines.push(preview);
      if (podcast.transcript.length > 2000) {
        lines.push('');
        lines.push('... (已截断 / truncated)');
      }
      lines.push('');
      lines.push('</details>');
      lines.push('');
    }
  }
}

// Blog 部分
if (data.blogs && data.blogs.length > 0) {
  lines.push('## 博客文章 / Blogs');
  lines.push('');

  for (const blog of data.blogs) {
    const title = blog.title || 'Untitled';
    const author = blog.author || blog.name || '';

    lines.push(`### ${author ? author + ': ' : ''}${title}`);
    lines.push('');

    if (blog.zhSummary) {
      lines.push(`*${blog.zhSummary}*`);
      lines.push('');
    }

    if (blog.url) {
      lines.push(`[阅读全文 / Read](${blog.url})`);
      lines.push('');
    }

    if (blog.content || blog.summary) {
      const content = blog.content || blog.summary || '';
      const preview = content.slice(0, 1500);
      lines.push(preview);
      if (content.length > 1500) {
        lines.push('');
        lines.push('... (已截断 / truncated)');
      }
      lines.push('');
    }
  }
}

// 底部
lines.push('---');
lines.push('');
lines.push(`*本日报由 [Follow Builders](https://github.com/zarazhangrui/follow-builders) 自动生成 / Auto-generated*`);

process.stdout.write(lines.join('\n') + '\n');
