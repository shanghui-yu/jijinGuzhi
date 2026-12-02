(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.FileConverterEngine = factory();
    }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const utf8Encoder = new TextEncoder();
    const utf8Decoder = new TextDecoder('utf-8');
    const utf8FatalDecoder = new TextDecoder('utf-8', { fatal: true });

    const FORMATS = {
        png: { id: 'png', ext: 'png', mime: 'image/png', category: 'image', label: 'PNG', zhLabel: 'PNG 图片' },
        jpg: { id: 'jpg', ext: 'jpg', mime: 'image/jpeg', category: 'image', label: 'JPG', zhLabel: 'JPG 图片' },
        webp: { id: 'webp', ext: 'webp', mime: 'image/webp', category: 'image', label: 'WEBP', zhLabel: 'WEBP 图片' },
        gif: { id: 'gif', ext: 'gif', mime: 'image/gif', category: 'image', label: 'GIF', zhLabel: 'GIF 动图' },
        bmp: { id: 'bmp', ext: 'bmp', mime: 'image/bmp', category: 'image', label: 'BMP', zhLabel: 'BMP 位图' },
        avif: { id: 'avif', ext: 'avif', mime: 'image/avif', category: 'image', label: 'AVIF', zhLabel: 'AVIF 图片' },
        ico: { id: 'ico', ext: 'ico', mime: 'image/x-icon', category: 'image', label: 'ICO', zhLabel: 'ICO 图标' },
        svg: { id: 'svg', ext: 'svg', mime: 'image/svg+xml', category: 'image', label: 'SVG', zhLabel: 'SVG 矢量图' },

        xlsx: { id: 'xlsx', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', category: 'data', label: 'XLSX', zhLabel: 'Excel 工作簿' },
        csv: { id: 'csv', ext: 'csv', mime: 'text/csv;charset=utf-8', category: 'data', label: 'CSV', zhLabel: 'CSV 表格' },
        tsv: { id: 'tsv', ext: 'tsv', mime: 'text/tab-separated-values;charset=utf-8', category: 'data', label: 'TSV', zhLabel: 'TSV 制表符' },
        json: { id: 'json', ext: 'json', mime: 'application/json;charset=utf-8', category: 'data', label: 'JSON', zhLabel: 'JSON 数据' },
        jsonl: { id: 'jsonl', ext: 'jsonl', mime: 'application/x-ndjson;charset=utf-8', category: 'data', label: 'JSONL', zhLabel: 'JSONL 行数据' },
        yaml: { id: 'yaml', ext: 'yaml', mime: 'application/yaml;charset=utf-8', category: 'data', label: 'YAML', zhLabel: 'YAML 配置' },
        xml: { id: 'xml', ext: 'xml', mime: 'application/xml;charset=utf-8', category: 'data', label: 'XML', zhLabel: 'XML 文档' },
        ini: { id: 'ini', ext: 'ini', mime: 'text/plain;charset=utf-8', category: 'data', label: 'INI', zhLabel: 'INI 配置' },
        sql: { id: 'sql', ext: 'sql', mime: 'application/sql;charset=utf-8', category: 'data', label: 'SQL', zhLabel: 'SQL INSERT' },

        md: { id: 'md', ext: 'md', mime: 'text/markdown;charset=utf-8', category: 'document', label: 'MD', zhLabel: 'Markdown' },
        html: { id: 'html', ext: 'html', mime: 'text/html;charset=utf-8', category: 'document', label: 'HTML', zhLabel: 'HTML 网页' },
        txt: { id: 'txt', ext: 'txt', mime: 'text/plain;charset=utf-8', category: 'document', label: 'TXT', zhLabel: '纯文本 TXT' },
        log: { id: 'log', ext: 'log', mime: 'text/plain;charset=utf-8', category: 'document', label: 'LOG', zhLabel: '日志文件' },
        pdf: { id: 'pdf', ext: 'pdf', mime: 'application/pdf', category: 'document', label: 'PDF', zhLabel: 'PDF 文档' },

        srt: { id: 'srt', ext: 'srt', mime: 'application/x-subrip;charset=utf-8', category: 'subtitle', label: 'SRT', zhLabel: 'SRT 字幕' },
        vtt: { id: 'vtt', ext: 'vtt', mime: 'text/vtt;charset=utf-8', category: 'subtitle', label: 'VTT', zhLabel: 'WebVTT 字幕' },
        lrc: { id: 'lrc', ext: 'lrc', mime: 'text/plain;charset=utf-8', category: 'subtitle', label: 'LRC', zhLabel: 'LRC 歌词' },

        mp3: { id: 'mp3', ext: 'mp3', mime: 'audio/mpeg', category: 'audio', label: 'MP3', zhLabel: 'MP3 音频' },
        m4a: { id: 'm4a', ext: 'm4a', mime: 'audio/mp4', category: 'audio', label: 'M4A', zhLabel: 'M4A 音频' },
        wav: { id: 'wav', ext: 'wav', mime: 'audio/wav', category: 'audio', label: 'WAV', zhLabel: 'WAV 无损音轨' },
        ogg: { id: 'ogg', ext: 'ogg', mime: 'audio/ogg', category: 'audio', label: 'OGG', zhLabel: 'OGG 音频' },
        flac: { id: 'flac', ext: 'flac', mime: 'audio/flac', category: 'audio', label: 'FLAC', zhLabel: 'FLAC 音频' },
        aac: { id: 'aac', ext: 'aac', mime: 'audio/aac', category: 'audio', label: 'AAC', zhLabel: 'AAC 音频' },

        mp4: { id: 'mp4', ext: 'mp4', mime: 'video/mp4', category: 'video', label: 'MP4', zhLabel: 'MP4 视频' },
        webm: { id: 'webm', ext: 'webm', mime: 'video/webm', category: 'video', label: 'WEBM', zhLabel: 'WebM 视频' },
        mov: { id: 'mov', ext: 'mov', mime: 'video/quicktime', category: 'video', label: 'MOV', zhLabel: 'MOV 视频' },

        zip: { id: 'zip', ext: 'zip', mime: 'application/zip', category: 'archive', label: 'ZIP', zhLabel: 'ZIP 压缩包' },
        gz: { id: 'gz', ext: 'gz', mime: 'application/gzip', category: 'archive', label: 'GZIP', zhLabel: 'GZIP 压缩' },

        base64: { id: 'base64', ext: 'base64.txt', mime: 'text/plain;charset=utf-8', category: 'utility', label: 'Base64', zhLabel: 'Base64 编码' },
        'pdf-merge': { id: 'pdf-merge', ext: 'pdf', mime: 'application/pdf', category: 'document', label: 'Merge PDF', zhLabel: '合并 PDF' },
        extract: { id: 'extract', ext: '', mime: 'application/octet-stream', category: 'archive', label: 'Unzip', zhLabel: '解压浏览' },
        ungz: { id: 'ungz', ext: '', mime: 'application/octet-stream', category: 'archive', label: 'Decompress', zhLabel: '解压 GZ' },
        binary: { id: 'binary', ext: 'bin', mime: 'application/octet-stream', category: 'binary', label: 'FILE', zhLabel: '未知文件' }
    };

    const TARGET_DESCRIPTIONS = {
        webp: { desc: 'Smaller web image', zhDesc: '高压缩现代网页图' },
        png: { desc: 'Lossless transparent', zhDesc: '无损透明位图' },
        jpg: { desc: 'Compact photo format', zhDesc: '兼容相片压缩格式' },
        bmp: { desc: 'Uncompressed bitmap', zhDesc: '24 位无压缩位图' },
        ico: { desc: 'Multi-size app icon', zhDesc: '多尺寸站点图标' },
        pdf: { desc: 'Portable document', zhDesc: '跨设备便携 PDF' },
        'pdf-merge': { desc: 'All images in 1 PDF', zhDesc: '多图合为单个 PDF' },
        svg: { desc: 'Embedded SVG wrapper', zhDesc: 'SVG 矢量容器' },
        base64: { desc: 'Data URI text string', zhDesc: 'Data URI 文本串' },
        xlsx: { desc: 'Real Excel workbook', zhDesc: '真 Excel .xlsx 表' },
        csv: { desc: 'Excel-ready CSV', zhDesc: '兼容 Excel 表格' },
        tsv: { desc: 'Tab-delimited text', zhDesc: '制表符分隔文本' },
        json: { desc: 'Structured JSON', zhDesc: '结构化 JSON' },
        jsonl: { desc: 'Line-delimited JSON', zhDesc: '逐行 JSONL 数据' },
        yaml: { desc: 'Readable YAML config', zhDesc: '可读性 YAML' },
        xml: { desc: 'Standard XML tree', zhDesc: '标准 XML 数据' },
        md: { desc: 'Markdown document', zhDesc: 'Markdown 文档/表' },
        html: { desc: 'Styled HTML page', zhDesc: '带样式独立网页' },
        sql: { desc: 'SQL INSERT script', zhDesc: 'SQL 插入语句脚本' },
        txt: { desc: 'Clean plain text', zhDesc: '纯净 UTF-8 文本' },
        srt: { desc: 'SubRip subtitle', zhDesc: '通用 SRT 字幕' },
        vtt: { desc: 'HTML5 WebVTT cues', zhDesc: '网页 WebVTT 字幕' },
        lrc: { desc: 'Synced LRC lyrics', zhDesc: '同步 LRC 歌词' },
        wav: { desc: '16-bit PCM WAV', zhDesc: '无损 16-bit 音频' },
        zip: { desc: 'Pack into .zip', zhDesc: '打包为 ZIP 归档' },
        gz: { desc: 'Gzip compress', zhDesc: 'Gzip 单文件压缩' },
        extract: { desc: 'Inspect & extract', zhDesc: '查看并提取压缩包' },
        ungz: { desc: 'Restore original file', zhDesc: '还原 GZ 内原始文件' }
    };

    const EXT_ALIASES = {
        jpeg: 'jpg',
        yml: 'yaml',
        htm: 'html',
        markdown: 'md',
        gzip: 'gz',
        ndjson: 'jsonl',
        wave: 'wav'
    };

    const MIME_ALIASES = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/bmp': 'bmp',
        'image/avif': 'avif',
        'image/x-icon': 'ico',
        'image/vnd.microsoft.icon': 'ico',
        'image/svg+xml': 'svg',
        'text/csv': 'csv',
        'text/tab-separated-values': 'tsv',
        'application/json': 'json',
        'application/x-ndjson': 'jsonl',
        'application/yaml': 'yaml',
        'text/yaml': 'yaml',
        'application/xml': 'xml',
        'text/xml': 'xml',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
        'text/markdown': 'md',
        'text/html': 'html',
        'text/plain': 'txt',
        'application/pdf': 'pdf',
        'text/vtt': 'vtt',
        'application/x-subrip': 'srt',
        'audio/mpeg': 'mp3',
        'audio/mp4': 'm4a',
        'audio/wav': 'wav',
        'audio/x-wav': 'wav',
        'audio/ogg': 'ogg',
        'audio/flac': 'flac',
        'audio/aac': 'aac',
        'video/mp4': 'mp4',
        'video/webm': 'webm',
        'video/quicktime': 'mov',
        'application/zip': 'zip',
        'application/x-zip-compressed': 'zip',
        'application/gzip': 'gz',
        'application/x-gzip': 'gz'
    };

    function toUint8(input) {
        if (!input) return new Uint8Array(0);
        if (input instanceof Uint8Array) return input;
        if (input instanceof ArrayBuffer) return new Uint8Array(input);
        if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
        if (typeof input === 'string') return utf8Encoder.encode(input);
        return new Uint8Array(input);
    }

    function asciiAt(bytes, offset, str) {
        if (offset + str.length > bytes.length) return false;
        for (let i = 0; i < str.length; i++) {
            if (bytes[offset + i] !== str.charCodeAt(i)) return false;
        }
        return true;
    }

    function readU16LE(bytes, offset) {
        return bytes[offset] | (bytes[offset + 1] << 8);
    }

    function readU32LE(bytes, offset) {
        return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
    }

    function writeU16LE(view, offset, val) {
        view[offset] = val & 0xFF;
        view[offset + 1] = (val >>> 8) & 0xFF;
    }

    function writeU32LE(view, offset, val) {
        view[offset] = val & 0xFF;
        view[offset + 1] = (val >>> 8) & 0xFF;
        view[offset + 2] = (val >>> 16) & 0xFF;
        view[offset + 3] = (val >>> 24) & 0xFF;
    }

    function writeI32LE(view, offset, val) {
        writeU32LE(view, offset, val | 0);
    }

    function hasZipMember(bytes, needle) {
        // Quick scan of ZIP local file headers or central directory filenames.
        const marker = utf8Encoder.encode(needle);
        outer: for (let i = 0; i <= bytes.length - marker.length; i++) {
            if (bytes[i] !== marker[0]) continue;
            for (let j = 1; j < marker.length; j++) {
                if (bytes[i + j] !== marker[j]) continue outer;
            }
            return true;
        }
        return false;
    }

    function getExt(filename) {
        if (!filename || typeof filename !== 'string') return '';
        const base = filename.split(/[\\/]/).pop();
        const dot = base.lastIndexOf('.');
        if (dot <= 0 || dot === base.length - 1) return '';
        const raw = base.slice(dot + 1).toLowerCase();
        return EXT_ALIASES[raw] || raw;
    }

    function stemName(filename) {
        if (!filename || typeof filename !== 'string') return 'converted';
        const base = filename.split(/[\\/]/).pop();
        const dot = base.lastIndexOf('.');
        return dot > 0 ? base.slice(0, dot) : base;
    }

    function buildDetected(id, detectedBy) {
        const meta = FORMATS[id] || FORMATS.binary;
        return {
            id: meta.id,
            category: meta.category,
            detectedBy,
            mime: meta.mime,
            ext: meta.ext,
            label: meta.label,
            zhLabel: meta.zhLabel
        };
    }

    function detectMagicFormat(bytes, extHint) {
        if (!bytes || bytes.length < 2) return null;
        if (bytes.length >= 8 &&
            bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47 &&
            bytes[4] === 0x0D && bytes[5] === 0x0A && bytes[6] === 0x1A && bytes[7] === 0x0A) {
            return 'png';
        }
        if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF) {
            return 'jpg';
        }
        if (asciiAt(bytes, 0, 'GIF87a') || asciiAt(bytes, 0, 'GIF89a')) {
            return 'gif';
        }
        if (bytes.length >= 12 && asciiAt(bytes, 0, 'RIFF') && asciiAt(bytes, 8, 'WEBP')) {
            return 'webp';
        }
        if (bytes.length >= 12 && asciiAt(bytes, 0, 'RIFF') && asciiAt(bytes, 8, 'WAVE')) {
            return 'wav';
        }
        if (bytes.length >= 14 && bytes[0] === 0x42 && bytes[1] === 0x4D && (readU32LE(bytes, 6) === 0 || extHint === 'bmp')) {
            return 'bmp';
        }
        if (bytes.length >= 6 && bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00 && readU16LE(bytes, 4) > 0) {
            return 'ico';
        }
        if (asciiAt(bytes, 0, '%PDF-')) {
            return 'pdf';
        }
        if (bytes.length >= 3 && bytes[0] === 0x1F && bytes[1] === 0x8B && bytes[2] === 0x08) {
            return 'gz';
        }
        if (bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4B &&
            ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))) {
            if (extHint === 'xlsx' || hasZipMember(bytes, 'xl/workbook.xml')) {
                return 'xlsx';
            }
            return 'zip';
        }
        if (asciiAt(bytes, 0, 'fLaC')) return 'flac';
        if (asciiAt(bytes, 0, 'OggS')) return 'ogg';
        if (asciiAt(bytes, 0, 'ID3') || (bytes[0] === 0xFF && (bytes[1] === 0xFB || bytes[1] === 0xF3 || bytes[1] === 0xF2))) {
            return 'mp3';
        }
        if (bytes.length >= 4 && bytes[0] === 0x1A && bytes[1] === 0x45 && bytes[2] === 0xDF && bytes[3] === 0xA3) {
            return 'webm';
        }
        if (bytes.length >= 12 && asciiAt(bytes, 4, 'ftyp')) {
            const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
            if (brand === 'avif' || brand === 'avis') return 'avif';
            if (brand === 'M4A ' || brand === 'M4B ' || extHint === 'm4a') return 'm4a';
            if (brand === 'qt  ' || extHint === 'mov') return 'mov';
            return 'mp4';
        }
        // Inspect UTF-8 head for SVG
        const sample = decodeText(bytes.subarray(0, Math.min(bytes.length, 1024)), 'utf-8').trimStart();
        if (/^(?:<\?xml[^>]*>\s*)?(?:<!DOCTYPE\s+svg[^>]*>\s*)?<svg[\s>]/i.test(sample)) {
            return 'svg';
        }
        return null;
    }

    function sniffTextFormat(bytes) {
        if (!bytes || !bytes.length) return null;
        // Skip clearly binary bytes
        const probe = bytes.subarray(0, Math.min(bytes.length, 2048));
        for (let i = 0; i < probe.length; i++) {
            const b = probe[i];
            if (b === 0) return null;
        }
        const text = decodeText(probe, 'auto').trimStart();
        if (!text) return null;
        if (/^WEBVTT(?:\s|$)/m.test(text)) return 'vtt';
        if (/^\d+\r?\n\d{2}:\d{2}:\d{2},\d{3}\s*-->\s*\d{2}:\d{2}:\d{2},\d{3}/.test(text)) return 'srt';
        if (/^\[\d{2}:\d{2}\.\d{2,3}\]/.test(text)) return 'lrc';
        if (/^(?:<!DOCTYPE\s+html|<html[\s>])/i.test(text)) return 'html';
        if (/^<\?xml[\s?]/i.test(text)) return 'xml';
        if ((text[0] === '{' || text[0] === '[') && bytes.length <= 262144) {
            try {
                JSON.parse(decodeText(bytes, 'auto'));
                return 'json';
            } catch (_) { /* ignore */ }
        }
        return null;
    }

    function detectFormat(filename, bytes, mime) {
        const u8 = toUint8(bytes);
        const ext = getExt(filename);
        const magic = detectMagicFormat(u8, ext);
        if (magic) {
            return buildDetected(magic, 'magic');
        }
        if (ext && FORMATS[ext]) {
            return buildDetected(ext, 'extension');
        }
        const cleanMime = typeof mime === 'string' ? mime.split(';')[0].trim().toLowerCase() : '';
        if (cleanMime && MIME_ALIASES[cleanMime]) {
            return buildDetected(MIME_ALIASES[cleanMime], 'mime');
        }
        const sniffed = sniffTextFormat(u8);
        if (sniffed) {
            return buildDetected(sniffed, 'magic');
        }
        return buildDetected('binary', 'fallback');
    }

    function targetMeta(id) {
        const base = FORMATS[id] || FORMATS.binary;
        const desc = TARGET_DESCRIPTIONS[id] || { desc: base.label, zhDesc: base.zhLabel };
        return {
            id: base.id,
            ext: base.ext,
            mime: base.mime,
            category: base.category,
            label: base.label,
            zhLabel: base.zhLabel,
            desc: desc.desc,
            zhDesc: desc.zhDesc
        };
    }

    function getTargetIdsForSingle(sourceId) {
        const fmt = FORMATS[sourceId] || FORMATS.binary;
        if (fmt.category === 'image') {
            return ['webp', 'png', 'jpg', 'pdf', 'ico', 'bmp', 'svg', 'base64', 'zip'].filter(id => id !== sourceId);
        }
        if (fmt.category === 'data') {
            const list = ['xlsx', 'csv', 'json', 'md', 'html', 'tsv', 'yaml', 'xml', 'sql', 'zip'];
            return list.filter(id => id !== sourceId);
        }
        if (sourceId === 'md') {
            return ['html', 'pdf', 'txt', 'gz', 'zip'];
        }
        if (sourceId === 'html') {
            return ['md', 'txt', 'pdf', 'csv', 'json', 'zip'];
        }
        if (sourceId === 'txt' || sourceId === 'log') {
            return ['pdf', 'html', 'md', 'base64', 'gz', 'zip'];
        }
        if (fmt.category === 'subtitle') {
            return ['vtt', 'srt', 'lrc', 'txt', 'json', 'zip'].filter(id => id !== sourceId);
        }
        if (fmt.category === 'audio') {
            return ['wav', 'base64', 'gz', 'zip'];
        }
        if (fmt.category === 'video') {
            return ['png', 'jpg', 'webp', 'wav', 'zip'];
        }
        if (sourceId === 'zip') {
            return ['extract', 'gz'];
        }
        if (sourceId === 'gz') {
            return ['ungz', 'zip'];
        }
        if (sourceId === 'pdf') {
            return ['base64', 'gz', 'zip'];
        }
        return ['zip', 'gz', 'base64'];
    }

    function getTargetFormats(detectedList) {
        const list = (Array.isArray(detectedList) ? detectedList : [detectedList])
            .filter(Boolean)
            .map(d => (typeof d === 'string' ? d : d.id));
        if (!list.length) return [];

        if (list.length === 1) {
            return getTargetIdsForSingle(list[0]).map(targetMeta);
        }

        const uniqueSources = [...new Set(list)];
        const categories = [...new Set(list.map(id => (FORMATS[id] || FORMATS.binary).category))];

        if (categories.length === 1 && categories[0] === 'image') {
            const pool = ['pdf-merge', 'webp', 'png', 'jpg', 'pdf', 'ico', 'bmp', 'zip'];
            const filtered = uniqueSources.length === 1 ? pool.filter(id => id !== uniqueSources[0]) : pool;
            return filtered.map(targetMeta);
        }

        if (categories.length === 1 && categories[0] === 'data') {
            const pool = ['xlsx', 'csv', 'json', 'md', 'html', 'tsv', 'yaml', 'xml', 'sql', 'zip'];
            const filtered = uniqueSources.length === 1 ? pool.filter(id => id !== uniqueSources[0]) : pool;
            return filtered.map(targetMeta);
        }

        if (categories.length === 1 && categories[0] === 'subtitle') {
            const pool = ['vtt', 'srt', 'lrc', 'txt', 'json', 'zip'];
            const filtered = uniqueSources.length === 1 ? pool.filter(id => id !== uniqueSources[0]) : pool;
            return filtered.map(targetMeta);
        }

        if (categories.length === 1 && categories[0] === 'audio') {
            return ['wav', 'base64', 'zip'].map(targetMeta);
        }

        if (categories.length === 1 && categories[0] === 'video') {
            return ['png', 'jpg', 'webp', 'wav', 'zip'].map(targetMeta);
        }

        // Compute intersection of targets across heterogeneous batch
        let common = getTargetIdsForSingle(uniqueSources[0]);
        for (let i = 1; i < uniqueSources.length; i++) {
            const nextSet = new Set(getTargetIdsForSingle(uniqueSources[i]));
            common = common.filter(id => nextSet.has(id));
        }
        if (!common.includes('zip')) common.push('zip');
        return common.map(targetMeta);
    }

    // ===== Encoding & Text Decoding =====

    function stripBom(str) {
        return typeof str === 'string' ? str.replace(/^\uFEFF/, '') : '';
    }

    function decodeText(bytes, encoding) {
        const u8 = toUint8(bytes);
        const mode = (encoding || 'auto').toLowerCase();
        if (mode === 'gb18030' || mode === 'gbk') {
            try {
                return stripBom(new TextDecoder('gb18030').decode(u8));
            } catch (_) {
                return stripBom(utf8Decoder.decode(u8));
            }
        }
        if (mode === 'auto') {
            try {
                return stripBom(utf8FatalDecoder.decode(u8));
            } catch (_) {
                try {
                    return stripBom(new TextDecoder('gb18030').decode(u8));
                } catch (_2) {
                    return stripBom(utf8Decoder.decode(u8));
                }
            }
        }
        return stripBom(utf8Decoder.decode(u8));
    }

    function encodeText(text, options) {
        const addBom = Boolean(options && options.bom);
        const content = (addBom ? '\uFEFF' : '') + String(text == null ? '' : text);
        return utf8Encoder.encode(content);
    }

    function normalizeLineEndings(text, mode) {
        const str = String(text == null ? '' : text).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        return mode === 'crlf' ? str.replace(/\n/g, '\r\n') : str;
    }

    function bytesToBase64(bytes) {
        const u8 = toUint8(bytes);
        if (typeof Buffer === 'function') {
            return Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength).toString('base64');
        }
        const chunk = 0x8000;
        const parts = [];
        for (let i = 0; i < u8.length; i += chunk) {
            parts.push(String.fromCharCode.apply(null, u8.subarray(i, i + chunk)));
        }
        return btoa(parts.join(''));
    }

    function toDataUri(bytes, mime) {
        return `data:${mime || 'application/octet-stream'};base64,${bytesToBase64(bytes)}`;
    }

    // ===== CRC32, Deflate-Raw / GZIP, ZIP =====

    const CRC_TABLE = (() => {
        const table = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
            let c = i;
            for (let k = 0; k < 8; k++) {
                c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
            }
            table[i] = c >>> 0;
        }
        return table;
    })();

    function crc32(bytes) {
        const u8 = toUint8(bytes);
        let crc = 0xFFFFFFFF;
        for (let i = 0; i < u8.length; i++) {
            crc = CRC_TABLE[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8);
        }
        return (crc ^ 0xFFFFFFFF) >>> 0;
    }

    function getNodeZlib() {
        if (typeof process !== 'undefined' && process.versions && process.versions.node && typeof require === 'function') {
            try {
                return require('node:zlib');
            } catch (_) {
                return null;
            }
        }
        return null;
    }

    async function runCompressionStream(bytes, format, compress) {
        const Ctor = compress ? globalThis.CompressionStream : globalThis.DecompressionStream;
        if (typeof Ctor !== 'function') {
            throw new Error(`Browser lacks ${compress ? 'CompressionStream' : 'DecompressionStream'} for ${format}`);
        }
        const stream = new Blob([toUint8(bytes)]).stream().pipeThrough(new Ctor(format));
        const ab = await new Response(stream).arrayBuffer();
        return new Uint8Array(ab);
    }

    async function deflateRawBytes(bytes) {
        const u8 = toUint8(bytes);
        const zlib = getNodeZlib();
        if (zlib) return new Uint8Array(zlib.deflateRawSync(u8));
        return runCompressionStream(u8, 'deflate-raw', true);
    }

    async function inflateRawBytes(bytes) {
        const u8 = toUint8(bytes);
        const zlib = getNodeZlib();
        if (zlib) return new Uint8Array(zlib.inflateRawSync(u8));
        return runCompressionStream(u8, 'deflate-raw', false);
    }

    async function gzipBytes(bytes) {
        const u8 = toUint8(bytes);
        const zlib = getNodeZlib();
        if (zlib) return new Uint8Array(zlib.gzipSync(u8));
        return runCompressionStream(u8, 'gzip', true);
    }

    async function gunzipBytes(bytes) {
        const u8 = toUint8(bytes);
        const zlib = getNodeZlib();
        if (zlib) return new Uint8Array(zlib.gunzipSync(u8));
        return runCompressionStream(u8, 'gzip', false);
    }

    function toDosDateTime(date) {
        const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
        const year = Math.max(1980, d.getFullYear());
        const dosTime = ((d.getHours() & 0x1F) << 11) | ((d.getMinutes() & 0x3F) << 5) | ((d.getSeconds() >> 1) & 0x1F);
        const dosDate = (((year - 1980) & 0x7F) << 9) | (((d.getMonth() + 1) & 0x0F) << 5) | (d.getDate() & 0x1F);
        return { dosTime, dosDate };
    }

    function concatChunks(chunks) {
        let total = 0;
        for (let i = 0; i < chunks.length; i++) total += chunks[i].length;
        const out = new Uint8Array(total);
        let offset = 0;
        for (let i = 0; i < chunks.length; i++) {
            out.set(chunks[i], offset);
            offset += chunks[i].length;
        }
        return out;
    }

    async function createZip(entries, options) {
        const useCompress = !options || options.compress !== false;
        const canDeflate = Boolean(getNodeZlib() || typeof globalThis.CompressionStream === 'function');
        const localParts = [];
        const centralParts = [];
        let offset = 0;

        for (let i = 0; i < entries.length; i++) {
            const entry = entries[i];
            const cleanName = String(entry.name || `file-${i + 1}`).replace(/^\/+/, '');
            const nameBytes = utf8Encoder.encode(cleanName);
            const rawData = toUint8(entry.data);
            const crc = crc32(rawData);
            const { dosTime, dosDate } = toDosDateTime(entry.date);

            let payload = rawData;
            let method = 0;
            if (useCompress && canDeflate && rawData.length > 32) {
                try {
                    const compressed = await deflateRawBytes(rawData);
                    if (compressed.length < rawData.length) {
                        payload = compressed;
                        method = 8;
                    }
                } catch (_) {
                    method = 0;
                    payload = rawData;
                }
            }

            const flags = 0x0800; // UTF-8 filenames
            const localHeader = new Uint8Array(30 + nameBytes.length);
            writeU32LE(localHeader, 0, 0x04034B50);
            writeU16LE(localHeader, 4, 20);
            writeU16LE(localHeader, 6, flags);
            writeU16LE(localHeader, 8, method);
            writeU16LE(localHeader, 10, dosTime);
            writeU16LE(localHeader, 12, dosDate);
            writeU32LE(localHeader, 14, crc);
            writeU32LE(localHeader, 18, payload.length);
            writeU32LE(localHeader, 22, rawData.length);
            writeU16LE(localHeader, 26, nameBytes.length);
            writeU16LE(localHeader, 28, 0);
            localHeader.set(nameBytes, 30);

            localParts.push(localHeader, payload);

            const cdHeader = new Uint8Array(46 + nameBytes.length);
            writeU32LE(cdHeader, 0, 0x02014B50);
            writeU16LE(cdHeader, 4, 20);
            writeU16LE(cdHeader, 6, 20);
            writeU16LE(cdHeader, 8, flags);
            writeU16LE(cdHeader, 10, method);
            writeU16LE(cdHeader, 12, dosTime);
            writeU16LE(cdHeader, 14, dosDate);
            writeU32LE(cdHeader, 16, crc);
            writeU32LE(cdHeader, 20, payload.length);
            writeU32LE(cdHeader, 24, rawData.length);
            writeU16LE(cdHeader, 28, nameBytes.length);
            writeU16LE(cdHeader, 30, 0);
            writeU16LE(cdHeader, 32, 0);
            writeU16LE(cdHeader, 34, 0);
            writeU16LE(cdHeader, 36, 0);
            writeU32LE(cdHeader, 38, 0);
            writeU32LE(cdHeader, 42, offset);
            cdHeader.set(nameBytes, 46);

            centralParts.push(cdHeader);
            offset += localHeader.length + payload.length;
        }

        const centralBytes = concatChunks(centralParts);
        const eocd = new Uint8Array(22);
        writeU32LE(eocd, 0, 0x06054B50);
        writeU16LE(eocd, 4, 0);
        writeU16LE(eocd, 6, 0);
        writeU16LE(eocd, 8, entries.length);
        writeU16LE(eocd, 10, entries.length);
        writeU32LE(eocd, 12, centralBytes.length);
        writeU32LE(eocd, 16, offset);
        writeU16LE(eocd, 20, 0);

        return concatChunks([...localParts, centralBytes, eocd]);
    }

    async function parseZip(input) {
        const bytes = toUint8(input);
        if (bytes.length < 22) throw new Error('Invalid ZIP file (too short)');
        const minEocd = Math.max(0, bytes.length - 65558);
        let eocdOffset = -1;
        for (let pos = bytes.length - 22; pos >= minEocd; pos--) {
            if (readU32LE(bytes, pos) === 0x06054B50) {
                eocdOffset = pos;
                break;
            }
        }
        if (eocdOffset < 0) throw new Error('ZIP End of Central Directory not found');

        const entryCount = readU16LE(bytes, eocdOffset + 10);
        const cdSize = readU32LE(bytes, eocdOffset + 12);
        const cdOffset = readU32LE(bytes, eocdOffset + 16);
        if (cdOffset + cdSize > eocdOffset) throw new Error('Corrupt ZIP central directory');

        const results = [];
        let ptr = cdOffset;
        for (let i = 0; i < entryCount; i++) {
            if (readU32LE(bytes, ptr) !== 0x02014B50) throw new Error('Corrupt ZIP central directory entry');
            const flags = readU16LE(bytes, ptr + 8);
            const method = readU16LE(bytes, ptr + 10);
            const expectedCrc = readU32LE(bytes, ptr + 16);
            const compSize = readU32LE(bytes, ptr + 20);
            const uncompSize = readU32LE(bytes, ptr + 24);
            const nameLen = readU16LE(bytes, ptr + 28);
            const extraLen = readU16LE(bytes, ptr + 30);
            const commentLen = readU16LE(bytes, ptr + 32);
            const localOffset = readU32LE(bytes, ptr + 42);
            const nameBytes = bytes.subarray(ptr + 46, ptr + 46 + nameLen);
            const name = decodeText(nameBytes, (flags & 0x0800) ? 'utf-8' : 'auto');
            ptr += 46 + nameLen + extraLen + commentLen;

            if (readU32LE(bytes, localOffset) !== 0x04034B50) throw new Error(`Corrupt local header for ${name}`);
            const localNameLen = readU16LE(bytes, localOffset + 26);
            const localExtraLen = readU16LE(bytes, localOffset + 28);
            const dataStart = localOffset + 30 + localNameLen + localExtraLen;
            const compSlice = bytes.subarray(dataStart, dataStart + compSize);
            const isDir = name.endsWith('/');

            let data;
            if (isDir) {
                data = new Uint8Array(0);
            } else if (method === 0) {
                data = new Uint8Array(compSlice);
            } else if (method === 8) {
                data = await inflateRawBytes(compSlice);
            } else {
                throw new Error(`Unsupported ZIP compression method (${method}) for ${name}`);
            }

            if (!isDir && crc32(data) !== expectedCrc) {
                throw new Error(`CRC32 mismatch extracting ${name}`);
            }

            results.push({
                name,
                size: uncompSize,
                compressedSize: compSize,
                method,
                isDir,
                data
            });
        }
        return results;
    }

    // ===== XML / HTML Escape =====

    function escapeXml(str) {
        return String(str == null ? '' : str)
            .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&apos;');
    }

    function unescapeXml(str) {
        return String(str == null ? '' : str)
            .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
            .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .replace(/&apos;/g, "'")
            .replace(/&#39;/g, "'")
            .replace(/&nbsp;/g, ' ')
            .replace(/&amp;/g, '&');
    }

    // ===== OOXML XLSX Writer & Reader =====

    function colIndexToLetters(idx) {
        let n = idx + 1;
        let out = '';
        while (n > 0) {
            const rem = (n - 1) % 26;
            out = String.fromCharCode(65 + rem) + out;
            n = Math.floor((n - 1) / 26);
        }
        return out;
    }

    function colLettersToIndex(letters) {
        let idx = 0;
        const clean = letters.toUpperCase();
        for (let i = 0; i < clean.length; i++) {
            idx = idx * 26 + (clean.charCodeAt(i) - 64);
        }
        return idx - 1;
    }

    function isSafeSpreadsheetNumber(val) {
        if (typeof val === 'number') return Number.isFinite(val);
        if (typeof val !== 'string') return false;
        const s = val.trim();
        if (!s || s.length > 15) return false;
        // Keep leading-zero IDs like "000001" as text strings
        if (/^-?0\d+$/.test(s)) return false;
        return /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s);
    }

    async function rowsToXlsx(rowsOrRecords, options) {
        const grid = normalizeToGrid(rowsOrRecords);
        const sheetNameRaw = (options && options.sheetName) || 'Sheet1';
        const safeSheetName = escapeXml(String(sheetNameRaw).replace(/[\\/?*\[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet1');

        const rowXml = grid.map((row, rIdx) => {
            const rowNum = rIdx + 1;
            const cells = row.map((val, cIdx) => {
                if (val === null || val === undefined || val === '') return '';
                const ref = `${colIndexToLetters(cIdx)}${rowNum}`;
                if (isSafeSpreadsheetNumber(val)) {
                    const num = typeof val === 'number' ? val : Number(String(val).trim());
                    return `<c r="${ref}"><v>${num}</v></c>`;
                }
                const str = String(val);
                const preserve = /^\s|\s$/.test(str) ? ' xml:space="preserve"' : '';
                return `<c r="${ref}" t="inlineStr"><is><t${preserve}>${escapeXml(str)}</t></is></c>`;
            }).join('');
            return `<row r="${rowNum}">${cells}</row>`;
        }).join('');

        const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
        const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
        const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${safeSheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
        const wbRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
        const sheet1 = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowXml}</sheetData></worksheet>`;

        return createZip([
            { name: '[Content_Types].xml', data: contentTypes },
            { name: '_rels/.rels', data: rels },
            { name: 'xl/workbook.xml', data: workbook },
            { name: 'xl/_rels/workbook.xml.rels', data: wbRels },
            { name: 'xl/worksheets/sheet1.xml', data: sheet1 }
        ], { compress: true });
    }

    function extractSharedStrings(xmlText) {
        const strings = [];
        const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
        let match;
        while ((match = siRegex.exec(xmlText)) !== null) {
            const inner = match[1];
            const tParts = [];
            const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
            let tm;
            while ((tm = tRegex.exec(inner)) !== null) {
                tParts.push(unescapeXml(tm[1]));
            }
            strings.push(tParts.join(''));
        }
        return strings;
    }

    async function xlsxToRows(input) {
        const entries = await parseZip(input);
        const byLower = new Map(entries.map(e => [e.name.toLowerCase(), e]));
        const sstEntry = byLower.get('xl/sharedstrings.xml');
        const sharedStrings = sstEntry ? extractSharedStrings(decodeText(sstEntry.data, 'utf-8')) : [];

        const sheetEntry = byLower.get('xl/worksheets/sheet1.xml') ||
            entries.find(e => /^xl\/worksheets\/sheet\d+\.xml$/i.test(e.name));
        if (!sheetEntry) throw new Error('No worksheet XML found inside XLSX');

        const sheetXml = decodeText(sheetEntry.data, 'utf-8');
        const rows = [];
        const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
        let rm;
        while ((rm = rowRegex.exec(sheetXml)) !== null) {
            const rowBody = rm[1];
            const rowArr = [];
            let nextCol = 0;
            const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
            let cm;
            while ((cm = cellRegex.exec(rowBody)) !== null) {
                const attrs = cm[1] || '';
                const body = cm[2] || '';
                const refMatch = /\br=["']([A-Z]+)\d+["']/i.exec(attrs);
                const colIdx = refMatch ? colLettersToIndex(refMatch[1]) : nextCol;
                nextCol = colIdx + 1;
                while (rowArr.length <= colIdx) rowArr.push('');

                const typeMatch = /\bt=["']([^"']+)["']/.exec(attrs);
                const cellType = typeMatch ? typeMatch[1] : 'n';
                let val = '';

                if (cellType === 'inlineStr') {
                    const tParts = [];
                    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
                    let tm;
                    while ((tm = tRegex.exec(body)) !== null) tParts.push(unescapeXml(tm[1]));
                    val = tParts.join('');
                } else {
                    const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(body);
                    const rawVal = vMatch ? unescapeXml(vMatch[1]) : '';
                    if (cellType === 's') {
                        const idx = parseInt(rawVal, 10);
                        val = Number.isInteger(idx) && sharedStrings[idx] !== undefined ? sharedStrings[idx] : '';
                    } else if (cellType === 'b') {
                        val = rawVal === '1' || rawVal.toLowerCase() === 'true';
                    } else if (cellType === 'str' || cellType === 'e') {
                        val = rawVal;
                    } else if (rawVal !== '' && rawVal.length <= 15 && !Number.isNaN(Number(rawVal)) && !/^0\d+$/.test(rawVal)) {
                        val = Number(rawVal);
                    } else {
                        val = rawVal;
                    }
                }
                rowArr[colIdx] = val;
            }
            if (rowArr.some(v => v !== '')) rows.push(rowArr);
        }

        const headers = rows[0] ? rows[0].map((h, i) => (String(h).trim() || `col_${i + 1}`)) : [];
        const records = rowsToRecords(rows);
        return { headers, rows, records };
    }

    // ===== Tabular & Structured Data Parsers / Serializers =====

    function parseDelimited(text, delimiter) {
        const delim = delimiter || ',';
        const str = stripBom(String(text == null ? '' : text));
        const rows = [];
        let row = [];
        let cell = '';
        let inQuotes = false;

        for (let i = 0; i < str.length; i++) {
            const ch = str[i];
            if (inQuotes) {
                if (ch === '"') {
                    if (str[i + 1] === '"') {
                        cell += '"';
                        i++;
                    } else {
                        inQuotes = false;
                    }
                } else {
                    cell += ch;
                }
            } else if (ch === '"') {
                if (cell.length === 0) {
                    inQuotes = true;
                } else {
                    cell += ch;
                }
            } else if (ch === delim) {
                row.push(cell);
                cell = '';
            } else if (ch === '\r') {
                if (str[i + 1] === '\n') i++;
                row.push(cell);
                rows.push(row);
                row = [];
                cell = '';
            } else if (ch === '\n') {
                row.push(cell);
                rows.push(row);
                row = [];
                cell = '';
            } else {
                cell += ch;
            }
        }
        if (cell.length > 0 || row.length > 0) {
            row.push(cell);
            rows.push(row);
        }
        return rows.filter(r => r.length > 1 || (r.length === 1 && r[0] !== ''));
    }

    function normalizeToGrid(data) {
        if (!Array.isArray(data)) {
            if (data && typeof data === 'object') {
                // Convert plain object to 2-column key/value grid unless it holds a primary array
                const keys = Object.keys(data);
                if (keys.length === 1 && Array.isArray(data[keys[0]])) {
                    return normalizeToGrid(data[keys[0]]);
                }
                return [['key', 'value'], ...keys.map(k => [k, formatCellValue(data[k])])];
            }
            return [];
        }
        if (!data.length) return [];
        if (Array.isArray(data[0])) {
            return data.map(row => row.map(v => (v === null || v === undefined ? '' : v)));
        }
        const headers = [];
        const seen = new Set();
        for (const item of data) {
            if (item && typeof item === 'object' && !Array.isArray(item)) {
                for (const key of Object.keys(item)) {
                    if (!seen.has(key)) {
                        seen.add(key);
                        headers.push(key);
                    }
                }
            }
        }
        if (!headers.length) {
            return [['value'], ...data.map(v => [formatCellValue(v)])];
        }
        return [
            headers,
            ...data.map(item => headers.map(h => (item && item[h] !== undefined && item[h] !== null ? formatCellValue(item[h]) : '')))
        ];
    }

    function formatCellValue(val) {
        if (val === null || val === undefined) return '';
        if (typeof val === 'object') return JSON.stringify(val);
        return val;
    }

    function rowsToRecords(grid) {
        if (!Array.isArray(grid) || !grid.length) return [];
        if (!Array.isArray(grid[0])) return grid;
        const headers = grid[0].map((h, i) => (String(h).trim() || `col_${i + 1}`));
        const out = [];
        for (let r = 1; r < grid.length; r++) {
            const row = grid[r];
            const obj = {};
            for (let c = 0; c < headers.length; c++) {
                obj[headers[c]] = row[c] !== undefined ? row[c] : '';
            }
            out.push(obj);
        }
        return out;
    }

    function serializeDelimited(data, delimiter, options) {
        const delim = delimiter || ',';
        const le = options && options.lineEnding === 'crlf' ? '\r\n' : '\n';
        const grid = normalizeToGrid(data);
        const lines = grid.map(row => row.map(val => {
            const s = val === null || val === undefined ? '' : String(val);
            if (s.includes('"') || s.includes(delim) || s.includes('\n') || s.includes('\r')) {
                return `"${s.replace(/"/g, '""')}"`;
            }
            return s;
        }).join(delim));
        const body = lines.join(le);
        return (options && options.bom ? '\uFEFF' : '') + body;
    }

    function parseJson(text) {
        const clean = stripBom(text).trim();
        if (!clean) throw new Error('Empty JSON input');
        return JSON.parse(clean);
    }

    function serializeJson(data, options) {
        const pretty = !options || options.pretty !== false;
        return JSON.stringify(data, null, pretty ? 2 : 0);
    }

    function parseJsonl(text) {
        const lines = stripBom(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        return lines.map((line, i) => {
            try {
                return JSON.parse(line);
            } catch (err) {
                throw new Error(`Invalid JSONL at line ${i + 1}: ${err.message}`);
            }
        });
    }

    function serializeJsonl(data) {
        const arr = Array.isArray(data) ? data : (data && typeof data === 'object' ? [data] : []);
        return arr.map(item => JSON.stringify(item)).join('\n');
    }

    // Minimal reliable YAML subset parser & serializer (maps, sequences, scalars, quotes)
    function parseYamlScalar(raw) {
        const s = raw.trim();
        if (!s || s === '~' || s === 'null') return null;
        if (s === 'true') return true;
        if (s === 'false') return false;
        if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
            const inner = s.slice(1, -1);
            return s[0] === "'" ? inner.replace(/''/g, "'") : inner.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
        }
        if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(s) && !/^0\d+/.test(s)) {
            return Number(s);
        }
        return s;
    }

    function stripYamlComment(line) {
        let inSingle = false;
        let inDouble = false;
        for (let i = 0; i < line.length; i++) {
            const ch = line[i];
            if (ch === "'" && !inDouble) inSingle = !inSingle;
            else if (ch === '"' && !inSingle && line[i - 1] !== '\\') inDouble = !inDouble;
            else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]))) {
                return line.slice(0, i);
            }
        }
        return line;
    }

    function splitYamlKeyVal(str) {
        let inSingle = false;
        let inDouble = false;
        for (let i = 0; i < str.length; i++) {
            const ch = str[i];
            if (ch === "'" && !inDouble) inSingle = !inSingle;
            else if (ch === '"' && !inSingle && str[i - 1] !== '\\') inDouble = !inDouble;
            else if (ch === ':' && !inSingle && !inDouble && (i === str.length - 1 || /\s/.test(str[i + 1]))) {
                return [str.slice(0, i).trim(), str.slice(i + 1).trim()];
            }
        }
        return null;
    }

    function parseYaml(text) {
        const rawLines = stripBom(text).replace(/\r\n/g, '\n').split('\n');
        const tokens = [];
        for (const raw of rawLines) {
            const clean = stripYamlComment(raw).replace(/\s+$/, '');
            if (!clean.trim() || clean.trim() === '---' || clean.trim() === '...') continue;
            const indent = clean.match(/^ */)[0].length;
            tokens.push({ indent, text: clean.slice(indent) });
        }
        if (!tokens.length) return {};

        let idx = 0;
        function parseBlock(minIndent) {
            const first = tokens[idx];
            if (!first) return null;
            if (first.text.startsWith('- ') || first.text === '-') {
                const arr = [];
                const listIndent = first.indent;
                while (idx < tokens.length && tokens[idx].indent === listIndent &&
                    (tokens[idx].text.startsWith('- ') || tokens[idx].text === '-')) {
                    const itemText = tokens[idx].text === '-' ? '' : tokens[idx].text.slice(2).trim();
                    idx++;
                    if (!itemText) {
                        if (idx < tokens.length && tokens[idx].indent > listIndent) {
                            arr.push(parseBlock(tokens[idx].indent));
                        } else {
                            arr.push(null);
                        }
                    } else {
                        const kv = splitYamlKeyVal(itemText);
                        if (kv) {
                            const obj = {};
                            const k = String(parseYamlScalar(kv[0]));
                            if (kv[1] === '') {
                                obj[k] = (idx < tokens.length && tokens[idx].indent > listIndent) ? parseBlock(tokens[idx].indent) : null;
                            } else {
                                obj[k] = parseYamlScalar(kv[1]);
                            }
                            while (idx < tokens.length && tokens[idx].indent > listIndent) {
                                const childKv = splitYamlKeyVal(tokens[idx].text);
                                if (!childKv) break;
                                const childIndent = tokens[idx].indent;
                                const ck = String(parseYamlScalar(childKv[0]));
                                idx++;
                                if (childKv[1] === '') {
                                    obj[ck] = (idx < tokens.length && tokens[idx].indent > childIndent) ? parseBlock(tokens[idx].indent) : null;
                                } else {
                                    obj[ck] = parseYamlScalar(childKv[1]);
                                }
                            }
                            arr.push(obj);
                        } else {
                            arr.push(parseYamlScalar(itemText));
                        }
                    }
                }
                return arr;
            }

            const obj = {};
            const mapIndent = first.indent;
            while (idx < tokens.length && tokens[idx].indent === mapIndent) {
                const kv = splitYamlKeyVal(tokens[idx].text);
                if (!kv) {
                    if (Object.keys(obj).length === 0 && minIndent === 0) {
                        idx++;
                        return parseYamlScalar(tokens[idx - 1].text);
                    }
                    break;
                }
                const k = String(parseYamlScalar(kv[0]));
                idx++;
                if (kv[1] === '') {
                    obj[k] = (idx < tokens.length && tokens[idx].indent > mapIndent) ? parseBlock(tokens[idx].indent) : null;
                } else {
                    obj[k] = parseYamlScalar(kv[1]);
                }
            }
            return obj;
        }

        return parseBlock(0);
    }

    function formatYamlScalar(val) {
        if (val === null || val === undefined) return 'null';
        if (typeof val === 'boolean' || typeof val === 'number') return String(val);
        const s = String(val);
        if (s === '' || /^[-?:,\[\]{}#&*!|>'"%@`\s]|:\s|\s#|\n/.test(s) ||
            /^(?:true|false|null|~|-?\d+(?:\.\d+)?)$/i.test(s)) {
            return JSON.stringify(s);
        }
        return s;
    }

    function serializeYaml(data, indent) {
        const level = indent || 0;
        const pad = '  '.repeat(level);
        if (data === null || data === undefined || typeof data !== 'object') {
            return pad + formatYamlScalar(data);
        }
        if (Array.isArray(data)) {
            if (!data.length) return pad + '[]';
            return data.map(item => {
                if (item && typeof item === 'object') {
                    if (Array.isArray(item)) {
                        return `${pad}-\n${serializeYaml(item, level + 1)}`;
                    }
                    const keys = Object.keys(item);
                    if (!keys.length) return `${pad}- {}`;
                    return keys.map((k, kIdx) => {
                        const prefix = kIdx === 0 ? `${pad}- ` : `${pad}  `;
                        const v = item[k];
                        if (v && typeof v === 'object') {
                            return `${prefix}${formatYamlScalar(k)}:\n${serializeYaml(v, level + 2)}`;
                        }
                        return `${prefix}${formatYamlScalar(k)}: ${formatYamlScalar(v)}`;
                    }).join('\n');
                }
                return `${pad}- ${formatYamlScalar(item)}`;
            }).join('\n');
        }
        const keys = Object.keys(data);
        if (!keys.length) return pad + '{}';
        return keys.map(k => {
            const v = data[k];
            if (v && typeof v === 'object') {
                return `${pad}${formatYamlScalar(k)}:\n${serializeYaml(v, level + 1)}`;
            }
            return `${pad}${formatYamlScalar(k)}: ${formatYamlScalar(v)}`;
        }).join('\n');
    }

    function parseXml(text) {
        const clean = stripBom(text)
            .replace(/<\?xml[\s\S]*?\?>/gi, '')
            .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
            .replace(/<!--[\s\S]*?-->/g, '')
            .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c) => escapeXml(c));

        const stack = [{ tag: '$root', children: [] }];
        const tagRegex = /<(\/?)([A-Za-z_][\w:.-]*)([^>]*?)(\/?)>/g;
        let lastIndex = 0;
        let match;

        while ((match = tagRegex.exec(clean)) !== null) {
            const textChunk = clean.slice(lastIndex, match.index);
            if (textChunk.trim()) {
                stack[stack.length - 1].text = (stack[stack.length - 1].text || '') + unescapeXml(textChunk.trim());
            }
            lastIndex = tagRegex.lastIndex;
            const isClose = match[1] === '/';
            const tag = match[2];
            const selfClose = match[4] === '/';

            if (isClose) {
                if (stack.length > 1) stack.pop();
            } else {
                const node = { tag, children: [], text: '' };
                const attrRegex = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
                let am;
                while ((am = attrRegex.exec(match[3])) !== null) {
                    node['@' + am[1]] = unescapeXml(am[2] !== undefined ? am[2] : am[3]);
                }
                stack[stack.length - 1].children.push(node);
                if (!selfClose) stack.push(node);
            }
        }

        function nodeToObj(node) {
            const obj = {};
            for (const key of Object.keys(node)) {
                if (key.startsWith('@')) obj[key] = node[key];
            }
            if (!node.children.length) {
                if (Object.keys(obj).length === 0) return node.text || '';
                if (node.text) obj['#text'] = node.text;
                return obj;
            }
            for (const child of node.children) {
                const val = nodeToObj(child);
                if (obj[child.tag] !== undefined) {
                    if (!Array.isArray(obj[child.tag])) obj[child.tag] = [obj[child.tag]];
                    obj[child.tag].push(val);
                } else {
                    obj[child.tag] = val;
                }
            }
            return obj;
        }

        const rootChild = stack[0].children[0];
        if (!rootChild) return {};
        return { [rootChild.tag]: nodeToObj(rootChild) };
    }

    function unwrapTabularFromObject(data) {
        if (Array.isArray(data)) return data;
        if (!data || typeof data !== 'object') return data;
        const keys = Object.keys(data);
        if (keys.length === 1) {
            const inner = data[keys[0]];
            if (Array.isArray(inner)) return inner;
            if (inner && typeof inner === 'object') {
                const innerKeys = Object.keys(inner);
                for (const k of innerKeys) {
                    if (Array.isArray(inner[k])) return inner[k];
                }
                return [inner];
            }
        }
        return data;
    }

    function sanitizeXmlTag(name) {
        const clean = String(name || 'item').replace(/[^A-Za-z0-9_.-]/g, '_');
        return /^[A-Za-z_]/.test(clean) ? clean : `item_${clean}`;
    }

    function serializeXmlValue(tagName, val, indent) {
        const pad = '  '.repeat(indent);
        const tag = sanitizeXmlTag(tagName);
        if (Array.isArray(val)) {
            return val.map(v => serializeXmlValue(tag, v, indent)).join('\n');
        }
        if (val && typeof val === 'object') {
            const children = Object.keys(val)
                .map(k => serializeXmlValue(k, val[k], indent + 1))
                .join('\n');
            return `${pad}<${tag}>\n${children}\n${pad}</${tag}>`;
        }
        return `${pad}<${tag}>${escapeXml(val === null || val === undefined ? '' : val)}</${tag}>`;
    }

    function serializeXml(data, options) {
        const rootName = sanitizeXmlTag((options && options.rootName) || 'root');
        const itemName = sanitizeXmlTag((options && options.itemName) || 'row');
        if (Array.isArray(data)) {
            const rows = data.map(row => serializeXmlValue(itemName, row, 1)).join('\n');
            return `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>\n${rows}\n</${rootName}>`;
        }
        if (data && typeof data === 'object') {
            const keys = Object.keys(data);
            if (keys.length === 1 && typeof data[keys[0]] === 'object' && !Array.isArray(data[keys[0]])) {
                return `<?xml version="1.0" encoding="UTF-8"?>\n${serializeXmlValue(keys[0], data[keys[0]], 0)}`;
            }
            const body = keys.map(k => serializeXmlValue(k, data[k], 1)).join('\n');
            return `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>\n${body}\n</${rootName}>`;
        }
        return `<?xml version="1.0" encoding="UTF-8"?>\n<${rootName}>${escapeXml(data)}</${rootName}>`;
    }

    function parseIni(text) {
        const result = {};
        let section = result;
        const lines = stripBom(text).split(/\r?\n/);
        for (const raw of lines) {
            const line = raw.trim();
            if (!line || line.startsWith(';') || line.startsWith('#')) continue;
            if (line.startsWith('[') && line.endsWith(']')) {
                const name = line.slice(1, -1).trim();
                result[name] = result[name] || {};
                section = result[name];
                continue;
            }
            const eq = line.indexOf('=');
            if (eq > 0) {
                const key = line.slice(0, eq).trim();
                let val = line.slice(eq + 1).trim();
                if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
                    val = val.slice(1, -1);
                } else if (val === 'true') val = true;
                else if (val === 'false') val = false;
                else if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(val) && !/^0\d+/.test(val)) val = Number(val);
                section[key] = val;
            }
        }
        return result;
    }

    function parseHtmlTable(html) {
        const tableMatch = /<table\b[^>]*>([\s\S]*?)<\/table>/i.exec(String(html || ''));
        if (!tableMatch) throw new Error('No <table> element found in HTML');
        const rows = [];
        const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
        let tr;
        while ((tr = trRegex.exec(tableMatch[1])) !== null) {
            const cells = [];
            const cellRegex = /<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/gi;
            let cell;
            while ((cell = cellRegex.exec(tr[1])) !== null) {
                cells.push(unescapeXml(cell[1].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()));
            }
            if (cells.length) rows.push(cells);
        }
        return rows;
    }

    function serializeHtmlTable(data, options) {
        const grid = normalizeToGrid(data);
        const title = escapeXml((options && options.title) || 'Converted Table');
        if (!grid.length) return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${title}</title></head><body><p>No rows.</p></body></html>`;
        const head = grid[0].map(c => `<th>${escapeXml(c)}</th>`).join('');
        const body = grid.slice(1).map(row => `<tr>${row.map(c => `<td>${escapeXml(c)}</td>`).join('')}</tr>`).join('\n');
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body{margin:32px auto;max-width:960px;padding:0 20px;font:14px/1.6 system-ui,-apple-system,sans-serif;color:#142b25;background:#f6f7f2}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #d7ddd3;border-radius:10px;overflow:hidden}
th,td{padding:10px 14px;border-bottom:1px solid #e7ece5;text-align:left}
th{background:#edf4ef;color:#17664b;font-weight:600}
tr:hover td{background:#f9fbf9}
</style>
</head>
<body>
<table>
<thead><tr>${head}</tr></thead>
<tbody>
${body}
</tbody>
</table>
</body>
</html>`;
    }

    function serializeMarkdownTable(data) {
        const grid = normalizeToGrid(data);
        if (!grid.length) return '';
        const esc = v => String(v === null || v === undefined ? '' : v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
        const header = `| ${grid[0].map(esc).join(' | ')} |`;
        const sep = `| ${grid[0].map(() => '---').join(' | ')} |`;
        const body = grid.slice(1).map(row => `| ${row.map(esc).join(' | ')} |`);
        return [header, sep, ...body].join('\n');
    }

    function serializeSqlInsert(data, options) {
        const table = sanitizeXmlTag((options && options.tableName) || 'converted_data');
        const records = Array.isArray(data) && Array.isArray(data[0]) ? rowsToRecords(data) : (Array.isArray(data) ? data : [data]);
        if (!records.length || !records[0] || typeof records[0] !== 'object') return '';
        const cols = Object.keys(records[0]);
        const colSql = cols.map(c => `"${String(c).replace(/"/g, '""')}"`).join(', ');
        return records.map(rec => {
            const vals = cols.map(c => {
                const v = rec[c];
                if (v === null || v === undefined || v === '') return 'NULL';
                if (typeof v === 'number' && Number.isFinite(v)) return String(v);
                if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
                return `'${String(v).replace(/'/g, "''")}'`;
            }).join(', ');
            return `INSERT INTO "${table}" (${colSql}) VALUES (${vals});`;
        }).join('\n');
    }

    async function convertStructuredData(inputBytes, sourceFmt, targetFmt, options) {
        const opts = options || {};
        const srcText = () => decodeText(inputBytes, opts.encoding || 'auto');

        let parsed;
        let isTabularInput = false;
        if (sourceFmt === 'xlsx') {
            const sheet = await xlsxToRows(inputBytes);
            parsed = sheet.records.length ? sheet.records : sheet.rows;
            isTabularInput = true;
        } else if (sourceFmt === 'csv') {
            parsed = parseDelimited(srcText(), ',');
            isTabularInput = true;
        } else if (sourceFmt === 'tsv') {
            parsed = parseDelimited(srcText(), '\t');
            isTabularInput = true;
        } else if (sourceFmt === 'json') {
            parsed = parseJson(srcText());
        } else if (sourceFmt === 'jsonl') {
            parsed = parseJsonl(srcText());
        } else if (sourceFmt === 'yaml') {
            parsed = parseYaml(srcText());
        } else if (sourceFmt === 'xml') {
            parsed = parseXml(srcText());
        } else if (sourceFmt === 'ini') {
            parsed = parseIni(srcText());
        } else if (sourceFmt === 'html') {
            parsed = parseHtmlTable(srcText());
            isTabularInput = true;
        } else {
            throw new Error(`Unsupported structured source format: ${sourceFmt}`);
        }

        const unwrapped = sourceFmt === 'xml' ? unwrapTabularFromObject(parsed) : parsed;
        const asRecords = () => {
            if (isTabularInput && Array.isArray(parsed) && Array.isArray(parsed[0])) {
                return rowsToRecords(parsed);
            }
            return unwrapped;
        };

        if (targetFmt === 'xlsx') {
            return rowsToXlsx(unwrapped, { sheetName: opts.sheetName || 'Sheet1' });
        }
        if (targetFmt === 'csv') {
            return encodeText(serializeDelimited(unwrapped, ',', opts), { bom: false });
        }
        if (targetFmt === 'tsv') {
            return encodeText(serializeDelimited(unwrapped, '\t', { lineEnding: opts.lineEnding }), { bom: false });
        }
        if (targetFmt === 'json') {
            return encodeText(serializeJson(isTabularInput ? asRecords() : parsed, opts));
        }
        if (targetFmt === 'jsonl') {
            return encodeText(serializeJsonl(isTabularInput ? asRecords() : unwrapped));
        }
        if (targetFmt === 'yaml') {
            return encodeText(serializeYaml(isTabularInput ? asRecords() : parsed));
        }
        if (targetFmt === 'xml') {
            return encodeText(serializeXml(isTabularInput ? asRecords() : unwrapped, opts));
        }
        if (targetFmt === 'html') {
            return encodeText(serializeHtmlTable(unwrapped, opts));
        }
        if (targetFmt === 'md') {
            return encodeText(serializeMarkdownTable(unwrapped));
        }
        if (targetFmt === 'sql') {
            return encodeText(serializeSqlInsert(isTabularInput ? asRecords() : unwrapped, opts));
        }
        throw new Error(`Unsupported structured target format: ${targetFmt}`);
    }

    // ===== Documents: Markdown <-> HTML -> TXT =====

    function formatInlineMarkdown(text) {
        let s = escapeXml(text);
        s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
        s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
        s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
        s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
        return s;
    }

    function markdownToHtml(md, options) {
        const opts = options || {};
        const lines = normalizeLineEndings(stripBom(md), 'lf').split('\n');
        const out = [];
        let i = 0;

        while (i < lines.length) {
            const line = lines[i];
            if (/^\s*```/.test(line)) {
                const lang = line.trim().slice(3).trim();
                i++;
                const code = [];
                while (i < lines.length && !/^\s*```/.test(lines[i])) {
                    code.push(escapeXml(lines[i]));
                    i++;
                }
                i++;
                out.push(`<pre><code${lang ? ` class="language-${escapeXml(lang)}"` : ''}>${code.join('\n')}</code></pre>`);
                continue;
            }
            const hMatch = /^(#{1,6})\s+(.+)$/.exec(line);
            if (hMatch) {
                const lvl = hMatch[1].length;
                out.push(`<h${lvl}>${formatInlineMarkdown(hMatch[2].trim())}</h${lvl}>`);
                i++;
                continue;
            }
            if (/^---+$|^\*\*\*+$/.test(line.trim())) {
                out.push('<hr>');
                i++;
                continue;
            }
            if (/^>\s?/.test(line)) {
                const bq = [];
                while (i < lines.length && /^>\s?/.test(lines[i])) {
                    bq.push(formatInlineMarkdown(lines[i].replace(/^>\s?/, '')));
                    i++;
                }
                out.push(`<blockquote><p>${bq.join('<br>')}</p></blockquote>`);
                continue;
            }
            if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1])) {
                const splitRow = row => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => formatInlineMarkdown(c.trim()));
                const headers = splitRow(line);
                i += 2;
                const bodyRows = [];
                while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
                    bodyRows.push(splitRow(lines[i]));
                    i++;
                }
                out.push(`<table><thead><tr>${headers.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${bodyRows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
                continue;
            }
            if (/^\s*[-*+]\s+/.test(line)) {
                const items = [];
                while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
                    items.push(`<li>${formatInlineMarkdown(lines[i].replace(/^\s*[-*+]\s+/, ''))}</li>`);
                    i++;
                }
                out.push(`<ul>${items.join('')}</ul>`);
                continue;
            }
            if (/^\s*\d+\.\s+/.test(line)) {
                const items = [];
                while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
                    items.push(`<li>${formatInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
                    i++;
                }
                out.push(`<ol>${items.join('')}</ol>`);
                continue;
            }
            if (!line.trim()) {
                i++;
                continue;
            }
            const para = [];
            while (i < lines.length && lines[i].trim() && !/^(?:#{1,6}\s|>\s?|```|[-*+]\s|\d+\.\s|---+$)/.test(lines[i])) {
                para.push(formatInlineMarkdown(lines[i].trim()));
                i++;
            }
            out.push(`<p>${para.join(' ')}</p>`);
        }

        const fragment = out.join('\n');
        if (opts.standalone === false) return fragment;
        const title = escapeXml(opts.title || 'Converted Document');
        return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
