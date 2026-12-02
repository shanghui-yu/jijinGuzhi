---
slug: "fire-number"
title: "How to Calculate Your FIRE Number"
h1: "How to Calculate Your FIRE Number *(and How Your Savings Rate Sets the Timeline)*"
description: "Calculate a FIRE target from annual spending and a withdrawal rate. Compare savings rates at a 5% real return, with year-end contributions and reproducible examples."
tag: "Retirement"
date: "2026-10-03"
updated: "2026-10-03"
readTime: 5
tool:
  name: "FIRE Calculator"
  href: "/en/tools/fire.html"
cta:
  title: "Estimate your FIRE number and timeline"
  text: "Change spending, assets, savings, or the real return."
  href: "/en/tools/fire.html?age=30&spending=40000&withdrawal=4&assets=0&savings=40000&rate=5"
  label: "Open FIRE Calculator →"
note: "Educational estimate in today's dollars. Returns and withdrawal rates are assumptions, not guarantees. Not investment advice."
relatedCalculators: ["fire.html", "money-last.html"]
relatedArticles: ["coast-fire-number","how-long-500k-lasts"]
guideFor: []
draft: false
format: "html"
---
<section class="guide-hero" aria-labelledby="article-title">
    <canvas class="hero-canvas" aria-hidden="true"></canvas>
    <p class="breadcrumb"><a href="/en/tools/">Calculators</a> / <a href="/en/learn/">Learn</a> / Retirement</p>
    <h1 id="article-title">How to Calculate Your FIRE Number <span>(and How Your Savings Rate Sets the Timeline)</span></h1>
    <div class="article-meta"><span>By <a href="/en/about.html" rel="author">Xiaohui</a></span><span>Updated 2026-10-03</span><span>5 min read</span><span>Related tool: FIRE Calculator</span></div>
</section>

