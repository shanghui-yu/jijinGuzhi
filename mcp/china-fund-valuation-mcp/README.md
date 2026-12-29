# china-fund-valuation-mcp

Zero-dependency MCP server (Model Context Protocol, stdio) for **real-time China mutual fund intraday estimates**, **official NAVs**, **multi-fund holdings look-through penetration**, and **30-day estimation reconciliation errors (MAE)** — powered by [持仓视界 113688.xyz](https://113688.xyz/zh/).

零依赖的公募/场外基金实时估值 MCP 服务，可直接接入 Claude Desktop、Cursor、Antigravity 等 AI 客户端。

## Tools

| Tool | Description |
| --- | --- |
| `search_china_fund` | 按 6 位代码或中文简称搜索 15,000+ 只场外基金 |
| `get_fund_valuation` | 批量查询 1–20 只基金的实时盘中估值、最新官方净值与 30 日误差 MAE |
| `analyze_portfolio_penetration` | 输入持仓金额列表，汇总今日预估盈亏并穿透重叠底层个股/ETF 仓位 |
| `get_fund_reconciliation` | 查询追踪基金的 30 日回测 MAE、±0.5% 命中率、收盘对账与 500 日回撤修复 |

## Quick Configuration

### Local run (from repository)

```json
{
  "mcpServers": {
    "china-fund-valuation": {
      "command": "node",
      "args": ["/path/to/jijinGuzhi/mcp/china-fund-valuation-mcp/src/cli.mjs"]
    }
  }
}
```

### Via `npx` (after publishing to npm)

```json
{
  "mcpServers": {
    "china-fund-valuation": {
      "command": "npx",
      "args": ["-y", "china-fund-valuation-mcp"]
    }
  }
}
```

## Publish to npm

```bash
cd mcp/china-fund-valuation-mcp
npm publish --access public
```

## Disclaimer

Intraday estimates are for informational reference only. Official fund NAVs are published by fund management companies after market close.
