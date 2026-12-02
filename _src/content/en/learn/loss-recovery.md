---
slug: "loss-recovery"
title: "Why a 50% loss needs a 100% gain to break even"
h1: "Why a 50% loss needs *a 100% gain to break even*"
seoTitle: "Why a 50% Loss Needs a 100% Gain to Break Even - Holdings Vista"
description: "Understand the changing base behind loss recovery, compare hypothetical losses from 10% to 80%, and calculate recovery time under explicitly assumed annual returns."
cardTitle: "Why a 50% Loss Needs a 100% Gain to Break Even"
tag: "Returns"
date: "2026-10-02"
updated: "2026-10-02"
readTime: 5
tool:
  name: "Return Calculator"
  href: "/en/tools/return.html"
cta:
  title: "Check the gain needed to recover"
  text: "Compare a hypothetical loss with different assumed future returns."
  href: "/en/tools/return.html?buy=10000&sell=5000&days=365&loss=50&expect=8"
  label: "Open Return Calculator →"
note: "Losses and returns are hypothetical assumptions for mathematical illustration. Recovery times exclude costs, taxes, and cash flows and do not represent actual or future investment performance. For educational purposes only. Not investment advice."
relatedCalculators: ["return.html", "compound.html", "dca.html"]
relatedArticles: []
guideFor: []
draft: false
format: "html"
zh: "/learn/recover-loss.html"
---
<section class="guide-hero" aria-labelledby="article-title">
    <canvas class="hero-canvas" aria-hidden="true"></canvas>
    <p class="breadcrumb"><a href="/en/tools/">Calculators</a> / <a href="/en/learn/">Learn</a> / Returns</p>
    <h1 id="article-title">Why a 50% loss needs <span>a 100% gain to break even</span></h1>
    <div class="article-meta"><span>By <a href="/en/about.html" rel="author">Xiaohui</a></span><span>Updated 2026-10-02</span><span>5 min read</span><span>Related tool: Return Calculator</span></div>
</section>

