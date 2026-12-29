#!/usr/bin/env node
import { createFundClient } from './client.mjs';
import { startStdioServer } from './server.mjs';

const baseUrl = process.env.FUND_VALUATION_BASE_URL || 'https://113688.xyz';
const client = createFundClient({ baseUrl });
startStdioServer(client);
