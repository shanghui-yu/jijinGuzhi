import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { calculate } = require('../../en/tools/emergency-fund-engine.js');
const pageUrl = new URL('../../en/tools/emergency-fund.html', import.meta.url);

export const savingsAmounts = [5000, 10000, 15000, 20000, 30000, 50000];
export const spendingAmounts = [2000, 3000, 4000, 5000, 6000];
export const essentialAmounts = [2000, 2500, 3000, 4000, 5000, 6000];
export const money = value => '$' + Math.round(value).toLocaleString('en-US');
const escapeAttr = value => value.replaceAll('&', '&amp;');

export const savingsRows = () => savingsAmounts.map(savings => ({
    savings, months: spendingAmounts.map(essential => calculate({ savings, essential }).all.months)
}));
export const targetRows = () => essentialAmounts.map(essential => ({
    essential, targets: calculate({ savings: 0, essential }).targets.map(goal => goal.amount)
}));

export const quickAnswers = () => {
    const a = calculate({ savings: 10000, essential: 3000 });
    const b = calculate({ savings: 0, essential: 4000 });
    const c = calculate({ savings: 20000, essential: 4000 });
    const d = calculate({ savings: 0, essential: 3000 });
    return [
        { text: `$10,000 lasts about ${a.all.months.toFixed(1)} months at $3,000 a month with no income.`, href: '?savings=10000&essential=3000&optional=0&income=0&incomeMonths=0&target=6#calc' },
        { text: `At $4,000 in monthly essential expenses, a six-month emergency fund is ${money(b.selectedTarget.amount)}.`, href: '?savings=0&essential=4000&optional=0&income=0&incomeMonths=0&target=6#calc' },
        { text: `$20,000 lasts ${c.all.months.toFixed(1)} months at $4,000 a month with no income.`, href: '?savings=20000&essential=4000&optional=0&income=0&incomeMonths=0&target=6#calc' },
        { text: `At $3,000 in monthly essential expenses, three to six months means ${money(d.targets[0].amount)} to ${money(d.targets[1].amount)}.`, href: '?savings=0&essential=3000&optional=0&income=0&incomeMonths=0&target=6#calc' }
    ];
};

export const faqEntries = () => {
    const a = calculate({ savings: 10000, essential: 3000 });
    const b = calculate({ savings: 0, essential: 4000 });
    return [
        ['How long will my savings last if I lose my job?', `With no income, divide available cash savings by monthly expenses. For example, $10,000 divided by $3,000 lasts about ${a.all.months.toFixed(1)} months. This job loss savings calculator also models temporary income and compares all spending with essential spending only.`],
        ['How much should I have in my emergency fund?', `Multiply monthly essential expenses by your chosen coverage period. At $4,000 a month, a six-month target is ${money(b.selectedTarget.amount)}. Targets here do not subtract income or include interest; they are planning amounts, not guarantees that a fund is sufficient.`],
        ['How many months of expenses should an emergency fund cover?', 'Three to six months is a common financial planning rule of thumb, not a requirement. Irregular income, a single-income household, or self-employment can call for a larger cushion. Review your own bills, dependents, and backup income before choosing a target.'],
        ['What happens when temporary income ends?', 'Income starts in month 1 and stops after the number of whole months you enter. After that, savings cover the full spending amount. A blank or zero duration means income continues throughout the model. Income above expenses adds to savings.'],
        ['What if my income is at least as much as my expenses?', 'With ongoing income that covers expenses, the result says Savings will not run out under these assumptions. With a limited income duration, the calculator still accounts for depletion after that income stops.'],
        ['What expenses and assumptions should I include?', 'Include housing, food, insurance, utilities, and minimum debt payments in essential expenses. Health insurance may cost more after job loss. Use income available after tax, and check unemployment benefit amounts and duration with your state labor department. The model excludes interest, inflation, and unentered costs, and assumes income and expenses occur evenly within each month.']
    ];
};

export function renderSection() {
    const savingsHtml = savingsRows().map(row => `                <tr id="savings-${row.savings}"><th scope="row">${money(row.savings)}</th>${row.months.map(months => `<td>${months.toFixed(1)}</td>`).join('')}</tr>`).join('\n');
    const targetsHtml = targetRows().map(row => `                <tr id="expenses-${row.essential}"><th scope="row">${money(row.essential)}</th>${row.targets.map(amount => `<td>${money(amount)}</td>`).join('')}</tr>`).join('\n');
    const quick = quickAnswers().map(({ text, href }) => `            <li><a href="${escapeAttr(href)}" rel="nofollow">${text}</a></li>`).join('\n');
    return `    <section class="guide-section" aria-labelledby="emergency-table-title">
        <!-- Regenerate both tables, Quick answers, and FAQ: node _src/lib/gen-emergency-tables.mjs, then node _src/build.mjs. -->
        <div class="section-head"><span class="section-no">02</span><div><h2 id="emergency-table-title">Emergency fund coverage and target tables</h2><p>Look up how long savings last or choose a months-of-expenses goal.</p></div></div>
        <p>Assumptions: no income, no interest, and constant monthly spending. Coverage is rounded to 0.1 months; target amounts are in whole dollars. These are illustrative budgets, not estimates of typical household costs.</p>
        <h3>How many months will savings last?</h3>
        <div class="table-wrap" style="max-height:none" role="region" aria-label="Months of coverage by cash savings and monthly spending, with no income" tabindex="0"><table>
            <thead><tr><th scope="col">Cash savings</th>${spendingAmounts.map(amount => `<th scope="col">${money(amount)}/month</th>`).join('')}</tr></thead>
            <tbody>
${savingsHtml}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Emergency fund targets by essential expenses</h3>
        <div class="table-wrap" style="max-height:none" role="region" aria-label="Emergency fund targets for 3, 6, 9, and 12 months of essential expenses" tabindex="0"><table>
            <thead><tr><th scope="col">Monthly essential expenses</th><th scope="col">3 months</th><th scope="col">6 months</th><th scope="col">9 months</th><th scope="col">12 months</th></tr></thead>
            <tbody>
${targetsHtml}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Quick answers</h3>
        <ul>
${quick}
        </ul>
    </section>`;
}

export function generateHtml(html) {
    for (const [name, content] of [['table', renderSection()], ['faq', faqEntries().map(([question, answer]) => `        <details><summary>${question}</summary><p>${answer}</p></details>`).join('\n')]]) {
        const start = `<!--emergency:${name}-->`, end = `<!--/emergency:${name}-->`;
        if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} generation markers.`);
        const from = html.indexOf(start) + start.length, to = html.indexOf(end, from);
        html = html.slice(0, from) + '\n' + content + '\n    ' + html.slice(to);
    }
    return html;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const current = await readFile(pageUrl, 'utf8');
    await writeFile(pageUrl, generateHtml(current));
    console.log(`Generated ${savingsAmounts.length} savings rows, ${essentialAmounts.length} target rows, ${quickAnswers().length} quick answers, and ${faqEntries().length} FAQ entries.`);
}
