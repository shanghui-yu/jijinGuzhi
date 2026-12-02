# 2026-09-30 部署记录

站点：`https://sh.113688.xyz/`；服务器：`35.208.116.7`；静态目录：`/var/www/jijinGuzhi`。

## 工具站界面改版

- 新增 `toolsite.css`、`tech-news.js`，首页改为浅色工具站，保留基金搜索、持仓管理、复盘、分组与导入导出；说明页面同步浅色主题。
- 科技热讯通过固定的 `/api/tech-news` 代理获取 IT之家公开 RSS，展示标题、发布时间、原文链接及按标题识别的分类，不展示新闻全文。页面每 5 分钟刷新，响应缓存 5 分钟；请求失败会明确显示状态。
- 新闻链接只允许 IT之家 HTTPS 文章，剔除重复、无效日期、超过七天与明显未来的记录。隐私页面已补充新闻来源说明。
- 55 项回归测试通过；线上 RSS 返回 200、60 条订阅记录；桌面 1366px 与手机 390px 验证无整页横向溢出，手机弹窗位于屏幕内；基金详情、持仓录入及导入导出入口已检查。
- 改版前服务器备份：`/root/jijin-backups/20260930-before-toolsite/site/` 与同目录 `nginx-site.conf`，此备份已包含 HTTPS 配置。验收截图在项目 `output/toolsite-20260930/`。

## 已部署

- `index.html`、`guzhi2.html`、四个说明页面、`site-info.css`、`robots.txt`、`sitemap.xml`。
- Nginx 配置见本目录 `nginx-site.conf`：HTTPS、根域名和旧入口跳转、无效路径 404、基金查询 canonical、固定目标的市场代理及新浪代理 IPv4 解析。
- 源站证书在 `/etc/nginx/ssl/sh-origin.pem`，私钥仅在服务器 `/etc/nginx/ssl/sh-origin.key`，有效期至 2041-09-26。
- Cloudflare 根域名新增代理 A 记录到本站服务器；仅 `sh.113688.xyz` 与 `113688.xyz` 应用“基金站回源 Full strict”配置规则。`gz`、`jk` 的 DNS、回源规则和全局 SSL 模式未修改。

查询页首次 HTML 的 canonical 由 Nginx `sub_filter` 根据六位 `code` 参数生成；重新部署时须保留该配置。

## 验证与限制

- 52 项 Node 回归测试通过；`nginx -t`、源站证书链与密钥匹配校验通过。
- HTTPS 页面、四个说明页面、37 项 sitemap、robots、查询 canonical、HTTP/根域名跳转及无效路径 404 均实测。
- 浏览器公开基金查询可以显示正式净值及 90 条走势。
- Cloudflare 对默认 Python 客户端返回 403 / 1010，浏览器及 Mozilla 客户端访问正常。真实 Google 抓取尚未验证，须在 Search Console 的网址检查中确认。
- 东方财富指数与板块接口部署初期曾返回有效数据，最终检查时其上游直接请求与代理均返回 502；浏览器显示暂不可用。已保留客户端备用接口，不能视为行情恢复。排行路径已按东方财富官网脚本修正为 `clist/get`。
- Search Console 所有权验证、sitemap 提交以及 AdSense 账户审核尚未操作。普通子域名需通过根域名 `113688.xyz` 添加到 AdSense；说明页面并不保证审核通过。

## 回滚备份

服务器原站点：`/root/jijin-backups/20260930-before-fix/jijinGuzhi/`；原 Nginx 配置：`/root/jijin-backups/20260930-before-fix/nginx-site.conf`。

若回滚到不支持 HTTPS 的原 Nginx 配置，须同步停用本站 Full strict 规则，否则 Cloudflare 回源将失败。恢复配置后先执行 `nginx -t`，成功后再重载。

## 2026-09-30 界面精修、使用指南与理财工具

