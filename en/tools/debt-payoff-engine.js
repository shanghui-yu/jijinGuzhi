(function (root) {
    'use strict';

    function simulate(debts, extra, method) {
        if (!Array.isArray(debts)) throw new Error('Enter a list of debts.');
        if (!['avalanche', 'snowball', 'minimum'].includes(method)) throw new Error('Choose avalanche, snowball, or minimum.');
        if (!Number.isFinite(extra) || extra < 0) throw new Error('Extra monthly payment must be a finite number at least 0.');
        const active = [];
        debts.forEach((debt, index) => {
            if (!debt || !Number.isFinite(debt.balance) || debt.balance < 0) throw new Error(`Debt ${index + 1}: balance must be a finite number at least 0.`);
            if (!Number.isFinite(debt.apr) || debt.apr < 0 || debt.apr > 100) throw new Error(`Debt ${index + 1}: APR must be between 0% and 100%.`);
            if (debt.balance === 0) return;
            if (!Number.isFinite(debt.minPayment) || debt.minPayment <= 0) throw new Error(`Debt ${index + 1}: minimum payment must be a finite number greater than 0.`);
            active.push({ ...debt, index, startingBalance: debt.balance, rate: debt.apr / 100 / 12, month: null, interest: 0 });
        });
        if (!active.length) throw new Error('Enter at least one debt with a balance greater than 0.');
        const budget = active.reduce((sum, debt) => sum + debt.minPayment, 0) + extra;
        const firstInterest = active.reduce((sum, debt) => sum + debt.balance * debt.rate, 0);
        if (method !== 'minimum' && budget <= firstInterest) throw new Error('Your monthly payment does not cover interest. Increase the minimum or extra payments.');
        const targets = active.slice();
        if (method === 'avalanche') targets.sort((a, b) => b.apr - a.apr || a.startingBalance - b.startingBalance || a.index - b.index);
        if (method === 'snowball') targets.sort((a, b) => a.startingBalance - b.startingBalance || b.apr - a.apr || a.index - b.index);
        const monthly = [], yearly = [];
        let totalInterest = 0, totalPaid = 0;
        for (let month = 1; month <= 1200; month++) {
            let interest = 0, paid = 0, remaining = budget;
            for (const debt of active) {
                if (debt.month !== null) continue;
                const accrued = debt.balance * debt.rate;
                debt.balance += accrued;
                debt.interest += accrued;
                interest += accrued;
            }
            for (const debt of active) {
                if (debt.month !== null) continue;
                const payment = Math.min(debt.minPayment, debt.balance);
                debt.balance -= payment;
                remaining -= payment;
                paid += payment;
            }
            if (method !== 'minimum') {
                for (const debt of targets) {
                    if (remaining <= 1e-9) break;
                    if (debt.balance <= 1e-9) continue;
                    const payment = Math.min(remaining, debt.balance);
                    debt.balance -= payment;
                    remaining -= payment;
                    paid += payment;
                }
            }
            for (const debt of active) {
                if (debt.month === null && debt.balance <= 1e-9) {
                    debt.balance = 0;
                    debt.month = month;
                }
            }
            const endBalance = active.reduce((sum, debt) => sum + debt.balance, 0);
            monthly.push(endBalance);
            totalInterest += interest;
            totalPaid += paid;
            const year = Math.floor((month - 1) / 12);
            if (!yearly[year]) yearly.push({ year: year + 1, paid: 0, interest: 0, endBalance });
            yearly[year].paid += paid;
            yearly[year].interest += interest;
            yearly[year].endBalance = endBalance;
            if (active.every(debt => debt.month !== null)) break;
        }
        return {
            paidOff: active.every(debt => debt.month !== null), months: monthly.length, totalInterest, totalPaid,
            payoffMonths: active.map(({ name, index, month }) => ({ name, index, month })),
            order: targets.map(debt => debt.index), monthly, yearly
        };
    }

    function compare(debts, extra) {
        const avalanche = simulate(debts, extra, 'avalanche');
        const snowball = simulate(debts, extra, 'snowball');
        const minimum = simulate(debts, extra, 'minimum');
        return { avalanche, snowball, minimum, interestSaved: snowball.totalInterest - avalanche.totalInterest };
    }

    const api = { simulate, compare };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.DebtPayoff = api;
})(this);
