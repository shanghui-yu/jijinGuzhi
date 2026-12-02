const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const Engine = require('../tools/file-converter-engine.js');

const root = path.join(__dirname, '..');

test('Magic-byte and extension format detection', async () => {
    assert.equal(Engine.detectFormat('photo.unknown', Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), '').id, 'png');
    assert.equal(Engine.detectFormat('pic.bin', Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0]), '').id, 'jpg');
    assert.equal(Engine.detectFormat('icon.bin', Uint8Array.from([0x00, 0x00, 0x01, 0x00, 0x02, 0x00]), '').id, 'ico');
    assert.equal(Engine.detectFormat('doc.bin', Buffer.from('%PDF-1.4\n'), '').id, 'pdf');
    assert.equal(Engine.detectFormat('vec.dat', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>'), '').id, 'svg');
    assert.equal(Engine.detectFormat('clip.bin', Buffer.from('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhi'), '').id, 'vtt');
    assert.equal(Engine.detectFormat('table.csv', Buffer.from('a,b\n1,2'), 'text/csv').id, 'csv');

    const xlsxBytes = await Engine.rowsToXlsx([['code', 'name'], ['000001', '测试']]);
    assert.equal(Engine.detectFormat('renamed.zip', xlsxBytes, 'application/zip').id, 'xlsx');

    const zipBytes = await Engine.createZip([{ name: 'hello.txt', data: 'world' }]);
    assert.equal(Engine.detectFormat('archive.bin', zipBytes, '').id, 'zip');
});

test('Target format matrix handles single, homogeneous image batches, mixed batches, and archives', () => {
    const pngTargets = Engine.getTargetFormats([{ id: 'png' }]).map(t => t.id);
    assert.ok(pngTargets.includes('webp'));
    assert.ok(pngTargets.includes('ico'));
    assert.ok(pngTargets.includes('pdf'));
    assert.ok(!pngTargets.includes('png'));
    assert.ok(!pngTargets.includes('pdf-merge'));

    const twoImages = Engine.getTargetFormats([{ id: 'png' }, { id: 'jpg' }]).map(t => t.id);
    assert.equal(twoImages[0], 'pdf-merge');
    assert.ok(twoImages.includes('webp'));
    assert.ok(twoImages.includes('zip'));

    const mixed = Engine.getTargetFormats([{ id: 'png' }, { id: 'csv' }]).map(t => t.id);
    assert.deepEqual(mixed, ['zip']);

    const zipTargets = Engine.getTargetFormats([{ id: 'zip' }]).map(t => t.id);
    assert.equal(zipTargets[0], 'extract');
});

test('ZIP pack and unpack preserves UTF-8 filenames and verifies CRC32', async () => {
    const entries = [
        { name: '说明/基金净值.txt', data: Buffer.from('华夏成长混合 000001\n', 'utf8') },
        { name: 'metrics.json', data: Buffer.from('{"ok":true,"count":42}', 'utf8') }
    ];
    const zip = await Engine.createZip(entries, { compress: true });
    const parsed = await Engine.parseZip(zip);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].name, '说明/基金净值.txt');
    assert.equal(Buffer.from(parsed[0].data).toString('utf8'), '华夏成长混合 000001\n');
    assert.equal(Buffer.from(parsed[1].data).toString('utf8'), '{"ok":true,"count":42}');

    // Corrupt a payload byte inside entry 0 and verify CRC32 check triggers
    const corrupted = new Uint8Array(zip);
    const entry0PayloadOffset = 30 + Buffer.byteLength('说明/基金净值.txt', 'utf8');
    corrupted[entry0PayloadOffset] ^= 0xFF;
    await assert.rejects(() => Engine.parseZip(corrupted));
});

test('GZIP round-trip compression and decompression', async () => {
    const original = Buffer.from('Repeat line for gzip test\n'.repeat(20), 'utf8');
    const gz = await Engine.gzipBytes(original);
    assert.equal(gz[0], 0x1F);
    assert.equal(gz[1], 0x8B);
    assert.ok(gz.length < original.length);
    const back = await Engine.gunzipBytes(gz);
    assert.equal(Buffer.from(back).toString('utf8'), original.toString('utf8'));
});

