import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { calculate, categoryMultiplier } = require('../../en/tools/salary-inflation-engine.js');
const context = { window: {} };
for (const file of ['cpi-u-annual.js', 'salary-inflation-data.js']) vm.runInNewContext(await readFile(new URL(`../../en/tools/${file}`, import.meta.url), 'utf8'), context);
export const cpi = context.window.CPI_U_ANNUAL;
export const data = context.window.SALARY_INFLATION_DATA;
const pageUrl = new URL('../../en/tools/salary-inflation.html', import.meta.url);
export const money = value => '$' + Math.round(value).toLocaleString('en-US');
export const multiple = value => '×' + value.toFixed(2);
export const years = [...Array.from({ length: 15 }, (_, i) => 1950 + i * 5), 2024];
export const salaryRows = () => years.map(year => calculate({ year, salary: 100000 }, cpi, data));
export const categoryRows = () => data.categories.map(category => ({
    ...category, cells: [1995, 2000, 2010].map(year => categoryMultiplier(category, year, data.baseYear))
}));
export const doublingYear = Math.max(...Object.keys(cpi).map(Number).filter(year => year < data.baseYear && cpi[data.baseYear] / cpi[year] >= 2));
export const title = "Salary Inflation Calculator: Pay in Any Year's Dollars - Holdings Vista";
export const description = `Use the salary inflation calculator to compare your pay with any past year: $100,000 in 2025 equals ${money(calculate({ year: 1995, salary: 100000 }, cpi, data).pastValue)} in 1995 dollars.`;
export const quickAnswers = () => [
    { text: `$100,000 in 2025 = ${money(calculate({ year: 1995, salary: 100000 }, cpi, data).pastValue)} in 1995 dollars.`, href: '?year=1995&salary=100000#calc' },
    { text: `A $100,000 salary in 2000 equals ${money(calculate({ year: 2000, salary: 100000 }, cpi, data).todayEquivalent)} in 2025 dollars.`, href: '?year=2000&salary=100000#calc' },
    { text: `Is $200K the new $100K? Only versus ${doublingYear} or earlier by annual CPI: $100,000 then equals ${money(calculate({ year: doublingYear, salary: 100000 }, cpi, data).todayEquivalent)} in 2025.`, href: `?year=${doublingYear}&salary=100000#calc` }
];
export const faqEntries = () => [
    ['What is $100,000 in 1990 worth today?', `$100,000 in 1990 equals ${money(calculate({ year: 1990, salary: 100000 }, cpi, data).todayEquivalent)} in 2025 dollars, using BLS CPI-U annual averages. This is an inflation adjusted salary comparison, before taxes or changes in your spending mix.`],
    ['Is $200K the new $100K?', `The latest annual CPI reference year that meets the doubling threshold is ${doublingYear}: $100,000 then equals ${money(calculate({ year: doublingYear, salary: 100000 }, cpi, data).todayEquivalent)} in 2025. For ${doublingYear + 1}, it equals ${money(calculate({ year: doublingYear + 1, salary: 100000 }, cpi, data).todayEquivalent)}. The claim depends on the starting year.`],
    ['Why did my rent rise more than inflation?', `Rent is one part of the average CPI basket. From 2000 to 2025, the national rent index rose ${((categoryMultiplier(data.categories.find(c => c.id === 'rent'), 2000) - 1) * 100).toFixed(1)}%, while all-items CPI rose ${calculate({ year: 2000, salary: 100000 }, cpi, data).cumulativeInflation.toFixed(1)}%. Your location, lease and home can differ from the national rent index; a category index measures price change, not your actual bill.`],
    ['Does a raise that matches CPI keep me even?', `Before taxes, a raise matching CPI preserves buying power for the average CPI basket. Since 1995, the required cumulative raise was ${calculate({ year: 1995, salary: 100000 }, cpi, data).cumulativeInflation.toFixed(1)}% through 2025. Taxes, benefits, local prices and a different spending mix can change your personal result.`]
];

export function renderSection() {
    return `    <section class="guide-section" aria-labelledby="salary-table-title">
        <!-- Regenerate data, tables, quick answers, FAQ and metadata with both salary-inflation generators, then node _src/build.mjs. -->
        <div class="section-head"><span class="section-no">02</span><div><h2 id="salary-table-title">$100,000 today in each year's dollars (and what a $100,000 salary from that year equals today)</h2><p>Today means ${data.baseYear} dollars throughout this page.</p></div></div>
        <p>The first value converts a current salary back into the selected year's buying power; the second brings that year's salary forward. All dollar values are rounded to whole dollars.</p>
        <div class="table-wrap" role="region" aria-label="Salary inflation comparisons by year" tabindex="0"><table>
            <thead><tr><th scope="col">Year</th><th scope="col">$100K today → then</th><th scope="col">$100K then → today</th></tr></thead>
            <tbody>
${salaryRows().map(row => `                <tr id="salary-${row.year}"><th scope="row"><a href="?year=${row.year}&amp;salary=100000#calc" rel="nofollow">${row.year}</a></th><td>${money(row.pastValue)}</td><td>${money(row.todayEquivalent)}</td></tr>`).join('\n')}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Prices since 1995 / 2000 / 2010 by category</h3>
        <p>Each multiplier is the ${data.baseYear} price index divided by the starting year's annual average. A missing cell means the saved series does not cover that year; it is not a zero increase.</p>
        <div class="table-wrap" role="region" aria-label="Category price multiples to 2025" tabindex="0"><table>
            <thead><tr><th scope="col">Category</th><th scope="col">1995 → 2025</th><th scope="col">2000 → 2025</th><th scope="col">2010 → 2025</th></tr></thead>
            <tbody>
                <tr id="category-all-items"><th scope="row">All items (CPI-U)</th>${[1995, 2000, 2010].map(year => `<td>${multiple(cpi[data.baseYear] / cpi[year])}</td>`).join('')}</tr>
${categoryRows().map(row => `                <tr id="category-${row.id}"><th scope="row">${row.label}</th>${row.cells.map(value => `<td>${value === null ? `No data before ${row.firstYear}` : multiple(value)}</td>`).join('')}</tr>`).join('\n')}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Quick answers</h3>
        <ul>
${quickAnswers().map(answer => `            <li><a href="${answer.href.replaceAll('&', '&amp;')}" rel="nofollow">${answer.text}</a></li>`).join('\n')}
        </ul>
    </section>`;
}

