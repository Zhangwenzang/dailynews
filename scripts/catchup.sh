#!/usr/bin/env bash
# catchup.sh — 检查并补生成缺失日期的 digest
# 用法: ./catchup.sh [起始日期]  （默认从 7 天前开始检查）

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

# 起始日期（默认 7 天前）
START_DATE="${1:-$(date -v-7d +%Y-%m-%d 2>/dev/null || date -d '7 days ago' +%Y-%m-%d)}"
END_DATE="$(date +%Y-%m-%d)"

echo "检查 $START_DATE 到 $END_DATE 的 digest 缺失情况..."

MISSING=0
GENERATED=0
CURRENT="$START_DATE"

while [[ "$CURRENT" < "$END_DATE" || "$CURRENT" == "$END_DATE" ]]; do
    YEAR_MONTH=$(date -j -f "%Y-%m-%d" "$CURRENT" "+%Y-%m" 2>/dev/null || date -d "$CURRENT" "+%Y-%m")
    WEEK_NUM=$(date -j -f "%Y-%m-%d" "$CURRENT" "+%V" 2>/dev/null || date -d "$CURRENT" "+%V")
    WEEK_DIR="week-${WEEK_NUM}"
    FILE="$PROJECT_DIR/$YEAR_MONTH/$WEEK_DIR/$CURRENT.md"

    if [[ ! -f "$FILE" ]]; then
        echo "  [缺失] $CURRENT"
        MISSING=$((MISSING + 1))

        # 尝试生成
        if "$SCRIPT_DIR/generate-digest.sh" "$CURRENT"; then
            GENERATED=$((GENERATED + 1))

            # 如果生成成功，在文件头部添加补录标记（仅当不是今天的日期）
            if [[ "$CURRENT" != "$END_DATE" && -f "$FILE" ]]; then
                TEMP=$(mktemp)
                echo "> [!NOTE]" > "$TEMP"
                echo "> 此文件为补录生成，内容来自补录时的最新数据，可能与当日实际内容有差异。" >> "$TEMP"
                echo "" >> "$TEMP"
                cat "$FILE" >> "$TEMP"
                mv "$TEMP" "$FILE"
            fi
        fi
    fi

    # 日期 +1
    CURRENT=$(date -j -v+1d -f "%Y-%m-%d" "$CURRENT" "+%Y-%m-%d" 2>/dev/null || date -d "$CURRENT + 1 day" "+%Y-%m-%d")
done

echo ""
echo "检查完成: 缺失 $MISSING 天, 成功补录 $GENERATED 天"

# 批量补录完成后统一更新 manifest.json
if [[ "$GENERATED" -gt 0 ]]; then
    python3 "$SCRIPT_DIR/build_manifest.py" || true
fi