test('OOXML XLSX write and read round-trip preserves leading zeros, numbers, CJK, and XML characters', async () => {
    const input = [
        ['code', 'name', 'nav', 'note'],
        ['000001', '华夏 & 成长 <混合>', 1.842, '蓝筹 "核心"'],
        ['161725', '招商中证白酒', 0.9245, '指数型']
    ];
    const xlsxBytes = await Engine.rowsToXlsx(input, { sheetName: 'Funds' });
    const parsed = await Engine.xlsxToRows(xlsxBytes);
    assert.deepEqual(parsed.headers, ['code', 'name', 'nav', 'note']);
    assert.equal(parsed.records.length, 2);
    assert.equal(parsed.records[0].code, '000001');
    assert.equal(parsed.records[0].name, '华夏 & 成长 <混合>');
    assert.equal(parsed.records[0].nav, 1.842);
    assert.equal(parsed.records[0].note, '蓝筹 "核心"');
    assert.equal(parsed.records[1].code, 161725);
});

test('Structured data conversions across CSV/BOM, TSV, JSON, JSONL, YAML, XML, HTML, Markdown, SQL', async () => {
    const csv = 'code,name,nav,tag\n000001,"Alpha, Growth",1.5,equity\n000002,"Beta\nLine",2.25,bond';
    const csvBytes = Engine.encodeText(csv);

    const xlsxOut = await Engine.convertStructuredData(csvBytes, 'csv', 'xlsx', {});
    const jsonFromXlsx = await Engine.convertStructuredData(xlsxOut, 'xlsx', 'json', { pretty: true });
    const records = JSON.parse(Engine.decodeText(jsonFromXlsx, 'utf-8'));
    assert.equal(records.length, 2);
    assert.equal(records[0].code, '000001');
    assert.equal(records[0].name, 'Alpha, Growth');
    assert.equal(records[0].nav, 1.5);
    assert.equal(records[1].name, 'Beta\nLine');

    const csvWithBom = await Engine.convertStructuredData(jsonFromXlsx, 'json', 'csv', { bom: true });
    assert.deepEqual(Array.from(csvWithBom.subarray(0, 3)), [0xEF, 0xBB, 0xBF]);

    const yamlBytes = await Engine.convertStructuredData(jsonFromXlsx, 'json', 'yaml', {});
    const jsonFromYaml = await Engine.convertStructuredData(yamlBytes, 'yaml', 'json', {});
    assert.equal(JSON.parse(Engine.decodeText(jsonFromYaml, 'utf-8'))[0].tag, 'equity');

    const xmlBytes = await Engine.convertStructuredData(jsonFromXlsx, 'json', 'xml', {});
    const tsvFromXml = await Engine.convertStructuredData(xmlBytes, 'xml', 'tsv', {});
    assert.ok(Engine.decodeText(tsvFromXml, 'utf-8').includes('000001\tAlpha, Growth'));

    const htmlBytes = await Engine.convertStructuredData(csvBytes, 'csv', 'html', {});
    const backFromHtml = await Engine.convertStructuredData(htmlBytes, 'html', 'json', {});
    assert.equal(JSON.parse(Engine.decodeText(backFromHtml, 'utf-8'))[0].code, '000001');

    const mdBytes = await Engine.convertStructuredData(csvBytes, 'csv', 'md', {});
    assert.match(Engine.decodeText(mdBytes, 'utf-8'), /\| code \| name \| nav \| tag \|/);

    const sqlBytes = await Engine.convertStructuredData(jsonFromXlsx, 'json', 'sql', { tableName: 'funds' });
    const sqlText = Engine.decodeText(sqlBytes, 'utf-8');
    assert.match(sqlText, /^INSERT INTO "funds"/);
    assert.match(sqlText, /VALUES \('000001', 'Alpha, Growth', 1\.5, 'equity'\);/);

    const jsonlBytes = await Engine.convertStructuredData(jsonFromXlsx, 'json', 'jsonl', {});
    const parsedJsonl = await Engine.convertStructuredData(jsonlBytes, 'jsonl', 'csv', {});
    assert.ok(Engine.decodeText(parsedJsonl, 'utf-8').includes('Alpha, Growth'));
});

