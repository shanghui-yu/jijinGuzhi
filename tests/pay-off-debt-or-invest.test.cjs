const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const engine = require('../en/tools/pay-off-debt-or-invest-engine.js');
const { calculate, monthlyPayment } = engine;
const html = readFileSync(require.resolve('../en/tools/pay-off-debt-or-invest.html'), 'utf8');
const generator = import('../_src/lib/gen-debt-invest-tables.mjs');

const article = { balance: 300000, apr: 6.5, termMonths: 360, extra: 500, lump: 0 };
const round2 = value => Math.round(value * 100) / 100;
const wholeDollars = value => '$' + String(Math.round(Math.abs(value))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const gapLabel = difference => (difference >= 0 ? 'Invest +' : 'Pay off +') + wholeDollars(difference);

// Separate arithmetic for the fixed table scenario. It does not call the engine.
// The unused budget in the payoff month is invested at the start of that month.
function independentDifference(apr, investPercent, years = 5, extra = 300, balance = 20000) {
    const n = years * 12, i = apr / 1200, g = Math.pow(1 + investPercent / 100, 1 / 12) - 1;
    const payment = i === 0 ? balance / n : balance * i / (1 - Math.pow(1 + i, -n));
    const finish = prepay => {
        let debt = balance, invested = 0;
        for (let m = 1; m <= n; m++) {
            let deposit = 0;
            if (debt === 0) {
                deposit = payment + extra;
            } else {
                const due = debt * (1 + i);
                const target = prepay ? payment + extra : payment;
                const paid = m === n || due <= target ? due : target;
                debt = paid >= due ? 0 : due - paid;
                deposit = (prepay ? 0 : extra) + Math.max(0, target - paid);
            }
            invested = (invested + deposit) * (1 + g);
        }
        return invested - debt;
    };
    return finish(false) - finish(true);
}
function independentBreakEven(apr) {
    let low = -50, high = 100, gapLow = independentDifference(apr, low);
    for (let step = 0; step < 200 && high - low > 1e-9; step++) {
        const middle = (low + high) / 2, gap = independentDifference(apr, middle);
        if (Math.sign(gap) === Math.sign(gapLow)) { low = middle; gapLow = gap; } else high = middle;
    }
    return round2((low + high) / 2);
}

test('UMD browser export works without a DOM', () => {
    const context = vm.createContext({});
    vm.runInContext(readFileSync(require.resolve('../en/tools/pay-off-debt-or-invest-engine.js'), 'utf8'), context);
    assert.equal(typeof context.DebtInvestCalc.calculate, 'function');
    near(context.DebtInvestCalc.calculate({ ...article, investReturn: 6.5 }).difference, -12486.46, 0.005);
});

function near(actual, expected, tolerance) {
    assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);
}

test('reproduces the published $300,000 example: payment, payoff month, interest, and three portfolio results', () => {
    const base = calculate({ ...article, investReturn: 6.5 });
    assert.equal(round2(base.payment), 1896.20);
    assert.equal(base.prepayPayoffMonth, 210);                 // 17 yr 6 mo
    assert.equal(round2(base.prepayInterest), 202874.38);
    assert.equal(round2(base.investInterest), 382633.47);
    const expected = [
        { investReturn: 4, planA: 465185.59, planB: 343756.98, gap: -121428.61 },
        { investReturn: 6.5, planA: 548806.79, planB: 536320.33, gap: -12486.46 },
        { investReturn: 8, planA: 606938.32, planB: 708806.62, gap: 101868.30 }
    ];
    for (const row of expected) {
        const result = calculate({ ...article, investReturn: row.investReturn, horizonMonths: 360 });
        assert.equal(round2(result.prepay.netWorth), row.planA, `Plan A at ${row.investReturn}%`);
        assert.equal(round2(result.invest.netWorth), row.planB, `Plan B at ${row.investReturn}%`);
        assert.equal(round2(result.difference), row.gap, `gap at ${row.investReturn}%`);
    }
});

