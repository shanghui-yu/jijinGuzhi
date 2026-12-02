---
slug: sequence-of-returns-risk
title: Sequence of Returns Risk: Same Returns, Opposite Order
seoTitle: Sequence of Returns Risk Example: Same Average Return, Different Results
h1: Sequence of Returns Risk: *Same Returns, Opposite Order*
description: See how reversing the same returns changes retirement withdrawals, with a 30-year example, full annual balances, and a constant-return comparison.
tag: Retirement
date: 2026-11-13
updated: 2026-11-13
tool:
  name: Retirement Withdrawal Calculator
  href: /en/tools/money-last.html
cta:
  title: Test the constant-return version
  text: Start with this example, then change the return or first-year withdrawal to test a less favorable assumption.
  href: /en/tools/money-last.html?balance=1000000&withdraw=40000&infl=3&rate=7.39&target=30
  label: Open Withdrawal Calculator →
note: Educational calculations using hypothetical returns, not historical index data or a forecast. Taxes, fees, other income, and new deposits are excluded. Not personalized investment advice.
relatedCalculators: [money-last.html, retirement.html, return.html]
relatedArticles: [how-long-500k-lasts, retirement-savings-with-inflation, loss-recovery]
guideFor: [money-last.html]
draft: false
format: md
---
With **no withdrawals**, $1,000,000 grows to **$8,498,451** over the same 30 hypothetical annual returns in either order. Putting the bad years first or last changes nothing about that ending balance. Without money entering or leaving the account, the same growth factors multiply to the same result.

Add withdrawals, and the order matters. With a $40,000 first-year withdrawal raised 3% annually, the bad-years-first path runs out during year 30. The reversed path finishes with **$3,802,650**. This is sequence-of-returns risk: the timing of gains and losses changes what a portfolio can fund while money is leaving it.

## See the effect over just two years {#two-years toc="A two-year example"}

Start with $100,000. The annual returns are +25% and −20%, in either order. Without withdrawals, both paths finish where they started. Now take $10,000 at the **start of each year**, before that year's return applies.

| Return order | End balance without withdrawals | End balance with withdrawals |
| --- | ---: | ---: |
| +25%, then −20% | $100,000 | $82,000 |
| −20%, then +25% | $100,000 | $77,500 |

An early loss leaves a smaller account after the withdrawal. The later gain applies to fewer dollars, so it cannot produce the same ending balance. When withdrawals require selling investments, lower prices also mean selling more units to raise the same cash. Those units are no longer invested when prices recover.

## Keep the cash-flow rules identical {#assumptions toc="The assumptions"}

The longer example uses a deliberately hypothetical list of 30 annual returns. “Bad years first” uses that list as written; “bad years last” reverses the entire list. The full sequence appears in the annual table below. These are not historical index returns or a forecast.

- Start with **$1,000,000** and withdraw **$40,000 at the start of year 1**.
- Raise the planned withdrawal **3% each year**, beginning with the next withdrawal. The planned year-30 payment is **$94,263**.
- Apply that year's nominal return to the balance remaining after the withdrawal.
- Make no new deposits, include no other income, and deduct no taxes or fees.

:::formula
End balance = (start balance − amount withdrawn) × (1 + annual return)
:::

Both return orders have an arithmetic mean of **7.73%** and an annualized compound return, or CAGR, of **7.39%**, rounded. The arithmetic mean averages the annual percentages; CAGR describes the annual growth rate of money left invested without cash flows. Neither figure records when the losses happen.

For comparison, a separate path earns **exactly 7.39% every year**, matching the calculator input. The two uneven paths have a CAGR that rounds to that rate; their unrounded CAGR is slightly higher. The constant path is a calculator comparison, while the two reversed paths isolate order using exactly the same returns.

## Compare the balances along the way {#balances toc="Three balance paths"}

All balances below are after that year's withdrawal and return. Dollar amounts are rounded to whole dollars after calculation.