test('Document and subtitle conversions (Markdown <-> HTML, SRT <-> VTT <-> LRC)', () => {
    const md = '# 标题\n\n第一段包含 **加粗** 与 `code`。\n\n- 列表一\n- 列表二';
    const html = Engine.markdownToHtml(md, { title: 'Test', standalone: true });
    assert.match(html, /<h1>标题<\/h1>/);
    assert.match(html, /<strong>加粗<\/strong>/);
    assert.match(html, /<ul><li>列表一<\/li><li>列表二<\/li><\/ul>/);

    const backMd = Engine.htmlToMarkdown(html);
    assert.match(backMd, /# 标题/);
    assert.match(backMd, /\*\*加粗\*\*/);

    const srt = '1\n00:00:01,250 --> 00:00:04,500\nHello 世界\n\n2\n00:00:05,000 --> 00:00:08,100\nLine 2';
    const cues = Engine.parseSubtitles(srt, 'srt');
    assert.equal(cues.length, 2);
    assert.equal(cues[0].startMs, 1250);
    assert.equal(cues[0].endMs, 4500);

    const vtt = Engine.serializeSubtitles(cues, 'vtt');
    assert.match(vtt, /^WEBVTT\n\n00:00:01\.250 --> 00:00:04\.500/);
    const vttCues = Engine.parseSubtitles(vtt, 'vtt');
    assert.equal(vttCues.length, 2);
    assert.equal(vttCues[1].text, 'Line 2');

    const lrc = Engine.serializeSubtitles(cues, 'lrc');
    assert.match(lrc, /\[00:01\.25\]Hello 世界/);
    const lrcCues = Engine.parseSubtitles(lrc, 'lrc');
    assert.equal(lrcCues[0].startMs, 1250);
});

test('Binary media encoders produce valid BMP, ICO, multi-page PDF 1.4, and PCM WAV headers', () => {
    // 3x2 RGBA -> 24-bit BMP (row stride = (9 + 3) & ~3 = 12 bytes, total = 54 + 24 = 78 bytes)
    const rgba = new Uint8Array(3 * 2 * 4).fill(255);
    rgba[0] = 200; rgba[1] = 100; rgba[2] = 50; rgba[3] = 255;
    const bmp = Engine.rgbaToBmp(rgba, 3, 2);
    const bmpBuf = Buffer.from(bmp);
    assert.equal(String.fromCharCode(bmp[0], bmp[1]), 'BM');
    assert.equal(bmp.length, 78);
    assert.equal(bmpBuf.readUInt32LE(2), 78);
    assert.equal(bmpBuf.readUInt16LE(28), 24);

    // Multi-size ICO (including 256px encoded as width byte 0)
    const fakePng = Uint8Array.from([0x89, 0x50, 0x4E, 0x47, 1, 2, 3, 4]);
    const ico = Engine.pngFramesToIco([
        { width: 32, height: 32, pngBytes: fakePng },
        { width: 256, height: 256, pngBytes: fakePng }
    ]);
    assert.equal(Buffer.from(ico).readUInt16LE(0), 0);
    assert.equal(Buffer.from(ico).readUInt16LE(2), 1);
    assert.equal(Buffer.from(ico).readUInt16LE(4), 2);
    assert.equal(ico[6], 32);
    assert.equal(ico[22], 0); // 256px -> 0 byte in ICO directory

    // Multi-page PDF 1.4
    const fakeJpg = Uint8Array.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0xFF, 0xD9]);
    const pdf = Engine.jpegsToPdf([
        { jpegBytes: fakeJpg, width: 800, height: 600 },
        { jpegBytes: fakeJpg, width: 600, height: 800 }
    ], { pageMode: 'a4' });
    const pdfStr = Buffer.from(pdf).toString('latin1');
    assert.ok(pdfStr.startsWith('%PDF-1.4\n'));
    assert.ok(pdfStr.includes('/Count 2'));
    assert.ok(pdfStr.includes('/Filter /DCTDecode'));
    assert.ok(pdfStr.includes('xref\n0 9\n'));
    assert.ok(pdfStr.trimEnd().endsWith('%%EOF'));

    // 16-bit stereo WAV
    const chL = new Float32Array([0, 0.5, -1, 1.5]);
    const chR = new Float32Array([0, -0.5, 1, -1.5]);
    const wav = Engine.pcmToWav([chL, chR], 48000);
    const wavBuf = Buffer.from(wav);
    assert.equal(wavBuf.subarray(0, 4).toString('ascii'), 'RIFF');
    assert.equal(wavBuf.subarray(8, 12).toString('ascii'), 'WAVE');
    assert.equal(wavBuf.readUInt32LE(24), 48000);
    assert.equal(wavBuf.readUInt16LE(22), 2);
    assert.equal(wavBuf.length, 44 + 4 * 2 * 2);
    assert.equal(wavBuf.readInt16LE(44 + 3 * 4), 32767); // clamped +1.5
    assert.equal(wavBuf.readInt16LE(44 + 3 * 4 + 2), -32768); // clamped -1.5
});