- 首页：新增 `ui-refresh.css`（在 `toolsite.css` 之后加载，收紧模块尺寸、吸顶顶栏、悬停与滚动入场动效）和 `hero-3d.js`（首屏 three.js 粒子波浪，three.js 从 jsdelivr 按需加载；加载失败、无 WebGL 或"减少动态效果"时保留 CSS 渐变）。删掉这两行引用即可回到上一版外观。
- 使用指南 `method.html` 改版，样式在 `guide.css`；新闻页、指南页导航统一。
- 新增 `/tools/`：定投、复利、房贷、收益率四个计算器（纯前端本地计算，参数同步到 URL），公共文件 `tools/tools.css`、`tools/tool-kit.js`；sitemap 增加 5 条。
- 服务器 SSH 已关闭密码登录，root 仅允许密钥（`/etc/ssh/sshd_config.d/99-hardening.conf`）。
- 55 项测试通过；8 个页面在 1440px 与 390px 下无报错、无横向溢出；计算器结果与 Python 独立计算一致。
- 回滚备份：`/root/jijin-backups/20260930-before-ui-refresh/`、`/root/jijin-backups/20260930-before-tools/`。

## 2026-09-30 板块资金雷达替换为热门基金估值榜

- 原因：东方财富 push2 / push2delay 拦截 GCP 出口 IP（服务器实测 502），板块数据只能靠浏览器直连兜底，经常不可用。
- 首页"市场资金雷达"整体移除（含板块缓存、持仓表"主题流入/流出"标签及相关样式），替换为"热门基金估值榜"：23 只常用基金，新浪批量估值（同域 `/api/sina-fund`）与最新官方净值取较新者，按涨跌幅排序，点击打开详情；手机端默认显示前 8 只。
- 大盘指数改为腾讯行情 `/api/tx-quote/<symbols>`（Nginx 固定上游 `qt.gtimg.cn`，正则只允许最多 10 个 `s_sh/s_sz` 六位代码，其他路径 404），东方财富 ulist 保留为备用。
- Nginx 注意：location 正则里含 `{n}` 时必须整体加双引号，否则 `nginx -t` 失败。部署时先单独执行 `nginx -t`，通过后再 reload。
- 测试 56 项通过（新增腾讯指数解析、估值榜排序；移除板块相关用例）。
- 回滚备份：`/root/jijin-backups/20260930-before-hotboard/`（含原 Nginx 配置）。

## 2026-10-02 去境外 CDN、理财知识栏目、英文计算器

- 自托管：`assets/vendor/vue-3.4.21.global.prod.js`、`assets/vendor/three-0.169.0.module.min.js`（unpkg 与 jsdelivr 两源 sha256 一致后入库），`assets/fonts/`（IBM Plex Mono 400/500/600、Sora 可变字体，仅拉丁子集，约 55KB）+ `assets/fonts.css`。中文改用系统字体，页面不再请求 Google Fonts / unpkg / jsdelivr；在 Playwright 中屏蔽这些域名后所有页面功能正常。Nginx 静态缓存规则加入 woff2。隐私政策同步更新（新增 Cloudflare Web Analytics 说明）。
- 新增 `/learn/` 理财知识栏目（6 篇：定投频率、估值偏差、基金费用、亏损回本、复利与 72 法则、等额本息/等额本金），样式 `learn/learn.css`。第 1 篇由 Claude 撰写，其余 5 篇由 Codex（gpt-5.5）按模板起草，文中数字均有脚本复算，事实点经人工核对。
- 新增英文版 `/en/tools/`（DCA / Compound / Mortgage / Return 计算器）与 `/en/privacy.html`，中英文页面互加 hreflang；`/en/` 301 到 `/en/tools/`。`tools/tool-kit.js` 按 `<html lang>` 自动切换 $ / en-US / K-M-B 格式。
- 导航新增"理财知识"；手机端导航改为不换行、可横向滑动。首页页脚加 English 入口。sitemap 共 56 条。
- 测试 56 项通过；20 个页面在 1440/390 下无报错、无横向溢出；英文计算器默认结果与独立计算一致。
- 回滚备份：`/root/jijin-backups/20261002-before-selfhost/`、`/root/jijin-backups/20261002-before-learn-en/`（均含原 Nginx 配置）。

## 2026-10-02 源站只允许 Cloudflare 回源（nginx 层）

