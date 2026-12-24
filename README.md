# 自媒体数据技能合集（zimeiti-skills）

给 Claude Code、Codex、Cursor、OpenClaw、WorkBuddy 等 AI 用的 8 个办事技能：**找爆款选题、盯同行、导评论、视频转文字、达人报告、关键词热度、公众号阅读数、公众号历史文章**。覆盖抖音、小红书、公众号、视频号、快手、B 站、微博，盯同行和视频转文字还支持 TikTok、YouTube，不用扫码登录、不用 Cookie、不用自己写爬虫；一个 DataXAPI 的 Key 全部能用，按次付费，失败不收费。

```bash
npx skills add data-x-api/zimeiti-skills          # 全部装上
npx skills add data-x-api/zimeiti-skills --skill viral-topic-finder   # 只装一个
```

装好后直接对 AI 说“帮我找露营的低粉爆款选题”就行。第一次用时技能会带你注册拿 Key：[dataxapi.com](https://dataxapi.com/zh/?ref=gh-zimeiti-skills)（可免费试用）。Key 由你自己填，不用发给 AI：带脚本的五个技能，在工作文件夹的 `.env` 里写一行 `DATAXAPI_API_KEY=`（可以复制 `.env.example`）；另外三个用 MCP 或命令行，在浏览器里点同意就行。

## 有哪些技能

| 技能 | 什么时候用 | 产出什么 | 一次大约多少钱 |
|---|---|---|---|
| [viral-topic-finder](skills/viral-topic-finder/SKILL.md) 找爆款选题 | “找爆款选题”“低粉爆款”“这个赛道最近什么火” | 小红书、抖音低粉爆款 + 这周最火 + 热榜，整理成选题表和 3–5 个能直接做的选题 | 一个词两个平台 $0.15–0.25 |
| [watch-competitors-weekly](skills/watch-competitors-weekly/SKILL.md) 每天盯同行 | “每天帮我看看这几个同行发了什么” | 国内 7 个平台和 TikTok、Instagram、YouTube、X 上谁发了新的、哪条涨得快、谁改了标题；存下来下次自动对比，中文或英文日报，可推到飞书、企业微信、钉钉、Slack、Discord | 一个号一天 $0.002–0.02 |
| [comments-sentiment-export](skills/comments-sentiment-export/SKILL.md) 评论导出与口碑分析 | “导出评论区”“大家怎么评价这个产品” | 评论和回复导成 CSV，再归纳夸什么、骂什么、问什么，附原话 | 抖音一页约 $0.002 |
| [account-videos-to-text](skills/account-videos-to-text/SKILL.md) 视频批量转文字 | “把这些视频转成文字”“把这个号的视频都转成文案” | 小红书、B 站、抖音、快手、视频号、TikTok、YouTube，每条一份逐字稿，加总表和合集 | 一条 3 分钟 $0.002–0.031 |
| [creator-report](skills/creator-report/SKILL.md) 达人报告 | “投放前看看这几个星图/蒲公英达人” | 报价、粉丝画像、近期作品表现、性价比判断 | 星图一位约 $0.06–0.1，蒲公英更贵 |
| [keyword-heat-compare](skills/keyword-heat-compare/SKILL.md) 关键词热度对比 | “露营和飞盘哪个词更热”“这个词在涨还是在跌” | 抖音指数、小红书搜索指数逐日走势、日均、涨跌、相关词，给出该押哪个 | 每组词约 $0.006 起 |
| [wechat-latest-reads](skills/wechat-latest-reads/SKILL.md) 公众号最新文章和阅读数 | “这个号最近几篇阅读多少” | 每篇的阅读、点赞、在看、转发、收藏、评论表 | 一个号 10 篇约 $0.22 |
| [wechat-history-export](skills/wechat-history-export/SKILL.md) 导出公众号全部历史文章 | “把这个号从第一篇到现在的文章列个表” | 全部历史文章的标题、摘要、时间、头条/次条、链接，存成 CSV | 每页约 30 篇 $0.02 |

价格是 2026-12 的，以线上为准：每个技能调用前都会先读线上价格、算出“最多花多少”，告诉你之后才调。要全文 Markdown 的公众号导出，用单独的 [wechat-article-export](https://github.com/data-x-api/wechat-article-export)。

## 可以这样说

- “帮我找小红书和抖音上‘露营’这周的低粉爆款，给 5 个能直接拍的选题”
- “每天早上帮我看一下 36氪、虎嗅的公众号和抖音发了什么，有新的推到飞书”
- “把这条抖音下面的评论导出来，总结一下大家最在意什么”
- “把这个抖音号最近 20 条视频转成文字稿，存成一个文件夹”
- “这几条小红书和 B 站视频，帮我把文案提取出来”
- “比一下‘露营’和‘飞盘’最近 30 天在抖音的热度”
- “查一下 36氪 最近 3 天发的文章各有多少阅读”
- “每天看看星巴克的 TikTok 和 Instagram 发了什么，用英文写，发到 Slack”

## 真实返回

每个技能的一次真实运行存在 [examples/](examples/)。几段节选：

**公众号最新文章和阅读数**（`wechat-latest-reads`，2026-11-27，1 个号 3 篇，花了 $0.08）：

| 公众号 | 发布 (UTC) | 位置 | 标题 | 阅读 | 点赞 | 在看 | 转发 | 收藏 | 评论 |
|---|---|---|---|---:|---:|---:|---:|---:|---:|
| 36氪 | 2026-11-27 00:03 | 头条 | 8点1氪：美团、淘宝闪购全面取消超时扣款；…… | 84425 | 204 | 28 | 545 | 69 | 72 |
| 36氪 | 2026-11-27 00:03 | 第2条 | 大衣只卖499元，中产在山姆捡漏MaxMara平替 | 21759 | 20 | 4 | 554 | 29 | 5 |
| 36氪 | 2026-11-27 00:03 | 第3条 | 安克前高管创业做AI音频设备…… | 1228 | 6 | 3 | 27 | 5 | 1 |

**抖音低粉爆款**（`viral-topic-finder` 的一步，2026-11-27，花了 $0.002）：

| 文案 | 点赞 | 播放 | 作者粉丝 | 爆款倍数（赞÷粉） |
|---|---:|---:|---:|---:|
| 又是他 又气又好笑的心腹大患#聊聊师生日常吧 | 1,126,791 | 39,995,061 | 64,931 | 17.4 |
| 起开吧你… #狗狗 #不敢骗你养小狗 | 599,706 | 18,212,842 | 22,614 | 26.5 |
| 【母鸡“被狗咬裂脖子”】脖颈大面积撕裂 | 324,006 | 39,628,074 | 36,354 | 8.9 |

**关键词热度对比**（`keyword-heat-compare`，2026-11-27，抖音指数 30 天，花了 $0.006）：露营日均搜索指数 655,624，飞盘 35,712，露营约是飞盘的 18 倍。

**每天盯同行**（`watch-competitors-weekly`，2026-12-24，小红书、抖音、公众号，13 分钟里新发 37 条）：谁发了新的、哪条从多少涨到多少、哪里没变化，见 [examples/watch-competitors-weekly.md](examples/watch-competitors-weekly.md)。

**视频批量转文字**（`account-videos-to-text`，2026-12-24，六个平台各 1 条，花了 $0.0654）：每条一份带时间的逐字稿，另有总表，见 [examples/account-videos-to-text.md](examples/account-videos-to-text.md)。

## 怎么计费

- 每次调用按接口单价扣，**失败不收费**；单价见 [价格页](https://dataxapi.com/zh/pricing/?ref=gh-zimeiti-skills)。
- 技能调用前先算“这次最多花多少”，你同意了才调；带脚本的技能还有 `--max-spend` 封顶。
- 不用的时候不花钱，余额不过期。

## 说明

- 这是 [DataXAPI](https://dataxapi.com/zh/?ref=gh-zimeiti-skills) 的开源技能，不是各平台的官方项目。只取公开数据；取到的内容供研究和分析，转载或商用请先取得原作者授权。
- `watch-competitors-weekly` 和 `account-videos-to-text` 各带一个 Python 文件，只用 Python 自带模块（3.9+），代码和 [social-media-monitor](https://github.com/data-x-api/social-media-monitor)、[bulk-video-transcripts](https://github.com/data-x-api/bulk-video-transcripts) 是同一份。导评论、公众号阅读数、公众号历史文章带的是 Node 脚本，只用 Node 自带模块（20+），`dataxapi.mjs` 是三个技能共用的一份。五个脚本都不下载别的东西，Key 只发给 `api.dataxapi.com`。
- 找爆款选题、达人报告、关键词热度没有脚本，AI 直接调接口：用 DataXAPI 的 MCP（`https://api.dataxapi.com/mcp`），或 `npm install -g dataxapi@1.3.1` 装的命令行。
- 不联网的检查：`node --test`。
- 问题和建议提 issue，或写信到 support@dataxapi.com。MIT 许可证。

## English

Eight task skills for AI agents (Claude Code, Codex, Cursor, OpenClaw) on Chinese social platforms: viral topic finder for Xiaohongshu (RedNote) and Douyin, daily competitor watch on 11 platforms (TikTok, Instagram, YouTube and X included) with reports in English or Chinese, comment export with sentiment, bulk video transcripts (Chinese platforms, TikTok and YouTube), creator reports (Xingtu, Pugongying), keyword heat comparison (Douyin index), WeChat Official Account reads and full article history. No QR login, no cookies; one [DataXAPI](https://dataxapi.com/?ref=gh-zimeiti-skills) key, pay per call, failed calls are not charged. Install with `npx skills add data-x-api/zimeiti-skills`.
