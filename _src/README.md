# Holdings Vista 英文站本地构建

Node 只在本地运行。项目根目录就是 nginx web root；部署的是静态 HTML、现有资产和 `sitemap.xml`。需要 Node 22，唯一依赖是已安装在 `_src/node_modules` 的 `marked`，无需额外安装依赖。

## 新增或编辑一篇文章

只需要创建或编辑 `_src/content/en/learn/<slug>.md`，然后在项目根目录运行：

```bash
node _src/build.mjs
node _src/build.mjs --check
```

也可以进入 `_src` 后运行 `node build.mjs` / `node build.mjs --check`。路径相对脚本解析，不依赖当前目录。

构建会更新文章页面、Learn 索引、英文首页最新 6 篇文章、计算器 Guides、共享导航/页脚、相关计算器导航和 sitemap。只写入发生变化的文件。所有数据、引用与链接验证通过后才开始写文件。

新文章示例（文件名 `compound-growth-example.md`）：

```markdown
---
slug: compound-growth-example
title: How compound growth works
h1: How *compound growth* works
description: Learn how compound growth changes a starting balance over time, with clear assumptions and a calculator example you can adjust yourself.
tag: Compounding
date: 2026-10-03
tool:
  name: Compound Interest Calculator
  href: /en/tools/compound.html
relatedCalculators: [compound.html, savings-goal.html]
relatedArticles: [rule-of-72]
guideFor: [compound.html]
draft: false
format: md
---
This first paragraph becomes the article lead.

## Define the assumptions {#assumptions toc="Assumptions"}

Assume a fixed annual return for this mathematical example.

:::callout
Keep the rate and contribution timing explicit.
:::

## Worked table

| Year | Balance |
| --- | ---: |
| 1 | 10500 |

:::formula
Future balance = principal × (1 + rate)^years
:::
```

### Front matter 字段

| 字段 | 要求与作用 |
| --- | --- |
| `slug` | 必填，等于不带 `.md` 的文件名；小写字母、数字、`-`、`_`，不能使用 `index`。 |
| `title` | 必填，纯文本；用于 JSON-LD headline、默认卡片标题和默认 `<title>`，后者加 ` - Holdings Vista`。 |
| `h1` | 可选，默认 title；`*文字*` 生成 `<span>文字</span>` 强调部分。 |
| `seoTitle` | 可选，完整的 `<title>` 文本；设置后不自动追加品牌。 |
| `description` | 必填，meta 描述和默认卡片描述；50–160 字符，超出范围警告但不阻断。 |
| `image` | 可选，覆盖默认分享图。可用本站 PNG 路径字符串，或一层对象 `url`、`width`、`height`、`alt`；PNG 字符串自动读取尺寸，其他格式需提供尺寸。 |
| `cardTitle` / `cardDescription` | 可选，覆盖 Learn/首页卡片文案；Guides 链接使用 cardTitle 或 title。 |
| `tag` | 必填，用于 breadcrumb 和卡片标签。 |
| `date` | 必填，真实的 `YYYY-MM-DD` 发布日期。 |
| `updated` | 可选，默认 date；用于文章更新时间、JSON-LD 和 sitemap lastmod。 |
| `readTime` | 可选，正整数分钟；默认按正文词数 `ceil(words / 200)`，至少 3 分钟。 |
| `tool` | 必填，一层对象，`name` 是 hero chip 和默认 CTA 的名称；`href` 是现有英文计算器路径，可带查询参数。 |
| `cta` | 可选，一层对象，`title`、`text`、`href`、`label`；未提供的字段从 tool/default 文案补全。 |
| `note` | 可选，默认 `Educational estimate. Not investment advice.`。 |
| `relatedCalculators` | 可选数组，默认 `[]`，条目使用计算器文件名，例如 `compound.html`。 |
| `relatedArticles` | 可选数组，默认 `[]`，条目使用已发布文章 slug，不允许引用草稿。 |
| `guideFor` | 可选数组，默认 `[]`，计算器文件名；将文章追加到对应计算器 Guides。 |
| `zh` | 可选，存在的中文页面路径，例如 `/learn/compound-72.html`；生成 zh-CN/x-default alternates 和中文切换目标。缺省时只生成英文 alternate，中文切换到 `/learn/`。 |
| `draft` | 可选布尔值，默认 false；true 时只在 `--drafts` 模式生成本地预览。 |
| `format` | 可选，`md`（默认）或 `html`。 |

