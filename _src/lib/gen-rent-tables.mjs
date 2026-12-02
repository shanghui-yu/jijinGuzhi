import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { rentFromIncome, incomeFromRent, HOURS_PER_YEAR } = require('../../en/tools/rent-affordability-engine.js');
const pageUrl = new URL('../../en/tools/rent-affordability.html', import.meta.url);

export const incomes = [30000, 40000, 50000, 60000, 70000, 75000, 80000, 90000, 100000, 120000, 150000, 200000];
export const rents = [1000, 1200, 1500, 1800, 2000, 2500, 3000, 3500, 4000];
export const money = value => '$' + Math.round(value).toLocaleString('en-US');
export const hourly = value => '$' + value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const escapeAttr = value => value.replaceAll('&', '&amp;');

export const incomeRows = () => incomes.map(annual => {
    const r = rentFromIncome({ income: annual, period: 'year' });
    return { annual, monthly: r.monthlyIncome, rent25: r.rent25, rent30: r.rent30, rent35: r.rent35, hourly: r.hourlyIncome };
});

export const rentRows = () => rents.map(rent => {
    const r = incomeFromRent({ rent });
    return { rent, annual: r.annualIncome40, hourly: r.hourlyIncome };
});

export const quickAnswers = () => {
    const a50 = rentFromIncome({ income: 50000 });
    const a75 = rentFromIncome({ income: 75000 });
    const a100 = rentFromIncome({ income: 100000 });
    const b2000 = incomeFromRent({ rent: 2000 });
    return [
        { text: `At $50,000 a year, the 30% rule gives ${money(a50.rent30)} a month in rent. A conservative 25% gives ${money(a50.rent25)}.`, href: '?mode=income&income=50000&period=year#calc' },
        { text: `At $75,000 a year, the 30% rule gives ${money(a75.rent30)} a month in rent.`, href: '?mode=income&income=75000&period=year#calc' },
        { text: `At $100,000 a year, the 30% rule gives ${money(a100.rent30)} a month in rent.`, href: '?mode=income&income=100000&period=year#calc' },
        { text: `A ${money(2000)} monthly rent needs ${money(b2000.annualIncome40)} a year in gross income under the 40x rule, or about ${hourly(b2000.hourlyIncome)} an hour.`, href: '?mode=rent&rent=2000#calc' }
    ];
};

export const faqEntries = () => {
    const a75 = rentFromIncome({ income: 75000 });
    const b2000 = incomeFromRent({ rent: 2000 });
    return [
        ['How much rent can I afford on $75,000 a year?', `At $75,000 gross a year, your gross monthly income is ${money(a75.monthlyIncome)}. The 30% rule gives a rent budget of ${money(a75.rent30)} a month. A more conservative 25% gives ${money(a75.rent25)}, and the 35% upper limit gives ${money(a75.rent35)}. Utilities and insurance are extra.`],
        ['Is the 30% rule based on gross or take-home pay?', 'The 30% rule uses gross income, which is income before taxes and other deductions. Take-home pay is lower, so the same rent takes a larger share of the money you actually spend. Enter your pre-tax income in this calculator.'],
        ['How much income do I need for a $2,000 rent?', `A ${money(2000)} monthly rent needs ${money(b2000.annualIncome40)} a year in gross income under the 40x rule. That is ${money(b2000.monthlyIncome)} a month, or about ${hourly(b2000.hourlyIncome)} an hour at ${HOURS_PER_YEAR.toLocaleString('en-US')} hours a year. The 30% rule gives the same ${money(b2000.annualIncome30)}.`],
        ['What is the 40x rule?', 'Many landlords screen applicants by requiring gross annual income of at least 40 times the monthly rent. That is the same test as paying no more than 30% of gross monthly income in rent. It is a landlord screening rule, not a legal requirement.'],
        ['What if I also have car or student loan payments?', 'Enter those payments as monthly debt payments. The calculator adds them to the rent at 30% of income and shows the total as a share of gross monthly income. Above 43%, it flags the result. The 43% line is a common lender reference point for debt-to-income, not a legal limit.'],
        ['Does the calculator include utilities and renters insurance?', 'No. The calculator covers base rent only. Utilities, renters insurance, parking, pet rent, and move-in fees add to the monthly cost and are not included.']
    ];
};