test('Bilingual HTML pages expose SEO metadata, converter scripts, GEO signals, and valid navigation links', () => {
    const zhHtml = fs.readFileSync(path.join(root, 'tools/file-converter.html'), 'utf8');
    const enHtml = fs.readFileSync(path.join(root, 'en/tools/file-converter.html'), 'utf8');
    const zhCss = fs.readFileSync(path.join(root, 'tools/file-converter.css'), 'utf8');

    for (const [label, html, lang, expectedCanon] of [
        ['zh', zhHtml, 'zh-CN', 'https://113688.xyz/tools/file-converter.html'],
        ['en', enHtml, 'en', 'https://113688.xyz/en/tools/file-converter.html']
    ]) {
        assert.ok(html.includes(`<html lang="${lang}">`), `${label}: lang`);
        assert.ok(html.includes(`<link rel="canonical" href="${expectedCanon}">`), `${label}: canonical`);
        assert.ok(html.includes('href="/tools/file-converter.css?v=20261123-1"'), `${label}: css`);
        assert.ok(html.includes('src="/tools/file-converter-engine.js?v=20261123-1"'), `${label}: engine script`);
        assert.ok(html.includes('src="/tools/file-converter-ui.js?v=20261123-1"'), `${label}: ui script`);
        assert.ok(html.includes('<div class="fc-app" id="fc-app"></div>'), `${label}: mount node`);
        assert.ok(html.includes('property="og:title"'), `${label}: Open Graph title`);
        assert.ok(html.includes('class="fc-route-table"'), `${label}: static conversion table`);
        assert.doesNotMatch(html, /filee/i, `${label}: no third-party Filee mention`);
        assert.doesNotMatch(html, /cdn\.jsdelivr|unpkg\.com|fonts\.googleapis\.com/i, `${label}: no external CDN`);
        const jsonLd = html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/);
        assert.ok(jsonLd, `${label}: JSON-LD exists`);
        const parsed = JSON.parse(jsonLd[1]);
        assert.deepEqual(parsed['@graph'].map(n => n['@type']), ['WebApplication', 'BreadcrumbList', 'FAQPage']);
        assert.ok(Array.isArray(parsed['@graph'][0].featureList) && parsed['@graph'][0].featureList.length >= 4, `${label}: featureList present`);
    }

    assert.doesNotMatch(zhCss, /filee/i, 'css: no Filee mention');
    const zhHub = fs.readFileSync(path.join(root, 'tools/index.html'), 'utf8');
    const enHub = fs.readFileSync(path.join(root, 'en/tools/index.html'), 'utf8');
    const enHome = fs.readFileSync(path.join(root, 'en/index.html'), 'utf8');
    const llmsTxt = fs.readFileSync(path.join(root, 'llms.txt'), 'utf8');
    assert.ok(zhHub.includes('href="/tools/file-converter.html"'));
    assert.ok(enHub.includes('href="/en/tools/file-converter.html"'));
    assert.doesNotMatch(enHub, /filee/i, 'en/tools/index.html: no Filee mention');
    assert.ok(enHome.includes('href="/en/tools/file-converter.html"'));
    assert.ok(llmsTxt.includes('https://113688.xyz/tools/file-converter.html'));
    assert.ok(llmsTxt.includes('https://113688.xyz/en/tools/file-converter.html'));
});
