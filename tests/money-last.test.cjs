const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { calculate } = require('../en/tools/money-last-engine.js');

const defaults = { balance: 500000, withdraw: 30000, infl: 2.5, rate: 6, target: 30 };
const socialSecurity = { ...defaults, balance: 300000, withdraw: 36000 };
const near = (actual, expected, tolerance = 1e-7) => assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} != ${expected}`);

test('browser export works without a DOM and leaves inputs unchanged', () => {
    const context = vm.createContext({});
    vm.runInContext(readFileSync(require.resolve('../en/tools/money-last-engine.js'), 'utf8'), context);
    assert.equal(typeof context.MoneyLastCalc.calculate, 'function');
    near(context.MoneyLastCalc.calculate(Object.freeze({ ...defaults })).lasts, calculate(defaults).lasts);
});

for (const [oth, othstart, rate, years] of [
    [16800, 1, 4, '17.6'], [24000, 6, 4, '17.1'], [29760, 9, 4, '12.8'],
    [16800, 1, 6, '21.6'], [24000, 6, 6, '21.6'], [29760, 9, 6, '18.6']
]) {
    test(`Social Security $${oth} starting in year ${othstart} at ${rate}% lasts ${years} years`, () => {
        assert.equal(calculate({ ...socialSecurity, oth, othstart, rate }).lasts.toFixed(1), years);
    });
}

test('omitting other income retains the legacy duration and target withdrawals', () => {
    const result = calculate(defaults);
    assert.deepEqual(result, calculate({ ...defaults, oth: 0, othstart: 1 }));
    assert.deepEqual(result, calculate({ ...defaults, oth: 0, othstart: 60 }));
    assert.equal(result.lasts.toFixed(1), '23.8');
    assert.equal(result.maxSpending.toFixed(2), '26007.62');
    assert.equal(calculate({ ...defaults, rate: 4 }).maxSpending.toFixed(2), '20413.05');
});

test('delayed income includes inflation during the wait and only the gap leaves the portfolio', () => {
    const result = calculate({ ...socialSecurity, oth: 24000, othstart: 6, rate: 4 });
    const first = result.yearly[0], sixth = result.yearly[5];
    assert.equal(first.income, 0);
    assert.equal(first.withdrawal, 36000);
    assert.equal(first.growth, (300000 - 36000) * 0.04);
    assert.equal(first.balance, (300000 - 36000) * 1.04);
    assert.ok(result.yearly.slice(0, 5).every(row => row.income === 0));
    near(sixth.income, 27153.797109375);
    near(sixth.withdrawal, 12000 * 1.025 ** 5);
    assert.equal(result.incomeCoverage, 0);
    near(calculate({ ...socialSecurity, oth: 16800 }).incomeCoverage, 16800 / 36000 * 100);
    const depletion = result.yearly.findIndex(row => row.balance === 0);
    const final = result.yearly[depletion], previous = result.yearly[depletion - 1];
    assert.equal(final.withdrawal, previous.balance);
    near(result.lasts, depletion + previous.balance / (12000 * 1.025 ** depletion));
    assert.equal(result.yearly[depletion + 1].withdrawal, 0);
    assert.ok(result.yearly[depletion + 1].income > 0);
});

test('the target solver matches independent 33-year spending examples with delayed income', () => {
    for (const [oth, othstart, at4, at6] of [
        [16800, 1, '28160.86', '31589.27'],
        [24000, 6, '30945.73', '33251.53'],
        [29760, 9, '32547.12', '34082.90']
    ]) {
        for (const [rate, expected] of [[4, at4], [6, at6]]) {
            const inputs = { ...socialSecurity, target: 33, oth, othstart, rate };
            const max = calculate(inputs).maxSpending;
            assert.equal(max.toFixed(2), expected);
            assert.ok(calculate({ ...inputs, withdraw: max - 0.01 }).lasts >= 33);
            assert.ok(calculate({ ...inputs, withdraw: max + 0.01 }).lasts < 33);
        }
    }
});

test('income covering spending does not grow the portfolio by its surplus and gives 100+ years', () => {
    for (const oth of [36000, 40000]) {
        const result = calculate({ ...socialSecurity, oth, rate: 0 });
        assert.equal(result.lasts, null);
        assert.equal(result.total, 0);
        assert.equal(result.incomeCoverage, 100);
        assert.equal(result.yearly.length, 100);
        assert.ok(result.yearly.every(row => row.withdrawal === 0 && row.balance === 300000));
    }
    const bridge = { ...socialSecurity, balance: 36000, oth: 36000, othstart: 2, infl: 0, rate: 0 };
    assert.equal(calculate(bridge).lasts, null);
    assert.ok(calculate({ ...bridge, balance: 35999 }).lasts < 1);
    const result = calculate({ ...defaults, balance: 100, withdraw: 1000, oth: 1000, infl: 0, rate: 0 });
    near(result.maxSpending, 1000 + 100 / 30);
});

test('invalid inputs and overflow produce readable errors', () => {
    for (const [key, invalid, message] of [
        ['balance', [0, -1], /balance/i], ['withdraw', [0, -1], /spending/i],
        ['infl', [-1, 16], /increase/i], ['rate', [-21, 21], /return/i],
        ['target', [0, 61, 2.5], /target years/i], ['oth', [-1], /other income/i],
        ['othstart', [0, 61, 2.5], /other income starts/i]
    ]) {
        for (const value of invalid) assert.throws(() => calculate({ ...defaults, [key]: value }), message);
        for (const value of [NaN, Infinity, '1']) assert.throws(() => calculate({ ...defaults, [key]: value }), /finite/i);
    }
    assert.throws(() => calculate(), /finite/i);
    assert.throws(() => calculate({ ...defaults, balance: 1e308, withdraw: 1e307, rate: 20 }), /too large/i);
});
