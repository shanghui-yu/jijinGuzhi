# jijinGuzhi / 113688.xyz 项目工作区规则

## 查看线上后台数据与本地浏览器验证

- **默认快速路径（约 5–8 秒、零 Chrome 视觉额度）**：当用户要求“看看今天数据”、“查看昨天数据”、“看数据”时，**优先直接运行本地只读 API 脚本 `python3 scripts/fetch-daily-metrics.py`**（凭证存于已 gitignore 的 `.env.metrics.local`，严禁输出明文密钥）。该脚本并行采集：
  1. **Bing Webmaster API**（每日点击/曝光、热门词、热门页、收录数 `InIndex` 与 Sitemap）；
  2. **Cloudflare GraphQL API**（24h/7d 全站请求、缓存率、5xx、Web Analytics 访问/来源/国家/路径/加载 P75 与 Core Web Vitals）；
  3. **源站只读 SSH**（`root@35.208.116.7`：`/var/log/jijin-nav-refresh.log`、`/var/lib/jijinGuzhi/fund-profiles.json`、`sitemap*.xml`、`/var/log/nginx/access.log*` 爬虫与 API 状态及 `error.log`）。
- **Google Search Console 轻量补采（按需或每周 1 次）**：仅当用户明确要求查看 GSC / Google 收录，或距离上次 GSC 记录已间隔数天时，再通过 `run_command` 调用轻量级 `claude --chrome --model sonnet -p "<精简只读指令>"` 仅读取 GSC 的 3 项摘要（7d/28d 效果、网页索引数、站点地图），**不要**再对 Bing/Cloudflare 重复走慢速全屏截图抓取。
- **本地浏览器页面验证**：需要在本机浏览器验证页面行为/性能时，仍通过 `run_command` 调用 `claude --chrome -p "<指令>"` 访问用户本机 Chrome，不要新开无头 Playwright/Chromium 浏览器，也不要让用户手工截图。

### 操作规范

1. **严格只读**：查询后台数据时，不点击提交、不请求编入索引、不修改任何设置、不绕过验证码或登录框；如果遇到未登录或无权限，直接如实汇报。
2. **用完清理标签页**：凡调用 `claude --chrome`，必须在 prompt 中明确要求读取完成后关闭本次新开的所有标签页（`tabs_close_mcp`）并经 `tabs_context_mcp` 复核标签组消失。
3. **密钥安全**：`.env.metrics.local` 仅限本机 `chmod 600` 保存且由 `.gitignore` 忽略，**严禁**将明文 API Key / Token 写入代码、报告或对话输出。
4. **数据落盘**：每次完整读取的数据整理并保存到 `output/gsc-YYYY-MM-DD/report.md`。
