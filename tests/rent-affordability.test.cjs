const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const engine = require('../en/tools/rent-affordability-engine.js');
const { rentFromIncome, incomeFromRent, HOURS_PER_YEAR } = engine;
const html = readFileSync(require.resolve('../en/tools/rent-affordability.html'), 'utf8');
const generator = import('../_src/lib/gen-rent-tables.mjs');

// Independent formatting and arithmetic, not shared with the engine or the generator.
const wholeDollars = value => '$' + String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const cents = value => '$' + value.toFixed(2);
const near = (actual, expected, tolerance = 1e-6) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('UMD browser export works without a DOM', () => {
    const context = vm.createContext({});
    vm.runInContext(readFileSync(require.resolve('../en/tools/rent-affordability-engine.js'), 'utf8'), context);
    assert.equal(typeof context.RentAffordabilityCalc.rentFromIncome, 'function');
    assert.equal(context.RentAffordabilityCalc.rentFromIncome({ income: 75000 }).rent30, 1875);
});

test('income mode: $75,000 a year gives a 30% rent of $1,875 and the 25% and 35% range', () => {
    const r = rentFromIncome({ income: 75000 });
    near(r.monthlyIncome, 6250);
    near(r.rent30, 1875);
    near(r.rent25, 1562.5);
    near(r.rent35, 2187.5);
    near(r.rent40Rule, 1875);
    near(r.hourlyIncome, 75000 / 2080);
    assert.equal(r.housingDebtRatio, null);
    assert.equal(r.debtWarning, false);
});

test('hourly and monthly inputs convert with 2,080 hours and 12 months', () => {
    assert.equal(HOURS_PER_YEAR, 2080);
    near(rentFromIncome({ income: 40, period: 'hour' }).annualIncome, 83200);
    near(rentFromIncome({ income: 6000, period: 'month' }).annualIncome, 72000);
    near(rentFromIncome({ income: 40, period: 'hour' }).rent30, 2080);
    near(rentFromIncome({ income: 6000, period: 'month' }).rent30, 1800);
});

test('debt check: 43% exactly is not flagged, just above is flagged, blank or zero debts show no check', () => {
    const income = 120000;                       // $10,000 gross a month, so rent at 30% is $3,000
    const atLimit = rentFromIncome({ income, debts: 1300 });
    near(atLimit.housingDebtRatio, 0.43);
    assert.equal(atLimit.debtWarning, false);
    const above = rentFromIncome({ income, debts: 1300.01 });
    assert.equal(above.debtWarning, true);
    const high = rentFromIncome({ income: 75000, debts: 1500 });
    near(high.housingDebtRatio, 0.54);
    assert.equal(high.debtWarning, true);
    assert.equal(rentFromIncome({ income, debts: 0 }).housingDebtRatio, null);
    assert.equal(rentFromIncome({ income, debts: null }).housingDebtRatio, null);
    assert.equal(rentFromIncome({ income }).debts, 0);
});

test('rent mode: $2,000 a month needs $80,000 a year under both rules, or $38.46 an hour', () => {
    const r = incomeFromRent({ rent: 2000 });
    near(r.annualIncome40, 80000);
    near(r.annualIncome30, 80000);
    near(r.monthlyIncome, 80000 / 12);
    near(r.hourlyIncome, 80000 / 2080);
    assert.equal(wholeDollars(r.annualIncome40), '$80,000');
    assert.equal(cents(r.hourlyIncome), '$38.46');
});

test('the 40x rule and the 30% rule give the same income for any rent', () => {
    for (const rent of [1, 999.99, 1234.56, 2000, 4500.25, 12345]) {
        const r = incomeFromRent({ rent });
        near(r.annualIncome40, rent * 40, 1e-6);
        near(r.annualIncome30, r.annualIncome40, 1e-6);
    }
});

