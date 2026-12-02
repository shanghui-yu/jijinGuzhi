(function (root) {
    'use strict';

    // Payment per $1 borrowed per month. APR 0 uses 1 / n.
    function paymentFactor(ratePct, years) {
        const n = years * 12;
        if (ratePct === 0) return 1 / n;
        const i = ratePct / 100 / 12;
        return i / -Math.expm1(-n * Math.log1p(i));
    }

    function validate(x) {
        const num = v => typeof v === 'number' && Number.isFinite(v);
        if (!num(x.income) || x.income <= 0) throw new Error('Annual gross income must be a finite number greater than 0.');
        if (!num(x.debts) || x.debts < 0) throw new Error('Monthly debt payments must be a finite number at least 0.');
        if (!num(x.down) || x.down < 0) throw new Error('Down payment must be a finite number at least 0.');
        if (!num(x.rate) || x.rate < 0 || x.rate > 30) throw new Error('Mortgage rate must be between 0% and 30%.');
        if (!Number.isInteger(x.years) || x.years < 1 || x.years > 40) throw new Error('Loan term must be a whole number from 1 to 40 years.');
        if (!num(x.tax) || x.tax < 0 || x.tax > 10) throw new Error('Property tax must be between 0% and 10% of the price per year.');
        if (!num(x.ins) || x.ins < 0) throw new Error('Home insurance must be a finite number at least 0.');
        if (!num(x.hoa) || x.hoa < 0) throw new Error('HOA dues must be a finite number at least 0.');
        if (!num(x.pmi) || x.pmi < 0 || x.pmi > 5) throw new Error('PMI must be between 0% and 5% of the loan per year.');
        if (!num(x.front) || x.front < 0 || x.front > 100) throw new Error('Front-end limit must be between 0% and 100%.');
        if (!num(x.back) || x.back < 0 || x.back > 100) throw new Error('Back-end limit must be between 0% and 100%.');
    }

    // Returns the highest price whose monthly housing cost fits the budget.
    // Cost at price P with loan L = P - D (D = down payment):
    //   L × m + P × t + I + HOA + PMI, where m = payment per $ borrowed,
    //   t = property tax per $ of price per month, I = insurance per month,
    //   PMI = L × p (p = PMI per $ of loan per month) only when D < 20% of P.
    function calculate(inputs = {}) {
        validate(inputs);
        const { income, debts, down: D, rate, years, tax, ins, hoa, pmi, front, back } = inputs;

        const gross = income / 12;
        const frontAmount = front / 100 * gross;
        const backAmount = back / 100 * gross - debts;
        const maxHousing = Math.min(frontAmount, backAmount);
        const binding = frontAmount <= backAmount ? 'front' : 'back';
        if (!(maxHousing > 0)) throw new Error('No monthly housing budget remains under these limits. Lower the monthly debt payments or raise the limits.');

        const m = paymentFactor(rate, years);
        const t = tax / 100 / 12, p = pmi / 100 / 12;
        const budget = maxHousing - ins / 12 - hoa;   // left for principal, interest, property tax, and PMI

        // No-PMI solution (valid when price > D and D >= 20% of price)
        const priceNoPmi = (budget + D * m) / (m + t);
        // PMI solution (valid when price > D and D < 20% of price)
        const pricePmi = (budget + D * (m + p)) / (m + t + p);
        const noPmiValid = priceNoPmi > D && priceNoPmi <= 5 * D;
        const pmiValid = pricePmi > D && pricePmi > 5 * D;

        let price, regime;
        if (noPmiValid && (!pmiValid || priceNoPmi >= pricePmi)) {
            price = priceNoPmi; regime = 'no-pmi';
        } else if (pmiValid) {
            price = pricePmi; regime = 'pmi';
        } else if (priceNoPmi <= D) {
            // The budget covers no loan: pay cash for the price the budget supports.
            if (budget <= 0 || t === 0) throw new Error('Insurance and HOA use the whole housing budget, so no home price fits these limits.');
            price = budget / t; regime = 'cash';
        } else {
            // Neither solution is consistent. Cost jumps when PMI starts, so the maximum is the 20%-down price.
            price = 5 * D; regime = 'boundary';
        }

        const loan = regime === 'cash' ? 0 : price - D;
        const downPayment = regime === 'cash' ? price : D;
        const pmiApplies = regime === 'pmi';
        const monthly = {
            principalInterest: loan * m,
            propertyTax: price * t,
            insurance: ins / 12,
            hoa,
            pmi: pmiApplies ? loan * p : 0
        };
        monthly.total = monthly.principalInterest + monthly.propertyTax + monthly.insurance + monthly.hoa + monthly.pmi;

        return {
            price, loan, downPayment, downPct: downPayment / price,
            maxHousing, frontAmount, backAmount, binding, regime, pmiApplies, monthly
        };
    }

    const api = { calculate };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.AffordabilityCalc = api;
})(this);