export function renderMethod() {
    return `    <section class="guide-section" aria-labelledby="how-title">
        <div class="section-head"><span class="section-no">01</span><div><h2 id="how-title">How the salary inflation calculator works</h2><p>One salary, two directions, the same CPI ratio.</p></div></div>
        <div class="formula-card light"><div class="formula-label">Inflation adjusted salary formulas</div><code>Salary in past-year dollars = current salary × CPI[past year] ÷ CPI[2025]<br>Past salary in 2025 dollars = past salary × CPI[2025] ÷ CPI[past year]<br>Cumulative inflation = (CPI[2025] ÷ CPI[past year] − 1) × 100<br>Average annual inflation = ((CPI[2025] ÷ CPI[past year])^(1 ÷ (2025 − past year)) − 1) × 100</code></div>
        <p>Use either direction: what is your current salary in 1990 dollars, or what salary today would match the same dollar amount earned in 1990? The input amount stays the same; only the direction changes.</p>
        <h3>Sources and annual averages</h3>
        <p>Overall inflation uses <a href="https://www.bls.gov/cpi/">BLS CPI-U</a>, U.S. city average, all items, not seasonally adjusted (CUUR0000SA0), from the site's CPI annual file. The ${data.baseYear} annual index is ${cpi[data.baseYear]}. The saved FRED category CSVs already contain calendar-year averages. Day care, college tuition and motor vehicle insurance use the article's saved BLS API annual summary, verified against the mean of its numeric monthly observations and retained at the saved precision.</p>
        <p>BLS did not collect October 2025 data. No missing value is interpolated: the saved FRED annual values are used as supplied; the API snapshot averages 11 available months for day care and college tuition, and 10 for motor vehicle insurance because November is also absent in that snapshot. Earlier API years contain all 12 months. Category coverage begins with the first complete year in these local snapshots, not necessarily the historical start of the BLS series.</p>
        <ul>
${data.categories.map(category => `            <li><a href="${category.source}">${category.label}</a>: ${category.seriesId}${category.seriesId !== category.blsSeriesId ? ` (BLS ${category.blsSeriesId})` : ''}; saved coverage starts ${category.firstYear}.</li>`).join('\n')}
            <li><a href="${data.income.source}">Median household income</a>: Census nominal, before-tax household income via FRED ${data.income.seriesId}; saved coverage starts ${data.income.firstYear}, latest year ${Math.max(...Object.keys(data.income.annual).map(Number))}.</li>
        </ul>
        <h3>What this comparison leaves out</h3>
        <p>CPI is an average basket, not your personal cost of living. Category indexes measure price change for comparable items, not your bills or how much you buy. Rent is part of shelter, so the category bars are not additive. Household income can include more than one earner; it is context for an individual salary, not a salary percentile. Taxes, benefits, location, changes in spending and future inflation are not modeled. Calculations retain full precision; dollars are displayed as whole dollars and percentages to one decimal.</p>
        <p>For other amounts and year pairs, use the <a href="/en/tools/inflation.html">Inflation Calculator</a>. Read <a href="/en/learn/is-200k-the-new-100k.html">Is $200K the new $100K?</a> and <a href="/en/learn/inflation-since-2008.html">Inflation since 2008</a> for worked comparisons.</p>
    </section>`;
}

export function generateHtml(html) {
    const faq = faqEntries().map(([question, answer]) => `        <details><summary>${question}</summary><p>${answer}</p></details>`).join('\n');
    for (const [name, content] of [['method', renderMethod()], ['table', renderSection()], ['faq', faq]]) {
        const start = `<!--salary-inflation:${name}-->`, end = `<!--/salary-inflation:${name}-->`;
        if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} generation markers.`);
        const from = html.indexOf(start) + start.length, to = html.indexOf(end, from);
        html = html.slice(0, from) + '\n' + content + '\n    ' + html.slice(to);
    }
    return html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
        .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${description}">`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await writeFile(pageUrl, generateHtml(await readFile(pageUrl, 'utf8')));
    console.log(`Generated ${years.length} salary rows, ${data.categories.length} category rows, 3 quick answers and 4 FAQ answers.`);
    console.log(['| Year | $100K today → then | $100K then → today |', '| --- | ---: | ---: |', ...salaryRows().map(row => `| ${row.year} | ${money(row.pastValue)} | ${money(row.todayEquivalent)} |`)].join('\n'));
    for (const answer of quickAnswers()) console.log(answer.text);
    console.log(`Title: ${title}\nDescription: ${description}`);
}