Front matter 是自行解析的简单 YAML 子集：以单独的 `---` 行开始和结束；每行 `key: value`，支持无引号字符串、JSON 风格双引号字符串（包括 `\n`、`\"`）、YAML 单引号字符串（`''` 表示单引号）、十进制数字、`true`、`false`、`null` 和 `[a, b]` 行内数组。只允许一层对象，子字段必须缩进 **2 个空格**。支持空行；不支持注释、Tab、多行块字符串、嵌套数组、第二层对象或多文档 YAML。同一层不能重复 key；日期按字符串处理。

### Markdown 与旧 HTML

- `## Heading {#id toc="Short label"}`：生成带 id 的 h2，并在 On this page 使用自定义标签。`toc` 可省略；整个 `{...}` 可省略，自动按标题生成小写连字符 id。同名自动标题依次加 `-2`、`-3`；重复显式 id 会失败。
- 每个正文 h2 都进入 TOC，包括原始 HTML h2；第一段加 `article-lead`。
- Markdown 表格包进 `table-scroll-x`；`:::callout`、`:::formula` 的独立结束行均为 `:::`，容器内支持 Markdown。
- 原始 HTML 直接通过。继续使用已有样式和脚本，不需要新增 CSS。
- 原有 12 篇文章使用 `format: html`，正文保存完整 hero/main HTML，以保留页面专有结构和字节格式。旧 HTML 的 hero、CTA、TOC、aside 文案直接在该源文件正文中编辑；front matter 管理 head、卡片、索引、Guides、sitemap 元数据。修改旧文章标题时请同步正文 h1。需要完全自动生成正文结构时，可将同一个文件改为 `format: md` 并把正文改成 Markdown。

最新文章按 `date` 降序排列；同日先按 `site.json` 的 `articleOrder` 排序，不在名单里的再按 slug 排序。**同一天发布多篇时，把新文章的 slug 按想要的顺序加到 `articleOrder` 最前面**，否则它们会排在当天已有文章之后，进不了首页"最新 6 篇"。`updated` 不改变最新文章顺序。Guides 保留 `calculators.json` 的 curated `guides` 顺序，然后追加 `guideFor` 文章（按相同日期规则排序），自动避免重复。

构建会拒绝重复 slug、缺少必填字段、无效日期、不存在的计算器、缺失/草稿 relatedArticles，以及生成页面中无法解析的内部 href。URL 查询参数不影响文件解析；同页 `#anchor` 必须存在，跨页 fragment 不做锚点检查。验证不发网络请求。

## 检查、测试和草稿预览

```bash
node _src/build.mjs --check
node --test _src/test/
node --test tests/*.cjs
node _src/build.mjs --drafts
node _src/build.mjs --check --drafts
```

`--check` 在内存构建并逐一打印 `DIFF 路径`，有差异退出 1，绝不写入文件。`--drafts` 同时构建正常页面，并把草稿写入 `_src/preview/en/learn/<slug>.html`；草稿不会进入 `en/`、卡片、Guides 或 sitemap。正常页面无差异时不会重新写入。示例 `_example-draft.md` 展示所有扩展，也展示列表、引用、代码、原始 HTML 与 CTA。

预览：在已有本地 nginx web root 下访问 `/_src/preview/en/learn/_example-draft.html`；如需独立本地 HTTP 服务，可在项目根运行 `python3 -m http.server 8080`，自行访问 `http://localhost:8080/_src/preview/en/learn/_example-draft.html`。这里只是本地预览，部署脚本始终排除 `_src/`。

`_src/test/index.js` 是 Node 22.13 对显式目录 `node --test _src/test/` 的入口，实际用例位于 `build.test.mjs`。

首次迁移使用 `node _src/migrate.mjs`，也支持 `node _src/build.mjs --migrate`；不会覆盖已有源文件或数据，标记插入幂等。`--migrate` 不能与只读 `--check` 合用。无需在日常构建中再次迁移。

```bash
node _src/verify-migration.mjs
```

这个命令仅用于首次迁移验收：与 `data/migration-baseline.json` 保存的原始 30 页 SHA-256 和 sitemap 84 组字段比较，逐页报告。以后修改内容后，原始基线自然不再相同；它不是日常测试的约束。新增 header/footer 标记属于迁移的预期字节变化，剥离标记后与原文逐字节一致。

## 哪些内容由构建管理

