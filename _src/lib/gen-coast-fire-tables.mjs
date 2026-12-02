import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pageUrl = new URL('../../en/tools/coast-fire.html', import.meta.url);
export const ages = [25, 30, 35, 40, 45, 50, 55];
export const fireNumbers = [1000000, 1500000, 2000000];
export const realReturns = [0.04, 0.05, 0.06, 0.07];
export const coastNumber = (age, fireNumber = 1000000, rate = 0.05) => fireNumber / (1 + rate) ** (65 - age);
export const money = value => '$' + Math.round(value).toLocaleString('en-US');
export const coastRows = () => ages.map(age => ({ age, cells: fireNumbers.map(target => Math.round(coastNumber(age, target))) }));
export const sensitivityRows = () => ages.map(age => ({ age, cells: realReturns.map(rate => Math.round(coastNumber(age, 1000000, rate))) }));
export const chartData = () => Array.from({ length: 40 }, (_, i) => ({ age: 25 + i, value: coastNumber(25 + i) }));
export const title = 'Coast FIRE Calculator & Chart by Age - Holdings Vista';
export const description = `Explore the Coast FIRE calculator and chart by age: at 30, ${money(coastNumber(30))} invested today could grow to $1M by 65 at a 5% real return with no more contributions.`;

export const quickAnswers = () => [[30, 1000000], [40, 1000000], [35, 1500000]].map(([age, target]) => {
    // Keep the unrounded threshold in the link so rounding down cannot put the example below Coast FIRE.
    const params = new URLSearchParams({ age, retire: 65, spending: target * 0.04, wr: 4, assets: coastNumber(age, target), savings: 0, rate: 5 });
    return {
        text: `At ${age}, you need ${money(coastNumber(age, target))} invested today to coast to $${target / 1000000}M by 65 at a 5% real return, with no further contributions.`,
        href: `?${params}#calc`
    };
});

export const faqEntries = () => [
    ['How much do I need to coast FIRE at 30?', `At age 30, you need about ${money(coastNumber(30))} invested today to reach a $1,000,000 FIRE number at age 65, assuming a constant 5% real return after inflation and no further contributions. For a $1,500,000 target, the coast number is ${money(coastNumber(30, 1500000))}. The target depends on your retirement spending and withdrawal rate; returns are not guaranteed.`],
    ['What does a Coast FIRE chart show?', `A Coast FIRE chart shows how much you need invested at each current age to reach a retirement target through growth alone, without further contributions. For a $1,000,000 target at age 65 and a 5% real return, the amount rises from ${money(coastNumber(25))} at 25 to ${money(coastNumber(55))} at 55 because there are fewer years for compounding. All amounts are in today’s dollars; changing the return assumption changes the coast number.`]
];

function renderChart() {
    const x = age => 132 + (age - 25) / 39 * 444;
    const y = value => 302 - value / 1000000 * 262;
    const grid = [0, 250000, 500000, 750000, 1000000].map(value => `                <line x1="132" y1="${y(value)}" x2="576" y2="${y(value)}" stroke="#17664b" stroke-opacity="0.15"/>
                <text x="120" y="${y(value) + 6}" text-anchor="end">${money(value)}</text>`).join('\n');
    const ticks = [25, 35, 45, 55, 64].map(age => `                <text x="${x(age).toFixed(2)}" y="333" text-anchor="middle">${age}</text>`).join('\n');
    const points = chartData().map(({ age, value }) => `${x(age).toFixed(2)},${y(value).toFixed(2)}`).join(' ');
    return `        <figure style="margin:28px 0 0">
            <svg id="coast-fire-chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 380" width="100%" style="display:block;max-width:min(100%,640px);height:auto" role="img" aria-labelledby="coast-chart-title coast-chart-desc" aria-describedby="coast-chart-caption">
                <title id="coast-chart-title">Coast FIRE chart by age: $1,000,000 at 65 with a 5% real return</title>
                <desc id="coast-chart-desc">The line plots the amount needed today for every age from 25 to 64, rising from ${money(coastNumber(25))} to ${money(coastNumber(64))}. It assumes retirement at 65, a constant 5% real return after inflation, and no further contributions.</desc>
                <g fill="#17664b" font-size="19" font-family="inherit">
                <text x="0" y="22">Invested today (today’s dollars)</text>
${grid}
                <path d="M132 40V302H576" fill="none" stroke="#17664b"/>
${ticks}
                <text x="354" y="370" text-anchor="middle">Current age (years)</text>
                </g>
                <polyline points="${points}" fill="none" stroke="#d19a4f" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
            </svg>
            <figcaption id="coast-chart-caption"><p>Coast FIRE chart for a $1,000,000 target at 65: the amount needed rises from ${money(coastNumber(25))} at age 25 to ${money(coastNumber(64))} at 64. The line includes every year, assumes a 5% real return and no further contributions, and uses today’s dollars.</p></figcaption>
        </figure>`;
}

