const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const engine = require('../en/tools/emergency-fund-engine.js');
const { calculate, depletionMonth, MAX_SCHEDULE_MONTHS } = engine;
const html = readFileSync(require.resolve('../en/tools/emergency-fund.html'), 'utf8');
const generator = import('../_src/lib/gen-emergency-tables.mjs');

// Independent formatting and arithmetic, not shared with the engine or the generator.
const wholeDollars = value => '$' + String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const oneDecimal = value => (Math.round(value * 10) / 10).toFixed(1);
const near = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('UMD browser export works without a DOM', () => {
    const context = vm.createContext({});
    vm.runInContext(readFileSync(require.resolve('../en/tools/emergency-fund-engine.js'), 'utf8'), context);
    assert.equal(typeof context.EmergencyFundCalc.calculate, 'function');
    assert.equal(typeof context.EmergencyFundCalc.depletionMonth, 'function');
    near(context.EmergencyFundCalc.calculate({ savings: 10000, essential: 3000 }).all.months, 10000 / 3000);
});

test('no income: $10,000 at $3,000 a month lasts 3.3 months, with a partial fourth month', () => {
    const r = calculate({ savings: 10000, essential: 3000 });
    near(r.all.months, 10000 / 3000);
    near(r.essentials.months, 10000 / 3000);
    assert.equal(r.all.expenses, 3000);
    assert.equal(r.essentials.expenses, 3000);
    assert.equal(r.displayMonths, 4);
    assert.deepEqual(r.all.monthly.map(row => row.balance), [7000, 4000, 1000, 0]);
    near(r.all.monthly[3].fraction, 1 / 3);
    near(r.all.monthly[3].expenses, 1000);
    assert.equal(r.all.monthly.every(row => row.income === 0), true);
});

test('two scenarios: reducible spending counts only in the all-spending case', () => {
    const r = calculate({ savings: 20000, essential: 3000, optional: 1000 });
    near(r.all.months, 5);                       // 20,000 / 4,000
    near(r.essentials.months, 20000 / 3000);     // 6.67
    assert.equal(r.all.expenses, 4000);
    assert.equal(r.essentials.expenses, 3000);
});

test('temporary income that ends: 6 months at $1,200 then savings cover full spending', () => {
    const r = calculate({ savings: 20000, essential: 3000, optional: 1000, income: 1200, incomeMonths: 6 });
    // All spending: net drain 2,800 for 6 months leaves 3,200; month 7 pays 3,200 of 4,000 spending.
    near(r.all.months, 6.8);
    // Essential only: net drain 1,800 for 6 months leaves 9,200, which lasts 9,200 / 3,000 more months.
    near(r.essentials.months, 6 + 9200 / 3000);
    assert.deepEqual(r.all.monthly[0], { month: 1, fraction: 1, expenses: 4000, income: 1200, balance: 17200 });
    assert.equal(r.all.monthly[5].balance, 3200);
    const last = r.all.monthly[6];
    assert.equal(last.month, 7);
    near(last.fraction, 0.8);
    near(last.expenses, 3200);
    assert.equal(last.income, 0);
    assert.equal(last.balance, 0);
});

test('income ends after savings run out: depletion happens during the income period', () => {
    const r = calculate({ savings: 5000, essential: 2000, optional: 1000, income: 1000, incomeMonths: 12 });
    near(r.all.months, 2.5);                     // net drain 2,000 a month
    near(r.essentials.months, 5);                // net drain 1,000 a month
});

test('income at or above spending with no end date: savings never run out', () => {
    const r = calculate({ savings: 20000, essential: 3000, income: 5000, incomeMonths: 0 });
    assert.equal(r.all.months, null);
    assert.equal(r.essentials.months, null);
    assert.equal(r.displayMonths, 12);
    assert.equal(r.all.monthly.length, 12);
    assert.equal(r.all.monthly[0].balance, 22000);  // 20,000 + (5,000 - 3,000)
    assert.equal(r.all.monthly[11].balance, 44000);
});

test('income above spending for a fixed period: depletion comes after the income stops', () => {
    // Income 3,000 for 2 months builds the balance to 3,000; then 2,000 a month drains it in 1.5 months.
    const r = calculate({ savings: 1000, essential: 2000, income: 3000, incomeMonths: 2 });
    near(r.all.months, 3.5);
    assert.equal(r.all.monthly[1].balance, 3000);
    assert.equal(r.all.monthly[3].balance, 0);
});

test('zero savings: zero months and no depletion rows beyond the start', () => {
    const r = calculate({ savings: 0, essential: 3000 });
    assert.equal(r.all.months, 0);
    assert.equal(r.all.monthly.length, 0);
    assert.equal(depletionMonth(0, '2026-10-22'), '2026-10');
});

test('target amounts and differences from savings', () => {
    const r = calculate({ savings: 10000, essential: 4000, target: 6 });
    assert.deepEqual(r.targets.map(goal => goal.amount), [12000, 24000, 36000, 48000]);
    assert.deepEqual(r.targets.map(goal => goal.months), [3, 6, 9, 12]);
    assert.equal(r.selectedTarget.amount, 24000);
    assert.equal(r.selectedTarget.difference, 14000);
});

