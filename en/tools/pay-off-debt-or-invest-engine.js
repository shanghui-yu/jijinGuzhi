(function (root) {
    'use strict';

    // Plan A (pay off first): the monthly budget (required payment + extra) goes to the debt until it is repaid,
    // then the full budget is invested. Plan B (invest first): the required payment goes to the debt, the extra is
    // invested every month, and the required payment is invested once the debt is repaid.
    // Both plans spend the same budget every month: loan payment + investment deposit = budget (plus the one-time amount in month 1).
    // Deposits arrive at the start of a month and grow for that month. Loan interest accrues on the opening balance
    // and the payment is made at month end. In the final loan month the payoff amount is known at the start, so the part of
    // the budget it does not need is deposited at the start with the other deposits.

    const MAX_TERM_MONTHS = 600;
    const MAX_HORIZON_MONTHS = 600;
    const CENT = 0.005;
    const isNumber = value => typeof value === 'number' && Number.isFinite(value);
    const dollars = value => '$' + value.toFixed(2);

    // Level monthly payment on a fixed-rate loan. A 0% APR divides the balance evenly.
    function monthlyPayment(balance, apr, months) {
        const rate = apr / 1200;
        return rate === 0 ? balance / months : balance * rate / -Math.expm1(-months * Math.log1p(rate));
    }

    // Effective monthly return from an annual return in percent: (1 + R)^(1/12) - 1.
    function monthlyGrowth(annualPercent) {
        return Math.expm1(Math.log1p(annualPercent / 100) / 12);
    }

    function simulate({ balance, rate, payment, extra, lump, term, months, growth, prepay }) {
        const budget = payment + extra;
        let debt = balance, invest = 0, interest = 0, payoffMonth = null;
        const rows = [];
        for (let month = 1; month <= months; month++) {
            let lumpToDebt = 0, lumpToInvest = 0, debtPayment = 0, budgetToInvest = 0, monthInterest = 0;
            // The one-time amount arrives at the start of month 1: Plan A prepays, Plan B invests it.
            if (month === 1) {
                if (prepay) {
                    lumpToDebt = Math.min(lump, debt);
                    debt -= lumpToDebt;
                    lumpToInvest = lump - lumpToDebt;
                } else {
                    lumpToInvest = lump;
                }
            }
            if (debt === 0) {
                if (payoffMonth === null) payoffMonth = month - 1;
                budgetToInvest = budget;
            } else {
                const target = prepay ? budget : payment;
                monthInterest = debt * rate;
                const due = debt + monthInterest;
                // The scheduled final month, or a remainder within half a cent, clears the balance exactly.
                debtPayment = month === term || due <= target + CENT ? due : target;
                // Unused budget in this month, invested at the start with the other deposits.
                budgetToInvest = (prepay ? 0 : extra) + Math.max(0, target - debtPayment);
                debt = debtPayment >= due ? 0 : due - debtPayment;
                if (debt === 0) payoffMonth = month;
            }
            interest += monthInterest;
            invest = (invest + lumpToInvest + budgetToInvest) * (1 + growth);
            rows.push({ month, debt, invest, interest: monthInterest, debtPayment, lumpToDebt, lumpToInvest, budgetToInvest });
        }
        return { rows, interest, payoffMonth };
    }

    function calculate(input = {}) {
        const { balance, apr, payment, termMonths, extra = 0, lump = 0, investReturn, horizonMonths } = input;
        if (!isNumber(balance) || balance <= 0) throw new Error('Debt balance must be a finite number greater than 0.');
        if (!isNumber(apr) || apr < 0 || apr > 30) throw new Error('APR must be between 0% and 30%.');
        if (!isNumber(extra) || extra < 0) throw new Error('Extra monthly amount cannot be negative.');
        if (!isNumber(lump) || lump < 0) throw new Error('One-time amount cannot be negative.');
        if (!isNumber(investReturn) || investReturn < -50 || investReturn > 100) throw new Error('Expected investment return must be between -50% and 100%.');

        const rate = apr / 1200;
        let required, term;
        if (payment !== undefined && payment !== null) {
            if (!isNumber(payment) || payment <= 0) throw new Error('Monthly payment must be a finite number greater than 0.');
            const firstInterest = balance * rate;
            if (payment <= firstInterest) throw new Error(`Monthly payment must be more than the first month's interest of ${dollars(firstInterest)}, or the balance never goes down.`);
            required = payment;
            // A payment rounded to the cent can need a fraction of a month more than a whole term; within 0.01 months counts as the whole term.
            const exact = rate === 0 ? balance / payment : -Math.log1p(-firstInterest / payment) / Math.log1p(rate);
            term = Math.max(1, Math.ceil(exact - 0.01));
            if (term > MAX_TERM_MONTHS) throw new Error('This payment takes more than 50 years to repay the loan. Enter a larger payment.');
        } else {
            if (!Number.isSafeInteger(termMonths) || termMonths < 1 || termMonths > MAX_TERM_MONTHS) throw new Error('Remaining term must be a whole number of months from 1 to 600.');
            term = termMonths;
            required = monthlyPayment(balance, apr, term);
        }

        const horizon = horizonMonths === undefined || horizonMonths === null ? term : horizonMonths;
        if (!Number.isSafeInteger(horizon) || horizon < 1 || horizon > MAX_HORIZON_MONTHS) throw new Error('Comparison period must be a whole number of months from 1 to 600.');

        // Both loans are simulated to the later of the comparison end and the scheduled payoff, so total interest covers the whole loan.
        const span = Math.max(horizon, term);
        const base = { balance, rate, payment: required, extra, lump, term, months: span };
        const runPlans = growth => ({
            prepay: simulate({ ...base, growth, prepay: true }),
            invest: simulate({ ...base, growth, prepay: false })
        });
        const netWorth = run => { const end = run.rows[horizon - 1]; return end.invest - end.debt; };

        const growth = monthlyGrowth(investReturn);
        const { prepay, invest } = runPlans(growth);
        const difference = netWorth(invest) - netWorth(prepay);

        // Difference (invest first minus pay off first) as a function of the annual return. Bisection finds its zero.
        const gapAt = percent => {
            const plans = runPlans(monthlyGrowth(percent));
            return netWorth(plans.invest) - netWorth(plans.prepay);
        };
        const round2 = value => Math.round(value * 100) / 100;
        let breakEvenPercent = null;
        let low = -50, high = 100, gapLow = gapAt(low), gapHigh = gapAt(high);
        if (gapLow === 0 && gapHigh === 0) breakEvenPercent = null;
        else if (gapLow === 0) breakEvenPercent = round2(low);
        else if (gapHigh === 0) breakEvenPercent = round2(high);
        else if (Math.sign(gapLow) !== Math.sign(gapHigh)) {
            for (let step = 0; step < 200 && high - low > 1e-9; step++) {
                const middle = (low + high) / 2, gapMiddle = gapAt(middle);
                if (gapMiddle === 0) { low = high = middle; break; }
                if (Math.sign(gapMiddle) === Math.sign(gapLow)) { low = middle; gapLow = gapMiddle; }
                else high = middle;
            }
            breakEvenPercent = round2((low + high) / 2);
        }

        const yearly = [];
        for (let year = 1; (year - 1) * 12 < horizon; year++) {
            const month = Math.min(year * 12, horizon);
            const a = prepay.rows[month - 1], b = invest.rows[month - 1];
            yearly.push({ year, month, prepayDebt: a.debt, prepayInvest: a.invest, investDebt: b.debt, investInvest: b.invest });
        }

        const summary = run => ({ debt: run.rows[horizon - 1].debt, invest: run.rows[horizon - 1].invest, netWorth: netWorth(run) });
        return {
            payment: required,
            termMonths: term,
            horizonMonths: horizon,
            prepayPayoffMonth: prepay.payoffMonth,
            investPayoffMonth: invest.payoffMonth,
            prepayInterest: prepay.interest,
            investInterest: invest.interest,
            interestSaved: invest.interest - prepay.interest,
            prepay: summary(prepay),
            invest: summary(invest),
            difference,
            winner: Math.abs(difference) <= CENT ? 'tie' : difference > 0 ? 'invest' : 'prepay',
            breakEvenPercent,
            monthly: {
                prepay: prepay.rows.slice(0, horizon).map(row => ({ ...row, netWorth: row.invest - row.debt })),
                invest: invest.rows.slice(0, horizon).map(row => ({ ...row, netWorth: row.invest - row.debt }))
            },
            yearly
        };
    }

    const api = { MAX_TERM_MONTHS, MAX_HORIZON_MONTHS, calculate, monthlyPayment, monthlyGrowth };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.DebtInvestCalc = api;
})(this);
