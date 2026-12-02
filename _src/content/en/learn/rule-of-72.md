---
slug: "rule-of-72"
title: "The Rule of 72 vs. the exact doubling-time formula"
h1: "The Rule of 72 vs. *the exact doubling-time formula*"
seoTitle: "The Rule of 72 vs. the Exact Doubling-Time Formula - Holdings Vista"
description: "Learn when the Rule of 72 is a useful approximation, compare it with exact doubling times at assumed returns, and match the compound calculator's rate convention."
cardTitle: "The Rule of 72 vs. the Exact Doubling-Time Formula"
tag: "Compounding"
date: "2026-10-02"
updated: "2026-10-02"
readTime: 5
tool:
  name: "Compound Interest Calculator"
  href: "/en/tools/compound.html"
cta:
  title: "Check a doubling assumption"
  text: "Start with annual compounding and zero additional contributions."
  href: "/en/tools/compound.html?principal=10000&yearly=0&rate=8&freq=1&years=10"
  label: "Open Compound Calculator →"
note: "All rates are assumptions for mathematical illustration. The examples exclude costs, taxes, and withdrawals and do not represent actual or future investment performance. For educational purposes only. Not investment advice."
relatedCalculators: ["compound.html", "dca.html", "return.html"]
relatedArticles: []
guideFor: []
draft: false
format: "html"
zh: "/learn/compound-72.html"
---
<section class="guide-hero" aria-labelledby="article-title">
    <canvas class="hero-canvas" aria-hidden="true"></canvas>
    <p class="breadcrumb"><a href="/en/tools/">Calculators</a> / <a href="/en/learn/">Learn</a> / Compounding</p>
    <h1 id="article-title">The Rule of 72 vs. <span>the exact doubling-time formula</span></h1>
    <div class="article-meta"><span>By <a href="/en/about.html" rel="author">Xiaohui</a></span><span>Updated 2026-10-02</span><span>5 min read</span><span>Related tool: Compound Interest Calculator</span></div>
</section>