- GCP 防火墙改动需用户本人在控制台操作，未修改；改为在 Nginx server 块加入 Cloudflare IPv4 段的 `allow` 列表 + `deny all`。经 Cloudflare 访问正常；不经代理直连 `35.208.116.7`（含带 SNI）返回 403，HTTP 直连只返回 301 到域名；SSH 不受影响。
- 注意：Cloudflare 更新 IP 段（https://www.cloudflare.com/ips-v4）时须同步更新该列表，否则新段回源会被 403。本机 curl 默认走 127.0.0.1:7890 代理，测试直连源站时要加 `--noproxy '*'`。
- 2026-10-02 已在 GCP 控制台删除 `default-allow-rdp`（经用户授权）。预算提醒早已存在：名称"报警"，每月 $1，阈值 50%/90%/100%，覆盖全部项目与服务，邮件发给结算管理员。
- 回滚备份：`/root/jijin-backups/20261002-before-cf-only/nginx-site.conf`。

## 2026-10-02 第二批内容

- 中文新增 4 篇（复利年化与单利年化、三种净值、前十大重仓与重仓贡献、名义与实际收益），理财知识共 10 篇。
- 英文新增 `/en/learn/`（hub + DCA 频率、Rule of 72、亏损回本 3 篇），与对应中文文章互加 hreflang；英文页导航加 Learn。
- 均由 Codex（gpt-6.1-sol，Codex 0.160.0）按模板起草，Claude 核对全部数字与事实；改掉 1 个会显示 1 天年化 54.92% 的误导链接。sitemap 共 64 条。
- 回滚备份：`/root/jijin-backups/20261002-before-batch2/`。

## 2026-10-02 英文站改版

- 新增英文首页 `/en/`（9 个计算器 + Learn 最新文章 + 简介），`/en/about.html`、`/en/contact.html`。
- 新增 5 个英文计算器：`/en/tools/retirement.html`（退休储蓄）、`loan-payoff.html`（提前还贷）、`savings-goal.html`（储蓄目标）、`inflation.html`（通胀购买力）、`fire.html`（FIRE）。全部英文页导航与页脚改为英文链接；有英文版的中文页面在导航加 English 链接，about/contact 补 hreflang。`tools.css` 末尾追加英文页规则，版本号统一为 `?v=20261002-2`。sitemap 共 72 条。
- 服务器 Nginx：`/en` 改为 301 到 `/en/`，删除 `/en/` → `/en/tools/` 的跳转（直接在服务器配置上改，未用本目录的 `nginx-site.conf` 覆盖）。
- 页面由 Codex 按 brief 生成；Claude 用独立 Python 脚本复算 5 个计算器默认结果，与本地及线上浏览器显示一致。56 项测试通过；19 个页面在 1440/390 下无报错、无横向溢出；线上 40 个文件 sha256 与本地一致。
- 回滚备份：`/root/jijin-backups/20261002-before-en-revamp/`（含原 Nginx 配置 `nginx-site.conf`）。

## 2026-10-03 订正：Search Console 已接入

- 根域名 `113688.xyz` 的 DNS TXT 已有 `google-site-verification` 记录（网域资源，覆盖 `sh.113688.xyz`）；2026-10-02 01:29 UTC 日志可见 `Google-InspectionTool` 抓取 `/sitemap.xml`。上文 9/30 记录的"Search Console 尚未操作"已过时。AdSense 仍未申请。

## 2026-10-03 第三批：退休取款计算器、$50 万文章、提前还贷月度表

- 新增 `/en/tools/money-last.html`（退休取款能撑几年 + 撑满目标年数的首年最大取款，年初取款、取款额按通胀递增、固定收益率）和 `/en/learn/how-long-500k-lasts.html`（$50 万在 4%/6% 收益下不同取款额能撑多少年，表格每格链接预填参数的计算器）。
- `/en/tools/loan-payoff.html`：标题与描述加入 "extra mortgage payment"，新增按月还款明细表（277 行，末行余额 $0.00）。计算模型与默认结果不变。
- 英文首页、计算器列表、Learn 列表、全部计算器页的相关工具列表接入新页面（共 10 个计算器）；sitemap 共 74 条。
- 选题依据 Google 搜索联想词。Codex 起草；Claude 用独立 Python 复算默认结果、文章表格 10 个值和两个取款上限（$26,007.62 / $20,413.05），浏览器中逐个打开文章内 14 个预填链接核对。56 项测试通过；1440/390 下无报错、无横向溢出；线上 21 个文件 sha256 与本地一致。
- 回滚备份：`/root/jijin-backups/20261003-before-batch3/`。

