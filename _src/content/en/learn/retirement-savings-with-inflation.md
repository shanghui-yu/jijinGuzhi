---
slug: retirement-savings-with-inflation
title: How Long Will Retirement Savings Last With Inflation?
seoTitle: How Long Will Retirement Savings Last With Inflation?
h1: How Long Will Retirement Savings Last *With Inflation?*
description: See how $1 million with $40,000 initial withdrawals lasts at 2%, 3%, 4%, or 5% inflation, with a fixed 5% return and linked calculator examples.
tag: Retirement
date: 2026-11-05
updated: 2026-11-05
readTime: 6
tool:
  name: Retirement Withdrawal Calculator
  href: /en/tools/money-last.html
cta:
  title: Test inflation against your retirement budget
  text: Change your balance, first-year withdrawal, inflation assumption, and return.
  href: /en/tools/money-last.html?balance=1000000&withdraw=40000&infl=3&rate=5&target=30
  label: Open Withdrawal Calculator →
note: Educational calculations, not a retirement recommendation or forecast. Returns and inflation are constant assumptions. Taxes, fees, other income, and new deposits are excluded.
relatedCalculators: [money-last.html, inflation.html, retirement.html]
relatedArticles: [how-long-500k-lasts, how-long-300k-lasts-with-social-security, inflation-by-year]
guideFor: [money-last.html]
draft: false
format: md
---
With **$1 million saved, a $40,000 first-year withdrawal, and a constant 5% annual return**, savings last about **33.6 years at 3% inflation** in this annual model. Raise inflation to 4%, keeping everything else unchanged, and the result falls to **28.4 years**. The account starts at the same size and earns the same assumed return; rising withdrawals make the difference.

Those figures are calculations, not a prediction of how long an actual portfolio will last. Here is what changes when retirement spending keeps pace with inflation, and how to reproduce each result in the calculator.

## Set the withdrawal schedule first {#assumptions toc="The assumptions"}

All examples start at retirement with $1,000,000. The first withdrawal is $40,000, or 4% of that starting balance. Each later withdrawal increases by the inflation assumption, regardless of the current portfolio value.

- Withdraw at the **start of each year**; the balance left invested then earns 5%.
- Treat 5% as a constant **nominal** annual return, before adjusting for inflation.
- Increase the withdrawal once a year, starting with the second withdrawal.
- Make no new deposits and receive no other income in this example.
- Exclude taxes and fees. The withdrawal is money leaving the account, not necessarily after-tax money available to spend.

The U.S. Department of Labor's [retirement planning guide](https://www.dol.gov/agencies/ebsa/about-ebsa/our-activities/resource-center/publications/taking-the-mystery-out-of-retirement-planning) explains why inflation matters: the same number of dollars can buy less over time. Here, the yearly increase is a simplified way to hold spending power steady. It is not an estimate of today's inflation rate or a forecast of future prices.

:::formula
Withdrawal in year k = $40,000 × (1 + inflation)^(k − 1)

Next balance = (current balance − withdrawal) × 1.05
:::

If the account cannot fund the entire next withdrawal, the calculation stops and counts the fraction it can cover. Thus, “33.6 years” represents 33 full annual withdrawals plus part of the next one. It does not model monthly spending or the exact date an account would empty.

## Compare inflation rates with everything else fixed {#inflation-table toc="Inflation comparison"}

The table changes only the annual withdrawal increase. Every row uses the same $1 million starting balance, $40,000 first withdrawal, and constant 5% nominal return. Select a duration to open its inputs in the calculator.

| Annual inflation assumption | Planned withdrawal in year 20 | How long savings last |
| --- | ---: | ---: |
| 0% | $40,000 | [100+ years](/en/tools/money-last.html?balance=1000000&withdraw=40000&infl=0&rate=5&target=30) |
| 2% | $58,272 | [43.2 years](/en/tools/money-last.html?balance=1000000&withdraw=40000&infl=2&rate=5&target=30) |
| 3% | $70,140 | [33.6 years](/en/tools/money-last.html?balance=1000000&withdraw=40000&infl=3&rate=5&target=30) |
| 4% | $84,274 | [28.4 years](/en/tools/money-last.html?balance=1000000&withdraw=40000&infl=4&rate=5&target=30) |
| 5% | $101,078 | [25.0 years](/en/tools/money-last.html?balance=1000000&withdraw=40000&infl=5&rate=5&target=30) |

Dollar amounts are rounded to the nearest dollar and durations to one decimal place. Year 20 includes **19 annual increases** because year 1 is the original $40,000 withdrawal. “100+” means no depletion within the calculator's 100-year simulation, not a promise that money lasts forever.

The 0% row is a useful control case: withdrawals never rise, so growth in this particular model is enough to maintain the account. It should not be read as a realistic inflation forecast. At 3%, the year-20 withdrawal is already $70,140. At 5%, it is $101,078 even though the initial lifestyle budget was the same.