body{margin:40px auto;max-width:780px;padding:0 22px;font:16px/1.75 system-ui,-apple-system,"Noto Sans SC",sans-serif;color:#142b25;background:#f6f7f2}
h1,h2,h3{color:#0f2a20;line-height:1.3}
pre{padding:14px 16px;border-radius:10px;background:#102920;color:#eaf3ee;overflow-x:auto}
code{font:13.5px ui-monospace,SFMono-Regular,Menlo,monospace}
blockquote{margin:16px 0;padding:8px 16px;border-left:3px solid #17664b;background:#edf4ef;border-radius:0 8px 8px 0}
table{width:100%;border-collapse:collapse;background:#fff;margin:16px 0}
th,td{padding:8px 12px;border:1px solid #d7ddd3;text-align:left}
th{background:#edf4ef}
</style>
</head>
<body>
${fragment}
</body>
</html>`;
    }

    function htmlToMarkdown(html) {
        let s = String(html || '');
        const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(s);
        if (bodyMatch) s = bodyMatch[1];
        s = s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        s = s.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
        s = s.replace(/<pre\b[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_, code) => `\n\`\`\`\n${unescapeXml(code)}\n\`\`\`\n`);
        for (let h = 1; h <= 6; h++) {
            const hashes = '#'.repeat(h);
            s = s.replace(new RegExp(`<h${h}\\b[^>]*>([\\s\\S]*?)<\\/h${h}>`, 'gi'), (_, t) => `\n${hashes} ${t.replace(/<[^>]+>/g, '').trim()}\n`);
        }
        s = s.replace(/<a\b[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => `[${label.replace(/<[^>]+>/g, '').trim()}](${href})`);
        s = s.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
        s = s.replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*');
        s = s.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, '`$1`');
        s = s.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) =>
            '\n' + inner.replace(/<[^>]+>/g, '').trim().split('\n').map(l => `> ${l.trim()}`).join('\n') + '\n');
        s = s.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (_, item) => `\n- ${item.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`);
        s = s.replace(/<hr\s*\/?>/gi, '\n---\n');
        s = s.replace(/<br\s*\/?>/gi, '\n');
        s = s.replace(/<\/(p|div|tr|h[1-6]|ul|ol|table)>/gi, '\n');
        s = s.replace(/<t[hd]\b[^>]*>/gi, ' | ').replace(/<[^>]+>/g, '');
        s = unescapeXml(s).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        return s;
    }

    function htmlToPlainText(html) {
        let s = String(html || '');
        const bodyMatch = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(s);
        if (bodyMatch) s = bodyMatch[1];
        s = s.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
        s = s.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
        s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h[1-6]|blockquote|pre)>/gi, '\n');
        s = s.replace(/<[^>]+>/g, ' ');
        return unescapeXml(s).replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    }

    // ===== Subtitles: SRT <-> VTT <-> LRC -> TXT/JSON =====

    function parseTimestampToMs(str) {
        const clean = str.trim().replace(',', '.');
        const parts = clean.split(':');
        if (parts.length === 3) {
            return (parseInt(parts[0], 10) * 3600 + parseInt(parts[1], 10) * 60 + parseFloat(parts[2])) * 1000;
        }
        if (parts.length === 2) {
            return (parseInt(parts[0], 10) * 60 + parseFloat(parts[1])) * 1000;
        }
        return 0;
    }

    function formatMsSrt(ms) {
        const safe = Math.max(0, Math.round(ms));
        const h = Math.floor(safe / 3600000);
        const m = Math.floor((safe % 3600000) / 60000);
        const s = Math.floor((safe % 60000) / 1000);
        const rem = safe % 1000;
        const pad = (n, w) => String(n).padStart(w, '0');
        return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)},${pad(rem, 3)}`;
    }

    function formatMsVtt(ms) {
        return formatMsSrt(ms).replace(',', '.');
    }

    function formatMsLrc(ms) {
        const safe = Math.max(0, Math.round(ms));
        const m = Math.floor(safe / 60000);
        const s = Math.floor((safe % 60000) / 1000);
        const cs = Math.floor((safe % 1000) / 10);
        return `[${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}]`;
    }

    function parseSubtitles(text, fmt) {
        const clean = normalizeLineEndings(stripBom(text), 'lf');
        const cues = [];

        if (fmt === 'lrc') {
            const lines = clean.split('\n');
            for (const line of lines) {
                const tagRegex = /\[(\d{1,3}:\d{2}(?:\.\d{1,3})?)\]/g;
                const times = [];
                let tm;
                let lastEnd = 0;
                while ((tm = tagRegex.exec(line)) !== null) {
                    times.push(Math.round(parseTimestampToMs(tm[1])));
                    lastEnd = tagRegex.lastIndex;
                }
                if (times.length) {
                    const lyric = line.slice(lastEnd).trim();
                    if (lyric) {
                        for (const startMs of times) {
                            cues.push({ startMs, endMs: startMs + 3000, text: lyric });
                        }
                    }
                }
            }
            cues.sort((a, b) => a.startMs - b.startMs);
            for (let i = 0; i < cues.length - 1; i++) {
                if (cues[i + 1].startMs > cues[i].startMs) {
                    cues[i].endMs = cues[i + 1].startMs;
                }
            }
            return cues;
        }

        const blocks = clean.replace(/^WEBVTT[^\n]*\n+/, '').split(/\n{2,}/);
        for (const block of blocks) {
            const lines = block.split('\n').map(l => l.trimEnd()).filter(l => l !== '');
            if (!lines.length) continue;
            const timeIdx = lines.findIndex(l => l.includes('-->'));
            if (timeIdx < 0) continue;
            const [left, rightRaw] = lines[timeIdx].split('-->');
            const right = rightRaw.trim().split(/\s+/)[0];
            const startMs = Math.round(parseTimestampToMs(left));
            const endMs = Math.round(parseTimestampToMs(right));
            const body = lines.slice(timeIdx + 1).join('\n').replace(/<[^>]+>/g, '');
            cues.push({ startMs, endMs: Math.max(endMs, startMs + 100), text: body });
        }
        return cues;
    }

    function serializeSubtitles(cues, targetFmt) {
        if (targetFmt === 'vtt') {
            const body = cues.map(c => `${formatMsVtt(c.startMs)} --> ${formatMsVtt(c.endMs)}\n${c.text}`).join('\n\n');
            return `WEBVTT\n\n${body}`;
        }
        if (targetFmt === 'srt') {
            return cues.map((c, idx) => `${idx + 1}\n${formatMsSrt(c.startMs)} --> ${formatMsSrt(c.endMs)}\n${c.text}`).join('\n\n');
        }
        if (targetFmt === 'lrc') {
            return cues.map(c => `${formatMsLrc(c.startMs)}${c.text.replace(/\r?\n/g, ' ')}`).join('\n');
        }
        if (targetFmt === 'json') {
            return JSON.stringify(cues, null, 2);
        }
        if (targetFmt === 'txt') {
            return cues.map(c => c.text).join('\n');
        }
        throw new Error(`Unsupported subtitle target format: ${targetFmt}`);
    }

    // ===== Binary Encoders: BMP, ICO, PDF 1.4, PCM WAV =====

    function rgbaToBmp(rgba, width, height, options) {
        const w = width | 0;
        const h = height | 0;
        if (w <= 0 || h <= 0) throw new Error('Invalid BMP dimensions');
        const src = toUint8(rgba);
        const bg = (options && options.bg) || [255, 255, 255];
        const rowStride = (w * 3 + 3) & ~3;
        const pixelSize = rowStride * h;
        const fileSize = 54 + pixelSize;
        const out = new Uint8Array(fileSize);

        // BITMAPFILEHEADER
        out[0] = 0x42; // B
        out[1] = 0x4D; // M
        writeU32LE(out, 2, fileSize);
        writeU32LE(out, 6, 0);
        writeU32LE(out, 10, 54);

        // BITMAPINFOHEADER
        writeU32LE(out, 14, 40);
        writeI32LE(out, 18, w);
        writeI32LE(out, 22, h); // positive = bottom-up rows
        writeU16LE(out, 26, 1);
        writeU16LE(out, 28, 24);
        writeU32LE(out, 30, 0);
        writeU32LE(out, 34, pixelSize);
        writeI32LE(out, 38, 2835);
        writeI32LE(out, 42, 2835);
        writeU32LE(out, 46, 0);
        writeU32LE(out, 50, 0);

        for (let y = 0; y < h; y++) {
            const srcRow = h - 1 - y;
            let dst = 54 + y * rowStride;
            for (let x = 0; x < w; x++) {
                const p = (srcRow * w + x) * 4;
                const a = src[p + 3] / 255;
                const inv = 1 - a;
                const r = Math.round(src[p] * a + bg[0] * inv);
                const g = Math.round(src[p + 1] * a + bg[1] * inv);
                const b = Math.round(src[p + 2] * a + bg[2] * inv);
                out[dst++] = b;
                out[dst++] = g;
                out[dst++] = r;
            }
        }
        return out;
    }

    function pngFramesToIco(frames) {
        if (!Array.isArray(frames) || !frames.length) {
            throw new Error('At least one PNG frame is required for ICO');
        }
        const count = frames.length;
        const headerSize = 6 + count * 16;
        let total = headerSize;
        const payloads = frames.map(f => {
            const bytes = toUint8(f.pngBytes || f.data);
            total += bytes.length;
            return { width: f.width | 0, height: f.height | 0, bytes };
        });

        const out = new Uint8Array(total);
        writeU16LE(out, 0, 0);
        writeU16LE(out, 2, 1); // ICO type
        writeU16LE(out, 4, count);

        let dataOffset = headerSize;
        for (let i = 0; i < payloads.length; i++) {
            const frame = payloads[i];
            const entryOffset = 6 + i * 16;
            out[entryOffset] = frame.width >= 256 ? 0 : frame.width & 0xFF;
            out[entryOffset + 1] = frame.height >= 256 ? 0 : frame.height & 0xFF;
            out[entryOffset + 2] = 0;
            out[entryOffset + 3] = 0;
            writeU16LE(out, entryOffset + 4, 1);
            writeU16LE(out, entryOffset + 6, 32);
            writeU32LE(out, entryOffset + 8, frame.bytes.length);
            writeU32LE(out, entryOffset + 12, dataOffset);

            out.set(frame.bytes, dataOffset);
            dataOffset += frame.bytes.length;
        }
        return out;
    }

    function jpegsToPdf(pages, options) {
        if (!Array.isArray(pages) || !pages.length) {
            throw new Error('At least one page image is required for PDF');
        }
        const pageMode = (options && options.pageMode) || 'fit';
        const chunks = [];
        let cursor = 0;

        function pushAscii(str) {
            const b = utf8Encoder.encode(str);
            chunks.push(b);
            cursor += b.length;
        }
        function pushBytes(u8) {
            const b = toUint8(u8);
            chunks.push(b);
            cursor += b.length;
        }

        const totalObjs = 2 + pages.length * 3;
        const offsets = new Array(totalObjs + 1).fill(0);
        const pageObjIds = [];

        pushAscii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

        // Obj 1: Catalog
        offsets[1] = cursor;
        pushAscii('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

        // Precompute kids object IDs
        for (let i = 0; i < pages.length; i++) {
            pageObjIds.push(3 + i * 3);
        }

        // Obj 2: Pages
        offsets[2] = cursor;
        pushAscii(`2 0 obj\n<< /Type /Pages /Count ${pages.length} /Kids [${pageObjIds.map(id => `${id} 0 R`).join(' ')}] >>\nendobj\n`);

        for (let i = 0; i < pages.length; i++) {
            const page = pages[i];
            const jpegBytes = toUint8(page.jpegBytes || page.data);
            const pxW = Math.max(1, page.width | 0);
            const pxH = Math.max(1, page.height | 0);
            const pageId = 3 + i * 3;
            const contentId = pageId + 1;
            const imgId = pageId + 2;

            let mediaW = +(pxW * 0.75).toFixed(2);
            let mediaH = +(pxH * 0.75).toFixed(2);
            let drawW = mediaW;
            let drawH = mediaH;
            let drawX = 0;
            let drawY = 0;

            if (pageMode === 'a4') {
                mediaW = 595.28;
                mediaH = 841.89;
                const margin = 24;
                const availW = mediaW - margin * 2;
                const availH = mediaH - margin * 2;
                const scale = Math.min(availW / pxW, availH / pxH);
                drawW = +(pxW * scale).toFixed(2);
                drawH = +(pxH * scale).toFixed(2);
                drawX = +((mediaW - drawW) / 2).toFixed(2);
                drawY = +((mediaH - drawH) / 2).toFixed(2);
            }

            const streamCmd = `q\n${drawW} 0 0 ${drawH} ${drawX} ${drawY} cm\n/Im1 Do\nQ\n`;

            // Page object
            offsets[pageId] = cursor;
            pushAscii(
                `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${mediaW} ${mediaH}] ` +
                `/Resources << /XObject << /Im1 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
            );

            // Content stream
            offsets[contentId] = cursor;
            pushAscii(`${contentId} 0 obj\n<< /Length ${streamCmd.length} >>\nstream\n${streamCmd}endstream\nendobj\n`);

            // Image XObject
            offsets[imgId] = cursor;
            pushAscii(
                `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} ` +
                `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
            );
            pushBytes(jpegBytes);
            pushAscii('\nendstream\nendobj\n');
        }

        const xrefStart = cursor;
        pushAscii(`xref\n0 ${totalObjs + 1}\n0000000000 65535 f \n`);
        for (let id = 1; id <= totalObjs; id++) {
            pushAscii(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
        }
        pushAscii(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

        return concatChunks(chunks);
    }

    function pcmToWav(channels, sampleRate) {
        const chCount = Array.isArray(channels) ? channels.length : 0;
        if (!chCount || !channels[0]) throw new Error('Audio channel data is required');
        const rate = (sampleRate | 0) || 44100;
        const frames = channels[0].length;
        const bytesPerSample = 2;
        const dataSize = frames * chCount * bytesPerSample;
        const out = new Uint8Array(44 + dataSize);
        const view = new DataView(out.buffer);

        // RIFF header
        out[0] = 0x52; out[1] = 0x49; out[2] = 0x46; out[3] = 0x46; // RIFF
        view.setUint32(4, 36 + dataSize, true);
        out[8] = 0x57; out[9] = 0x41; out[10] = 0x56; out[11] = 0x45; // WAVE
        out[12] = 0x66; out[13] = 0x6D; out[14] = 0x74; out[15] = 0x20; // fmt 
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true); // PCM
        view.setUint16(22, chCount, true);
        view.setUint32(24, rate, true);
        view.setUint32(28, rate * chCount * bytesPerSample, true);
        view.setUint16(32, chCount * bytesPerSample, true);
        view.setUint16(34, 16, true);
        out[36] = 0x64; out[37] = 0x61; out[38] = 0x74; out[39] = 0x61; // data
        view.setUint32(40, dataSize, true);

        let ptr = 44;
        for (let i = 0; i < frames; i++) {
            for (let c = 0; c < chCount; c++) {
                const sample = Math.max(-1, Math.min(1, channels[c][i] || 0));
                const int16 = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
                view.setInt16(ptr, int16, true);
                ptr += 2;
            }
        }
        return out;
    }

    function formatBytes(n) {
        if (!Number.isFinite(n) || n < 0) return '0 B';
        if (n < 1024) return `${n} B`;
        if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
        return `${(n / (1024 * 1024)).toFixed(2)} MB`;
    }

    return {
        FORMATS,
        detectFormat,
        getTargetFormats,
        stemName,
        formatBytes,
        decodeText,
        encodeText,
        normalizeLineEndings,
        bytesToBase64,
        toDataUri,
        crc32,
        gzipBytes,
        gunzipBytes,
        createZip,
        parseZip,
        rowsToXlsx,
        xlsxToRows,
        parseDelimited,
        serializeDelimited,
        parseJson,
        serializeJson,
        parseJsonl,
        serializeJsonl,
        parseYaml,
        serializeYaml,
        parseXml,
        serializeXml,
        parseIni,
        parseHtmlTable,
        serializeHtmlTable,
        serializeMarkdownTable,
        serializeSqlInsert,
        convertStructuredData,
        markdownToHtml,
        htmlToMarkdown,
        htmlToPlainText,
        parseSubtitles,
        serializeSubtitles,
        rgbaToBmp,
        pngFramesToIco,
        jpegsToPdf,
        pcmToWav
    };
}));
