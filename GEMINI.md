# jijinGuzhi / 113688.xyz 项目工作区规则

## 查看线上后台数据与本地浏览器验证

- 当用户要求“看看今天数据”、“查看数据”、“看 GSC / CF / Bing 数据”或需要本地浏览器验证时，**必须直接通过 `run_command` 调用本地 `claude --chrome -p "<只读指令>"` 访问用户本机已登录的 Chrome 浏览器**，不要另外启动 Playwright / Chromium 等新浏览器，也不要让用户手动截图。

### 操作规范

1. **严格只读**：查询后台数据时，不点击提交、不请求编入索引、不修改任何设置、不绕过验证码或登录框；如果遇到未登录或无权限，直接如实汇报。
2. **用完清理标签页**：每次在 prompt 中明确要求 `claude --chrome` 在读取完成后关闭本次自己新开的所有标签页（`tabs_close_mcp`），让 Chrome 中的 Claude 标签组自动消失。
3. **配合源站只读核查**：每次查看数据同时配合只读 SSH（`root@35.208.116.7`）检查 `/var/log/jijin-nav-refresh.log`（每晚 23 只基金官方净值 SSR 自动更新与 IndexNow 推送日志）以及 `/var/log/nginx/access.log` 中的搜索引擎爬虫抓取情况。
4. **数据落盘**：每次读取的数据整理并保存到 `output/gsc-YYYY-MM-DD/report.md`。
