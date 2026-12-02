(function (root) {
    'use strict';

    const MAX_SCHEDULE_MONTHS = 600;
    const isNumber = value => typeof value === 'number' && Number.isFinite(value);

    function calculate({ savings, essential, optional = 0, income = 0, incomeMonths = 0, target = 6 } = {}) {
        for (const [label, value] of [['Cash savings', savings], ['Monthly reducible expenses', optional], ['Monthly income', income]]) {
            if (!isNumber(value) || value < 0) throw new Error(label + ' must be a finite number at least 0.');
        }
        if (!isNumber(essential) || essential <= 0) throw new Error('Monthly essential expenses must be a finite number greater than 0.');
        if (!Number.isSafeInteger(incomeMonths) || incomeMonths < 0) throw new Error('Income duration must be a whole number of months at least 0.');
        if (!isNumber(target) || target <= 0) throw new Error('Target coverage must be a finite number of months greater than 0.');

        function scenario(expenses) {
            const gap = expenses - income;
            let months;
            if (incomeMonths === 0) months = gap <= 0 ? null : savings / gap;
            else if (gap > 0 && savings <= gap * incomeMonths) months = savings / gap;
            else months = incomeMonths + (savings - gap * incomeMonths) / expenses;
            return { expenses, months, monthly: [] };
        }

        const all = scenario(essential + optional), essentials = scenario(essential);
        const goal = months => ({ months, amount: essential * months, difference: essential * months - savings });
        const targets = [3, 6, 9, 12].map(goal), selectedTarget = goal(target);
        const results = [all, essentials];
        const numbers = [all.expenses, ...results.map(r => r.months).filter(m => m !== null),
            ...[...targets, selectedTarget].flatMap(g => [g.amount, g.difference])];
        if (!numbers.every(Number.isFinite)) throw new Error('These amounts are too large to calculate. Enter smaller amounts.');

        // The closed-form duration is independent of the display limit. null means no depletion.
        const displayMonths = Math.min(MAX_SCHEDULE_MONTHS, Math.max(1, ...results.map(r => r.months === null ? 12 : Math.ceil(r.months))));
        for (const result of results) {
            const end = result.months === null ? displayMonths : Math.min(displayMonths, Math.ceil(result.months));
            for (let month = 1; month <= end; month++) {
                const elapsed = result.months === null ? month : Math.min(month, result.months);
                const fraction = elapsed - (month - 1);
                const paidMonths = incomeMonths === 0 ? elapsed : Math.min(elapsed, incomeMonths);
                const paidIncome = incomeMonths === 0 || month <= incomeMonths ? income * fraction : 0;
                const balance = elapsed === result.months ? 0 : Math.max(0, savings + income * paidMonths - result.expenses * elapsed);
                result.monthly.push({ month, fraction, expenses: result.expenses * fraction, income: paidIncome, balance });
            }
            if (!result.monthly.every(row => Object.values(row).every(Number.isFinite))) {
                throw new Error('These amounts are too large to calculate. Enter smaller amounts.');
            }
        }
        return { all, essentials, targets, selectedTarget, displayMonths };
    }

    // Explicit start date keeps the engine deterministic. Calendar months are anchored to that day,
    // clamped at month end; partial months interpolate between the two neighboring anniversaries.
    function depletionMonth(months, startDate) {
        if (months === null) return null;
        if (!isNumber(months) || months < 0) throw new Error('Coverage months must be a finite number at least 0.');
        const start = new Date(startDate + 'T00:00:00Z');
        if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !Number.isFinite(start.getTime()) || start.toISOString().slice(0, 10) !== startDate) {
            throw new Error('Start date must be a valid YYYY-MM-DD date.');
        }
        const anniversary = offset => {
            const date = new Date(start);
            date.setUTCDate(1);
            date.setUTCMonth(date.getUTCMonth() + offset);
            const last = new Date(date);
            last.setUTCMonth(last.getUTCMonth() + 1, 0);
            date.setUTCDate(Math.min(start.getUTCDate(), last.getUTCDate()));
            return date;
        };
        const whole = Math.floor(months), from = anniversary(whole), to = anniversary(whole + 1);
        const end = new Date(from.getTime() + (to - from) * (months - whole));
        if (!Number.isFinite(end.getTime()) || end.getUTCFullYear() > 9999) return null;
        return end.toISOString().slice(0, 7);
    }

    const api = { MAX_SCHEDULE_MONTHS, calculate, depletionMonth };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.EmergencyFundCalc = api;
})(this);