| 路径/区域 | 编辑方式 |
| --- | --- |
| `en/learn/<slug>.html` | 完整生成；编辑对应 `_src/content/en/learn/<slug>.md`。 |
| `en/learn/index.html` | 完整生成；外壳在 `templates/learn-index.mjs`，卡片来自文章源。 |
| 其他 `en/**/*.html` | 只替换 `<!--build:...-->` 与 `<!--/build:...-->` 之间的内容；标记外保持手写。 |
| 所有英文 header/footer | `templates/shared.mjs` 唯一定义，数据来自 site/calculators。三种现有页脚法律文案按页面保留。 |
| 14 个计算器 related-tools / Guides | 标记内生成；related-tools 是 "More calculators" 三栏，按 `site.json` categories 分组、文案取 `calculators.json` 的 relatedTitle；curated Guides 来自 data，追加 Guides 来自文章 guideFor。 |
| 计算器页 breadcrumb / jsonld | 标记内生成：面包屑来自 `calculators.json` 的 cardTitle；JSON-LD（WebApplication、BreadcrumbList、FAQPage）读取页面自己的 meta description 和 FAQ 区块，改 FAQ 文字后重新构建即可同步。 |
| 所有英文 head 的 social | `<!--build:social-->` 内生成 Open Graph / Twitter 大图卡片标签；复用页面 title（去除末尾 ` - Holdings Vista`）、meta description、canonical。文章另带发布日期、修改日期和 site.json 作者。 |
| 首页最新文章 / 首页与工具索引的计算器分组 | 标记内生成，保留两页原来的格式差异。 |
| `zh/index.html`、`guzhi2.html`、`zh/.fund-pages/` | 编辑 `zh/index.html` 和 `data/fund-profiles.json`。构建更新首页基金链接、同步旧入口并生成基金首屏。线上由 `deployment/nginx-site.conf` 的 `fund_page` 映射按代码返回生成页。净值快照使用披露日期。 |
| `sitemap.xml`、`sitemap-pages.xml` | 完整生成；中文条目来自 `sitemap-extra.json` 和基金首屏数据。英文页面保留 `site.json` 的原 lastmod/changefreq/priority，文章 lastmod 用 updated。 |
| 其他中文页、现有 CSS/JS、`tests/`、`deployment/`、nginx 配置 | 构建不修改。 |

网站基础信息、资产版本、分类、页脚链接和非文章英文页 sitemap 信息在 `data/site.json`；计算器卡片、SVG、菜单、中文对应页和精选 Guides 在 `data/calculators.json`。新增英文文章不需要修改这两个文件。删除已发布文章或改为草稿时，构建不自动删除旧 HTML；请自行移除旧生成页并更新引用，再构建检查。部署不使用 `--delete`，因此也不会自动删除服务器上的旧页面。

默认分享图为 `/assets/og-default.png`（1200×630），用站内 Sora 字体和站点配色渲染。重新生成：`uv run _src/lib/gen-og-default.py`；也可在装有 Pillow、FontTools 和 Brotli（`fonttools[woff]`）的 Python 环境中运行 `python3 _src/lib/gen-og-default.py`。脚本自带依赖声明，普通 `node _src/build.mjs` 只使用现成 PNG，不运行绘图脚本。页面可在文章 front matter、`site.json` 的 englishPages 条目或 `calculators.json` 条目中设置 `image`；页面条目优先于计算器条目。图片 URL 会转为本站绝对 URL，默认图的 alt 与图片文案一致，自定义图片未填 alt 时使用社交标题。

## 部署

**本次只提供脚本，没有执行部署。** 在部署前先生成并检查页面：

```bash
node _src/build.mjs
bash _src/deploy.sh
# 检查 dry run 输出后，再由维护者执行：
bash _src/deploy.sh --yes
```

默认 dry run 会执行本地 `--check`、现有 `tests/*.cjs`，然后运行 `rsync -n`（需要 SSH 网络连接）；不备份、不上传、不修改远端。只有 `--yes` 才会：

1. 再次检查构建和现有测试；失败立即停止。
2. 通过 `ssh -n -o BatchMode=yes` 把服务器 `/var/www/jijinGuzhi` 复制到 `/root/jijin-backups/<UTC YYYYmmdd-HHMMSS>-predeploy/`。
3. 通过兼容 macOS openrsync protocol 29 的 `rsync -rlt -c -v` 上传，绝不 `--delete`。
4. 排除 `_src/ tests/ output/ diagnostics/ deployment/ .playwright-cli/ .claude/ *.backup*.html .DS_Store ._*`。
5. 逐一比较所有上传站点文件本地和服务器 SHA-256；远端额外文件不参与比较。
6. 用 `curl -A 'Mozilla/5.0'` 检查 `/`、`/en/`、`/en/learn/`、`/sitemap.xml`，打印状态码并要求都是 200。

目标为 `root@35.208.116.7:/var/www/jijinGuzhi/`。SSH 采用 BatchMode；需要已有密钥与主机信任。rsync 的 SSH 不加 `-n`，因为 rsync 需要 SSH stdin 传输协议；备份和 SHA 校验的独立 SSH 命令均加 `-n`。脚本使用 `set -euo pipefail`，末尾打印检查、上传、校验、HTTP 状态和备份位置的汇总；任何步骤失败不会宣称成功，也不会自动回滚。