test('break-even return is 6.70% in the example, equal to the 6.6972% effective loan rate within 0.01 points', () => {
    const result = calculate({ ...article, investReturn: 6.5 });
    assert.equal(result.breakEvenPercent, 6.70);
    const effective = (Math.pow(1 + 0.065 / 12, 12) - 1) * 100;
    near(effective, 6.6972, 0.0001);
    near(result.breakEvenPercent, effective, 0.01);
    // The difference changes sign across the effective rate.
    assert.ok(calculate({ ...article, investReturn: effective - 0.001 }).difference < 0);
    assert.ok(calculate({ ...article, investReturn: effective + 0.001 }).difference > 0);
});

test('at the effective loan rate the two plans finish with equal net worth, to within a cent', () => {
    const effective = (Math.pow(1 + 0.065 / 12, 12) - 1) * 100;
    const result = calculate({ ...article, investReturn: effective });
    assert.ok(Math.abs(result.difference) < 0.005, `gap ${result.difference}`);
});

test('strict monthly conservation: loan payment plus investment equals the budget every month (plus the one-time amount in month 1)', () => {
    const lump = 20000;
    const result = calculate({ ...article, lump, investReturn: 6.5, horizonMonths: 400 });
    const budget = result.payment + article.extra;
    for (const plan of ['prepay', 'invest']) {
        assert.equal(result.monthly[plan].length, 400, plan);
        for (const row of result.monthly[plan]) {
            const out = row.debtPayment + row.lumpToDebt + row.lumpToInvest + row.budgetToInvest;
            near(out, budget + (row.month === 1 ? lump : 0), 1e-6);
        }
    }
    // In the payoff month, the last payment and the investment deposit together use the whole budget.
    const payoff = result.monthly.prepay[result.prepayPayoffMonth - 1];
    near(payoff.debtPayment + payoff.budgetToInvest, budget, 1e-6);
    assert.ok(payoff.budgetToInvest > 0 && payoff.debtPayment < budget);
    assert.ok(result.monthly.prepay.every(row => row.leftover === undefined));
});

test('one-time amount: Plan A prepays it in month 1 and Plan B invests it in month 1', () => {
    const result = calculate({ ...article, lump: 20000, investReturn: 6.5 });
    assert.equal(result.monthly.prepay[0].lumpToDebt, 20000);
    assert.equal(result.monthly.prepay[0].lumpToInvest, 0);
    assert.equal(result.monthly.invest[0].lumpToDebt, 0);
    assert.equal(result.monthly.invest[0].lumpToInvest, 20000);
});

test('after the debt is repaid, the full budget is invested every month (Plan A after payoff, Plan B after the schedule)', () => {
    const result = calculate({ ...article, investReturn: 6.5, horizonMonths: 420 });
    const budget = result.payment + article.extra;
    for (const row of result.monthly.prepay.filter(r => r.month > result.prepayPayoffMonth)) {
        assert.equal(row.debt, 0, `month ${row.month}`);
        assert.equal(row.debtPayment, 0);
        near(row.budgetToInvest, budget, 1e-9);
    }
    for (const row of result.monthly.invest.filter(r => r.month > 360)) {
        assert.equal(row.debt, 0, `month ${row.month}`);
        near(row.budgetToInvest, budget, 1e-9);
    }
    // Closed form from the engine's own balances at the payoff point, growing at the effective monthly rate.
    const g = engine.monthlyGrowth(6.5);
    const from = (start, months, deposit) => start * Math.pow(1 + g, months) + deposit * (1 + g) * (Math.pow(1 + g, months) - 1) / g;
    const bAt360 = result.monthly.invest[359].invest;
    near(result.invest.netWorth, from(bAt360, 60, budget), 1e-6);
    const aAt210 = result.monthly.prepay[209].invest;
    near(result.prepay.netWorth, from(aAt210, 420 - 210, budget), 1e-6);
});

test('zero extra payment: the two plans are identical, so there is no break-even', () => {
    const result = calculate({ ...article, extra: 0, investReturn: 7 });
    assert.equal(result.difference, 0);
    assert.equal(result.breakEvenPercent, null);
    assert.equal(result.winner, 'tie');
});