test('income mode: the 30% rent is the 40x-rule maximum rent for every income', () => {
    for (const income of [30000, 52000, 99999, 210000]) {
        const r = rentFromIncome({ income });
        near(r.rent30, r.rent40Rule, 1e-6);
        near(r.rent30 / (r.monthlyIncome), 0.3, 1e-12);
    }
});

test('invalid inputs produce readable errors', () => {
    const incomeCases = [0, -1, NaN, Infinity, '75000'];
    for (const income of incomeCases) assert.throws(() => rentFromIncome({ income }), /Gross income must be a finite number greater than 0/, `income=${income}`);
    assert.throws(() => rentFromIncome({ income: 75000, period: 'week' }), /Income period must be year, month, or hour/);
    for (const debts of [-1, NaN, Infinity]) assert.throws(() => rentFromIncome({ income: 75000, debts }), /Monthly debt payments must be a finite number at least 0/, `debts=${debts}`);
    for (const rent of [0, -500, NaN, Infinity, undefined]) assert.throws(() => incomeFromRent({ rent }), /Monthly rent must be a finite number greater than 0/, `rent=${rent}`);
    assert.throws(() => rentFromIncome(), /Gross income/);
    assert.throws(() => incomeFromRent(), /Monthly rent/);
});

test('smallest valid values are accepted', () => {
    near(rentFromIncome({ income: 0.01 }).rent30, 0.01 * 0.3 / 12, 1e-12);
    near(incomeFromRent({ rent: 0.01 }).annualIncome40, 0.4, 1e-12);
});

test('static income table: all 72 cells match independent arithmetic and the page', async () => {
    const { incomes } = await generator;
    assert.deepEqual(incomes, [30000, 40000, 50000, 60000, 70000, 75000, 80000, 90000, 100000, 120000, 150000, 200000]);
    for (const annual of incomes) {
        const row = html.match(new RegExp(`<tr id="income-${annual}">([\\s\\S]*?)</tr>`));
        assert.ok(row, `missing income-${annual}`);
        const cells = [...row[1].matchAll(/<(?:th|td)[^>]*>([^<]*)<\/(?:th|td)>/g)].map(m => m[1]);
        assert.deepEqual(cells, [
            wholeDollars(annual),
            wholeDollars(annual / 12),
            wholeDollars(annual * 0.25 / 12),
            wholeDollars(annual * 0.30 / 12),
            wholeDollars(annual * 0.35 / 12),
            cents(annual / 2080)
        ], `income-${annual}`);
    }
});

test('static rent table: all 27 cells match independent arithmetic and the page', async () => {
    const { rents } = await generator;
    assert.deepEqual(rents, [1000, 1200, 1500, 1800, 2000, 2500, 3000, 3500, 4000]);
    for (const rent of rents) {
        const row = html.match(new RegExp(`<tr id="rent-${rent}">([\\s\\S]*?)</tr>`));
        assert.ok(row, `missing rent-${rent}`);
        const cells = [...row[1].matchAll(/<(?:th|td)[^>]*>([^<]*)<\/(?:th|td)>/g)].map(m => m[1]);
        assert.deepEqual(cells, [wholeDollars(rent), wholeDollars(rent * 40), cents(rent * 40 / 2080)], `rent-${rent}`);
    }
});

