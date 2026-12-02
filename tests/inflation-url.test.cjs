const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const script = readFileSync(require.resolve('../tools/tool-kit.js'), 'utf8');
const inflation = readFileSync(require.resolve('../en/tools/inflation.html'), 'utf8');

function openCalculator(search = '') {
    const location = new URL('https://113688.xyz/en/tools/inflation.html' + search);
    const frames = [];
    const window = {};
    vm.runInNewContext(script, {
        window, location, URLSearchParams,
        document: { documentElement: { lang: 'en' } },
        history: { replaceState: (_state, _title, url) => { location.href = new URL(url, location); } },
        requestAnimationFrame: callback => frames.push(callback),
    });
    const bind = (name, defaultValue) => {
        const input = { name, type: 'number', value: defaultValue };
        const events = {};
        let result;
        window.ToolKit.bind({
            elements: [input], querySelectorAll: () => [],
            addEventListener: (type, callback) => { events[type] = callback; },
        }, values => { result = values[name]; }, { syncOnLoad: false });
        return {
            result: () => result,
            change(value) {
                input.value = value;
                events.input();
                frames.shift()();
            },
        };
    };
    return { location, historical: bind('amt', '100'), future: bind('amount', '1000') };
}

test('inflation opens with calculated defaults and a clean URL, then writes edited inputs', () => {
    const { location, historical, future } = openCalculator();
    assert.equal(historical.result(), 100);
    assert.equal(future.result(), 1000);
    assert.equal(location.search, '');
    historical.change('125');
    future.change('2000');
    assert.equal(location.search, '?amt=125&amount=2000');
});

test('inflation restores a partial shared link without adding the other form defaults', () => {
    const { location, historical, future } = openCalculator('?amt=125');
    assert.equal(historical.result(), 125);
    assert.equal(future.result(), 1000);
    assert.equal(location.search, '?amt=125');
    future.change('2000');
    assert.equal(location.search, '?amt=125&amount=2000');
    assert.equal((inflation.match(/syncOnLoad: false/g) || []).length, 2);
});
