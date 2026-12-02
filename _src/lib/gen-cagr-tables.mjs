import { readFile, writeFile } from 'node:fs/promises';

const pageUrl = new URL('../../en/tools/return.html', import.meta.url);
const years = [3, 5, 10, 15, 20, 30];
const gains = [0.25, 0.5, 1, 1.5, 2, 3];
const returns = [4, 5, 6, 7, 8, 10, 12];
const annualized = (gain, years) => ((1 + gain) ** (1 / years) - 1) * 100;
const gainRows = gains.map(gain => ({
    label: `+${gain * 100}%${gain === 1 ? ' (doubled)' : gain === 2 ? ' (tripled)' : ''}`,
    cells: years.map(year => annualized(gain, year).toFixed(2) + '%')
}));
const doublingRows = returns.map(rate => ({
    label: `${rate}%`,
    cells: [(Math.log(2) / Math.log(1 + rate / 100)).toFixed(1), (72 / rate).toFixed(1)]
}));
const rowsHtml = rows => rows.map(({ label, cells }) => `                <tr><th scope="row">${label}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('\n');
const section = `    <section class="guide-section" aria-labelledby="cagr-table">
        <!-- Regenerate both tables and FAQ examples: node _src/lib/gen-cagr-tables.mjs, then node _src/build.mjs. -->
        <h2 id="cagr-table">Annualized return from total gain: quick reference</h2>
        <p>Each cell shows the constant annual return that produces the total gain over the holding period, using (1 + total gain)^(1 / years) − 1. These comparisons assume no additional deposits or withdrawals.</p>
        <div class="table-wrap" role="region" aria-label="Annualized return by total gain and holding years" tabindex="0"><table>
            <thead><tr><th scope="col">Total gain</th>${years.map(year => `<th scope="col">${year} years</th>`).join('')}</tr></thead>
            <tbody>
${rowsHtml(gainRows)}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Years to double at a steady annual return</h3>
        <p>Exact years = ln(2) ÷ ln(1 + annual return). The <a href="/en/learn/rule-of-72.html">Rule of 72</a> estimates doubling time as 72 ÷ annual return in percent.</p>
        <div class="table-wrap" role="region" aria-label="Exact doubling time and Rule of 72 estimate" tabindex="0"><table>
            <thead><tr><th scope="col">Annual return</th><th scope="col">Exact years</th><th scope="col">Rule of 72 (years)</th></tr></thead>
            <tbody>
${rowsHtml(doublingRows)}
            </tbody>
        </table></div>
    </section>`;
const faqEntries = [
    ['How do I calculate annualized return from total return?', `Use (1 + total return)^(1/years) − 1, with total return expressed as a decimal. For example, $10,000 → $15,000 in 5 years gives (1 + 0.50)^(1/5) − 1 = ${annualized(15000 / 10000 - 1, 5).toFixed(2)}% a year.`],
    ['What is the difference between average return and annualized return?', `Average return is the arithmetic mean of the yearly returns; annualized return accounts for compounding. With +50% one year and −50% the next, the average return is ${((50 - 50) / 2)}%, but $100 → $150 → $75. The annualized return is (75/100)^(1/2) − 1 = ${annualized(75 / 100 - 1, 2).toFixed(2)}%.`]
];
const faq = faqEntries.map(([question, answer]) => `        <details><summary>${question}</summary><p>${answer}</p></details>`).join('\n');

let html = await readFile(pageUrl, 'utf8');
for (const [name, content] of [['table', section], ['faq', faq]]) {
    const start = `<!--cagr:${name}-->`, end = `<!--/cagr:${name}-->`;
    if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} generation markers.`);
    const from = html.indexOf(start) + start.length, to = html.indexOf(end, from);
    html = html.slice(0, from) + '\n' + content + '\n    ' + html.slice(to);
}
await writeFile(pageUrl, html);
console.log('Generated 6 total-gain rows, 7 doubling-time rows, and 2 FAQ examples.');
console.log(['| Total gain | ' + years.map(year => `${year} years`).join(' | ') + ' |', '| --- | ' + years.map(() => '---:').join(' | ') + ' |', ...gainRows.map(({ label, cells }) => `| ${label} | ${cells.join(' | ')} |`)].join('\n'));
console.log(['| Annual return | Exact years | Rule of 72 (years) |', '| --- | ---: | ---: |', ...doublingRows.map(({ label, cells }) => `| ${label} | ${cells.join(' | ')} |`)].join('\n'));
for (const [question, answer] of faqEntries) console.log(`${question}\n${answer}`);
