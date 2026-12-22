---
slug: annualized-return-vs-average-return
title: "Annualized Return (CAGR) vs. Average Return: Why Volatility Shrinks Growth"
seoTitle: "Annualized Return (CAGR) vs. Average Return: Formula & Real Examples"
h1: "Annualized Return (CAGR) *vs. Average Return*"
description: "Compare annualized return (CAGR) vs. average return with worked tables. See why volatility drags compound growth and how to annualize any holding period."
tag: Investing
date: 2026-12-21
updated: 2026-12-21
tool:
  name: Return Calculator
  href: /en/tools/return.html
cta:
  title: Calculate your annualized return (CAGR)
  text: "Enter your starting value, ending value, and holding days to see compound annualized return and simple annualized return side by side."
  href: /en/tools/return.html?buy=10000&sell=15000&days=1825
  label: Open Return Calculator →
note: Educational math illustrating compounding arithmetic, not a market forecast. Examples assume a single lump-sum investment with no intermediate deposits or withdrawals; taxes, fees, and dividends are excluded unless reflected in the ending value. Not investment advice.
relatedCalculators: [return.html, compound.html, dca.html]
relatedArticles: [loss-recovery, sequence-of-returns-risk, cost-of-1-percent-fee]
guideFor: [return.html]
draft: false
format: md
---
A portfolio that gains **+50%** in year 1 and loses **−50%** in year 2 has a **0.00%** simple average annual return, yet a **$10,000** investment finishes at **$7,500**—an annualized return (CAGR) of **−13.40%** per year. Whenever yearly returns bounce around, the arithmetic average overstates the pace at which your money actually compounded.

## Why average return and CAGR disagree {#why-they-differ toc="Why they disagree"}

Average return adds yearly percentages together and divides by the number of years. It treats each year as if it started from the same dollar base.

Annualized return—also called **CAGR** (compound annual growth rate)—solves for the single constant yearly rate that turns your starting balance into your ending balance over the same holding period:

:::formula
Average return = (r₁ + r₂ + … + rₙ) ÷ n
CAGR = (Ending value ÷ Starting value)^(1 ÷ years) − 1
:::

Because gains and losses compound on a changing dollar base, a percentage drop after a gain hits a larger balance, while a recovery after a drop starts from a smaller balance. The only time arithmetic average equals CAGR is when every year earns the exact same return.

## Two-year proof: same 10% average, four different balances {#two-year-proof toc="Two-year proof"}

Start with **$10,000** for **2 years**. The first three rows below all have the exact same **10.00%** arithmetic average return, while the fourth row averages **0.00%**:

| Year 1 / Year 2 returns | Average return | Annualized return (CAGR) | Ending balance ($10,000 start) | Total return |
| --- | ---: | ---: | ---: | ---: |
| +10% / +10% | 10.00% | 10.00% | $12,100.00 | +21.00% |
| +30% / −10% | 10.00% | 8.17% | $11,700.00 | +17.00% |
| +50% / −30% | 10.00% | 2.47% | $10,500.00 | +5.00% |
| +50% / −50% | 0.00% | −13.40% | $7,500.00 | −25.00% |

Notice how rapidly compounding erodes as swings widen. Moving from steady **+10% / +10%** to **+50% / −30%** keeps the stated average pinned at **10.00%**, yet drops actual compound growth from **10.00%** down to **2.47%** and leaves **$1,600** less on a **$10,000** account.

:::callout
The order of those two returns does not change the ending balance when no cash is added or withdrawn: **−30%** followed by **+50%** also ends at **$10,500.00** (2.47% CAGR). Return order starts to matter once you add contributions or take withdrawals—see [sequence of returns risk](/en/learn/sequence-of-returns-risk.html).
:::

## Five-year volatility drag: all four paths average 8% {#five-year-volatility toc="Five-year volatility drag"}

Over longer periods, volatility drag compounds. Every path below invests **$10,000** for **5 years** and shares the exact same **8.00%** arithmetic average return:

| 5-year return path | Average return | Annualized return (CAGR) | Ending balance | Total return |
| --- | ---: | ---: | ---: | ---: |
| Steady: +8%, +8%, +8%, +8%, +8% | 8.00% | 8.00% | $14,693.28 | +46.93% |
| Mild swings: +18%, −2%, +12%, +6%, +6% | 8.00% | 7.79% | $14,552.51 | +45.53% |
| Choppy: +35%, −25%, +30%, −15%, +15% | 8.00% | 5.17% | $12,866.34 | +28.66% |
| Wild swings: +60%, −40%, +50%, −35%, +5% | 8.00% | −0.35% | $9,828.00 | −1.72% |

