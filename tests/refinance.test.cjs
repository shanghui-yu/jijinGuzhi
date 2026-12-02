const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { calculate } = require('../en/tools/refinance-engine.js');

const defaults = {
    balance: 300000, currentRate: 7, remainingMonths: 324,
    newRate: 6, newTermMonths: 360, closingCosts: 6000, rollIn: false
};
const near = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('UMD browser export works without a DOM and leaves inputs unchanged', () => {
    const context = vm.createContext({});
    vm.runInContext(readFileSync(require.resolve('../en/tools/refinance-engine.js'), 'utf8'), context);
    assert.equal(typeof context.RefinanceCalc.calculate, 'function');
    const inputs = Object.freeze({ ...defaults });
    near(context.RefinanceCalc.calculate(inputs).newPayment, calculate(inputs).newPayment);
});

test('payment matches $300,000 at 6% over 360 months', () => {
    const result = calculate(defaults);
    near(result.newPayment, 1798.651575458257, 1e-9);
    assert.equal(result.newPayment.toFixed(2), '1798.65');
});

test('zero and near-zero rates retain the principal and scheduled term', () => {
    const result = calculate({ ...defaults, currentRate: 0, newRate: 0, remainingMonths: 24, newTermMonths: 12 });
    assert.equal(result.oldPayment, 12500);
    assert.equal(result.newPayment, 25000);
    assert.equal(result.interestOld, 0);
    assert.equal(result.interestNew, 0);
    assert.equal(result.totalPaidOld, 300000);
    assert.equal(result.totalPaidNew, 300000);
    assert.equal(result.monthly[11].balNew, 0);
    assert.equal(result.monthly[23].balOld, 0);
    const tiny = calculate({ ...defaults, currentRate: 1e-12, newRate: 1e-12 });
    near(tiny.newPayment, defaults.balance / defaults.newTermMonths, 1e-7);
    assert.equal(tiny.monthly.at(-1).balNew, 0);
});

test('rolled-in closing costs change principal, payment, upfront cash, and starting advantage', () => {
    const cash = calculate(defaults), rolled = calculate({ ...defaults, rollIn: true });
    assert.equal(cash.newPrincipal, 300000);
    assert.equal(cash.upfront, 6000);
    assert.equal(rolled.newPrincipal, 306000);
    assert.equal(rolled.upfront, 0);
    assert.equal(rolled.simpleBreakEven, null);
    near(rolled.newPayment, cash.newPayment * 1.02);
    near(rolled.monthly[0].cumAdvantage, -6000 + 300000 * 7 / 100 / 12 - 306000 * 6 / 100 / 12);
    near(rolled.lifetimeNetSavings, rolled.totalPaidOld - rolled.totalPaidNew);
});

test('simple break-even is closing costs divided by positive monthly savings, rounded up', () => {
    const result = calculate(defaults);
    assert.equal(result.simpleBreakEven, Math.ceil(6000 / result.monthlySavings));
    assert.equal(calculate({ ...defaults, closingCosts: 0 }).simpleBreakEven, null);
});

test('a longer new term has a later true break-even, with the first crossing at that month', () => {
    const result = calculate(defaults);
    assert.ok(result.trueBreakEven >= result.simpleBreakEven);
    assert.ok(result.trueBreakEven > 1);
    assert.ok(result.monthly[result.trueBreakEven - 2].cumAdvantage < 0);
    assert.ok(result.monthly[result.trueBreakEven - 1].cumAdvantage >= 0);
    assert.ok(result.monthly.slice(0, result.trueBreakEven - 1).every(row => row.cumAdvantage < 0));
});

test('a higher rate gives negative monthly savings and no break-even', () => {
    const result = calculate({ ...defaults, newRate: 9, newTermMonths: 324 });
    assert.ok(result.monthlySavings < 0);
    assert.equal(result.simpleBreakEven, null);
    assert.equal(result.trueBreakEven, null);
    assert.ok(result.lifetimeNetSavings < 0);
});

test('a lower payment can still have negative lifetime savings after a term reset', () => {
    const result = calculate({ ...defaults, remainingMonths: 180 });
    assert.ok(result.monthlySavings > 0);
    assert.ok(result.lifetimeNetSavings < 0);
    near(result.monthly.at(-1).cumAdvantage, result.lifetimeNetSavings);
});

test('equal loans without fees have zero advantage and first meet break-even in month 1', () => {
    const result = calculate({ ...defaults, currentRate: 6, remainingMonths: 360, closingCosts: 0 });
    assert.equal(result.monthlySavings, 0);
    assert.equal(result.simpleBreakEven, null);
    assert.equal(result.trueBreakEven, 1);
    assert.equal(result.lifetimeNetSavings, 0);
    assert.ok(result.monthly.every(row => row.cumAdvantage === 0));
});

test('schedules finish in the specified months, stay at zero, and include a partial final year', () => {
    for (const [remainingMonths, newTermMonths] of [[1, 12], [324, 360], [330, 180], [480, 479]]) {
        const result = calculate({ ...defaults, remainingMonths, newTermMonths });
        assert.equal(result.monthly.length, Math.max(remainingMonths, newTermMonths));
        assert.deepEqual(result.monthly.map(row => row.m), Array.from({ length: result.monthly.length }, (_, i) => i + 1));
        for (const [key, months] of [['balOld', remainingMonths], ['balNew', newTermMonths]]) {
            if (months > 1) assert.ok(result.monthly[months - 2][key] > 0);
            assert.ok(result.monthly.slice(months - 1).every(row => row[key] === 0));
        }
        assert.equal(result.yearly.length, Math.ceil(result.monthly.length / 12));
        near(result.totalPaidOld, result.oldPayment * remainingMonths);
        near(result.totalPaidNew, result.newPayment * newTermMonths);
        near(result.interestOld, result.totalPaidOld - defaults.balance);
        near(result.interestNew, result.totalPaidNew - result.newPrincipal);
        near(result.lifetimeNetSavings, result.totalPaidOld - result.totalPaidNew - result.upfront);
        for (const year of result.yearly) {
            const row = result.monthly[Math.min(year.year * 12, result.monthly.length) - 1];
            assert.equal(year.balOld, row.balOld);
            assert.equal(year.balNew, row.balNew);
            assert.equal(year.cumAdvantage, row.cumAdvantage);
            near(year.cumAdvantage, year.cumSavings + year.balOld - year.balNew - result.upfront);
        }
    }
});

test('invalid amounts, rates, terms, and closing-cost choices produce readable errors', () => {
    for (const [key, invalid, message] of [
        ['balance', [0, -1, NaN, Infinity, '300000'], /balance.*greater than 0/i],
        ['currentRate', [-1, 31, NaN, Infinity], /current interest rate.*0%.*30%/i],
        ['newRate', [-1, 31, NaN, Infinity], /new interest rate.*0%.*30%/i],
        ['remainingMonths', [0, 481, 12.5, NaN, Infinity], /remaining term.*1.*480/i],
        ['newTermMonths', [11, 481, 12.5, NaN, Infinity], /new loan term.*12.*480/i],
        ['closingCosts', [-1, NaN, Infinity], /closing costs.*at least 0/i],
        ['rollIn', [undefined, 1, 'true'], /closing costs upfront.*add them/i]
    ]) {
        for (const value of invalid) assert.throws(() => calculate({ ...defaults, [key]: value }), message);
    }
    assert.throws(() => calculate(), /balance/i);
    assert.doesNotThrow(() => calculate({ ...defaults, currentRate: 30, newRate: 30, remainingMonths: 480, newTermMonths: 480, closingCosts: 0 }));
});
