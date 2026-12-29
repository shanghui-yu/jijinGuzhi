# 持仓视界 · Edge / Chrome 浏览器扩展（Manifest V3）

轻量、免登录、最小权限的场外基金盘中实时估值与盈亏速查弹窗扩展。仅请求 `https://113688.xyz/*` 与本地 `storage` 权限，不读取浏览器历史或网页内容。

## 本地加载调试

1. 打开 Edge（`edge://extensions`）或 Chrome（`chrome://extensions`）。
2. 打开右上角 **开发人员模式**。
3. 点击 **加载解压缩的扩展**，选择本目录 `extension/`。

## 打包命令

```bash
cd extension && zip -r ../output/extension-release/holdings-vista-extension-v1.0.0.zip . -x "README.md" ".DS_Store"
```

## 上架商店填写文案（Edge Add-ons 免费）

- **商店入口**：[Microsoft Partner Center — Edge Add-ons](https://partner.microsoft.com/en-us/dashboard/microsoftedge/overview)
- **名称**：`持仓视界 · 场外基金实时估值`
- **简短说明**：`轻量免登录的场外基金盘中实时估值与持仓盈亏速查，支持 30 日误差追踪与一键打开持仓穿透。`
- **隐私政策 URL**：`https://113688.xyz/privacy.html`
- **官网 URL**：`https://113688.xyz/zh/`
- **权限说明（供审核）**：
  - `storage`：仅用于在用户本机保存自选基金代码、持仓金额与短期缓存；
  - `https://113688.xyz/*`：用于获取实时盘中估值、官方净值、基金搜索索引与 30 日误差快照。
- **关键词建议**：`基金估值, 基金实时估值, 场外基金, 基金净值, 持仓盈亏`
