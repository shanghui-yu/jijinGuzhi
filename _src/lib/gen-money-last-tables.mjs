import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import engine from '../../en/tools/money-last-engine.js';

const pageUrl = new URL('../../en/tools/money-last.html', import.meta.url);
export const defaults = { balance: 500000, withdraw: 30000, infl: 2.5, rate: 6, target: 30, oth: 0, othstart: 1 };
export const balances = [250000, 500000, 750000, 1000000];
export const withdrawals = [30000, 40000, 50000, 60000];
export const money = value => '$' + value.toLocaleString('en-US');
export const duration = lasts => lasts === null ? '100+ years' : lasts.toFixed(1) + ' years';
export const tableRows = () => balances.map(balance => ({
    balance, cells: withdrawals.map(withdraw => duration(engine.calculate({ ...defaults, balance, withdraw }).lasts))
}));
export const quickAnswer = () => `With ${money(defaults.balance)} in retirement savings, a ${money(defaults.withdraw)} first-year withdrawal that rises ${defaults.infl}% annually with inflation, and a constant ${defaults.rate}% nominal annual return, your money lasts about ${duration(engine.calculate(defaults).lasts)}. Withdrawals happen at the start of each year, before the remaining balance earns a return. This example assumes no Social Security or other income and excludes taxes, fees, and market volatility; it is an illustration, not a forecast.`;

export function renderQuickAnswer() {
    const href = '?' + new URLSearchParams(defaults) + '#calc';
    return `    <section class="guide-section" aria-labelledby="quick-answer-title">
        <h2 id="quick-answer-title">Quick answer: how long will retirement savings last with inflation?</h2>
        <p>${quickAnswer()}</p>
        <p><a href="${href.replaceAll('&', '&amp;')}" rel="nofollow">Try this retirement savings example</a> or compare balances and withdrawals in the <a href="#money-last-table-title">table below</a>.</p>
    </section>`;
}

export function renderTable() {
    const rows = tableRows().map(({ balance, cells }) => `                <tr id="money-last-balance-${balance}"><th scope="row">${money(balance)}</th>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('\n');
    return `    <section class="guide-section" aria-labelledby="money-last-table-title">
        <!-- Regenerate the static table and quick answer: node _src/lib/gen-money-last-tables.mjs. -->
        <div class="section-head"><span class="section-no">02</span><div><h2 id="money-last-table-title">How long will my money last in retirement?</h2><p>Compare starting balances and first-year withdrawals with inflation.</p></div></div>
        <div class="table-wrap" role="region" aria-label="Years retirement savings last by balance and first-year withdrawal" tabindex="0"><table aria-describedby="money-last-table-assumptions">
            <thead><tr><th scope="col">Starting balance</th>${withdrawals.map(withdraw => `<th scope="col">${money(withdraw)} first-year withdrawal</th>`).join('')}</tr></thead>
            <tbody>
${rows}
            </tbody>
        </table></div>
        <p id="money-last-table-assumptions">Assumptions match the calculator defaults: a constant ${defaults.rate}% nominal annual return and ${defaults.infl}% annual inflation. Withdrawals increase with inflation and occur at the start of each year, before growth. There are no deposits, Social Security, or other income; taxes, fees, and market volatility are excluded. Results are rounded to one decimal place. A partial year is the fraction of the next planned withdrawal covered by the remaining balance. “100+ years” means no uncovered withdrawal within the 100-year simulation, not a guarantee that savings last forever.</p>
    </section>`;
}

export function generateHtml(html) {
    for (const [name, content] of [['quick-answer', renderQuickAnswer()], ['table', renderTable()]]) {
        const start = `<!--money-last:${name}-->`, end = `<!--/money-last:${name}-->`;
        if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} generation markers.`);
        const from = html.indexOf(start) + start.length, to = html.indexOf(end, from);
        html = html.slice(0, from) + '\n' + content + '\n    ' + html.slice(to);
    }
    return html;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await writeFile(pageUrl, generateHtml(await readFile(pageUrl, 'utf8')));
    console.log('Generated 16 retirement-duration cells and 1 quick answer using MoneyLastCalc.calculate.');
    console.log(['| Starting balance | ' + withdrawals.map(money).join(' | ') + ' |', '| --- | ' + withdrawals.map(() => '---:').join(' | ') + ' |', ...tableRows().map(({ balance, cells }) => `| ${money(balance)} | ${cells.join(' | ')} |`)].join('\n'));
    console.log(quickAnswer());
}
