const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { simulate, compare } = require('../en/tools/debt-payoff-engine.js');

const defaults = [
    { name: 'Credit card A', balance: 6200, apr: 24.9, minPayment: 186 },
    { name: 'Credit card B', balance: 1800, apr: 19.9, minPayment: 54 },
    { name: 'Personal loan', balance: 9500, apr: 11.5, minPayment: 250 },
    { name: 'Medical bill', balance: 900, apr: 0, minPayment: 50 }
];
const near = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('UMD browser export works without a DOM', () => {
    const context = vm.createContext({});
    vm.runInContext(readFileSync(require.resolve('../en/tools/debt-payoff-engine.js'), 'utf8'), context);
    assert.equal(typeof context.DebtPayoff.simulate, 'function');
    assert.equal(context.DebtPayoff.compare(defaults, 250).avalanche.months, 28);
});

test('single debt matches the closed-form amortization month count', () => {
    for (const [balance, apr, minPayment, extra] of [[6200, 24.9, 186, 250], [10000, 5, 200, 0], [900, 100, 100, 30]]) {
        const rate = apr / 100 / 12, payment = minPayment + extra;
        const months = Math.ceil(-Math.log(1 - rate * balance / payment) / Math.log(1 + rate));
        for (const method of ['avalanche', 'snowball']) {
            const result = simulate([{ name: 'One', balance, apr, minPayment }], extra, method);
            assert.equal(result.months, months);
            assert.equal(result.paidOff, true);
            assert.equal(result.payoffMonths[0].month, months);
            near(result.totalPaid, balance + result.totalInterest);
        }
    }
});

test('0% APR, final partial payment, and extra is ignored by minimum', () => {
    const debts = [{ name: 'No interest', balance: 950, apr: 0, minPayment: 100 }];
    const result = compare(debts, 100);
    assert.equal(result.avalanche.months, 5);
    assert.equal(result.snowball.months, 5);
    assert.equal(result.minimum.months, 10);
    for (const method of ['avalanche', 'snowball', 'minimum']) {
        assert.equal(result[method].totalInterest, 0);
        assert.equal(result[method].totalPaid, 950);
    }
    assert.equal(result.interestSaved, 0);
});

test('monthly budget stays constant after a minimum rolls over until the final month', () => {
    const debts = [
        { name: 'Small', balance: 150, apr: 12, minPayment: 100 },
        { name: 'Large', balance: 3000, apr: 12, minPayment: 80 }
    ];
    const budget = 220, rate = 0.01;
    for (const method of ['avalanche', 'snowball']) {
        const plan = simulate(debts, 40, method);
        let previous = 3150;
        plan.monthly.forEach((balance, index) => {
            const paid = previous * (1 + rate) - balance;
            if (index < plan.months - 1) near(paid, budget);
            else assert.ok(paid > 0 && paid <= budget + 1e-7);
            previous = balance;
        });
        assert.equal(plan.payoffMonths[0].month, 2);
        near(plan.yearly[0].paid, 12 * budget);
    }
});

test('unused payment moves to the next target in the same month; minimum never rolls over', () => {
    const debts = [{ name: 'A', balance: 10, apr: 0, minPayment: 20 }, { name: 'B', balance: 100, apr: 0, minPayment: 20 }];
    assert.deepEqual(simulate(debts, 10, 'snowball').monthly, [60, 10, 0]);
    assert.deepEqual(simulate(debts, 10, 'minimum').monthly, [80, 60, 40, 20, 0]);
});

test('avalanche costs no more interest on defaults and 200 seeded random cases', () => {
    const result = compare(defaults, 250);
    assert.ok(result.avalanche.totalInterest <= result.snowball.totalInterest);
    let seed = 20261004;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    for (let trial = 0; trial < 200; trial++) {
        const debts = Array.from({ length: 1 + Math.floor(random() * 8) }, (_, index) => {
            const balance = 100 + random() * 20000, apr = random() * 40;
            return { name: `Debt ${index + 1}`, balance, apr, minPayment: balance * apr / 100 / 12 + 10 + random() * 200 };
        });
        const plans = compare(debts, 50 + random() * 1000);
        assert.equal(plans.avalanche.paidOff, true);
        assert.equal(plans.snowball.paidOff, true);
        assert.ok(plans.avalanche.totalInterest <= plans.snowball.totalInterest + 1e-7, `Trial ${trial}`);
        for (const method of ['avalanche', 'snowball', 'minimum']) {
            const plan = plans[method];
            near(plan.yearly.reduce((sum, year) => sum + year.paid, 0), plan.totalPaid, 1e-6);
            near(plan.yearly.reduce((sum, year) => sum + year.interest, 0), plan.totalInterest, 1e-6);
        }
    }
});

