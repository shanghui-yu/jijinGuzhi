(function () {
    'use strict';

    const Engine = typeof window !== 'undefined' ? window.FileConverterEngine : null;
    const mount = typeof document !== 'undefined' ? document.getElementById('fc-app') : null;
    if (!Engine || !mount) return;

    const isZh = (document.documentElement.lang || '').toLowerCase().startsWith('zh');

    const T = isZh ? {
        privacy: '100% 本地浏览器转换 · 文件不上传服务器',
        addFiles: '选择文件',
        clearAll: '清空',
        dropTitle: '拖拽文件到这里',
        dropSub: '点击选择 · 支持批量与粘贴截图',
        loadedTitle: '已载入文件',
        loadedSub: '点击或拖入可追加',
        wheelIdle: '先在圆心拖入文件，或点击下方示例，外圈将自动亮起可用目标格式',
        wheelActive: '点击外圈任意目标格式立即转换，也可把新文件直接拖到目标扇区',
        wheelHint: '请从外圈亮起的目标格式中选择转换结果',
        mobileTargetTitle: '选择目标格式',
        quickStartTitle: '没有现成文件？一键体验内置示例',
        samplePng: '示例图表',
        sampleCsv: '示例表格',
        sampleSrt: '示例字幕',
        pasteTip: '也支持直接按 Ctrl+V / Cmd+V 粘贴剪贴板截图，或点此选文件开始转换。',
        sourceFilesTitle: '待转换文件',
        optionsTitle: '转换参数',
        qualityLabel: '画质 (JPG / WEBP)',
        maxWidthLabel: '最大宽度缩放',
        origSize: '原始尺寸',
        grayscaleLabel: '转为黑白灰度',
        bgLabel: '透明背景填充色',
        bgWhite: '纯白 #FFFFFF',
        bgCream: '米白 #F6F7F2',
        bgDark: '深绿 #102920',
        icoSizeLabel: 'ICO 包含尺寸',
        icoMulti: '多尺寸 (16/32/48/256px)',
        icoDual: '桌面双尺寸 (32/48px)',
        pdfPageLabel: 'PDF 页面版式',
        pdfFit: '贴合图片原比例',
        pdfA4: 'A4 纸居中留白',
        encodingLabel: '源文件文本编码',
        encAuto: '自动识别 (UTF-8 / GBK)',
        encUtf8: 'UTF-8',
        encGb: '简体中文 GB18030 / GBK',
        bomLabel: '导出 CSV 添加 UTF-8 BOM（Excel 不乱码）',
        prettyJsonLabel: '格式化缩进 JSON',
        sqlTableLabel: 'SQL 表名',
        lineEndLabel: '换行符',
        audioRateLabel: 'WAV 采样率',
        audioMonoLabel: '混音为单声道 (Mono)',
        videoTimeLabel: '视频截取时间点（秒）',
        resultsTitle: '转换结果',
        reconvertBtn: '按当前参数重转',
        downloadZipBtn: '全部打包下载 (.zip)',
        previewBtn: '预览',
        hidePreviewBtn: '收起',
        copyBtn: '复制内容',
        copiedBtn: '已复制',
        downloadBtn: '下载',
        converting: '转换中…',
        done: '已完成',
        zipTitle: 'ZIP 压缩包内容浏览',
        zipColName: '文件路径',
        zipColSize: '原始大小',
        zipColAction: '操作',
        zipExtractAll: '全部逐个下载',
        zipSendBack: '送入转换器',
        noTargets: '当前批次文件无共同目标格式，已保留 ZIP 打包',
        mixedWarning: '当前选择包含不同类型文件，仅显示共同支持的格式',
        emptyNotice: '请先添加文件'
    } : {
        privacy: '100% client-side conversion · Zero uploads',
        addFiles: 'Choose files',
        clearAll: 'Clear',
        dropTitle: 'Drag & drop files',
        dropSub: 'Click to browse · Batch & paste supported',
        loadedTitle: 'Files ready',
        loadedSub: 'Click or drop more to add',
        wheelIdle: 'Drop files in the hub or try a sample — only valid target formats light up',
        wheelActive: 'Click any target wedge on the wheel to convert, or drop files onto a wedge',
        wheelHint: 'Pick a highlighted target format on the wheel to convert',
        mobileTargetTitle: 'Choose output format',
        quickStartTitle: 'No file handy? Try a built-in sample',
        samplePng: 'Sample Chart',
        sampleCsv: 'Sample Table',
        sampleSrt: 'Sample Subtitles',
        pasteTip: 'You can also paste a screenshot directly with Ctrl+V / Cmd+V anywhere on this page.',
        sourceFilesTitle: 'Queued files',
        optionsTitle: 'Conversion options',
        qualityLabel: 'Quality (JPG / WEBP)',
        maxWidthLabel: 'Resize max width',
        origSize: 'Original size',
        grayscaleLabel: 'Convert to grayscale',
        bgLabel: 'Transparency backdrop',
        bgWhite: 'White #FFFFFF',
        bgCream: 'Paper #F6F7F2',
        bgDark: 'Deep Green #102920',
        icoSizeLabel: 'ICO icon sizes',
        icoMulti: 'Multi-size (16/32/48/256px)',
        icoDual: 'Desktop (32/48px)',
        pdfPageLabel: 'PDF page layout',
        pdfFit: 'Fit image dimensions',
        pdfA4: 'Centered on A4 page',
        encodingLabel: 'Source text encoding',
        encAuto: 'Auto-detect (UTF-8 / GB18030)',
        encUtf8: 'UTF-8',
        encGb: 'GB18030 / GBK',
        bomLabel: 'Add UTF-8 BOM for Excel CSV',
        prettyJsonLabel: 'Pretty-print JSON',
        sqlTableLabel: 'SQL table name',
        lineEndLabel: 'Line endings',
        audioRateLabel: 'WAV sample rate',
        audioMonoLabel: 'Downmix to mono',
        videoTimeLabel: 'Video frame time (sec)',
        resultsTitle: 'Converted outputs',
        reconvertBtn: 'Re-run with options',
        downloadZipBtn: 'Download all (.zip)',
        previewBtn: 'Preview',
        hidePreviewBtn: 'Hide',
        copyBtn: 'Copy text',
        copiedBtn: 'Copied',
        downloadBtn: 'Download',
        converting: 'Converting…',
        done: 'Done',
        zipTitle: 'ZIP Archive Inspector',
        zipColName: 'Entry path',
        zipColSize: 'Original size',
        zipColAction: 'Actions',
        zipExtractAll: 'Download all entries',
        zipSendBack: 'Convert file',
        noTargets: 'Mixed file types in queue; ZIP packaging available',
        mixedWarning: 'Mixed file types selected — showing shared targets',
        emptyNotice: 'Add at least one file first'
    };

    const IDLE_WHEEL_SLOTS = [
        { id: 'webp', label: 'WEBP', desc: isZh ? '高压缩网页图' : 'Web image' },
        { id: 'pdf', label: 'PDF', desc: isZh ? '多图或文档转PDF' : 'Document PDF' },
        { id: 'ico', label: 'ICO', desc: isZh ? '多尺寸图标' : 'App icon' },
        { id: 'xlsx', label: 'XLSX', desc: isZh ? 'Excel 工作簿' : 'Spreadsheet' },
        { id: 'json', label: 'JSON', desc: isZh ? '结构化数据' : 'Data tree' },
        { id: 'md', label: 'MD', desc: isZh ? 'Markdown' : 'Markdown' },
        { id: 'vtt', label: 'VTT', desc: isZh ? '字幕格式' : 'Subtitles' },
        { id: 'wav', label: 'WAV', desc: isZh ? '无损音频' : 'PCM audio' },
        { id: 'zip', label: 'ZIP', desc: isZh ? '归档打包/解压' : 'Zip & unzip' }
    ];

    const state = {
        files: [], // [{ id, name, size, bytes, detected }]
        selectedTarget: '',
        busy: false,
        hoveredTarget: '',
        dragTarget: '',
        isDraggingStage: false,
        results: [], // [{ id, sourceName, sourceFmt, sourceSize, targetFmt, outName, outMime, outBytes, outSize, url, textPreview, imagePreview, error, expanded }]
        zipInspector: null, // { filename, entries: [{ name, size, data, url, detected }] }
        objectUrls: new Set(),
        opts: {
            quality: 90,
            maxWidth: 0,
            grayscale: false,
            bgHex: '#ffffff',
            icoPreset: 'multi',
            pdfPageMode: 'fit',
            encoding: 'auto',
            bom: true,
            pretty: true,
            tableName: 'converted_data',
            lineEnding: 'lf',
            sampleRate: 44100,
            mono: false,
            videoTime: 1
        }
    };

    let seq = 1;

    function nextId() {
        return 'fc_' + (seq++);
    }

    function escapeHtml(str) {
        return String(str == null ? '' : str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function trackUrl(blob) {
        const url = URL.createObjectURL(blob);
        state.objectUrls.add(url);
        return url;
    }

    function revokeResults() {
        for (const r of state.results) {
            if (r.url) {
                URL.revokeObjectURL(r.url);
                state.objectUrls.delete(r.url);
            }
        }
        state.results = [];
    }

    function revokeZipInspector() {
        if (state.zipInspector) {
            for (const entry of state.zipInspector.entries) {
                if (entry.url) {
                    URL.revokeObjectURL(entry.url);
                    state.objectUrls.delete(entry.url);
                }
            }
            state.zipInspector = null;
        }
    }

    function clearAllState() {
        revokeResults();
        revokeZipInspector();
        state.files = [];
        state.selectedTarget = '';
        state.hoveredTarget = '';
        state.dragTarget = '';
        render();
    }

    function parseHexRgb(hex) {
        const clean = String(hex || '#ffffff').replace('#', '');
        if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [255, 255, 255];
        return [
            parseInt(clean.slice(0, 2), 16),
            parseInt(clean.slice(2, 4), 16),
            parseInt(clean.slice(4, 6), 16)
        ];
    }

    // ===== SVG Wheel Math =====

    function wedgePath(cx, cy, innerR, outerR, startAngle, endAngle) {
        const span = endAngle - startAngle;
        if (span >= Math.PI * 1.999) {
            // Draw two 180-deg arcs so single-target annulus renders reliably
            const mid = startAngle + Math.PI;
            return wedgePath(cx, cy, innerR, outerR, startAngle, mid) + ' ' +
                wedgePath(cx, cy, innerR, outerR, mid, endAngle);
        }
        const largeArc = span > Math.PI ? 1 : 0;
        const x1 = cx + outerR * Math.cos(startAngle);
        const y1 = cy + outerR * Math.sin(startAngle);
        const x2 = cx + outerR * Math.cos(endAngle);
        const y2 = cy + outerR * Math.sin(endAngle);
        const x3 = cx + innerR * Math.cos(endAngle);
        const y3 = cy + innerR * Math.sin(endAngle);
        const x4 = cx + innerR * Math.cos(startAngle);
        const y4 = cy + innerR * Math.sin(startAngle);
        return [
            'M', x1.toFixed(2), y1.toFixed(2),
            'A', outerR, outerR, 0, largeArc, 1, x2.toFixed(2), y2.toFixed(2),
            'L', x3.toFixed(2), y3.toFixed(2),
            'A', innerR, innerR, 0, largeArc, 0, x4.toFixed(2), y4.toFixed(2),
            'Z'
        ].join(' ');
    }

    function renderWheelSvg(targets, isIdle) {
        const cx = 220;
        const cy = 220;
        const innerR = 114;
        const outerR = 204;
        const textR = (innerR + outerR) / 2;
        const items = isIdle ? IDLE_WHEEL_SLOTS : targets;
        const n = items.length;
        const gap = n > 1 ? 0.032 : 0;
        const step = (Math.PI * 2) / Math.max(1, n);

        const wedges = items.map((item, idx) => {
            const start = -Math.PI / 2 + idx * step + gap / 2;
            const end = -Math.PI / 2 + (idx + 1) * step - gap / 2;
            const mid = (start + end) / 2;
            const tx = cx + textR * Math.cos(mid);
            const ty = cy + textR * Math.sin(mid);
            const d = wedgePath(cx, cy, innerR, outerR, start, end);
            const selected = !isIdle && state.selectedTarget === item.id ? ' is-selected' : '';
            const dragOver = !isIdle && state.dragTarget === item.id ? ' is-drag-over' : '';
            const idleCls = isIdle ? ' is-idle' : '';
            const titleText = escapeHtml(item.label || item.id.toUpperCase());
            const subText = escapeHtml(isIdle ? item.desc : (isZh ? item.zhDesc : item.desc));
            const showSub = n <= 9;
            return `<g class="fc-wedge-group${idleCls}${selected}${dragOver}" data-target="${escapeHtml(item.id)}"${isIdle ? '' : ` role="button" tabindex="0" aria-label="${titleText}: ${subText}"`}>
                <path class="fc-wedge-path" d="${d}"></path>
                <text class="fc-wedge-label" x="${tx.toFixed(1)}" y="${(showSub ? ty - 7 : ty).toFixed(1)}">${titleText}</text>
                ${showSub ? `<text class="fc-wedge-sub" x="${tx.toFixed(1)}" y="${(ty + 9).toFixed(1)}">${subText}</text>` : ''}
            </g>`;
        }).join('');

        return `<svg class="fc-wheel-svg" viewBox="0 0 440 440" role="img" aria-label="${isZh ? '目标格式环形轮盘' : 'Target format radial wheel'}">
            <circle class="fc-ring-guide" cx="220" cy="220" r="108"></circle>
            <circle class="fc-ring-guide" cx="220" cy="220" r="212"></circle>
            ${wedges}
        </svg>`;
    }

    // ===== Synthetic Samples =====

    function canvasToBlob(canvas, mime, quality) {
        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => {
                if (!blob) reject(new Error(`Browser failed to encode ${mime}`));
                else resolve(blob);
            }, mime, quality);
        });
    }

    async function loadSample(kind) {
        if (kind === 'png') {
            const canvas = document.createElement('canvas');
            canvas.width = 800;
            canvas.height = 480;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#f6f7f2';
            ctx.fillRect(0, 0, 800, 480);
            ctx.fillStyle = '#183d30';
            ctx.fillRect(0, 0, 800, 96);
            ctx.fillStyle = '#f5f4d8';
            ctx.font = 'bold 28px system-ui, -apple-system, "Noto Sans SC", sans-serif';
            ctx.fillText('113688.xyz · Local File Converter Demo', 36, 58);

            // Draw clean bar + trend chart
            const bars = [42, 68, 54, 91, 82, 118, 136, 128, 165, 192];
            bars.forEach((v, i) => {
                const bx = 64 + i * 68;
                const bh = v * 1.3;
                const by = 395 - bh;
                ctx.fillStyle = i % 2 === 0 ? '#17664b' : '#d19a4f';
                ctx.fillRect(bx, by, 42, bh);
                ctx.fillStyle = '#536860';
                ctx.font = '13px monospace';
                ctx.fillText(`Q${i + 1}`, bx + 10, 422);
            });
            ctx.strokeStyle = '#d19a4f';
            ctx.lineWidth = 4;
            ctx.beginPath();
            bars.forEach((v, i) => {
                const px = 85 + i * 68;
                const py = 385 - v * 1.35;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
            });
            ctx.stroke();

            const blob = await canvasToBlob(canvas, 'image/png', 1);
            const ab = await blob.arrayBuffer();
            addRawFiles([{ name: 'sample-portfolio-chart.png', bytes: new Uint8Array(ab), mime: 'image/png' }]);
            return;
        }

        if (kind === 'csv') {
            const csv = [
                'code,name,category,nav,daily_change,tags',
                '000001,华夏成长混合,混合型,1.8420,+1.35%,"蓝筹, 成长"',
                '110011,易方达中小盘,混合型,5.3180,+0.92%,"消费, 医药"',
                '161725,招商中证白酒,指数型,0.9245,-0.64%,"白酒, ETF联接"',
                '005827,易方达蓝筹精选,混合型,1.6930,+1.78%,"港股, 蓝筹"'
            ].join('\n');
            addRawFiles([{ name: 'sample-funds.csv', bytes: Engine.encodeText(csv), mime: 'text/csv' }]);
            return;
        }

        if (kind === 'srt') {
            const srt = [
                '1',
                '00:00:01,000 --> 00:00:04,500',
                'Welcome to local browser file conversion.',
                '欢迎使用 100% 本地浏览器文件格式转换器。',
                '',
                '2',
                '00:00:05,000 --> 00:00:09,200',
                'Zero uploads: your images, spreadsheets, and documents stay on device.',
                '所有图片、表格和字幕均在本地完成，绝不上传服务器。',
                '',
                '3',
                '00:00:10,000 --> 00:00:14,500',
                'Supports SRT, VTT, LRC, XLSX, CSV, WEBP, ICO, and multi-page PDF.',
                '支持 SRT / VTT / LRC 字幕互转及常见办公格式转换。'
            ].join('\n');
            addRawFiles([{ name: 'sample-demo.srt', bytes: Engine.encodeText(srt), mime: 'application/x-subrip' }]);
        }
    }

    // ===== File Ingestion =====

    function addRawFiles(items, replaceQueue) {
        if (!items || !items.length) return;
        revokeResults();
        revokeZipInspector();
        const incoming = items.map(item => {
            const detected = Engine.detectFormat(item.name, item.bytes, item.mime);
            return {
                id: nextId(),
                name: item.name,
                size: item.bytes.length,
                bytes: item.bytes,
                detected
            };
        });
        state.files = replaceQueue ? incoming : [...state.files, ...incoming];
        const targets = Engine.getTargetFormats(state.files.map(f => f.detected));
        if (!targets.some(t => t.id === state.selectedTarget)) {
            state.selectedTarget = targets[0] ? targets[0].id : '';
        }
        render();
    }

    async function readBrowserFiles(fileList) {
        const arr = Array.from(fileList || []);
        if (!arr.length) return [];
        return Promise.all(arr.map(async file => ({
            name: file.name || 'unnamed',
            bytes: new Uint8Array(await file.arrayBuffer()),
            mime: file.type || ''
        })));
    }

    // ===== Browser Conversion Pipeline =====

    function normalizeSvgText(svgText) {
        const trimmed = svgText.trim();
        if (/\bwidth\s*=/.test(trimmed) && /\bheight\s*=/.test(trimmed)) {
            return trimmed;
        }
        const vb = /viewBox\s*=\s*["']\s*[\d.-]+\s+[\d.-]+\s+([\d.]+)\s+([\d.]+)\s*["']/i.exec(trimmed);
        const w = vb ? Math.max(64, Math.round(parseFloat(vb[1]))) : 800;
        const h = vb ? Math.max(64, Math.round(parseFloat(vb[2]))) : 600;
        return trimmed.replace(/<svg\b/i, `<svg width="${w}" height="${h}"`);
    }

    function decodeImageElement(bytes, sourceId, mime) {
        return new Promise((resolve, reject) => {
            let blob;
            if (sourceId === 'svg') {
                const svgFixed = normalizeSvgText(Engine.decodeText(bytes, 'utf-8'));
                blob = new Blob([svgFixed], { type: 'image/svg+xml;charset=utf-8' });
            } else {
                blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
            }
            const url = URL.createObjectURL(blob);
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(url);
                resolve({
                    img,
                    width: img.naturalWidth || 800,
                    height: img.naturalHeight || 600
                });
            };
            img.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error(isZh ? '浏览器无法解码该图片格式' : 'Browser could not decode this image'));
            };
            img.src = url;
        });
    }

    function renderToCanvas(sourceEl, srcW, srcH, targetW, targetH, options) {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (options && options.opaqueBg) {
            ctx.fillStyle = options.opaqueBg;
            ctx.fillRect(0, 0, targetW, targetH);
        }
        if (options && options.grayscale) {
            ctx.filter = 'grayscale(100%)';
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(sourceEl, 0, 0, srcW, srcH, 0, 0, targetW, targetH);
        return canvas;
    }

    function computeScaledDims(w, h, maxWidth) {
        if (!maxWidth || maxWidth <= 0 || w <= maxWidth) return { width: w, height: h };
        const ratio = maxWidth / w;
        return {
            width: Math.max(1, Math.round(w * ratio)),
            height: Math.max(1, Math.round(h * ratio))
        };
    }

    async function convertImageElement(el, srcW, srcH, targetId, opts) {
        const q = Math.max(0.1, Math.min(1, (opts.quality || 90) / 100));
        const opaqueTargets = targetId === 'jpg' || targetId === 'bmp' || targetId === 'pdf' || targetId === 'pdf-merge';
        const dims = computeScaledDims(srcW, srcH, opts.maxWidth);
        const canvas = renderToCanvas(el, srcW, srcH, dims.width, dims.height, {
            opaqueBg: opaqueTargets ? (opts.bgHex || '#ffffff') : null,
            grayscale: opts.grayscale
        });

        if (targetId === 'png') {
            const blob = await canvasToBlob(canvas, 'image/png', 1);
            return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/png', ext: 'png', isImage: true };
        }
        if (targetId === 'jpg') {
            const blob = await canvasToBlob(canvas, 'image/jpeg', q);
            return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/jpeg', ext: 'jpg', isImage: true };
        }
        if (targetId === 'webp') {
            const blob = await canvasToBlob(canvas, 'image/webp', q);
            return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/webp', ext: 'webp', isImage: true };
        }
        if (targetId === 'bmp') {
            const ctx = canvas.getContext('2d');
            const imgData = ctx.getImageData(0, 0, dims.width, dims.height);
            const bmp = Engine.rgbaToBmp(imgData.data, dims.width, dims.height, { bg: parseHexRgb(opts.bgHex) });
            return { bytes: bmp, mime: 'image/bmp', ext: 'bmp', isImage: true };
        }
        if (targetId === 'ico') {
            const sizes = opts.icoPreset === 'dual' ? [32, 48] : [16, 32, 48, 256];
            const frames = [];
            for (const sz of sizes) {
                const fCanvas = renderToCanvas(el, srcW, srcH, sz, sz, {
                    opaqueBg: null,
                    grayscale: opts.grayscale
                });
                const blob = await canvasToBlob(fCanvas, 'image/png', 1);
                frames.push({ width: sz, height: sz, pngBytes: new Uint8Array(await blob.arrayBuffer()) });
            }
            return { bytes: Engine.pngFramesToIco(frames), mime: 'image/x-icon', ext: 'ico', isImage: true };
        }
        if (targetId === 'pdf') {
            const blob = await canvasToBlob(canvas, 'image/jpeg', q);
            const jpegBytes = new Uint8Array(await blob.arrayBuffer());
            const pdfBytes = Engine.jpegsToPdf([{ jpegBytes, width: dims.width, height: dims.height }], { pageMode: opts.pdfPageMode });
            return { bytes: pdfBytes, mime: 'application/pdf', ext: 'pdf', isImage: false };
        }
        if (targetId === 'svg') {
            const blob = await canvasToBlob(canvas, 'image/png', 1);
            const pngB64 = Engine.bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
            const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${dims.width}" height="${dims.height}" viewBox="0 0 ${dims.width} ${dims.height}">\n  <image href="data:image/png;base64,${pngB64}" width="${dims.width}" height="${dims.height}"/>\n</svg>`;
            return { bytes: Engine.encodeText(svg), mime: 'image/svg+xml;charset=utf-8', ext: 'svg', isImage: true, textSnippet: svg.slice(0, 600) };
        }
        throw new Error(`Unsupported image target: ${targetId}`);
    }

    async function renderTextToPdf(text, title) {
        const pageW = 1240;
        const pageH = 1754;
        const padX = 96;
        const padY = 110;
        const maxLineW = pageW - padX * 2;
        const lineH = 38;
        const font = '24px system-ui, -apple-system, "PingFang SC", "Noto Sans SC", sans-serif';

        const measureCanvas = document.createElement('canvas');
        measureCanvas.width = pageW;
        measureCanvas.height = pageH;
        const mCtx = measureCanvas.getContext('2d');
        mCtx.font = font;

        const wrappedLines = [];
        const rawLines = Engine.normalizeLineEndings(text, 'lf').split('\n');
        for (const raw of rawLines) {
            if (!raw) {
                wrappedLines.push('');
                continue;
            }
            let current = '';
            for (const ch of raw) {
                const candidate = current + ch;
                if (mCtx.measureText(candidate).width > maxLineW && current.length > 0) {
                    wrappedLines.push(current);
                    current = ch;
                } else {
                    current = candidate;
                }
            }
            if (current) wrappedLines.push(current);
        }
        if (!wrappedLines.length) wrappedLines.push('(Empty document)');

        const linesPerPage = Math.max(1, Math.floor((pageH - padY * 2 - 40) / lineH));
        const totalPages = Math.ceil(wrappedLines.length / linesPerPage);
        const pages = [];

        for (let p = 0; p < totalPages; p++) {
            const canvas = document.createElement('canvas');
            canvas.width = pageW;
            canvas.height = pageH;
            const ctx = canvas.getContext('2d');
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, pageW, pageH);

            // Header stripe
            ctx.fillStyle = '#17664b';
            ctx.fillRect(padX, 64, maxLineW, 3);
            ctx.fillStyle = '#5f726a';
            ctx.font = '18px monospace';
            ctx.fillText(String(title || 'Document').slice(0, 56), padX, 52);

            ctx.fillStyle = '#142b25';
            ctx.font = font;
            const slice = wrappedLines.slice(p * linesPerPage, (p + 1) * linesPerPage);
            slice.forEach((ln, idx) => {
                ctx.fillText(ln, padX, padY + idx * lineH);
            });

            ctx.fillStyle = '#7b8d85';
            ctx.font = '18px monospace';
            ctx.fillText(`${p + 1} / ${totalPages}`, pageW - padX - 60, pageH - 48);

            const blob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
            pages.push({
                jpegBytes: new Uint8Array(await blob.arrayBuffer()),
                width: pageW,
                height: pageH
            });
        }
        return Engine.jpegsToPdf(pages, { pageMode: 'a4' });
    }

    async function decodeAudioToWav(bytes, opts) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) throw new Error(isZh ? '当前浏览器不支持 Web Audio API' : 'Web Audio API is unavailable');
        const ctx = new AudioCtx();
        try {
            const copy = bytes.slice().buffer;
            const decoded = await ctx.decodeAudioData(copy);
            const targetRate = Number(opts.sampleRate) || decoded.sampleRate || 44100;
            const targetChannels = opts.mono ? 1 : Math.min(2, decoded.numberOfChannels || 1);
            const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));
            const offline = new OfflineAudioContext(targetChannels, frameCount, targetRate);
            const srcNode = offline.createBufferSource();
            srcNode.buffer = decoded;
            srcNode.connect(offline.destination);
            srcNode.start(0);
            const rendered = await offline.startRendering();
            const channels = [];
            for (let c = 0; c < rendered.numberOfChannels; c++) {
                channels.push(rendered.getChannelData(c));
            }
            return Engine.pcmToWav(channels, targetRate);
        } finally {
            ctx.close().catch(() => {});
        }
    }

    function captureVideoFrame(bytes, mime, timeSec) {
        return new Promise((resolve, reject) => {
            const video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.preload = 'metadata';
            const url = URL.createObjectURL(new Blob([bytes], { type: mime || 'video/mp4' }));
            const cleanup = () => {
                video.removeAttribute('src');
                video.load();
                URL.revokeObjectURL(url);
            };
            video.onloadedmetadata = () => {
                const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
                const seekTo = Math.min(Math.max(0, Number(timeSec) || 0), Math.max(0, dur - 0.05));
                video.currentTime = seekTo;
            };
            video.onseeked = () => {
                const w = video.videoWidth || 1280;
                const h = video.videoHeight || 720;
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                canvas.getContext('2d').drawImage(video, 0, 0, w, h);
                cleanup();
                resolve({ canvas, width: w, height: h });
            };
            video.onerror = () => {
                cleanup();
                reject(new Error(isZh ? '浏览器无法解码此视频帧（建议 MP4 H.264 或 WebM）' : 'Browser could not decode this video frame'));
            };
            video.src = url;
        });
    }

    async function convertSingleFile(fileItem, targetId) {
        const srcId = fileItem.detected.id;
        const stem = Engine.stemName(fileItem.name);
        const targetMeta = Engine.FORMATS[targetId] || Engine.FORMATS.binary;

        if (targetId === 'zip') {
            const zipBytes = await Engine.createZip([{ name: fileItem.name, data: fileItem.bytes }], { compress: true });
            return { outName: `${stem}.zip`, outMime: targetMeta.mime, outBytes: zipBytes };
        }

        if (targetId === 'gz') {
            const gzBytes = await Engine.gzipBytes(fileItem.bytes);
            return { outName: `${fileItem.name}.gz`, outMime: targetMeta.mime, outBytes: gzBytes };
        }

        if (targetId === 'base64') {
            const uri = Engine.toDataUri(fileItem.bytes, fileItem.detected.mime);
            const outBytes = Engine.encodeText(uri);
            return {
                outName: `${stem}.base64.txt`,
                outMime: 'text/plain;charset=utf-8',
                outBytes,
                textPreview: uri.slice(0, 600)
            };
        }

        if (targetId === 'ungz') {
            const raw = await Engine.gunzipBytes(fileItem.bytes);
            const cleanName = fileItem.name.toLowerCase().endsWith('.gz') ? fileItem.name.slice(0, -3) : `${stem}.bin`;
            const innerDet = Engine.detectFormat(cleanName, raw, '');
            const textPreview = (innerDet.category === 'data' || innerDet.category === 'document' || innerDet.category === 'subtitle')
                ? Engine.decodeText(raw, state.opts.encoding).slice(0, 800)
                : '';
            return {
                outName: cleanName,
                outMime: innerDet.mime,
                outBytes: raw,
                targetFmtOverride: innerDet.id,
                textPreview
            };
        }

        // Video target
        if (fileItem.detected.category === 'video') {
            if (targetId === 'wav') {
                const wavBytes = await decodeAudioToWav(fileItem.bytes, state.opts);
                return { outName: `${stem}.wav`, outMime: 'audio/wav', outBytes: wavBytes };
            }
            const frame = await captureVideoFrame(fileItem.bytes, fileItem.detected.mime, state.opts.videoTime);
            const res = await convertImageElement(frame.canvas, frame.width, frame.height, targetId, state.opts);
            return {
                outName: `${stem}.${res.ext}`,
                outMime: res.mime,
                outBytes: res.bytes,
                isImage: res.isImage
            };
        }

        // Audio target
        if (fileItem.detected.category === 'audio' && targetId === 'wav') {
            const wavBytes = await decodeAudioToWav(fileItem.bytes, state.opts);
            return { outName: `${stem}.wav`, outMime: 'audio/wav', outBytes: wavBytes };
        }

        // Image target
        if (fileItem.detected.category === 'image') {
            if (srcId === 'svg' && targetId === 'svg') {
                return {
                    outName: `${stem}.svg`,
                    outMime: 'image/svg+xml;charset=utf-8',
                    outBytes: fileItem.bytes,
                    isImage: true,
                    textPreview: Engine.decodeText(fileItem.bytes, 'utf-8').slice(0, 600)
                };
            }
            const decoded = await decodeImageElement(fileItem.bytes, srcId, fileItem.detected.mime);
            const res = await convertImageElement(decoded.img, decoded.width, decoded.height, targetId, state.opts);
            return {
                outName: `${stem}.${res.ext}`,
                outMime: res.mime,
                outBytes: res.bytes,
                isImage: res.isImage,
                textPreview: res.textSnippet || ''
            };
        }

        // Structured Data / Spreadsheets (and HTML tables -> CSV/JSON)
        if (fileItem.detected.category === 'data' || (srcId === 'html' && (targetId === 'csv' || targetId === 'json'))) {
            const outBytes = await Engine.convertStructuredData(fileItem.bytes, srcId, targetId, state.opts);
            const textPreview = targetId === 'xlsx'
                ? ''
                : Engine.decodeText(outBytes, 'utf-8').slice(0, 900);
            return {
                outName: `${stem}.${targetMeta.ext}`,
                outMime: targetMeta.mime,
                outBytes,
                textPreview
            };
        }

        // Subtitle target
        if (fileItem.detected.category === 'subtitle') {
            const text = Engine.decodeText(fileItem.bytes, state.opts.encoding);
            const cues = Engine.parseSubtitles(text, srcId);
            const outText = Engine.normalizeLineEndings(Engine.serializeSubtitles(cues, targetId), state.opts.lineEnding);
            const outBytes = Engine.encodeText(outText);
            return {
                outName: `${stem}.${targetMeta.ext}`,
                outMime: targetMeta.mime,
                outBytes,
                textPreview: outText.slice(0, 900)
            };
        }

        // Documents: MD / HTML / TXT / LOG
        if (fileItem.detected.category === 'document') {
            const text = Engine.decodeText(fileItem.bytes, state.opts.encoding);
            if (targetId === 'pdf') {
                const printable = srcId === 'html' ? Engine.htmlToPlainText(text) : text;
                const pdfBytes = await renderTextToPdf(printable, fileItem.name);
                return { outName: `${stem}.pdf`, outMime: 'application/pdf', outBytes: pdfBytes };
            }
            if (targetId === 'html') {
                const htmlOut = Engine.markdownToHtml(text, { title: stem, standalone: true });
                return { outName: `${stem}.html`, outMime: 'text/html;charset=utf-8', outBytes: Engine.encodeText(htmlOut), textPreview: htmlOut.slice(0, 900) };
            }
            if (targetId === 'md') {
                const mdOut = srcId === 'html' ? Engine.htmlToMarkdown(text) : text;
                const norm = Engine.normalizeLineEndings(mdOut, state.opts.lineEnding);
                return { outName: `${stem}.md`, outMime: 'text/markdown;charset=utf-8', outBytes: Engine.encodeText(norm), textPreview: norm.slice(0, 900) };
            }
            if (targetId === 'txt') {
                const plain = srcId === 'html' ? Engine.htmlToPlainText(text) : text;
                const norm = Engine.normalizeLineEndings(plain, state.opts.lineEnding);
                return { outName: `${stem}.txt`, outMime: 'text/plain;charset=utf-8', outBytes: Engine.encodeText(norm), textPreview: norm.slice(0, 900) };
            }
        }

        throw new Error(isZh ? `暂不支持 ${srcId.toUpperCase()} → ${targetId.toUpperCase()}` : `Unsupported route: ${srcId.toUpperCase()} -> ${targetId.toUpperCase()}`);
    }

    async function runConversion(targetId) {
        if (!state.files.length || !targetId) return;
        state.selectedTarget = targetId;
        state.busy = true;
        revokeResults();
        revokeZipInspector();
        render();

        try {
            // Special mode: ZIP archive inspector
            if (targetId === 'extract') {
                const firstZip = state.files[0];
                const rawEntries = await Engine.parseZip(firstZip.bytes);
                const entries = rawEntries.filter(e => !e.isDir).map(e => {
                    const det = Engine.detectFormat(e.name, e.data, '');
                    const url = trackUrl(new Blob([e.data], { type: det.mime }));
                    return {
                        id: nextId(),
                        name: e.name,
                        size: e.data.length,
                        data: e.data,
                        url,
                        detected: det
                    };
                });
                state.zipInspector = { filename: firstZip.name, entries };
                return;
            }

            // Special batch mode: Merge all images into one multi-page PDF
            if (targetId === 'pdf-merge') {
                const q = Math.max(0.1, Math.min(1, (state.opts.quality || 90) / 100));
                const pages = [];
                let totalSrcBytes = 0;
                for (const item of state.files) {
                    totalSrcBytes += item.size;
                    const decoded = await decodeImageElement(item.bytes, item.detected.id, item.detected.mime);
                    const dims = computeScaledDims(decoded.width, decoded.height, state.opts.maxWidth);
                    const canvas = renderToCanvas(decoded.img, decoded.width, decoded.height, dims.width, dims.height, {
                        opaqueBg: state.opts.bgHex || '#ffffff',
                        grayscale: state.opts.grayscale
                    });
                    const blob = await canvasToBlob(canvas, 'image/jpeg', q);
                    pages.push({
                        jpegBytes: new Uint8Array(await blob.arrayBuffer()),
                        width: dims.width,
                        height: dims.height
                    });
                }
                const pdfBytes = Engine.jpegsToPdf(pages, { pageMode: state.opts.pdfPageMode });
                const outName = `merged-${state.files.length}-images.pdf`;
                const url = trackUrl(new Blob([pdfBytes], { type: 'application/pdf' }));
                state.results = [{
                    id: nextId(),
                    sourceName: `${state.files.length} ${isZh ? '张图片' : 'images'}`,
                    sourceFmt: 'IMG',
                    sourceSize: totalSrcBytes,
                    targetFmt: 'PDF',
                    outName,
                    outMime: 'application/pdf',
                    outBytes: pdfBytes,
                    outSize: pdfBytes.length,
                    url
                }];
                return;
            }

            // Standard per-file conversion
            const converted = [];
            for (const fileItem of state.files) {
                try {
                    const out = await convertSingleFile(fileItem, targetId);
                    const blob = new Blob([out.outBytes], { type: out.outMime });
                    const url = trackUrl(blob);
                    converted.push({
                        id: nextId(),
                        sourceName: fileItem.name,
                        sourceFmt: fileItem.detected.id.toUpperCase(),
                        sourceSize: fileItem.size,
                        targetFmt: (out.targetFmtOverride || targetId).toUpperCase(),
                        outName: out.outName,
                        outMime: out.outMime,
                        outBytes: out.outBytes,
                        outSize: out.outBytes.length,
                        url,
                        imagePreview: Boolean(out.isImage),
                        textPreview: out.textPreview || '',
                        expanded: false
                    });
                } catch (err) {
                    converted.push({
                        id: nextId(),
                        sourceName: fileItem.name,
                        sourceFmt: fileItem.detected.id.toUpperCase(),
                        sourceSize: fileItem.size,
                        targetFmt: targetId.toUpperCase(),
                        error: err && err.message ? err.message : String(err)
                    });
                }
            }
            state.results = converted;
        } finally {
            state.busy = false;
            render();
        }
    }

    async function downloadAllResultsAsZip() {
        const valid = state.results.filter(r => r.outBytes && !r.error);
        if (!valid.length) return;
        const zipBytes = await Engine.createZip(valid.map(r => ({ name: r.outName, data: r.outBytes })), { compress: true });
        const url = URL.createObjectURL(new Blob([zipBytes], { type: 'application/zip' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `converted-files-${valid.length}.zip`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    // ===== UI Rendering =====

    function getActiveCategories() {
        const set = new Set(state.files.map(f => f.detected.category));
        return set;
    }

    function renderOptionsHtml(targets) {
        if (!state.files.length) return '';
        const cats = getActiveCategories();
        const t = state.selectedTarget;
        const controls = [];

        const needsImageOpts = cats.has('image') || cats.has('video');
        if (needsImageOpts && t !== 'zip' && t !== 'base64') {
            controls.push(`
                <label class="fc-opt"><span>${escapeHtml(T.qualityLabel)}: <strong>${state.opts.quality}%</strong></span>
                    <input type="range" min="15" max="100" step="5" value="${state.opts.quality}" data-opt="quality">
                </label>
                <label class="fc-opt"><span>${escapeHtml(T.maxWidthLabel)}</span>
                    <select data-opt="maxWidth">
                        <option value="0"${state.opts.maxWidth === 0 ? ' selected' : ''}>${escapeHtml(T.origSize)}</option>
                        <option value="1920"${state.opts.maxWidth === 1920 ? ' selected' : ''}>1920 px</option>
                        <option value="1280"${state.opts.maxWidth === 1280 ? ' selected' : ''}>1280 px</option>
                        <option value="800"${state.opts.maxWidth === 800 ? ' selected' : ''}>800 px</option>
                        <option value="512"${state.opts.maxWidth === 512 ? ' selected' : ''}>512 px</option>
                    </select>
                </label>
                <label class="fc-opt"><span>${escapeHtml(T.bgLabel)}</span>
                    <select data-opt="bgHex">
                        <option value="#ffffff"${state.opts.bgHex === '#ffffff' ? ' selected' : ''}>${escapeHtml(T.bgWhite)}</option>
                        <option value="#f6f7f2"${state.opts.bgHex === '#f6f7f2' ? ' selected' : ''}>${escapeHtml(T.bgCream)}</option>
                        <option value="#102920"${state.opts.bgHex === '#102920' ? ' selected' : ''}>${escapeHtml(T.bgDark)}</option>
                    </select>
                </label>
                <label class="fc-opt-check"><input type="checkbox" data-opt="grayscale"${state.opts.grayscale ? ' checked' : ''}><span>${escapeHtml(T.grayscaleLabel)}</span></label>
            `);
        }

        if (t === 'ico') {
            controls.push(`
                <label class="fc-opt"><span>${escapeHtml(T.icoSizeLabel)}</span>
                    <select data-opt="icoPreset">
                        <option value="multi"${state.opts.icoPreset === 'multi' ? ' selected' : ''}>${escapeHtml(T.icoMulti)}</option>
                        <option value="dual"${state.opts.icoPreset === 'dual' ? ' selected' : ''}>${escapeHtml(T.icoDual)}</option>
                    </select>
                </label>
            `);
        }

        if (cats.has('image') && (t === 'pdf' || t === 'pdf-merge')) {
            controls.push(`
                <label class="fc-opt"><span>${escapeHtml(T.pdfPageLabel)}</span>
                    <select data-opt="pdfPageMode">
                        <option value="fit"${state.opts.pdfPageMode === 'fit' ? ' selected' : ''}>${escapeHtml(T.pdfFit)}</option>
                        <option value="a4"${state.opts.pdfPageMode === 'a4' ? ' selected' : ''}>${escapeHtml(T.pdfA4)}</option>
                    </select>
                </label>
            `);
        }

        if (cats.has('video') && t !== 'wav' && t !== 'zip') {
            controls.push(`
                <label class="fc-opt"><span>${escapeHtml(T.videoTimeLabel)}</span>
                    <input type="number" min="0" max="3600" step="0.5" value="${state.opts.videoTime}" data-opt="videoTime">
                </label>
            `);
        }

        if (cats.has('data') || cats.has('document') || cats.has('subtitle')) {
            controls.push(`
                <label class="fc-opt"><span>${escapeHtml(T.encodingLabel)}</span>
                    <select data-opt="encoding">
                        <option value="auto"${state.opts.encoding === 'auto' ? ' selected' : ''}>${escapeHtml(T.encAuto)}</option>
                        <option value="utf-8"${state.opts.encoding === 'utf-8' ? ' selected' : ''}>${escapeHtml(T.encUtf8)}</option>
                        <option value="gb18030"${state.opts.encoding === 'gb18030' ? ' selected' : ''}>${escapeHtml(T.encGb)}</option>
                    </select>
                </label>
            `);
        }

        if (t === 'csv') {
            controls.push(`
                <label class="fc-opt-check"><input type="checkbox" data-opt="bom"${state.opts.bom ? ' checked' : ''}><span>${escapeHtml(T.bomLabel)}</span></label>
            `);
        }
        if (t === 'json') {
            controls.push(`
                <label class="fc-opt-check"><input type="checkbox" data-opt="pretty"${state.opts.pretty ? ' checked' : ''}><span>${escapeHtml(T.prettyJsonLabel)}</span></label>
            `);
        }
        if (t === 'sql') {
            controls.push(`
                <label class="fc-opt"><span>${escapeHtml(T.sqlTableLabel)}</span>
                    <input type="text" value="${escapeHtml(state.opts.tableName)}" data-opt="tableName" maxlength="48">
                </label>
            `);
        }
        if (t === 'wav') {
            controls.push(`
                <label class="fc-opt"><span>${escapeHtml(T.audioRateLabel)}</span>
                    <select data-opt="sampleRate">
                        <option value="44100"${state.opts.sampleRate === 44100 ? ' selected' : ''}>44,100 Hz</option>
                        <option value="48000"${state.opts.sampleRate === 48000 ? ' selected' : ''}>48,000 Hz</option>
                        <option value="16000"${state.opts.sampleRate === 16000 ? ' selected' : ''}>16,000 Hz (Speech)</option>
                    </select>
                </label>
                <label class="fc-opt-check"><input type="checkbox" data-opt="mono"${state.opts.mono ? ' checked' : ''}><span>${escapeHtml(T.audioMonoLabel)}</span></label>
            `);
        }

        if (!controls.length && targets.length) {
            return '';
        }
        return `<div class="fc-panel-card">
            <div class="fc-panel-head"><h3>${escapeHtml(T.optionsTitle)}</h3></div>
            <div class="fc-opts-grid">${controls.join('')}</div>
        </div>`;
    }

    function renderResultsHtml() {
        if (!state.results.length && !state.busy) return '';
        const okCount = state.results.filter(r => !r.error).length;
        const cards = state.results.map(r => {
            if (r.error) {
                return `<article class="fc-result-card">
                    <div class="fc-result-main">
                        <div class="fc-result-text">
                            <span class="fc-result-name">${escapeHtml(r.sourceName)}</span>
                            <div class="fc-result-meta"><span>${escapeHtml(r.sourceFmt)} → ${escapeHtml(r.targetFmt)}</span></div>
                        </div>
                    </div>
                    <p class="fc-error-note">${escapeHtml(r.error)}</p>
                </article>`;
            }
            const pct = r.sourceSize > 0 ? Math.round(((r.outSize - r.sourceSize) / r.sourceSize) * 100) : 0;
            const deltaClass = pct <= 0 ? 'is-smaller' : 'is-larger';
            const deltaText = `${pct > 0 ? '+' : ''}${pct}%`;
            const thumb = r.imagePreview
                ? `<img class="fc-result-thumb" src="${escapeHtml(r.url)}" alt="${escapeHtml(r.outName)}">`
                : '';
            const canPreview = Boolean(r.imagePreview || r.textPreview);
            const previewHtml = r.expanded && canPreview
                ? `<div class="fc-preview-box">${r.imagePreview ? `<img src="${escapeHtml(r.url)}" alt="${escapeHtml(r.outName)}">` : `<pre>${escapeHtml(r.textPreview)}</pre>`}</div>`
                : '';

            return `<article class="fc-result-card">
                <div class="fc-result-main">
                    <div class="fc-result-info">
                        ${thumb}
                        <div class="fc-result-text">
                            <span class="fc-result-name">${escapeHtml(r.outName)}</span>
                            <div class="fc-result-meta">
                                <span>${escapeHtml(r.sourceFmt)} → ${escapeHtml(r.targetFmt)}</span>
                                <span>·</span>
                                <span>${escapeHtml(Engine.formatBytes(r.sourceSize))} → ${escapeHtml(Engine.formatBytes(r.outSize))}</span>
                                <span class="fc-delta ${deltaClass}">${deltaText}</span>
                            </div>
                        </div>
                    </div>
                    <div class="fc-result-actions">
                        ${canPreview ? `<button type="button" class="fc-btn fc-btn-sm" data-preview="${escapeHtml(r.id)}">${escapeHtml(r.expanded ? T.hidePreviewBtn : T.previewBtn)}</button>` : ''}
                        ${r.textPreview ? `<button type="button" class="fc-btn fc-btn-sm" data-copy="${escapeHtml(r.id)}">${escapeHtml(T.copyBtn)}</button>` : ''}
                        <a class="fc-btn fc-btn-primary fc-btn-sm" href="${escapeHtml(r.url)}" download="${escapeHtml(r.outName)}">${escapeHtml(T.downloadBtn)}</a>
                    </div>
                </div>
                ${previewHtml}
            </article>`;
        }).join('');

        return `<section class="fc-section-card" aria-live="polite">
            <div class="fc-batch-bar">
                <span class="fc-batch-summary">${state.busy ? escapeHtml(T.converting) : `${escapeHtml(T.resultsTitle)} (${okCount}/${state.results.length})`}</span>
                <div class="fc-top-actions">
                    ${state.selectedTarget ? `<button type="button" class="fc-btn fc-btn-sm" data-action="reconvert"${state.busy ? ' disabled' : ''}>${escapeHtml(T.reconvertBtn)}</button>` : ''}
                    ${okCount >= 2 ? `<button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-action="download-zip">${escapeHtml(T.downloadZipBtn)}</button>` : ''}
                </div>
            </div>
            <div class="fc-result-list">${cards}</div>
        </section>`;
    }

    function renderZipInspectorHtml() {
        const insp = state.zipInspector;
        if (!insp) return '';
        const rows = insp.entries.map(e => `<tr>
            <td><code>${escapeHtml(e.name)}</code> <span class="fc-fmt-tag">${escapeHtml(e.detected.label)}</span></td>
            <td>${escapeHtml(Engine.formatBytes(e.size))}</td>
            <td>
                <div class="fc-top-actions">
                    <a class="fc-btn fc-btn-primary fc-btn-sm" href="${escapeHtml(e.url)}" download="${escapeHtml(e.name.split('/').pop())}">${escapeHtml(T.downloadBtn)}</a>
                    <button type="button" class="fc-btn fc-btn-sm" data-zip-send="${escapeHtml(e.id)}">${escapeHtml(T.zipSendBack)}</button>
                </div>
            </td>
        </tr>`).join('');
        return `<section class="fc-section-card" aria-live="polite">
            <div class="fc-batch-bar">
                <span class="fc-batch-summary">${escapeHtml(T.zipTitle)}: ${escapeHtml(insp.filename)} (${insp.entries.length})</span>
                <button type="button" class="fc-btn fc-btn-sm" data-action="zip-download-all">${escapeHtml(T.zipExtractAll)}</button>
            </div>
            <div class="fc-zip-table-wrap">
                <table class="fc-zip-table">
                    <thead><tr><th>${escapeHtml(T.zipColName)}</th><th>${escapeHtml(T.zipColSize)}</th><th>${escapeHtml(T.zipColAction)}</th></tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>`;
    }

    function render() {
        const hasFiles = state.files.length > 0;
        const targets = hasFiles ? Engine.getTargetFormats(state.files.map(f => f.detected)) : [];
        const uniqueCategories = new Set(state.files.map(f => f.detected.category));
        const isMixed = uniqueCategories.size > 1;

        const coreMarkup = hasFiles
            ? `<span class="fc-core-badge">${state.files.length === 1 ? escapeHtml(state.files[0].detected.label) : `${state.files.length} FILES`}</span>
               <p class="fc-core-title">${escapeHtml(state.files.length === 1 ? state.files[0].name.slice(0, 22) : T.loadedTitle)}</p>
               <p class="fc-core-sub">${escapeHtml(Engine.formatBytes(state.files.reduce((s, f) => s + f.size, 0)))} · ${escapeHtml(T.loadedSub)}</p>`
            : `<span class="fc-core-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg></span>
               <p class="fc-core-title">${escapeHtml(T.dropTitle)}</p>
               <p class="fc-core-sub">${escapeHtml(T.dropSub)}</p>`;

        const sourceListHtml = hasFiles
            ? `<div class="fc-panel-card">
                <div class="fc-panel-head">
                    <h2>${escapeHtml(T.sourceFilesTitle)} (${state.files.length})</h2>
                    <div class="fc-top-actions">
                        <button type="button" class="fc-btn fc-btn-sm" data-action="pick">+ ${escapeHtml(T.addFiles)}</button>
                        <button type="button" class="fc-btn fc-btn-sm" data-action="clear">${escapeHtml(T.clearAll)}</button>
                    </div>
                </div>
                <div class="fc-source-list">${state.files.map(f => `
                    <div class="fc-source-item">
                        <div class="fc-source-meta">
                            <span class="fc-fmt-tag">${escapeHtml(f.detected.label)}</span>
                            <span class="fc-source-name" title="${escapeHtml(f.name)}">${escapeHtml(f.name)}</span>
                        </div>
                        <span class="fc-size-tag">${escapeHtml(Engine.formatBytes(f.size))}</span>
                        <button type="button" class="fc-icon-x" data-remove="${escapeHtml(f.id)}" aria-label="${escapeHtml(f.name)}">×</button>
                    </div>`).join('')}
                </div>
                ${isMixed ? `<p class="fc-paste-note">${escapeHtml(T.mixedWarning)}</p>` : ''}
               </div>
               <div class="fc-panel-card fc-mobile-targets">
                    <div class="fc-panel-head"><h3>${escapeHtml(T.mobileTargetTitle)}</h3></div>
                    <div class="fc-target-grid">
                        ${targets.map(t => `<button type="button" class="fc-target-btn${state.selectedTarget === t.id ? ' is-selected' : ''}" data-target="${escapeHtml(t.id)}"><strong>${escapeHtml(t.label)}</strong><span>${escapeHtml(isZh ? t.zhDesc : t.desc)}</span></button>`).join('')}
                    </div>
               </div>`
            : `<div class="fc-panel-card">
                <div class="fc-panel-head"><h2>${escapeHtml(T.quickStartTitle)}</h2></div>
                <div class="fc-sample-row">
                    <button type="button" class="fc-sample-chip" data-sample="png"><code>PNG</code> ${escapeHtml(T.samplePng)}</button>
                    <button type="button" class="fc-sample-chip" data-sample="csv"><code>CSV</code> ${escapeHtml(T.sampleCsv)}</button>
                    <button type="button" class="fc-sample-chip" data-sample="srt"><code>SRT</code> ${escapeHtml(T.sampleSrt)}</button>
                </div>
                <p class="fc-paste-note">${escapeHtml(T.pasteTip)}</p>
               </div>`;

        const wheelCaption = !hasFiles
            ? T.wheelIdle
            : (state.results.length ? T.wheelActive : T.wheelHint);

        mount.innerHTML = `
            <input type="file" id="fc-file-input" multiple hidden>
            <section class="fc-stage${state.isDraggingStage ? ' is-dragging' : ''}">
                <div class="fc-stage-top">
                    <span class="fc-privacy-pill"><i class="fc-privacy-dot" aria-hidden="true"></i>${escapeHtml(T.privacy)}</span>
                    <div class="fc-top-actions">
                        <button type="button" class="fc-btn fc-btn-primary fc-btn-sm" data-action="pick">${escapeHtml(T.addFiles)}</button>
                        ${hasFiles ? `<button type="button" class="fc-btn fc-btn-sm" data-action="clear">${escapeHtml(T.clearAll)}</button>` : ''}
                    </div>
                </div>
                <div class="fc-workspace">
                    <div class="fc-wheel-col">
                        <div class="fc-wheel-wrap">
                            ${renderWheelSvg(targets, !hasFiles)}
                            <button type="button" class="fc-drop-core" data-action="pick">${coreMarkup}</button>
                        </div>
                        <p class="fc-wheel-caption">${escapeHtml(wheelCaption)}</p>
                    </div>
                    <div class="fc-control-col">
                        ${sourceListHtml}
                        ${renderOptionsHtml(targets)}
                    </div>
                </div>
            </section>
            ${renderZipInspectorHtml()}
            ${renderResultsHtml()}
        `;

        bindEvents();
    }

    function bindEvents() {
        const input = document.getElementById('fc-file-input');
        const stage = mount.querySelector('.fc-stage');

        mount.querySelectorAll('[data-action="pick"]').forEach(el => {
            el.addEventListener('click', () => input && input.click());
        });

        mount.querySelectorAll('[data-action="clear"]').forEach(el => {
            el.addEventListener('click', clearAllState);
        });

        mount.querySelectorAll('[data-sample]').forEach(el => {
            el.addEventListener('click', () => loadSample(el.getAttribute('data-sample')));
        });

        mount.querySelectorAll('[data-remove]').forEach(el => {
            el.addEventListener('click', () => {
                const id = el.getAttribute('data-remove');
                state.files = state.files.filter(f => f.id !== id);
                revokeResults();
                revokeZipInspector();
                const nextTargets = Engine.getTargetFormats(state.files.map(f => f.detected));
                if (!nextTargets.some(t => t.id === state.selectedTarget)) {
                    state.selectedTarget = nextTargets[0] ? nextTargets[0].id : '';
                }
                render();
            });
        });

        mount.querySelectorAll('[data-target]').forEach(el => {
            const targetId = el.getAttribute('data-target');
            if (!state.files.length && el.classList.contains('is-idle')) return;
            el.addEventListener('click', () => runConversion(targetId));
            el.addEventListener('keydown', evt => {
                if (evt.key === 'Enter' || evt.key === ' ') {
                    evt.preventDefault();
                    runConversion(targetId);
                }
            });
            el.addEventListener('dragenter', evt => {
                evt.preventDefault();
                if (state.dragTarget !== targetId) {
                    state.dragTarget = targetId;
                    el.classList.add('is-drag-over');
                }
            });
            el.addEventListener('dragover', evt => {
                evt.preventDefault();
            });
            el.addEventListener('dragleave', () => {
                if (state.dragTarget === targetId) state.dragTarget = '';
                el.classList.remove('is-drag-over');
            });
            el.addEventListener('drop', async evt => {
                evt.preventDefault();
                evt.stopPropagation();
                state.dragTarget = '';
                state.isDraggingStage = false;
                const dropped = await readBrowserFiles(evt.dataTransfer && evt.dataTransfer.files);
                if (dropped.length) {
                    addRawFiles(dropped, true);
                }
                if (state.files.length) {
                    const valid = Engine.getTargetFormats(state.files.map(f => f.detected));
                    if (valid.some(v => v.id === targetId)) {
                        runConversion(targetId);
                    }
                }
            });
        });

        mount.querySelectorAll('[data-opt]').forEach(el => {
            const key = el.getAttribute('data-opt');
            const applyOpt = () => {
                if (el.type === 'checkbox') {
                    state.opts[key] = Boolean(el.checked);
                } else if (el.type === 'number' || el.type === 'range' || key === 'maxWidth' || key === 'sampleRate') {
                    state.opts[key] = Number(el.value);
                } else {
                    state.opts[key] = el.value;
                }
            };
            if (el.type === 'range') {
                el.addEventListener('input', () => {
                    state.opts[key] = Number(el.value);
                    const lbl = el.parentElement && el.parentElement.querySelector('strong');
                    if (lbl) lbl.textContent = `${state.opts[key]}%`;
                });
            } else if (el.type === 'text' || el.type === 'number') {
                el.addEventListener('input', applyOpt);
            }
            el.addEventListener('change', applyOpt);
        });

        mount.querySelectorAll('[data-action="reconvert"]').forEach(el => {
            el.addEventListener('click', () => {
                if (state.selectedTarget) runConversion(state.selectedTarget);
            });
        });

        mount.querySelectorAll('[data-action="download-zip"]').forEach(el => {
            el.addEventListener('click', downloadAllResultsAsZip);
        });

        mount.querySelectorAll('[data-preview]').forEach(el => {
            el.addEventListener('click', () => {
                const id = el.getAttribute('data-preview');
                const found = state.results.find(r => r.id === id);
                if (found) {
                    found.expanded = !found.expanded;
                    render();
                }
            });
        });

        mount.querySelectorAll('[data-copy]').forEach(el => {
            el.addEventListener('click', async () => {
                const id = el.getAttribute('data-copy');
                const found = state.results.find(r => r.id === id);
                if (!found || !found.outBytes) return;
                try {
                    await navigator.clipboard.writeText(Engine.decodeText(found.outBytes, 'utf-8'));
                    el.textContent = T.copiedBtn;
                    setTimeout(() => { el.textContent = T.copyBtn; }, 1600);
                } catch (_) { /* ignore clipboard permission denial */ }
            });
        });

        mount.querySelectorAll('[data-action="zip-download-all"]').forEach(el => {
            el.addEventListener('click', () => {
                if (!state.zipInspector) return;
                state.zipInspector.entries.forEach((entry, idx) => {
                    setTimeout(() => {
                        const a = document.createElement('a');
                        a.href = entry.url;
                        a.download = entry.name.split('/').pop() || 'file';
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                    }, idx * 140);
                });
            });
        });

        mount.querySelectorAll('[data-zip-send]').forEach(el => {
            el.addEventListener('click', () => {
                const id = el.getAttribute('data-zip-send');
                const entry = state.zipInspector && state.zipInspector.entries.find(e => e.id === id);
                if (!entry) return;
                addRawFiles([{ name: entry.name.split('/').pop() || entry.name, bytes: entry.data, mime: entry.detected.mime }], true);
            });
        });

        if (input) {
            input.addEventListener('change', async () => {
                const items = await readBrowserFiles(input.files);
                if (items.length) addRawFiles(items, false);
                input.value = '';
            });
        }

        if (stage) {
            stage.addEventListener('dragenter', evt => {
                evt.preventDefault();
                stage.classList.add('is-dragging');
            });
            stage.addEventListener('dragover', evt => {
                evt.preventDefault();
                stage.classList.add('is-dragging');
            });
            stage.addEventListener('dragleave', evt => {
                if (evt.relatedTarget && stage.contains(evt.relatedTarget)) return;
                stage.classList.remove('is-dragging');
            });
            stage.addEventListener('drop', async evt => {
                evt.preventDefault();
                stage.classList.remove('is-dragging');
                state.isDraggingStage = false;
                const items = await readBrowserFiles(evt.dataTransfer && evt.dataTransfer.files);
                if (items.length) addRawFiles(items, false);
            });
        }
    }

    window.addEventListener('paste', async evt => {
        const dt = evt.clipboardData;
        if (!dt) return;
        const files = [];
        if (dt.files && dt.files.length) {
            for (const f of Array.from(dt.files)) {
                const ab = await f.arrayBuffer();
                const ext = f.type && f.type.includes('png') ? 'png' : 'bin';
                const stamp = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
                files.push({
                    name: f.name && f.name !== 'image.png' ? f.name : `clipboard-${stamp}.${ext}`,
                    bytes: new Uint8Array(ab),
                    mime: f.type || ''
                });
            }
        }
        if (files.length) addRawFiles(files, false);
    });

    window.addEventListener('pagehide', () => {
        for (const url of state.objectUrls) URL.revokeObjectURL(url);
        state.objectUrls.clear();
    });

    render();
}());