## 2026-10-03 第四批：信用卡还款、Coast FIRE、按年份通胀；中英切换与英文分类菜单

- 新增 `/en/tools/credit-card-payoff.html`、`/en/tools/coast-fire.html`；`/en/tools/inflation.html` 新增按年份（US CPI 1913–2025）模式，数据文件 `/en/tools/cpi-u-annual.js` 取自 BLS `cu.data.1.AllItems` 中 CUUR0000SA0 的 M13 年均值（BLS 拒绝脚本下载，经浏览器读取；2025 年 10 月因政府停摆未采集，2025 年值为 BLS 公布年均）。英文计算器共 12 个，sitemap 76 条。
- 中英切换：所有页面顶栏右侧固定"中文 | EN"（样式在 `ui-refresh.css` 的 `.lang-switch`），有对应页面切对应页面，否则切另一语言首页；去掉菜单里的 English/中文 项；手机上隐藏顶栏右侧快捷链接（与菜单重复）。首页页脚 English 改指 `/en/`。
- `about.html`、`contact.html`、`privacy.html`、`en/privacy.html` 改用 guide-page 版式（统一顶栏、菜单、卡片分段），正文文字逐字不变。
- 英文站分类菜单：Retirement / Loans & Debt / Saving & Investing（电脑上悬停或键盘聚焦展开下拉，手机上跳到 `/en/tools/#分类`）+ Learn + About；`/en/tools/` 与 `/en/` 的计算器按三组排列。`ui-refresh.css` 版本统一为 `?v=20261003-3`。
- 服务器 Nginx：`location /` 加 `expires -1;`，HTML 返回 `Cache-Control: no-cache`（不用 `add_header`，以免覆盖 server 级的 X-Content-Type-Options / X-XSS-Protection，实测两者仍在）。静态资源仍 7 天缓存，改 CSS/JS 必须改版本号。
- 验证：56 项测试通过；12 个计算器默认结果在 Chrome 中与独立计算一致；电脑下拉菜单与手机 390 宽度（iframe 模拟）检查无横向溢出；线上 49 个文件 sha256 一致。
- 回滚备份：`/root/jijin-backups/20261003-before-nav-batch4/`（含原 Nginx 配置）。

## 2026-10-03 第五批：8 篇配套文章 + 全站检查

- 新增英文文章（`/en/learn/`）：extra-mortgage-payment、credit-card-minimum-payment、coast-fire-number、fire-number、inflation-by-year、save-500-a-month、save-for-down-payment、15-vs-30-year-mortgage。每篇的数字由 Claude 先用独立 Python 按计算器同一模型算出，写进 brief，Codex（两个并行任务）撰写；成稿后逐个核对 132 个数字全部出现，文中其余数字均为输入假设；事实性说法仅限 brief 允许的几条（CARD Act 2009、Bengen 1994/Trinity 1998、新闻通胀口径、首付不足 20% 通常需房贷保险）。
- 接入：Learn 列表 12 篇（新文章在前），英文首页 "Latest from Learn" 显示最新 6 篇，12 个计算器页底部加 "Guides" 区块链接对应文章；sitemap 84 条。
- SEO：缩短 11 个英文页面的 `<title>`（≤ 73 字符）和 10 个过长的 meta description（≤ 158 字符）；新文章标题同步缩短，列表卡片阅读时间与文章页一致。
- 全站检查：静态审计 52 页（canonical、hreflang 互指、站内链接与锚点、sitemap 一致、JSON-LD、h1、语言切换）无问题，仅中文 about/contact/privacy 描述较短（中文正常）；本地 Chrome 逐页加载 52 页无控制台错误，1200/390 宽度无横向溢出；线上 84 个 sitemap 网址全部 200，跳转/404/缓存/安全头与 3 个数据接口正常；服务器与本地 74 个文件 sha256 完全一致。服务器根目录 6 个 macOS `._*` 元数据文件移至 `/root/jijin-backups/20261003-appledouble/`（原本即被 nginx 的 `/\.` 规则 404）。
- 回滚备份：`/root/jijin-backups/20261003-before-articles/`。