In the wild-swing path, the arithmetic average looks healthy at **+8.00%**, yet after five years the investor actually has **$172 less** than the starting **$10,000** (**−0.35%** CAGR). A handy rule of thumb explains why:

:::formula
CAGR ≈ Average return − (Variance ÷ 2)
:::

Doubling the size of annual swings quadruples variance, so large drawdowns do far more damage to compound growth than small fluctuations. That is the same asymmetry shown in our [loss recovery guide](/en/learn/loss-recovery.html): a **50%** drop needs a **100%** gain just to return to even.

## How to calculate annualized return from total return {#from-total-return toc="From total return"}

If you know your total holding-period return (for example, **$10,000** growing to **$15,000**, a **+50%** total gain) and the exact number of holding days, divide days by **365** to get years and apply the CAGR formula:

| Holding period (for +50% total gain) | Years (days ÷ 365) | Annualized return (CAGR) | Simple annualized return |
| --- | ---: | ---: | ---: |
| 90 days | 0.2466 | 417.78% | 202.78% |
| 180 days | 0.4932 | 127.55% | 101.39% |
| 1 year (365 days) | 1.0000 | 50.00% | 50.00% |
| 3 years (1,095 days) | 3.0000 | 14.47% | 16.67% |
| 5 years (1,825 days) | 5.0000 | 8.45% | 10.00% |
| 10 years (3,650 days) | 10.0000 | 4.14% | 5.00% |

Try the [5-year $10,000 to $15,000 example](/en/tools/return.html?buy=10000&sell=15000&days=1825) or the [3-year $10,000 to $15,000 example](/en/tools/return.html?buy=10000&sell=15000&days=1095) directly in the Return Calculator.

Two practical traps stand out in this table:

- **Short holding periods blow up CAGR:** Earning **+50%** in **90 days** annualizes to **417.78%** because compounding assumes you repeat that **+50%** pace four times in a row. For periods under one year, quoting total return alongside holding days is far less misleading.
- **Simple annualization overstates multi-year gains:** Dividing **+50%** by **5 years** gives **10.00%** simple annualized return, whereas true compound growth is **8.45%**—because compounding builds gains on prior gains.

## When to use CAGR, average return, or XIRR {#when-to-use-each toc="Which metric to use"}

- **Use CAGR (annualized return)** when comparing how fast two lump-sum investments or funds actually grew between a start date and an end date.
- **Use arithmetic average return** only as an input to statistical models or single-year expected return estimates—never as a report of realized multi-year wealth growth.
- **Use XIRR (money-weighted return)** when you made multiple deposits or withdrawals at different dates (such as monthly [dollar-cost averaging](/en/tools/dca.html)), because CAGR assumes a single upfront investment.

## Questions about annualized return and average return {#faq toc="Common questions"}

<section class="faq" aria-labelledby="faq">

<details><summary>Is annualized return always lower than or equal to average return?</summary><p>Yes. By the AM-GM inequality, compound annualized return (geometric mean) is always less than or equal to the arithmetic average of periodic returns. They are equal only when every period has the exact same return.</p></details>

<details><summary>How do I calculate annualized return from total return?</summary><p>Convert total return to a decimal and compute (1 + total return)^(1 ÷ years) − 1. For a +50% total gain over 5 years, (1 + 0.50)^(1 ÷ 5) − 1 = 0.08447, or 8.45% per year.</p></details>

<details><summary>Can an investment have a positive average return and still lose money?</summary><p>Yes. In our 5-year wild-swing example (+60%, −40%, +50%, −35%, +5%), the arithmetic average return is +8.00%, yet $10,000 finishes at $9,828.00—a −1.72% total loss and −0.35% CAGR.</p></details>

<details><summary>Why does annualizing a 90-day gain produce such a huge percentage?</summary><p>Annualization extrapolates a brief gain across a full 365-day year with compounding. A +50% return in 90 days implies (1.50)^(365/90) − 1 = 417.78%, which describes the short-term pace rather than a sustainable annual rate.</p></details>

</section>