| Year | Bad years first | Bad years last | Constant 7.39% |
| --- | ---: | ---: | ---: |
| 1 | $816,000 | $1,046,400 | $1,030,944 |
| 3 | $583,116 | $1,191,771 | $1,095,861 |
| 5 | $552,080 | $1,278,034 | $1,165,059 |
| 10 | $588,823 | $1,731,920 | $1,358,885 |
| 15 | $622,775 | $2,429,132 | $1,587,122 |
| 20 | $554,500 | $3,719,559 | $1,856,766 |
| 25 | $363,686 | $5,463,710 | $2,176,576 |
| 30 | $0 | $3,802,650 | $2,557,635 |

The bad-years-first path has only **$64,919** left when the year-30 withdrawal comes due. It cannot pay the planned **$94,263**, so it ends at zero. Under the calculator's partial-year convention, it lasts **29.69 years**: the completed annual withdrawals plus the fraction of the next planned withdrawal covered by the remaining balance. This does not identify a monthly depletion date.

The reversed path pays the full schedule and ends with **$3,802,650**. At a constant 7.39%, the ending balance is **$2,557,635**. A smooth average-return projection misses the early losses that reduce the dollars available for later growth.

## Ask what first withdrawal each path can support {#withdrawal-limit toc="The spending difference"}

Keeping the same starting balance and 3% annual raises, the calculation can work backward to find the largest first withdrawal that funds 30 full annual withdrawals.

| Return path | Highest modeled first-year withdrawal |
| --- | ---: |
| Bad years first | $39,850 |
| Constant 7.39% | $57,245 |
| Bad years last | $72,392 |

:::callout
The constant-return calculator gives **$57,245**, but the bad-years-first path with the same rounded CAGR supports only **$39,850**. An average return alone does not establish an affordable withdrawal schedule.
:::

These are rounded mathematical limits with no required reserve after the final withdrawal. They are not safe withdrawal rates or probabilities of success. Entering a rounded limit can put an input slightly above or below the exact boundary.

## Follow the same returns in opposite order {#annual-table toc="The full annual table"}

The withdrawal column is the **planned start-of-year amount** for both paths. The bad-years-first account can pay only $64,919 in year 30, rather than the full amount shown. Its zero ending balance reflects that shortfall; the listed return cannot restore money already withdrawn.

| Year | Return: bad first | End balance: bad first | Return: bad last | End balance: bad last | Withdrawal |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | −15% | $816,000 | +9% | $1,046,400 | $40,000 |
| 2 | −9% | $705,068 | +14% | $1,145,928 | $41,200 |
| 3 | −12% | $583,116 | +8% | $1,191,771 | $42,436 |
| 4 | +4% | $560,983 | +12% | $1,285,830 | $43,709 |
| 5 | +7% | $552,080 | +3% | $1,278,034 | $45,020 |
| 6 | +21% | $611,908 | +10% | $1,354,829 | $46,371 |
| 7 | +11% | $626,202 | +17% | $1,529,268 | $47,762 |
| 8 | +9% | $628,938 | +7% | $1,583,678 | $49,195 |
| 9 | +14% | $659,225 | +11% | $1,701,638 | $50,671 |
| 10 | −3% | $588,823 | +5% | $1,731,920 | $52,191 |
| 11 | +16% | $620,677 | +15% | $1,929,888 | $53,757 |
| 12 | +10% | $621,838 | +9% | $2,043,225 | $55,369 |
| 13 | +6% | $598,696 | +13% | $2,244,400 | $57,030 |
| 14 | +18% | $637,147 | +2% | $2,229,372 | $58,741 |
| 15 | +8% | $622,775 | +12% | $2,429,132 | $60,504 |
| 16 | +12% | $627,711 | +8% | $2,556,159 | $62,319 |
| 17 | +2% | $574,793 | +18% | $2,940,525 | $64,188 |
| 18 | +13% | $574,807 | +6% | $3,046,876 | $66,114 |
| 19 | +9% | $552,314 | +10% | $3,276,657 | $68,097 |
| 20 | +15% | $554,500 | +16% | $3,719,559 | $70,140 |
| 21 | +5% | $506,368 | −3% | $3,537,895 | $72,244 |
| 22 | +11% | $479,471 | +14% | $3,948,371 | $74,412 |
| 23 | +7% | $431,025 | +9% | $4,220,182 | $76,644 |
| 24 | +17% | $411,935 | +11% | $4,596,775 | $78,943 |
| 25 | +10% | $363,686 | +21% | $5,463,710 | $81,312 |
| 26 | +3% | $288,333 | +7% | $5,756,556 | $83,751 |
| 27 | +12% | $226,318 | +4% | $5,897,105 | $86,264 |
| 28 | +8% | $148,463 | −12% | $5,111,263 | $88,852 |
| 29 | +14% | $64,919 | −9% | $4,567,968 | $91,517 |
| 30 | +9% | $0 | −15% | $3,802,650 | $94,263 |