## 2026-10-03 英文站本地构建系统；中文关于/隐私美化；中文联系页并入关于页

- 新增 `_src/`（本地构建，不部署，线上 `/_src/` 为 404）：英文文章源文件在 `_src/content/en/learn/<slug>.md`（新文章用 Markdown，旧 12 篇为 `format: html` 原样保存），`node _src/build.mjs` 生成文章页、Learn 列表、英文首页最新 6 篇、计算器 Guides、英文共享顶栏/页脚/相关工具、计算器分组和 sitemap；`--check` 只比对不写入；`--drafts` 把草稿渲染到 `_src/preview/`。手写英文页用 `<!--build:xxx-->` 标记区域，标记外内容不动。说明见 `_src/README.md`；全站静态审计 `python3 _src/audit.py .`。
- 迁移验证：首次构建 0 差异；30 个英文页去掉标记及其后空行后与迁移前逐字节一致（`en/index.html` 仅一处 `</div>` 前缩进变为换行）；sitemap 条目集合不变。
- 部署改用 `bash _src/deploy.sh`（dry run）/ `bash _src/deploy.sh --yes`：构建检查 → 56 项测试 → 服务器整站备份到 `/root/jijin-backups/<时间>-predeploy/` → rsync（不带 --delete，排除 `_src/` 等）→ 逐文件 sha256 比对 → 线上状态码。本次备份：`/root/jijin-backups/20261003-055814-predeploy/`。
- 中文 `about.html` 改版（本站提供什么/核心特色/如何使用/免责声明/联系我们），`privacy.html` 加"要点速览"，原条款与免责声明文字不变；`guide.css` 加正文链接颜色（`?v=20261003-1`）。
- 中文联系页并入关于页：删除 `contact.html`（服务器旧文件移至 `/root/jijin-backups/20261003-contact-merge/`），Nginx 新增 `location = /contact.html { return 301 https://sh.113688.xyz/about.html#contact; }`；中文页脚链接改为 `/about.html#contact`；英文联系页保留，去掉 zh-CN 对应，"中文"切换指向 `/about.html#contact`（`_src/data/site.json` 的 `zhSwitch`）。sitemap 83 条。
- 线上复查：服务器与本地 73 个站点文件 sha256 一致，sitemap 83 个网址全部 200，跳转/404/缓存头/3 个数据接口正常，51 页在 Chrome 1200/390 下无溢出、无控制台错误。

## 2026-10-03 第一批用构建系统发布的文章（5 篇 Markdown）

- 新增 `_src/content/en/learn/`：biweekly-mortgage-payments、pay-off-mortgage-or-invest、how-much-to-retire-at-60、how-much-will-10000-grow、emergency-fund-how-much（选题依据 Google 联想词；Search Console 仍在处理数据）。数字由 Claude 用与计算器相同的模型先算好写进 brief，Codex 写 Markdown 并构建；成稿后核对 108 个数字全部出现、无额外数字、事实说法仅限允许范围。
- 订正：brief 中 3 个"节省时间"多算 1 个月（基准还款的浮点残余使基准期变成 361 个月），Codex 发现后按原值保留并加了说明；已改为正确值（5 yr 1 mo / 5 yr 10 mo / 5 yr 10 mo）并删除说明。今后计算还款月数要像计算器一样处理残余余额。
- `_src/data/site.json` 的 `articleOrder` 把 5 篇新文章放在最前（同日发布时的排序依据），README 已补说明。英文文章共 17 篇，sitemap 88 条。
- 用 `bash _src/deploy.sh --yes` 部署：78 个文件 sha256 一致；备份 `/root/jijin-backups/20261003-062857-predeploy/`。线上 5 篇 200，首页最新文章与计算器 Guides 已更新，Chrome 无控制台错误，390 宽度无溢出。
