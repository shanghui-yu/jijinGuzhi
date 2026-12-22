---
slug: "how-long-300k-lasts-with-social-security"
title: "How Long Will $300,000 Last in Retirement With Social Security?"
seoTitle: "How Long Will $300,000 Last in Retirement With Social Security?"
h1: "How Long Will $300,000 *Last in Retirement With Social Security?*"
description: "Compare $300,000 in retirement savings with Social Security at 62, 67, or 70: years until depletion, later income gaps, and spending covered through age 94."
tag: "Retirement"
date: "2026-10-09"
updated: "2026-11-23"
readTime: 6
tool:
  name: "Retirement Withdrawal Calculator"
  href: "/en/tools/money-last.html"
cta:
  title: "Calculate the gap your savings must cover"
  text: "Change the balance, withdrawal, inflation, return, or target years."
  href: "/en/tools/money-last.html?balance=300000&withdraw=36000&infl=2.5&rate=4&target=30&oth=16800&othstart=1"
  label: "Open Withdrawal Calculator →"
note: "Educational math under stated assumptions, not a forecast. Taxes, fees, Medicare costs, health insurance before 65, spousal/survivor benefits, pensions, and other income are excluded. Not investment advice."
relatedCalculators: ["money-last.html", "retirement.html"]
relatedArticles: ["how-long-500k-lasts", "how-much-to-retire-at-60"]
guideFor: ["money-last.html"]
draft: false
format: "html"
---
<section class="guide-hero" aria-labelledby="article-title">
    <canvas class="hero-canvas" aria-hidden="true"></canvas>
    <p class="breadcrumb"><a href="/en/tools/">Calculators</a> / <a href="/en/learn/">Learn</a> / Retirement</p>
    <h1 id="article-title">How Long Will $300,000 <span>Last in Retirement With Social Security?</span></h1>
    <div class="article-meta"><span>By <a href="/en/about.html" rel="author">Xiaohui</a></span><span>Updated 2026-11-23</span><span>6 min read</span><span>Related tool: Retirement Withdrawal Calculator</span></div>
</section>

