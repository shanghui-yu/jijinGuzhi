const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { calculate, categoryMultiplier } = require('../en/tools/salary-inflation-engine.js');
const context = vm.createContext({ window: {} });
for (const file of ['cpi-u-annual.js', 'salary-inflation-data.js']) vm.runInContext(readFileSync(require.resolve('../en/tools/' + file), 'utf8'), context);
const cpi = context.window.CPI_U_ANNUAL, data = context.window.SALARY_INFLATION_DATA;
const html = readFileSync(require.resolve('../en/tools/salary-inflation.html'), 'utf8');
const generator = import('../_src/lib/gen-salary-inflation-tables.mjs');
const close = (actual, expected, tolerance = 1e-9) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('UMD browser export calculates without a DOM', () => {
    vm.runInContext(readFileSync(require.resolve('../en/tools/salary-inflation-engine.js'), 'utf8'), context);
    close(context.SalaryInflationCalc.calculate({ year: 1995, salary: 100000 }, cpi, data).pastValue, calculate({ year: 1995, salary: 100000 }, cpi, data).pastValue);
});

test('1995 and 2000 salary KPIs match independent CPI ratios and compound annual rates', () => {
    for (const year of [1995, 2000]) {
        const r = calculate({ year, salary: 100000 }, cpi, data);
        close(r.pastValue, 100000 * cpi[year] / cpi[2025]);
        close(r.todayEquivalent, 100000 * cpi[2025] / cpi[year]);
        close(r.priceMultiple, cpi[2025] / cpi[year]);
        close(r.cumulativeInflation, (cpi[2025] / cpi[year] - 1) * 100);
        close(r.annualRate, (Math.pow(cpi[2025] / cpi[year], 1 / (2025 - year)) - 1) * 100);
        assert.equal(r.income.past, data.income.annual[year]);
        assert.equal(r.income.latest, data.income.annual[2025]);
        close(r.income.multiple, data.income.annual[2025] / data.income.annual[year]);
        close(r.income.priceMultiple, r.priceMultiple);
    }
});

test('all article category changes for 2015 and 2000 agree within one percentage point', () => {
    const table = readFileSync(require.resolve('../output/article-200k/category_table.md'), 'utf8');
    const rows = [...table.matchAll(/^\| ([^|]+?) \| \+(\d+)% \(×[\d.]+\) \| \+(\d+)%/gm)];
    assert.equal(rows.length, 11);
    for (const [, label, since2015, since2000] of rows) {
        for (const [year, expected] of [[2015, Number(since2015)], [2000, Number(since2000)]]) {
            const r = calculate({ year, salary: 100000 }, cpi, data);
            const multiplier = label === 'All items (CPI-U)' ? r.priceMultiple : r.categories.find(category => category.label === label).multiplier;
            close((multiplier - 1) * 100, expected, 1);
        }
    }
});

test('uncovered categories and household income return null, with no extrapolation', () => {
    const early = calculate({ year: 1980, salary: 75000 }, cpi, data);
    assert.equal(early.income, null);
    assert.ok(early.categories.every(category => category.multiplier === null));
    const r = calculate({ year: 1995, salary: 100000 }, cpi, data);
    for (const id of ['college', 'insurance', 'daycare']) assert.equal(r.categories.find(category => category.id === id).multiplier, null);
    for (const category of data.categories) {
        assert.equal(categoryMultiplier(category, category.firstYear - 1), null);
        assert.equal(categoryMultiplier(category, category.firstYear), category.annual[2025] / category.annual[category.firstYear]);
        assert.equal(categoryMultiplier(category, 2015, 2026), null);
    }
    const available = r.categories.filter(category => category.multiplier !== null);
    assert.ok(available.every((category, i) => i === 0 || available[i - 1].multiplier >= category.multiplier));
});

test('readable validation errors cover invalid years, salaries and missing CPI', () => {
    for (const year of [1949, 2025, 1995.5, NaN, Infinity, '1995', undefined]) assert.throws(() => calculate({ year, salary: 100000 }, cpi, data), /whole year from 1950 to 2024/);
    for (const salary of [-1, NaN, Infinity, '100000', null, undefined]) assert.throws(() => calculate({ year: 1995, salary }, cpi, data), /finite annual salary/);
    assert.throws(() => calculate({ year: 1995, salary: Number.MAX_VALUE }, cpi, data), /too large/);
    assert.throws(() => calculate({ year: 1995, salary: 100000 }, {}, data), /CPI data is unavailable/);
    assert.equal(calculate({ year: 1950, salary: 0 }, cpi, data).pastValue, 0);
    assert.ok(Number.isFinite(calculate({ year: 2024, salary: 100000 }, cpi, data).todayEquivalent));
});

