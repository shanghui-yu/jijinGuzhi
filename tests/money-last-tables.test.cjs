const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { calculate } = require('../en/tools/money-last-engine.js');
const html = readFileSync(require.resolve('../en/tools/money-last.html'), 'utf8');
const article = readFileSync(require.resolve('../_src/content/en/learn/how-long-500k-lasts.md'), 'utf8');
const generator = import('../_src/lib/gen-money-last-tables.mjs');

test('all 16 static duration cells match the engine with the actual form defaults', async () => {
    const { defaults, balances, withdrawals, tableRows } = await generator;
    const inputs = Object.fromEntries([...html.matchAll(/<input name="([^"]+)"[^>]*value="([^"]+)"/g)].map(([, key, value]) => [key, Number(value)]));
    assert.deepEqual(defaults, inputs);
    assert.deepEqual(balances, [250000, 500000, 750000, 1000000]);
    assert.deepEqual(withdrawals, [30000, 40000, 50000, 60000]);
    for (const { balance, cells } of tableRows()) {
        const row = html.match(new RegExp(`<tr id="money-last-balance-${balance}">([\\s\\S]*?)</tr>`));
        assert.ok(row, `Missing balance ${balance}`);
        const actual = [...row[1].matchAll(/<td>([^<]+)<\/td>/g)].map(match => match[1]);
        const expected = withdrawals.map(withdraw => {
            const { lasts } = calculate({ ...inputs, balance, withdraw });
            return lasts === null ? '100+ years' : lasts.toFixed(1) + ' years';
        });
        assert.deepEqual(cells, expected);
        assert.deepEqual(actual, expected);
    }
    assert.equal(calculate({ ...inputs, balance: 1000000, withdraw: 30000 }).lasts, null);
    assert.match(html, /“100\+ years” means no uncovered withdrawal within the 100-year simulation/);
});

test('quick answer reproduces its linked scenario and generated content is idempotent', async () => {
    const { generateHtml, renderQuickAnswer, renderTable, defaults } = await generator;
    assert.equal(generateHtml(html), html);
    assert.ok(html.includes(renderQuickAnswer()));
    assert.ok(html.includes(renderTable()));
    assert.ok(html.indexOf('<!--money-last:quick-answer-->') < html.indexOf('id="calc"'));
    const quick = html.match(/<section[^>]*aria-labelledby="quick-answer-title"[\s\S]*?<\/section>/)[0];
    const url = new URL(quick.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&'), 'https://113688.xyz/en/tools/money-last.html');
    const inputs = Object.fromEntries([...url.searchParams].map(([key, value]) => [key, Number(value)]));
    assert.deepEqual(inputs, defaults);
    assert.equal(url.hash, '#calc');
    assert.ok(quick.includes(calculate(inputs).lasts.toFixed(1) + ' years'));
    assert.match(quick, /no Social Security or other income/);
});

test('$500K article table, lead, total, and target amounts agree with the engine', () => {
    const table = article.match(/<table aria-describedby="scenarios-assumptions">[\s\S]*?<\/table>/)[0];
    const links = [...table.matchAll(/href="([^"]+)">([\d.]+) years<\/a>/g)];
    assert.equal(links.length, 10);
    const withdrawals = [20000, 25000, 30000, 40000, 50000];
    for (const [index, [, href, years]] of links.entries()) {
        const url = new URL(href.replaceAll('&amp;', '&'), 'https://113688.xyz');
        const inputs = Object.fromEntries([...url.searchParams].map(([key, value]) => [key, Number(value)]));
        assert.deepEqual(inputs, { balance: 500000, withdraw: withdrawals[Math.floor(index / 2)], infl: 2.5, rate: index % 2 ? 6 : 4, target: 30 });
        assert.equal(calculate(inputs).lasts.toFixed(1), years);
    }
    const lead = article.match(/<p class="article-lead">([^<]+)<\/p>/)[1];
    for (const rate of [6, 4]) {
        const result = calculate({ balance: 500000, withdraw: 30000, infl: 2.5, rate, target: 30 });
        assert.ok(lead.includes(result.lasts.toFixed(1) + ' years'));
        assert.ok(article.includes(result.maxSpending.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })));
        if (rate === 6) assert.ok(article.includes(result.total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })));
    }
    assert.match(article, /date: "2026-10-03"/);
    assert.match(article, /updated: "2026-10-22"/);
    assert.match(article, /href="#canada"/);
});

test('money-last visible FAQ, JSON-LD, and social descriptions stay in sync', async () => {
    const { faqQuestions } = await import('../_src/templates/shared.mjs');
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
    const visible = faqQuestions(html);
    assert.deepEqual(graph.find(node => node['@type'] === 'FAQPage').mainEntity, visible);
    assert.equal(visible.length, 7);
    for (const topic of [/inflation/i, /systematic withdrawals/i, /Social Security/]) assert.ok(visible.some(entry => topic.test(entry.name)));
    const socialSecurity = visible.find(entry => /with Social Security/.test(entry.name)).acceptedAnswer.text;
    const result = calculate({ balance: 300000, withdraw: 36000, infl: 2.5, rate: 4, target: 30, oth: 16800, othstart: 1 });
    assert.ok(socialSecurity.includes(result.lasts.toFixed(1) + ' years'));
    assert.ok(socialSecurity.includes('$' + result.yearly[0].withdrawal.toLocaleString('en-US')));
    const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(description.length >= 50 && description.length <= 160);
    assert.equal(graph.find(node => node['@type'] === 'WebApplication').description, description);
    for (const attribute of ['property="og:description"', 'name="twitter:description"']) assert.ok(html.includes(`<meta ${attribute} content="${description}">`));
});
