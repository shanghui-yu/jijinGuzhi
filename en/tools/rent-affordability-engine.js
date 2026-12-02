(function (root) {
    'use strict';

    // Pure functions for the rent affordability calculator. All amounts are gross (pre-tax) unless noted.
    const HOURS_PER_YEAR = 2080;
    // Common lender debt-to-income reference line. It is a lending guideline, not a legal limit.
    const DEBT_RATIO_LIMIT = 0.43;
    const PERIODS = ['year', 'month', 'hour'];

    const isNumber = v => typeof v === 'number' && Number.isFinite(v);

    // Converts an income entered per year, per month, or per hour into an annual gross amount.
    function annualFromIncome(income, period = 'year') {
        if (!isNumber(income) || income <= 0) throw new Error('Gross income must be a finite number greater than 0.');
        if (!PERIODS.includes(period)) throw new Error('Income period must be year, month, or hour.');
        if (period === 'month') return income * 12;
        if (period === 'hour') return income * HOURS_PER_YEAR;
        return income;
    }

    // Mode 1: the most rent that fits an income. Optional monthly debt payments only affect the debt check.
    function rentFromIncome({ income, period = 'year', debts } = {}) {
        const annual = annualFromIncome(income, period);
        const other = debts === undefined || debts === null ? 0 : debts;
        if (!isNumber(other) || other < 0) throw new Error('Monthly debt payments must be a finite number at least 0.');
        const monthly = annual / 12;
        const rentAt = share => annual * share / 12;
        const result = {
            annualIncome: annual,
            monthlyIncome: monthly,
            hourlyIncome: annual / HOURS_PER_YEAR,
            rent25: rentAt(0.25),
            rent30: rentAt(0.30),
            rent35: rentAt(0.35),
            rent40Rule: annual / 40,
            debts: other,
            housingDebtRatio: null,
            debtWarning: false
        };
        if (other > 0) {
            // Rent at the 30% level plus other monthly debt payments, as a share of gross monthly income.
            result.housingDebtRatio = (result.rent30 + other) / monthly;
            result.debtWarning = result.housingDebtRatio > DEBT_RATIO_LIMIT + 1e-9;
        }
        return result;
    }

    // Mode 2: the income a monthly rent requires under the 40x rule and the 30% rule.
    // Both rules give the same figure, because 12 / 0.30 = 40.
    function incomeFromRent({ rent } = {}) {
        if (!isNumber(rent) || rent <= 0) throw new Error('Monthly rent must be a finite number greater than 0.');
        const annual40 = rent * 40;
        const annual30 = rent * 12 / 0.30;
        return {
            monthlyRent: rent,
            annualIncome40: annual40,
            annualIncome30: annual30,
            monthlyIncome: annual40 / 12,
            hourlyIncome: annual40 / HOURS_PER_YEAR
        };
    }

    const api = { HOURS_PER_YEAR, DEBT_RATIO_LIMIT, annualFromIncome, rentFromIncome, incomeFromRent };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.RentAffordabilityCalc = api;
})(this);
