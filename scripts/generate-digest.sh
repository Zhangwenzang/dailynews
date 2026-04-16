#!/usr/bin/env bash
# generate-digest.sh — 生成指定日期的 AI Builders Digest Markdown 文件
# 用法: ./generate-digest.sh [YYYY-MM-DD]  （默认今天）

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"
FORMAT_SCRIPT="$SCRIPT_DIR/format-digest.js"
FETCH_SCRIPT="$SCRIPT_DIR/fetch-feeds.js"
TRANSLATE_SCRIPT="$SCRIPT_DIR/translate-content.js"
LOG_DIR="$SCRIPT_DIR/logs"

mkdir -p "$LOG_DIR"

# 设置代理（macOS 系统代理，Node.js 原生 fetch 不支持 proxy env，所以用自定义脚本）
export PROXY_URL="${PROXY_URL:-http://127.0.0.1:7897}"

# 目标日期（默认今天）
TARGET_DATE="${1:-$(date +%Y-%m-%d)}"

# 解析年月和 ISO 周次
YEAR_MONTH=$(date -j -f "%Y-%m-%d" "$TARGET_DATE" "+%Y-%m" 2>/dev/null || date -d "$TARGET_DATE" "+%Y-%m")
WEEK_NUM=$(date -j -f "%Y-%m-%d" "$TARGET_DATE" "+%V" 2>/dev/null || date -d "$TARGET_DATE" "+%V")
WEEK_DIR="week-${WEEK_NUM}"

# 目标路径
OUTPUT_DIR="$PROJECT_DIR/$YEAR_MONTH/$WEEK_DIR"
OUTPUT_FILE="$OUTPUT_DIR/$TARGET_DATE.md"

# 检查是否已存在
if [[ -f "$OUTPUT_FILE" ]]; then
    echo "[跳过] $OUTPUT_FILE 已存在"
    exit 0
fi

# 创建目录
mkdir -p "$OUTPUT_DIR"

echo "[$(date '+%Y-%m-%d %H:%M:%S')] 正在为 $TARGET_DATE 生成 digest..." | tee -a "$LOG_DIR/generate.log"

# 使用临时文件传递 JSON，避免 shell 变量截断大数据
TMPJSON=$(mktemp /tmp/digest-XXXXXX.json)
trap 'rm -f "$TMPJSON"' EXIT

# 获取原始 JSON 数据（使用支持代理的脚本）
node "$FETCH_SCRIPT" 2>/dev/null > "$TMPJSON" || {
    echo "[错误] 获取 feed 数据失败" | tee -a "$LOG_DIR/generate.log"
    exit 1
}

# 清理控制字符（播客转录常带入），防止 JSON.parse 崩溃
LC_ALL=C sed -i '' $'s/[\x01-\x08\x0b\x0c\x0e-\x1f]//g' "$TMPJSON"

# 检查是否有内容
read -r X_COUNT PODCAST_COUNT BLOG_COUNT <<< "$(node -e "
  const d=JSON.parse(require('fs').readFileSync('$TMPJSON','utf8'));
  const s=d.stats||{};
  console.log((s.xBuilders||0)+' '+(s.podcastEpisodes||0)+' '+(s.blogPosts||0));
")"

if [[ "$PODCAST_COUNT" == "0" && "$X_COUNT" == "0" && "$BLOG_COUNT" == "0" ]]; then
    echo "[跳过] $TARGET_DATE 没有新内容" | tee -a "$LOG_DIR/generate.log"
    exit 0
fi

# AI 翻译（生成中文摘要，无 API key 时自动跳过）
node "$TRANSLATE_SCRIPT" < "$TMPJSON" > "${TMPJSON}.tr" 2>>"$LOG_DIR/generate.log" && mv "${TMPJSON}.tr" "$TMPJSON" || {
    echo "[警告] 翻译步骤失败，使用原始数据继续" | tee -a "$LOG_DIR/generate.log"
    rm -f "${TMPJSON}.tr"
}

# 格式化为 Markdown
node "$FORMAT_SCRIPT" "$TARGET_DATE" < "$TMPJSON" > "$OUTPUT_FILE" || {
    echo "[错误] format-digest.js 执行失败" | tee -a "$LOG_DIR/generate.log"
    rm -f "$OUTPUT_FILE"
    exit 1
}

FILE_SIZE=$(wc -c < "$OUTPUT_FILE" | tr -d ' ')
echo "[完成] $OUTPUT_FILE ($FILE_SIZE bytes)" | tee -a "$LOG_DIR/generate.log"
echo "  - Builders: $X_COUNT, Podcasts: $PODCAST_COUNT, Blogs: $BLOG_COUNT"

# 重新构建 digest.html（自包含日报查看器）
python3 "$SCRIPT_DIR/build_manifest.py" >> "$LOG_DIR/generate.log" 2>&1 || {
    echo "[警告] digest.html 构建失败，不影响日报生成" | tee -a "$LOG_DIR/generate.log"
}
