import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const profilesPath = path.join(root, 'data/fund-profiles.json');

const TARGET_CODES = [
  // 首批 8 只核心热门基金
  '005827', '012348', '000961', '002611', '018125', '161725', '001875', '320007',
  // GSC 已有真实点击或排名前列曝光的 11 只基金
  '001594', '011452', '003095', '008888', '012414', '017519', '000248', '001618', '110011', '001630', '025491',
  // 首页热门榜单其余 4 只基金
  '001180', '001156', '014193', '013841',
  // Bing 真实出词新增 3 只
  '161121', '018853', '029389',
  // 宽基与红利指数（11 只）
  '110020', '005918', '160706', '000311', '161017', '110026', '004744', '011608', '011609', '022430', '007467',
  // 纳斯达克 / 标普500 / 恒生科技 / 中概互联（9 只）
  '270042', '006479', '050025', '017436', '017091', '164906', '006327', '012349', '013403',
  // 黄金与银行（4 只）
  '000216', '000217', '004253', '001595',
  // 芯片 / 机器人 / 动漫游戏 / 新能源（6 只）
  '007301', '019455', '018124', '014880', '012769', '012831',
  // 医药与明星主动混合（4 只）
  '003096', '161726', '012417', '163406'
];

const NAV_SOURCE_OVERRIDES = {
  '005827': 'https://stock.finance.sina.com.cn/fundInfo/view/FundInfo_CWZB.php?symbol=005827',
  '012348': 'https://stock.finance.sina.com.cn/fundInfo/view/FundInfo_ZCPZ.php?symbol=012348',
  '000961': 'https://stock.finance.sina.com.cn/fundInfo/view/FundInfo_SGSH.php?symbol=000961'
};

function inferCategory(name, linkedETF, topHoldings) {
  if (/债券|纯债|短债/.test(name)) return '债券基金';
  if (linkedETF || /联接/.test(name)) return 'ETF联接';
  if (/QDII|沪港深/.test(name)) return '港股/跨境混合';
  if (/指数|LOF/.test(name)) return '指数基金';
  if (topHoldings.length > 0) return '主动偏股混合';
  return '公募基金';
}

function buildSummary({ code, name, navDate, nav, navChange, linkedETF, topHoldings }) {
  const changePart = navChange ? `，日涨跌 ${navChange}` : '';
  const lead = `${name}（${code}）最新单位净值 ${nav} 元（${navDate}${changePart}）。免费免登录查今日盘中实时估值，`;
  let detail;
  if (linkedETF) {
    detail = `主要跟踪${linkedETF}，提供目标ETF联动走势、历史净值与晚间官方净值偏差复盘。`;
  } else if (topHoldings.length >= 3) {
    const names = topHoldings.slice(0, 3).map(item => item.name).join('、');
    detail = `重仓涵盖${names}等，支持前十大重仓股穿透拆解、历史净值与晚间偏差复盘。`;
  } else {
    detail = '支持前十大重仓股涨跌贡献拆解、历史净值走势与晚间官方净值偏差复盘。';
  }
  return lead + detail;
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  const existing = JSON.parse(await readFile(profilesPath, 'utf8').catch(() => '[]'));
  const existingByCode = new Map(existing.map(item => [item.code, item]));
  const codes = [...new Set([...TARGET_CODES, ...existing.map(item => item.code)])];

  const navByCode = new Map();
  for (let i = 0; i < codes.length; i += 30) {
    const chunk = codes.slice(i, i + 30);
    const navParams = new URLSearchParams({
      pageIndex: '1', pageSize: String(Math.max(chunk.length, 30)),
      plat: 'Android', appType: 'ttjj', product: 'EFund',
      Version: '1', deviceid: 'web', Fcodes: chunk.join(',')
    });
    const navPayload = await fetchJson(`https://fundmobapi.eastmoney.com/FundMNewApi/FundMNFInfo?${navParams}`);
    if (Array.isArray(navPayload.Datas)) {
      for (const item of navPayload.Datas) {
        if (item?.FCODE) navByCode.set(item.FCODE, item);
      }
    }
  }
  if (navByCode.size === 0) {
    throw new Error('Failed to fetch official NAV list from Eastmoney');
  }

  const profiles = [];
  for (const code of codes) {
    const prev = existingByCode.get(code) || {};
    const navRow = navByCode.get(code);
    if (!navRow || !/^\d{4}-\d{2}-\d{2}$/.test(navRow.PDATE) || !(Number(navRow.NAV) > 0)) {
      throw new Error(`Missing valid official NAV for ${code}`);
    }
    const name = String(navRow.SHORTNAME || prev.name || '').trim();
    const navDate = navRow.PDATE;
    const nav = Number(navRow.NAV).toFixed(4);
    const navChangeNum = Number(navRow.NAVCHGRT);
    const navChange = Number.isFinite(navChangeNum) ? `${navChangeNum > 0 ? '+' : ''}${navChangeNum.toFixed(2)}%` : null;

    const posParams = new URLSearchParams({
      FCODE: code, plat: 'Android', appType: 'ttjj', product: 'EFund', Version: '1', deviceid: 'local'
    });
    const posPayload = await fetchJson(`https://fundmobapi.eastmoney.com/FundMNewApi/FundMNInverstPosition?${posParams}`).catch(() => null);
    const holdingsDate = /^\d{4}-\d{2}-\d{2}$/.test(posPayload?.Expansion || '') ? posPayload.Expansion : (prev.holdingsDate || null);
    const linkedETF = String(posPayload?.Datas?.ETFSHORTNAME || prev.linkedETF || '').trim() || null;
    const rawStocks = Array.isArray(posPayload?.Datas?.fundStocks) ? posPayload.Datas.fundStocks : [];
    const topHoldings = rawStocks.slice(0, 5).map(stock => ({
      code: String(stock.GPDM || '').trim(),
      name: String(stock.GPJC || '').trim(),
      weight: Number.isFinite(Number(stock.JZBL)) ? Number(Number(stock.JZBL).toFixed(2)) : null
    })).filter(stock => stock.code && stock.name)
      .sort((a, b) => (b.weight ?? -1) - (a.weight ?? -1) || a.code.localeCompare(b.code));

    const category = inferCategory(name, linkedETF, topHoldings);
    const summary = buildSummary({ code, name, navDate, nav, navChange, linkedETF, topHoldings });
    const navSource = NAV_SOURCE_OVERRIDES[code] || prev.navSource || `https://stock.finance.sina.com.cn/fundInfo/view/FundInfo_LSJZ.php?symbol=${code}`;

    profiles.push({
      code,
      name,
      category,
      summary,
      navDate,
      nav,
      ...(navChange ? { navChange } : {}),
      navSource,
      ...(holdingsDate ? { holdingsDate } : {}),
      ...(linkedETF ? { linkedETF } : {}),
      ...(topHoldings.length ? { topHoldings } : {})
    });
  }

  await writeFile(profilesPath, JSON.stringify(profiles, null, 2) + '\n');
  console.log(`Updated ${profiles.length} fund profiles (latest navDate: ${profiles[0]?.navDate}).`);
}

await main();
