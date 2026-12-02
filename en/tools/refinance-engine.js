(function (root) {
    'use strict';

    function payment(principal, rate, months) {
        return rate === 0 ? principal / months : principal * rate / -Math.expm1(-months * Math.log1p(rate));
    }

    function payMonth(loan, month) {
        if (loan.balance === 0) return;
        const due = loan.balance + loan.balance * loan.rate;
        const paid = month === loan.months ? due : Math.min(loan.payment, due);
        loan.balance = due - paid;
        if (Math.abs(loan.balance) < 1e-7) loan.balance = 0;
        loan.total += paid;
    }

    function calculate({ balance, currentRate, remainingMonths, newRate, newTermMonths, closingCosts, rollIn } = {}) {
        if (!Number.isFinite(balance) || balance <= 0) throw new Error('Current loan balance must be a finite number greater than 0.');
        if (!Number.isFinite(currentRate) || currentRate < 0 || currentRate > 30) throw new Error('Current interest rate must be between 0% and 30%.');
        if (!Number.isFinite(newRate) || newRate < 0 || newRate > 30) throw new Error('New interest rate must be between 0% and 30%.');
        if (!Number.isInteger(remainingMonths) || remainingMonths < 1 || remainingMonths > 480) throw new Error('Remaining term must be a whole number from 1 to 480 months.');
        if (!Number.isInteger(newTermMonths) || newTermMonths < 12 || newTermMonths > 480) throw new Error('New loan term must be a whole number from 12 to 480 months.');
        if (!Number.isFinite(closingCosts) || closingCosts < 0) throw new Error('Closing costs must be a finite number at least 0.');
        if (typeof rollIn !== 'boolean') throw new Error('Choose whether to pay closing costs upfront or add them to the loan.');

        const oldRate = currentRate / 100 / 12, nextRate = newRate / 100 / 12;
        const newPrincipal = balance + (rollIn ? closingCosts : 0), upfront = rollIn ? 0 : closingCosts;
        const oldPayment = payment(balance, oldRate, remainingMonths), newPayment = payment(newPrincipal, nextRate, newTermMonths);
        const monthlySavings = oldPayment - newPayment;
        const simpleBreakEven = upfront > 0 && monthlySavings > 0 ? Math.ceil(upfront / monthlySavings) : null;
        const oldLoan = { balance, rate: oldRate, months: remainingMonths, payment: oldPayment, total: 0 };
        const newLoan = { balance: newPrincipal, rate: nextRate, months: newTermMonths, payment: newPayment, total: 0 };
        const horizon = Math.max(remainingMonths, newTermMonths), monthly = [], yearly = [];
        let trueBreakEven = null;
        for (let m = 1; m <= horizon; m++) {
            payMonth(oldLoan, m);
            payMonth(newLoan, m);
            const cumSavings = oldLoan.total - newLoan.total;
            const cumAdvantage = cumSavings + (oldLoan.balance - newLoan.balance) - upfront;
            if (trueBreakEven === null && cumAdvantage >= 0) trueBreakEven = m;
            monthly.push({ m, balOld: oldLoan.balance, balNew: newLoan.balance, cumAdvantage });
            if (m % 12 === 0 || m === horizon) yearly.push({ year: Math.ceil(m / 12), balOld: oldLoan.balance, balNew: newLoan.balance, cumSavings, cumAdvantage });
        }
        const totalPaidOld = oldLoan.total, totalPaidNew = newLoan.total;
        return {
            oldPayment, newPayment, monthlySavings, upfront, newPrincipal, simpleBreakEven, trueBreakEven,
            totalPaidOld, totalPaidNew, interestOld: totalPaidOld - balance, interestNew: totalPaidNew - newPrincipal,
            lifetimeNetSavings: totalPaidOld - (totalPaidNew + upfront), monthly, yearly
        };
    }

    const api = { calculate };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.RefinanceCalc = api;
})(this);