export function renderSection() {
    const rowsHtml = (rows, prefix) => rows.map(({ age, cells }) => `                <tr id="${prefix}-${age}"><th scope="row">${age}</th>${cells.map(value => `<td>${money(value)}</td>`).join('')}</tr>`).join('\n');
    return `    <section class="guide-section" aria-labelledby="coast-table-title">
        <!-- Regenerate both tables, the SVG chart, quick answers, FAQ examples, and metadata: node _src/lib/gen-coast-fire-tables.mjs, then node _src/build.mjs. -->
        <div class="section-head"><span class="section-no">02</span><div><h2 id="coast-table-title">Coast FIRE chart: how much you need invested today</h2><p>Compare your current age and retirement target.</p></div></div>
        <p>Assumptions: retire at 65, earn a constant 5% real return (after inflation), and make no further contributions. Each cell is the FIRE number ÷ 1.05^(65 − current age), rounded to the nearest whole dollar. All amounts are in today’s dollars.</p>
        <div class="table-wrap" role="region" aria-label="Coast FIRE number by current age and FIRE target at a 5% real return" tabindex="0"><table>
            <thead><tr><th scope="col">Current age</th>${fireNumbers.map(target => `<th scope="col">${money(target)} FIRE number</th>`).join('')}</tr></thead>
            <tbody>
${rowsHtml(coastRows(), 'coast-age')}
            </tbody>
        </table></div>
        <h3 style="margin-top:28px">How the real return changes your Coast FIRE number</h3>
        <p>Each column assumes a $1,000,000 FIRE number at 65 and no further contributions, with a different constant real return after inflation. Each cell is $1,000,000 ÷ (1 + real return)^(65 − current age), rounded to the nearest dollar in today’s purchasing power.</p>
        <div class="table-wrap" role="region" aria-label="Coast FIRE number for a $1,000,000 target by age and real return" tabindex="0"><table>
            <thead><tr><th scope="col">Current age</th>${realReturns.map(rate => `<th scope="col">${(rate * 100).toFixed(0)}% real return</th>`).join('')}</tr></thead>
            <tbody>
${rowsHtml(sensitivityRows(), 'coast-return-age')}
            </tbody>
        </table></div>
${renderChart()}
        <h3 style="margin-top:28px">Quick answers</h3>
        <ul>
${quickAnswers().map(({ text, href }) => `            <li><a href="${href.replaceAll('&', '&amp;')}" rel="nofollow">${text}</a></li>`).join('\n')}
        </ul>
    </section>`;
}

export function generateHtml(html) {
    const faq = faqEntries().map(([question, answer]) => `        <details><summary>${question}</summary><p>${answer}</p></details>`).join('\n');
    for (const [name, content] of [['table', renderSection()], ['faq', faq]]) {
        const start = `<!--coast-fire:${name}-->`, end = `<!--/coast-fire:${name}-->`;
        if (!html.includes(start) || !html.includes(end)) throw new Error(`Missing ${name} generation markers.`);
        const from = html.indexOf(start) + start.length, to = html.indexOf(end, from);
        html = html.slice(0, from) + '\n' + content + '\n    ' + html.slice(to);
    }
    return html.replace(/<title>[^<]*<\/title>/, `<title>${title.replaceAll('&', '&amp;')}</title>`)
        .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${description}">`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    await writeFile(pageUrl, generateHtml(await readFile(pageUrl, 'utf8')));
    console.log('Generated 7 FIRE-target rows, 7 return-sensitivity rows, 40 SVG points, 3 quick answers, and 2 FAQ examples.');
    for (const [headers, rows] of [[fireNumbers.map(money), coastRows()], [realReturns.map(rate => `${(rate * 100).toFixed(0)}%`), sensitivityRows()]]) {
        console.log(['| Current age | ' + headers.join(' | ') + ' |', '| --- | ' + headers.map(() => '---:').join(' | ') + ' |', ...rows.map(({ age, cells }) => `| ${age} | ${cells.map(money).join(' | ')} |`)].join('\n'));
    }
    for (const { text } of quickAnswers()) console.log(text);
    console.log(`Title: ${title}\nDescription: ${description}`);
}