export function renderSection() {
    const incomeHtml = incomeRows().map(({ annual, monthly, rent25, rent30, rent35, hourly: rate }) =>
        `                <tr id="income-${annual}"><th scope="row">${money(annual)}</th><td>${money(monthly)}</td><td>${money(rent25)}</td><td>${money(rent30)}</td><td>${money(rent35)}</td><td>${hourly(rate)}</td></tr>`).join('\n');
    const rentHtml = rentRows().map(({ rent, annual, hourly: rate }) =>
        `                <tr id="rent-${rent}"><th scope="row">${money(rent)}</th><td>${money(annual)}</td><td>${hourly(rate)}</td></tr>`).join('\n');
    const quick = quickAnswers().map(({ text, href }) => `            <li><a href="${escapeAttr(href)}" rel="nofollow">${text}</a></li>`).join('\n');
    return `    <section class="guide-section" aria-labelledby="rent-table-title">
        <!-- Regenerate both tables, the quick answers, and the FAQ answers: node _src/lib/gen-rent-tables.mjs, then node _src/build.mjs. -->
        <div class="section-head"><span class="section-no">02</span><div><h2 id="rent-table-title">Rent and income tables</h2><p>Look up a yearly income or a monthly rent.</p></div></div>
        <p>Assumptions: gross pre-tax income, 12 months a year, and ${HOURS_PER_YEAR.toLocaleString('en-US')} paid hours a year for hourly rates. Rent figures cover base rent only and are rounded to the nearest whole dollar. Hourly rates are shown to the cent.</p>
        <h3>Income to rent</h3>
        <div class="table-wrap" style="max-height:none" role="region" aria-label="Monthly rent at 25%, 30%, and 35% of gross income, by annual gross income" tabindex="0"><table>
            <thead><tr><th scope="col">Annual gross income</th><th scope="col">Monthly gross income</th><th scope="col">Rent at 25%</th><th scope="col">Rent at 30%</th><th scope="col">Rent at 35%</th><th scope="col">Hourly equivalent</th></tr></thead>
            <tbody>
${incomeHtml}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Rent to income</h3>
        <p>The 40x rule and the 30% rule give the same figure, because rent × 12 ÷ 0.30 equals rent × 40. Each cell is monthly rent × 40, and the hourly rate is that income ÷ ${HOURS_PER_YEAR.toLocaleString('en-US')}.</p>
        <div class="table-wrap" style="max-height:none" role="region" aria-label="Annual gross income needed for each monthly rent under the 40x and 30% rules" tabindex="0"><table>
            <thead><tr><th scope="col">Monthly rent</th><th scope="col">Annual income needed (40x or 30% rule)</th><th scope="col">Hourly equivalent</th></tr></thead>
            <tbody>
${rentHtml}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Quick answers</h3>
        <ul>
${quick}
        </ul>
    </section>`;
}

export function renderFaq() {
    return faqEntries().map(([question, answer]) => `        <details><summary>${question}</summary><p>${answer}</p></details>`).join('\n');
}

export function generateHtml(html) {
    for (const [name, content] of [['table', renderSection()], ['faq', renderFaq()]]) {
        const start = `<!--rent:${name}-->`, end = `<!--/rent:${name}-->`;
        if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} generation markers.`);
        const from = html.indexOf(start) + start.length, to = html.indexOf(end, from);
        html = html.slice(0, from) + '\n' + content + '\n    ' + html.slice(to);
    }
    return html;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const current = await readFile(pageUrl, 'utf8');
    await writeFile(pageUrl, generateHtml(current));
    console.log(`Generated ${incomes.length} income rows, ${rents.length} rent rows, 4 quick answers, and ${faqEntries().length} FAQ entries.`);
    console.log('| Annual gross income | Monthly gross | Rent 25% | Rent 30% | Rent 35% | Hourly |');
    for (const r of incomeRows()) console.log(`| ${money(r.annual)} | ${money(r.monthly)} | ${money(r.rent25)} | ${money(r.rent30)} | ${money(r.rent35)} | ${hourly(r.hourly)} |`);
    console.log('| Monthly rent | Annual income needed | Hourly |');
    for (const r of rentRows()) console.log(`| ${money(r.rent)} | ${money(r.annual)} | ${hourly(r.hourly)} |`);
    for (const { text } of quickAnswers()) console.log(text);
}
