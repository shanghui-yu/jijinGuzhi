# 本地静态构建验收记录

本次实现写入 `_src/`、30 个英文页的标记，以及生成的 `sitemap.xml`。未执行 git、网络、浏览器或部署。

## 实际命令结果

### `node _src/build.mjs --check`

退出码：0

```text
Warning: dca-frequency: description is 168 characters (recommended 50–160).
Warning: fire-number: description is 165 characters (recommended 50–160).
Warning: how-long-500k-lasts: description is 167 characters (recommended 50–160).
Warning: loss-recovery: description is 164 characters (recommended 50–160).
Warning: rule-of-72: description is 162 characters (recommended 50–160).
Check: 31 outputs, 0 differences. No files written.
```

### `node --test _src/test/`

退出码：0

```text
# tests 12
# suites 0
# pass 12
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

### `node --test tests/*.cjs`

退出码：0

```text
# tests 56
# suites 0
# pass 56
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

### `node _src/verify-migration.mjs`

退出码：0

```text
IDENTICAL en/about.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/contact.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/index.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/privacy.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/coast-fire.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/compound.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/credit-card-payoff.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/dca.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/fire.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/index.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/inflation.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/loan-payoff.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/money-last.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/mortgage.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/retirement.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/return.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/tools/savings-goal.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/15-vs-30-year-mortgage.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/coast-fire-number.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/credit-card-minimum-payment.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/dca-frequency.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/extra-mortgage-payment.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/fire-number.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/how-long-500k-lasts.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/index.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/inflation-by-year.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/loss-recovery.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/rule-of-72.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/save-500-a-month.html (marker-stripped original: true; generated equals disk: true)
IDENTICAL en/learn/save-for-down-payment.html (marker-stripped original: true; generated equals disk: true)
Sitemap: 84 tuples; identical set: true; generated equals disk: true
Migration verification: 30 English pages, 0 failures.
```

### `node _src/build.mjs --check --drafts`

退出码：0

```text
Warning: dca-frequency: description is 168 characters (recommended 50–160).
Warning: fire-number: description is 165 characters (recommended 50–160).
Warning: how-long-500k-lasts: description is 167 characters (recommended 50–160).
Warning: loss-recovery: description is 164 characters (recommended 50–160).
Warning: rule-of-72: description is 162 characters (recommended 50–160).
Check: 32 outputs, 0 differences. No files written.
```

### `bash -n _src/deploy.sh`

退出码：0

```text
(无输出，语法检查通过)
```

## 草稿复验

`--drafts` 实际重建只写 `_src/preview/en/learn/_example-draft.html`。比较所有 `en/` 文件的 SHA-256、mtime 和文件清单，均未变化。特意使预览文件不同后运行 `--check --drafts`，退出 1 并打印该路径，预览文件内容与 mtime 保持不变；随后 `--drafts` 重新生成。

| h2 id | h2 标题 | TOC 标签 |
| --- | --- | --- |
| assumptions | State the assumptions | Assumptions |
| worked-table | Worked table | Worked table |
| formula | The formula | Growth formula |
| next-steps | Next steps | Next steps |

`node build.mjs --check` 从 `_src/` 运行同样通过。迁移脚本重复运行后，所有英文文件和已有 `_src` 文件的内容及 mtime 均未变化。

## 创建的文件

- `_src/README.md`
- `_src/build.mjs`
- `_src/content/en/learn/15-vs-30-year-mortgage.md`
- `_src/content/en/learn/_example-draft.md`
- `_src/content/en/learn/coast-fire-number.md`
- `_src/content/en/learn/credit-card-minimum-payment.md`
- `_src/content/en/learn/dca-frequency.md`
- `_src/content/en/learn/extra-mortgage-payment.md`
- `_src/content/en/learn/fire-number.md`
- `_src/content/en/learn/how-long-500k-lasts.md`
- `_src/content/en/learn/inflation-by-year.md`
- `_src/content/en/learn/loss-recovery.md`
- `_src/content/en/learn/rule-of-72.md`
- `_src/content/en/learn/save-500-a-month.md`
- `_src/content/en/learn/save-for-down-payment.md`
- `_src/data/calculators.json`
- `_src/data/migration-baseline.json`
- `_src/data/site.json`
- `_src/data/sitemap-extra.json`
- `_src/deploy.sh`
- `_src/lib/collections.mjs`
- `_src/lib/deploy-verify.mjs`
- `_src/lib/front-matter.mjs`
- `_src/lib/markdown.mjs`
- `_src/lib/regions.mjs`
- `_src/migrate.mjs`
- `_src/preview/en/learn/_example-draft.html`
- `_src/templates/article.mjs`
- `_src/templates/learn-index.mjs`
- `_src/templates/shared.mjs`
- `_src/test/build.test.mjs`
- `_src/test/index.js`
- `_src/verify-migration.mjs`
- `_src/verification.md`

## 验收口径与限制

- 全文新增 header/footer 标记与“原文件字节完全相同”无法同时满足；采用剥离新增标记后与原文件逐字节一致，迁移后 `--check` 完全一致。30 页均通过，其中包含全部 17 个手写页、12 篇旧文章和 Learn 索引。
- sitemap 可以重排；84 组 `(loc, lastmod, changefreq, priority)` 与原始集合完全相同。
- 现有 5 篇描述长于 160 字符，保留原文并警告，以保证零内容变化。
- `format: html` 的旧文章正文保存完整 hero/main，正文 CTA/TOC/aside 在同一源文件里编辑；front matter 管理 head、卡片、Guides、sitemap。
- 部署脚本只做了 Bash 语法检查和本地 SHA-256 清单的离线测试，没有运行脚本、SSH、rsync、curl 或线上检查。服务器备份、上传、远端校验和状态码未验证。
- 构建不自动删除已发布后移除/转草稿的旧 HTML；部署也不使用 `--delete`，旧服务器文件需维护者显式处理。

## 同一工作区观察到的其他变化

与初始范围核对基线相比，还有 24 个本任务范围外文件发生变化。任务写入路径和执行过的代码未涉及这些文件；来源无法从本会话确认，未回退或修改这些变化。以下是观察到的文件清单：

- `guide.css`
- `method.html`
- `guzhi2.html`
- `index.html`
- `about.html`
- `contact.html`
- `news.html`
- `privacy.html`
- `learn/dca-frequency.html`
- `learn/index.html`
- `learn/annualized-return.html`
- `learn/mortgage-methods.html`
- `learn/fund-fees.html`
- `learn/nav-types.html`
- `learn/valuation-gap.html`
- `learn/compound-72.html`
- `learn/top-holdings.html`
- `learn/real-return.html`
- `learn/recover-loss.html`
- `tools/index.html`
- `tools/compound.html`
- `tools/dca.html`
- `tools/return.html`
- `tools/mortgage.html`

最终整组本地检查运行前后，上述范围外文件的 SHA-256 与 mtime 完全一致，确认这些检查没有写入它们。