<main class="guide-main">
    <div class="article-layout">
        <article class="article-body" id="article">
            <p class="article-lead">Your FIRE number is a portfolio target based on annual spending and a chosen withdrawal rate. Your savings rate helps determine how long it takes to build that portfolio. These are linked decisions: saving more increases annual contributions and, when income stays fixed, lowers the spending amount the portfolio must support.</p>

            <h2 id="target">Calculate the target from spending</h2>
            <p>Divide annual spending by the withdrawal rate expressed as a decimal. At 4%, the target is 25 times spending. At 3.5%, it is about 28.57 times spending; at 3%, about 33.33 times. A lower withdrawal assumption requires a larger portfolio for the same spending.</p>
            <div class="formula">FIRE number = annual spending ÷ withdrawal rate<br>At 4%: target = annual spending × 25</div>
            <p>The table shows spending-based targets, without predicting a retirement outcome. Click either target to reproduce it in the calculator. The links use the same starting-age, asset, savings, and return settings so that only spending and withdrawal rate change.</p>
            <div class="table-scroll-x"><table>
                <thead><tr><th scope="col">Annual spending</th><th scope="col">Target at 4%</th><th scope="col">Target at 3.5%</th></tr></thead>
                <tbody>
                    <tr><td>$30,000.00</td><td><a href="/en/tools/fire.html?age=30&amp;spending=30000&amp;withdrawal=4&amp;assets=0&amp;savings=40000&amp;rate=5">$750,000.00</a></td><td><a href="/en/tools/fire.html?age=30&amp;spending=30000&amp;withdrawal=3.5&amp;assets=0&amp;savings=40000&amp;rate=5">$857,142.86</a></td></tr>
                    <tr><td>$40,000.00</td><td><a href="/en/tools/fire.html?age=30&amp;spending=40000&amp;withdrawal=4&amp;assets=0&amp;savings=40000&amp;rate=5">$1,000,000.00</a></td><td><a href="/en/tools/fire.html?age=30&amp;spending=40000&amp;withdrawal=3.5&amp;assets=0&amp;savings=40000&amp;rate=5">$1,142,857.14</a></td></tr>
                    <tr><td>$60,000.00</td><td><a href="/en/tools/fire.html?age=30&amp;spending=60000&amp;withdrawal=4&amp;assets=0&amp;savings=40000&amp;rate=5">$1,500,000.00</a></td><td><a href="/en/tools/fire.html?age=30&amp;spending=60000&amp;withdrawal=3.5&amp;assets=0&amp;savings=40000&amp;rate=5">$1,714,285.71</a></td></tr>
                    <tr><td>$80,000.00</td><td><a href="/en/tools/fire.html?age=30&amp;spending=80000&amp;withdrawal=4&amp;assets=0&amp;savings=40000&amp;rate=5">$2,000,000.00</a></td><td><a href="/en/tools/fire.html?age=30&amp;spending=80000&amp;withdrawal=3.5&amp;assets=0&amp;savings=40000&amp;rate=5">$2,285,714.29</a></td></tr>
                </tbody>
            </table></div>
            <p>Spending here means the annual amount the portfolio must support. Keep taxes, fees, and any other income in mind when choosing that input. The simple model does not separately calculate those items, so the result is only as useful as the spending assumption.</p>

            <h2 id="assumptions">Define the savings timeline</h2>
            <p>To isolate the effect of the savings rate, the following comparison starts with no invested assets and holds the real return and withdrawal rate constant. Each contribution is added at year end, after the existing portfolio earns that year's return.</p>
            <ul>
                <li>Starting invested assets: $0.00.</li>
                <li>Annual savings = take-home income × savings rate.</li>
                <li>Annual spending = take-home income × (1 − savings rate).</li>
                <li>Assumed annual real return: 5%, after inflation.</li>
                <li>Withdrawal rate: 4%, so the target is annual spending × 25.</li>
                <li>Savings and spending stay constant in today's dollars; no withdrawals occur while saving.</li>
                <li>The timeline is the first whole year in which the portfolio reaches or exceeds the target.</li>
            </ul>
            <div class="formula">V_y = V_(y−1) × (1 + r) + annual savings<br>Years to FIRE = first y with V_y ≥ annual spending × 25</div>
            <p>Using a real return keeps the portfolio and target on the same purchasing-power basis. Do not subtract inflation again from that return. This comparison assumes steady growth and contributions, which makes it useful for understanding the relationship rather than forecasting the market.</p>

            <h2 id="savings">Compare the savings-rate timelines</h2>
            <p>Every link uses $80,000.00 of annual take-home pay and a starting age of 30. Spending and savings change with the rate. Click the rate to reproduce the years shown; the calculator also displays the corresponding FIRE target.</p>
            <div class="table-scroll-x"><table>
                <thead><tr><th scope="col">Savings rate</th><th scope="col">Years to FIRE</th></tr></thead>
                <tbody>
                    <tr><td><a href="/en/tools/fire.html?age=30&amp;spending=72000&amp;withdrawal=4&amp;assets=0&amp;savings=8000&amp;rate=5">10%</a></td><td>52 years</td></tr>
                    <tr><td><a href="/en/tools/fire.html?age=30&amp;spending=64000&amp;withdrawal=4&amp;assets=0&amp;savings=16000&amp;rate=5">20%</a></td><td>37 years</td></tr>
                    <tr><td><a href="/en/tools/fire.html?age=30&amp;spending=56000&amp;withdrawal=4&amp;assets=0&amp;savings=24000&amp;rate=5">30%</a></td><td>28 years</td></tr>
                    <tr><td><a href="/en/tools/fire.html?age=30&amp;spending=48000&amp;withdrawal=4&amp;assets=0&amp;savings=32000&amp;rate=5">40%</a></td><td>22 years</td></tr>
                    <tr><td><a href="/en/tools/fire.html?age=30&amp;spending=40000&amp;withdrawal=4&amp;assets=0&amp;savings=40000&amp;rate=5">50%</a></td><td>17 years</td></tr>
                    <tr><td><a href="/en/tools/fire.html?age=30&amp;spending=32000&amp;withdrawal=4&amp;assets=0&amp;savings=48000&amp;rate=5">60%</a></td><td>13 years</td></tr>
                    <tr><td><a href="/en/tools/fire.html?age=30&amp;spending=24000&amp;withdrawal=4&amp;assets=0&amp;savings=56000&amp;rate=5">70%</a></td><td>9 years</td></tr>
                </tbody>
            </table></div>
            <p>The rate changes both sides of the problem. More savings adds money faster, while lower spending reduces the target. The table's shorter timelines therefore reflect more than the contribution increase alone.</p>
            <div class="callout"><p>Try it: <a href="/en/tools/fire.html?age=30&amp;spending=40000&amp;withdrawal=4&amp;assets=0&amp;savings=40000&amp;rate=5">open the 50% savings-rate example</a>. With $80,000.00 of take-home pay, annual spending and annual savings are each $40,000.00. Starting from $0.00 at a 5% real return, the portfolio reaches the 4% withdrawal target in 17 years.</p></div>
            <p>The calculator tests the portfolio after each annual contribution. A rounded display value is not what triggers the milestone; the underlying balance must reach the target. Monthly contributions or a different contribution timing would use a different model.</p>

            <h2 id="scale">Why the result does not depend on income level</h2>
            <p>With no starting assets, the same savings rate, and the same real return, income scales out of the calculation. Multiplying income by any factor multiplies annual savings, annual spending, the target, and the portfolio path by that same factor. The crossing year stays the same.</p>
            <p>This is a mathematical property of the stated assumptions. It does not say that maintaining a particular savings rate is equally easy at every income. Actual expenses, household needs, and changing income affect whether the assumed spending and contribution amounts are feasible.</p>

            <h2 id="limits">Use the target as a planning estimate</h2>
            <p>The 4% rule comes from Bengen's 1994 research and the Trinity study of 1998, based on historical US returns. The approach starts with an initial withdrawal and adjusts the dollar amount for inflation. It does not mean withdrawing that percentage of the changing balance each year.</p>
            <p>Historical results are not a guarantee. Returns vary, retirement length differs, and spending can change. A constant-return savings model does not simulate the order of returns or withdrawals after financial independence. Use the <a href="/en/tools/money-last.html">retirement withdrawal calculator</a> to explore the spending phase.</p>
            <p>If your goal is to stop new retirement contributions while continuing to cover current expenses, <a href="/en/learn/coast-fire-number.html">Coast FIRE</a> asks a different question. It estimates whether assets already invested could grow to the future retirement target without further saving.</p>

            <div class="article-cta">
                <div><strong>Estimate your FIRE number and timeline</strong><span>Change spending, assets, savings, or the real return.</span></div>
                <a class="cta-btn" href="/en/tools/fire.html?age=30&amp;spending=40000&amp;withdrawal=4&amp;assets=0&amp;savings=40000&amp;rate=5">Open FIRE Calculator →</a>
            </div>
            <p class="article-note">Educational estimate in today's dollars. Returns and withdrawal rates are assumptions, not guarantees. Not investment advice.</p>
        </article>

        <aside class="article-aside" aria-label="Article contents and related calculators">
            <nav class="aside-card" aria-label="On this page"><h2 id="on-this-page">On this page</h2><ol>
                <li><a href="#target">Calculate the spending target</a></li>
                <li><a href="#assumptions">Define the timeline assumptions</a></li>
                <li><a href="#savings">Compare savings rates</a></li>
                <li><a href="#scale">See why income scales out</a></li>
                <li><a href="#limits">Understand the planning limits</a></li>
            </ol></nav>
            <div class="aside-card"><h2 id="related-calculators">Related calculators</h2><ul>
                <li><a href="/en/tools/fire.html">FIRE Calculator</a></li>
                <li><a href="/en/tools/money-last.html">Retirement Withdrawal Calculator</a></li>
            </ul></div>
            <div class="aside-card"><h2 id="related-articles">Related articles</h2><ul>
                <li><a href="/en/learn/coast-fire-number.html">Calculate your Coast FIRE number</a></li>
                <li><a href="/en/learn/how-long-500k-lasts.html">How long retirement savings last</a></li>
            </ul></div>
        </aside>
    </div>
</main>