test('payment input path: a payment rounded to the cent keeps the 360-month term', () => {
    const exact = monthlyPayment(300000, 6.5, 360);
    const byTerm = calculate({ ...article, investReturn: 6.5 });
    const byExact = calculate({ balance: 300000, apr: 6.5, payment: exact, extra: 500, investReturn: 6.5 });
    const byCents = calculate({ balance: 300000, apr: 6.5, payment: 1896.20, extra: 500, investReturn: 6.5 });
    assert.equal(byExact.termMonths, 360);
    assert.equal(byCents.termMonths, 360);
    assert.equal(byCents.horizonMonths, 360);
    near(byExact.difference, byTerm.difference, 1e-6);
    near(byCents.difference, byTerm.difference, 5);
});

test('default comparison period equals the scheduled payoff time, and a longer period is accepted', () => {
    assert.equal(calculate({ ...article, investReturn: 6.5 }).horizonMonths, 360);
    assert.equal(calculate({ ...article, investReturn: 6.5, horizonMonths: 600 }).horizonMonths, 600);
    assert.equal(calculate({ ...article, investReturn: 6.5, horizonMonths: 600 }).yearly.length, 50);
});

test('invalid inputs produce readable errors', () => {
    const base = { balance: 20000, apr: 8, termMonths: 60, extra: 300, lump: 0, investReturn: 7 };
    for (const balance of [0, -1, NaN]) assert.throws(() => calculate({ ...base, balance }), /Debt balance must be a finite number greater than 0/, `balance=${balance}`);
    for (const apr of [-1, 31, NaN]) assert.throws(() => calculate({ ...base, apr }), /APR must be between 0% and 30%/, `apr=${apr}`);
    for (const termMonths of [0, 1.5, 601, undefined]) assert.throws(() => calculate({ ...base, termMonths }), /Remaining term must be a whole number of months from 1 to 600/, `term=${termMonths}`);
    for (const extra of [-1, NaN]) assert.throws(() => calculate({ ...base, extra }), /Extra monthly amount cannot be negative/, `extra=${extra}`);
    for (const lump of [-1, NaN]) assert.throws(() => calculate({ ...base, lump }), /One-time amount cannot be negative/, `lump=${lump}`);
    for (const investReturn of [-51, 101, NaN]) assert.throws(() => calculate({ ...base, investReturn }), /Expected investment return must be between -50% and 100%/, `return=${investReturn}`);
    for (const horizonMonths of [0, 601, 1.5]) assert.throws(() => calculate({ ...base, horizonMonths }), /Comparison period must be a whole number of months from 1 to 600/, `horizon=${horizonMonths}`);
    for (const payment of [0, -5]) assert.throws(() => calculate({ balance: 20000, apr: 8, payment, investReturn: 7 }), /Monthly payment must be a finite number greater than 0/, `payment=${payment}`);
    assert.throws(() => calculate({ balance: 300000, apr: 6.5, payment: 1625, investReturn: 7 }), /must be more than the first month's interest of \$1625\.00/);
    assert.throws(() => calculate({ balance: 300000, apr: 6.5, payment: 1626, investReturn: 7 }), /more than 50 years/);
    assert.equal(engine.MAX_TERM_MONTHS, 600);
});

test('a very large payment repays in one month instead of a zero-month term', () => {
    const result = calculate({ balance: 100, apr: 8, payment: 1e9, extra: 0, investReturn: 7 });
    assert.equal(result.termMonths, 1);
    assert.equal(result.horizonMonths, 1);
    assert.equal(result.prepayPayoffMonth, 1);
});

test('static table: all 21 cells match separate arithmetic and the page', async () => {
    const { aprAmounts, returnAmounts } = await generator;
    assert.deepEqual(aprAmounts, [4, 6, 8, 10, 15, 20, 25]);
    assert.deepEqual(returnAmounts, [5, 7, 10]);
    for (const apr of aprAmounts) {
        const row = html.match(new RegExp(`<tr id="apr-${apr}">([\\s\\S]*?)</tr>`));
        assert.ok(row, `missing apr-${apr}`);
        const cells = [...row[1].matchAll(/<(?:th|td)[^>]*>([^<]*)<\/(?:th|td)>/g)].map(m => m[1]);
        assert.deepEqual(cells, [`${apr}%`, ...returnAmounts.map(r => gapLabel(independentDifference(apr, r)))], `apr-${apr}`);
        assert.ok(html.includes(`<tr id="apr-${apr}">`));
    }
});

test('static break-even table: all 7 values match a separate bisection and the page', async () => {
    const { aprAmounts } = await generator;
    for (const apr of aprAmounts) {
        const row = html.match(new RegExp(`<tr id="breakeven-apr-${apr}">([\\s\\S]*?)</tr>`));
        assert.ok(row, `missing breakeven-apr-${apr}`);
        const cells = [...row[1].matchAll(/<(?:th|td)[^>]*>([^<]*)<\/(?:th|td)>/g)].map(m => m[1]);
        assert.deepEqual(cells, [`${apr}%`, `${independentBreakEven(apr).toFixed(2)}%`], `breakeven-apr-${apr}`);
    }
});

test('quick answers use the table figures, and their links prefill the calculator inputs', async () => {
    const { quickAnswers } = await generator;
    const answers = quickAnswers();
    assert.equal(answers.length, 4);
    assert.equal(answers[0].text, 'At 4% APR, a 7% expected return finishes $819 ahead of paying off the debt in this five-year example.');
    assert.equal(answers[1].text, 'At 8% APR, paying off the debt finishes $375 ahead of a 7% expected return.');
    assert.equal(answers[2].text, 'At 20% APR, paying off the debt finishes $4,669 ahead of a 7% expected return.');
    assert.equal(answers[3].text, 'The break-even return for an 8% APR debt is 8.30% a year, the same as its effective annual rate.');
    assert.ok(html.includes('<tr id="apr-4"><th scope="row">4%</th><td>Invest +$249</td><td>Invest +$819</td>'));
    assert.ok(html.includes('<tr id="apr-20"><th scope="row">20%</th><td>Pay off +$5,100</td><td>Pay off +$4,669</td>'));
    assert.ok(html.includes('<tr id="breakeven-apr-8"><th scope="row">8%</th><td>8.30%</td></tr>'));
    const base = 'https://113688.xyz/en/tools/pay-off-debt-or-invest.html';
    for (const { href, text } of answers) {
        assert.ok(html.includes(`<a href="${href.replaceAll('&', '&amp;')}" rel="nofollow">${text}</a>`), text);
        assert.equal(new URL(href, base).hash, '#calc');
        for (const name of new URL(href, base).searchParams.keys()) assert.ok(html.includes(`name="${name}"`), `form has input ${name}`);
    }
    assert.deepEqual(Object.fromEntries(new URL(answers[1].href, base).searchParams), { balance: '20000', apr: '8', years: '5', extra: '300', lump: '0', invest: '7', horizon: '5' });
});

test('the example link in the page loads the published $300,000 inputs', () => {
    const link = html.match(/<a href="(\?balance=300000[^"]*)"/)[1].replaceAll('&amp;', '&');
    const params = Object.fromEntries(new URL(link, 'https://113688.xyz/en/tools/pay-off-debt-or-invest.html').searchParams);
    assert.deepEqual(params, { balance: '300000', apr: '6.5', years: '30', extra: '500', lump: '0', invest: '6.5', horizon: '30' });
});

