const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const html = readFileSync(require.resolve('../en/tools/return.html'), 'utf8');

test('quick answer and existing CAGR table match the actual page calculation', () => {
    const elements = new Map();
    const bindings = new Map();
    const document = { getElementById(id) {
        if (!elements.has(id)) elements.set(id, { id });
        return elements.get(id);
    } };
    const ToolKit = {
        bind: (form, compute) => bindings.set(form.id, compute),
        countTo: (element, value) => { element.textContent = value; },
        profitClass: () => '',
        pct: value => value.toFixed(2) + '%'
    };
    const script = html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
    vm.runInNewContext(script, { window: { ToolKit }, document });
    const quick = html.match(/<section[^>]*aria-labelledby="quick-answer-title"[\s\S]*?<\/section>/)[0];
    const url = new URL(quick.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&'), 'https://113688.xyz/en/tools/return.html');
    const inputs = Object.fromEntries([...url.searchParams].map(([key, value]) => [key, Number(value)]));
    assert.deepEqual(inputs, { buy: 10000, sell: 15000, days: 1825 });
    assert.equal(url.hash, '#calc-annual');
    bindings.get('calc-annual')(inputs);
    const cagr = elements.get('k-cagr').textContent;
    assert.equal(cagr, '8.45%');
    assert.ok(quick.includes(`<strong>${cagr} per year</strong>`));
    assert.match(quick, /1,825 holding days/);
    assert.match(quick, /no additional deposits or withdrawals/);
    const row = html.match(/<tr><th scope="row">\+50%<\/th>([\s\S]*?)<\/tr>/)[1];
    const cells = [...row.matchAll(/<td>([^<]+)<\/td>/g)].map(match => match[1]);
    assert.equal(cells[1], cagr);
    assert.equal((html.match(/id="cagr-table"/g) || []).length, 1);
});

test('annualized return metadata and both FAQ topics agree with structured data', async () => {
    const { faqQuestions } = await import('../_src/templates/shared.mjs');
    const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
    const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
    assert.ok(description.length >= 50 && description.length <= 160);
    for (const text of [html.match(/<title>([^<]+)<\/title>/)[1], html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1].replace(/<[^>]+>/g, ''), description]) {
        assert.ok(text.includes('Annualized Return Calculator'));
        assert.ok(text.includes('CAGR'));
    }
    const visible = faqQuestions(html);
    assert.deepEqual(graph.find(node => node['@type'] === 'FAQPage').mainEntity, visible);
    assert.ok(visible.some(entry => entry.name === 'Is annualized return the same as CAGR?'));
    assert.ok(visible.some(entry => entry.name === 'What is the difference between average return and annualized return?'));
    assert.equal(graph.find(node => node['@type'] === 'WebApplication').description, description);
    for (const attribute of ['property="og:description"', 'name="twitter:description"']) assert.ok(html.includes(`<meta ${attribute} content="${description}">`));
});
