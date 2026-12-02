(function (root) {
    'use strict';

    function calculate({ balance, withdraw, infl, rate, target, oth = 0, othstart = 1 } = {}) {
        if (![balance, withdraw, infl, rate, target, oth, othstart].every(Number.isFinite)) throw new Error('Enter a finite number in every field.');
        if (!(balance > 0)) throw new Error('Starting balance must be greater than 0.');
        if (!(withdraw > 0)) throw new Error('First-year spending must be greater than 0.');
        if (!(infl >= 0 && infl <= 15)) throw new Error('Yearly spending increase must be between 0% and 15%.');
        if (!(rate >= -20 && rate <= 20)) throw new Error('Annual return must be between −20% and 20%.');
        if (!(Number.isInteger(target) && target >= 1 && target <= 60)) throw new Error('Target years must be a whole number from 1 to 60.');
        if (oth < 0) throw new Error('Other income must be at least 0.');
        if (!(Number.isInteger(othstart) && othstart >= 1 && othstart <= 60)) throw new Error('Other income starts in a whole year from 1 to 60.');

        const r = rate / 100, pi = infl / 100, yearly = [];
        const incomeAt = year => year >= othstart ? oth * Math.pow(1 + pi, year - 1) : 0;
        const gapAt = (spending, year) => Math.max(spending * Math.pow(1 + pi, year - 1) - incomeAt(year), 0);
        let remaining = balance, total = 0, lasts = null;
        for (let year = 1; year <= 100; year++) {
            const planned = gapAt(withdraw, year), partial = remaining < planned;
            const actual = Math.min(remaining, planned), growth = (remaining - actual) * r;
            if (partial) lasts = year - 1 + remaining / planned;
            remaining = (remaining - actual) * (1 + r); total += actual;
            yearly.push({ year, withdrawal: actual, income: incomeAt(year), growth, balance: remaining, total });
            if (partial || (remaining === 0 && !(oth >= withdraw && year + 1 >= othstart))) {
                if (lasts === null) lasts = year;
                break;
            }
        }
        const horizon = lasts === null ? 100 : Math.min(100, Math.max(10, yearly.length + 1));
        while (yearly.length < horizon) {
            const year = yearly.length + 1;
            yearly.push({ year, withdrawal: 0, income: incomeAt(year), growth: 0, balance: 0, total });
        }

        let low = 0, high = balance + (othstart === 1 ? oth : 0);
        if (!Number.isFinite(high)) throw new Error('These amounts are too large to calculate. Enter smaller amounts.');
        for (let iteration = 0; iteration < 80; iteration++) {
            const candidate = low + (high - low) / 2;
            let available = balance, succeeds = true;
            for (let year = 1; year <= target; year++) {
                const amount = gapAt(candidate, year);
                if (available < amount) { succeeds = false; break; }
                available = (available - amount) * (1 + r);
            }
            if (succeeds) low = candidate; else high = candidate;
        }
        const initialRate = gapAt(withdraw, 1) / balance * 100;
        const incomeCoverage = Math.min(incomeAt(1) / withdraw, 1) * 100;
        if (![total, low, initialRate, ...yearly.flatMap(row => Object.values(row))].every(Number.isFinite)) {
            throw new Error('These amounts are too large to calculate. Enter smaller amounts.');
        }
        return { lasts, total, maxSpending: low, initialRate, incomeCoverage, yearly };
    }

    const api = { calculate };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.MoneyLastCalc = api;
})(this);