test('all generated salary and category table cells match engine output', async () => {
    const { years, salaryRows, categoryRows, money, multiple, renderSection, renderMethod, generateHtml } = await generator;
    assert.deepEqual(years, [...Array.from({ length: 15 }, (_, i) => 1950 + i * 5), 2024]);
    for (const row of salaryRows()) {
        const result = calculate({ year: row.year, salary: 100000 }, cpi, data);
        const match = html.match(new RegExp(`<tr id="salary-${row.year}">([\\s\\S]*?)</tr>`));
        assert.ok(match, `Missing salary-${row.year}`);
        const actual = [...match[1].matchAll(/<td>(\$[\d,]+)<\/td>/g)].map(cell => cell[1]);
        assert.deepEqual(actual, [money(result.pastValue), money(result.todayEquivalent)]);
        close(row.pastValue, result.pastValue);
    }
    for (const row of categoryRows()) {
        const category = data.categories.find(category => category.id === row.id);
        const expected = [1995, 2000, 2010].map(year => categoryMultiplier(category, year));
        assert.deepEqual(row.cells, expected);
        const cells = expected.map(value => `<td>${value === null ? `No data before ${category.firstYear}` : multiple(value)}</td>`).join('');
        assert.ok(html.includes(`<tr id="category-${row.id}"><th scope="row">${row.label}</th>${cells}</tr>`));
    }
    assert.ok(html.includes(renderSection()));
    assert.ok(html.includes(renderMethod()));
    assert.equal(generateHtml(html), html);
});

test('data generator reproduces the saved data including complete years and 2025 exceptions', async () => {
    const { generateData, renderData } = await import('../_src/lib/gen-salary-inflation-data.mjs');
    const regenerated = await generateData();
    assert.equal(readFileSync(require.resolve('../en/tools/salary-inflation-data.js'), 'utf8'), renderData(regenerated));
    assert.equal(regenerated.categories.length, 10);
    const annualApi = JSON.parse(readFileSync(require.resolve('../output/article-200k/bls/bls_api_annual.json'), 'utf8'));
    for (const category of regenerated.categories) {
        const keys = Object.keys(category.annual).map(Number);
        assert.deepEqual(keys, Array.from({ length: 2025 - category.firstYear + 1 }, (_, i) => category.firstYear + i));
        if (annualApi[category.seriesId]) assert.deepEqual(category.annual, annualApi[category.seriesId]);
    }
    assert.equal(regenerated.categories.find(category => category.id === 'insurance').months2025, 10);
    for (const id of ['daycare', 'college']) assert.equal(regenerated.categories.find(category => category.id === id).months2025, 11);
});

test('quick answer links, metadata and four FAQ answers survive the build in JSON-LD', async () => {
    const { quickAnswers, doublingYear, faqEntries, title, description } = await generator;
    assert.equal(doublingYear, 1997);
    assert.ok(cpi[2025] / cpi[doublingYear] >= 2 && cpi[2025] / cpi[doublingYear + 1] < 2);
    for (const answer of quickAnswers()) {
        assert.ok(html.includes(answer.text));
        assert.ok(html.includes(answer.href.replaceAll('&', '&amp;')));
        const params = new URL(answer.href, 'https://example.com').searchParams;
        assert.ok(Number.isInteger(Number(params.get('year'))));
        assert.equal(params.get('salary'), '100000');
    }
    assert.ok(html.includes(`<title>${title}</title>`));
    assert.ok(html.includes(`<meta name="description" content="${description}">`));
    assert.ok(description.length <= 155);
    assert.match(html, /<h1 id="tool-title">Salary Inflation <span>Calculator<\/span><\/h1>/);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const faq = schema['@graph'].find(node => node['@type'] === 'FAQPage').mainEntity;
    assert.equal(faq.length, 4);
    for (const [question, answer] of faqEntries()) assert.equal(faq.find(entry => entry.name === question).acceptedAnswer.text, answer);
    assert.equal(schema['@graph'].find(node => node['@type'] === 'WebApplication').description, description);
});

test('build registers the new calculator in saving navigation, index, sitemap and article related tools', () => {
    const calculators = JSON.parse(readFileSync(require.resolve('../_src/data/calculators.json'), 'utf8'));
    assert.equal(calculators.find(c => c.file === 'salary-inflation.html').category, 'saving');
    for (const file of ['../en/tools/index.html', '../en/tools/inflation.html', '../en/learn/is-200k-the-new-100k.html', '../sitemap-en.xml']) {
        assert.ok(readFileSync(require.resolve(file), 'utf8').includes('/en/tools/salary-inflation.html'), file);
    }
    assert.match(html, /id="result-canvas" width="1080" height="1350"/);
});