<main class="guide-main">
    <div class="article-layout">
        <article class="article-body" id="article">
            <p class="article-lead">The Rule of 72 turns an assumed annual return into a rough doubling time with a simple division. The exact formula answers the same question more precisely, using logarithms. Both depend on a constant compound return and money remaining invested. Neither supplies a return assumption or predicts an investment outcome. Understanding what is being doubled, and how the rate is defined, is essential before using either result in a plan.</p>

            <h2 id="meaning">Define what doubling means</h2>
            <p>Consider a starting balance of $10,000 with no later contributions or withdrawals. Doubling means reaching $20,000 through accumulated returns alone. The starting amount sets the target balance, but it does not change the doubling time when the assumed percentage return is the same. A larger starting balance needs a larger cash gain, earned on a correspondingly larger base.</p>
            <p>Compound growth keeps each period's return in the account, where it participates in later growth. Simple growth applies the return only to the original principal. The doubling formula here describes compound growth. Taking the earnings out each year breaks that assumption even if the stated rate stays unchanged.</p>
            <p>Adding new money raises the balance too, but then reaching twice the original deposit is a different milestone. Part of the increase comes from your contributions rather than returns. To study pure doubling time, leave additional contributions at zero. To study a savings target, include them and track the total amount you have deposited separately.</p>

            <h2 id="exact">Derive the exact formula</h2>
            <div class="formula">Balance after t years = P × (1 + r)^t<br>Exact doubling time = ln(2) / ln(1 + r)</div>
            <p>P is the starting principal and r is the assumed effective annual return written as a decimal. Set the future balance equal to twice P, cancel P from both sides, and take natural logarithms. Dividing by ln(1 + r) gives the time in years. The logarithm is simply the operation needed to solve for an exponent.</p>
            <p>This formula is exact for its stated growth model, rather than exact as a forecast. It assumes the same compound annual growth factor continues throughout the period. A fractional year describes the mathematical growth curve; if returns are credited only at discrete dates, the balance passes the target at an actual crediting date.</p>
            <p>A positive assumed return produces a finite doubling time. With a zero assumed return and no additions, the principal does not grow. With a negative assumed return, it shrinks instead. The shortcut and the exact formula should not be interpreted as positive doubling estimates in those cases.</p>

            <h2 id="shortcut">Compare the Rule of 72 with exact results</h2>
            <div class="formula">Rule of 72 estimate = 72 / (r × 100)</div>
            <p>For the shortcut, divide by the percentage number rather than its decimal representation. At an assumed annual return of 6%, the estimate is 72 divided by 6, giving 12.00 years. The exact formula gives 11.90 years. The approximation is convenient for mental arithmetic, while the logarithmic formula is straightforward when a calculator is available.</p>
            <div class="table-scroll-x"><table>
                <thead><tr><th scope="col">Assumed annual return</th><th scope="col">Exact years</th><th scope="col">Rule of 72 years</th><th scope="col">Rule minus exact</th></tr></thead>
                <tbody>
                    <tr><td>2%</td><td>35.00</td><td>36.00</td><td>+1.00</td></tr>
                    <tr><td>4%</td><td>17.67</td><td>18.00</td><td>+0.33</td></tr>
                    <tr><td>6%</td><td>11.90</td><td>12.00</td><td>+0.10</td></tr>
                    <tr><td>8%</td><td>9.01</td><td>9.00</td><td>-0.01</td></tr>
                    <tr><td>10%</td><td>7.27</td><td>7.20</td><td>-0.07</td></tr>
                    <tr><td>12%</td><td>6.12</td><td>6.00</td><td>-0.12</td></tr>
                </tbody>
            </table></div>
            <p>All rates in this table are assumptions, and all times and differences are rounded to the nearest hundredth of a year. A positive difference means the shortcut estimates a longer wait. A negative difference means it estimates a shorter wait. Differences are calculated before rounding, so the table retains a consistent calculation method.</p>
            <p>The approximation does not have the same error at every assumed rate. At the assumed 2% return, it is about a year longer than the exact result; at the assumed 8% return, the displayed results are very close. That does not make an assumed 8% return more credible. It describes the arithmetic of the shortcut only.</p>

            <h2 id="calculator">Match the calculator's rate convention</h2>
            <p>The Compound Interest Calculator accepts a nominal annual rate and a compounding frequency. For the table above, choose annual compounding: then the entered rate equals the effective annual rate used in the exact formula. Also set yearly additions to zero so the balance grows from returns alone.</p>
            <div class="callout"><p>Open the <a href="/en/tools/compound.html?principal=10000&amp;yearly=0&amp;rate=8&amp;freq=1&amp;years=10">Compound Interest Calculator with $10,000 principal, zero yearly additions, an assumed 8% rate, annual compounding, and a 10-year horizon</a>. Its doubling estimate uses the exact formula, with fewer displayed decimal places than this table.</p></div>
            <p>Changing to monthly or daily compounding while keeping the nominal rate unchanged changes the effective annual return. The calculator converts the nominal rate i with m compounding periods using the relationship below. Comparing those results with the table requires using the resulting effective rate, rather than assuming the original annual percentage still describes the same growth.</p>
            <div class="formula">Effective annual return = (1 + i / m)^m − 1</div>
            <p>This distinction also explains why a calculator's exact doubling estimate and its Rule of 72 display can differ when compounding is more frequent than annual. The exact estimate uses the effective rate, while the shortcut display uses the entered nominal percentage. Annual compounding keeps their rate bases aligned for the comparison in this article.</p>

            <h2 id="planning">Use the result as a conditional estimate</h2>
            <p>A doubling calculation is useful for seeing how strongly time depends on the assumed return. It cannot establish that the return will occur. If a plan works only at a high assumed return, the mathematical result identifies a dependency that still needs to be considered; it does not justify that assumption.</p>
            <p>Changing returns, costs, taxes, and withdrawals can all change the time required. The table excludes them. A constant annual return also hides the path taken by an actual balance. A balance can fall before it grows, and a temporary crossing of the doubling target does not mean it will stay above that target.</p>
            <p>Separate the questions you want to answer. Use the exact formula to check pure doubling under a stated effective return. Use the full calculator to include yearly additions and a chosen compounding convention. Keep the assumed rate visible alongside the answer, and compare several assumptions without treating any of them as a promise.</p>

            <div class="article-cta">
                <div><strong>Check a doubling assumption</strong><span>Start with annual compounding and zero additional contributions.</span></div>
                <a class="cta-btn" href="/en/tools/compound.html?principal=10000&amp;yearly=0&amp;rate=8&amp;freq=1&amp;years=10">Open Compound Calculator →</a>
            </div>
            <p class="article-note">All rates are assumptions for mathematical illustration. The examples exclude costs, taxes, and withdrawals and do not represent actual or future investment performance. For educational purposes only. Not investment advice.</p>
        </article>

        <aside class="article-aside" aria-label="Article contents and related calculators">
            <nav class="aside-card" aria-label="On this page"><h2 id="on-this-page">On this page</h2><ol>
                <li><a href="#meaning">Define doubling</a></li>
                <li><a href="#exact">Derive the exact formula</a></li>
                <li><a href="#shortcut">Compare the Rule of 72</a></li>
                <li><a href="#calculator">Match the rate convention</a></li>
                <li><a href="#planning">Use a conditional estimate</a></li>
            </ol></nav>
            <div class="aside-card"><h2 id="related-calculators">Related calculators</h2><ul>
                <li><a href="/en/tools/compound.html?principal=10000&amp;yearly=0&amp;rate=8&amp;freq=1&amp;years=10">Compound Interest Calculator</a></li>
                <li><a href="/en/tools/dca.html?amount=1000&amp;freq=12&amp;rate=8&amp;years=10">DCA Calculator</a></li>
                <li><a href="/en/tools/return.html?buy=10000&amp;sell=5000&amp;days=365&amp;loss=50&amp;expect=8">Return Calculator</a></li>
            </ul></div>
        </aside>
    </div>
</main>
