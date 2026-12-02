const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { calculate } = require('../en/tools/affordability-engine.js');

const defaults = {
    income: 110000, debts: 500, down: 70000, rate: 6.5, years: 30,
    tax: 1.1, ins: 1800, hoa: 0, pmi: 0.5, front: 28, back: 36
};
const cents = (actual, expected) => assert.ok(Math.abs(actual - expected) <= 0.01, `${actual} != ${expected}`);

// Independent check, written from the stated method rather than the engine's closed forms.
// Monthly cost at price P: principal and interest on P - down (no loan when P <= down),
// property tax, insurance, HOA, and PMI when down is under 20% of P.
function monthlyCost(price, x) {
    const loan = Math.max(price - x.down, 0);
    const i = x.rate / 1200, n = x.years * 12;
    const principalInterest = i === 0 ? loan / n : loan * i * Math.pow(1 + i, n) / (Math.pow(1 + i, n) - 1);
    const pmi = loan > 0 && x.down < 0.2 * price ? loan * x.pmi / 1200 : 0;
    return principalInterest + price * x.tax / 1200 + x.ins / 12 + x.hoa + pmi;
}

function independentMaxHousing(x) {
    const gross = x.income / 12;
    return Math.min(x.front / 100 * gross, x.back / 100 * gross - x.debts);
}

// Cost rises with price, so bisection finds the highest price with cost <= budget.
function searchMaxPrice(x, budget) {
    let lo = 0, hi = 1e10;
    for (let k = 0; k < 300; k++) {
        const mid = (lo + hi) / 2;
        if (monthlyCost(mid, x) <= budget) lo = mid; else hi = mid;
    }
    return lo;
}

function assertSolvedPrice(x, result, { boundary = false } = {}) {
    const budget = independentMaxHousing(x);
    assert.ok(Math.abs(result.maxHousing - budget) <= 1e-9, `maxHousing ${result.maxHousing} != ${budget}`);
    const edge = searchMaxPrice(x, budget);
    assert.ok(Math.abs(result.price - edge) <= Math.max(0.01, edge * 1e-9), `price ${result.price} != search ${edge}`);
    const cost = monthlyCost(result.price, x);
    if (boundary) {
        assert.ok(cost <= budget + 0.01, `boundary cost ${cost} exceeds budget ${budget}`);
        assert.ok(monthlyCost(result.price + 0.01, x) > budget, 'cost just above the boundary price must exceed the budget');
    } else {
        cents(cost, budget);
    }
    const expectedPmi = result.price - x.down > 0 && x.down < 0.2 * result.price;
    assert.equal(result.pmiApplies, expectedPmi, 'PMI regime must follow the 20% down-payment rule');
    assert.equal(result.monthly.pmi > 0, expectedPmi);
    return cost;
}

test('UMD browser export works without a DOM', () => {
    const context = vm.createContext({});
    vm.runInContext(readFileSync(require.resolve('../en/tools/affordability-engine.js'), 'utf8'), context);
    assert.equal(typeof context.AffordabilityCalc.calculate, 'function');
    cents(context.AffordabilityCalc.calculate(defaults).price, calculate(defaults).price);
});

test('default inputs: front-end limit binds, PMI applies, and the price matches the independent search', () => {
    const r = calculate(defaults);
    assert.equal(r.binding, 'front');
    assert.equal(r.regime, 'pmi');
    cents(r.maxHousing, 0.28 * 110000 / 12);
    cents(r.price, 377355.09);
    cents(r.loan, r.price - 70000);
    assertSolvedPrice(defaults, r);
    cents(r.downPct * r.price, 70000);
    // Monthly breakdown at the solved price
    const i = 0.065 / 12, n = 360, factor = i * Math.pow(1 + i, n) / (Math.pow(1 + i, n) - 1);
    cents(r.monthly.principalInterest, r.loan * factor);
    cents(r.monthly.propertyTax, r.price * 0.011 / 12);
    cents(r.monthly.insurance, 150);
    cents(r.monthly.pmi, r.loan * 0.005 / 12);
    cents(r.monthly.total, r.maxHousing);
});

test('PMI regime: a 10% down payment keeps PMI in the monthly cost', () => {
    const x = { ...defaults, down: 40000 };
    const r = calculate(x);
    assert.equal(r.regime, 'pmi');
    assert.ok(r.downPct < 0.2);
    assertSolvedPrice(x, r);
    cents(r.monthly.pmi, r.loan * 0.005 / 12);
});

test('no-PMI case: a 32% down payment solves with no PMI line', () => {
    const x = { ...defaults, down: 150000 };
    const r = calculate(x);
    assert.equal(r.regime, 'no-pmi');
    assert.equal(r.pmiApplies, false);
    assert.equal(r.monthly.pmi, 0);
    assert.ok(r.downPct >= 0.2);
    cents(r.price, 464917.43);
    assertSolvedPrice(x, r);
});

test('back-end limit binds when monthly debts are high enough', () => {
    const x = { ...defaults, debts: 1500 };
    const r = calculate(x);
    assert.equal(r.binding, 'back');
    cents(r.maxHousing, 1800);
    assertSolvedPrice(x, r);
});

