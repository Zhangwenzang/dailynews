# Daily News - AI Builders Digest

每日自动归档 AI 行业动态，内容来源于 [Follow Builders](https://github.com/zarazhangrui/follow-builders) 技能。

## 目录结构

```
dailynews/
├── YYYY-MM/              # 按月份
│   └── week-NN/          # 按 ISO 周次
│       └── YYYY-MM-DD.md # 每日 digest
├── scripts/              # 自动化脚本
│   ├── generate-digest.sh    # 核心生成脚本
│   ├── format-digest.js      # JSON → Markdown 格式化
│   ├── catchup.sh            # 补漏脚本
│   └── logs/                 # 运行日志
└── README.md
```

## 使用方式

### 手动生成今日 digest
```bash
cd scripts && ./generate-digest.sh
```

### 指定日期生成
```bash
cd scripts && ./generate-digest.sh 2026-03-25
```

### 补漏（生成缺失日期）
```bash
cd scripts && ./catchup.sh
```

## 定时任务

通过 macOS launchd 每天 9:00 自动运行，休眠/关机后唤醒时自动补跑。

```bash
# 查看任务状态
launchctl list | grep dailynews

# 手动触发一次
launchctl kickstart gui/$(id -u)/com.dailynews.digest
```