test('depletion month is year-month, uses the start date, and interpolates partial months', () => {
    assert.equal(depletionMonth(3.3333, '2026-10-22'), '2027-02');   // Jan 22 plus a third of a month
    assert.equal(depletionMonth(0, '2026-10-22'), '2026-10');
    assert.equal(depletionMonth(null, '2026-10-22'), null);
    assert.throws(() => depletionMonth(1, '2026-02-30'), /Start date must be a valid YYYY-MM-DD date/);
    assert.throws(() => depletionMonth(-1, '2026-10-22'), /Coverage months must be a finite number at least 0/);
});

test('invalid inputs produce readable errors', () => {
    for (const savings of [-1, NaN, Infinity, '5000']) assert.throws(() => calculate({ savings, essential: 3000 }), /Cash savings must be a finite number at least 0/, `savings=${savings}`);
    for (const essential of [0, -1, NaN, undefined]) assert.throws(() => calculate({ savings: 1000, essential }), /Monthly essential expenses must be a finite number greater than 0/, `essential=${essential}`);
    for (const optional of [-1, NaN]) assert.throws(() => calculate({ savings: 1000, essential: 100, optional }), /Monthly reducible expenses must be a finite number at least 0/, `optional=${optional}`);
    for (const income of [-1, NaN]) assert.throws(() => calculate({ savings: 1000, essential: 100, income }), /Monthly income must be a finite number at least 0/, `income=${income}`);
    for (const incomeMonths of [1.5, -1, NaN]) assert.throws(() => calculate({ savings: 1000, essential: 100, incomeMonths }), /Income duration must be a whole number of months at least 0/, `incomeMonths=${incomeMonths}`);
    for (const target of [0, -3, NaN]) assert.throws(() => calculate({ savings: 1000, essential: 100, target }), /Target coverage must be a finite number of months greater than 0/, `target=${target}`);
    assert.throws(() => calculate({ savings: 1e308, essential: 1e-300 }), /These amounts are too large to calculate/);
    assert.equal(MAX_SCHEDULE_MONTHS, 600);
});

test('static savings table: all 30 values match independent arithmetic and the page', async () => {
    const { savingsAmounts, spendingAmounts } = await generator;
    assert.deepEqual(savingsAmounts, [5000, 10000, 15000, 20000, 30000, 50000]);
    assert.deepEqual(spendingAmounts, [2000, 3000, 4000, 5000, 6000]);
    for (const savings of savingsAmounts) {
        const row = html.match(new RegExp(`<tr id="savings-${savings}">([\\s\\S]*?)</tr>`));
        assert.ok(row, `missing savings-${savings}`);
        const cells = [...row[1].matchAll(/<(?:th|td)[^>]*>([^<]*)<\/(?:th|td)>/g)].map(m => m[1]);
        assert.deepEqual(cells, [wholeDollars(savings), ...spendingAmounts.map(spend => oneDecimal(savings / spend))], `savings-${savings}`);
    }
});

test('static target table: all 24 values match independent arithmetic and the page', async () => {
    const { essentialAmounts } = await generator;
    assert.deepEqual(essentialAmounts, [2000, 2500, 3000, 4000, 5000, 6000]);
    for (const essential of essentialAmounts) {
        const row = html.match(new RegExp(`<tr id="expenses-${essential}">([\\s\\S]*?)</tr>`));
        assert.ok(row, `missing expenses-${essential}`);
        const cells = [...row[1].matchAll(/<(?:th|td)[^>]*>([^<]*)<\/(?:th|td)>/g)].map(m => m[1]);
        assert.deepEqual(cells, [wholeDollars(essential), ...[3, 6, 9, 12].map(n => wholeDollars(essential * n))], `expenses-${essential}`);
    }
});

test('quick answers use the table figures, and their links prefill the calculator inputs', async () => {
    const { quickAnswers } = await generator;
    const answers = quickAnswers();
    assert.equal(answers.length, 4);
    assert.equal(answers[0].text, '$10,000 lasts about 3.3 months at $3,000 a month with no income.');
    assert.equal(answers[1].text, 'At $4,000 in monthly essential expenses, a six-month emergency fund is $24,000.');
    assert.equal(answers[2].text, '$20,000 lasts 5.0 months at $4,000 a month with no income.');
    assert.equal(answers[3].text, 'At $3,000 in monthly essential expenses, three to six months means $9,000 to $18,000.');
    assert.ok(html.includes('<tr id="savings-10000"><th scope="row">$10,000</th><td>5.0</td><td>3.3</td>'));
    assert.ok(html.includes('<tr id="expenses-4000"><th scope="row">$4,000</th><td>$12,000</td><td>$24,000</td>'));
    const base = 'https://113688.xyz/en/tools/emergency-fund.html';
    for (const { href, text } of answers) {
        assert.ok(html.includes(`<a href="${href.replaceAll('&', '&amp;')}" rel="nofollow">${text}</a>`), text);
        assert.equal(new URL(href, base).hash, '#calc');
        assert.ok(html.includes('<form class="tool-form" id="calc"'));
        for (const name of new URL(href, base).searchParams.keys()) assert.ok(html.includes(`name="${name}"`), `form has input ${name}`);
    }
    assert.deepEqual(Object.fromEntries(new URL(answers[0].href, base).searchParams), { savings: '10000', essential: '3000', optional: '0', income: '0', incomeMonths: '0', target: '6' });
});

