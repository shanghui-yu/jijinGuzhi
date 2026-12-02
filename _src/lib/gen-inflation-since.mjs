import { readFile, writeFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const dataUrl = new URL('../../en/tools/cpi-u-annual.js', import.meta.url);
const pageUrl = new URL('../../en/tools/inflation.html', import.meta.url);
const context = { window: {} };
runInNewContext(await readFile(dataUrl, 'utf8'), context);
const cpi = context.window.CPI_U_ANNUAL;
if ((100 * cpi[2025] / cpi[2008]).toFixed(2) !== '149.53') {
    throw new Error('Stop: $100 in 2008 must equal $149.53 in 2025.');
}

const latest = Math.max(...Object.keys(cpi).map(Number));
const money = value => '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const stats = year => {
    const ratio = cpi[latest] / cpi[year];
    return { cumulative: ((ratio - 1) * 100).toFixed(1), value: money(100 * ratio), annual: ((ratio ** (1 / (latest - year)) - 1) * 100).toFixed(1) };
};
const quickYears = [2000, 2004, 2008, 2010, 2015, 2020];
const quick = quickYears.map(year => {
    const { cumulative, value } = stats(year);
    return `            <li>Inflation since ${year}: ${cumulative}% ($100 → ${value})</li>`;
}).join('\n');
const rows = [];
for (let year = latest - 1; year >= 1950; year--) {
    const { cumulative, value, annual } = stats(year);
    rows.push(`                    <tr id="since-${year}"><td><a href="?amt=100&amp;from=${year}&amp;to=${latest}#historical-calc" rel="nofollow">${year}</a></td><td>${cumulative}%</td><td>${value}</td><td>${annual}%</td></tr>`);
}
const section = `    <section class="guide-section" aria-labelledby="since-year">
        <!-- After BLS publishes a new full year, update en/tools/cpi-u-annual.js, run node _src/lib/gen-inflation-since.mjs, then node _src/build.mjs. -->
        <h2 id='since-year'>Cumulative inflation since each year (to ${latest})</h2>
        <p>These comparisons use U.S. CPI-U annual averages from the <a href="https://www.bls.gov/cpi/" rel="noopener">Bureau of Labor Statistics</a>, the same data the calculator above uses. ${latest} is the latest full year in the dataset. Select a starting year to load its $100 comparison in the historical calculator.</p>
        <h3>Quick answers</h3>
        <ul>
${quick}
        </ul>
        <details class="table-card" open><summary>Inflation since each year, 1950–${latest - 1}</summary>
            <div class="table-wrap" role="region" aria-label="Cumulative inflation by starting year" tabindex="0"><table>
                <thead><tr><th scope="col">Year</th><th scope="col">Cumulative inflation to ${latest} (%)</th><th scope="col">$100 then = in ${latest} dollars</th><th scope="col">Average annual inflation (%)</th></tr></thead>
                <tbody>
${rows.join('\n')}
                </tbody>
            </table></div>
        </details>
    </section>`;
const faq = [
    [2000, 'How much has inflation risen since 2000?'],
    [1995, 'What is cumulative inflation since 1995?']
].map(([year, question]) => {
    const { cumulative, value, annual } = stats(year);
    return `        <details><summary>${question}</summary><p>From ${year} to ${latest}, cumulative inflation was ${cumulative}% using BLS CPI-U annual averages. $100 in ${year} equals ${value} in ${latest} dollars, an average annual inflation rate of ${annual}%.</p></details>`;
}).join('\n');

let html = await readFile(pageUrl, 'utf8');
for (const [name, content] of [['table', section], ['faq', faq]]) {
    const start = `<!--inflation-since:${name}-->`, end = `<!--/inflation-since:${name}-->`;
    if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} generation markers.`);
    const from = html.indexOf(start) + start.length, to = html.indexOf(end, from);
    html = html.slice(0, from) + '\n' + content + '\n    ' + html.slice(to);
}
await writeFile(pageUrl, html);
console.log(`Generated ${rows.length} static rows through ${latest}; $100 in 2008 = ${stats(2008).value}.`);
