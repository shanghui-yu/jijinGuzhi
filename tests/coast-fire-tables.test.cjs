const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const html = readFileSync(require.resolve('../en/tools/coast-fire.html'), 'utf8');
const generator = import('../_src/lib/gen-coast-fire-tables.mjs');

test('age 30 coast number matches $1,000,000 / 1.05^35 rounded to a whole dollar', async () => {
    const { coastNumber, coastRows, money } = await generator;
    const expected = Math.round(1000000 / Math.pow(1.05, 35));
    assert.equal(Math.round(coastNumber(30)), expected);
    assert.equal(coastRows().find(row => row.age === 30).cells[0], expected);
    assert.ok(html.includes(`<tr id="coast-age-30"><th scope="row">30</th><td>${money(expected)}</td>`));
});

test('all 49 table cells match independent calculations and the generated page', async () => {
    const { ages, fireNumbers, realReturns, coastRows, sensitivityRows } = await generator;
    assert.deepEqual(ages, [25, 30, 35, 40, 45, 50, 55]);
    assert.deepEqual(fireNumbers, [1000000, 1500000, 2000000]);
    assert.deepEqual(realReturns, [0.04, 0.05, 0.06, 0.07]);
    for (const rate of [4, 5, 6, 7]) assert.ok(html.includes(`<th scope="col">${rate}% real return</th>`));
    for (const [rows, targets, rates, prefix] of [
        [coastRows(), fireNumbers, [0.05, 0.05, 0.05], 'coast-age'],
        [sensitivityRows(), [1000000, 1000000, 1000000, 1000000], realReturns, 'coast-return-age']
    ]) {
        assert.deepEqual(rows.map(row => row.age), ages);
        for (const { age, cells } of rows) {
            const expected = targets.map((target, i) => Math.round(target / Math.pow(1 + rates[i], 65 - age)));
            assert.deepEqual(cells, expected);
            const row = html.match(new RegExp(`<tr id="${prefix}-${age}">([\\s\\S]*?)</tr>`));
            assert.ok(row, `Missing ${prefix}-${age}`);
            const actual = [...row[1].matchAll(/<td>\$([\d,]+)<\/td>/g)].map(match => Number(match[1].replaceAll(',', '')));
            assert.deepEqual(actual, expected);
        }
    }
});

test('static markers, sections, and accessible 40-point SVG are reproducible', async () => {
    const { generateHtml, renderSection, chartData } = await generator;
    for (const name of ['table', 'faq']) {
        assert.ok(html.includes(`<!--coast-fire:${name}-->`));
        assert.ok(html.includes(`<!--/coast-fire:${name}-->`));
    }
    assert.ok(html.indexOf('id="how-title"') < html.indexOf('<!--coast-fire:table-->'));
    assert.ok(html.indexOf('<!--/coast-fire:table-->') < html.indexOf('id="faq-title"'));
    assert.deepEqual([...html.matchAll(/class="section-no">(\d+)</g)].map(match => match[1]), ['01', '02', '03']);
    assert.ok(html.includes(renderSection()));
    assert.equal(generateHtml(html), html);
    const svg = html.match(/<svg id="coast-fire-chart"[\s\S]*?<\/svg>/)[0];
    assert.match(svg, /viewBox="0 0 600 380" width="100%"/);
    assert.match(svg, /role="img" aria-labelledby="coast-chart-title coast-chart-desc" aria-describedby="coast-chart-caption"/);
    assert.match(svg, /<title id="coast-chart-title">/);
    assert.match(svg, /<desc id="coast-chart-desc">/);
    assert.match(html, /<figcaption id="coast-chart-caption">/);
    assert.match(svg, /stroke="#d19a4f"/);
    assert.match(svg, /fill="#17664b"/);
    assert.doesNotMatch(svg, /<script|\bon\w+=/);
    assert.equal(svg.match(/<polyline points="([^"]+)"/)[1].split(' ').length, 40);
    assert.deepEqual(chartData().map(point => point.age), Array.from({ length: 40 }, (_, i) => 25 + i));
    for (const { age, value } of chartData()) assert.equal(value, 1000000 / Math.pow(1.05, 65 - age));
});

test('quick answers prefill all seven inputs with the matching no-contribution scenario', async () => {
    const { quickAnswers, money } = await generator;
    const answers = quickAnswers();
    assert.equal(answers.length, 3);
    for (const [i, [age, target]] of [[30, 1000000], [40, 1000000], [35, 1500000]].entries()) {
        const { text, href } = answers[i];
        const value = target / Math.pow(1.05, 65 - age);
        assert.ok(text.includes(money(value)));
        assert.ok(html.includes(`href="${href.replaceAll('&', '&amp;')}"`));
        const url = new URL(href, 'https://example.com/en/tools/coast-fire.html');
        assert.equal(url.hash, '#calc');
        assert.deepEqual(Object.fromEntries(url.searchParams), { age: String(age), retire: '65', spending: String(target * 0.04), wr: '4', assets: String(value), savings: '0', rate: '5' });
    }
});

test('metadata and both generated FAQ answers survive the build in JSON-LD', async () => {
    const { faqEntries, title, description } = await generator;
    assert.ok(html.includes(`<title>${title.replaceAll('&', '&amp;')}</title>`));
    assert.ok(html.includes(`<meta name="description" content="${description}">`));
    assert.ok(description.includes('$' + Math.round(1000000 / Math.pow(1.05, 35)).toLocaleString('en-US')));
    assert.match(html, /<h1 id="tool-title">Coast FIRE <span>Calculator &amp; Chart<\/span><\/h1>/);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const faq = schema['@graph'].find(node => node['@type'] === 'FAQPage').mainEntity;
    assert.equal(faq.length, 6);
    for (const [question, answer] of faqEntries()) {
        assert.ok(html.includes(`<details><summary>${question}</summary><p>${answer}</p></details>`));
        assert.equal(faq.find(entry => entry.name === question).acceptedAnswer.text, answer);
    }
    assert.equal(schema['@graph'].find(node => node['@type'] === 'WebApplication').description, description);
});
