# 持仓视界 · 场外基金盘中实时估值 & Holdings Vista

- **中文主站（场外基金盘中实时估值 / 多基金持仓穿透 / 30 日误差对账）**：[https://113688.xyz/zh/](https://113688.xyz/zh/)
- **英文站（19 个纯本地个人理财计算器，展示完整公式）**：[https://113688.xyz/en/](https://113688.xyz/en/)

---

## 核心功能（中文站 `113688.xyz/zh/`）

- **盘中实时估值**：基于前十大重仓股实时行情与风格因子回归，盘中估算场外基金涨跌幅；纯浏览器本地保存持仓，免登录、无账号墙。
- **多基金重仓穿透**：一键汇总多只持仓基金的底层重叠个股，识别隐形单一持仓风险。
- **30 日收盘对账与误差追踪**：每日自动记录 15:00 盘中估算值并与晚间官方净值对比，公开各基金 30 日平均绝对误差（MAE）。

### 常用页面与工具直达

- 盘中估值主站：[https://113688.xyz/zh/](https://113688.xyz/zh/)
- 热门基金静态档案示例：
  - [161725 招商中证白酒指数(LOF)A](https://113688.xyz/zh/fund/161725.html)
  - [001594 天弘中证银行ETF联接A](https://113688.xyz/zh/fund/001594.html)
  - [005827 易方达蓝筹精选混合](https://113688.xyz/zh/fund/005827.html)
  - [012414 招商中证白酒指数(LOF)C](https://113688.xyz/zh/fund/012414.html)
- 收益率 / 复利 / 定投计算器：[收益率计算器](https://113688.xyz/tools/return.html) · [全部中文工具](https://113688.xyz/tools/)
- 估值偏差与基金知识库：[盘中估值为什么会有偏差](https://113688.xyz/learn/valuation-gap.html) · [基金费率拆解](https://113688.xyz/learn/fund-fees.html)
- 回撤静坐室（3D 冥想呼吸引导）：[https://113688.xyz/zh/calm.html](https://113688.xyz/zh/calm.html)

---

## English Calculators (`113688.xyz/en/`)

19 free, browser-only personal finance calculators where every result prints the exact formula and assumptions used — zero sign-up.

- **Live Hub**: [https://113688.xyz/en/](https://113688.xyz/en/)
- **Retirement Withdrawal ("How Long Will My Money Last?")**: [https://113688.xyz/en/tools/money-last.html](https://113688.xyz/en/tools/money-last.html)
- **Annualized Return (CAGR) & Break-Even**: [https://113688.xyz/en/tools/return.html](https://113688.xyz/en/tools/return.html)
- **Refinance True Break-Even**: [https://113688.xyz/en/tools/refinance.html](https://113688.xyz/en/tools/refinance.html)
- **Debt Snowball vs. Avalanche**: [https://113688.xyz/en/tools/debt-snowball-avalanche.html](https://113688.xyz/en/tools/debt-snowball-avalanche.html)
- **Dollar-Cost Averaging (DCA)**: [https://113688.xyz/en/tools/dca.html](https://113688.xyz/en/tools/dca.html)
- **Worked Math Guides**: [https://113688.xyz/en/learn/](https://113688.xyz/en/learn/)

---

## 浏览器扩展（Edge / Chrome）

轻量免登录 Manifest V3 弹窗扩展，支持盘中估值、自选金额汇总与一键跳转到 `113688.xyz/zh/` 持仓穿透与回撤静坐室。源码与上架文案见 [extension/README.md](extension/README.md)。

## MCP Server（AI 助手接入）

零依赖 Node 22 stdio MCP 服务 [`china-fund-valuation-mcp`](mcp/china-fund-valuation-mcp/README.md)，提供 4 个工具：`search_china_fund`、`get_fund_valuation`、`analyze_portfolio_penetration`、`get_fund_reconciliation`，可直接接入 Claude Desktop / Cursor / Antigravity。

---

## 技术架构与本地校验

- **架构**：纯静态站点 + 轻量前端零框架（Vanilla JS/CSS）+ Node 22 静态构建（`_src/build.mjs`）。
- **本地校验与测试**：

```bash
node _src/build.mjs --check
node --test _src/test/
node --test tests/*.cjs
```

---

## 免责声明

盘中估值与个人理财计算结果仅供学习与参考，不构成任何投资、税务或理财建议。