test('tables are static HTML before any script runs, with a region label and keyboard focus', () => {
    const body = html.slice(0, html.indexOf('<script src="/tools/tool-kit.js'));
    const staticTables = [...body.matchAll(/<div class="table-wrap" style="max-height:none" role="region" aria-label="[^"]+" tabindex="0"><table>/g)];
    assert.equal(staticTables.length, 2, 'two static tables in the markup');
    assert.ok(body.includes('id="savings-20000"'));
    assert.ok(body.includes('id="expenses-3000"'));
});

test('generated FAQ: six entries in the page and in FAQPage structured data, with the answers matching the engine', async () => {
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
    assert.ok(entries[0][1].includes('3.3 months'));
    assert.ok(entries[1][1].includes('$24,000'));
});

test('generator reproduces the committed page and its markers exist', async () => {
    const { generateHtml } = await generator;
    for (const name of ['table', 'faq']) {
        assert.ok(html.includes(`<!--emergency:${name}-->`));
        assert.ok(html.includes(`<!--/emergency:${name}-->`));
    }
    assert.equal(generateHtml(html), html);
});

test('metadata and links: title, description length, canonical, and only production absolute URLs', () => {
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.equal(title, 'Emergency Fund Calculator: How Long Will Savings Last? - Holdings Vista');
    const description = html.match(/<meta name="description" content="([^"]*)">/)[1];
    assert.ok(description.length >= 50 && description.length <= 160, `description length ${description.length}`);
    assert.equal(html.match(/<link rel="canonical" href="([^"]+)">/)[1], 'https://113688.xyz/en/tools/emergency-fund.html');
    assert.equal(html.match(/<meta name="p:domain_verify" content="([^"]+)">/)[1], 'ea2f5d692b91e4135af0c5d46721b63b');
    const absolute = [...html.matchAll(/https?:\/\/[^"'\s<)]+/g)].map(m => m[0]).filter(url => !url.startsWith('http://www.w3.org/') && !url.startsWith('https://schema.org'));
    assert.ok(absolute.length > 0);
    for (const url of absolute) assert.ok(url.startsWith('https://113688.xyz/'), url);
    assert.doesNotMatch(html, /sh\.113688\.xyz/);
});

test('h1 is unique, the page loads the engine and tool kit, and the registry lists the calculator', () => {
    assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1);
    assert.ok(html.includes('<script src="/en/tools/emergency-fund-engine.js?v='));
    assert.ok(html.includes('<script src="/tools/tool-kit.js?v='));
    assert.ok(html.includes('<div class="chart-host" id="chart"></div>'));
    const calculators = require('../_src/data/calculators.json');
    const entry = calculators.find(c => c.file === 'emergency-fund.html');
    assert.ok(entry, 'calculators.json entry');
    assert.equal(entry.category, 'saving');
    assert.deepEqual(entry.guides, ['emergency-fund-how-much', 'emergency-fund-months-of-expenses']);
    assert.equal(calculators.length, 19);
    const sitemap = readFileSync(require.resolve('../sitemap-en.xml'), 'utf8');
    assert.ok(sitemap.includes('<loc>https://113688.xyz/en/tools/emergency-fund.html</loc>'));
});

test('learn articles link to the calculator and the months example prefills the $56,000 case', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const dir = path.join(__dirname, '..', '_src', 'content', 'en', 'learn');
    const months = fs.readFileSync(path.join(dir, 'emergency-fund-months-of-expenses.md'), 'utf8');
    const how = fs.readFileSync(path.join(dir, 'emergency-fund-how-much.md'), 'utf8');
    assert.ok(months.includes('href: /en/tools/emergency-fund.html?savings=56000&essential=6900&optional=0&income=0&incomeMonths=0&target=6'));
    assert.ok(months.includes('relatedCalculators: [savings-goal.html, emergency-fund.html]'));
    assert.ok(months.includes('guideFor: [savings-goal.html, emergency-fund.html]'));
    assert.ok(how.includes('relatedCalculators: [savings-goal.html, emergency-fund.html]'));
    assert.ok(how.includes('guideFor: [savings-goal.html, emergency-fund.html]'));
    assert.ok(how.includes('href: /en/tools/savings-goal.html'));
    const index = readFileSync(require.resolve('../en/tools/index.html'), 'utf8');
    assert.ok(index.includes('<title>19 Free Finance Calculators:'));
    assert.ok(index.includes('<meta name="description" content="19 free calculators for'));
});