test('tables are static HTML before any script runs, with region labels and keyboard focus', () => {
    const body = html.slice(0, html.indexOf('<script src="/tools/tool-kit.js'));
    const staticTables = [...body.matchAll(/<div class="table-wrap" style="max-height:none" role="region" aria-label="[^"]+" tabindex="0"><table>/g)];
    assert.equal(staticTables.length, 2, 'two static tables in the markup');
    assert.ok(body.includes('id="apr-8"'));
    assert.ok(body.includes('id="breakeven-apr-8"'));
});

test('generated FAQ: six entries in the page and in FAQPage structured data, with the answers matching the generator', async () => {
    const { faqEntries } = await generator;
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/)[1]);
    const faq = schema['@graph'].find(node => node['@type'] === 'FAQPage').mainEntity;
    const entries = faqEntries();
    assert.equal(entries.length, 6);
    assert.equal(faq.length, 6);
    for (const [question, answer] of entries) {
        assert.ok(html.includes(`<details><summary>${question}</summary><p>${answer}</p></details>`), question);
        assert.equal(faq.find(entry => entry.name === question).acceptedAnswer.text, answer);
        assert.ok(!/[<>]/.test(answer), question);
    }
    assert.ok(entries[0][1].includes('$4,669'));
    assert.ok(entries[1][1].includes('8.30%'));
    assert.ok(!entries.some(([question]) => question.includes('not always the loan rate')), 'timing FAQ removed');
    assert.ok(!html.includes('free up cash at different times'));
});