<main class="guide-main">
    <div class="article-layout">
        <article class="article-body" id="article">
            <p class="article-lead">A percentage loss and an equal percentage gain do not cancel out. The loss is measured against the starting balance, while the later gain is measured against the smaller balance that remains. This change in base makes the required recovery gain larger than the original loss percentage. The relationship is arithmetic, not a prediction about whether recovery will happen. It helps distinguish a balance target from an assumption about future returns.</p>

            <h2 id="base">The percentage base changes after a loss</h2>
            <p>Start with a hypothetical $10,000 balance and assume a 50% loss. The remaining balance is $5,000. If that smaller balance then earns an assumed 50% gain, it rises to $7,500. It is still $2,500 below the original amount. The gain percentage looks equal to the loss percentage, but it was applied to less money.</p>
            <p>To return from $5,000 to $10,000, the remaining balance has to double. That requires a 100% gain on the remaining $5,000. There is no missing money in the calculation: the required cash increase is measured against the balance available to earn it.</p>
            <p>The same reasoning applies to a single investment or an entire account, provided you define the starting balance and current balance consistently. If deposits or withdrawals occurred between those dates, the simple balance ratio no longer isolates investment performance. Cash entering or leaving the account needs to be accounted for separately.</p>
            <p>Break even here means restoring the original nominal balance, with no intervening cash flows. It does not include transaction costs, taxes, or a target for purchasing power. Those would change the target amount and need additional inputs beyond this example.</p>

            <h2 id="required-gain">Calculate the required gain</h2>
            <div class="formula">Required recovery gain = 1 / (1 − L) − 1</div>
            <p>L is the loss expressed as a decimal. After that loss, the account holds the fraction (1 − L) of its original balance. Dividing the original balance by the remaining balance gives the required growth multiplier. Subtracting the starting multiplier gives the gain, which can then be expressed as a percentage.</p>
            <p>The table uses hypothetical losses and assumes no further deposits or withdrawals. The remaining balance is shown as a percentage of the original amount. Recovery gains are calculated from the remaining amount, not from the original amount. The time columns assume constant positive annual returns, with all returns reinvested.</p>
            <div class="table-scroll-x"><table>
                <thead><tr><th scope="col">Hypothetical loss</th><th scope="col">Remaining</th><th scope="col">Required gain</th><th scope="col">Years: assumed 4%</th><th scope="col">Years: assumed 8%</th></tr></thead>
                <tbody>
                    <tr><td>10%</td><td>90%</td><td>11.11%</td><td>2.69</td><td>1.37</td></tr>
                    <tr><td>20%</td><td>80%</td><td>25.00%</td><td>5.69</td><td>2.90</td></tr>
                    <tr><td>30%</td><td>70%</td><td>42.86%</td><td>9.09</td><td>4.63</td></tr>
                    <tr><td>40%</td><td>60%</td><td>66.67%</td><td>13.02</td><td>6.64</td></tr>
                    <tr><td>50%</td><td>50%</td><td>100.00%</td><td>17.67</td><td>9.01</td></tr>
                    <tr><td>60%</td><td>40%</td><td>150.00%</td><td>23.36</td><td>11.91</td></tr>
                    <tr><td>70%</td><td>30%</td><td>233.33%</td><td>30.70</td><td>15.64</td></tr>
                    <tr><td>80%</td><td>20%</td><td>400.00%</td><td>41.04</td><td>20.91</td></tr>
                </tbody>
            </table></div>
            <p>The relationship is nonlinear. A hypothetical 10% loss needs an 11.11% recovery gain, while a hypothetical 80% loss needs a 400.00% gain. As the remaining balance gets smaller, the original target becomes a larger multiple of what remains. Gains and years are rounded to two decimal places after calculation.</p>

            <h2 id="recovery-time">Translate the target into an assumed recovery time</h2>
            <div class="formula">Years to recover = ln(1 / (1 − L)) / ln(1 + g)</div>
            <p>Here g is the assumed effective annual return as a decimal. The numerator describes the growth multiplier needed to recover. The denominator describes the assumed annual compound growth factor. Their ratio gives a mathematical time estimate under steady growth, without additional contributions.</p>
            <p>For a hypothetical 50% loss, recovery takes 9.01 years at an assumed 8% annual return, or 17.67 years at an assumed 4% annual return. Both calculations target the same balance. The difference comes entirely from the future return assumption. It does not tell you which assumption, if either, an actual investment will achieve.</p>
            <p>A zero assumed future return cannot repair a positive loss without new money. A negative assumed return reduces the balance further. A total loss leaves no balance to compound, so this formula cannot produce a finite recovery gain. Its useful domain is a loss smaller than the entire starting balance and, for recovery time, a positive assumed return.</p>
            <p>Actual returns can fluctuate, and an investment may never recover. The model contains no changing price path, recovery probability, or guarantee that the original balance will be reached. Its output is conditional on continued compound growth at the stated assumed rate.</p>

            <h2 id="cash-flows">Keep new contributions separate from recovery</h2>
            <p>Adding cash can bring the displayed account balance back to its old level without repairing the investment loss. You have restored the balance partly through saving, rather than entirely through returns. That distinction matters when evaluating what happened and when comparing an account with the no-contribution recovery table.</p>
            <p>Buying more units after a price decline can also change the average purchase price. It does not erase the loss already experienced, and it increases the cash committed to the position. Any later recovery calculation needs to include the new money and distinguish the original target from a target based on total contributions.</p>
            <p>The break-even formula cannot decide whether holding, adding money, or selling is appropriate. It reports the gain required from the present balance. A decision involves additional questions, such as the role of the investment in the account, the time the money is needed, and the uncertainty of future outcomes. The original purchase amount alone does not answer those questions.</p>

            <h2 id="calculator">Read the calculator's sections separately</h2>
            <div class="callout"><p>Open the <a href="/en/tools/return.html?buy=10000&amp;sell=5000&amp;days=365&amp;loss=50&amp;expect=8">Return Calculator with a $10,000 purchase amount, $5,000 current amount, 365 holding days, a hypothetical 50% loss, and an assumed 8% future annual return</a>. All inputs are included so the balance example and recovery scenario are visible together.</p></div>
            <p>The holding-period section measures the change between purchase and current or sale amounts. Its annualized result rescales that past interval; it is not a forecast of the recovery rate. The recovery section uses its own loss input and assumed future annual return. Changing the current amount does not automatically update the separate loss assumption, so keep the inputs consistent when reproducing an example.</p>
            <p>Change the assumed future return to test the recovery time while holding the loss fixed. Then change the hypothetical loss to see how the required gain changes. This separates the size of the target from the speed assumed to reach it, and makes the limitations of each scenario easier to explain.</p>

            <div class="article-cta">
                <div><strong>Check the gain needed to recover</strong><span>Compare a hypothetical loss with different assumed future returns.</span></div>
                <a class="cta-btn" href="/en/tools/return.html?buy=10000&amp;sell=5000&amp;days=365&amp;loss=50&amp;expect=8">Open Return Calculator →</a>
            </div>
            <p class="article-note">Losses and returns are hypothetical assumptions for mathematical illustration. Recovery times exclude costs, taxes, and cash flows and do not represent actual or future investment performance. For educational purposes only. Not investment advice.</p>
        </article>

        <aside class="article-aside" aria-label="Article contents and related calculators">
            <nav class="aside-card" aria-label="On this page"><h2 id="on-this-page">On this page</h2><ol>
                <li><a href="#base">Understand the changing base</a></li>
                <li><a href="#required-gain">Calculate the required gain</a></li>
                <li><a href="#recovery-time">Estimate recovery time</a></li>
                <li><a href="#cash-flows">Separate new contributions</a></li>
                <li><a href="#calculator">Read the calculator</a></li>
            </ol></nav>
            <div class="aside-card"><h2 id="related-calculators">Related calculators</h2><ul>
                <li><a href="/en/tools/return.html?buy=10000&amp;sell=5000&amp;days=365&amp;loss=50&amp;expect=8">Return Calculator</a></li>
                <li><a href="/en/tools/compound.html?principal=10000&amp;yearly=0&amp;rate=8&amp;freq=1&amp;years=10">Compound Interest Calculator</a></li>
                <li><a href="/en/tools/dca.html?amount=1000&amp;freq=12&amp;rate=8&amp;years=10">DCA Calculator</a></li>
            </ul></div>
        </aside>
    </div>
</main>
