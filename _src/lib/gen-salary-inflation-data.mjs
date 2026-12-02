import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = new URL('../../output/article-200k/bls/', import.meta.url);
const output = new URL('../../en/tools/salary-inflation-data.js', import.meta.url);
const json = async file => JSON.parse(await readFile(new URL(file, source), 'utf8'));
const definitions = [
    ['rent', 'Rent of primary residence', 'CUUR0000SEHA'],
    ['college', 'College tuition and fees', 'CUUR0000SEEB01'],
    ['insurance', 'Motor vehicle insurance', 'CUUR0000SETE'],
    ['dining', 'Food away from home', 'CUUR0000SEFV'],
    ['electricity', 'Electricity', 'CUUR0000SEHF01'],
    ['vehicles', 'New vehicles', 'CUUR0000SETA01'],
    ['medical', 'Medical care', 'CPIMEDNS'],
    ['daycare', 'Day care and preschool', 'CUUR0000SEEB03'],
    ['shelter', 'Shelter', 'CUUR0000SAH1'],
    ['groceries', 'Food at home', 'CUUR0000SAF11']
];

async function annualCsv(seriesId) {
    // These saved FRED downloads already contain calendar-year averages, not monthly rows.
    const [header, ...rows] = (await readFile(new URL(`${seriesId}.csv`, source), 'utf8')).trim().split(/\r?\n/);
    if (header !== `observation_date,${seriesId}`) throw new Error(`Unexpected CSV header for ${seriesId}.`);
    const annual = {};
    for (const row of rows) {
        const [date, text] = row.split(',');
        if (!text || text === '.') continue;
        const year = Number(date.slice(0, 4)), value = Number(text);
        if (!date.endsWith('-01-01') || annual[year] || !(value > 0)) throw new Error(`Invalid annual observation: ${row}`);
        annual[year] = value;
    }
    return annual;
}

export async function generateData() {
    const annualApi = await json('bls_api_annual.json');
    const monthly = {};
    for (const file of ['api_1996.json', 'api_2006.json', 'api_2016.json']) {
        for (const series of (await json(file)).Results.series) {
            const years = monthly[series.seriesID] ||= {};
            for (const row of series.data) {
                if (!/^M(0[1-9]|1[0-2])$/.test(row.period) || !Number.isFinite(Number(row.value))) continue;
                (years[row.year] ||= {})[row.period] = Number(row.value);
            }
        }
    }
    const categories = [];
    for (const [id, label, seriesId] of definitions) {
        const api = annualApi[seriesId];
        const annual = api || await annualCsv(seriesId);
        // Reproduce the article's available-month mean, checked against its saved 3-decimal annual values.
        // All earlier API years have 12 months. In 2025 October is missing; insurance also lacks November.
        if (api) for (const [year, value] of Object.entries(api)) {
            const values = Object.values(monthly[seriesId][year]);
            const expectedMonths = Number(year) === 2025 ? (id === 'insurance' ? 10 : 11) : 12;
            const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
            if (values.length !== expectedMonths || Math.abs(mean - value) > 0.00051) throw new Error(`${seriesId} ${year}: annual average does not match the article snapshot.`);
        }
        if (!annual[2025]) throw new Error(`${seriesId}: missing 2025 annual average.`);
        categories.push({
            id, label, seriesId, blsSeriesId: seriesId === 'CPIMEDNS' ? 'CUUR0000SAM' : seriesId,
            source: api ? `https://data.bls.gov/timeseries/${seriesId}` : `https://fred.stlouisfed.org/series/${seriesId}`,
            firstYear: Math.min(...Object.keys(annual).map(Number)),
            averageMethod: api ? 'Mean of available monthly observations; saved article annual average at 3 decimals.' : 'Calendar-year average already supplied by the saved FRED annual CSV.',
            ...(api ? { months2025: Object.keys(monthly[seriesId][2025]).length } : {}),
            annual
        });
    }
    const annual = await annualCsv('MEHOINUSA646N');
    return { baseYear: 2025, categories, income: {
        label: 'Median household income', seriesId: 'MEHOINUSA646N',
        source: 'https://fred.stlouisfed.org/series/MEHOINUSA646N',
        firstYear: Math.min(...Object.keys(annual).map(Number)), annual
    } };
}

export const renderData = data => `// U.S. CPI-U category annual averages, not seasonally adjusted, and nominal Census median household income.\n// Sources: BLS https://www.bls.gov/cpi/ and FRED https://fred.stlouisfed.org/ ; series-specific links below.\n// Reproduces output/article-200k/calc_200k_numbers.py: saved FRED annual averages and BLS API annual summary.\n// 2025: no October BLS observation; API tuition/day care average 11 months, insurance 10 (November also absent).\n// Other API years require 12 numeric months. No missing months or earlier years are interpolated.\n// Regenerate after BLS publishes a new annual average: update the source snapshots, run node _src/lib/gen-salary-inflation-data.mjs,\n// then node _src/lib/gen-salary-inflation-tables.mjs and node _src/build.mjs. Review baseYear and coverage when updating.\nwindow.SALARY_INFLATION_DATA = ${JSON.stringify(data, null, 2)};\n`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const data = await generateData();
    await writeFile(output, renderData(data));
    console.log(`Generated ${data.categories.length} category annual series and ${data.income.seriesId}; base year ${data.baseYear}.`);
    for (const category of [...data.categories, data.income]) console.log(`${category.seriesId}: ${category.label}, ${category.firstYear}–${Math.max(...Object.keys(category.annual).map(Number))}`);
}
