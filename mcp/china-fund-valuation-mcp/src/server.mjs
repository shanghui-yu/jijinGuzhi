import readline from 'node:readline';

export const PROTOCOL_VERSION = '2024-11-05';
export const SERVER_INFO = {
  name: 'china-fund-valuation-mcp',
  version: '1.0.0',
};

export const TOOLS = [
  {
    name: 'search_china_fund',
    description: 'Search 15,000+ China mutual funds by 6-digit code or Chinese name keyword, indicating whether 30-day reconciliation and holdings look-through data are available.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Fund code prefix or Chinese name keyword, e.g. "161725" or "白酒"' },
        limit: { type: 'integer', minimum: 1, maximum: 30, default: 10, description: 'Maximum number of results to return' },
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_fund_valuation',
    description: 'Get real-time intraday valuation estimates and latest official NAVs for 1 to 20 China mutual fund codes, along with 30-day MAE and top disclosed holdings when available.',
    inputSchema: {
      type: 'object',
      properties: {
        codes: {
          type: 'array',
          items: { type: 'string', pattern: '^\\d{6}$' },
          minItems: 1,
          maxItems: 20,
          description: 'Array of 6-digit China mutual fund codes, e.g. ["005827", "161725"]',
        },
      },
      required: ['codes'],
      additionalProperties: false,
    },
  },
  {
    name: 'analyze_portfolio_penetration',
    description: 'Calculate combined intraday estimated profit/loss and look-through underlying stock/ETF concentration across multiple China mutual fund holdings.',
    inputSchema: {
      type: 'object',
      properties: {
        holdings: {
          type: 'array',
          minItems: 1,
          maxItems: 30,
          items: {
            type: 'object',
            properties: {
              code: { type: 'string', pattern: '^\\d{6}$', description: '6-digit fund code' },
              amount: { type: 'number', exclusiveMinimum: 0, description: 'Holding amount in CNY' },
            },
            required: ['code', 'amount'],
            additionalProperties: false,
          },
          description: 'List of holdings with 6-digit fund code and CNY amount',
        },
      },
      required: ['holdings'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_fund_reconciliation',
    description: 'Get 30-day intraday-estimate vs. official-NAV reconciliation error (MAE, hit rate within ±0.5%, max deviation), live close pairs, and 500-day drawdown recovery stats for a tracked fund.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', pattern: '^\\d{6}$', description: '6-digit China mutual fund code, e.g. "005827"' },
      },
      required: ['code'],
      additionalProperties: false,
    },
  },
];

function ok(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function err(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

export function createMcpHandler(client) {
  return async function handleMessage(msg) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return err(msg && msg.id !== undefined ? msg.id : null, -32600, 'Invalid Request');
    }

    const isNotification = msg.id === undefined || msg.id === null;
    const { id, method, params = {} } = msg;

    if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
      return null;
    }
    if (method === 'initialize') {
      return ok(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
      });
    }
    if (method === 'ping') {
      return ok(id, {});
    }
    if (method === 'tools/list') {
      return ok(id, { tools: TOOLS });
    }
    if (method === 'tools/call') {
      const toolName = params && typeof params.name === 'string' ? params.name : '';
      const args = params && params.arguments && typeof params.arguments === 'object' ? params.arguments : {};
      try {
        let data;
        if (toolName === 'search_china_fund') {
          data = await client.searchFunds(args.query, args.limit);
        } else if (toolName === 'get_fund_valuation') {
          data = await client.getFundValuation(args.codes);
        } else if (toolName === 'analyze_portfolio_penetration') {
          data = await client.analyzePortfolioPenetration(args.holdings);
        } else if (toolName === 'get_fund_reconciliation') {
          data = await client.getFundReconciliation(args.code);
        } else {
          return err(id, -32602, `Unknown tool: ${toolName}`);
        }
        return ok(id, {
          content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
        });
      } catch (toolErr) {
        return ok(id, {
          isError: true,
          content: [{ type: 'text', text: `Error: ${toolErr && toolErr.message ? toolErr.message : String(toolErr)}` }],
        });
      }
    }

    if (isNotification) return null;
    return err(id, -32601, `Method not found: ${method}`);
  };
}

export function startStdioServer(client, { input = process.stdin, output = process.stdout } = {}) {
  const handle = createMcpHandler(client);
  const rl = readline.createInterface({ input, crlfDelay: Infinity });

  rl.on('line', async line => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      output.write(JSON.stringify(err(null, -32700, 'Parse error')) + '\n');
      return;
    }
    try {
      const response = await handle(parsed);
      if (response !== null) {
        output.write(JSON.stringify(response) + '\n');
      }
    } catch (unexpected) {
      process.stderr.write(`[china-fund-valuation-mcp] internal error: ${unexpected?.message || unexpected}\n`);
      if (parsed && parsed.id !== undefined) {
        output.write(JSON.stringify(err(parsed.id, -32603, 'Internal error')) + '\n');
      }
    }
  });

  return rl;
}
