(function (root) {
    'use strict';

    function categoryMultiplier(category, year, baseYear = 2025) {
        return category.annual[year] && category.annual[baseYear] ? category.annual[baseYear] / category.annual[year] : null;
    }

    function calculate(inputs = {}, cpi, data) {
        const { year, salary } = inputs;
        if (!Number.isInteger(year) || year < 1950 || year > 2024) throw new Error('Enter a whole year from 1950 to 2024.');
        if (typeof salary !== 'number' || !Number.isFinite(salary) || salary < 0) throw new Error('Enter a finite annual salary of $0 or more.');
        const baseYear = data.baseYear;
        if (!cpi[year] || !cpi[baseYear]) throw new Error('CPI data is unavailable for the selected year.');
        const priceMultiple = cpi[baseYear] / cpi[year];
        const pastValue = salary / priceMultiple, todayEquivalent = salary * priceMultiple;
        if (todayEquivalent > Number.MAX_SAFE_INTEGER) throw new Error('Salary is too large; enter a smaller dollar amount.');
        const categories = data.categories.map(category => ({
            id: category.id, label: category.label, firstYear: category.firstYear,
            multiplier: categoryMultiplier(category, year, baseYear)
        })).sort((a, b) => (b.multiplier ?? -Infinity) - (a.multiplier ?? -Infinity));
        const incomeYear = Math.max(...Object.keys(data.income.annual).map(Number));
        const pastIncome = data.income.annual[year], latestIncome = data.income.annual[incomeYear];
        const income = pastIncome ? {
            year: incomeYear, past: pastIncome, latest: latestIncome,
            multiple: latestIncome / pastIncome, priceMultiple: cpi[incomeYear] / cpi[year]
        } : null;
        return {
            year, salary, baseYear, pastValue, todayEquivalent, priceMultiple,
            cumulativeInflation: (priceMultiple - 1) * 100,
            annualRate: (priceMultiple ** (1 / (baseYear - year)) - 1) * 100,
            categories, income
        };
    }

    const api = { calculate, categoryMultiplier };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.SalaryInflationCalc = api;
})(this);