Reversing the list moves the earliest losses to the end, after the account has had time to grow while making withdrawals. It also moves other returns: these are complete reversed sequences, not a change to just the losing years.

## Compare two spending adjustments {#adjustments toc="Two spending examples"}

Lower initial spending and flexible annual increases are commonly discussed approaches to sequence risk. The following calculations illustrate their effect on both return orders. They are examples, not recommendations.

| Spending rule | Bad-first end balance, year 30 | Bad-last end balance, year 30 |
| --- | ---: | ---: |
| Start at $35,000 instead of $40,000; keep 3% annual raises | $1,034,319 | $4,389,625 |
| Start at $40,000; skip the 3% raise in any year following a negative-return year | $736,916 | $3,828,626 |

In the second rule, a skipped raise is not made up later. After a nonnegative-return year, the next withdrawal rises from its current level. The bad-first path's last withdrawal is **$83,751**. The same rule behaves differently under the reversed returns because the negative years occur later.

Both changes leave more money invested, but they also change the spending delivered. A lower starting withdrawal means less spending from the beginning. Skipping an inflation increase reduces purchasing power if prices still rise. Neither calculation establishes what spending would fit a particular household.

## Use the calculator as a sensitivity check {#calculator toc="Try the calculator"}

Open the [Retirement Withdrawal Calculator with this example](/en/tools/money-last.html?balance=1000000&withdraw=40000&infl=3&rate=7.39&target=30). Its constant 7.39% case produces the **$2,557,635** year-30 balance and the **$57,245** modeled first-year withdrawal limit shown above.

The calculator's [FAQ on constant returns](/en/tools/money-last.html#faq-title) explains why it misses sequence-of-returns risk: it uses the same return every year. It cannot accept the annual return lists in this article. Testing a lower assumed return or lower first-year spending can show how sensitive a result is, but neither change reproduces an actual sequence of losses and gains.

Keep the start-of-year withdrawal timing and annual spending increase consistent when comparing results. The [retirement savings and inflation example](/en/learn/retirement-savings-with-inflation.html) explains the spending increase separately. This article holds that increase fixed so the timing of investment returns remains visible.

## Questions about sequence-of-returns risk {#faq toc="Common questions"}

<section class="faq" aria-labelledby="faq">

<details><summary>What is sequence-of-returns risk?</summary><p>It is the risk that gains and losses arrive in an unfavorable order while money enters or leaves an investment account. During retirement withdrawals, early losses can leave too little invested to benefit fully from later gains, even when the average return looks adequate.</p></details>

<details><summary>Does return order matter while I am still saving?</summary><p>Yes, when regular contributions are being added. Early losses can let later contributions buy more units at lower prices, and later gains then apply to money added along the way. A weaker market early and stronger returns later can therefore be more favorable, the opposite of the pattern shown here for withdrawals. The outcome depends on contribution timing. For an untouched lump sum, reversing the same returns does not change the ending balance.</p></details>

<details><summary>Does the average return tell me how long money will last?</summary><p>No. The withdrawal amount, spending increases, return order, and cash-flow timing also matter. In this hypothetical example, both reversed sequences have the same arithmetic mean and CAGR, but only the bad-years-first path runs out during the withdrawal schedule.</p></details>

<details><summary>How can I stress-test the withdrawal calculator?</summary><p>Begin with consistent assumptions, then test a lower return or lower first-year spending and compare the results. Read the calculator's constant-return FAQ before interpreting them. A constant-return sensitivity check does not model a sequence of annual returns or estimate a probability of success.</p></details>

</section>
