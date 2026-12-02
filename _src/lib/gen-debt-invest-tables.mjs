import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { calculate } = require('../../en/tools/pay-off-debt-or-invest-engine.js');
const pageUrl = new URL('../../en/tools/pay-off-debt-or-invest.html', import.meta.url);

// Fixed scenario for the static tables: $20,000 on a five-year standard payment, $300 extra each month, compared over five years.
export const scenario = { balance: 20000, termYears: 5, extra: 300, lump: 0, horizonYears: 5 };
export const aprAmounts = [4, 6, 8, 10, 15, 20, 25];
export const returnAmounts = [5, 7, 10];

export const money = value => '$' + Math.round(Math.abs(value)).toLocaleString('en-US');
const escapeAttr = value => value.replaceAll('&', '&amp;');

const run = (apr, investReturn) => calculate({
    balance: scenario.balance,
    apr,
    termMonths: scenario.termYears * 12,
    extra: scenario.extra,
    lump: scenario.lump,
    investReturn,
    horizonMonths: scenario.horizonYears * 12
});

// Invest first minus pay off first at the end of the comparison. Positive favors investing.
export const differenceAt = (apr, investReturn) => run(apr, investReturn).difference;
export const breakEvenAt = apr => run(apr, 7).breakEvenPercent;
export const effectiveAnnualPercent = apr => (Math.pow(1 + apr / 1200, 12) - 1) * 100;
export const gapText = difference => difference >= 0 ? `Invest +${money(difference)}` : `Pay off +${money(difference)}`;

export const differenceRows = () => aprAmounts.map(apr => ({
    apr, cells: returnAmounts.map(investReturn => differenceAt(apr, investReturn))
}));
export const breakEvenRows = () => aprAmounts.map(apr => ({ apr, percent: breakEvenAt(apr) }));

// Each sentence states the sign and direction it relies on. A mismatch means the model changed, so the generator stops.
const expectSign = (value, sign) => {
    if (Math.sign(value) !== sign) throw new Error(`Generated text sign changed: ${value}`);
    return value;
};
// Break-even equals the debt's effective annual rate: each dollar of prepayment earns exactly that rate.
const expectEffective = apr => {
    const breakEven = breakEvenAt(apr);
    if (!(Math.abs(breakEven - effectiveAnnualPercent(apr)) <= 0.01)) throw new Error(`Break-even ${breakEven} at ${apr}% is not within 0.01 of the effective rate.`);
    return breakEven;
};

export const quickAnswers = () => {
    const investFirst4 = expectSign(differenceAt(4, 7), 1);
    const payOff8 = expectSign(differenceAt(8, 7), -1);
    const payOff20 = expectSign(differenceAt(20, 7), -1);
    const breakEven8 = expectEffective(8);
    const query = apr => `?balance=${scenario.balance}&apr=${apr}&years=${scenario.termYears}&extra=${scenario.extra}&lump=${scenario.lump}&invest=7&horizon=${scenario.horizonYears}#calc`;
    return [
        { text: `At 4% APR, a 7% expected return finishes ${money(investFirst4)} ahead of paying off the debt in this five-year example.`, href: query(4) },
        { text: `At 8% APR, paying off the debt finishes ${money(payOff8)} ahead of a 7% expected return.`, href: query(8) },
        { text: `At 20% APR, paying off the debt finishes ${money(payOff20)} ahead of a 7% expected return.`, href: query(20) },
        { text: `The break-even return for an 8% APR debt is ${breakEven8.toFixed(2)}% a year, the same as its effective annual rate.`, href: query(8) }
    ];
};