## A rising account balance can hide a shrinking cushion {#balance toc="Balance versus spending"}

Consider the 3% inflation example after ten full years. The nominal account balance is **$1,030,440**—more dollars than the original $1 million. Looking only at that balance might suggest the withdrawals have hardly affected the plan.

But the next annual withdrawal has also grown. The portfolio has to support a larger dollar payment each year, and its purchasing power is lower than the nominal account statement suggests. An account can remain above its starting dollar value for a while and still be moving toward eventual depletion.

The useful question is whether future withdrawals fit the remaining portfolio under the assumptions you are testing. The starting balance alone does not answer it.

## What first withdrawal fits a 30-year horizon? {#thirty-years toc="A 30-year spending limit"}

The calculator also works backward to find the largest first-year withdrawal that funds 30 full annual withdrawals under the selected assumptions. The starting balance is still $1 million and the nominal annual return is still 5%.

| Inflation assumption | Modeled first-year withdrawal limit | Initial percentage of $1 million |
| --- | ---: | ---: |
| 2% | $49,185 | 4.92% |
| 3% | $43,449 | 4.34% |
| 4% | $38,164 | 3.82% |
| 5% | $33,333 | 3.33% |

These are rounded mathematical limits with no required reserve after the final withdrawal. They are **not safe withdrawal rates**: the model assumes a smooth return every year and has no unexpected bills, taxes, or fees. Using a rounded table value as an input can also put it slightly above or below the unrounded limit.

At 3% inflation, a $40,000 first withdrawal is below the modeled 30-year limit. At 4%, it is above it. That is why the earlier duration table crosses from more than 30 years to fewer than 30 years without changing the starting balance or nominal return.

## Keep nominal returns and inflation consistent {#real-return toc="Avoid counting inflation twice"}

There are two ways to express the calculation. In nominal dollars, increase withdrawals with inflation and use a nominal return. In today's purchasing power, keep withdrawals level and use a return adjusted for inflation. Do not use an inflation-adjusted return and then increase spending for the same inflation again.

The exact annual conversion is:

:::formula
Real return = (1 + nominal return) ÷ (1 + inflation) − 1
:::

A 5% nominal return with 3% inflation is approximately **1.94% real**, not exactly 2%. The two-percentage-point difference is a convenient approximation, but the ratio is the compound-growth calculation.

Also distinguish zero inflation from a decision to freeze withdrawals. If prices rise 3% a year but you keep taking $40,000, after 20 years that amount buys roughly what **$22,147** buys today. Holding the withdrawal flat may extend the account's life, but it changes the spending-power assumption.

## Add the parts this example leaves out {#limitations toc="What the model leaves out"}

**Other income.** If a pension or Social Security covers part of the budget, savings only need to fund the remaining gap. The calculator's other-income field assumes that income rises at the same rate as spending, including its base-dollar adjustment before the chosen start year. A fixed pension or a benefit with a different adjustment rule needs separate treatment. See the [worked Social Security example](/en/learn/how-long-300k-lasts-with-social-security.html) for that model's conventions.

**Fees and taxes.** Fees reduce the money available to compound, as the SEC explains in its [investor bulletin on investment costs](https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/updated). This article deducts neither fees nor taxes. A spending budget funded from a taxable withdrawal may require more to leave the account than the household receives.

**Uneven returns and price changes.** A constant 5% return cannot show what happens when losses occur early while withdrawals continue. A single inflation rate also cannot represent changing housing, medical, or other household costs. The tables isolate inflation so its arithmetic is visible; they do not estimate a probability of retirement success.

## Questions about retirement savings and inflation {#faq toc="Common questions"}

<section class="faq" aria-labelledby="faq">

<details><summary>How long will $1 million last with inflation?</summary><p>With a $40,000 first-year withdrawal, annual increases of 3%, and a constant 5% nominal return, this start-of-year withdrawal model lasts about 33.6 years. At 4% inflation it lasts about 28.4 years. Both examples exclude taxes, fees, deposits, and other income.</p></details>

<details><summary>Does a 4% initial withdrawal guarantee 30 years?</summary><p>No. The initial percentage says how much you withdraw compared with the starting portfolio; it does not determine future returns, inflation, taxes, fees, or spending. In this example, the same $40,000 initial withdrawal lasts fewer than 30 years when the annual increase is 4% or 5%.</p></details>

<details><summary>Should I enter a nominal or real return in the calculator?</summary><p>Use a nominal return when increasing withdrawals for inflation. If you work entirely in today's purchasing power, use a real return and set the yearly spending increase to zero. Keep the other inputs on the same dollar basis.</p></details>

<details><summary>Is the inflation assumption the latest reported inflation rate?</summary><p>No. The rates in this article are hypothetical annual assumptions held constant throughout retirement. They test sensitivity; they are not current inflation observations or forecasts.</p></details>

</section>