test('fixed target order uses balance, APR, and original input index tie-breaks', () => {
    const debts = [
        { name: 'A', balance: 200, apr: 20, minPayment: 10 },
        { name: 'B', balance: 100, apr: 20, minPayment: 10 },
        { name: 'C', balance: 100, apr: 10, minPayment: 10 },
        { name: 'D', balance: 100, apr: 20, minPayment: 10 }
    ];
    assert.deepEqual(simulate(debts, 30, 'avalanche').order, [1, 3, 0, 2]);
    assert.deepEqual(simulate(debts, 30, 'snowball').order, [1, 3, 2, 0]);
    assert.deepEqual(simulate(debts, 30, 'minimum').order, [0, 1, 2, 3]);
});

test('zero balances do not participate and inputs remain unchanged', () => {
    const debts = [{ name: 'Closed', balance: 0, apr: 50, minPayment: 0 }, ...defaults];
    const before = JSON.stringify(debts);
    const result = compare(debts, 250);
    assert.deepEqual(result.avalanche.order, [1, 2, 3, 4]);
    assert.deepEqual(result.snowball.order, [4, 2, 1, 3]);
    assert.deepEqual(result.avalanche.payoffMonths.map(debt => debt.index), [1, 2, 3, 4]);
    assert.equal(JSON.stringify(debts), before);
});

test('all methods stop at 1200 months with null payoff months if debt remains', () => {
    for (const method of ['avalanche', 'snowball', 'minimum']) {
        const result = simulate([{ name: 'Slow', balance: 1201, apr: 0, minPayment: 1 }], 0, method);
        assert.equal(result.months, 1200);
        assert.equal(result.paidOff, false);
        assert.equal(result.payoffMonths[0].month, null);
        assert.equal(result.monthly.length, 1200);
        assert.equal(result.monthly.at(-1), 1);
        assert.equal(result.yearly.length, 100);
    }
    assert.equal(simulate([{ name: 'Exactly', balance: 1200, apr: 0, minPayment: 1 }], 0, 'avalanche').paidOff, true);
});

test('a minimum equal to or below interest never pays off and does not throw', () => {
    for (const minPayment of [10, 9]) {
        const result = simulate([{ name: 'Growing', balance: 1000, apr: 12, minPayment }], 200, 'minimum');
        assert.equal(result.paidOff, false);
        assert.equal(result.months, 1200);
        assert.ok(result.monthly.at(-1) >= 1000);
        near(result.totalPaid, minPayment * 1200);
    }
});

test('validation reports readable errors for invalid inputs and uncovered interest', () => {
    const debt = { name: 'Valid', balance: 1000, apr: 12, minPayment: 50 };
    assert.throws(() => simulate(null, 0, 'avalanche'), /list of debts/);
    assert.throws(() => simulate([], 0, 'avalanche'), /at least one debt/);
    assert.throws(() => simulate([{ ...debt, balance: 0 }], 0, 'avalanche'), /at least one debt/);
    for (const balance of [-1, NaN, Infinity]) assert.throws(() => simulate([{ ...debt, balance }], 0, 'avalanche'), /balance/);
    for (const apr of [-1, 101, NaN, Infinity]) assert.throws(() => simulate([{ ...debt, apr }], 0, 'avalanche'), /APR/);
    for (const minPayment of [0, -1, NaN, Infinity]) assert.throws(() => simulate([{ ...debt, minPayment }], 0, 'avalanche'), /minimum payment/);
    for (const extra of [-1, NaN, Infinity]) assert.throws(() => simulate([debt], extra, 'avalanche'), /Extra monthly payment/);
    assert.throws(() => simulate([debt], 0, 'unknown'), /Choose avalanche/);
    for (const method of ['avalanche', 'snowball']) {
        for (const minPayment of [10, 9]) assert.throws(() => simulate([{ ...debt, minPayment }], 0, method), /does not cover interest/);
    }
    assert.doesNotThrow(() => simulate([{ ...debt, apr: 100 }], 100, 'avalanche'));
});
