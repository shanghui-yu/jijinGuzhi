---
slug: how-much-to-retire-at-60
title: How Much Do You Need to Retire at 55, 60, or 65?
h1: How Much Do You Need to Retire at *55, 60, or 65?*
description: Estimate retirement savings for ages 55, 60, and 65 using inflation-adjusted spending, a target age of 95, and explicit withdrawal assumptions.
tag: Retirement
date: 2026-10-03
tool:
  name: How Long Will My Money Last calculator
  href: /en/tools/money-last.html
relatedCalculators: [money-last.html, fire.html, retirement.html]
relatedArticles: [fire-number, how-long-500k-lasts, coast-fire-number]
guideFor: [money-last.html, fire.html, retirement.html]
note: Educational estimate under the stated assumptions. Not investment advice.
draft: false
format: md
---
The savings you need at retirement depend on how much your portfolio must provide and how long it must provide it. Retiring earlier extends the withdrawal period. The same annual spending can therefore require a different starting balance at 55, 60, or 65.

This example funds spending through a target age of 95. It uses a transparent annual withdrawal model rather than treating a single withdrawal percentage as an answer for every retirement date. The balances below are mathematical estimates with constant returns, not guarantees that a real portfolio will last.

## State the assumptions {#assumptions toc="Assumptions"}

- Retirement begins at age 55, 60, or 65, with savings intended to last to age 95.
- The modeled withdrawal periods are 40, 35, and 30 years, respectively.
- First-year withdrawals are $40,000.00 in the main table and $60,000.00 in the spending comparison.
- Withdrawals occur at the start of each year and increase by 2.5% annually.
- The portfolio earns a constant nominal annual return of either 4% or 6% after each withdrawal.
- Social Security, pensions, taxes, and fees are excluded.
- Required starting savings are rounded up to the whole dollar.
- The model funds the scheduled withdrawals without requiring a remaining inheritance balance.

Other income reduces the amount you must withdraw from savings. Start with the spending your portfolio actually needs to cover, rather than using total household spending if a pension or Social Security will pay part of it.

## Savings for $40,000.00 of first-year withdrawals {#main-table toc="$40,000.00 spending"}

Each savings amount links to the corresponding Money Last calculation. Its maximum first-year withdrawal for the target period should show about $40,000.00. The percentage beside each amount is the matching initial withdrawal divided by starting savings.

| Retirement age | Years to age 95 | Savings at 4% return | Initial withdrawal rate | Savings at 6% return | Initial withdrawal rate |
| --- | ---: | ---: | ---: | ---: | ---: |
| 55 | 40 | [$1,222,293](/en/tools/money-last.html?balance=1222293&withdraw=40000&infl=2.5&rate=4&target=40) | 3.27% | [$895,188](/en/tools/money-last.html?balance=895188&withdraw=40000&infl=2.5&rate=6&target=40) | 4.47% |
| 60 | 35 | [$1,105,432](/en/tools/money-last.html?balance=1105432&withdraw=40000&infl=2.5&rate=4&target=35) | 3.62% | [$837,381](/en/tools/money-last.html?balance=837381&withdraw=40000&infl=2.5&rate=6&target=35) | 4.78% |
| 65 | 30 | [$979,766](/en/tools/money-last.html?balance=979766&withdraw=40000&infl=2.5&rate=4&target=30) | 4.08% | [$769,006](/en/tools/money-last.html?balance=769006&withdraw=40000&infl=2.5&rate=6&target=30) | 5.20% |

Within either return column, earlier retirement requires more savings because the portfolio supports more withdrawals. Across the columns, a higher assumed return reduces the calculated starting balance. That relationship is useful for understanding the model, but it does not make the higher return dependable.

These percentages describe the first withdrawal only. Later withdrawals grow with the stated inflation assumption; they are not recalculated as a fixed percentage of the remaining account. Confusing those methods would produce a different spending path.

## Savings for $60,000.00 of first-year withdrawals {#higher-spending toc="$60,000.00 spending"}

The same withdrawal timing, inflation increase, and target age apply here. Each linked calculator should show a maximum first-year withdrawal of about $60,000.00 for its stated horizon.

| Retirement age | Years to age 95 | Savings at 4% return | Savings at 6% return |
| --- | ---: | ---: | ---: |
| 55 | 40 | [$1,833,440](/en/tools/money-last.html?balance=1833440&withdraw=60000&infl=2.5&rate=4&target=40) | [$1,342,782](/en/tools/money-last.html?balance=1342782&withdraw=60000&infl=2.5&rate=6&target=40) |
| 60 | 35 | [$1,658,148](/en/tools/money-last.html?balance=1658148&withdraw=60000&infl=2.5&rate=4&target=35) | [$1,256,071](/en/tools/money-last.html?balance=1256071&withdraw=60000&infl=2.5&rate=6&target=35) |
| 65 | 30 | [$1,469,648](/en/tools/money-last.html?balance=1469648&withdraw=60000&infl=2.5&rate=4&target=30) | [$1,153,509](/en/tools/money-last.html?balance=1153509&withdraw=60000&infl=2.5&rate=6&target=30) |

Spending and required savings move proportionally in this model before rounding. The larger spending target does not change how returns or inflation work. It simply requires a larger starting pool to fund the same pattern of withdrawals.

## How the withdrawal calculation works {#model toc="Withdrawal model"}

The calculation begins with a proposed balance and checks whether every scheduled withdrawal can be paid in full. If the balance is too small, it raises the starting amount; if it is sufficient, it tests a smaller amount. Repeating that search finds the required balance before rounding up.

:::formula
Withdrawal in year y = first-year withdrawal × (1 + 0.025)^(y − 1)

Year-end balance = (year-start balance − withdrawal) × (1 + annual return)
:::

Withdrawal timing matters because money spent at the start of the year cannot earn that year's return. The calculator also searches for the largest first-year withdrawal that a given balance can support, which provides a useful cross-check of every linked table entry.

## Put the 4% rule in context {#four-percent toc="The 4% rule"}

The 4% rule is commonly discussed in connection with Bengen's 1994 work and the Trinity study in 1998. Those discussions concern US historical data and inflation-adjusted withdrawals. They provide context for retirement planning, rather than a guarantee for a future retiree.

This table uses a different method: a constant assumed nominal return each year. A 4% return assumption is not the same thing as a 4% withdrawal rule. The table's initial withdrawal rates are calculated outputs of its spending, inflation, return, and horizon assumptions.

:::callout
A fixed return ignores sequence-of-returns risk. Losses early in retirement can make ongoing withdrawals harder to sustain, even when a long-term average return seems adequate.
:::

Use these balances to understand the effect of retirement age and spending. For related planning, read [your FIRE number](/en/learn/fire-number.html), [how long retirement savings last](/en/learn/how-long-500k-lasts.html), and [the Coast FIRE number](/en/learn/coast-fire-number.html). Revisit the assumptions when spending, other income, or your retirement date changes.