test('boundary case: no solution is consistent, so the price is the 20%-down price', () => {
    const x = { income: 120000, debts: 0, down: 50000, rate: 6.5, years: 30, tax: 1.1, ins: 1800, hoa: 0, pmi: 0.5, front: 16.8, back: 43 };
    const r = calculate(x);
    assert.equal(r.regime, 'boundary');
    assert.equal(r.price, 250000);
    assert.equal(r.pmiApplies, false);
    assert.equal(r.downPct, 0.2);
    assert.ok(r.monthly.total < r.maxHousing, 'cost at the boundary price is below the budget');
    assertSolvedPrice(x, r, { boundary: true });
});

test('cash case: the budget supports no loan, so the price is limited by tax and insurance alone', () => {
    const x = { ...defaults, down: 3000000 };
    const r = calculate(x);
    assert.equal(r.regime, 'cash');
    assert.equal(r.loan, 0);
    assert.equal(r.downPct, 1);
    assert.equal(r.downPayment, r.price);
    assert.ok(r.price < x.down);
    const cashBudget = 0.28 * 110000 / 12 - 150;   // front-end budget minus insurance per month
    cents(r.price, cashBudget / (0.011 / 12));
    assertSolvedPrice(x, r);
});

test('zero down payment always carries PMI and still matches the search', () => {
    const x = { ...defaults, down: 0 };
    const r = calculate(x);
    assert.equal(r.regime, 'pmi');
    assert.equal(r.downPct, 0);
    assertSolvedPrice(x, r);
});

test('APR 0 uses payment factor 1/n and matches the search', () => {
    const x = { ...defaults, rate: 0 };
    const r = calculate(x);
    cents(r.monthly.principalInterest, r.loan / 360);
    assertSolvedPrice(x, r);
    assert.ok(r.price > calculate(defaults).price, 'a 0% loan supports a higher price');
});

test('stretch comparison uses the same inputs with 31% and 43% limits', () => {
    const stretch = { ...defaults, front: 31, back: 43 };
    const r = calculate(stretch);
    cents(r.maxHousing, 0.31 * 110000 / 12);
    assertSolvedPrice(stretch, r);
    assert.ok(r.price > calculate(defaults).price);
});

test('rate curve from 4% to 9% in 0.5% steps is non-increasing and fits the budget at each point', () => {
    let previous = Infinity;
    for (let rate = 4; rate <= 9.0001; rate += 0.5) {
        const x = { ...defaults, rate };
        const r = calculate(x);
        assert.ok(r.price <= previous, `price rose at ${rate}%`);
        previous = r.price;
        assertSolvedPrice(x, r, { boundary: r.regime === 'boundary' });
    }
});

test('impossible budgets produce readable errors', () => {
    assert.throws(() => calculate({ ...defaults, debts: 3500 }), /No monthly housing budget/);
    assert.throws(() => calculate({ ...defaults, front: 0 }), /No monthly housing budget/);
    assert.throws(() => calculate({ ...defaults, ins: 31200 }), /Insurance and HOA use the whole housing budget/);
});

test('invalid inputs produce readable errors', () => {
    const cases = [
        ['income', [0, -1, NaN, Infinity], /Annual gross income/],
        ['debts', [-1, NaN], /Monthly debt payments/],
        ['down', [-1, NaN], /Down payment/],
        ['rate', [-0.1, 30.1, NaN], /Mortgage rate/],
        ['years', [0, 41, 1.5, NaN], /Loan term/],
        ['tax', [-1, 10.1], /Property tax/],
        ['ins', [-1, NaN], /Home insurance/],
        ['hoa', [-1], /HOA/],
        ['pmi', [-1, 5.1], /PMI/],
        ['front', [-1, 101], /Front-end limit/],
        ['back', [-1, 101], /Back-end limit/]
    ];
    for (const [key, values, message] of cases) {
        for (const value of values) assert.throws(() => calculate({ ...defaults, [key]: value }), message, `${key}=${value}`);
    }
    assert.throws(() => calculate(), /Annual gross income/);
});

test('randomized inputs: every solved price matches the independent search and the PMI rule', () => {
    let state = 20261009;
    const rand = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
    const between = (a, b) => a + (b - a) * rand();
    let solved = 0, rejected = 0;
    for (let k = 0; k < 400; k++) {
        const x = {
            income: between(40000, 300000), debts: between(0, 4000), down: between(0, 800000),
            rate: rand() < 0.05 ? 0 : between(0, 12), years: [15, 20, 30][Math.floor(rand() * 3)],
            tax: between(0, 3), ins: between(300, 6000), hoa: between(0, 500), pmi: between(0, 1.5),
            front: between(20, 40), back: between(30, 50)
        };
        let r;
        try { r = calculate(x); }
        catch (error) {
            assert.match(error.message, /No monthly housing budget|Insurance and HOA use the whole/, JSON.stringify(x));
            rejected++;
            continue;
        }
        solved++;
        assertSolvedPrice(x, r, { boundary: r.regime === 'boundary' });
    }
    assert.ok(solved > 300, `only ${solved} cases solved`);
    assert.ok(rejected < 100, `${rejected} cases rejected`);
});