test('generator reproduces the committed page and its markers exist', async () => {
    const { generateHtml } = await generator;
    for (const name of ['table', 'faq']) {
        assert.ok(html.includes(`<!--debt-invest:${name}-->`));
        assert.ok(html.includes(`<!--/debt-invest:${name}-->`));
    }
    assert.equal(generateHtml(html), html);
});

test('metadata and links: title, description length, canonical, and only production absolute URLs', () => {
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.ok(title.startsWith('Pay Off Debt or Invest Calculator'), title);
    assert.ok(title.length <= 75, `title length ${title.length}`);
    const description = html.match(/<meta name="description" content="([^"]*)">/)[1];
    assert.ok(description.length >= 50 && description.length <= 160, `description length ${description.length}`);
    assert.equal(html.match(/<link rel="canonical" href="([^"]+)">/)[1], 'https://113688.xyz/en/tools/pay-off-debt-or-invest.html');
    assert.equal(html.match(/<meta name="p:domain_verify" content="([^"]+)">/)[1], 'ea2f5d692b91e4135af0c5d46721b63b');
    const absolute = [...html.matchAll(/https?:\/\/[^"'\s<)]+/g)].map(m => m[0]).filter(url => !url.startsWith('http://www.w3.org/') && !url.startsWith('https://schema.org'));
    assert.ok(absolute.length > 0);
    for (const url of absolute) assert.ok(url.startsWith('https://113688.xyz/'), url);
    assert.doesNotMatch(html, /sh\.113688\.xyz/);
});

test('h1 is unique, the page loads the engine and tool kit, and the registry lists the calculator', () => {
    assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1);
    assert.ok(html.includes('<script src="/en/tools/pay-off-debt-or-invest-engine.js?v='));
    assert.ok(html.includes('<script src="/tools/tool-kit.js?v='));
    assert.ok(html.includes('<div class="chart-host" id="chart"></div>'));
    const calculators = require('../_src/data/calculators.json');
    const entry = calculators.find(c => c.file === 'pay-off-debt-or-invest.html');
    assert.ok(entry, 'calculators.json entry');
    assert.equal(entry.category, 'loans');
    assert.deepEqual(entry.guides, ['pay-off-mortgage-or-invest']);
    assert.equal(calculators.length, 19);
    const site = require('../_src/data/site.json');
    assert.ok(site.englishPages.some(p => p.file === 'en/tools/pay-off-debt-or-invest.html' && p.loc === 'https://113688.xyz/en/tools/pay-off-debt-or-invest.html'));
    const sitemap = readFileSync(require.resolve('../sitemap-en.xml'), 'utf8');
    assert.ok(sitemap.includes('<loc>https://113688.xyz/en/tools/pay-off-debt-or-invest.html</loc>'));
});

test('articles link to the calculator, and the published example prefills the same inputs', () => {
    const dir = path.join(__dirname, '..', '_src', 'content', 'en', 'learn');
    const example = readFileSync(path.join(dir, 'pay-off-mortgage-or-invest.md'), 'utf8');
    assert.ok(example.includes('name: Pay Off Debt or Invest Calculator'));
    assert.ok(example.includes('href: /en/tools/pay-off-debt-or-invest.html?balance=300000&apr=6.5&years=30&extra=500&lump=0&invest=6.5&horizon=30'));
    assert.ok(example.includes('relatedCalculators: [loan-payoff.html, dca.html, pay-off-debt-or-invest.html]'));
    assert.ok(example.includes('guideFor: [loan-payoff.html, dca.html, pay-off-debt-or-invest.html]'));
    assert.ok(readFileSync(path.join(dir, 'extra-mortgage-payment.md'), 'utf8').includes('"pay-off-debt-or-invest.html"'));
    assert.ok(readFileSync(path.join(dir, 'pay-off-car-loan-early.md'), 'utf8').includes('"pay-off-debt-or-invest.html"'));
    const index = readFileSync(require.resolve('../en/tools/index.html'), 'utf8');
    assert.ok(index.includes('<title>19 Free Finance Calculators:'));
    assert.ok(index.includes('<meta name="description" content="19 free calculators for'));
});

test('the page output contains the example article in the Guides list and the calculator in the loans menu', () => {
    assert.ok(html.includes('<a href="/en/learn/pay-off-mortgage-or-invest.html">Pay Off the Mortgage Early or Invest? The Math</a>'));
    assert.ok(html.includes('<a href="/en/tools/pay-off-debt-or-invest.html">Pay Off Debt or Invest</a>'));
});

test('every static break-even value equals its debt\'s effective annual rate to within 0.01 percentage points', () => {
    for (const apr of [4, 6, 8, 10, 15, 20, 25]) {
        const row = html.match(new RegExp(`<tr id="breakeven-apr-${apr}"><th scope="row">${apr}%</th><td>([\\d.]+)%</td></tr>`));
        assert.ok(row, `missing breakeven-apr-${apr}`);
        const effective = (Math.pow(1 + apr / 1200, 12) - 1) * 100;
        assert.ok(Math.abs(Number(row[1]) - effective) <= 0.01, `page apr ${apr}: ${row[1]} vs ${effective}`);
        const engineValue = calculate({ balance: 20000, apr, termMonths: 60, extra: 300, lump: 0, investReturn: 7, horizonMonths: 60 }).breakEvenPercent;
        assert.ok(Math.abs(engineValue - effective) <= 0.01, `engine apr ${apr}: ${engineValue} vs ${effective}`);
    }
    assert.equal(calculate({ balance: 20000, apr: 0, termMonths: 60, extra: 300, investReturn: 7, horizonMonths: 60 }).breakEvenPercent, 0);
});

test('article numbers equal engine output, and the article describes the invested leftover', () => {
    const md = readFileSync(path.join(__dirname, '..', '_src', 'content', 'en', 'learn', 'pay-off-mortgage-or-invest.md'), 'utf8');
    const money = value => (value < 0 ? '\u2212$' : '$') + Math.abs(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (const r of [4, 6.5, 8]) {
        const x = calculate({ ...article, investReturn: r, horizonMonths: 360 });
        for (const value of [x.prepay.netWorth, x.invest.netWorth, x.difference]) assert.ok(md.includes(money(value)), `${money(value)} at ${r}%`);
    }
    const base = calculate({ ...article, investReturn: 6.5, horizonMonths: 360 });
    const payoff = base.monthly.prepay[base.prepayPayoffMonth - 1];
    assert.ok(md.includes(money(payoff.debtPayment)), 'payoff-month payment');
    assert.ok(md.includes(money(payoff.budgetToInvest)), 'payoff-month leftover');
    assert.ok(md.includes('6.70%'));
    assert.ok(md.includes('6.6972%'));
    assert.ok(md.includes('updated: 2026-10-22'));
    assert.ok(!md.includes('small leftover'), 'leftover sentence updated');
    assert.ok(md.includes('invested in that same month'));
    assert.ok(md.includes('$202,874.38') && md.includes('$382,633.47') && md.includes('17 yr 6 mo'));
});