test('page scripts restore share inputs, handle errors, copy the current link and draw both result-image states', async () => {
    // Exercise the actual page and ToolKit scripts without a browser; canvas records draw calls.
    const nodes = new Map(), draws = [], downloads = [], copied = [];
    const node = id => {
        if (!nodes.has(id)) nodes.set(id, { textContent: '', innerHTML: '', hidden: false, disabled: false, dataset: {}, events: {},
            style: { setProperty() {} }, addEventListener(name, fn) { this.events[name] = fn; } });
        return nodes.get(id);
    };
    const form = node('calc');
    form.elements = [{ name: 'year', type: 'number', value: '1995' }, { name: 'salary', type: 'number', value: '100000' }];
    form.querySelectorAll = () => [];
    const canvas = node('result-canvas');
    canvas.getContext = () => ({ fillText: (...args) => draws.push(args), fillRect() {} });
    canvas.toBlob = callback => callback({ type: 'image/png' });
    const location = { pathname: '/en/tools/salary-inflation.html', search: '?year=1980&salary=75000' };
    const setUrl = value => { const url = new URL(value, 'https://113688.xyz'); Object.assign(location, { href: url.href, search: url.search }); };
    setUrl(location.pathname + location.search);
    class PageURL extends URL {
        static createObjectURL(blob) { assert.equal(blob.type, 'image/png'); return 'blob:result-image'; }
        static revokeObjectURL() {}
    }
    const document = {
        documentElement: { lang: 'en' }, body: { appendChild() {} }, fonts: { ready: Promise.resolve() },
        getElementById: node,
        createElement: () => ({ click() { downloads.push({ href: this.href, filename: this.download }); }, remove() {} })
    };
    const page = vm.createContext({ document, location, URL: PageURL, URLSearchParams,
        history: { replaceState: (_, __, url) => setUrl(url) },
        navigator: { clipboard: { writeText: async text => copied.push(text) } },
        matchMedia: () => ({ matches: true }), getComputedStyle: () => ({ fontFamily: 'Sora, sans-serif' }),
        requestAnimationFrame: callback => callback(), setTimeout: callback => callback()
    });
    page.window = page;
    for (const file of ['../tools/tool-kit.js', '../en/tools/cpi-u-annual.js', '../en/tools/salary-inflation-data.js', '../en/tools/salary-inflation-engine.js']) {
        vm.runInContext(readFileSync(require.resolve(file), 'utf8'), page);
    }
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    assert.equal(inline.length, 1);
    vm.runInContext(inline[0][1], page);
    assert.equal(node('past-value').textContent, '$19,196');
    assert.equal(node('today-value').textContent, '$293,031');
    assert.match(node('income-values').textContent, /No median household income data before 1995/);
    assert.match(node('missing-categories').innerHTML, /no data before 1990/);
    await node('copy-link').events.click();
    assert.equal(copied[0], 'https://113688.xyz/en/tools/salary-inflation.html?year=1980&salary=75000');
    await node('download-result').events.click();
    assert.equal(downloads[0].filename, 'salary-inflation-1980-75000.png');
    assert.ok(draws.some(draw => draw[0] === '$19,196'));
    assert.ok(draws.some(draw => draw[0].startsWith('No category data for this year')));
    assert.ok(draws.some(draw => draw[0] === '113688.xyz/en/tools/salary-inflation.html'));
    form.elements[0].value = '1949';
    form.events.input();
    assert.equal(node('salary-output').hidden, true);
    assert.equal(node('download-result').disabled, true);
    assert.match(node('form-error').textContent, /1950 to 2024/);
    form.elements[0].value = '2000';
    form.events.input();
    assert.equal(node('salary-output').hidden, false);
    assert.equal(node('form-error').textContent, '');
    assert.match(location.href, /year=2000&salary=75000/);
    draws.length = 0;
    await node('download-result').events.click();
    const result = calculate({ year: 2000, salary: 75000 }, cpi, data);
    for (const category of result.categories.slice(0, 4)) assert.ok(draws.some(draw => draw[0] === category.label));
    assert.equal(downloads[1].filename, 'salary-inflation-2000-75000.png');
    assert.ok(draws.every(([, x, y]) => x >= 0 && x < 1080 && y >= 0 && y < 1350));
});