export const faqEntries = () => {
    for (const apr of aprAmounts) expectEffective(apr);
    const at8 = expectEffective(8).toFixed(2);
    const invest4 = expectSign(differenceAt(4, 7), 1);
    const payOff8 = expectSign(differenceAt(8, 7), -1);
    const payOff20 = expectSign(differenceAt(20, 7), -1);
    return [
        ['Should I pay off debt or invest?', `It depends on the debt's interest rate and the return you can accept from investing. Paying down a loan earns a known return equal to its rate, before taxes and fees. Investment returns are uncertain. In this five-year table, investing at 7% finishes ${money(invest4)} ahead of paying off a 4% debt, but paying off an 8% debt finishes ${money(payOff8)} ahead of investing at 7%, and paying off a 20% debt finishes ${money(payOff20)} ahead.`],
        ['What does the break-even return mean?', `It is the annual investment return at which Plan A and Plan B end with the same net worth. Above it, investing finishes ahead. Below it, paying off the debt finishes ahead. The calculator finds it by bisection and rounds to 0.01%. For an 8% APR debt in the five-year table, the break-even return is ${at8}%, the same as the debt's effective annual rate.`],
        ['Why do both plans use the same monthly budget?', 'Both plans spend the required payment plus the extra amount every month, so the comparison isolates where the money goes. Plan A sends the whole budget to the debt until it is repaid. In the month the debt is repaid, it invests the part of the budget that the last payment does not use, and then invests the whole budget each month. Plan B invests the extra amount and keeps paying the required payment on schedule, then invests the required payment too once the debt is gone.'],
        ['Why does the break-even equal the loan’s effective annual rate?', 'Each extra dollar paid to a loan avoids interest at the monthly rate, APR ÷ 12. Compounded over a year, that rate is the effective annual rate, (1 + APR ÷ 12)^12 − 1, so each dollar of prepayment earns exactly that rate. Investing the same dollar at the same effective annual return earns the same amount, so the two plans finish equal at that return. In the five-year table, each break-even return matches its debt’s effective annual rate to within 0.01 percentage points.'],
        ['What does the calculator leave out?', 'It excludes taxes, investment fees, inflation, the mortgage interest deduction, employer 401(k) matching, and emergency savings. Any of these can change which plan finishes ahead. Keeping an emergency fund and capturing an employer match are common steps before extra debt payments, so check them first.'],
        ['Is the investment return guaranteed?', 'No. The debt side earns its stated rate, but the investment return is an assumption, and investments can lose value. Compare several return assumptions, such as the 5%, 7%, and 10% columns in the table above, before you rely on one result.']
    ];
};

export function renderSection() {
    const differenceHtml = differenceRows().map(row => `                <tr id="apr-${row.apr}"><th scope="row">${row.apr}%</th>${row.cells.map(value => `<td>${gapText(value)}</td>`).join('')}</tr>`).join('\n');
    const breakEvenHtml = breakEvenRows().map(row => `                <tr id="breakeven-apr-${row.apr}"><th scope="row">${row.apr}%</th><td>${row.percent.toFixed(2)}%</td></tr>`).join('\n');
    const quick = quickAnswers().map(({ text, href }) => `            <li><a href="${escapeAttr(href)}" rel="nofollow">${text}</a></li>`).join('\n');
    return `    <section class="guide-section" aria-labelledby="debt-invest-table-title">
        <!-- Regenerate both tables and Quick answers: node _src/lib/gen-debt-invest-tables.mjs, then node _src/build.mjs. -->
        <div class="section-head"><span class="section-no">02</span><div><h2 id="debt-invest-table-title">Debt rate and return scenario tables</h2><p>Fixed example: $20,000 on a five-year standard payment, $300 extra each month, compared over five years.</p></div></div>
        <p>Each plan spends the same budget every month. Plan A pays the debt first, then invests the whole budget. In the payoff month, it invests the part of the budget that the last payment does not use. Plan B invests the extra amount and pays the debt on schedule. Positive values mean investing first ends with more net worth. "Pay off" values mean paying off first ends with more. Values are rounded to whole dollars.</p>
        <h3>Net worth difference at the end of five years</h3>
        <div class="table-wrap" style="max-height:none" role="region" aria-label="Net worth difference between investing first and paying off first, by debt APR and expected annual return" tabindex="0"><table>
            <thead><tr><th scope="col">Debt APR</th><th scope="col">Return 5%</th><th scope="col">Return 7%</th><th scope="col">Return 10%</th></tr></thead>
            <tbody>
${differenceHtml}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Break-even return by debt APR</h3>
        <p>The annual return at which both plans finish with equal net worth, with the same five-year scenario and a $300 extra payment each month. Each value equals the debt's effective annual rate, (1 + APR ÷ 12)^12 − 1, to within 0.01 percentage points.</p>
        <div class="table-wrap" style="max-height:none" role="region" aria-label="Break-even annual investment return for each debt APR in the five-year scenario" tabindex="0"><table>
            <thead><tr><th scope="col">Debt APR</th><th scope="col">Break-even return</th></tr></thead>
            <tbody>
${breakEvenHtml}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">Quick answers</h3>
        <ul>
${quick}
        </ul>
    </section>`;
}

export function generateHtml(html) {
    const faqHtml = faqEntries().map(([question, answer]) => `        <details><summary>${question}</summary><p>${answer}</p></details>`).join('\n');
    for (const [name, content] of [['table', renderSection()], ['faq', faqHtml]]) {
        const start = `<!--debt-invest:${name}-->`, end = `<!--/debt-invest:${name}-->`;
        if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} generation markers.`);
        const from = html.indexOf(start) + start.length, to = html.indexOf(end, from);
        html = html.slice(0, from) + '\n' + content + '\n    ' + html.slice(to);
    }
    return html;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const current = await readFile(pageUrl, 'utf8');
    await writeFile(pageUrl, generateHtml(current));
    console.log(`Generated ${differenceRows().length} rows, ${breakEvenRows().length} break-even rows, ${quickAnswers().length} quick answers, and ${faqEntries().length} FAQ entries.`);
}
