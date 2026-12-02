---
slug: pay-off-mortgage-or-invest
title: Pay Off the Mortgage Early or Invest? The Math
h1: Pay Off the Mortgage Early or Invest? *The Math*
description: Compare mortgage prepayments with monthly investing using the same cash budget, clear deposit timing, and a worked table of assumed returns.
tag: Loans
date: 2026-10-03
updated: 2026-10-22
tool:
  name: Pay Off Debt or Invest Calculator
  href: /en/tools/pay-off-debt-or-invest.html?balance=300000&apr=6.5&years=30&extra=500&lump=0&invest=6.5&horizon=30
relatedCalculators: [loan-payoff.html, dca.html, pay-off-debt-or-invest.html]
relatedArticles: [extra-mortgage-payment, dca-frequency, biweekly-mortgage-payments]
guideFor: [loan-payoff.html, dca.html, pay-off-debt-or-invest.html]
note: Educational estimate under the stated assumptions. Not investment advice.
draft: false
format: md
---
Paying down a mortgage and investing both use money that could otherwise stay in your account. A useful comparison holds the monthly budget and the finish date constant. It also invests the payment freed up after an early payoff. Otherwise, the comparison misses a large part of the prepayment plan.

Here, both plans use $2,396.20 each month for 30 years. The mortgage starts at $300,000.00 with a 6.5% APR and a regular monthly payment of $1,896.20. What changes is where the extra $500.00 goes and when investing begins.

## Keep the assumptions visible {#assumptions toc="Assumptions"}

- The loan is fixed for 30 years, or 360 monthly payments, at 6.5% APR.
- Mortgage interest uses the APR divided by 12, with payments made monthly.
- Plan A adds $500.00 to principal until payoff, then invests the freed monthly budget.
- Plan B makes regular mortgage payments and invests $500.00 at the start of every month.
- Investments earn a constant assumed annual return, converted to an effective monthly rate.
- Payment amounts are displayed to the nearest cent; calculations retain the loan formula's full precision.
- In Plan A's final loan month, the part of the budget that the last payment does not need is invested in that same month, with the other deposits. Full-budget investing starts the following month.
- Taxes, the mortgage interest deduction, fees, liquidity needs, and emergency savings are excluded.

The displayed $2,396.20 budget is the regular payment plus $500.00. Using the underlying payment before rounding keeps the loan calculation and the investing phase consistent. This is a modeling convention, rather than a promise about a lender's actual billing schedule.

## Compare the mortgage phase {#mortgage-phase toc="Mortgage phase"}

[Plan A's $500.00 monthly prepayment](/en/tools/loan-payoff.html?balance=300000&apr=6.5&years=30&extra=500&lump=0) pays off the loan in 17 yr 6 mo, or 210 months. Total mortgage interest is $202,874.38. In month 210, the payoff takes $2,067.73 of the $2,396.20 budget, and the remaining $328.47 is invested in that month. After payoff, the full monthly budget goes into investments for the remaining 150 months, which is 12.5 years.

[Plan B's regular-payment schedule](/en/tools/loan-payoff.html?balance=300000&apr=6.5&years=30&extra=0&lump=0) continues for 360 months and costs $382,633.47 in interest. Alongside those payments, the investment account receives $500.00 at the start of each month throughout the 30-year comparison.

Both plans finish with a paid-off home. The table therefore compares their investment portfolios. The home's value is outside the calculation because it is common to both plans. Interest already paid is also not subtracted from the portfolios again: it has already used part of the shared monthly budget.

## Portfolio values at the same finish date {#results toc="Portfolio results"}

Each return link opens Plan B in the DCA calculator. Plan A's shorter investing phase uses the formula below because the calculator rounds its years input to a whole year.

| Assumed annual return and Plan B calculator | Plan A: prepay, then invest | Plan B: invest alongside mortgage | Plan B minus Plan A |
| --- | ---: | ---: | ---: |
| [4%](/en/tools/dca.html?amount=500&freq=12&rate=4&years=30) | $465,185.59 | $343,756.98 | −$121,428.61 |
| [6.5%](/en/tools/dca.html?amount=500&freq=12&rate=6.5&years=30) | $548,806.79 | $536,320.33 | −$12,486.46 |
| [8%](/en/tools/dca.html?amount=500&freq=12&rate=8&years=30) | $606,938.32 | $708,806.62 | $101,868.30 |

At the lower assumed return, avoiding loan interest outweighs the benefit of investing earlier. At the higher assumed return, Plan B's longer investment period produces the larger portfolio. The middle row is close, but Plan A still finishes ahead under these assumptions.

## Use the same deposit timing {#formula toc="Investment formula"}

Let R be the assumed annual return as a decimal, i the monthly investment rate, C the contribution, n the number of deposits, and L the unused part of the budget in Plan A's payoff month. Each deposit arrives at the start of its month.

:::formula
i = (1 + R)^(1/12) − 1

Monthly loop: balance = (balance + C) × (1 + i)

Future portfolio = C × (1 + i) × ((1 + i)^n − 1) / i + L × (1 + i)^(n + 1)

Plan A: C = regular mortgage payment + $500.00; n = 150; L = $328.47, invested at the start of month 210.

Plan B: C = $500.00; n = 360; L = 0.
:::

Changing deposit timing changes the result. Read [DCA frequency](/en/learn/dca-frequency.html) before comparing this table with a calculation that assumes deposits at month end.

## Why the break-even equals the effective loan rate {#break-even toc="Break-even rate"}

The break-even assumed annual investment return is 6.70%, to the nearest 0.01%. The loan's effective annual rate is 6.6972%, calculated as (1 + 0.065/12)^12 − 1. The two match because each dollar of extra principal avoids interest at the monthly rate of 0.065/12. Compounded over a year, that monthly saving equals the effective annual rate, so each dollar of prepayment earns exactly that rate.

The quoted 6.5% APR is a nominal annual rate, while the investment return is an effective annual return. Setting the investment's monthly rate equal to the loan's monthly rate, 0.065/12, gives an annual return of (1 + 0.065/12)^12 − 1. That is the break-even return.

## Let the math inform the decision {#decision toc="Practical tradeoffs"}

:::callout
Prepaying gives a certain return through avoided contractual interest under the stated loan terms. Investing does not provide a certain return. An assumed return in a calculator is a scenario, not a forecast.
:::

Prepayment also moves accessible cash into home equity. Consider whether you need that cash for emergencies or near-term expenses. Taxes, deduction eligibility, and investment fees can change the comparison, and higher-interest debt deserves attention first.

Use [extra mortgage payments](/en/learn/extra-mortgage-payment.html) to examine the loan schedule separately. Then compare investment assumptions you can accept without treating the largest projected portfolio as a guaranteed outcome.