<main class="guide-main">
    <div class="article-layout">
        <article class="article-body" id="article">
            <p class="article-lead">How long will my money last with Social Security? For a person retiring at 62 with $300,000 and spending $36,000 in the first year, claiming at 62 makes savings last 17.6 years at an assumed 4% return. Waiting until 70 shortens that to 12.8 years. Yet the later claim supports higher spending through age 94 in the same model. The explanation is a larger ongoing benefit: savings run out sooner, but the income gap afterward is smaller.</p>

            <h2 id="assumptions">One annual model, three claiming ages</h2>
            <p>The starting balance is $300,000 at age 62. First-year spending is $36,000, rising 2.5% annually. At each year's start, savings pay the gap between spending and Social Security; the remaining balance then earns a constant nominal return of 4% or 6%. This matches the site's withdrawal calculator convention.</p>
            <p>The illustrative benefit at full retirement age 67 is $2,000 a month, expressed in age-62 dollars. Claiming at 62 pays 70%: $1,400 a month or $16,800 a year. Claiming at 67 pays 100%: $24,000 a year. Claiming at 70 pays 124%: $2,480 a month or $29,760 a year, before the modeled increases.</p>
            <p>Benefits rise 2.5% each year from age 62, including the waiting years. Annual benefits when payments start are therefore $16,800 at 62, $27,153.80 at 67, and $36,259.67 at 70. This is a COLA simplification; actual cost-of-living adjustments vary from year to year (for example, the official Social Security COLA for 2027 is 3.6%, based on third-quarter CPI-W). The claiming percentages follow the <a href="https://www.ssa.gov/benefits/retirement/planner/agereduction.html">SSA's early-claiming rules</a> and <a href="https://www.ssa.gov/benefits/retirement/planner/delayret.html">delayed retirement credits</a> for a full retirement age of 67.</p>
            <div class="formula">At age 62 + k: spending = $36,000 × 1.025^k<br>Benefit = $24,000 × claiming factor × 1.025^k, or $0 before claiming<br>Withdrawal = max(spending − benefit, 0)<br>If balance ≥ withdrawal: next balance = (balance − withdrawal) × (1 + return)<br>Otherwise: years covered = full years + balance ÷ withdrawal</div>
            <p>The fractional year measures the share of an annual withdrawal savings can cover; it does not simulate monthly cash flows. The model excludes taxes, fees, Medicare costs, health insurance before 65, spousal/survivor benefits, pensions, and other income.</p>

            <h2 id="duration">How long the $300,000 lasts at $36,000 spending</h2>
            <p>Before benefits begin, savings cover all spending. Afterward, they cover only the remaining gap. Each duration below includes the final partial year.</p>
            <div class="table-scroll-x"><table>
                <caption>Table 1. Savings duration from retirement at age 62</caption>
                <thead><tr><th scope="col">Claim age</th><th scope="col">First-year withdrawal from savings</th><th scope="col">Lasts at 4%</th><th scope="col">Savings run out at age (4%)</th><th scope="col">Lasts at 6%</th><th scope="col">Run out at (6%)</th></tr></thead>
                <tbody>
                    <tr><th scope="row">62</th><td>$19,200</td><td><a href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=4&amp;target=30&amp;oth=16800&amp;othstart=1">17.6 years</a></td><td>79.6</td><td><a href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=6&amp;target=30&amp;oth=16800&amp;othstart=1">21.6 years</a></td><td>83.6</td></tr>
                    <tr><th scope="row">67</th><td>$36,000 (until 67)</td><td><a href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=4&amp;target=30&amp;oth=24000&amp;othstart=6">17.1 years</a></td><td>79.1</td><td><a href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=6&amp;target=30&amp;oth=24000&amp;othstart=6">21.6 years</a></td><td>83.6</td></tr>
                    <tr><th scope="row">70</th><td>$36,000 (until 70)</td><td><a href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=4&amp;target=30&amp;oth=29760&amp;othstart=9">12.8 years</a></td><td>74.8</td><td><a href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=6&amp;target=30&amp;oth=29760&amp;othstart=9">18.6 years</a></td><td>80.6</td></tr>
                </tbody>
            </table></div>
            <p>The “until” amounts are the initial $36,000, increasing 2.5% annually during the wait. At 4%, waiting until 67 or 70 exhausts savings sooner than claiming at 62. At 6%, the 62 and 67 cases both round to 21.6 years; the 70 case lasts 18.6 years. A longer wait does not automatically extend portfolio life.</p>

            <figure style="margin:24px 0" aria-labelledby="balance-chart-caption">
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 410" width="100%" role="img" aria-labelledby="balance-chart-title balance-chart-desc" style="display:block;height:auto;background:var(--surface);font-family:var(--sans)">
<title id="balance-chart-title">$300,000 savings by Social Security claiming age at a 4% return</title>
<desc id="balance-chart-desc">Start-of-year balances from ages 62 to 90, with $36,000 first-year spending rising 2.5% annually. Claiming at 62 leaves $210,669.53 at age 70; claiming at 67 leaves $126,073.71; claiming at 70 leaves $35,756.00. All three balances reach zero before age 80 and overlap at zero thereafter. Labels connect to their shared endpoint at age 90.</desc>
<g fill="var(--text-secondary)" font-size="22">
<text x="104" y="26">Savings at year start</text>
<line x1="104" y1="310.00" x2="440" y2="310.00" stroke="var(--border)" vector-effect="non-scaling-stroke"/>
<text x="94" y="317.00" text-anchor="end">$0</text>
<line x1="104" y1="221.33" x2="440" y2="221.33" stroke="var(--border)" vector-effect="non-scaling-stroke"/>
<text x="94" y="228.33" text-anchor="end">$100K</text>
<line x1="104" y1="132.67" x2="440" y2="132.67" stroke="var(--border)" vector-effect="non-scaling-stroke"/>
<text x="94" y="139.67" text-anchor="end">$200K</text>
<line x1="104" y1="44.00" x2="440" y2="44.00" stroke="var(--border)" vector-effect="non-scaling-stroke"/>
<text x="94" y="51.00" text-anchor="end">$300K</text>
<line x1="104.00" y1="310" x2="104.00" y2="317" stroke="var(--border)"/>
<text x="104.00" y="343" text-anchor="middle">62</text>
<line x1="164.00" y1="310" x2="164.00" y2="317" stroke="var(--border)"/>
<text x="164.00" y="343" text-anchor="middle">67</text>
<line x1="200.00" y1="310" x2="200.00" y2="317" stroke="var(--border)"/>
<text x="200.00" y="343" text-anchor="middle">70</text>
<line x1="260.00" y1="310" x2="260.00" y2="317" stroke="var(--border)"/>
<text x="260.00" y="343" text-anchor="middle">75</text>
<line x1="320.00" y1="310" x2="320.00" y2="317" stroke="var(--border)"/>
<text x="320.00" y="343" text-anchor="middle">80</text>
<line x1="380.00" y1="310" x2="380.00" y2="317" stroke="var(--border)"/>
<text x="380.00" y="343" text-anchor="middle">85</text>
<line x1="440.00" y1="310" x2="440.00" y2="317" stroke="var(--border)"/>
<text x="440.00" y="343" text-anchor="middle">90</text>
<text x="272" y="387" text-anchor="middle">Age</text>
</g>
<path data-claim-age="62" d="M104.00,44.00 L116.00,51.06 L128.00,58.86 L140.00,67.41 L152.00,76.77 L164.00,86.99 L176.00,98.10 L188.00,110.15 L200.00,123.21 L212.00,137.31 L224.00,152.51 L236.00,168.87 L248.00,186.46 L260.00,205.33 L272.00,225.55 L284.00,247.19 L296.00,270.32 L308.00,295.01 L320.00,310.00 L332.00,310.00 L344.00,310.00 L356.00,310.00 L368.00,310.00 L380.00,310.00 L392.00,310.00 L404.00,310.00 L416.00,310.00 L428.00,310.00 L440.00,310.00" fill="none" stroke="var(--primary)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
<path d="M440,310 L460,310 L472,266 L484,266" fill="none" stroke="var(--primary)" vector-effect="non-scaling-stroke"/>
<text x="490" y="273" fill="var(--primary)" font-size="22" font-weight="600">Claim 62</text>
<path data-claim-age="67" d="M104.00,44.00 L116.00,66.56 L128.00,90.85 L140.00,116.96 L152.00,144.98 L164.00,175.03 L176.00,182.15 L188.00,189.87 L200.00,198.21 L212.00,207.23 L224.00,216.93 L236.00,227.38 L248.00,238.59 L260.00,250.62 L272.00,263.49 L284.00,277.27 L296.00,291.99 L308.00,307.69 L320.00,310.00 L332.00,310.00 L344.00,310.00 L356.00,310.00 L368.00,310.00 L380.00,310.00 L392.00,310.00 L404.00,310.00 L416.00,310.00 L428.00,310.00 L440.00,310.00" fill="none" stroke="var(--text-secondary)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" stroke-dasharray="8 5"/>
<path d="M440,310 L460,310 L472,310 L484,310" fill="none" stroke="var(--text-secondary)" vector-effect="non-scaling-stroke"/>
<text x="490" y="317" fill="var(--text-secondary)" font-size="22" font-weight="600">Claim 67</text>
<path data-claim-age="70" d="M104.00,44.00 L116.00,66.56 L128.00,90.85 L140.00,116.96 L152.00,144.98 L164.00,175.03 L176.00,207.19 L188.00,241.57 L200.00,278.30 L212.00,284.04 L224.00,290.19 L236.00,296.76 L248.00,303.78 L260.00,310.00 L272.00,310.00 L284.00,310.00 L296.00,310.00 L308.00,310.00 L320.00,310.00 L332.00,310.00 L344.00,310.00 L356.00,310.00 L368.00,310.00 L380.00,310.00 L392.00,310.00 L404.00,310.00 L416.00,310.00 L428.00,310.00 L440.00,310.00" fill="none" stroke="var(--danger)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" stroke-dasharray="2 5"/>
<path d="M440,310 L460,310 L472,354 L484,354" fill="none" stroke="var(--danger)" vector-effect="non-scaling-stroke"/>
<text x="490" y="361" fill="var(--danger)" font-size="22" font-weight="600">Claim 70</text>
</svg>
                <figcaption id="balance-chart-caption">Start-of-year savings at a constant 4% return, ages 62–90. Waiting draws down savings faster. The three lines overlap at $0 after depletion; endpoint labels are separated for readability. Table 1 gives the fractional depletion ages.</figcaption>
            </figure>
            <p>At the start of age 67, the early claimant has $251,518.14 left; either waiting case has $152,225.13. At age 70, balances are $210,669.53 for claiming at 62, $126,073.71 for claiming at 67, and $35,756.00 for claiming at 70. The last case has already funded eight years entirely from savings.</p>

            <h2 id="later-gap">What remains after savings reach zero?</h2>
            <p>At age 85, the spending need is $63,525.98. Savings are gone in all six scenarios, but Social Security continues. Because spending and benefits both rise 2.5%, each benefit's share of spending stays constant after claiming. These gaps are the same at either assumed return.</p>
            <div class="table-scroll-x"><table>
                <caption>Table 2. Annual spending gap at age 85, after savings are depleted</caption>
                <thead><tr><th scope="col">Claim age</th><th scope="col">Spending need</th><th scope="col">Social Security covers</th><th scope="col">Annual shortfall</th></tr></thead>
                <tbody>
                    <tr><th scope="row">62</th><td>$63,525.98</td><td>47%</td><td>$33,880.53</td></tr>
                    <tr><th scope="row">67</th><td>$63,525.98</td><td>67%</td><td>$21,175.33</td></tr>
                    <tr><th scope="row">70</th><td>$63,525.98</td><td>83%</td><td>$11,011.17</td></tr>
                </tbody>
            </table></div>
            <p>Coverage percentages are rounded to whole percentages from $16,800 ÷ $36,000, $24,000 ÷ $36,000, and $29,760 ÷ $36,000. Shortfalls retain cents. A zero portfolio is not zero income, and the depletion date alone misses how much spending remains uncovered.</p>
            <div class="callout"><p>At the same $36,000 starting spending, delaying benefits drains the savings sooner in these examples, while leaving a smaller ongoing gap. Comparing spending that can be fully covered over the same horizon answers a different question.</p></div>

            <h2 id="spending-through-94">Maximum spending covered through age 94</h2>
            <p>This comparison lowers starting spending until savings plus benefits can pay every year's need in full from 62 through 94: 33 annual withdrawals, including age 94. Spending still rises 2.5% each year. Monthly amounts are the first-year annual amounts expressed per month.</p>
            <div class="table-scroll-x"><table>
                <caption>Table 3. Maximum first-year spending fully covered through age 94</caption>
                <thead><tr><th scope="col">Claim age</th><th scope="col">At 4%</th><th scope="col">Per month</th><th scope="col">At 6%</th><th scope="col">Per month</th></tr></thead>
                <tbody>
                    <tr><th scope="row">62</th><td>$28,160.86</td><td>$2,346.74</td><td>$31,589.27</td><td>$2,632.44</td></tr>
                    <tr><th scope="row">67</th><td>$30,945.73</td><td>$2,578.81</td><td>$33,251.53</td><td>$2,770.96</td></tr>
                    <tr><th scope="row">70</th><td>$32,547.12</td><td>$2,712.26</td><td>$34,082.90</td><td>$2,840.24</td></tr>
                </tbody>
            </table></div>
            <p>Later claiming supports higher sustainable spending over this fixed horizon under either return assumption. “Sustainable” here means fully paid within the model, with no required reserve afterward. It is not a safe-spending guarantee. Variable returns, a longer life, or unexpected expenses can change the result.</p>

            <h2 id="calculator">Use an inflation calculator for the income gap</h2>
            <p>For a retirement savings calculator with inflation, the relevant withdrawal is spending minus income. The <a href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=4&amp;target=30&amp;oth=16800&amp;othstart=1">claim-at-62 example</a> uses $300,000, producing a $19,200 first-year portfolio withdrawal, with 2.5% yearly increases and 4% return: 17.6 years. Changing the <a href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=6&amp;target=30&amp;oth=16800&amp;othstart=1">return to 6%</a> gives 21.6 years.</p>
            <p>Use the optional other income and start-year fields to reproduce the waiting cases, where the gap changes when benefits start. For the separate question “how long will 500k last in retirement,” the <a href="/en/learn/how-long-500k-lasts.html">$500,000 article</a> compares withdrawal amounts without Social Security. The <a href="/en/learn/how-much-to-retire-at-60.html">retiring-at-60 example</a> examines a different starting age.</p>
            <p>The right claiming choice depends on health, life expectancy, marriage and survivor benefits, taxes, and other income. These tables do not recommend an age. Readers can get their own benefit estimates at <a href="https://www.ssa.gov/myaccount/">my Social Security</a> and review the <a href="https://www.ssa.gov/benefits/retirement/planner/agereduction.html">SSA's early and delayed claiming guidance</a>.</p>

            <section class="faq" aria-labelledby="faq">
                <h2 id="faq">FAQ</h2>
                <details><summary>Is $300K enough to retire at 62?</summary><p>There is no single answer. At $36,000 first-year spending, none of these scenarios covers every year's need through 94. Table 3 shows lower starting spending that is fully covered under the stated assumptions. Actual expenses, benefits, taxes, and lifespan matter.</p></details>
                <details><summary>Does delaying Social Security make savings last longer?</summary><p>No in these examples: waiting uses more savings upfront and generally shortens portfolio life. At 6%, the 62 and 67 cases round to the same duration. Delaying leaves a smaller ongoing income gap and supports higher spending through 94 in this model.</p></details>
                <details><summary>How much can I withdraw from $300K per year?</summary><p>At 62, $36,000 spending minus $16,800 in benefits requires a $19,200 first-year withdrawal. Waiting requires the full $36,000 initially. Table 3 lists total spending supported through 94, not withdrawals from savings alone; withdrawals equal the spending gap each year.</p></details>
                <details><summary>Does the calculator include Social Security automatically?</summary><p>No. Enter spending and optional Social Security income separately. The $19,200 gap reproduces claiming at 62 because spending and benefits grow at the same rate. For a later benefit start, choose the year when income begins.</p></details>
            </section>

            <div class="article-cta">
                <div><strong>Calculate the gap your savings must cover</strong><span>Change the balance, withdrawal, inflation, return, or target years.</span></div>
                <a class="cta-btn" href="/en/tools/money-last.html?balance=300000&amp;withdraw=36000&amp;infl=2.5&amp;rate=4&amp;target=30&amp;oth=16800&amp;othstart=1">Open Withdrawal Calculator →</a>
            </div>
            <p class="article-note">Educational math under stated assumptions, not a forecast. Taxes, fees, Medicare costs, health insurance before 65, spousal/survivor benefits, pensions, and other income are excluded. Not investment advice.</p>
        </article>

        <aside class="article-aside" aria-label="Article contents and related calculators">
            <nav class="aside-card" aria-label="On this page"><h2 id="on-this-page">On this page</h2><ol>
                <li><a href="#assumptions">Define the annual model</a></li>
                <li><a href="#duration">Compare savings duration</a></li>
                <li><a href="#later-gap">See the later income gap</a></li>
                <li><a href="#spending-through-94">Cover spending through 94</a></li>
                <li><a href="#calculator">Calculate the income gap</a></li>
                <li><a href="#faq">FAQ</a></li>
            </ol></nav>
            <div class="aside-card"><h2 id="related-calculators">Related calculators</h2><ul>
                <li><a href="/en/tools/money-last.html">Retirement Withdrawal Calculator</a></li>
                <li><a href="/en/tools/retirement.html">Retirement Savings Calculator</a></li>
            </ul></div>
            <div class="aside-card"><h2 id="related-articles">Related articles</h2><ul>
                <li><a href="/en/learn/how-long-500k-lasts.html">How Long Will $500,000 Last in Retirement?</a></li>
                <li><a href="/en/learn/how-much-to-retire-at-60.html">How Much Do You Need to Retire at 60?</a></li>
            </ul></div>
        </aside>
    </div>
</main>