test('quick answers use the table figures and link to a prefilled calculator', async () => {
    const { quickAnswers } = await generator;
    const answers = quickAnswers();
    assert.equal(answers.length, 4);
    assert.equal(answers[0].text, 'At $50,000 a year, the 30% rule gives $1,250 a month in rent. A conservative 25% gives $1,042.');
    assert.equal(answers[1].text, 'At $75,000 a year, the 30% rule gives $1,875 a month in rent.');
    assert.equal(answers[2].text, 'At $100,000 a year, the 30% rule gives $2,500 a month in rent.');
    assert.equal(answers[3].text, 'A $2,000 monthly rent needs $80,000 a year in gross income under the 40x rule, or about $38.46 an hour.');
    assert.ok(html.includes(`<tr id="income-50000"><th scope="row">$50,000</th><td>$4,167</td><td>$1,042</td><td>$1,250</td>`));
    assert.ok(html.includes(`<tr id="rent-2000"><th scope="row">$2,000</th><td>$80,000</td><td>$38.46</td></tr>`));
    const base = 'https://113688.xyz/en/tools/rent-affordability.html';
    for (const { href, text } of answers) {
        assert.ok(html.includes(`<a href="${href.replaceAll('&', '&amp;')}" rel="nofollow">${text}</a>`), text);
        const url = new URL(href, base);
        assert.equal(url.hash, '#calc');
        assert.ok(html.includes('<form class="tool-form" id="calc"'));
    }
    assert.deepEqual(Object.fromEntries(new URL(answers[1].href, base).searchParams), { mode: 'income', income: '75000', period: 'year' });
    assert.deepEqual(Object.fromEntries(new URL(answers[3].href, base).searchParams), { mode: 'rent', rent: '2000' });
});

test('tables are static HTML before any script runs, with a region label and keyboard focus', () => {
    const body = html.slice(0, html.indexOf('<script src="/tools/tool-kit.js'));
    const staticTables = [...body.matchAll(/<div class="table-wrap" style="max-height:none" role="region" aria-label="[^"]+" tabindex="0"><table>/g)];
    assert.equal(staticTables.length, 2, 'two static tables in the markup');
    assert.ok(body.includes('id="income-75000"'));
    assert.ok(body.includes('id="rent-2000"'));
});

test('generated FAQ: six entries in the page and in FAQPage structured data', async () => {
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
    assert.ok(entries[0][1].includes('$1,875'));
    assert.ok(entries[2][1].includes('$80,000'));
});

test('generator reproduces the committed page and its markers exist', async () => {
    const { generateHtml } = await generator;
    for (const name of ['table', 'faq']) {
        assert.ok(html.includes(`<!--rent:${name}-->`));
        assert.ok(html.includes(`<!--/rent:${name}-->`));
    }
    assert.equal(generateHtml(html), html);
});

test('metadata and links: title, description, canonical, and only production absolute URLs', () => {
    const title = html.match(/<title>([^<]*)<\/title>/)[1];
    assert.equal(title, 'How Much Rent Can I Afford? Rent Calculator (30% Rule) - Holdings Vista');
    const description = html.match(/<meta name="description" content="([^"]*)">/)[1];
    assert.ok(description.length >= 50 && description.length <= 160, `description length ${description.length}`);
    assert.equal(html.match(/<link rel="canonical" href="([^"]+)">/)[1], 'https://113688.xyz/en/tools/rent-affordability.html');
    assert.equal(html.match(/<meta name="p:domain_verify" content="([^"]+)">/)[1], 'ea2f5d692b91e4135af0c5d46721b63b');
    const absolute = [...html.matchAll(/https?:\/\/[^"'\s<)]+/g)].map(m => m[0]).filter(url => !url.startsWith('http://www.w3.org/') && !url.startsWith('https://schema.org'));
    assert.ok(absolute.length > 0);
    for (const url of absolute) assert.ok(url.startsWith('https://113688.xyz/'), url);
    assert.doesNotMatch(html, /sh\.113688\.xyz/);
});

test('h1 is unique, the page loads the engine and tool kit, and the registry lists the calculator', () => {
    assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1);
    assert.ok(html.includes('<script src="/en/tools/rent-affordability-engine.js?v='));
    const calculators = require('../_src/data/calculators.json');
    const entry = calculators.find(c => c.file === 'rent-affordability.html');
    assert.ok(entry, 'calculators.json entry');
    assert.equal(entry.category, 'loans');
    assert.deepEqual(entry.guides, []);
    const sitemap = readFileSync(require.resolve('../sitemap-en.xml'), 'utf8');
    assert.ok(sitemap.includes('<loc>https://113688.xyz/en/tools/rent-affordability.html</loc>'));
});
