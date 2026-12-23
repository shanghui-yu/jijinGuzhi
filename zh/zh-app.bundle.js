;(function(){if(typeof window!=='undefined'){window.__ZH_WORKSPACE_TEMPLATE__="\n    <!-- Body: Overview + Workspace -->\n    <div class=\"app-body\" :class=\"{ 'has-holdings': holdings.length > 0 }\">\n        <!-- P1-2 PWA 桌面安装引导条（仅第 2 次访问或刚录完持仓出现一次，关闭后 30 天内不再弹） -->\n        <section class=\"pwa-install-banner\" id=\"pwa-install-banner\" v-if=\"pwaPromptVisible\" aria-label=\"添加到桌面引导\">\n            <div class=\"pwa-install-copy\">\n                <svg class=\"ui-icon\" width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" aria-hidden=\"true\"><rect x=\"5\" y=\"2\" width=\"14\" height=\"20\" rx=\"2\"/><path d=\"M12 8v6m0 0-2.5-2.5M12 14l2.5-2.5\"/><\/svg>\n                <div>\n                    <strong>添加到桌面 · 下次一点直达今日估值与晚间对账<\/strong>\n                    <span v-if=\"pwaPromptMode === 'ios'\">点 Safari 底部「分享」→「添加到主屏幕」，即可像独立应用一样打开（并支持交易日提醒）。<\/span>\n                    <span v-else>免应用商店、不占内存，全屏直开本机持仓账本。<\/span>\n                <\/div>\n            <\/div>\n            <div class=\"pwa-install-actions\">\n                <button type=\"button\" class=\"btn btn-primary btn-sm\" v-if=\"pwaPromptMode === 'native'\" @click=\"triggerPwaInstall\">添加到桌面<\/button>\n                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"dismissPwaPrompt\">暂不需要（30 天内不再提示）<\/button>\n            <\/div>\n        <\/section>\n\n        <!-- Benchmark ticker: 大盘基准对照 -->\n        <div class=\"index-bar\" aria-label=\"大盘基准对照\">\n            <div class=\"index-chip portfolio\" v-if=\"holdings.length > 0\">\n                <span class=\"ix-name\">{{ summary.isWatchlistOnly ? '我的自选' : '我的组合' }}<\/span>\n                <span class=\"ix-chg\" :class=\"insights.count > 0 ? profitClass(summary.displayDailyReturn) : ''\">{{ insights.count > 0 ? formatSignedPercent(summary.displayDailyReturn) : '--' }}<\/span>\n            <\/div>\n            <div class=\"index-chip\" v-for=\"ix in indexQuotes\" :key=\"ix.secid\" :data-ix-name=\"ix.name\">\n                <span class=\"ix-name\">{{ ix.name }}<\/span>\n                <span class=\"ix-price\">{{ ix.hasData ? formatIndexValue(ix.price) : '--' }}<\/span>\n                <span class=\"ix-chg\" :class=\"profitClass(ix.changePercent)\">{{ ix.hasData ? formatSignedPercent(ix.changePercent) : '-' }}<\/span>\n            <\/div>\n            <div class=\"index-chip index-turnover\" v-if=\"marketTurnover\" :title=\"marketTurnover.tooltip\">\n                <span class=\"ix-name\">两市成交<\/span>\n                <span class=\"ix-price\">{{ marketTurnover.totalText }}<\/span>\n                <span class=\"ix-chg ix-vol-diff\" v-if=\"marketTurnover.hasComparison\" :class=\"profitClass(marketTurnover.diffYuan)\">\n                    <span class=\"ix-vol-tag\">{{ marketTurnover.compareLabel }}<\/span>{{ marketTurnover.diffText }}<span class=\"ix-vol-pct\" v-if=\"marketTurnover.diffPctText\"> ({{ marketTurnover.diffPctText }})<\/span>\n                <\/span>\n            <\/div>\n            <div class=\"index-vs\" v-if=\"vsBenchmark !== null\" :class=\"vsBenchmark > 0 ? 'is-up' : (vsBenchmark < 0 ? 'is-down' : '')\" :title=\"'组合今日收益率 − 沪深300涨跌'\">\n                <span class=\"ix-name\">较沪深300<\/span>\n                <span class=\"ix-chg\" :class=\"profitClass(vsBenchmark)\">{{ (vsBenchmark > 0 ? '跑赢 ' : vsBenchmark < 0 ? '跑输 ' : '持平 ') + formatSignedPercent(vsBenchmark) }}<\/span>\n            <\/div>\n            <span class=\"index-cache-badge\" v-if=\"indexCacheBanner\" :title=\"'上游行情超时或波动时自动启用最近缓存兜底'\">{{ indexCacheBanner }}<\/span>\n            <span class=\"index-note\" v-if=\"indexError\">{{ indexError }}<\/span>\n        <\/div>\n\n        <!-- 多基金重仓股穿透与重叠度对比台（默认折叠） -->\n        <section class=\"overlap-panel\" :class=\"{ collapsed: !overlapExpanded }\" id=\"fund-overlap\" v-show=\"activeWorkspaceTab === 'overlap'\" aria-labelledby=\"overlap-title\">\n            <div class=\"overlap-header\">\n                <div class=\"overlap-title\">\n                    <h2 id=\"overlap-title\">多基金重仓股穿透与重叠度对比 <span class=\"overlap-count-pill\" v-if=\"overlapItems.length\">已选 {{ overlapItems.length }}/6<\/span><\/h2>\n                    <span class=\"overlap-note\" v-if=\"overlapExpanded\">输入任意 2–6 只公募基金代码（不限热门榜单），自动算透隐形重复持仓与单股集中度。<\/span>\n                <\/div>\n                <div class=\"overlap-compact-bar-actions\">\n                    <button type=\"button\" v-for=\"preset in OVERLAP_PRESETS\" :key=\"'compact-' + preset.id\" class=\"overlap-preset-btn\" v-if=\"!overlapExpanded\" @click=\"applyOverlapPreset(preset)\">{{ preset.label }}<\/button>\n                    <template v-if=\"overlapExpanded && overlapItems.length\">\n                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"refreshOverlapData\" :disabled=\"overlapLoading\">{{ overlapLoading ? '穿透计算中…' : '刷新重仓/行情' }}<\/button>\n                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" v-if=\"!overlapReport.summary.isEqualWeighted\" @click=\"resetOverlapEqualWeights\">恢复等权<\/button>\n                        <button type=\"button\" class=\"btn btn-danger btn-sm\" @click=\"clearOverlapFunds\">清空对比<\/button>\n                    <\/template>\n                    <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"overlapExpanded = !overlapExpanded\" :aria-expanded=\"overlapExpanded\">{{ overlapExpanded ? '收起 ▴' : '展开对比台 ▾' }}<\/button>\n                <\/div>\n            <\/div>\n            <template v-if=\"overlapExpanded\">\n                <div class=\"overlap-controls\">\n                    <div class=\"overlap-input-row\">\n                        <input type=\"text\" v-model=\"overlapCodeInput\" @keydown.enter=\"addOverlapFromInput\" class=\"overlap-code-input\" maxlength=\"20\" placeholder=\"输入 6 位基金代码（如 005827）或榜单基金简称，回车加入（最多 6 只）\" aria-label=\"输入待对比基金代码\">\n                        <button type=\"button\" class=\"btn btn-primary\" @click=\"addOverlapFromInput\" :disabled=\"overlapItems.length >= 6\">+ 加入对比<\/button>\n                    <\/div>\n                    <div class=\"overlap-presets\">\n                        <span class=\"screener-group-label\" style=\"min-width:auto\">一键体验<\/span>\n                        <button type=\"button\" v-for=\"preset in OVERLAP_PRESETS\" :key=\"preset.id\" class=\"overlap-preset-btn\" @click=\"applyOverlapPreset(preset)\">{{ preset.label }}<\/button>\n                        <button type=\"button\" class=\"overlap-preset-btn\" v-if=\"holdings.length >= 2\" @click=\"importHoldingsToOverlap\">导入我的持仓（前 {{ Math.min(6, holdings.length) }} 只）<\/button>\n                    <\/div>\n                <\/div>\n                <div class=\"overlap-body\">\n                    <div class=\"overlap-empty-guide\" v-if=\"overlapItems.length === 0\">\n                        <strong>买了好几只不同名字的基金，可能都在买同一批股票<\/strong>\n                        <p>在基金筛选榜点击「+ 对比」、输入任意 6 位基金代码，或直接点击上方「一键体验」组合，即可纯前端实时透视重仓重合率与组合隐形单股总仓位。<\/p>\n                    <\/div>\n                    <template v-else>\n                    <div class=\"overlap-fund-grid\">\n                        <article class=\"overlap-fund-card\" :class=\"{ limited: f.isFeederLimited }\" v-for=\"f in overlapReport.funds\" :key=\"f.code\">\n                            <div class=\"overlap-fund-top\">\n                                <div class=\"overlap-fund-name\">\n                                    <button type=\"button\" @click=\"openFundByCode(f.code)\" :title=\"'打开详情：' + f.name\">{{ f.name }}<\/button>\n                                    <div class=\"overlap-fund-sub\">\n                                        <span>{{ f.code }}<\/span>\n                                        <span v-if=\"f.disclosureDate\">季报 {{ f.disclosureDate }}<\/span>\n                                        <span v-if=\"f.disclosedWeight > 0\">前十占 {{ f.disclosedWeight.toFixed(1) }}%<\/span>\n                                    <\/div>\n                                <\/div>\n                                <button type=\"button\" class=\"overlap-remove-btn\" @click=\"removeOverlapFund(f.code)\" :aria-label=\"'从对比移除 ' + f.code\">×<\/button>\n                            <\/div>\n                            <div class=\"overlap-fund-stats\">\n                                <span>{{ f.isEstimate ? '盘中估值' : '最新净值' }}：<strong>{{ f.nav ? formatNAV(f.nav) : '—' }}<\/strong><\/span>\n                                <span :class=\"profitClass(f.percent)\">{{ f.percent !== null ? formatSignedPercent(f.percent) : '—' }}<\/span>\n                            <\/div>\n                            <label class=\"overlap-amount-row\">\n                                <span>投入(元)<\/span>\n                                <input type=\"number\" min=\"0\" step=\"100\" class=\"overlap-amount-input\" :value=\"overlapAmountValue(f.code)\" @input=\"updateOverlapAmount(f.code, $event.target.value)\" placeholder=\"选填，默认等权\" :aria-label=\"f.code + '投入金额'\">\n                                <span class=\"overlap-weight-badge\">占比 {{ f.weightPct.toFixed(1) }}%<\/span>\n                            <\/label>\n                            <div class=\"overlap-feeder-note\" v-if=\"f.isFeederLimited\">\n                                ETF 联接基金（跟踪 {{ f.linkedETF }}），季报仅直接披露少量股票（{{ f.disclosedWeight.toFixed(2) }}%），未穿透目标 ETF 底层。\n                            <\/div>\n                            <div class=\"overlap-feeder-note\" v-else-if=\"overlapErrors[f.code]\">\n                                {{ overlapErrors[f.code] }}\n                            <\/div>\n                            <div class=\"overlap-feeder-note\" v-else-if=\"overlapLoading && !f.hasDisclosure\">\n                                正在拉取季报前十大重仓股…\n                            <\/div>\n                        <\/article>\n                    <\/div>\n\n                    <p class=\"detail-note\" v-if=\"overlapItems.length === 1\">再加入至少 1 只基金，即可计算多基金重仓交叉重合度与隐形单股仓位。<\/p>\n\n                    <template v-else>\n                        <div class=\"overlap-verdict\">\n                            <div class=\"overlap-verdict-top\">\n                                <span style=\"font:700 13.5px var(--cjk);color:var(--text)\">组合重仓穿透体检结论<\/span>\n                                <span class=\"overlap-level-badge\" :class=\"overlapVerdictClass\">{{ overlapReport.summary.concentrationLevel }} · {{ overlapReport.summary.isEqualWeighted ? '当前按等权测算' : '当前按输入金额加权' }}<\/span>\n                            <\/div>\n                            <div class=\"overlap-headline\">{{ overlapReport.summary.headline }}<\/div>\n                            <div class=\"overlap-kpis\">\n                                <div class=\"overlap-kpi\">\n                                    <span>重复交叉重仓股<\/span>\n                                    <strong>{{ overlapReport.summary.overlappedStockCount }} 只<\/strong>\n                                    <small>共涉及 {{ overlapReport.summary.uniqueStockCount }} 只去重个股<\/small>\n                                <\/div>\n                                <div class=\"overlap-kpi\">\n                                    <span>第一大隐形重仓<\/span>\n                                    <strong>{{ overlapReport.summary.top1Stock ? overlapReport.summary.top1Stock.name : '—' }}<\/strong>\n                                    <small>{{ overlapReport.summary.top1Stock ? '占组合 ' + overlapReport.summary.top1Stock.totalPortfolioWeight.toFixed(2) + '%（' + overlapReport.summary.top1Stock.fundCount + ' 只持有）' : '等待重仓数据' }}<\/small>\n                                <\/div>\n                                <div class=\"overlap-kpi\">\n                                    <span>最高两两仓位重合<\/span>\n                                    <strong>{{ overlapReport.summary.maxPair && !overlapReport.summary.maxPair.limited ? overlapReport.summary.maxPair.weightOverlapPct.toFixed(2) + '%' : '—' }}<\/strong>\n                                    <small>{{ overlapReport.summary.maxPair && !overlapReport.summary.maxPair.limited ? '重合 ' + overlapReport.summary.maxPair.sharedCount + ' 只重仓股' : '含联接或暂缺数据' }}<\/small>\n                                <\/div>\n                                <div class=\"overlap-kpi\">\n                                    <span>前十大穿透合计<\/span>\n                                    <strong>{{ overlapReport.summary.top10PenetrationTotal.toFixed(2) }}%<\/strong>\n                                    <small>已披露穿透总仓位 {{ overlapReport.summary.totalDisclosedCoverage.toFixed(1) }}%<\/small>\n                                <\/div>\n                            <\/div>\n                        <\/div>\n\n                        <div v-if=\"overlapReport.pairs.length\">\n                            <div class=\"overlap-subhead\">\n                                <h3>两两基金重仓重合度<\/h3>\n                                <span>重合仓位 = 共同前十大重仓取较小权重之和<\/span>\n                            <\/div>\n                            <div class=\"overlap-pairs-grid\">\n                                <div class=\"overlap-pair-card\" :class=\"p.level\" v-for=\"p in overlapReport.pairs\" :key=\"p.codeA + '-' + p.codeB\">\n                                    <div class=\"overlap-pair-names\">{{ p.nameA }} × {{ p.nameB }}<\/div>\n                                    <div class=\"overlap-pair-metrics\">\n                                        <strong>{{ p.limited ? '待穿透(含联接)' : formatOverlapLevel(p.level) }}<\/strong>\n                                        <span v-if=\"!p.limited\">重合 {{ p.sharedCount }} 只 · {{ p.weightOverlapPct.toFixed(2) }}%<\/span>\n                                    <\/div>\n                                    <div class=\"overlap-pair-chips\" v-if=\"p.sharedStocks.length\">\n                                        <span class=\"overlap-pair-chip\" v-for=\"st in p.sharedStocks.slice(0, 4)\" :key=\"st.code\">{{ st.name }} ({{ st.weightA.toFixed(1) }}%/{{ st.weightB.toFixed(1) }}%)<\/span>\n                                    <\/div>\n                                    <span class=\"overlap-note\" v-else>{{ p.limited ? '其中含 ETF 联接基金或未披露前十股票，无法直接两两对比' : '前十大重仓股无交集' }}<\/span>\n                                <\/div>\n                            <\/div>\n                        <\/div>\n\n                        <div v-if=\"overlapReport.mergedStocks.length\">\n                            <div class=\"overlap-subhead\">\n                                <h3>合并穿透后重仓股明细（按隐形总仓位降序）<\/h3>\n                                <span>含 {{ overlapReport.overlappedStocks.length }} 只多基金共同持有个股 · 支持 A股/港股/美股 实时行情<\/span>\n                            <\/div>\n                            <div class=\"overlap-table-wrap\">\n                                <table>\n                                    <thead>\n                                        <tr>\n                                            <th>股票名称 / 代码<\/th>\n                                            <th>穿透占组合总仓位<\/th>\n                                            <th>持仓来源拆分<\/th>\n                                            <th class=\"right\">最新涨跌<\/th>\n                                        <\/tr>\n                                    <\/thead>\n                                    <tbody>\n                                        <tr v-for=\"st in overlapReport.mergedStocks.slice(0, 20)\" :key=\"st.key\" class=\"overlap-stock-row\" :class=\"{ shared: st.isOverlapped }\">\n                                            <td>\n                                                <div class=\"overlap-stock-title\">\n                                                    <span>{{ st.name }}<\/span>\n                                                    <span class=\"overlap-shared-badge\" v-if=\"st.isOverlapped\">重合×{{ st.fundCount }}<\/span>\n                                                <\/div>\n                                                <small style=\"color:var(--text-dim);font-family:var(--mono)\">{{ st.code }}<\/small>\n                                            <\/td>\n                                            <td>\n                                                <span class=\"overlap-bar-track\" aria-hidden=\"true\"><i class=\"overlap-bar-fill\" :style=\"{ width: Math.min(100, st.totalPortfolioWeight * 5) + '%' }\"><\/i><\/span>\n                                                <strong style=\"font-family:var(--mono)\">{{ st.totalPortfolioWeight.toFixed(2) }}%<\/strong>\n                                            <\/td>\n                                            <td>\n                                                <div class=\"overlap-holders-list\">\n                                                    <span class=\"overlap-holder-tag\" v-for=\"hd in st.holders\" :key=\"hd.code\">{{ hd.fundName }} {{ hd.stockWeight.toFixed(2) }}%<\/span>\n                                                <\/div>\n                                            <\/td>\n                                            <td class=\"right\" :class=\"overlapStockQuotes[st.txSymbol || st.symbol] ? profitClass(overlapStockQuotes[st.txSymbol || st.symbol].percent) : ''\" style=\"font-family:var(--mono)\">\n                                                <template v-if=\"overlapStockQuotes[st.txSymbol || st.symbol]\">\n                                                    {{ formatSignedPercent(overlapStockQuotes[st.txSymbol || st.symbol].percent) }}\n                                                    <small style=\"display:block;font-size:10px;color:var(--text-dim)\">{{ overlapStockQuotes[st.txSymbol || st.symbol].time.slice(5, 16) }}<\/small>\n                                                <\/template>\n                                                <template v-else>{{ (st.txSymbol || st.symbol) ? '—' : '未覆盖市场' }}<\/template>\n                                            <\/td>\n                                        <\/tr>\n                                    <\/tbody>\n                                <\/table>\n                            <\/div>\n                        <\/div>\n                    <\/template>\n                <\/template>\n            <\/div>\n            <\/template>\n        <\/section>\n\n        <div class=\"workspace-grid\">\n            <main class=\"right-panel\">\n                <!-- Summary Card (104px 四列三行锁基线 + 今日/对账页签 + 静态曲线格) -->\n                <section class=\"summary-card-shell\" v-if=\"holdings.length > 0\" v-show=\"activeWorkspaceTab === 'portfolio'\" aria-label=\"资产概览\">\n                    <div class=\"summary-body-wrap\">\n                        <div class=\"summary-corner-bar\">\n                            <span class=\"coverage-sync-pill\" v-if=\"summaryMode === 'today' && !isPortfolioCoverageComplete\" title=\"估值覆盖中 · 其余持仓同步完成后更新总资产与集中度\">同步 {{ summary.valuedCount }}/{{ holdings.length }}<\/span>\n                            <div class=\"summary-mode-tabs\" role=\"tablist\" aria-label=\"资产概览视图\">\n                                <button type=\"button\" class=\"summary-mode-btn\" :class=\"{ active: summaryMode === 'today' }\" :aria-selected=\"summaryMode === 'today'\" @click=\"summaryMode = 'today'\">今日<\/button>\n                                <button type=\"button\" class=\"summary-mode-btn\" :class=\"{ active: summaryMode === 'reconcile' }\" :aria-selected=\"summaryMode === 'reconcile'\" @click=\"summaryMode = 'reconcile'\">对账<\/button>\n                            <\/div>\n                            <button type=\"button\" class=\"summary-card-cta\" id=\"portfolio-today-card-btn\" @click=\"openTodayCard(summaryMode === 'reconcile' ? 'evening' : 'closing')\">生成今日卡 →<\/button>\n                        <\/div>\n                        <template v-if=\"summaryMode === 'today'\">\n                        <div class=\"summary-grid\">\n                        <div class=\"summary-card summary-primary\">\n                            <div class=\"label\">{{ summary.isWatchlistOnly ? '自选今日均涨' : '今日收益' }}<\/div>\n                            <div class=\"value\" :class=\"isPortfolioCoverageComplete ? profitClass(summary.isWatchlistOnly ? summary.displayDailyReturn : summary.totalDailyProfit) : ''\">{{ isPortfolioCoverageComplete ? (summary.isWatchlistOnly ? formatSignedPercent(summary.displayDailyReturn) : formatSignedMoney(summary.totalDailyProfit)) : '同步中…' }}<\/div>\n                            <div class=\"sub\" :class=\"vsBenchmark !== null ? profitClass(vsBenchmark) : (isPortfolioCoverageComplete ? profitClass(summary.displayDailyReturn) : '')\">{{ vsBenchmark !== null ? ('较沪深300 ' + (vsBenchmark > 0 ? '跑赢 ' : vsBenchmark < 0 ? '跑输 ' : '持平 ') + formatSignedPercent(vsBenchmark)) : (isPortfolioCoverageComplete ? (summary.isWatchlistOnly ? ('已关注 ' + holdings.length + ' 只 · 补录金额看元数盈亏') : (formatSignedPercent(summary.totalDailyReturn) + ' · 覆盖 ' + summary.dailyPricedCount + '/' + summary.positionCount + ' 只')) : ('已估值 ' + summary.valuedCount + ' / ' + holdings.length + ' 只')) }}<\/div>\n                        <\/div>\n                        <div class=\"summary-card summary-cost summary-asset\">\n                            <div class=\"summary-asset-main\">\n                                <div class=\"label\">总资产<\/div>\n                                <div class=\"value\">{{ summary.isWatchlistOnly ? '仅自选' : (isPortfolioCoverageComplete ? formatMoney(summary.totalValue) : '待补齐') }}<\/div>\n                                <div class=\"sub\">{{ summary.isWatchlistOnly ? ('共关注 ' + holdings.length + ' 只基金') : (isPortfolioCoverageComplete ? ('覆盖 ' + summary.pricedCount + '/' + summary.positionCount + ' 只持仓') : ('已估值 ' + summary.valuedCount + '/' + holdings.length + ' 只')) }}<\/div>\n                            <\/div>\n                            <div class=\"summary-asset-chart\" :class=\"{ 'is-clickable': !demoMode }\" @click=\"!demoMode && (pnlCalendarExpanded = !pnlCalendarExpanded)\" :title=\"demoMode ? '' : '点击展开或收起收益月历'\">\n                                <div class=\"summary-spark-box\">\n                                    <svg class=\"spark\" v-if=\"curve\" viewBox=\"0 0 100 30\" preserveAspectRatio=\"none\" aria-hidden=\"true\">\n                                        <path class=\"spark-area\" :d=\"curve.area\"/>\n                                        <path class=\"spark-line\" vector-effect=\"non-scaling-stroke\" :d=\"curve.line\"/>\n                                    <\/svg>\n                                    <div class=\"spark-empty-box\" v-else>累积中<\/div>\n                                <\/div>\n                                <div class=\"summary-dd-text\">\n                                    <span v-if=\"curve && history.length >= 2\" :title=\"'基于累计收益率快照折算 · ' + curve.count + ' 个交易日快照'\">最大回撤 -{{ maxDrawdown.toFixed(2) }}%<\/span>\n                                    <span v-else>{{ summary.isWatchlistOnly ? '收益月历累积中' : '收益曲线累积中' }}<\/span>\n                                <\/div>\n                            <\/div>\n                        <\/div>\n                        <div class=\"summary-card\">\n                            <div class=\"label\">持有收益<\/div>\n                            <div class=\"value\" :class=\"!summary.isWatchlistOnly && isPortfolioCoverageComplete ? profitClass(summary.totalCumProfit) : ''\">{{ summary.isWatchlistOnly ? '—' : (isPortfolioCoverageComplete ? formatSignedMoney(summary.totalCumProfit) : '待补齐') }}<\/div>\n                            <div class=\"sub\" :class=\"!summary.isWatchlistOnly && isPortfolioCoverageComplete ? profitClass(summary.totalCumReturn) : ''\">\n                                <template v-if=\"summary.isWatchlistOnly\">点下方编辑补录金额<\/template>\n                                <template v-else-if=\"isPortfolioCoverageComplete\">\n                                    <span>{{ formatSignedPercent(summary.totalCumReturn) }}<\/span>\n                                    <button type=\"button\" class=\"summary-realized-link\" id=\"open-cleared-ledger-btn\" v-if=\"realizedSummary.count > 0 && !demoMode\" @click=\"openClearedModal\" :title=\"'已落袋 ' + formatSignedMoney(realizedSummary.totalRealizedProfit) + '（' + realizedSummary.count + ' 笔清仓）'\"> · 含落袋 {{ formatSignedMoney(totalCumulativeAllProfit) }}<\/button>\n                                <\/template>\n                                <template v-else>{{ '覆盖 ' + summary.valuedCount + '/' + holdings.length }}<\/template>\n                            <\/div>\n                        <\/div>\n                        <div class=\"summary-card\">\n                            <div class=\"label\">总投入<\/div>\n                            <div class=\"value\">{{ formatMoney(summary.totalCost) }}<\/div>\n                            <div class=\"sub\">{{ summary.isWatchlistOnly ? '0 金额关注模式' : '当前持仓成本' }}<\/div>\n                        <\/div>\n                    <\/div>\n                    <\/template>\n                    <section class=\"evening-reveal-panel\" v-else-if=\"eveningReveal\" aria-label=\"晚间净值揭晓自动对账\">\n                        <div class=\"evening-reveal-bar\">\n                            <div class=\"evening-reveal-main\">\n                                <span class=\"evening-phase-pill\" :class=\"{ reconciled: eveningReveal.phase === 'reconciled' || eveningReveal.phase === 'previous_day' }\">\n                                    <svg v-if=\"eveningReveal.phase === 'reconciled' || eveningReveal.phase === 'previous_day' || eveningReveal.phase === 'evening_waiting'\" class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z\"/><\/svg>\n                                    <svg v-else class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M12 8v4l2.5 2\"/><\/svg>\n                                    <span>{{ eveningReveal.phase === 'reconciled' ? '今晚净值揭晓' : (eveningReveal.phase === 'previous_day' ? '昨日净值对账' : (eveningReveal.phase === 'evening_waiting' ? '等待官方净值' : '20:30 对账预约')) }}<\/span>\n                                <\/span>\n                                <div class=\"evening-reveal-copy\">\n                                    <strong>{{ eveningReveal.headline }}<\/strong>\n                                    <small>{{ eveningReveal.subline }}<\/small>\n                                <\/div>\n                            <\/div>\n                            <div class=\"evening-reveal-actions\">\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"eveningRevealExpanded = !eveningRevealExpanded\">{{ eveningRevealExpanded ? '收起明细' : '展开对账明细' }}<\/button>\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" :disabled=\"isUpdating\" @click=\"refreshAll(false, true)\">刷新净值<\/button>\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"openTodayCard('evening')\">生成今日对账卡<\/button>\n                            <\/div>\n                        <\/div>\n                        <div class=\"evening-reveal-drawer\" v-if=\"eveningRevealExpanded\">\n                            <div class=\"evening-reveal-summary\">\n                                <span>目标日期：<b>{{ eveningReveal.targetDate }}<\/b><\/span>\n                                <span>已公布官方净值：<b>{{ eveningReveal.publishedCount }} / {{ eveningReveal.totalCount }} 只<\/b><\/span>\n                                <span>已留存白天估值：<b>{{ eveningReveal.savedEstimateCount }} / {{ eveningReveal.totalCount }} 只<\/b><\/span>\n                                <span v-if=\"eveningReveal.totalProfitDiffYuan !== null\">实际与估值收益差：<b :class=\"profitClass(eveningReveal.totalProfitDiffYuan)\">{{ formatSignedMoney(eveningReveal.totalProfitDiffYuan) }}<\/b><\/span>\n                            <\/div>\n                            <div class=\"evening-reveal-empty-note\" v-if=\"(eveningReveal.phase === 'daytime_pending' || eveningReveal.phase === 'daytime_armed') && eveningReveal.publishedCount === 0\">\n                                <template v-if=\"eveningReveal.isPostClose || isPostCloseSession\">今日 <b>15:02<\/b> 收盘定格已完成，今晚 <b>20:30<\/b> 起可对账。（当前目标日期 {{ eveningReveal.targetDate }} 尚无官方净值）<\/template>\n                                <template v-else>今日采样将于 <b>15:02<\/b> 收盘定格后生成，今晚 <b>20:30<\/b> 起可对账。（当前目标日期 {{ eveningReveal.targetDate }} 尚无官方净值）<\/template>\n                            <\/div>\n                            <div class=\"evening-reveal-table-wrap\" v-else>\n                                <table class=\"evening-reveal-table\">\n                                    <thead>\n                                        <tr>\n                                            <th>基金名称<\/th>\n                                            <th class=\"right\">白天估值<\/th>\n                                            <th class=\"right\">官方净值<\/th>\n                                            <th class=\"right\">估值偏差<\/th>\n                                            <th class=\"right\">实际 - 估值差额<\/th>\n                                        <\/tr>\n                                    <\/thead>\n                                    <tbody>\n                                        <tr v-for=\"item in eveningReveal.items\" :key=\"'rev-' + item.code\">\n                                            <td>\n                                                <button type=\"button\" class=\"fname\" @click=\"openFundByCode(item.code)\" :title=\"item.name\">{{ shortFundName(item.name) }}<\/button>\n                                                <small style=\"margin-left:4px;color:var(--text-dim);font-family:var(--mono)\">{{ item.code }}<\/small>\n                                            <\/td>\n                                            <td class=\"right\">\n                                                <span :class=\"profitClass(item.estPct)\">{{ item.estPct !== null ? formatSignedPercent(item.estPct) : (item.estNav ? formatNAV(item.estNav) : '未采样') }}<\/span>\n                                                <span class=\"reveal-origin-tag\" v-if=\"item.estOrigin\">{{ item.estOrigin }}<\/span>\n                                            <\/td>\n                                            <td class=\"right\" :class=\"profitClass(item.officialPct)\">{{ item.officialPct !== null ? formatSignedPercent(item.officialPct) : (item.officialNav ? formatNAV(item.officialNav) : '待公布') }}<\/td>\n                                            <td class=\"right\" :class=\"profitClass(item.deviationPct)\">{{ item.deviationPct !== null ? formatSignedPercent(item.deviationPct) : '—' }}<\/td>\n                                            <td class=\"right\" :class=\"profitClass(item.profitDiffYuan)\">{{ item.profitDiffYuan !== null ? formatSignedMoney(item.profitDiffYuan) : '—' }}<\/td>\n                                        <\/tr>\n                                    <\/tbody>\n                                <\/table>\n                            <\/div>\n                            <div class=\"evening-prev-day-box\" v-if=\"eveningReveal.previousDay && eveningReveal.previousDay.publishedCount > 0\">\n                                <div class=\"evening-prev-day-head\">\n                                    <span>昨日对账结果（{{ eveningReveal.previousDay.date }}）<\/span>\n                                    <small>已配对 {{ eveningReveal.previousDay.pairedCount }} / {{ eveningReveal.totalCount }} 只<template v-if=\"eveningReveal.previousDay.avgAbsDeviation !== null\"> · 平均偏差 {{ eveningReveal.previousDay.avgAbsDeviation.toFixed(2) }}%<\/template><\/small>\n                                <\/div>\n                                <div class=\"evening-reveal-table-wrap\">\n                                    <table class=\"evening-reveal-table\">\n                                        <thead>\n                                            <tr>\n                                                <th>基金名称<\/th>\n                                                <th class=\"right\">盘中/定格估值<\/th>\n                                                <th class=\"right\">官方净值<\/th>\n                                                <th class=\"right\">估值偏差<\/th>\n                                            <\/tr>\n                                        <\/thead>\n                                        <tbody>\n                                            <tr v-for=\"prev in eveningReveal.previousDay.items\" :key=\"'prev-' + prev.code\">\n                                                <td :title=\"prev.name\">{{ shortFundName(prev.name) }} <small style=\"color:var(--text-dim);font-family:var(--mono)\">{{ prev.code }}<\/small><\/td>\n                                                <td class=\"right\">{{ prev.estPct !== null ? formatSignedPercent(prev.estPct) : '未采样' }}<\/td>\n                                                <td class=\"right\" :class=\"profitClass(prev.officialPct)\">{{ prev.officialPct !== null ? formatSignedPercent(prev.officialPct) : '—' }}<\/td>\n                                                <td class=\"right\">{{ prev.deviationPct !== null ? formatSignedPercent(prev.deviationPct) : '—' }}<\/td>\n                                            <\/tr>\n                                        <\/tbody>\n                                    <\/table>\n                                <\/div>\n                            <\/div>\n                        <\/div>\n                    <\/section>\n                    <\/div>\n                <\/section>\n                <section class=\"holdings-panel\" :class=\"[{ 'is-empty': holdings.length === 0 }, 'density-' + tableDensity]\" id=\"my-holdings\" v-show=\"activeWorkspaceTab === 'portfolio'\" aria-label=\"持仓明细\">\n                    <div class=\"empty-portfolio-bar\" v-if=\"holdings.length === 0\">\n                        <div class=\"empty-portfolio-copy\">\n                            <strong>我的本机持仓账本<\/strong>\n                            <span>免登录、持仓数据仅存本机浏览器 localStorage · 先一键体验 15 只示例组合，或录入自己的基金<\/span>\n                            <div class=\"empty-realized-note\" v-if=\"realizedSummary.count > 0 && !demoMode\">\n                                <span>历史已清仓 <b>{{ realizedSummary.count }}<\/b> 笔 · 已落袋累计收益 <b :class=\"profitClass(realizedSummary.totalRealizedProfit)\">{{ formatSignedMoney(realizedSummary.totalRealizedProfit) }}<\/b><\/span>\n                                <button type=\"button\" class=\"btn-link-subtle\" @click=\"openClearedModal\">查看清仓账本 →<\/button>\n                            <\/div>\n                        <\/div>\n                        <div class=\"empty-portfolio-actions\">\n                            <button type=\"button\" class=\"btn btn-primary btn-sm\" @click=\"loadDemoHoldings\">一键体验示例组合（15 只各 ¥10）<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"openOcrImport('screenshot')\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"6\" width=\"18\" height=\"14\" rx=\"2\"/><circle cx=\"12\" cy=\"13\" r=\"3.5\"/><path d=\"M8.5 6 10 4h4l1.5 2\"/><\/svg>\n                                <span>截图导入（不上传）<\/span>\n                            <\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"openOcrImport('text')\">批量粘贴代码<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"openCreateForm\">+ 录入基金<\/button>\n                            <button type=\"button\" class=\"btn-link-subtle\" @click=\"switchWorkspaceTab('board')\">查看完整 60 只热门榜 →<\/button>\n                        <\/div>\n                    <\/div>\n                    <template v-else>\n                    <div class=\"table-header\">\n                        <div class=\"table-title-wrap\">\n                            <div class=\"table-title-group\">\n                                <span>持仓明细<\/span>\n                                <small>收益、净值与成本一览<\/small>\n                            <\/div>\n                            <span class=\"count\">{{ filteredMetrics.length }}<\/span>\n                            <span class=\"sync-note\" v-if=\"summary.missingCount > 0\">{{ summary.missingCount }} 只待估值<\/span>\n                            <span class=\"sync-note stale\" v-if=\"staleCount > 0\">{{ staleCount }} 只旧数据<\/span>\n                        <\/div>\n\n                        <div class=\"table-header-actions\">\n                            <div class=\"density-switch\" role=\"group\" aria-label=\"表格行高密度\">\n                                <button type=\"button\" class=\"density-btn\" :class=\"{ active: tableDensity === 'compact' }\" :aria-pressed=\"tableDensity === 'compact'\" @click=\"setTableDensity('compact')\">紧凑<\/button>\n                                <button type=\"button\" class=\"density-btn\" :class=\"{ active: tableDensity === 'comfortable' }\" :aria-pressed=\"tableDensity === 'comfortable'\" @click=\"setTableDensity('comfortable')\">舒适<\/button>\n                            <\/div>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm push-optin-btn\" v-if=\"pushSupported && !demoMode && holdings.length > 0\" :class=\"{ active: pushSubscribed }\" :disabled=\"pushBusy\" @click=\"togglePushSubscription\" title=\"交易日 14:30 估值决策窗与 20:45 对账偏差提醒（不含金额）\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9\"/><path d=\"M13.73 21a2 2 0 0 1-3.46 0\"/><\/svg>\n                                <span>{{ pushSubscribed ? '已开启 14:30/20:45 提醒' : '开启交易日提醒' }}<\/span>\n                            <\/button>\n                            <button type=\"button\" class=\"btn btn-ghost\" @click=\"openOcrImport('text')\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"6\" y=\"5\" width=\"12\" height=\"15\" rx=\"2\"/><path d=\"M9 5V3.5h6V5M9 11h6M9 15h4\"/><\/svg>\n                                <span>批量粘贴<\/span>\n                            <\/button>\n                            <button type=\"button\" class=\"btn btn-ghost\" @click=\"openOcrImport('screenshot')\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"6\" width=\"18\" height=\"14\" rx=\"2\"/><circle cx=\"12\" cy=\"13\" r=\"3.5\"/><path d=\"M8.5 6 10 4h4l1.5 2\"/><\/svg>\n                                <span>截图导入<\/span>\n                            <\/button>\n                            <button type=\"button\" class=\"btn btn-primary btn-add-holding\" @click=\"openCreateForm\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\">\n                                    <path d=\"M12 5v14M5 12h14\"/>\n                                <\/svg>\n                                <span>添加基金<\/span>\n                            <\/button>\n                            <details class=\"more-actions-menu\">\n                                <summary aria-label=\"更多持仓操作\">\n                                    <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"6\" cy=\"12\" r=\"1.3\"/><circle cx=\"12\" cy=\"12\" r=\"1.3\"/><circle cx=\"18\" cy=\"12\" r=\"1.3\"/><\/svg>\n                                    <span>更多<\/span>\n                                <\/summary>\n                                <div class=\"more-actions-popover\">\n                                    <button type=\"button\" class=\"more-action-item\" @click=\"closeClosestDetails($event); openReportCard('closing')\">\n                                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 20h16\"/><rect x=\"6\" y=\"11\" width=\"3\" height=\"6\" rx=\"0.5\"/><rect x=\"10.5\" y=\"7\" width=\"3\" height=\"10\" rx=\"0.5\"/><rect x=\"15\" y=\"9\" width=\"3\" height=\"8\" rx=\"0.5\"/><\/svg>\n                                        <span>{{ isPostCloseSession ? '收盘日报卡' : '盘中快报卡' }}<\/span>\n                                    <\/button>\n                                    <button type=\"button\" class=\"more-action-item\" @click=\"closeClosestDetails($event); openClearedModal()\">\n                                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M5 4h14v16H5z\"/><path d=\"M9 9h6M9 13h6M9 17h4\"/><\/svg>\n                                        <span>已清仓账本（{{ realizedSummary.count }}）<\/span>\n                                    <\/button>\n                                    <button type=\"button\" class=\"more-action-item\" @click=\"closeClosestDetails($event); openWorkspaceDialog('groups')\">\n                                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z\"/><\/svg>\n                                        <span>管理分组<\/span>\n                                    <\/button>\n                                    <button type=\"button\" class=\"more-action-item\" @click=\"closeClosestDetails($event); openSyncModal()\">\n                                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"11\" width=\"18\" height=\"11\" rx=\"2\"/><path d=\"M7 11V7a5 5 0 0 1 10 0v4\"/><\/svg>\n                                        <span>加密同步码（换机恢复）<\/span>\n                                    <\/button>\n                                    <button type=\"button\" class=\"more-action-item\" @click=\"closeClosestDetails($event); openWorkspaceDialog('backup')\">\n                                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M7 16V4m0 0-3 3m3-3 3 3M17 8v12m0 0 3-3m-3 3-3-3\"/><\/svg>\n                                        <span>导入 / 导出<\/span>\n                                    <\/button>\n                                    <button type=\"button\" class=\"more-action-item\" @click=\"closeClosestDetails($event); recalculateHoldings()\" :disabled=\"isUpdating\">\n                                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M20 11a8 8 0 1 0-2.34 5.66M20 4v7h-7\"/><\/svg>\n                                        <span>重算持仓估值<\/span>\n                                    <\/button>\n                                <\/div>\n                            <\/details>\n                        <\/div>\n                    <\/div>\n\n                    <!-- 卡头行 2：四等分归因统计格（常驻四槽锁高，避免异步行情逐格插入引发 CLS） -->\n                    <div class=\"insight-ribbon\">\n                        <div class=\"insight-cell\" title=\"今日基金涨跌数量\">\n                            <span class=\"ins-label\">今日涨跌<\/span>\n                            <span class=\"ins-val\" v-if=\"insights.count > 0\"><b class=\"gain\">{{ insights.gainers }}<\/b> 涨 · <b class=\"loss\">{{ insights.losers }}<\/b> 跌<\/span>\n                            <span class=\"ins-val ins-placeholder\" v-else>同步中<\/span>\n                        <\/div>\n                        <div class=\"insight-cell\" :title=\"insights.best ? ((insights.isWatchlistOnly ? '今日领涨：' : '今日贡献最大：') + insights.best.name) : ''\">\n                            <span class=\"ins-label\">{{ insights.isWatchlistOnly ? '今日领涨' : '贡献最大' }}<\/span>\n                            <span class=\"ins-val\" v-if=\"insights.best\"><span class=\"ins-name\" :class=\"{ 'is-long': shortFundName(insights.best.name).length > 10 }\" :title=\"insights.best.name\">{{ shortFundName(insights.best.name) }}<\/span> <b :class=\"profitClass(insights.isWatchlistOnly ? insights.best.estChangePercent : insights.best.dailyProfit)\">{{ insights.isWatchlistOnly ? formatSignedPercent(insights.best.estChangePercent) : formatSignedMoney(insights.best.dailyProfit) }}<\/b><\/span>\n                            <span class=\"ins-val ins-placeholder\" v-else>--<\/span>\n                        <\/div>\n                        <div class=\"insight-cell\" :title=\"insights.worst ? ((insights.isWatchlistOnly ? '今日领跌：' : '今日拖累最大：') + insights.worst.name) : ''\">\n                            <span class=\"ins-label\">{{ insights.isWatchlistOnly ? '今日领跌' : '拖累最大' }}<\/span>\n                            <span class=\"ins-val\" v-if=\"insights.worst\"><span class=\"ins-name\" :class=\"{ 'is-long': shortFundName(insights.worst.name).length > 10 }\" :title=\"insights.worst.name\">{{ shortFundName(insights.worst.name) }}<\/span> <b :class=\"profitClass(insights.isWatchlistOnly ? insights.worst.estChangePercent : insights.worst.dailyProfit)\">{{ insights.isWatchlistOnly ? formatSignedPercent(insights.worst.estChangePercent) : formatSignedMoney(insights.worst.dailyProfit) }}<\/b><\/span>\n                            <span class=\"ins-val ins-placeholder\" v-else>--<\/span>\n                        <\/div>\n                        <div class=\"insight-cell\" :title=\"insights.top && isPortfolioCoverageComplete ? ('头号持仓：' + insights.top.name) : ''\">\n                            <span class=\"ins-label\">头号持仓<\/span>\n                            <span class=\"ins-val\" v-if=\"insights.top && isPortfolioCoverageComplete\"><span class=\"ins-name\" :class=\"{ 'is-long': shortFundName(insights.top.name).length > 10 }\" :title=\"insights.top.name\">{{ shortFundName(insights.top.name) }}<\/span> <b>{{ insights.topWeight.toFixed(1) }}%<\/b><\/span>\n                            <span class=\"ins-val ins-placeholder\" v-else>--<\/span>\n                        <\/div>\n                    <\/div>\n\n                    <div class=\"fund-toolbar\">\n                        <nav class=\"fund-groups\" aria-label=\"自选分组\">\n                            <button class=\"group-tab\" :class=\"{active: activeGroup === '*'}\" :aria-pressed=\"activeGroup === '*'\" @click=\"activeGroup = '*'\">全部 {{ holdings.length }}<\/button>\n                            <button class=\"group-tab\" :class=\"{active: activeGroup === ''}\" :aria-pressed=\"activeGroup === ''\" @click=\"activeGroup = ''\">未分组<\/button>\n                            <button v-for=\"group in groups\" :key=\"group\" class=\"group-tab\" :class=\"{active: activeGroup === group}\" :aria-pressed=\"activeGroup === group\" @click=\"activeGroup = group\">{{ group }}<\/button>\n                        <\/nav>\n                        <span class=\"fund-toolbar-note\" v-if=\"activeGroup !== '*'\">列表已筛选 · 收益概览仍为全部持仓<\/span>\n                    <\/div>\n                    <div class=\"ocr-post-import-banner\" id=\"ocr-post-import-banner\" v-if=\"ocrPostImportBanner && !demoMode\">\n                        <div class=\"demo-banner-copy\">\n                            <strong>截图导入完成：新增 {{ ocrPostImportBanner.added }} 只{{ ocrPostImportBanner.updated ? (' · 更新 ' + ocrPostImportBanner.updated + ' 只') : '' }}，已保存在本机浏览器<\/strong>\n                            <span>为防止清理缓存导致账本丢失，建议顺手导出一份本地 JSON 备份，或生成可选加密同步码供换机恢复。<\/span>\n                        <\/div>\n                        <div class=\"demo-banner-actions\">\n                            <button type=\"button\" class=\"btn btn-primary btn-sm\" id=\"post-ocr-export-json\" @click=\"exportHoldingsJsonDirect\">导出 JSON 备份<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" id=\"post-ocr-sync-code\" @click=\"openSyncModal(); ocrPostImportBanner = null\">生成加密同步码<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"ocrPostImportBanner = null\">稍后再说<\/button>\n                        <\/div>\n                    <\/div>\n                    <div class=\"demo-holdings-banner\" v-if=\"demoMode && holdings.length > 0\">\n                        <div class=\"demo-banner-copy\">\n                            <strong>当前正在体验 15 只热门基金示例组合（各 ¥10 · 仅内存预览，不覆盖本地数据）<\/strong>\n                            <span>已自动同步重仓穿透与晚间对账视图；录入你的第一只基金即可一键替换示例组合。<\/span>\n                        <\/div>\n                        <div class=\"demo-banner-actions\">\n                            <button type=\"button\" class=\"btn btn-primary btn-sm\" id=\"demo-penetration-btn\" @click=\"openDemoPenetration\">查看重仓穿透<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"openDemoReconcile\">查看晚间对账<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"openCreateForm\">录入我的基金（替换示例）<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"clearDemoHoldings\">退出示例<\/button>\n                        <\/div>\n                    <\/div>\n                    <p v-if=\"workspaceError\" class=\"workspace-warning\" role=\"alert\">{{ workspaceError }}<\/p>\n                    <div class=\"table-scroll\">\n                <table class=\"holdings-table\" v-if=\"filteredMetrics.length > 0\">\n                    <thead>\n                        <tr>\n                            <th>基金名称<\/th>\n                            <th class=\"right\">总投入<\/th>\n                            <th class=\"right\">净值 · 涨跌<\/th>\n                            <th class=\"right\">当前市值<\/th>\n                            <th class=\"right\">今日收益<\/th>\n                            <th class=\"right\">持有收益率<\/th>\n                            <th class=\"actions-cell\">操作<\/th>\n                        <\/tr>\n                    <\/thead>\n                    <tbody>\n                        <tr v-for=\"m in filteredMetrics\" :key=\"m.code\">\n                            <td class=\"fund-name-cell\">\n                                <button class=\"fname\" :class=\"{ 'is-long': shortFundName(m.name).length > 13 }\" :title=\"m.name || m.code\" @click=\"openFundDetails(m.code)\">{{ shortFundName(m.name) }}<\/button>\n                                <div class=\"fmeta-line\">\n                                    <span class=\"fmeta-code\">{{ m.code }}<\/span>\n                                    <template v-if=\"holdingGroup(m.code) && holdingGroup(m.code) !== '未分组'\"><span>·<\/span><span>{{ holdingGroup(m.code) }}<\/span><\/template>\n                                    <template v-if=\"isPortfolioCoverageComplete && holdingWeight(m) > 0\"><span>·<\/span><span>{{ holdingWeight(m).toFixed(1) }}%<\/span><\/template>\n                                    <span>·<\/span>\n                                    <span class=\"fmeta-status is-error\" v-if=\"m.hasError\">无估值<\/span>\n                                    <span class=\"fmeta-status\" v-else :class=\"m.isStale ? 'is-stale' : ''\" :title=\"(m.sourceName ? m.sourceName + ' · ' : '') + (m.modelLabel ? m.modelLabel + ' · ' : '') + '行情 ' + (m.estTime || '未知') + ' · 请求 ' + (m.requestStartedAt ? formatTime(m.requestStartedAt) : '未知') + ' · 抓取 ' + (m.receivedAt ? formatTime(m.receivedAt) : '未知') + ' · 展示 ' + (m.displayedAt ? formatTime(m.displayedAt) : '未知')\">{{ m.refreshFailed ? '刷新失败·旧数据' : (m.isStale ? '估值过期' : (m.isEstimate ? (m.sourceName.includes('穿透') ? m.sourceName : '估算') : '官方')) }}<\/span>\n                                    <span class=\"fmeta-drift\" v-if=\"m.driftSuspected\" title=\"近10日估值残差明显放大，基金经理季中可能已调仓\">· 疑似调仓<\/span>\n                                <\/div>\n                            <\/td>\n                            <td class=\"right\"><template v-if=\"m.hasPosition\">{{ formatMoney(m.costAmount) }}<\/template><span class=\"watchlist-only-tag\" v-else>自选关注<\/span><\/td>\n                            <td class=\"right nav-cell\">\n                                <strong>{{ m.currentNAV ? formatNAV(m.currentNAV) : '-' }}<\/strong>\n                                <span class=\"sub-pct\" :class=\"profitClass(m.estChangePercent)\">{{ m.hasValuation ? formatSignedPercent(m.estChangePercent) : '-' }}<\/span>\n                            <\/td>\n                            <td class=\"right\"><strong>{{ m.hasPosition && m.currentValue ? formatMoney(m.currentValue) : '-' }}<\/strong><\/td>\n                            <td class=\"right\" :class=\"profitClass(m.displayDailyProfit)\">\n                                {{ m.hasPosition && m.currentValue ? formatSignedMoney(m.displayDailyProfit) : '-' }}\n                            <\/td>\n                            <td class=\"right\" :class=\"profitClass(m.cumulativeReturn)\">{{ m.hasPosition && m.currentValue ? formatSignedPercent(m.cumulativeReturn) : '-' }}<\/td>\n                            <td class=\"actions-cell\">\n                                <button class=\"btn btn-ghost btn-sm\" @click=\"startEdit(holdingIndex(m.code))\">编辑<\/button>\n                                <button class=\"btn btn-danger btn-sm\" @click=\"deleteFund(holdingIndex(m.code))\">删除<\/button>\n                            <\/td>\n                        <\/tr>\n                    <\/tbody>\n                <\/table>\n                    <\/div>\n\n                    <!-- Mobile Cards (shown instead of table on small screens) -->\n                    <div class=\"fund-cards\">\n                    <div class=\"fund-card\" v-for=\"m in filteredMetrics\" :key=\"m.code\">\n                        <div class=\"fund-card-header\">\n                            <div class=\"left\">\n                                <div class=\"name\">{{ m.name || '未知基金' }}\n                                    <span class=\"error-tag\" v-if=\"m.hasError\" style=\"font-size:10px;background:var(--gain-soft);color:var(--gain);padding:1px 6px;border-radius:999px;margin-left:4px;\">无估值<\/span>\n                                    <span class=\"source-tag\" v-else :class=\"m.isStale ? 'stale' : (m.isEstimate ? 'estimate' : 'official')\" :title=\"(m.sourceName ? m.sourceName + ' · ' : '') + (m.modelLabel ? m.modelLabel + ' · ' : '') + '行情 ' + (m.estTime || '未知') + ' · 请求 ' + (m.requestStartedAt ? formatTime(m.requestStartedAt) : '未知') + ' · 抓取 ' + (m.receivedAt ? formatTime(m.receivedAt) : '未知') + ' · 展示 ' + (m.displayedAt ? formatTime(m.displayedAt) : '未知')\">{{ m.refreshFailed ? '刷新失败·旧数据' : (m.isStale ? '估值过期' : (m.isEstimate ? (m.sourceName.includes('穿透') ? m.sourceName : '估算') : '官方')) }}<\/span>\n                                    <span class=\"drift-tag\" v-if=\"m.driftSuspected\" title=\"近10日估值残差明显放大，基金经理季中可能已调仓\">疑似调仓<\/span>\n                                <\/div>\n                                <div class=\"code\">{{ m.code }}<\/div>\n                                <div class=\"quote-time\" v-if=\"m.estTime\">{{ m.sourceName }} · {{ m.estTime }}<\/div>\n                                <div class=\"weight-bar\" v-if=\"isPortfolioCoverageComplete && holdingWeight(m) > 0\">\n                                    <span class=\"weight-track\"><span class=\"weight-fill\" :style=\"{ width: Math.min(holdingWeight(m), 100) + '%' }\"><\/span><\/span>\n                                    <span class=\"weight-pct\">占组合 {{ holdingWeight(m).toFixed(1) }}%<\/span>\n                                <\/div>\n                            <\/div>\n                            <div class=\"right\">\n                                <div class=\"nav\">{{ m.currentNAV ? formatNAV(m.currentNAV) : '-' }}<\/div>\n                                <div class=\"change\" :class=\"profitClass(m.estChangePercent)\">{{ m.hasValuation ? formatSignedPercent(m.estChangePercent) : '-' }}<\/div>\n                            <\/div>\n                        <\/div>\n                        <div class=\"fund-card-grid\">\n                            <div class=\"fund-card-stat\">\n                                <div class=\"label\">当前市值<\/div>\n                                <div class=\"val\">{{ m.hasPosition && m.currentValue ? formatMoney(m.currentValue) : '-' }}<\/div>\n                            <\/div>\n                            <div class=\"fund-card-stat\">\n                                <div class=\"label\">总投入<\/div>\n                                <div class=\"val\">{{ m.hasPosition ? formatMoney(m.costAmount) : '-' }}<\/div>\n                            <\/div>\n                            <div class=\"fund-card-stat\">\n                                <div class=\"label\">今日收益<\/div>\n                                <div class=\"val\" :class=\"[profitClass(m.displayDailyProfit), m.displayDailyProfit > 0 ? 'gain-glow' : m.displayDailyProfit < 0 ? 'loss-glow' : '']\">{{ m.hasPosition && m.currentValue ? formatSignedMoney(m.displayDailyProfit) : '-' }}<\/div>\n                                <div class=\"quote-time\" v-if=\"m.sourceName === '基金速查' && m.displayDailyProfit !== null\">{{ m.isStale ? '延迟估算' : '盘中估算' }} · {{ m.estTime.slice(11, 16) }}<\/div>\n                            <\/div>\n                            <div class=\"fund-card-stat\">\n                                <div class=\"label\">持有收益<\/div>\n                                <div class=\"val\" :class=\"[profitClass(m.cumulativeProfit), m.cumulativeProfit > 0 ? 'gain-glow' : m.cumulativeProfit < 0 ? 'loss-glow' : '']\">{{ m.hasPosition && m.currentValue ? formatSignedMoney(m.cumulativeProfit) : '-' }}<\/div>\n                            <\/div>\n                        <\/div>\n                        <div class=\"fund-card-actions\">\n                            <button class=\"btn btn-ghost btn-sm\" @click=\"openFundDetails(m.code)\">详情 / 分组<\/button>\n                            <button class=\"btn btn-ghost btn-sm\" @click=\"startEdit(holdingIndex(m.code))\">编辑<\/button>\n                            <button class=\"btn btn-danger btn-sm\" @click=\"deleteFund(holdingIndex(m.code))\">删除<\/button>\n                        <\/div>\n                    <\/div>\n                    <\/div>\n                    <div class=\"yesterday-recap-strip\" id=\"yesterday-recap-strip\" v-if=\"showYesterdayRecapStrip\">\n                        <div class=\"yesterday-recap-copy\">\n                            <span class=\"yesterday-recap-tag\">昨日对账<\/span>\n                            <span>{{ eveningReveal.previousDay.date }} 已配对 <b>{{ eveningReveal.previousDay.pairedCount }}/{{ eveningReveal.totalCount }} 只<\/b><template v-if=\"eveningReveal.previousDay.avgAbsDeviation !== null\"> · 平均估值偏差 <b>{{ eveningReveal.previousDay.avgAbsDeviation.toFixed(2) }}%<\/b><\/template><\/span>\n                        <\/div>\n                        <div class=\"yesterday-recap-actions\">\n                            <button type=\"button\" class=\"btn-link-subtle\" @click=\"openYesterdayRecap\">查看昨日明细 →<\/button>\n                            <button type=\"button\" class=\"yesterday-recap-close\" @click=\"dismissYesterdayRecap\" aria-label=\"今日隐藏昨日对账提示\">×<\/button>\n                        <\/div>\n                    <\/div>\n                    <div class=\"retention-nudge-bar\" id=\"retention-nudge-bar\" v-if=\"activeRetentionNudge\">\n                        <template v-if=\"activeRetentionNudge === 'backup'\">\n                            <div class=\"retention-nudge-copy\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"5\" y=\"11\" width=\"14\" height=\"9\" rx=\"2\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3\"/><\/svg>\n                                <span>已在本机记录 <b>{{ holdings.length }}<\/b> 只基金 · 清理浏览器缓存可能丢失，建议 5 秒生成跨设备加密同步码或导出 JSON 备份。<\/span>\n                            <\/div>\n                            <div class=\"retention-nudge-actions\">\n                                <button type=\"button\" class=\"btn btn-primary btn-sm\" @click=\"openSyncModal()\">生成加密同步码<\/button>\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"exportHoldingsJsonDirect\">导出 JSON<\/button>\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"dismissBackupHint\">暂不提示<\/button>\n                            <\/div>\n                        <\/template>\n                        <template v-else-if=\"activeRetentionNudge === 'bookmark'\">\n                            <div class=\"retention-nudge-copy\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 4h12v16l-6-4-6 4V4Z\"/><\/svg>\n                                <span>常看持仓？按 <kbd class=\"kbd-key\">{{ bookmarkShortcutLabel }}<\/kbd> 收藏本页，明天 <b>14:30<\/b> 估值窗与 <b>20:30<\/b> 净值揭晓一点直达。<\/span>\n                            <\/div>\n                            <div class=\"retention-nudge-actions\">\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"dismissBookmarkHint\">已收藏<\/button>\n                            <\/div>\n                        <\/template>\n                    <\/div>\n                    <\/template>\n                <\/section>\n\n                <section class=\"calm-entry-banner alert\" id=\"calm-room\" v-if=\"calmBanner.active\" v-show=\"activeWorkspaceTab === 'portfolio'\" aria-label=\"回撤静坐室入口\">\n                    <div class=\"calm-banner-copy\">\n                        <span class=\"calm-banner-icon\" aria-hidden=\"true\">\n                            <svg class=\"ui-icon ui-icon-18\" viewBox=\"0 0 24 24\"><path d=\"M12 4c2.2 2.8 3.2 5.4 3.2 8 0 2.5-1.4 4.5-3.2 5.5-1.8-1-3.2-3-3.2-5.5 0-2.6 1-5.2 3.2-8Z\"/><path d=\"M8.8 14.5C6.2 14.2 4 12.6 3 10c2.6-.2 4.8.8 6.2 2.4\"/><path d=\"M15.2 14.5c2.6-.3 4.8-1.9 5.8-4.5-2.6-.2-4.8.8-6.2 2.4\"/><path d=\"M5 19h14\"/><\/svg>\n                        <\/span>\n                        <div class=\"calm-banner-text\">\n                            <strong>{{ calmBannerShortReason }} · 先别急着割肉，进静坐室坐满 60 秒再决定<\/strong>\n                            <small>静室代号「{{ zenProfile.alias }}」<template v-if=\"meditationOtherLiveCount > 0\"> · {{ meditationOtherLiveCount }} 位在线<\/template><\/small>\n                        <\/div>\n                    <\/div>\n                    <div class=\"calm-banner-actions\">\n                        <a class=\"btn btn-primary\" :href=\"calmRoomUrl(calmBanner.focusCode, calmBanner.dropPct)\" style=\"text-decoration:none\">进入 3D 静坐室<\/a>\n                    <\/div>\n                <\/section>\n\n                <!-- 收益月历（默认紧凑单行，零 CLS，点击展开月度红绿账本） -->\n                <section class=\"pnl-calendar-section\" id=\"pnl-calendar\" v-if=\"holdings.length > 0 && !demoMode\" v-show=\"activeWorkspaceTab === 'portfolio'\" aria-label=\"收益月历\">\n                    <div class=\"pnl-calendar-compact-bar\">\n                        <div class=\"pnl-calendar-compact-left\">\n                            <h2 class=\"pnl-calendar-title\">\n                                <svg class=\"ui-icon ui-icon-18\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M8 3v4M16 3v4M3 10h18\"/><\/svg>\n                                <span>收益月历<\/span>\n                            <\/h2>\n                            <span class=\"pnl-cal-month-pill\">{{ monthlyCalendar.label }}<\/span>\n                            <span class=\"pnl-cal-summary-text\">\n                                本月记录 <b>{{ monthlyCalendar.recordedDays }}<\/b> 天\n                                <template v-if=\"monthlyCalendar.recordedDays > 0\">\n                                    · <b class=\"gain\">{{ monthlyCalendar.upDays }} 涨<\/b> / <b class=\"loss\">{{ monthlyCalendar.downDays }} 跌<\/b>\n                                    <template v-if=\"monthlyCalendar.hasProfitSum\"> · 累计 <b :class=\"profitClass(monthlyCalendar.monthProfitSum)\">{{ formatSignedMoney(monthlyCalendar.monthProfitSum) }}<\/b><\/template>\n                                <\/template>\n                            <\/span>\n                        <\/div>\n                        <div class=\"pnl-calendar-compact-actions\">\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"pnlCalendarExpanded = !pnlCalendarExpanded\" :aria-expanded=\"pnlCalendarExpanded\">{{ pnlCalendarExpanded ? '收起月历 ▴' : '展开月历 ▾' }}<\/button>\n                        <\/div>\n                    <\/div>\n                    <div class=\"pnl-calendar-body\" v-if=\"pnlCalendarExpanded\">\n                        <div class=\"pnl-cal-toolbar\">\n                            <div class=\"pnl-cal-nav\">\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"shiftPnlCalendarMonth(-1)\" aria-label=\"上个月\">‹ 上月<\/button>\n                                <strong>{{ monthlyCalendar.label }}<\/strong>\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" :disabled=\"!monthlyCalendar.canNextMonth\" @click=\"shiftPnlCalendarMonth(1)\" aria-label=\"下个月\">下月 ›<\/button>\n                            <\/div>\n                            <span class=\"pnl-cal-legend\">\n                                <span><i class=\"cal-dot gain\"><\/i> 红涨<\/span>\n                                <span><i class=\"cal-dot loss\"><\/i> 绿跌<\/span>\n                            <\/span>\n                        <\/div>\n                        <div class=\"pnl-cal-weekdays\" aria-hidden=\"true\">\n                            <span>一<\/span><span>二<\/span><span>三<\/span><span>四<\/span><span>五<\/span><span class=\"is-weekend\">六<\/span><span class=\"is-weekend\">日<\/span>\n                        <\/div>\n                        <div class=\"pnl-cal-grid\">\n                            <div v-for=\"cell in monthlyCalendar.cells\" :key=\"cell.date\" class=\"pnl-cal-cell\"\n                                 :class=\"[cell.trendClass, { 'is-out': !cell.inMonth, 'is-weekend': cell.isWeekend, 'is-today': cell.isToday, 'has-data': cell.hasData }]\"\n                                 :title=\"cell.hasData ? (cell.date + ' · 日涨跌 ' + (cell.dailyReturn !== null ? formatSignedPercent(cell.dailyReturn) : '—') + (cell.dailyProfit !== null ? (' · 盈亏 ' + formatSignedMoney(cell.dailyProfit)) : '')) : (cell.inMonth ? cell.date : '')\">\n                                <span class=\"cal-day-num\">{{ cell.day }}<\/span>\n                                <span class=\"cal-day-val\" v-if=\"cell.hasData\">{{ cell.dailyReturn !== null ? formatSignedPercent(cell.dailyReturn) : formatSignedMoney(cell.dailyProfit) }}<\/span>\n                            <\/div>\n                        <\/div>\n                        <p class=\"pnl-cal-footnote\" v-if=\"monthlyCalendar.recordedDays <= 1\">每天打开本页会自动记录当日净值快照（仅存本机浏览器），持续使用即可自动累积红绿收益月历。<\/p>\n                    <\/div>\n                <\/section>\n\n                <!-- 定投 108 挑战（默认单行紧凑进度条 <= 80px） -->\n                <section class=\"dca108-section\" id=\"dca-108\" v-show=\"activeWorkspaceTab === 'portfolio'\" aria-label=\"定投 108 挑战\">\n                    <div class=\"dca108-compact-bar\">\n                        <div class=\"dca108-compact-left\">\n                            <h2 class=\"dca108-compact-title\">\n                                <svg class=\"ui-icon ui-icon-18\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"7.5\" stroke-dasharray=\"2 3.2\"/><circle cx=\"12\" cy=\"4.5\" r=\"1.5\"/><\/svg>\n                                <span>定投 108 挑战<\/span>\n                            <\/h2>\n                            <span class=\"dca108-count-pill\">{{ dca108Stats.currentCycleBeads }}/108<\/span>\n                            <div class=\"dca108-progress-track\" aria-hidden=\"true\">\n                                <span class=\"dca108-progress-fill\" :style=\"{ width: Math.min(100, (dca108Stats.currentCycleBeads / 108) * 100) + '%' }\"><\/span>\n                            <\/div>\n                            <span class=\"dca108-compact-sub\">{{ dca108Stats.milestoneLabel }}<\/span>\n                        <\/div>\n                        <div class=\"dca108-compact-actions\">\n                            <button type=\"button\" class=\"btn btn-primary btn-sm\" @click=\"submitDca108Checkin\">点亮第 {{ dca108Stats.nextBeadInCycle }} 颗<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"dca108Expanded = !dca108Expanded\" :aria-expanded=\"dca108Expanded\">{{ dca108Expanded ? '收起 ▴' : '展开 ▾' }}<\/button>\n                        <\/div>\n                    <\/div>\n                    <div class=\"dca108-expanded-body\" v-if=\"dca108Expanded\">\n                        <div class=\"dca108-head\">\n                            <p>每定投一期点亮一颗念珠，108 期圆满成一圈（第 {{ dca108Stats.currentCycle }} 圈）。<\/p>\n                            <div style=\"display:flex;align-items:center;gap:10px;flex-wrap:wrap\">\n                                <label class=\"workspace-check\" style=\"margin:0\"><input type=\"checkbox\" :checked=\"dca108State.soundEnabled\" @change=\"toggleDca108Sound($event.target.checked)\"> 拨珠轻音<\/label>\n                                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"openReportCard('dca108')\">生成 108 念珠卡<\/button>\n                            <\/div>\n                        <\/div>\n                        <div class=\"dca108-layout\">\n                            <div class=\"mala-wrap\">\n                                <svg class=\"mala-svg\" viewBox=\"0 0 320 320\" aria-label=\"108 颗定投念珠圆环\">\n                                    <circle cx=\"160\" cy=\"160\" r=\"132\" fill=\"none\" stroke=\"#dce5dc\" stroke-width=\"1\"><\/circle>\n                                    <circle v-for=\"bead in dca108BeadCoords\" :key=\"'bead-' + bead.index\"\n                                            :cx=\"bead.x\" :cy=\"bead.y\"\n                                            :r=\"bead.isQuarter ? 4.4 : 2.9\"\n                                            class=\"mala-bead\"\n                                            :class=\"{ lit: bead.index <= dca108Stats.currentCycleBeads, quarter: bead.isQuarter, next: bead.index === dca108Stats.nextBeadInCycle && !dca108Stats.isExactFullCycle }\"\n                                            @click=\"bead.index === dca108Stats.nextBeadInCycle && submitDca108Checkin()\">\n                                        <title>第 {{ bead.index }} 颗<\/title>\n                                    <\/circle>\n                                    <text x=\"160\" y=\"138\" text-anchor=\"middle\" fill=\"#5C665F\" font-size=\"12\" font-weight=\"600\">第 {{ dca108Stats.currentCycle }} 圈进度<\/text>\n                                    <text x=\"160\" y=\"176\" text-anchor=\"middle\" fill=\"#14532D\" font-size=\"34\" font-weight=\"800\" font-family=\"ui-monospace, Menlo, monospace\">{{ dca108Stats.currentCycleBeads }}/108<\/text>\n                                    <text x=\"160\" y=\"200\" text-anchor=\"middle\" fill=\"#1A1F1C\" font-size=\"11.5\">{{ dca108Stats.isExactFullCycle ? '本圈圆满 · 点击续下一圈' : ('还差 ' + dca108Stats.remainingInCycle + ' 颗成一圈') }}<\/text>\n                                <\/svg>\n                                <button type=\"button\" class=\"btn btn-primary\" @click=\"submitDca108Checkin\">\n                                    <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"7.5\" stroke-dasharray=\"2 3.2\"/><circle cx=\"12\" cy=\"4.5\" r=\"1.5\"/><\/svg>\n                                    <span>点亮第 {{ dca108Stats.nextBeadInCycle }} 颗 · 记录本期定投<\/span>\n                                <\/button>\n                            <\/div>\n                            <div class=\"dca108-controls\">\n                                <div class=\"dca108-stats-row\">\n                                    <div class=\"dca108-kpi\"><small>累计定投期数<\/small><strong>{{ dca108Stats.totalBeads }} 期<\/strong><\/div>\n                                    <div class=\"dca108-kpi\"><small>累计投入金额<\/small><strong>{{ formatMoney(dca108Stats.totalAmount) }}<\/strong><\/div>\n                                    <div class=\"dca108-kpi\"><small>已完成圈数 / 本月<\/small><strong>{{ dca108Stats.completedCycles }} 圈 · {{ dca108Stats.thisMonthCount }} 期<\/strong><\/div>\n                                <\/div>\n                                <div class=\"dca108-form-row\">\n                                    <label class=\"workspace-field\" style=\"margin:0\">本期定投金额(元)\n                                        <input type=\"number\" min=\"0\" step=\"10\" class=\"workspace-input\" v-model=\"dca108Form.amount\">\n                                    <\/label>\n                                    <label class=\"workspace-field\" style=\"margin:0\">定投标的（可选）\n                                        <select class=\"workspace-select\" v-model=\"dca108Form.fundCode\">\n                                            <option value=\"\">通用定投计划（不指定单只基金）<\/option>\n                                            <option v-for=\"opt in dca108FundOptions\" :key=\"'dca-opt-' + opt.code\" :value=\"opt.code\">{{ opt.code }} {{ opt.name }}<\/option>\n                                        <\/select>\n                                    <\/label>\n                                <\/div>\n                                <div>\n                                    <div style=\"font:500 11.5px var(--cjk);color:var(--text-dim);margin-bottom:6px\">此刻心境标签（仅用于个人记录）：<\/div>\n                                    <div class=\"dca108-moods\">\n                                        <button type=\"button\" v-for=\"mood in dca108MoodOptions\" :key=\"mood\" class=\"dca108-mood-chip\" :class=\"{ active: dca108Form.mood === mood }\" @click=\"dca108Form.mood = mood\">{{ mood }}<\/button>\n                                    <\/div>\n                                <\/div>\n                                <details class=\"form-help\">\n                                    <summary>以前已投过？点此补录历史定投期数<\/summary>\n                                    <div style=\"display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px\">\n                                        <label style=\"font:500 12px var(--cjk)\">补录期数 <input type=\"number\" min=\"1\" max=\"108\" class=\"ocr-input-sm\" v-model=\"dca108BackfillCount\"><\/label>\n                                        <label style=\"font:500 12px var(--cjk)\">每期金额 <input type=\"number\" min=\"0\" step=\"10\" class=\"ocr-input-sm ocr-input-num\" v-model=\"dca108BackfillAmount\"><\/label>\n                                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"applyDca108Backfill\">补录到念珠<\/button>\n                                    <\/div>\n                                <\/details>\n                                <ul class=\"dca108-history-list\" v-if=\"dca108Stats.recentRecords.length\">\n                                    <li class=\"dca108-history-item\" v-for=\"rec in dca108Stats.recentRecords\" :key=\"rec.id\">\n                                        <span>第 {{ rec.beadIndex }} 颗 · {{ rec.date }} · <b>{{ formatMoney(rec.amount) }}<\/b>{{ rec.fundName ? ' · ' + rec.fundName : '' }} · <small style=\"color:var(--text-dim)\">{{ rec.mood }}<\/small><\/span>\n                                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"deleteDca108Record(rec.id)\" aria-label=\"移除该条记录\">×<\/button>\n                                    <\/li>\n                                <\/ul>\n                            <\/div>\n                        <\/div>\n                    <\/div>\n                <\/section>\n            <\/main>\n        <\/div>\n\n        <!-- 场外基金实时筛选与估值榜（首访下移至搜索与示例组合下方，默认 10 条合并 A/C 紧凑行） -->\n        <section class=\"hotboard-panel\" id=\"fund-screener\" v-show=\"activeWorkspaceTab === 'board' || (activeWorkspaceTab === 'portfolio' && holdings.length === 0)\" aria-labelledby=\"hotboard-title\">\n            <div class=\"hotboard-header\">\n                <div class=\"hotboard-title\">\n                    <h2 id=\"hotboard-title\">精选热门场外基金 · 实时筛选与估值榜<\/h2>\n                    <span class=\"hotboard-note\">{{ isTradingTime ? '精选热门池（已合并 A/C 份额 · 同池覆盖 60 只）' : '精选热门池 · 最新估值或官方净值' }} · 全市场任意 6 位代码均可在顶部搜索<\/span>\n                <\/div>\n                <div class=\"hotboard-actions\">\n                    <span class=\"hotboard-stat\" :class=\"{ 'is-snapshot-fallback': hotBoardDataSource === 'snapshot' }\" v-if=\"hotBoardStats\">\n                        <template v-if=\"hotBoardDataSource === 'snapshot'\">昨日快照 · <\/template>\n                        <b class=\"gain\">{{ hotBoardStats.up }}<\/b> 涨 · <b class=\"loss\">{{ hotBoardStats.down }}<\/b> 跌 · 平均 <b :class=\"profitClass(hotBoardStats.avg)\">{{ formatSignedPercent(hotBoardStats.avg) }}<\/b>\n                    <\/span>\n                    <span class=\"hotboard-status\" :class=\"{ error: hotBoardError }\">\n                        {{ hotBoardError || (hotBoardSyncProgress.refining ? ('穿透校准 ' + hotBoardSyncProgress.done + '/' + hotBoardSyncProgress.total) : (hotBoardDataSource === 'snapshot' && snapshotLatestDate ? '昨日收盘快照 ' + snapshotLatestDate : (hotBoardUpdatedAt ? '更新于 ' + formatTime(hotBoardUpdatedAt) : '正在同步行情'))) }}\n                    <\/span>\n                    <button class=\"sector-refresh\" @click=\"refreshMarket()\" :disabled=\"isMarketInitialFetching\" title=\"刷新估值榜与大盘指数\" aria-label=\"刷新估值榜与大盘指数\">\n                        <svg class=\"icon\" :class=\"{ spin: isMarketInitialFetching || hotBoardSyncProgress.refining }\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" aria-hidden=\"true\">\n                            <path d=\"M20 11a8 8 0 1 0-2.34 5.66M20 4v7h-7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>\n                        <\/svg>\n                    <\/button>\n                <\/div>\n            <\/div>\n            <div class=\"screener-controls\" aria-label=\"场外基金筛选条件\">\n                <div class=\"screener-bar-compact\">\n                    <input type=\"text\" v-model=\"screenerKeyword\" class=\"screener-search\" placeholder=\"筛选精选基金（名称 / 代码）\" aria-label=\"按关键词筛选榜单\">\n                    <select v-model=\"screenerSort\" class=\"screener-select\" aria-label=\"排序方式\">\n                        <option value=\"gainDesc\">涨幅优先<\/option>\n                        <option value=\"lossDesc\">跌幅优先<\/option>\n                        <option value=\"liveFirst\">盘中实时优先<\/option>\n                        <option value=\"codeAsc\">代码升序<\/option>\n                    <\/select>\n                    <button type=\"button\" class=\"screener-filter-toggle\" :class=\"{ active: screenerFiltersOpen || activeScreenerFilterCount > 0 }\" @click=\"screenerFiltersOpen = !screenerFiltersOpen\" :aria-expanded=\"screenerFiltersOpen\">\n                        筛选{{ activeScreenerFilterCount > 0 ? ' (' + activeScreenerFilterCount + ')' : '' }} {{ screenerFiltersOpen ? '▴' : '▾' }}\n                    <\/button>\n                    <button type=\"button\" class=\"btn btn-ghost btn-sm\" v-if=\"hasActiveScreenerFilters\" @click=\"resetScreenerFilters\">重置<\/button>\n                    <button type=\"button\" class=\"btn btn-primary btn-sm\" v-if=\"groupedHotBoard.length >= 2\" @click=\"compareFilteredTop\">前 {{ Math.min(4, groupedHotBoard.length) }} 只重仓对比<\/button>\n                <\/div>\n                <div class=\"screener-drawer\" v-if=\"screenerFiltersOpen\">\n                    <div class=\"screener-filter-row\">\n                        <span class=\"screener-group-label\">类型<\/span>\n                        <div class=\"screener-pills\" role=\"group\" aria-label=\"基金类型筛选\">\n                            <button type=\"button\" v-for=\"cat in SCREENER_CATEGORIES\" :key=\"cat\" class=\"screener-pill\" :class=\"{ active: screenerCategory === cat }\" :aria-pressed=\"screenerCategory === cat\" @click=\"screenerCategory = cat\">{{ cat }}<\/button>\n                        <\/div>\n                    <\/div>\n                    <div class=\"screener-filter-row\">\n                        <span class=\"screener-group-label\">主题<\/span>\n                        <div class=\"screener-pills\" role=\"group\" aria-label=\"基金主题筛选\">\n                            <button type=\"button\" v-for=\"thm in SCREENER_THEMES\" :key=\"thm\" class=\"screener-pill\" :class=\"{ active: screenerTheme === thm }\" :aria-pressed=\"screenerTheme === thm\" @click=\"screenerTheme = thm\">{{ thm }}<\/button>\n                        <\/div>\n                    <\/div>\n                    <div class=\"screener-filter-row\">\n                        <span class=\"screener-group-label\">份额<\/span>\n                        <div class=\"screener-pills\" role=\"group\" aria-label=\"份额类别筛选\">\n                            <button type=\"button\" v-for=\"sh in SCREENER_SHARES\" :key=\"sh.value\" class=\"screener-pill\" :class=\"{ active: screenerShareClass === sh.value }\" :aria-pressed=\"screenerShareClass === sh.value\" @click=\"screenerShareClass = sh.value\">{{ sh.label }}<\/button>\n                        <\/div>\n                    <\/div>\n                <\/div>\n                <div class=\"screener-result-bar\">\n                    <span>展示 <strong>{{ displayedHotBoard.length }}<\/strong> / {{ groupedHotBoard.length }} 只（A/C 已合并，原 {{ filteredHotBoard.length }} 只）<span v-if=\"overlapItems.length\"> · 对比台已选 {{ overlapItems.length }}/6<\/span><\/span>\n                <\/div>\n            <\/div>\n            <ol class=\"hotboard-list\" :class=\"{ expanded: hotBoardExpanded, 'is-snapshot-fallback': hotBoardDataSource === 'snapshot' }\" v-if=\"displayedHotBoard.length\">\n                <li v-for=\"(row, i) in displayedHotBoard\" :key=\"row.groupKey || row.code\" class=\"hotboard-item-wrap\">\n                    <div class=\"hotboard-row\" role=\"button\" tabindex=\"0\" @click=\"openFundByCode(row.code)\" @keydown.enter.self.prevent=\"openFundByCode(row.code)\" @keydown.space.self.prevent=\"openFundByCode(row.code)\" :title=\"'查看详情：' + row.name\">\n                        <span class=\"hb-rank\" :class=\"{ top: i < 3 && row.hasData }\">{{ i + 1 }}<\/span>\n                        <span class=\"hb-name\">\n                            <span class=\"hb-name-main\">\n                                <strong>{{ row.variants && row.variants.length > 1 ? row.baseName : row.name }}<\/strong>\n                                <span class=\"hb-code-inline\">{{ row.code }}<\/span>\n                            <\/span>\n                            <span class=\"hb-share-switch\" v-if=\"row.variants && row.variants.length > 1\" @click.stop>\n                                <button type=\"button\" v-for=\"v in row.variants\" :key=\"v.code\" class=\"hb-share-btn\" :class=\"{ active: v.code === row.code }\" @click.stop=\"selectBoardShareVariant(row.groupKey, v.shareClass)\" :title=\"'切换至 ' + v.shareClass + ' 类 (' + v.code + ')'\">{{ v.shareClass }}<\/button>\n                            <\/span>\n                        <\/span>\n                        <span class=\"hb-row-meta\">\n                            <span class=\"hb-tag\">{{ row.category }}<\/span>\n                            <span class=\"hb-tag drift\" v-if=\"row.driftSuspected\" title=\"近10日残差放大，基金经理季中可能已调仓\">疑似调仓<\/span>\n                            <span class=\"hb-time-note\" :class=\"{ qdii: formatBoardTime(row).includes('隔夜') || formatBoardTime(row).includes('跨境') }\" v-if=\"row.hasData\">{{ formatBoardTime(row) }}<\/span>\n                            <span class=\"hb-time-note\" v-else>{{ hotBoardInitialLoading ? '获取中…' : '暂无' }}<\/span>\n                        <\/span>\n                        <span class=\"hb-bar\" aria-hidden=\"true\"><i :class=\"profitClass(row.percent)\" :style=\"{ width: row.hasData && hotBoardStats ? Math.min(100, Math.abs(row.percent) / hotBoardStats.max * 100) + '%' : '0' }\"><\/i><\/span>\n                        <span v-if=\"!row.hasData && hotBoardInitialLoading\" class=\"hb-skeleton-pct\" aria-hidden=\"true\"><\/span>\n                        <span v-else class=\"hb-pct\" :class=\"row.hasData ? profitClass(row.percent) : ''\">{{ row.hasData ? formatSignedPercent(row.percent) : '--' }}<\/span>\n                    <\/div>\n                    <span class=\"hb-row-actions\">\n                        <button type=\"button\" class=\"hb-watch-btn\" :class=\"{ selected: isInWatchlist(row.code) }\" @click.stop=\"toggleWatchlistFund(row.code, row.name)\" :aria-pressed=\"isInWatchlist(row.code)\">{{ isInWatchlist(row.code) ? '已自选' : '+ 自选' }}<\/button>\n                        <button type=\"button\" class=\"hb-compare-btn\" :class=\"{ selected: isInOverlap(row.code) }\" @click=\"toggleOverlapFund(row.code)\" :aria-pressed=\"isInOverlap(row.code)\">{{ isInOverlap(row.code) ? '已选' : '+ 对比' }}<\/button>\n                    <\/span>\n                <\/li>\n            <\/ol>\n            <div class=\"screener-empty\" v-else>\n                <p>当前精选 60 只热门池中没有同时满足条件的基金（全市场任意 6 位基金代码均可直接查询）。<\/p>\n                <div class=\"screener-empty-actions\">\n                    <button type=\"button\" class=\"btn btn-primary btn-sm\" v-if=\"/^\\d{6}$/.test(screenerKeyword.trim())\" @click=\"openFundByCode(screenerKeyword.trim())\">去全市场查询基金 {{ screenerKeyword.trim() }} →<\/button>\n                    <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"resetScreenerFilters\">重置全部条件<\/button>\n                <\/div>\n            <\/div>\n            <div class=\"snapshot-fallback-banner\" v-if=\"hotBoardDataSource === 'snapshot'\">\n                <span style=\"display:inline-flex;align-items:center;gap:6px\"><svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 4 3 19h18L12 4Z\"/><path d=\"M12 10v4M12 17h.01\"/><\/svg> 当前展示为 <strong>{{ snapshotLatestDate || '昨日' }} 昨日收盘快照<\/strong>（实时盘中数据接入中，仅供参考）<\/span>\n                <span>{{ isMarketInitialFetching ? '实时行情连接中…' : '稍后将自动切换为今日实时涨跌' }}<\/span>\n            <\/div>\n            <button type=\"button\" class=\"hotboard-more\" v-if=\"groupedHotBoard.length > 10\" @click=\"hotBoardExpanded = !hotBoardExpanded\">{{ hotBoardExpanded ? '收起至前 10 只' : '展开全部 ' + groupedHotBoard.length + ' 只基金' }}<\/button>\n        <\/section>\n    <\/div>\n\n    <!-- Add / Edit Holding Modal -->\n    <div class=\"modal-backdrop\" v-if=\"formOpen\" @click.self=\"resetForm\" @keydown.esc=\"resetForm\">\n        <section class=\"holding-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"holding-modal-title\">\n            <div class=\"modal-header\">\n                <div>\n                    <span class=\"modal-kicker\">{{ editingIndex >= 0 ? 'EDIT POSITION' : 'NEW POSITION' }}<\/span>\n                    <h2 id=\"holding-modal-title\">{{ editingIndex >= 0 ? '编辑基金' : '添加基金' }}<\/h2>\n                    <p>{{ editingIndex >= 0 ? '更新这笔持仓的投入和累计收益。' : '录入金额，系统会自动换算持仓份额。' }}<\/p>\n                <\/div>\n                <button type=\"button\" class=\"modal-close\" @click=\"resetForm\" aria-label=\"关闭持仓弹窗\">\n                    <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" aria-hidden=\"true\">\n                        <path d=\"M6 6l12 12M18 6 6 18\" stroke-linecap=\"round\"/>\n                    <\/svg>\n                <\/button>\n            <\/div>\n\n            <div class=\"dirty-banner\" v-if=\"suspiciousHoldings.length > 0\">\n                <div class=\"dirty-banner-title\">检测到 {{ suspiciousHoldings.length }} 只旧版误填持仓<\/div>\n                <div class=\"dirty-banner-desc\">旧版数据里包含份额或每份成本。建议清除后，按总投入与累计收益重新录入。<\/div>\n                <div class=\"dirty-banner-actions\">\n                    <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"editFirstSuspicious\">编辑第一只<\/button>\n                    <button type=\"button\" class=\"btn btn-danger btn-sm\" @click=\"clearSuspiciousHoldings\">清除疑似数据<\/button>\n                <\/div>\n            <\/div>\n\n            <div class=\"demo-replace-banner\" v-if=\"demoMode && editingIndex < 0\">\n                <div class=\"demo-replace-copy\">\n                    <strong>正在体验 15 只示例组合（各 ¥10）<\/strong>\n                    <span>保存这只真实基金后，将自动一键替换示例组合并仅保存在本机浏览器。<\/span>\n                <\/div>\n                <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"clearDemoHoldings\">仅清空示例<\/button>\n            <\/div>\n\n            <div class=\"form-ocr-tip\" v-if=\"editingIndex < 0\">\n                <span>持仓较多？支持本机截图 OCR 或直接粘贴一串 6 位代码秒建自选。<\/span>\n                <div style=\"display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap\">\n                    <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"switchFormToOcrImport('text')\">批量粘贴代码<\/button>\n                    <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"switchFormToOcrImport('screenshot')\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"6\" width=\"18\" height=\"14\" rx=\"2\"/><circle cx=\"12\" cy=\"13\" r=\"3.5\"/><path d=\"M8.5 6 10 4h4l1.5 2\"/><\/svg>\n                        <span>截图导入<\/span>\n                    <\/button>\n                <\/div>\n            <\/div>\n\n            <form class=\"modal-form\" @submit.prevent=\"submitForm\">\n                <div class=\"form-group\">\n                    <label for=\"fund-code\">基金代码<\/label>\n                    <input id=\"fund-code\" name=\"fundCode\" ref=\"codeInput\" v-model=\"form.code\" placeholder=\"请输入 6 位基金代码\" maxlength=\"6\" inputmode=\"numeric\" autocomplete=\"off\" spellcheck=\"false\"\n                           :disabled=\"editingIndex >= 0\"/>\n                <\/div>\n                <div class=\"form-group\">\n                    <label for=\"fund-cost\">总投入（元）<\/label>\n                    <input id=\"fund-cost\" name=\"costAmount\" ref=\"costInput\" :value=\"form.costAmount\" @input=\"onCostInput($event.target.value)\" type=\"number\" min=\"0\" step=\"0.01\" autocomplete=\"off\" placeholder=\"例如 10000\"/>\n                <\/div>\n                <div class=\"form-group\">\n                    <label for=\"fund-profit\">持有收益（元，可选）<\/label>\n                    <input id=\"fund-profit\" name=\"cumulativeProfit\" :value=\"form.cumulativeProfit\" @input=\"onProfitInput($event.target.value)\" type=\"number\" step=\"0.01\" autocomplete=\"off\" placeholder=\"盈利填正数，亏损填负数，默认 0\"/>\n                <\/div>\n                <div class=\"form-group\">\n                    <label for=\"fund-profit-rate\">持有收益率（%，可选）<\/label>\n                    <input id=\"fund-profit-rate\" name=\"cumulativeRate\" :value=\"form.cumulativeRate\" @input=\"onRateInput($event.target.value)\" type=\"number\" step=\"0.01\" autocomplete=\"off\" placeholder=\"与持有收益联动，填 -8.5 表示亏损 8.5%\"/>\n                <\/div>\n                <label class=\"workspace-field\" for=\"fund-group\">所属分组\n                    <select id=\"fund-group\" class=\"workspace-select\" v-model=\"form.group\">\n                        <option value=\"\">未分组<\/option><option v-for=\"group in groups\" :key=\"group\" :value=\"group\">{{ group }}<\/option>\n                    <\/select>\n                <\/label>\n                <details class=\"form-help\">\n                    <summary>查看收益计算口径<\/summary>\n                    <div class=\"form-hint\">累计收益与收益率任填一个即可，另一个会自动换算。盘中按昨日净值建立基准，并自动计入今日涨跌；当日官方净值公布后直接按官方净值计算，不会重复累计。<\/div>\n                <\/details>\n                <div class=\"modal-actions\">\n                    <button type=\"button\" class=\"btn btn-ghost\" @click=\"resetForm\">取消<\/button>\n                    <button type=\"button\" class=\"btn btn-ghost\" v-if=\"editingIndex < 0\" :disabled=\"isUpdating || !/^\\d{6}$/.test(form.code.trim())\" @click=\"addFormCodeAsWatchlist\">仅自选关注（不填金额）<\/button>\n                    <button type=\"submit\" class=\"btn btn-primary\" :disabled=\"isUpdating\">\n                        {{ isUpdating ? '处理中…' : (editingIndex >= 0 ? '保存修改' : '确认添加') }}\n                    <\/button>\n                <\/div>\n            <\/form>\n        <\/section>\n    <\/div>\n\n    <div class=\"modal-backdrop\" v-if=\"removeModalOpen\" @click.self=\"closeRemoveModal\" @keydown.esc=\"closeRemoveModal\" @keydown=\"trapFundDialog\">\n        <section class=\"holding-modal workspace-modal\" id=\"remove-holding-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"remove-holding-title\">\n            <div class=\"modal-header\">\n                <div>\n                    <span class=\"modal-kicker\">CLEAR OR DELETE POSITION<\/span>\n                    <h2 id=\"remove-holding-title\">移出持仓：{{ removeTarget.name }}<\/h2>\n                    <p>{{ removeTarget.code }} · 当前总投入 {{ formatMoney(removeTarget.costAmount) }}<\/p>\n                <\/div>\n                <button type=\"button\" class=\"modal-close\" aria-label=\"关闭移出持仓弹窗\" @click=\"closeRemoveModal\">×<\/button>\n            <\/div>\n            <div class=\"detail-body\">\n                <div class=\"remove-choice-box\">\n                    <p class=\"detail-note\" style=\"margin:0 0 10px\">请选择移出方式：<strong>清仓落袋<\/strong>会收回当前投入并把收益永久保留至历史累计；<strong>彻底删除<\/strong>适用于录错或测试数据，不计入历史收益。<\/p>\n                    <label class=\"workspace-field\" for=\"remove-realized-profit\" style=\"margin:0\">实际落袋收益（元，亏损填负数）\n                        <input id=\"remove-realized-profit\" type=\"number\" step=\"0.01\" class=\"workspace-input\" v-model=\"removeTarget.realizedProfitInput\" placeholder=\"例如 1280 或 -320\">\n                    <\/label>\n                    <div class=\"remove-preview-line\">\n                        <span>默认按当前持仓收益带出：<b :class=\"profitClass(removeTarget.estimatedProfit)\">{{ formatSignedMoney(removeTarget.estimatedProfit) }}<\/b><\/span>\n                        <span v-if=\"removePreviewRedeemAmount !== null\">预计赎回到账：<b>{{ formatMoney(removePreviewRedeemAmount) }}<\/b><\/span>\n                    <\/div>\n                <\/div>\n                <div class=\"modal-actions\">\n                    <button type=\"button\" class=\"btn btn-ghost\" @click=\"closeRemoveModal\">取消<\/button>\n                    <button type=\"button\" class=\"btn btn-danger\" id=\"confirm-hard-delete-btn\" @click=\"confirmHardDeletePosition\">彻底删除（误录）<\/button>\n                    <button type=\"button\" class=\"btn btn-primary\" id=\"confirm-clear-position-btn\" @click=\"confirmClearPosition\">清仓落袋（保留收益）<\/button>\n                <\/div>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <div class=\"modal-backdrop\" v-if=\"clearedModalOpen\" @click.self=\"closeClearedModal\" @keydown.esc=\"closeClearedModal\" @keydown=\"trapFundDialog\">\n        <section class=\"holding-modal workspace-modal\" id=\"cleared-ledger-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"cleared-ledger-title\">\n            <div class=\"modal-header\">\n                <div>\n                    <span class=\"modal-kicker\">REALIZED LEDGER<\/span>\n                    <h2 id=\"cleared-ledger-title\">已清仓账本（已落袋收益）<\/h2>\n                    <p>清仓卖出的基金盈亏仅保存在本机浏览器，已包含在 JSON 备份与加密同步码中。<\/p>\n                <\/div>\n                <button type=\"button\" class=\"modal-close\" aria-label=\"关闭已清仓账本\" @click=\"closeClearedModal\">×<\/button>\n            <\/div>\n            <div class=\"detail-body\">\n                <div class=\"cleared-summary-bar\">\n                    <span>已清仓 <b>{{ realizedSummary.count }}<\/b> 笔<\/span>\n                    <span>累计落袋收益 <b :class=\"profitClass(realizedSummary.totalRealizedProfit)\">{{ formatSignedMoney(realizedSummary.totalRealizedProfit) }}<\/b><\/span>\n                    <span v-if=\"holdings.length > 0 && !summary.isWatchlistOnly\">含当前持有总计 <b :class=\"profitClass(totalCumulativeAllProfit)\">{{ formatSignedMoney(totalCumulativeAllProfit) }}<\/b><\/span>\n                <\/div>\n                <div class=\"detail-table-wrap\" v-if=\"clearedPositions.length > 0\">\n                    <table class=\"cleared-ledger-table\">\n                        <thead>\n                            <tr>\n                                <th>基金名称<\/th>\n                                <th>清仓日期<\/th>\n                                <th class=\"right\">原总投入<\/th>\n                                <th class=\"right\">已落袋收益<\/th>\n                                <th class=\"right\">操作<\/th>\n                            <\/tr>\n                        <\/thead>\n                        <tbody>\n                            <tr v-for=\"rec in clearedPositions\" :key=\"rec.id\">\n                                <td><strong>{{ rec.name }}<\/strong><small>{{ rec.code }}<\/small><\/td>\n                                <td>{{ rec.clearedDate || '—' }}<\/td>\n                                <td class=\"right\">{{ formatMoney(rec.costAmount) }}<\/td>\n                                <td class=\"right\" :class=\"profitClass(rec.realizedProfit)\"><b>{{ formatSignedMoney(rec.realizedProfit) }}<\/b><\/td>\n                                <td class=\"right\">\n                                    <button type=\"button\" class=\"btn btn-ghost btn-sm\" v-if=\"rec.snapshot\" @click=\"restoreClearedPosition(rec.id)\">撤销恢复<\/button>\n                                    <button type=\"button\" class=\"btn btn-danger btn-sm\" @click=\"deleteClearedRecord(rec.id)\">删除<\/button>\n                                <\/td>\n                            <\/tr>\n                        <\/tbody>\n                    <\/table>\n                <\/div>\n                <p class=\"cleared-empty-state\" v-else>暂无已清仓记录。当你在持仓列表中移除带金额的基金并选择「清仓落袋」后，历史收益会沉淀在这里。<\/p>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <div class=\"modal-backdrop\" v-if=\"groupEditorOpen\" @click.self=\"closeWorkspaceDialog\" @keydown.esc=\"closeWorkspaceDialog\" @keydown=\"trapFundDialog\">\n        <section class=\"holding-modal workspace-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"group-editor-title\">\n            <div class=\"modal-header\">\n                <div><span class=\"modal-kicker\">WATCHLIST GROUPS<\/span><h2 id=\"group-editor-title\">管理自选分组<\/h2><p>每只基金归属一个分组，持仓和收益保持独立。<\/p><\/div>\n                <button class=\"modal-close\" aria-label=\"关闭分组管理\" @click=\"closeWorkspaceDialog\">×<\/button>\n            <\/div>\n            <div class=\"detail-body\">\n                <form @submit.prevent=\"saveGroup\">\n                    <label class=\"workspace-field\" for=\"group-name\">{{ renameGroupFrom === null ? '新增分组' : '重命名：' + renameGroupFrom }}\n                        <input id=\"group-name\" class=\"workspace-input\" v-model=\"groupName\" maxlength=\"20\" placeholder=\"例如：长期持有、科技、观察中\" required>\n                    <\/label>\n                    <div class=\"modal-actions\"><button type=\"button\" class=\"btn btn-ghost\" v-if=\"renameGroupFrom !== null\" @click=\"renameGroupFrom = null; groupName = ''\">取消重命名<\/button><button class=\"btn btn-primary\" type=\"submit\">保存分组<\/button><\/div>\n                <\/form>\n                <div v-for=\"group in groups\" :key=\"group\" class=\"workspace-row\">\n                    <span>{{ group }} · {{ holdings.filter(h => h.group === group).length }} 只<\/span>\n                    <div><button class=\"btn btn-ghost btn-sm\" @click=\"renameGroupFrom = group; groupName = group\">重命名<\/button><button class=\"btn btn-danger btn-sm\" @click=\"removeGroup(group)\">移除分组<\/button><\/div>\n                <\/div>\n                <p class=\"detail-note\">移除分组后，基金保留在“未分组”。也可点击基金名称，在详情中调整归属。<\/p>\n                <div class=\"detail-table-wrap\" v-if=\"holdings.length\">\n                    <table><thead><tr><th>基金<\/th><th>所属分组<\/th><\/tr><\/thead><tbody>\n                        <tr v-for=\"h in holdings\" :key=\"h.code\"><td>{{ h.name || h.code }}<small>{{ h.code }}<\/small><\/td><td>\n                            <select class=\"workspace-select\" :aria-label=\"h.code + '所属分组'\" :value=\"h.group || ''\" @change=\"assignGroup(h.code, $event.target.value)\"><option value=\"\">未分组<\/option><option v-for=\"group in groups\" :key=\"group\" :value=\"group\">{{ group }}<\/option><\/select>\n                        <\/td><\/tr>\n                    <\/tbody><\/table>\n                <\/div>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <div class=\"modal-backdrop\" v-if=\"backupOpen\" @click.self=\"closeWorkspaceDialog\" @keydown.esc=\"closeWorkspaceDialog\" @keydown=\"trapFundDialog\">\n        <section class=\"holding-modal workspace-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"backup-title\">\n            <div class=\"modal-header\"><div><span class=\"modal-kicker\">LOCAL BACKUP<\/span><h2 id=\"backup-title\">导入与导出<\/h2><p>持仓、分组、组合历史和行情采样一并备份。<\/p><\/div><button class=\"modal-close\" aria-label=\"关闭备份窗口\" @click=\"closeWorkspaceDialog\">×<\/button><\/div>\n            <div class=\"detail-body\">\n                <button class=\"btn btn-primary\" @click=\"exportBackup\">导出完整 JSON 备份<\/button>\n                <p class=\"detail-note\">文件包含持仓金额，仅在你的浏览器中读取和保存。<\/p>\n                <label class=\"workspace-field\" for=\"backup-file\">选择本页面导出的备份（最大 5 MB）<input id=\"backup-file\" type=\"file\" accept=\".json,application/json\" @change=\"readBackupFile\"><\/label>\n                <label class=\"workspace-field\" for=\"backup-text\">或粘贴备份内容<textarea id=\"backup-text\" class=\"workspace-textarea\" v-model=\"backupText\" @input=\"importPreview = null; importError = ''\" placeholder=\"粘贴完整 JSON 备份\"><\/textarea><\/label>\n                <button class=\"btn btn-ghost\" @click=\"previewBackup\" :disabled=\"!backupText.trim()\">检查并预览<\/button>\n                <p class=\"detail-note detail-error\" v-if=\"importError\" role=\"alert\">{{ importError }}<\/p>\n                <div class=\"workspace-preview\" v-if=\"importPreview\">\n                    <strong>将新增 {{ importCounts.added }} 只 · 重复 {{ importCounts.duplicates }} 只<\/strong>\n                    <p class=\"detail-note\">默认保留已有同代码持仓和行情档案，其他基金不会删除。非空组合保留本机的组合收益历史。<\/p>\n                    <label class=\"workspace-check\"><input type=\"checkbox\" v-model=\"importOverwrite\">用备份覆盖同代码的持仓及行情档案<\/label>\n                    <ul><li v-for=\"h in importPreview.holdings\" :key=\"h.code\">{{ h.code }} {{ h.name }} · {{ h.group || '未分组' }} · 总投入 {{ formatMoney(h.costAmount) }}<\/li><\/ul>\n                    <div class=\"modal-actions\"><button class=\"btn btn-ghost\" @click=\"importPreview = null\">取消预览<\/button><button class=\"btn btn-primary\" @click=\"importPortfolio\" :disabled=\"isUpdating\">确认合并导入<\/button><\/div>\n                <\/div>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <div class=\"modal-backdrop\" v-if=\"detailCode\" @click.self=\"closeFundDetailsAndUrl\" @keydown.esc=\"closeFundDetailsAndUrl\" @keydown=\"trapFundDialog\">\n        <section class=\"holding-modal detail-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"fund-detail-title\">\n            <div class=\"modal-header\">\n                <div>\n                    <span class=\"modal-kicker\">FUND OBSERVATORY · {{ detailCode }}<\/span>\n                    <h2 id=\"fund-detail-title\">{{ currentDetailTitle }}<\/h2>\n                    <p>场外基金实时估值与净值偏差复盘 · 不代表场内实时交易价<\/p>\n                <\/div>\n                <div style=\"display:flex;align-items:center;gap:8px;flex-wrap:wrap\">\n                    <a class=\"btn-add-to-watchlist\" v-if=\"detailCode\" :href=\"calmRoomUrl(detailCode)\" title=\"进入 3D 东方水镜静坐室\" style=\"display:inline-flex;align-items:center;gap:5px;text-decoration:none\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 4c2.2 2.8 3.2 5.4 3.2 8 0 2.5-1.4 4.5-3.2 5.5-1.8-1-3.2-3-3.2-5.5 0-2.6 1-5.2 3.2-8Z\"/><path d=\"M8.8 14.5C6.2 14.2 4 12.6 3 10c2.6-.2 4.8.8 6.2 2.4\"/><path d=\"M15.2 14.5c2.6-.3 4.8-1.9 5.8-4.5-2.6-.2-4.8.8-6.2 2.4\"/><path d=\"M5 19h14\"/><\/svg>\n                        <span>静坐室<\/span>\n                    <\/a>\n                    <button type=\"button\" class=\"btn-add-to-watchlist\" id=\"detail-today-card-btn\" v-if=\"detailCode\" @click=\"openSingleFundTodayCard(detailCode)\">生成今日卡<\/button>\n                    <button type=\"button\" class=\"btn-add-to-watchlist\" v-if=\"detailCode\" @click=\"toggleOverlapFund(detailCode)\">{{ isInOverlap(detailCode) ? '已在对比台' : '+ 加入重仓对比' }}<\/button>\n                    <button type=\"button\" class=\"btn-add-to-watchlist\" v-if=\"!selectedHolding && detailCode\" @click=\"addCurrentToWatchlist\">+ 加入我的自选<\/button>\n                    <button id=\"fund-detail-close\" class=\"modal-close\" aria-label=\"关闭基金详情\" @click=\"closeFundDetailsAndUrl\">×<\/button>\n                <\/div>\n            <\/div>\n            <div class=\"detail-tabs\" role=\"group\" aria-label=\"基金详情内容\">\n                <button :class=\"{active: detailTab === 'trend'}\" :aria-pressed=\"detailTab === 'trend'\" @click=\"detailTab = 'trend'\">净值走势<\/button>\n                <button :class=\"{active: detailTab === 'review'}\" :aria-pressed=\"detailTab === 'review'\" @click=\"detailTab = 'review'\">估值复盘<\/button>\n                <button :class=\"{active: detailTab === 'holdings'}\" :aria-pressed=\"detailTab === 'holdings'\" @click=\"detailTab = 'holdings'\">重仓贡献<\/button>\n            <\/div>\n            <div class=\"detail-body\">\n                <div class=\"detail-heading\">\n                    <label class=\"workspace-field\" style=\"margin:0\">所属分组<select class=\"workspace-select\" :value=\"selectedHolding ? selectedHolding.group || '' : ''\" @change=\"assignGroup(detailCode, $event.target.value)\"><option value=\"\">未分组<\/option><option v-for=\"group in groups\" :key=\"group\" :value=\"group\">{{ group }}<\/option><\/select><\/label>\n                    <button class=\"btn btn-ghost btn-sm\" :disabled=\"detailState.loading\" @click=\"loadFundDetails(true)\">{{ detailState.loading ? '加载数据中…' : '刷新详情' }}<\/button>\n                <\/div>\n                <div class=\"detail-overview\">\n                    <div class=\"detail-metric estimated\"><small>最近留存估值<\/small><strong>{{ detailEstimate ? formatNAV(detailEstimate.estimate.nav) : '—' }}<\/strong><span>{{ detailEstimate ? detailEstimate.estimate.quoteTime : '等待实际行情采样' }}<\/span><span>{{ detailEstimate ? formatSignedPercent(detailEstimate.estimate.percent) : '—' }} · {{ detailEstimate ? fundObservationSource(detailEstimate.estimate.source) : '暂无数据' }}<\/span><\/div>\n                    <div class=\"detail-metric official\"><small>最新正式净值<\/small><strong>{{ detailOfficial ? formatNAV(detailOfficial.official.nav) : '—' }}<\/strong><span>{{ detailOfficial ? detailOfficial.date : '等待公布' }}<\/span><span>{{ detailOfficial ? formatSignedPercent(detailOfficial.official.percent) : '—' }} · 东方财富<\/span><\/div>\n                <\/div>\n                <div class=\"valuation-model-bar\" v-if=\"detailModelSummary\">\n                    <div class=\"vm-item\">\n                        <span class=\"vm-label\">估值引擎<\/span>\n                        <strong>{{ detailModelSummary.modelLabel }}<\/strong>\n                        <span class=\"confidence-badge\" :class=\"detailModelSummary.confidenceClass\">{{ detailModelSummary.confidenceText }}<\/span>\n                    <\/div>\n                    <div class=\"vm-item\" v-if=\"detailModelSummary.positionText\">\n                        <span class=\"vm-label\">仓位基准<\/span>\n                        <span>{{ detailModelSummary.positionText }}<\/span>\n                    <\/div>\n                    <div class=\"vm-item\" v-if=\"detailModelSummary.calibrationText\">\n                        <span class=\"vm-label\">30日回归校准<\/span>\n                        <span>{{ detailModelSummary.calibrationText }}<\/span>\n                    <\/div>\n                    <div class=\"vm-alert\" v-if=\"detailModelSummary.driftSuspected\">\n                        近 10 个交易日重仓拟合残差明显放大，基金经理在季报披露后可能已有较大幅度调仓，盘中估值仅作参考。\n                    <\/div>\n                    <div class=\"vm-note\" v-if=\"detailModelSummary.anomalyFiltered\">\n                        已自动拦截并熔断偏离穿透基准过大的异常外部估值源。\n                    <\/div>\n                <\/div>\n                <section v-if=\"detailTab === 'trend'\" aria-label=\"单基金走势图\">\n                    <div class=\"detail-heading\"><h3>{{ chartMode === 'history' ? '最近正式净值（最多 90 条）' : '今日实际采样' }}<\/h3><div class=\"chart-switch\"><button :class=\"{active: chartMode === 'history'}\" :aria-pressed=\"chartMode === 'history'\" @click=\"chartMode = 'history'\">正式净值<\/button><button :class=\"{active: chartMode === 'intraday'}\" :aria-pressed=\"chartMode === 'intraday'\" @click=\"chartMode = 'intraday'\">今日估值<\/button><\/div><\/div>\n                    <p class=\"detail-note detail-error\" v-if=\"detailState.historyError\">{{ detailState.historyError }}<\/p>\n                    <template v-if=\"detailChart\">\n                        <svg class=\"fund-chart\" viewBox=\"0 0 720 220\" role=\"img\" :aria-label=\"(chartMode === 'history' ? '正式净值' : '今日估值') + '走势，共' + detailChart.dots.length + '个观测点'\">\n                            <line class=\"chart-grid\" x1=\"58\" x2=\"684\" y1=\"20\" y2=\"20\"/><line class=\"chart-grid\" x1=\"58\" x2=\"684\" y1=\"102\" y2=\"102\"/><line class=\"chart-grid\" x1=\"58\" x2=\"684\" y1=\"184\" y2=\"184\"/>\n                            <text class=\"chart-axis\" x=\"4\" y=\"24\">{{ detailChart.high.toFixed(4) }}<\/text><text class=\"chart-axis\" x=\"4\" y=\"106\">{{ ((detailChart.high + detailChart.low) / 2).toFixed(4) }}<\/text><text class=\"chart-axis\" x=\"4\" y=\"188\">{{ detailChart.low.toFixed(4) }}<\/text>\n                            <path class=\"chart-line\" :d=\"detailChart.path\"/>\n                            <circle class=\"chart-dot\" v-for=\"p in detailChart.dots\" :key=\"p.label\" :cx=\"p.x\" :cy=\"p.y\" :r=\"detailChart.dots.length === 1 ? 4 : 2.5\"><title>{{ p.label }} · {{ formatNAV(p.value) }}<\/title><\/circle>\n                            <text class=\"chart-axis\" x=\"58\" y=\"209\">{{ detailChart.first.label }}<\/text><text class=\"chart-axis\" text-anchor=\"end\" x=\"684\" y=\"209\">{{ detailChart.last.label }}<\/text>\n                        <\/svg>\n                        <details class=\"feature-data-table\"><summary>查看 {{ detailChart.dots.length }} 条数据<\/summary><div class=\"detail-table-wrap\"><table><thead><tr><th>日期 / 行情时间<\/th><th class=\"right\">{{ chartMode === 'history' ? '单位净值' : '估算净值' }}<\/th><\/tr><\/thead><tbody><tr v-for=\"p in detailChart.dots.slice().reverse()\" :key=\"p.label\"><td>{{ p.label }}<\/td><td class=\"right\">{{ formatNAV(p.value) }}<\/td><\/tr><\/tbody><\/table><\/div><\/details>\n                    <\/template>\n                    <div class=\"detail-empty\" v-else>{{ detailState.loading ? '正在获取净值记录…' : (chartMode === 'history' ? '暂无正式净值记录，可稍后刷新重试。' : '今日尚无有效估值采样。页面收到行情后会开始记录。') }}<\/div>\n                    <p class=\"detail-note\">{{ chartMode === 'history' ? '来源：东方财富正式单位净值，非复权收益曲线，分红与拆分会影响走势。' : '仅保留本页实际收到的当日估值，每分钟一个观测点；页面关闭期间不采集，超过 20 分钟的空档断线显示。' }}<\/p>\n                <\/section>\n                <section v-if=\"detailTab === 'review'\" aria-label=\"估值偏差复盘\">\n                    <!-- 轨道 A：你的实盘对账（明确区隔于历史模型回测） -->\n                    <div class=\"review-track-card\">\n                        <div class=\"review-track-head\">\n                            <span style=\"display:inline-flex;align-items:center;gap:6px\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 17v4M8 4h8l-1 5 2 3v2H7v-2l2-3-1-5Z\"/><\/svg>\n                                <span>你的实盘对账<\/span>\n                            <\/span>\n                            <span class=\"review-track-badge live\">本机采样 + 服务端 15:02 定格<\/span>\n                        <\/div>\n                        <div class=\"detail-coverage\" style=\"margin-bottom:10px\">\n                            <span>实盘已配对<strong>{{ combinedReviewStats.count }} 天<\/strong><\/span>\n                            <span>实盘平均绝对偏差<strong>{{ combinedReviewStats.mae === null ? '—' : combinedReviewStats.mae.toFixed(3) + '%' }}<\/strong><\/span>\n                        <\/div>\n                        <div class=\"detail-table-wrap\" v-if=\"combinedReviewRows.length\"><table><thead><tr><th>净值日期 / 采样时间<\/th><th class=\"right\">留存估值<\/th><th class=\"right\">正式净值<\/th><th class=\"right\">净值偏差<\/th><\/tr><\/thead><tbody><tr v-for=\"row in combinedReviewRows\" :key=\"row.date\"><td>{{ row.date }}<small>{{ row.estimate.quoteTime.slice(11) }} · {{ fundObservationSource(row.estimate.source) }} <span class=\"review-origin-tag\" :class=\"row.origin\">{{ row.origin === 'server' ? '全站定格' : '本机采样' }}<\/span><\/small><\/td><td class=\"right\">{{ formatNAV(row.estimate.nav) }}<\/td><td class=\"right\">{{ row.official ? formatNAV(row.official.nav) : '待公布 / 未获取' }}<\/td><td class=\"right\">{{ row.deviation === null ? '—' : (row.deviation > 0 ? '+' : '') + row.deviation.toFixed(3) + '%' }}<\/td><\/tr><\/tbody><\/table><\/div>\n                        <div class=\"detail-empty\" v-else>当前尚无实盘 15:00 定格配对（每个交易日 15:02 自动采样，20:30 揭晓官方净值后计入此处）。<\/div>\n                    <\/div>\n\n                    <!-- 轨道 B：模型回测（服务端预计算 · 非实盘成绩） -->\n                    <div class=\"review-backtest-card\" v-if=\"detailBacktestReview && detailBacktestReview.days && detailBacktestReview.days.length\">\n                        <div class=\"review-track-head\">\n                            <span style=\"display:inline-flex;align-items:center;gap:6px\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 20h16\"/><rect x=\"6\" y=\"11\" width=\"3\" height=\"6\" rx=\"0.5\"/><rect x=\"10.5\" y=\"7\" width=\"3\" height=\"10\" rx=\"0.5\"/><rect x=\"15\" y=\"9\" width=\"3\" height=\"8\" rx=\"0.5\"/><\/svg>\n                                <span>近 {{ detailBacktestReview.sampleDays }} 个交易日模型回测<\/span>\n                            <\/span>\n                            <span class=\"review-track-badge backtest\">服务端预计算 · 非实盘成绩<\/span>\n                        <\/div>\n                        <div class=\"detail-coverage\" style=\"margin:8px 0 10px\">\n                            <span>回测 MAE<strong>{{ Number(detailBacktestReview.mae).toFixed(3) }}%<\/strong><\/span>\n                            <span>偏差 ≤0.5% 命中率<strong>{{ Number(detailBacktestReview.hitRate05).toFixed(1) }}%<\/strong><\/span>\n                            <span>最大单日偏差<strong>{{ Number(detailBacktestReview.maxAbsDev).toFixed(3) }}%<\/strong><\/span>\n                            <span v-if=\"detailBacktestReview.r2 !== undefined\">拟合优度 R²<strong>{{ Number(detailBacktestReview.r2).toFixed(2) }}<\/strong><\/span>\n                        <\/div>\n                        <div class=\"detail-table-wrap\"><table><thead><tr><th>净值日期<\/th><th class=\"right\">模型拟合涨跌<\/th><th class=\"right\">官方正式涨跌<\/th><th class=\"right\">日偏差<\/th><\/tr><\/thead><tbody><tr v-for=\"d in detailBacktestReview.days\" :key=\"d.date\"><td>{{ d.date }}<\/td><td class=\"right\" :class=\"profitClass(d.estPct)\">{{ formatSignedPercent(d.estPct) }}<\/td><td class=\"right\" :class=\"profitClass(d.officialPct)\">{{ formatSignedPercent(d.officialPct) }}<\/td><td class=\"right\">{{ (d.deviation > 0 ? '+' : '') + Number(d.deviation).toFixed(3) + '%' }}<\/td><\/tr><\/tbody><\/table><\/div>\n                        <p class=\"detail-note\" style=\"margin-bottom:0\">注：本区为基于最近季报前十大重仓与 30 日回归参数的离线拟合回测，仅用于评估模型贴合度，不代表每日实盘成绩。<\/p>\n                    <\/div>\n\n                    <!-- 估值偏差计算公式与复盘机制说明 -->\n                    <div class=\"review-methodology-card\">\n                        <div class=\"review-method-header\">\n                            <span style=\"display:inline-flex;align-items:center;gap:6px\">\n                                <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 17 17 4l3 3L7 20H4v-3Z\"/><\/svg>\n                                <span>估值偏差率计算方法与成因复盘说明<\/span>\n                            <\/span>\n                        <\/div>\n                        <div class=\"formula-box\">\n                            偏差率 (%) = (盘中预估净值 − 官方当晚公布净值) ÷ 官方当晚公布净值 × 100%\n                        <\/div>\n                        <p class=\"detail-note\">\n                            公募基金在交易时段（09:30–15:00）展示的为<strong>估算净值<\/strong>，真实净值以基金公司当晚公布的<strong>官方份额净值<\/strong>为准。两者产生偏差的核心机制：\n                        <\/p>\n                        <div class=\"reasons-grid\">\n                            <div class=\"reason-box\">\n                                <strong>1. 季度持仓时滞 (调仓偏差)<\/strong>\n                                基金前十大重仓股仅在定期季报中披露（每季度一次，有法定披露滞后）。若基金经理在季后调整了行业偏好或个股仓位，实际持仓与季报披露不一致。\n                            <\/div>\n                            <div class=\"reason-box\">\n                                <strong>2. 现金仓位平抑缓冲<\/strong>\n                                偏股型基金通常保有 5%~15% 现金资产应对大额申购赎回。在市场单边暴涨或暴跌时，现金仓位会对净值波动产生平抑与钝化效果。\n                            <\/div>\n                            <div class=\"reason-box\">\n                                <strong>3. 隐形持仓与停牌估值<\/strong>\n                                占基金净值 50%~60% 的非前十大“隐形重仓股”、成分股临时停牌估值调整、分红除权等微观事件，会使模型估算与最终审计净值产生微差。\n                            <\/div>\n                            <div class=\"reason-box\">\n                                <strong>4. 跨境 / QDII 汇率时区差<\/strong>\n                                港股、美股或跨境 ETF 存在交易时差与人民币汇率中间价折算波动，盘中预估通常按前一日收盘数据测算，存在天然时间差。\n                            <\/div>\n                        <\/div>\n                        <div class=\"timing-notice-box\" style=\"display:flex;align-items:flex-start;gap:6px\">\n                            <svg class=\"ui-icon\" style=\"margin-top:2px\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><path d=\"M12 8v4l2.5 2\"/><\/svg>\n                            <span><strong>数据更新时间轴：<\/strong>盘中实时估算于每个法定交易日 09:30–15:00 动态计算；官方份额净值于交易日 19:00–23:30 由基金公司与托管行清算后陆续发布。<\/span>\n                        <\/div>\n                    <\/div>\n                    <p class=\"detail-note\">实盘配对优先读取本机留存估值，若本机当日未打开过页面则自动补充服务端 15:00 定格快照，最近 90 个记录日保存在本机。<\/p>\n                <\/section>\n                <section v-if=\"detailTab === 'holdings'\" aria-label=\"披露重仓贡献\">\n                    <p class=\"detail-note detail-error\" v-if=\"detailState.holdingsError\">{{ detailState.holdingsError }}<\/p>\n                    <p class=\"detail-note detail-error\" v-if=\"detailState.quotesError\">{{ detailState.quotesError }}<\/p>\n                    <template v-if=\"detailState.disclosure && detailContributions\">\n                        <div class=\"detail-heading\"><h3>披露前十大股票<\/h3><span class=\"detail-note\">报告期：{{ detailState.disclosure.date || '未提供' }}<\/span><\/div>\n                        <div class=\"detail-coverage\"><span>已知披露权重<strong>{{ detailContributions.disclosedWeight === null ? '—' : detailContributions.disclosedWeight.toFixed(2) + '%' }}<\/strong><\/span><span>有效行情覆盖净值<strong>{{ detailContributions.coveredWeight.toFixed(2) }}%<\/strong><\/span><span>已覆盖部分贡献<strong>{{ detailContributions.contribution === null ? '—' : detailContributions.contribution.toFixed(3) + ' 个百分点' }}<\/strong><\/span><\/div>\n                        <p class=\"detail-note detail-error\" v-if=\"detailContributions.unknownWeightCount\">{{ detailContributions.unknownWeightCount }} 只股票未提供有效权重，已排除贡献计算。<\/p>\n                        <p class=\"detail-note\" v-if=\"detailState.disclosure.linkedETF\">目标 ETF：{{ detailState.disclosure.linkedETF }}。下表是联接基金直接披露的股票，未穿透目标 ETF，也未放大权重。<\/p>\n                        <div class=\"detail-table-wrap\" v-if=\"detailContributions.rows.length\"><table><thead><tr><th>股票 / 行情时间<\/th><th class=\"right\">占净值比<\/th><th class=\"right\">今日涨跌<\/th><th class=\"right\">贡献（百分点）<\/th><\/tr><\/thead><tbody><tr v-for=\"row in detailContributions.rows\" :key=\"row.code\"><td>{{ row.name }}<small>{{ row.code }} · {{ row.time || ((row.txSymbol || row.symbol) ? '暂无行情' : '暂未接入该市场') }}<\/small><\/td><td class=\"right\">{{ row.weight === null ? '—' : row.weight.toFixed(2) + '%' }}<\/td><td class=\"right\" :class=\"profitClass(row.percent)\">{{ formatSignedPercent(row.percent) }}<\/td><td class=\"right\" :class=\"profitClass(row.contribution)\">{{ row.contribution === null ? '—' : (row.contribution > 0 ? '+' : '') + row.contribution.toFixed(3) }}<\/td><\/tr><\/tbody><\/table><\/div>\n                        <div class=\"detail-empty\" v-else>该基金暂无可展示的股票持仓披露。<\/div>\n                        <p class=\"detail-note\">贡献 = 披露权重 × 股票涨跌幅。仅覆盖有当日有效行情的已披露股票，不代表整只基金收益；未披露仓位、调仓、债券和费用未计入。行情来源：腾讯财经（A股/港股/美股实时行情，异常时 A 股回退新浪）；权重来源：东方财富。缺失或过期行情不按零计算。<\/p>\n                    <\/template>\n                    <div class=\"detail-empty\" v-else>{{ detailState.loading ? '正在获取披露持仓…' : '暂无可用披露持仓，可点击刷新详情重试。' }}<\/div>\n                <\/section>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <!-- 本机 OCR 截图 / 文本批量导入弹窗 -->\n    <div class=\"modal-backdrop\" v-if=\"ocrImportOpen\" @click.self=\"closeOcrImport\" @keydown.esc=\"closeOcrImport\" @keydown=\"trapFundDialog\">\n        <section class=\"holding-modal workspace-modal ocr-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"ocr-modal-title\">\n            <div class=\"modal-header\">\n                <div>\n                    <span class=\"modal-kicker\">LOCAL OCR IMPORT · ZERO UPLOAD<\/span>\n                    <h2 id=\"ocr-modal-title\">截图 / 批量代码导入持仓（本机处理）<\/h2>\n                    <p>支持常见基金平台持仓截图识别，或直接粘贴多个 6 位基金代码一键建自选，核对后导入。<\/p>\n                <\/div>\n                <button type=\"button\" class=\"modal-close\" aria-label=\"关闭截图导入\" @click=\"closeOcrImport\">×<\/button>\n            <\/div>\n            <div class=\"detail-body\">\n                <div class=\"ocr-privacy-pill\">\n                    <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"5\" y=\"11\" width=\"14\" height=\"9\" rx=\"2\"/><path d=\"M8 11V8a4 4 0 0 1 8 0v3\"/><\/svg>\n                    <span>全程本机浏览器 OCR 识别，截图与持仓金额绝不上传服务器<\/span>\n                <\/div>\n                <div class=\"detail-tabs\" role=\"group\" aria-label=\"导入方式\">\n                    <button type=\"button\" :class=\"{active: ocrInputTab === 'screenshot'}\" :aria-pressed=\"ocrInputTab === 'screenshot'\" @click=\"ocrInputTab = 'screenshot'\" style=\"display:inline-flex;align-items:center;gap:6px\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"3\" y=\"6\" width=\"18\" height=\"14\" rx=\"2\"/><circle cx=\"12\" cy=\"13\" r=\"3.5\"/><path d=\"M8.5 6 10 4h4l1.5 2\"/><\/svg>\n                        <span>截图识别（持仓页面截图）<\/span>\n                    <\/button>\n                    <button type=\"button\" :class=\"{active: ocrInputTab === 'text'}\" :aria-pressed=\"ocrInputTab === 'text'\" @click=\"ocrInputTab = 'text'\" style=\"display:inline-flex;align-items:center;gap:6px\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"6\" y=\"5\" width=\"12\" height=\"15\" rx=\"2\"/><path d=\"M9 5V3.5h6V5M9 11h6M9 15h4\"/><\/svg>\n                        <span>文本批量粘贴<\/span>\n                    <\/button>\n                <\/div>\n\n                <div v-if=\"ocrInputTab === 'screenshot'\" class=\"ocr-dropzone\" :class=\"{ dragover: ocrDragOver }\" @dragover.prevent=\"ocrDragOver = true\" @dragleave=\"ocrDragOver = false\" @drop.prevent=\"onOcrDrop($event)\">\n                    <strong style=\"font:700 14px var(--cjk);color:var(--text)\">拖入持仓截图，或按 Ctrl/Cmd + V 直接粘贴截图<\/strong>\n                    <p>建议截取包含「名称 / 持有金额 / 持有收益」的完整列表（最多 5 张；首次加载中文模型需 3–5 秒，之后可反复秒级识别）。<\/p>\n                    <input type=\"file\" ref=\"ocrFileInput\" accept=\"image/*\" multiple style=\"display:none\" @change=\"onOcrFilesChange($event)\">\n                    <div class=\"ocr-dropzone-actions\">\n                        <button type=\"button\" class=\"btn btn-primary\" :disabled=\"ocrBusy\" @click=\"triggerOcrFilePicker\">{{ ocrBusy ? '识别处理中…' : '选择持仓截图' }}<\/button>\n                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" v-if=\"ocrRows.length\" :disabled=\"ocrBusy\" @click=\"clearOcrRows\">清空列表<\/button>\n                    <\/div>\n                <\/div>\n\n                <div v-else>\n                    <label class=\"workspace-field\" for=\"ocr-paste-input\">支持直接粘贴一串 6 位基金代码（不填金额即一键自选），或每行按「代码/简称 金额 收益」录入\n                        <textarea id=\"ocr-paste-input\" class=\"workspace-textarea\" v-model=\"ocrPasteText\" placeholder=\"纯代码批量自选（空格/逗号/换行分隔均可）：&#10;005827 012414, 000216 008888&#10;&#10;或带金额建账（每行一只）：&#10;005827 10000 +1280&#10;易方达蓝筹精选混合 8500 -420.50\"><\/textarea>\n                    <\/label>\n                    <div class=\"modal-actions\" style=\"justify-content:flex-start;margin-top:6px\">\n                        <button type=\"button\" class=\"btn btn-primary btn-sm\" :disabled=\"!ocrPasteText.trim()\" @click=\"parsePastedHoldingsText\">解析文本到核对表<\/button>\n                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" v-if=\"ocrRows.length\" @click=\"clearOcrRows\">清空列表<\/button>\n                    <\/div>\n                <\/div>\n\n                <div class=\"ocr-progress-box\" v-if=\"ocrBusy\">\n                    <div class=\"ocr-progress-head\">\n                        <span>{{ ocrProgressLabel }}<\/span>\n                        <span>{{ ocrProgress }}%<\/span>\n                    <\/div>\n                    <div class=\"ocr-progress-track\"><div class=\"ocr-progress-fill\" :style=\"{ width: ocrProgress + '%' }\"><\/div><\/div>\n                <\/div>\n\n                <p class=\"detail-note detail-error\" v-if=\"ocrError\" role=\"alert\">{{ ocrError }}<\/p>\n\n                <div v-if=\"ocrRows.length\">\n                    <div class=\"ocr-mode-bar\">\n                        <div class=\"ocr-mode-radios\">\n                            <label><input type=\"radio\" value=\"value\" v-model=\"ocrAmountMode\"> 金额按「当前持有市值」反推投入（常见基金平台默认）<\/label>\n                            <label><input type=\"radio\" value=\"cost\" v-model=\"ocrAmountMode\"> 金额按「总投入成本」录入<\/label>\n                        <\/div>\n                        <div style=\"display:flex;align-items:center;gap:12px;flex-wrap:wrap\">\n                            <label style=\"display:inline-flex;align-items:center;gap:5px;cursor:pointer\"><input type=\"checkbox\" v-model=\"ocrOverwriteExisting\"> 覆盖同代码已有持仓<\/label>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"addBlankOcrRow\">+ 手工补一行<\/button>\n                        <\/div>\n                    <\/div>\n\n                    <div class=\"ocr-preview-wrap\">\n                        <table class=\"ocr-preview-table\">\n                            <thead>\n                                <tr>\n                                    <th>导入<\/th>\n                                    <th>基金代码 / 名称匹配<\/th>\n                                    <th>{{ ocrAmountMode === 'value' ? '持有金额(元)' : '总投入(元)' }}<\/th>\n                                    <th>累计收益(元)<\/th>\n                                    <th>折算投入 / 状态<\/th>\n                                    <th>操作<\/th>\n                                <\/tr>\n                            <\/thead>\n                            <tbody>\n                                <tr v-for=\"(row, rIdx) in ocrRows\" :key=\"row.id\">\n                                    <td><input type=\"checkbox\" v-model=\"row.selected\" :aria-label=\"'选择导入 ' + (row.code || row.rawName)\"><\/td>\n                                    <td>\n                                        <div style=\"display:flex;align-items:center;gap:4px;flex-wrap:wrap\">\n                                            <input type=\"text\" maxlength=\"6\" inputmode=\"numeric\" class=\"ocr-input-sm\" v-model=\"row.code\" @input=\"onOcrCodeInput(row)\" placeholder=\"6位代码\" :aria-label=\"'第' + (rIdx + 1) + '行基金代码'\">\n                                            <span class=\"ocr-conf-tag\" :class=\"row.confidence\">{{ row.confidence === 'high' ? '高匹配' : (row.confidence === 'medium' ? '待核对' : '请填代码') }}<\/span>\n                                            <span class=\"ocr-dup-tag\" v-if=\"isHoldingDuplicate(row.code)\">已有持仓<\/span>\n                                        <\/div>\n                                        <div style=\"margin-top:4px;font:600 12px var(--cjk);color:var(--text)\" v-if=\"row.name\">{{ row.name }}<\/div>\n                                        <small style=\"display:block;font-size:11px;color:var(--text-dim)\" v-if=\"row.rawName && row.rawName !== row.name\">识别文本：{{ row.rawName }}<\/small>\n                                        <select class=\"ocr-candidate-select\" v-if=\"row.candidates && row.candidates.length > 1\" :value=\"row.code\" @change=\"applyOcrCandidate(row, $event.target.value)\">\n                                            <option v-for=\"cand in row.candidates\" :key=\"cand.code\" :value=\"cand.code\">{{ cand.code }} {{ cand.name }} ({{ cand.score }}%)<\/option>\n                                        <\/select>\n                                    <\/td>\n                                    <td><input type=\"number\" step=\"0.01\" min=\"0\" class=\"ocr-input-sm ocr-input-num\" v-model=\"row.amount\" :aria-label=\"'第' + (rIdx + 1) + '行金额'\"><\/td>\n                                    <td><input type=\"number\" step=\"0.01\" class=\"ocr-input-sm ocr-input-num\" v-model=\"row.profit\" :aria-label=\"'第' + (rIdx + 1) + '行收益'\"><\/td>\n                                    <td>\n                                        <span :class=\"previewOcrRowStatus(row).valid ? '' : 'loss'\" style=\"font:600 12px var(--mono)\">{{ previewOcrRowStatus(row).text }}<\/span>\n                                    <\/td>\n                                    <td><button type=\"button\" class=\"btn btn-danger btn-sm\" @click=\"removeOcrRow(rIdx)\">删除<\/button><\/td>\n                                <\/tr>\n                            <\/tbody>\n                        <\/table>\n                    <\/div>\n\n                    <div class=\"modal-actions\">\n                        <button type=\"button\" class=\"btn btn-ghost\" @click=\"closeOcrImport\">取消<\/button>\n                        <button type=\"button\" class=\"btn btn-primary\" :disabled=\"ocrImporting || ocrSelectedValidCount === 0\" @click=\"confirmOcrImport\">\n                            {{ ocrImporting ? '正在校准净值并导入…' : ('确认导入所选 ' + ocrSelectedValidCount + ' 只基金') }}\n                        <\/button>\n                    <\/div>\n                <\/div>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <!-- 盘中快报 / 收盘日报卡 / 晚间净值对账分享卡弹窗 -->\n    <div class=\"modal-backdrop\" v-if=\"reportCardOpen\" @click.self=\"closeReportCard\" @keydown.esc=\"closeReportCard\" @keydown=\"trapFundDialog\">\n        <section class=\"holding-modal workspace-modal report-card-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"report-card-title\">\n            <div class=\"modal-header\">\n                <div>\n                    <span class=\"modal-kicker\">SHAREABLE RITUAL · 3:4 CARD<\/span>\n                    <h2 id=\"report-card-title\">{{ reportCardTab === 'fund' ? '单基今日估值卡（不含金额）' : (reportCardTab === 'closing' ? (isPostCloseSession ? '今日收盘估值卡' : '今日盘中估值卡') : (reportCardTab === 'evening' ? '今晚净值揭晓对账卡' : (reportCardTab === 'meditation' ? '回撤静坐室留念卡' : '定投 108 挑战念珠卡'))) }}<\/h2>\n                    <p>一键生成 1080×1440 高清分享图（默认仅展示涨跌与偏差%，不露任何金额，带站点名与日期）。<\/p>\n                <\/div>\n                <button type=\"button\" class=\"modal-close\" aria-label=\"关闭分享卡弹窗\" @click=\"closeReportCard\">×<\/button>\n            <\/div>\n            <div class=\"detail-body\">\n                <div class=\"detail-tabs\" role=\"group\" aria-label=\"卡片类型\">\n                    <button type=\"button\" v-if=\"singleFundCardCode\" :class=\"{active: reportCardTab === 'fund'}\" :aria-pressed=\"reportCardTab === 'fund'\" @click=\"reportCardTab = 'fund'\" style=\"display:inline-flex;align-items:center;gap:6px\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"2\"/><path d=\"M8 9h8M8 13h5\"/><\/svg>\n                        <span>单基今日卡<\/span>\n                    <\/button>\n                    <button type=\"button\" :class=\"{active: reportCardTab === 'closing'}\" :aria-pressed=\"reportCardTab === 'closing'\" @click=\"reportCardTab = 'closing'\" style=\"display:inline-flex;align-items:center;gap:6px\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M4 20h16\"/><rect x=\"6\" y=\"11\" width=\"3\" height=\"6\" rx=\"0.5\"/><rect x=\"10.5\" y=\"7\" width=\"3\" height=\"10\" rx=\"0.5\"/><rect x=\"15\" y=\"9\" width=\"3\" height=\"8\" rx=\"0.5\"/><\/svg>\n                        <span>{{ isPostCloseSession ? '收盘日报卡' : '盘中快报卡' }}<\/span>\n                    <\/button>\n                    <button type=\"button\" :class=\"{active: reportCardTab === 'evening'}\" :aria-pressed=\"reportCardTab === 'evening'\" @click=\"reportCardTab = 'evening'\" style=\"display:inline-flex;align-items:center;gap:6px\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z\"/><\/svg>\n                        <span>晚间净值对账卡<\/span>\n                    <\/button>\n                    <button type=\"button\" :class=\"{active: reportCardTab === 'meditation'}\" :aria-pressed=\"reportCardTab === 'meditation'\" @click=\"reportCardTab = 'meditation'\" style=\"display:inline-flex;align-items:center;gap:6px\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 4c2.2 2.8 3.2 5.4 3.2 8 0 2.5-1.4 4.5-3.2 5.5-1.8-1-3.2-3-3.2-5.5 0-2.6 1-5.2 3.2-8Z\"/><path d=\"M8.8 14.5C6.2 14.2 4 12.6 3 10c2.6-.2 4.8.8 6.2 2.4\"/><path d=\"M15.2 14.5c2.6-.3 4.8-1.9 5.8-4.5-2.6-.2-4.8.8-6.2 2.4\"/><path d=\"M5 19h14\"/><\/svg>\n                        <span>静坐留念卡<\/span>\n                    <\/button>\n                    <button type=\"button\" :class=\"{active: reportCardTab === 'dca108'}\" :aria-pressed=\"reportCardTab === 'dca108'\" @click=\"reportCardTab = 'dca108'\" style=\"display:inline-flex;align-items:center;gap:6px\">\n                        <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><circle cx=\"12\" cy=\"12\" r=\"7.5\" stroke-dasharray=\"2 3.2\"/><circle cx=\"12\" cy=\"4.5\" r=\"1.5\"/><\/svg>\n                        <span>定投 108 卡<\/span>\n                    <\/button>\n                <\/div>\n                <div class=\"report-card-layout\">\n                    <div class=\"report-card-canvas-wrap\">\n                        <canvas ref=\"reportCanvas\" class=\"report-card-canvas\" width=\"1080\" height=\"1440\"><\/canvas>\n                    <\/div>\n                    <div class=\"report-card-controls\">\n                        <div class=\"report-card-btns\">\n                            <button type=\"button\" class=\"btn btn-sm\" :class=\"reportCardTheme === 'dark' ? 'btn-primary' : 'btn-ghost'\" @click=\"reportCardTheme = 'dark'\">深绿金票根主题<\/button>\n                            <button type=\"button\" class=\"btn btn-sm\" :class=\"reportCardTheme === 'light' ? 'btn-primary' : 'btn-ghost'\" @click=\"reportCardTheme = 'light'\">暖纸清雅主题<\/button>\n                        <\/div>\n                        <label class=\"workspace-check\"><input type=\"checkbox\" v-model=\"reportCardHideAmounts\"> 隐去具体金额（仅展示收益率与穿透比例，适合公开发帖）<\/label>\n                        <p class=\"detail-note\" v-if=\"reportOverlapLoading\">正在补全持仓前十大重仓披露与沪深300基准…<\/p>\n                        <div class=\"report-card-btns\">\n                            <button type=\"button\" class=\"btn btn-primary\" @click=\"downloadReportCard\">下载高清 PNG<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost\" @click=\"copyReportCardImage\">复制图片<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost\" @click=\"copyReportCardText\">复制文字战报<\/button>\n                        <\/div>\n                        <label class=\"workspace-field\" for=\"report-text-preview\">文字摘要预览\n                            <textarea id=\"report-text-preview\" class=\"report-text-preview\" readonly :value=\"activeReportText\"><\/textarea>\n                        <\/label>\n                    <\/div>\n                <\/div>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <!-- 回撤静坐室弹窗 -->\n    <div class=\"modal-backdrop\" v-if=\"meditationOpen\" @click.self=\"closeMeditationRoom\" @keydown.esc=\"closeMeditationRoom\" @keydown=\"trapFundDialog\">\n        <section class=\"holding-modal workspace-modal meditation-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"meditation-title\">\n            <div class=\"modal-header\">\n                <div>\n                    <span class=\"modal-kicker\">CALM RETREAT · 60S BREATHING ROOM<\/span>\n                    <h2 id=\"meditation-title\">回撤静坐室 · {{ meditationRoomName }}<\/h2>\n                    <p>想赎回或割肉之前，先在这里安静坐满 60 秒、看完这三行数字再决定。<\/p>\n                <\/div>\n                <button type=\"button\" class=\"modal-close\" aria-label=\"关闭回撤静坐室\" @click=\"closeMeditationRoom\">×<\/button>\n            <\/div>\n            <div class=\"detail-body\">\n                <div class=\"meditation-rules-pill\">\n                    <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 4c2.2 2.8 3.2 5.4 3.2 8 0 2.5-1.4 4.5-3.2 5.5-1.8-1-3.2-3-3.2-5.5 0-2.6 1-5.2 3.2-8Z\"/><path d=\"M8.8 14.5C6.2 14.2 4 12.6 3 10c2.6-.2 4.8.8 6.2 2.4\"/><path d=\"M15.2 14.5c2.6-.3 4.8-1.9 5.8-4.5-2.6-.2-4.8.8-6.2 2.4\"/><path d=\"M5 19h14\"/><\/svg>\n                    <span>静室禁言 · 无评论区 · 无喊单 · 只安静同坐<\/span>\n                <\/div>\n\n                <div class=\"meditation-top-strip\">\n                    <div class=\"zen-alias-chip\">\n                        <span class=\"zen-avatar-dot\" :style=\"{ background: zenSelfAvatar.bg, color: zenSelfAvatar.color }\">{{ zenSelfAvatar.symbol }}<\/span>\n                        <span>你的静室代号：<b>{{ zenProfile.alias }}<\/b><\/span>\n                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"rerollMyZenAlias\">换个静室名<\/button>\n                    <\/div>\n                    <div style=\"display:flex;align-items:center;gap:12px;flex-wrap:wrap\">\n                        <label class=\"meditation-threshold-inline\">提醒阈值\n                            <select :value=\"calmThresholdPct\" @change=\"setCalmThreshold($event.target.value)\" aria-label=\"回撤提醒阈值\">\n                                <option value=\"-1\">-1.0%<\/option>\n                                <option value=\"-1.5\">-1.5%<\/option>\n                                <option value=\"-2\">-2.0%<\/option>\n                                <option value=\"-3\">-3.0%<\/option>\n                            <\/select>\n                        <\/label>\n                        <label class=\"workspace-field\" style=\"margin:0;flex:0 1 260px\">当前静室频道\n                            <select class=\"workspace-select\" v-model=\"meditationRoomCode\" @change=\"onMeditationRoomChange\">\n                                <option value=\"all\">全站静室（全部基民同坐）<\/option>\n                                <option v-for=\"opt in meditationRoomOptions\" :key=\"'med-room-' + opt.code\" :value=\"opt.code\">{{ opt.code }} {{ shortFundName(opt.name) }}{{ opt.pct !== null ? ' (' + formatSignedPercent(opt.pct) + ')' : '' }}<\/option>\n                            <\/select>\n                        <\/label>\n                    <\/div>\n                <\/div>\n\n                <div class=\"meditation-hall\">\n                    <div class=\"meditation-hall-head\">\n                        <span v-if=\"meditationOtherLiveCount > 0\">除你之外，此刻还有 <b>{{ meditationOtherLiveCount }}<\/b> 位同向基民在线（全站实时 <b>{{ meditationPresence.totalLiveCount }}<\/b> 位）<\/span>\n                        <span v-else>静室已为你点亮（此刻仅你 1 人在座）· 你已累计忍住 <b>{{ zenProfile.resistedCount }}<\/b> 次冲动<\/span>\n                        <span style=\"color:var(--text-secondary)\">今日全站已坐满 {{ meditationPresence.todayCompleted }} 人次<\/span>\n                    <\/div>\n                    <div class=\"sitters-grid\">\n                        <span v-for=\"(seat, sIdx) in meditationDisplaySitters\" :key=\"'seat-' + sIdx\" class=\"sitter-seat\" :class=\"{ self: seat.isSelf }\">\n                            <span class=\"zen-avatar-dot\" :style=\"{ background: seat.avatarObj.bg, color: seat.avatarObj.color, width: '20px', height: '20px', fontSize: '10.5px' }\">{{ seat.avatarObj.symbol }}<\/span>\n                            <span>{{ seat.alias }}{{ seat.isSelf ? ' (你)' : '' }}<\/span>\n                        <\/span>\n                    <\/div>\n                <\/div>\n\n                <div class=\"meditation-core-grid\">\n                    <div class=\"breath-panel\">\n                        <div class=\"breath-circle-wrap\">\n                            <svg viewBox=\"0 0 120 120\" aria-hidden=\"true\">\n                                <circle cx=\"60\" cy=\"60\" r=\"52\" fill=\"none\" stroke=\"rgba(245,241,230,0.18)\" stroke-width=\"6\"><\/circle>\n                                <circle cx=\"60\" cy=\"60\" r=\"52\" fill=\"none\" stroke=\"#C9A227\" stroke-width=\"6\" stroke-linecap=\"round\"\n                                        :stroke-dasharray=\"326.7\"\n                                        :stroke-dashoffset=\"(326.7 * meditationSecondsLeft / 60).toFixed(1)\"><\/circle>\n                            <\/svg>\n                            <div class=\"breath-orb\" :class=\"breathPhase.cls\">\n                                <span class=\"breath-seconds\">{{ meditationSecondsLeft }}s<\/span>\n                                <span class=\"breath-phase-label\">{{ breathPhase.label }}<\/span>\n                            <\/div>\n                        <\/div>\n                        <div style=\"display:flex;gap:8px;flex-wrap:wrap;justify-content:center\">\n                            <button type=\"button\" class=\"btn btn-primary btn-sm\" v-if=\"!meditationRunning && !meditationCompleted\" @click=\"startMeditationTimer\">{{ meditationSecondsLeft < 60 ? '继续静坐' : '开始 60 秒冷静期' }}<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" v-if=\"meditationRunning\" @click=\"pauseMeditationTimer\">暂停呼吸<\/button>\n                            <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"resetMeditationTimer\">重新计时<\/button>\n                        <\/div>\n                        <label class=\"workspace-check\" style=\"margin:0\"><input type=\"checkbox\" v-model=\"meditationSoundEnabled\"> 结束时轻响颂钵（不打扰环境）<\/label>\n                    <\/div>\n\n                    <div class=\"calm-three-lines\">\n                        <div class=\"calm-line-card\" v-for=\"(line, lIdx) in calmThreeLines\" :key=\"'line-' + lIdx\">\n                            <small>{{ line.label }}<\/small>\n                            <p>{{ line.text }}<\/p>\n                        <\/div>\n                    <\/div>\n                <\/div>\n\n                <div class=\"meditation-complete-box\" v-if=\"meditationCompleted\">\n                    <div>\n                        <strong style=\"display:inline-flex;align-items:center;gap:6px;font:700 14px var(--cjk);color:var(--text)\">\n                            <svg class=\"ui-icon\" viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M12 4c2.2 2.8 3.2 5.4 3.2 8 0 2.5-1.4 4.5-3.2 5.5-1.8-1-3.2-3-3.2-5.5 0-2.6 1-5.2 3.2-8Z\"/><path d=\"M8.8 14.5C6.2 14.2 4 12.6 3 10c2.6-.2 4.8.8 6.2 2.4\"/><path d=\"M15.2 14.5c2.6-.3 4.8-1.9 5.8-4.5-2.6-.2-4.8.8-6.2 2.4\"/><path d=\"M5 19h14\"/><\/svg>\n                            <span>你已安静坐满 60 秒 · 现在心情平复一点了吗？<\/span>\n                        <\/strong>\n                        <p style=\"margin:3px 0 0;font:500 12px var(--cjk);color:var(--text-secondary)\">如果仍决定调仓，也是深思后的决定；如果选择先拿着，就给自己记一次克制勋章。<\/p>\n                    <\/div>\n                    <div style=\"display:flex;gap:8px;flex-wrap:wrap\">\n                        <button type=\"button\" class=\"btn btn-primary\" @click=\"confirmHoldCalmly\">我今天先拿着（已忍住 {{ zenProfile.resistedCount }} 次冲动）<\/button>\n                        <button type=\"button\" class=\"btn btn-ghost\" @click=\"openReportCard('meditation')\">生成静坐留念卡<\/button>\n                    <\/div>\n                <\/div>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <!-- P1-3 可选端到端加密同步码弹窗（默认关闭，非账号系统，明示字段/存储位置/一键删除） -->\n    <div class=\"modal-backdrop\" v-if=\"syncModalOpen\" @click.self=\"closeSyncModal\" @keydown.esc=\"closeSyncModal\">\n        <section class=\"holding-modal sync-modal\" role=\"dialog\" aria-modal=\"true\" aria-labelledby=\"sync-modal-title\">\n            <div class=\"modal-header\">\n                <div>\n                    <span class=\"modal-kicker\">ENCRYPTED SYNC CODE · OPTIONAL<\/span>\n                    <h2 id=\"sync-modal-title\">加密同步码（免账号换机恢复）<\/h2>\n                    <p>默认完全关闭。仅在你主动点击生成时，才会在本机加密后暂存密文供换设备恢复。<\/p>\n                <\/div>\n                <button type=\"button\" class=\"modal-close\" @click=\"closeSyncModal\" aria-label=\"关闭加密同步码弹窗\">\n                    <svg viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" aria-hidden=\"true\"><path d=\"M6 6l12 12M18 6 6 18\" stroke-linecap=\"round\"/><\/svg>\n                <\/button>\n            <\/div>\n\n            <div class=\"sync-disclosure-box\">\n                <strong>开启前隐私与存储明示<\/strong>\n                <ul>\n                    <li><b>同步字段<\/b>：仅包含你录入的基金代码、名称、份额、总投入/成本价与自定义分组（不收集手机号、邮箱或任何账号信息）。<\/li>\n                    <li><b>加密与存储位置<\/b>：在你的浏览器内用 <code>AES-128-GCM<\/code> 加密后，仅将不可读密文暂存于本站服务器（最长保留 30 天自动清理）；<b>解密密钥只存在于同步码与二维码片段中，服务器无密钥、无法读取任何金额<\/b>。<\/li>\n                    <li><b>如何一键删除<\/b>：随时点击下方「一键删除云端密文」，立即物理清除服务器上的密文文件。<\/li>\n                <\/ul>\n            <\/div>\n\n            <div class=\"sync-section\">\n                <h3>1. 在当前设备生成同步码<\/h3>\n                <div class=\"sync-actions-row\">\n                    <button type=\"button\" class=\"btn btn-primary\" :disabled=\"syncBusy || demoMode || holdings.length === 0\" @click=\"generateEncryptedSyncCode\">{{ syncBusy ? '加密上传中…' : (syncCodeValue ? '更新加密同步码' : '我已知晓并生成加密同步码') }}<\/button>\n                    <button type=\"button\" class=\"btn btn-danger btn-sm\" v-if=\"syncCodeValue\" :disabled=\"syncBusy\" @click=\"deleteEncryptedSyncCode()\">一键删除云端密文<\/button>\n                <\/div>\n                <p class=\"detail-note\" v-if=\"demoMode || holdings.length === 0\">请先录入真实持仓后再生成同步码（示例组合不会同步）。<\/p>\n                <div class=\"sync-result-card\" v-if=\"syncCodeValue\">\n                    <div class=\"sync-code-row\">\n                        <code class=\"sync-code-text\" id=\"sync-code-output\">{{ syncCodeValue }}<\/code>\n                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"copySyncCode\">复制同步码<\/button>\n                        <button type=\"button\" class=\"btn btn-ghost btn-sm\" @click=\"copySyncLink\">复制换机链接<\/button>\n                    <\/div>\n                    <div class=\"sync-qr-wrap\" v-if=\"syncQrSvg\">\n                        <div class=\"sync-qr-box\" v-html=\"syncQrSvg\" aria-label=\"换机恢复二维码\"><\/div>\n                        <div class=\"sync-qr-meta\">\n                            <span>新设备扫码或粘贴同步码即可恢复全部持仓<\/span>\n                            <small v-if=\"syncExpiresAt\">云端密文有效期至：{{ syncExpiresAt.slice(0, 16).replace('T', ' ') }}（可随时一键删除）<\/small>\n                        <\/div>\n                    <\/div>\n                <\/div>\n            <\/div>\n\n            <div class=\"sync-section\">\n                <h3>2. 在新设备输入同步码恢复（或删除旧密文）<\/h3>\n                <div class=\"sync-restore-row\">\n                    <input type=\"text\" class=\"workspace-input\" v-model=\"syncRestoreInput\" placeholder=\"粘贴 HV1-xxxx-xxxx 同步码或完整换机链接\" aria-label=\"输入加密同步码\">\n                    <button type=\"button\" class=\"btn btn-primary btn-sm\" :disabled=\"syncBusy || !syncRestoreInput.trim()\" @click=\"restoreFromSyncCode\">本机解密并恢复<\/button>\n                    <button type=\"button\" class=\"btn btn-danger btn-sm\" :disabled=\"syncBusy || !syncRestoreInput.trim()\" @click=\"deleteEncryptedSyncCode(syncRestoreInput)\">删除该码云端密文<\/button>\n                <\/div>\n                <p class=\"detail-note detail-error\" v-if=\"syncError\" role=\"alert\">{{ syncError }}<\/p>\n            <\/div>\n        <\/section>\n    <\/div>\n\n    <!-- Toast -->\n    <div class=\"toast-container\" role=\"status\" aria-live=\"polite\" aria-atomic=\"true\">\n        <div v-for=\"t in toasts\" :key=\"t.id\" class=\"toast\" :class=\"t.type\">{{ t.message }}<\/div>\n    <\/div>\n";}})();
;
// 分组、备份与真实采样档案；继续使用浏览器本地存储，不改变持仓计算口径。
const FUND_WORKSPACE_KEY = 'fund_workspace_v1';
const CLEARED_POSITIONS_KEY = 'fund_cleared_positions_v1';
const FUND_ARCHIVE_DAYS = 90;
const TX_DIRECT_QUOTE_BASE = 'https://qt.gtimg.cn/q=';
const TX_KLINE_API_BASE = 'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get';
const FUND_STRUCTURAL_CACHE_KEY = 'fund_structural_profiles_v1';
const FUND_CALIBRATION_CACHE_KEY = 'fund_calibration_cache_v1';
const FUND_STRUCTURAL_TTL = 12 * 60 * 60 * 1000;
const FUND_CALIBRATION_TTL = 6 * 60 * 60 * 1000;
const HK_DELAY_THRESHOLD = 180 * 1000;
const US_QUOTE_MAX_AGE = 36 * 60 * 60 * 1000;
const KLINE_CACHE_TTL = 6 * 60 * 60 * 1000;
const STYLE_FACTOR_ETFS = [
    { code: '510300', symbol: 'sh510300', name: '沪深300ETF' },
    { code: '563300', symbol: 'sh563300', name: '中证2000ETF' },
    { code: '511380', symbol: 'sh511380', name: '可转债ETF' },
    { code: '511260', symbol: 'sh511260', name: '十年国债ETF' }
];

const structuralProfileCache = new Map();
const structuralProfileInFlight = new Map();
const calibrationCache = new Map();
const calibrationInFlight = new Map();
const serverReviewCache = new Map();
const serverDrawdownCache = new Map();
const klineReturnCache = new Map();
const klineInFlight = new Map();

function seedFromCatalogSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object' || !snapshot.funds || typeof snapshot.funds !== 'object') return 0;
    const now = fundNow();
    let count = 0;
    for (const [code, item] of Object.entries(snapshot.funds)) {
        if (!/^\d{6}$/.test(code) || !item || typeof item !== 'object') continue;
        const existingMem = structuralProfileCache.get(code);
        if (!existingMem || now - Number(existingMem.fetchedAt || 0) >= FUND_STRUCTURAL_TTL) {
            structuralProfileCache.set(code, {
                code,
                fundName: item.name || '',
                disclosure: item.disclosure || null,
                stockRatio: nullableNum(item.stockRatio),
                fundRatio: nullableNum(item.fundRatio),
                cashRatio: nullableNum(item.cashRatio),
                allocDate: item.allocDate || null,
                ftype: item.ftype || '',
                indexCode: item.indexCode || '',
                indexName: item.indexName || '',
                fetchedAt: now
            });
        }
        if (item.calibration && typeof item.calibration === 'object') {
            const existingCal = calibrationCache.get(code);
            if (!existingCal || now - Number(existingCal.calibratedAt || 0) >= FUND_CALIBRATION_TTL) {
                calibrationCache.set(code, {
                    ...item.calibration,
                    calibratedAt: item.calibration.calibratedAt || now
                });
            }
        }
        if (item.backtestReview || (Array.isArray(item.liveReview) && item.liveReview.length)) {
            serverReviewCache.set(code, {
                backtestReview: item.backtestReview || null,
                liveReview: Array.isArray(item.liveReview) ? item.liveReview : []
            });
        }
        if (item.drawdownRecovery && typeof item.drawdownRecovery === 'object') {
            serverDrawdownCache.set(code, item.drawdownRecovery);
        }
        count++;
    }
    return count;
}

function getServerFundReview(code) {
    return serverReviewCache.get(code) || null;
}

function getServerFundDrawdown(code) {
    return serverDrawdownCache.get(code) || null;
}

function readLocalJsonCache(key) {
    if (typeof localStorage === 'undefined') return {};
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch { return {}; }
}

function writeLocalJsonCache(key, mapObj, maxEntries = 120) {
    if (typeof localStorage === 'undefined') return;
    try {
        const entries = Object.entries(mapObj)
            .filter(([, v]) => v && typeof v === 'object')
            .sort((a, b) => Number(b[1].fetchedAt || b[1].calibratedAt || 0) - Number(a[1].fetchedAt || a[1].calibratedAt || 0))
            .slice(0, maxEntries);
        localStorage.setItem(key, JSON.stringify(Object.fromEntries(entries)));
    } catch {}
}

function txQuoteTimeoutMs() {
    return typeof FETCH_TIMEOUT === 'number' ? Math.min(3000, FETCH_TIMEOUT) : 3000;
}

function cnDelayThresholdMs() {
    return typeof ESTIMATE_DELAY_THRESHOLD === 'number' ? ESTIMATE_DELAY_THRESHOLD : 90 * 1000;
}

function validFundDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function validateGroupName(value) {
    const name = String(value || '').trim();
    if (!name || name.length > 20 || ['全部', '未分组', '*'].includes(name)) {
        throw new Error('分组名称需为 1–20 个字，且不能使用“全部”或“未分组”');
    }
    return name;
}

function readFundWorkspace() {
    const raw = localStorage.getItem(FUND_WORKSPACE_KEY);
    if (!raw) return { groups: [], archive: {} };
    const data = JSON.parse(raw);
    return { groups: validateFundGroups(data.groups), archive: validateFundArchive(data.archive) };
}

function validateFundGroups(groups) {
    if (!Array.isArray(groups) || groups.length > 50) throw new Error('分组数据无效，最多支持 50 个分组');
    return [...new Set(groups.map(validateGroupName))];
}

function validateFundArchive(archive) {
    if (!archive || typeof archive !== 'object' || Array.isArray(archive)
        || Object.keys(archive).length > 200) throw new Error('行情档案格式无效');
    const result = {};
    function point(p, date, official) {
        if (!p || !Number.isFinite(p.nav) || p.nav <= 0
            || !(p.percent === null || Number.isFinite(p.percent))) throw new Error('行情档案包含无效净值或涨跌');
        if (!official && (!parseEstimateTimestamp(p.quoteTime) || p.quoteTime.slice(0, 10) !== date)) {
            throw new Error('估值时间与档案日期不一致');
        }
        return { nav: p.nav, percent: p.percent, quoteTime: official ? date : p.quoteTime,
            source: String(p.source || '').slice(0, 40), receivedAt: Number.isFinite(p.receivedAt) ? p.receivedAt : null };
    }
    for (const [code, entry] of Object.entries(archive)) {
        if (!/^\d{6}$/.test(code) || !entry || !Array.isArray(entry.days)
            || entry.days.length > FUND_ARCHIVE_DAYS || !Array.isArray(entry.intraday)
            || entry.intraday.length > 300) throw new Error('行情档案代码或数量无效');
        const dates = new Set();
        const days = entry.days.map(day => {
            if (!validFundDate(day.date) || dates.has(day.date)) throw new Error('行情档案日期无效或重复');
            dates.add(day.date);
            return { date: day.date, estimate: day.estimate ? point(day.estimate, day.date, false) : null,
                official: day.official ? point(day.official, day.date, true) : null };
        }).sort((a, b) => a.date.localeCompare(b.date));
        const intraday = entry.intraday.map(p => point(p, String(p.quoteTime).slice(0, 10), false))
            .sort((a, b) => a.quoteTime.localeCompare(b.quoteTime));
        result[code] = { days, intraday };
    }
    return result;
}

// 每分钟保留一个实际收到的估值，另存每日末次估值和正式净值；正式净值不能覆盖估值。
function recordFundObservation(archive, code, data) {
    if (!/^\d{6}$/.test(code) || !data || !(data.gsz > 0) || !Number.isFinite(data.gsz)
        || !validFundDate(data.valueDate)) return false;
    const official = data.source === 'official';
    if (!official && (!parseEstimateTimestamp(data.gztime) || data.gztime.slice(0, 10) !== data.valueDate)) return false;
    const entry = archive[code] || (archive[code] = { days: [], intraday: [] });
    let day = entry.days.find(item => item.date === data.valueDate);
    if (!day) {
        day = { date: data.valueDate, estimate: null, official: null };
        entry.days.push(day);
        entry.days.sort((a, b) => a.date.localeCompare(b.date));
        entry.days = entry.days.slice(-FUND_ARCHIVE_DAYS);
    }
    const kind = official ? 'official' : 'estimate';
    const p = { nav: data.gsz, percent: nullableNum(data.gszzl), source: data.source,
        quoteTime: official ? data.valueDate : data.gztime, receivedAt: data.receivedAt || data.fetchedAt || fundNow() };
    const previous = day[kind];
    if (previous && ((!official && previous.quoteTime > p.quoteTime)
        || (previous.nav === p.nav && previous.percent === p.percent && previous.quoteTime === p.quoteTime && previous.source === p.source))) return false;
    day[kind] = p;
    if (!official) {
        const latestDate = entry.intraday.length ? entry.intraday[entry.intraday.length - 1].quoteTime.slice(0, 10) : '';
        if (data.valueDate >= latestDate) {
            entry.intraday = entry.intraday.filter(item => item.quoteTime.slice(0, 10) === data.valueDate
                && item.quoteTime.slice(0, 16) !== p.quoteTime.slice(0, 16));
            entry.intraday.push(p);
            entry.intraday.sort((a, b) => a.quoteTime.localeCompare(b.quoteTime));
            entry.intraday = entry.intraday.slice(-300);
        }
    }
    return true;
}

function fundReviewRows(entry) {
    return (entry ? entry.days : []).filter(day => day.estimate).slice().reverse().map(day => ({
        ...day,
        deviation: day.official ? (day.estimate.nav / day.official.nav - 1) * 100 : null
    }));
}

function mergeFundReviewRows(localEntry, serverLiveRows = []) {
    const byDate = new Map();
    for (const row of fundReviewRows(localEntry)) {
        byDate.set(row.date, { ...row, origin: 'local' });
    }
    if (Array.isArray(serverLiveRows)) {
        for (const r of serverLiveRows) {
            if (!r || !validFundDate(r.date) || byDate.has(r.date)) continue;
            const estNav = nullableNum(r.estNav);
            if (!(estNav > 0)) continue;
            const officialNav = nullableNum(r.officialNav);
            const dev = nullableNum(r.deviation) !== null
                ? Number(r.deviation)
                : (officialNav > 0 ? (estNav / officialNav - 1) * 100 : null);
            byDate.set(r.date, {
                date: r.date,
                estimate: {
                    nav: estNav,
                    percent: nullableNum(r.estPct),
                    quoteTime: r.estTime || `${r.date} 15:00:00`,
                    source: r.estSource || 'server-close'
                },
                official: officialNav > 0 ? {
                    nav: officialNav,
                    percent: nullableNum(r.officialPct),
                    quoteTime: r.date,
                    source: 'official'
                } : null,
                deviation: dev,
                origin: 'server'
            });
        }
    }
    return [...byDate.values()].sort((a, b) => b.date.localeCompare(a.date));
}

function validateClearedPositions(list) {
    if (list === undefined || list === null) return [];
    if (!Array.isArray(list) || list.length > 200) throw new Error('已清仓记录格式无效，最多支持 200 条');
    return list.map((item, idx) => {
        if (!item || !/^\d{6}$/.test(String(item.code || ''))) throw new Error('已清仓记录包含无效基金代码');
        const costAmount = Number(item.costAmount);
        const realizedProfit = Number(item.realizedProfit);
        if (!Number.isFinite(costAmount) || costAmount < 0 || !Number.isFinite(realizedProfit)) {
            throw new Error(`${item.code} 的已清仓金额无效`);
        }
        const redeemAmount = Number.isFinite(Number(item.redeemAmount))
            ? Number(item.redeemAmount)
            : Math.round((costAmount + realizedProfit) * 100) / 100;
        const rec = {
            id: String(item.id || `clr-${idx}-${item.code}`).slice(0, 80),
            code: String(item.code),
            name: String(item.name || '').slice(0, 120),
            costAmount,
            realizedProfit,
            redeemAmount,
            clearedDate: validFundDate(item.clearedDate) ? item.clearedDate : '',
            clearedAt: typeof item.clearedAt === 'string' ? item.clearedAt.slice(0, 40) : '',
            group: typeof item.group === 'string' ? item.group.slice(0, 40) : ''
        };
        if (item.snapshot && typeof item.snapshot === 'object' && /^\d{6}$/.test(String(item.snapshot.code || ''))) {
            rec.snapshot = { ...item.snapshot, code: String(item.snapshot.code) };
        }
        return rec;
    });
}

function parseFundBackup(text) {
    if (text.length > 5 * 1024 * 1024) throw new Error('备份文件超过 5 MB');
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('文件不是有效的 JSON 备份'); }
    if (!data || data.format !== 'fund-portfolio' || data.version !== 1) throw new Error('请选择本页面导出的 v1 备份文件');
    const groups = validateFundGroups(data.groups);
    if (!Array.isArray(data.holdings) || data.holdings.length > 200) throw new Error('持仓列表无效，最多支持 200 只');
    const seen = new Set();
    const holdings = data.holdings.map(item => {
        if (!item || !/^\d{6}$/.test(item.code) || seen.has(item.code)) throw new Error('基金代码无效或重复');
        seen.add(item.code);
        for (const key of ['shares', 'costPrice', 'costAmount']) {
            if (!Number.isFinite(item[key]) || item[key] < 0) throw new Error(`${item.code} 的份额或成本无效`);
        }
        if (item.group && !groups.includes(item.group)) throw new Error(`${item.code} 的分组不存在`);
        const holding = { code: item.code, name: String(item.name || '').slice(0, 120),
            shares: item.shares, costPrice: item.costPrice, costAmount: item.costAmount, group: item.group || '' };
        for (const key of ['baselineNAV', 'baselineProfit']) {
            if (item[key] !== undefined) {
                if (!Number.isFinite(item[key])) throw new Error(`${item.code} 的基准数据无效`);
                holding[key] = item[key];
            }
        }
        if (item.inputMode === 'amount') holding.inputMode = 'amount';
        for (const key of ['createdAt', 'updatedAt', 'baselineAt']) {
            if (typeof item[key] === 'string') holding[key] = item[key].slice(0, 40);
        }
        if (typeof item.baselineUsesYesterdayNAV === 'boolean') holding.baselineUsesYesterdayNAV = item.baselineUsesYesterdayNAV;
        return holding;
    });
    const archive = validateFundArchive(data.archive);
    if (!Array.isArray(data.history) || data.history.length > 180) throw new Error('组合历史格式无效');
    const history = data.history.map(p => {
        if (!p || !validFundDate(p.date) || !['value', 'cost', 'cumProfit', 'cumReturn'].every(key => Number.isFinite(p[key]))) {
            throw new Error('组合历史包含无效数值');
        }
        return { date: p.date, value: p.value, cost: p.cost, cumProfit: p.cumProfit, cumReturn: p.cumReturn };
    });
    if (data.clearedPositions !== undefined) {
        const clearedPositions = validateClearedPositions(data.clearedPositions);
        return { groups, holdings, archive, history, clearedPositions };
    }
    return { groups, holdings, archive, history };
}

function mergeFundBackup(current, incoming, overwrite = false) {
    const holdings = current.holdings.map(item => ({ ...item }));
    incoming.holdings.forEach(item => {
        const index = holdings.findIndex(h => h.code === item.code);
        if (index < 0) holdings.push(item);
        else if (overwrite) holdings[index] = item;
    });
    if (holdings.length > 200) throw new Error('合并后超过 200 只基金');
    const groups = validateFundGroups([...new Set([...current.groups, ...incoming.groups])]);
    const archive = JSON.parse(JSON.stringify(current.archive));
    for (const [code, entry] of Object.entries(incoming.archive)) {
        if (archive[code] && !overwrite) continue;
        archive[code] = entry;
    }
    if (Object.keys(archive).length > 200) throw new Error('合并后的行情档案超过 200 只');
    // 组合不同不能拼接收益曲线；仅在空组合恢复时恢复备份中的组合快照。
    const merged = { holdings, groups, archive, history: current.holdings.length ? current.history : incoming.history };
    if (Array.isArray(current.clearedPositions) || Array.isArray(incoming.clearedPositions)) {
        const byId = new Map();
        (Array.isArray(current.clearedPositions) ? current.clearedPositions : []).forEach(r => { if (r && r.id) byId.set(r.id, { ...r }); });
        (Array.isArray(incoming.clearedPositions) ? incoming.clearedPositions : []).forEach(r => {
            if (r && r.id && (!byId.has(r.id) || overwrite)) byId.set(r.id, { ...r });
        });
        merged.clearedPositions = [...byId.values()]
            .sort((a, b) => String(b.clearedAt || b.clearedDate || '').localeCompare(String(a.clearedAt || a.clearedDate || '')))
            .slice(0, 200);
    }
    return merged;
}

// 导入多项本地数据时失败回滚，不能显示“成功”却只保存了一半。
function commitFundBackup(state) {
    const writes = [[STORAGE_KEY, JSON.stringify(state.holdings)],
        [FUND_WORKSPACE_KEY, JSON.stringify({ groups: state.groups, archive: state.archive })],
        [HISTORY_KEY, JSON.stringify(state.history)]];
    if (Array.isArray(state.clearedPositions)) {
        writes.push([CLEARED_POSITIONS_KEY, JSON.stringify(state.clearedPositions)]);
    }
    const previous = writes.map(([key]) => [key, localStorage.getItem(key)]);
    try { writes.forEach(([key, value]) => localStorage.setItem(key, value)); }
    catch (error) {
        previous.forEach(([key, value]) => {
            try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch {}
        });
        throw new Error('本地空间不足或不可写，导入未完成，请先导出备份');
    }
}

async function fetchFundMobileData(endpoint, code, extra = {}) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
    try {
        const params = new URLSearchParams({ FCODE: code, plat: 'Android', appType: 'ttjj', product: 'EFund', Version: '1', deviceid: 'local', ...extra });
        const response = await fetch(`https://fundmobapi.eastmoney.com/FundMNewApi/${endpoint}?${params}`, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(`接口返回 ${response.status}`);
        const data = await response.json();
        if (data.Success !== true || data.ErrCode !== 0) throw new Error('接口暂未提供有效数据');
        return data;
    } finally { clearTimeout(timeout); }
}

function normalizeFundHistory(payload) {
    if (!payload || !Array.isArray(payload.Datas)) throw new Error('历史净值格式异常');
    const dates = new Map();
    payload.Datas.forEach(row => {
        const nav = nullableNum(row.DWJZ);
        if (validFundDate(row.FSRQ) && nav > 0) dates.set(row.FSRQ, {
            date: row.FSRQ, nav, percent: nullableNum(row.JZZZL)
        });
    });
    return [...dates.values()].sort((a, b) => a.date.localeCompare(b.date));
}

const INDEX_QUOTE_EXACT_MAP = {
    '000300': { txSymbol: 'sh000300', klineSymbol: 'sh000300', market: 'CN', isProxyETF: false },
    '000905': { txSymbol: 'sh000905', klineSymbol: 'sh000905', market: 'CN', isProxyETF: false },
    '000852': { txSymbol: 'sh000852', klineSymbol: 'sh000852', market: 'CN', isProxyETF: false },
    '000016': { txSymbol: 'sh000016', klineSymbol: 'sh000016', market: 'CN', isProxyETF: false },
    '000688': { txSymbol: 'sh000688', klineSymbol: 'sh000688', market: 'CN', isProxyETF: false },
    '000991': { txSymbol: 'sh000991', klineSymbol: 'sh000991', market: 'CN', isProxyETF: false },
    '000932': { txSymbol: 'sh000932', klineSymbol: 'sh000932', market: 'CN', isProxyETF: false },
    '000922': { txSymbol: 'sh000922', klineSymbol: 'sh000922', market: 'CN', isProxyETF: false },
    HSTECH: { txSymbol: 'r_hkHSTECH', klineSymbol: 'hkHSTECH', market: 'HK', isProxyETF: false },
    HSI: { txSymbol: 'r_hkHSI', klineSymbol: 'hkHSI', market: 'HK', isProxyETF: false },
    HSCEI: { txSymbol: 'r_hkHSCEI', klineSymbol: 'hkHSCEI', market: 'HK', isProxyETF: false },
    H30007: { txSymbol: 'sh516920', klineSymbol: 'sh516920', market: 'CN', isProxyETF: true },
    '930652': { txSymbol: 'sz159997', klineSymbol: 'sz159997', market: 'CN', isProxyETF: true },
    '930651': { txSymbol: 'sz159998', klineSymbol: 'sz159998', market: 'CN', isProxyETF: true },
    '931594': { txSymbol: 'sh562420', klineSymbol: 'sh562420', market: 'CN', isProxyETF: true },
    AU9999: { txSymbol: 'sz159937', klineSymbol: 'sz159937', market: 'CN', isProxyETF: true }
};

function resolveStockQuoteMeta(rawCode, rawExch) {
    const code = String(rawCode || '').trim();
    const exch = rawExch === undefined || rawExch === null ? '' : String(rawExch).trim();
    if (!code || exch === '--') return { symbol: null, txSymbol: null, klineSymbol: null, market: null };
    if (exch === '116' || (!exch && /^\d{5}$/.test(code))) {
        const hkCode = code.padStart(5, '0');
        return { symbol: null, txSymbol: 'r_hk' + hkCode, klineSymbol: 'hk' + hkCode, market: 'HK' };
    }
    if (exch === '105' || exch === '106' || exch === '107') {
        const ticker = code.split('.')[0].trim().toUpperCase();
        if (/^[A-Z]{1,8}$/.test(ticker)) {
            return { symbol: null, txSymbol: 'us' + ticker, klineSymbol: null, market: 'US' };
        }
        return { symbol: null, txSymbol: null, klineSymbol: null, market: null };
    }
    let symbol = null;
    if (/^6\d{5}$/.test(code)) symbol = 'sh' + code;
    else if (/^[03]\d{5}$/.test(code)) symbol = 'sz' + code;
    else if (/^(?:[48]\d{5}|92\d{4})$/.test(code)) symbol = 'bj' + code;
    const klineSymbol = symbol && !symbol.startsWith('bj') ? symbol : null;
    return { symbol, txSymbol: symbol, klineSymbol, market: symbol ? 'CN' : null };
}

function resolveIndexQuoteTarget(indexCode, indexName = '') {
    const code = String(indexCode || '').trim().toUpperCase();
    if (!code || code === '--') return null;
    if (INDEX_QUOTE_EXACT_MAP[code]) return { ...INDEX_QUOTE_EXACT_MAP[code], indexCode: code, indexName };
    if (/^(?:399\d{3}|98\d{4})$/.test(code)) {
        return { txSymbol: 'sz' + code, klineSymbol: 'sz' + code, market: 'CN', isProxyETF: false, indexCode: code, indexName };
    }
    if (/^899\d{3}$/.test(code)) {
        return { txSymbol: 'bj' + code, klineSymbol: null, market: 'CN', isProxyETF: false, indexCode: code, indexName };
    }
    if (/^000\d{3}$/.test(code)) {
        return { txSymbol: 'sh' + code, klineSymbol: 'sh' + code, market: 'CN', isProxyETF: false, indexCode: code, indexName };
    }
    return null;
}

function normalizeFundHoldings(payload) {
    if (!payload || !payload.Datas || !Array.isArray(payload.Datas.fundStocks)) throw new Error('披露持仓格式异常');
    const rawEtfCode = String(payload.Datas.ETFCODE || '').trim();
    const etfCode = /^\d{6}$/.test(rawEtfCode) ? rawEtfCode : '';
    const etfSymbol = etfCode ? (etfCode.startsWith('5') ? 'sh' + etfCode : (etfCode.startsWith('1') ? 'sz' + etfCode : null)) : null;
    const rows = payload.Datas.fundStocks.slice(0, 10).map(row => {
        const code = String(row.GPDM || '').trim();
        const meta = resolveStockQuoteMeta(code, row.NEWTEXCH);
        const weight = nullableNum(row.JZBL);
        return { code, name: String(row.GPJC || code), weight: weight !== null && weight >= 0 && weight <= 100 ? weight : null, ...meta };
    });
    return { date: validFundDate(payload.Expansion) ? payload.Expansion : null, rows,
        linkedETF: payload.Datas.ETFSHORTNAME || '', etfCode, etfSymbol, receivedAt: fundNow() };
}

function parseTencentQuoteTimestamp(rawTime, symbol) {
    const str = String(rawTime || '').trim();
    let normalized = '';
    if (/^\d{14}$/.test(str)) {
        normalized = `${str.slice(0, 4)}-${str.slice(4, 6)}-${str.slice(6, 8)} ${str.slice(8, 10)}:${str.slice(10, 12)}:${str.slice(12, 14)}`;
        return { time: normalized, timestamp: parseEstimateTimestamp(normalized), market: 'CN' };
    }
    const slashMatch = str.match(/^(\d{4})\/(\d{2})\/(\d{2})\s+(\d{2}:\d{2}:\d{2})$/);
    if (slashMatch) {
        normalized = `${slashMatch[1]}-${slashMatch[2]}-${slashMatch[3]} ${slashMatch[4]}`;
        return { time: normalized, timestamp: parseEstimateTimestamp(normalized), market: 'HK' };
    }
    const dashMatch = str.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2}:\d{2})$/);
    if (dashMatch) {
        normalized = `${dashMatch[1]} ${dashMatch[2]}`;
        const isUS = String(symbol || '').startsWith('us');
        const ts = isUS ? Date.parse(`${dashMatch[1]}T${dashMatch[2]}-05:00`) : parseEstimateTimestamp(normalized);
        return { time: normalized, timestamp: Number.isFinite(ts) ? ts : null, market: isUS ? 'US' : 'CN' };
    }
    return null;
}

function parseTencentSecurityQuotes(text, receivedAt = fundNow()) {
    const quotes = {};
    for (const match of String(text || '').matchAll(/v_([A-Za-z0-9_]+)="([^"]*)";/g)) {
        const key = match[1];
        if (key.startsWith('s_') || key === 'pv_none_match') continue;
        const fields = match[2].split('~');
        if (fields.length < 32) continue;
        const price = nullableNum(fields[3]);
        const prevClose = nullableNum(fields[4]);
        const parsedTime = parseTencentQuoteTimestamp(fields[30], key);
        if (!(price > 0) || !(prevClose > 0) || !parsedTime || parsedTime.timestamp === null) continue;
        const percent = (price / prevClose - 1) * 100;
        let iopv = null;
        let prevNav = null;
        let iopvPercent = null;
        if (String(fields[61] || '').trim() === 'ETF') {
            const rawIopv = nullableNum(fields[78]);
            const rawPrevNav = nullableNum(fields[81]);
            if (rawIopv > 0 && rawPrevNav > 0) {
                const pct = (rawIopv / rawPrevNav - 1) * 100;
                if (Math.abs(pct - percent) <= 6) {
                    iopv = rawIopv;
                    prevNav = rawPrevNav;
                    iopvPercent = pct;
                }
            }
        }
        quotes[key] = {
            symbol: key,
            name: String(fields[1] || '').trim(),
            price,
            prevClose,
            percent,
            iopv,
            prevNav,
            iopvPercent,
            market: parsedTime.market,
            time: parsedTime.time,
            timestamp: parsedTime.timestamp,
            receivedAt
        };
    }
    return quotes;
}

async function fetchTencentQuoteChunk(chunkSymbols) {
    if (!chunkSymbols.length || typeof fetch !== 'function') return {};
    const joined = chunkSymbols.join(',');
    const proxyBase = typeof TX_QUOTE_PROXY_BASE === 'string' ? TX_QUOTE_PROXY_BASE : '/api/tx-quote';
    const urls = [`${proxyBase}/${joined}`, `${TX_DIRECT_QUOTE_BASE}${joined}`];
    let lastError;
    for (let i = 0; i < urls.length; i++) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), i === 0 ? txQuoteTimeoutMs() : (typeof FETCH_TIMEOUT === 'number' ? FETCH_TIMEOUT : 8000));
        try {
            const response = await fetch(urls[i], { cache: 'no-store', signal: controller.signal });
            if (!response.ok) throw new Error(`腾讯行情接口返回 ${response.status}`);
            const text = new TextDecoder('gb18030').decode(await response.arrayBuffer());
            const parsed = parseTencentSecurityQuotes(text);
            if (!Object.keys(parsed).length) throw new Error('腾讯行情暂无有效记录');
            return parsed;
        } catch (err) {
            lastError = err;
        } finally {
            clearTimeout(timeout);
        }
    }
    throw lastError || new Error('腾讯行情请求失败');
}

async function fetchTencentSecurityQuotes(symbols) {
    const unique = [...new Set((Array.isArray(symbols) ? symbols : []).filter(Boolean))];
    if (!unique.length) return {};
    const chunks = [];
    for (let i = 0; i < unique.length; i += 50) {
        chunks.push(unique.slice(i, i + 50));
    }
    const results = await Promise.allSettled(chunks.map(chunk => fetchTencentQuoteChunk(chunk)));
    const merged = {};
    let hasSuccess = false;
    let firstError = null;
    for (const res of results) {
        if (res.status === 'fulfilled') {
            hasSuccess = true;
            Object.assign(merged, res.value);
        } else if (!firstError) {
            firstError = res.reason;
        }
    }
    if (!hasSuccess && firstError) throw firstError;
    return merged;
}

function parseHoldingQuotes(text, receivedAt = fundNow()) {
    const quotes = {};
    for (const match of text.matchAll(/var hq_str_((?:sh|sz|bj)\d{6})="([^"]*)"/g)) {
        const fields = match[2].split(',');
        const previous = nullableNum(fields[2]), current = nullableNum(fields[3]);
        const time = `${fields[30]} ${fields[31]}`;
        if (!(previous > 0) || !(current > 0) || !parseEstimateTimestamp(time)) continue;
        quotes[match[1]] = { percent: (current / previous - 1) * 100, time, market: 'CN', receivedAt };
    }
    return quotes;
}

async function fetchHoldingQuotes(rows) {
    const list = Array.isArray(rows) ? rows : [];
    const txSymbols = [...new Set(list.map(row => row.txSymbol || row.symbol).filter(Boolean))];
    const sinaSymbols = [...new Set(list.map(row => row.symbol).filter(Boolean))];
    if (!txSymbols.length && !sinaSymbols.length) return {};
    if (txSymbols.length) {
        try {
            const txQuotes = await fetchTencentSecurityQuotes(txSymbols);
            list.forEach(row => {
                if (row.symbol && row.txSymbol && txQuotes[row.txSymbol] && !txQuotes[row.symbol]) {
                    txQuotes[row.symbol] = txQuotes[row.txSymbol];
                }
            });
            if (Object.keys(txQuotes).length) return txQuotes;
        } catch {}
    }
    if (!sinaSymbols.length) return {};
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
    try {
        const response = await fetch(SINA_PROXY_BASE + '/' + sinaSymbols.join(','), { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('重仓股票行情请求失败');
        return parseHoldingQuotes(new TextDecoder('gb18030').decode(await response.arrayBuffer()));
    } finally { clearTimeout(timeout); }
}

function isSecurityQuoteUsable(quote, marketHint, today, now, marketOpen) {
    if (!quote || !Number.isFinite(quote.percent)) return false;
    const market = quote.market || marketHint || 'CN';
    const ts = Number.isFinite(quote.timestamp) ? quote.timestamp : parseEstimateTimestamp(quote.time);
    if (market === 'US') {
        return ts !== null && (now - ts) >= -12 * 3600 * 1000 && (now - ts) <= US_QUOTE_MAX_AGE;
    }
    if (!quote.time || quote.time.slice(0, 10) !== today) return false;
    if (typeof marketOpen === 'object' && marketOpen !== null) {
        const sessionActive = market === 'HK' ? Boolean(marketOpen.hk) : Boolean(marketOpen.cn);
        const threshold = market === 'HK' ? HK_DELAY_THRESHOLD : cnDelayThresholdMs();
        return !(sessionActive && ts && now - ts >= threshold);
    }
    const threshold = market === 'HK' ? HK_DELAY_THRESHOLD : cnDelayThresholdMs();
    return !(marketOpen && ts && now - ts >= threshold);
}

function calculateHoldingContributions(disclosure, quotes, today = formatDate(), now = fundNow(), marketOpen = false) {
    const rows = disclosure.rows.map(row => {
        const quote = (row.txSymbol && quotes[row.txSymbol]) || (row.symbol && quotes[row.symbol]);
        const usable = isSecurityQuoteUsable(quote, row.market, today, now, marketOpen);
        return { ...row, time: quote ? quote.time : '', percent: usable ? quote.percent : null,
            contribution: usable && row.weight !== null ? row.weight * quote.percent / 100 : null };
    });
    const available = rows.filter(row => row.contribution !== null);
    const knownWeights = rows.filter(row => row.weight !== null);
    return { rows, disclosedWeight: knownWeights.length ? knownWeights.reduce((sum, row) => sum + row.weight, 0) : null,
        unknownWeightCount: rows.length - knownWeights.length,
        coveredWeight: available.reduce((sum, row) => sum + row.weight, 0),
        contribution: available.length ? available.reduce((sum, row) => sum + row.contribution, 0) : null };
}

// 日期用真实时间刻度；盘中空档超过 20 分钟断线，不把缺失数据补成零或连续走势。
function buildFundChart(points, intraday = false) {
    const valid = points.filter(p => Number.isFinite(p.value) && Number.isFinite(p.time)).sort((a, b) => a.time - b.time);
    if (!valid.length) return null;
    const min = Math.min(...valid.map(p => p.value)), max = Math.max(...valid.map(p => p.value));
    const padding = Math.max((max - min) * 0.12, Math.abs(max) * 0.001, 0.0001);
    const low = min - padding, high = max + padding;
    const start = valid[0].time, span = valid[valid.length - 1].time - start;
    const dots = valid.map(p => ({ ...p, x: span ? 58 + (p.time - start) / span * 626 : 371,
        y: 20 + (high - p.value) / (high - low) * 164 }));
    const path = dots.map((p, i) => `${i === 0 || (intraday && p.time - dots[i - 1].time > 20 * 60000) ? 'M' : 'L'}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(' ');
    return { dots, path, low, high, first: valid[0], last: valid[valid.length - 1] };
}

function fundObservationSource(source) {
    return ({
        realtime: '天天基金',
        sina: '新浪',
        'sina-intraday': '新浪分时',
        dayfund: '基金速查',
        'smart-etf': 'ETF穿透',
        'smart-index': '指数穿透',
        'smart-holdings': '重仓穿透',
        'smart-style': '风格穿透',
        'server-close': '服务端15:00定格',
        official: '东方财富正式净值'
    })[source] || '未知来源';
}

function getCachedStructuralProfile(code, now = fundNow()) {
    const mem = structuralProfileCache.get(code);
    if (mem && now - Number(mem.fetchedAt || 0) < FUND_STRUCTURAL_TTL) return mem;
    const stored = readLocalJsonCache(FUND_STRUCTURAL_CACHE_KEY);
    const entry = stored[code];
    if (entry && now - Number(entry.fetchedAt || 0) < FUND_STRUCTURAL_TTL) {
        structuralProfileCache.set(code, entry);
        return entry;
    }
    return mem || entry || null;
}

function saveStructuralProfile(code, profile) {
    structuralProfileCache.set(code, profile);
    const stored = readLocalJsonCache(FUND_STRUCTURAL_CACHE_KEY);
    stored[code] = profile;
    writeLocalJsonCache(FUND_STRUCTURAL_CACHE_KEY, stored, 120);
}

async function fetchFundStructuralProfile(code, force = false, overrides = {}) {
    if (!/^\d{6}$/.test(code)) return null;
    const now = fundNow();
    if (!force && !overrides.disclosure) {
        const cached = getCachedStructuralProfile(code, now);
        if (cached && now - Number(cached.fetchedAt || 0) < FUND_STRUCTURAL_TTL) return cached;
    }
    if (!force && !overrides.disclosure && structuralProfileInFlight.has(code)) {
        return structuralProfileInFlight.get(code);
    }
    const task = (async () => {
        const [posRes, allocRes, detailRes] = await Promise.allSettled([
            overrides.disclosure ? Promise.resolve({ __preNormalized: overrides.disclosure }) : fetchFundMobileData('FundMNInverstPosition', code),
            fetchFundMobileData('FundMNAssetAllocation', code),
            fetchFundMobileData('FundMNDetailInformation', code)
        ]);
        if (posRes.status === 'rejected' && allocRes.status === 'rejected' && detailRes.status === 'rejected') {
            return getCachedStructuralProfile(code, now);
        }
        let disclosure = null;
        if (posRes.status === 'fulfilled') {
            disclosure = posRes.value.__preNormalized || (() => {
                try { return normalizeFundHoldings(posRes.value); } catch { return null; }
            })();
        }
        let stockRatio = null, fundRatio = null, cashRatio = null, allocDate = null;
        if (allocRes.status === 'fulfilled' && Array.isArray(allocRes.value?.Datas) && allocRes.value.Datas.length) {
            const sorted = allocRes.value.Datas.slice().sort((a, b) => String(b.FSRQ || '').localeCompare(String(a.FSRQ || '')));
            const latest = sorted[0];
            stockRatio = nullableNum(latest?.GP);
            fundRatio = nullableNum(latest?.JJ);
            cashRatio = nullableNum(latest?.HB);
            allocDate = validFundDate(latest?.FSRQ) ? latest.FSRQ : null;
        }
        let ftype = '', indexCode = '', indexName = '', fundName = '';
        if (detailRes.status === 'fulfilled' && detailRes.value?.Datas) {
            const d = detailRes.value.Datas;
            ftype = String(d.FTYPE || '').trim();
            const rawIdx = String(d.INDEXCODE || '').trim();
            indexCode = rawIdx && rawIdx !== '--' ? rawIdx : '';
            const rawIdxName = String(d.INDEXNAME || '').trim();
            indexName = rawIdxName && rawIdxName !== '--' ? rawIdxName : '';
            fundName = String(d.SHORTNAME || '').trim();
        }
        const prev = getCachedStructuralProfile(code, now);
        const profile = {
            code,
            fundName: fundName || prev?.fundName || '',
            disclosure: disclosure || prev?.disclosure || null,
            stockRatio: stockRatio !== null ? stockRatio : (prev?.stockRatio ?? null),
            fundRatio: fundRatio !== null ? fundRatio : (prev?.fundRatio ?? null),
            cashRatio: cashRatio !== null ? cashRatio : (prev?.cashRatio ?? null),
            allocDate: allocDate || prev?.allocDate || null,
            ftype: ftype || prev?.ftype || '',
            indexCode: indexCode || prev?.indexCode || '',
            indexName: indexName || prev?.indexName || '',
            fetchedAt: fundNow()
        };
        if (profile.disclosure || profile.stockRatio !== null || profile.fundRatio !== null || profile.ftype || profile.indexCode) {
            saveStructuralProfile(code, profile);
            return profile;
        }
        return null;
    })();
    if (!overrides.disclosure) structuralProfileInFlight.set(code, task);
    try { return await task; }
    finally { structuralProfileInFlight.delete(code); }
}

function parseTencentDailyKlineReturns(payload, symbol) {
    const obj = payload?.data?.[symbol];
    const bars = Array.isArray(obj?.qfqday) && obj.qfqday.length ? obj.qfqday
        : (Array.isArray(obj?.day) ? obj.day : []);
    if (bars.length < 2) return {};
    const returns = {};
    let prevClose = null;
    for (const bar of bars) {
        if (!Array.isArray(bar) || bar.length < 3) continue;
        const date = String(bar[0] || '');
        const close = nullableNum(bar[2]);
        if (!validFundDate(date) || !(close > 0)) continue;
        if (prevClose !== null && prevClose > 0) {
            returns[date] = (close / prevClose - 1) * 100;
        }
        prevClose = close;
    }
    return returns;
}

async function fetchTencentDailyReturns(klineSymbol, limit = 45) {
    if (!klineSymbol || typeof fetch !== 'function') return {};
    const now = fundNow();
    const cached = klineReturnCache.get(klineSymbol);
    if (cached && now - cached.fetchedAt < KLINE_CACHE_TTL) return cached.returns;
    if (klineInFlight.has(klineSymbol)) return klineInFlight.get(klineSymbol);
    const task = (async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), typeof FETCH_TIMEOUT === 'number' ? FETCH_TIMEOUT : 8000);
        try {
            const url = `${TX_KLINE_API_BASE}?param=${encodeURIComponent(klineSymbol)},day,,,${limit},qfq`;
            const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
            if (!response.ok) return {};
            const payload = await response.json();
            const returns = parseTencentDailyKlineReturns(payload, klineSymbol);
            if (Object.keys(returns).length) {
                klineReturnCache.set(klineSymbol, { returns, fetchedAt: fundNow() });
            }
            return returns;
        } catch {
            return {};
        } finally {
            clearTimeout(timeout);
            klineInFlight.delete(klineSymbol);
        }
    })();
    klineInFlight.set(klineSymbol, task);
    return task;
}

function calibrateFundRegression({ mode, fundReturns, primarySeries, benchmarkSeries = null, today = formatDate() }) {
    if (!fundReturns || !primarySeries) return null;
    const dates = Object.keys(fundReturns)
        .filter(d => validFundDate(d) && d < today && Number.isFinite(fundReturns[d]) && Number.isFinite(primarySeries[d]))
        .sort();
    if (dates.length < 15) return null;
    const windowDates = dates.slice(-30);
    const n = windowDates.length;
    const y = windowDates.map(d => fundReturns[d]);
    const x1 = windowDates.map(d => primarySeries[d]);
    const hasBench = mode === 'holdings' && benchmarkSeries && windowDates.every(d => Number.isFinite(benchmarkSeries[d]));
    const x2 = hasBench ? windowDates.map(d => benchmarkSeries[d]) : null;

    let beta1 = 1;
    let beta2 = 0;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

    if (mode === 'etf' || mode === 'index') {
        const lambda = 2.0;
        let sxx = 0, sxy = 0;
        for (let i = 0; i < n; i++) {
            sxx += x1[i] * x1[i];
            sxy += x1[i] * y[i];
        }
        beta1 = clamp((sxy + lambda * 1.0) / (sxx + lambda), 0.75, 1.08);
    } else if (hasBench) {
        const lambda = 3.0;
        let a11 = lambda, a12 = 0, a22 = lambda, b1 = lambda * 1.0, b2 = 0;
        for (let i = 0; i < n; i++) {
            a11 += x1[i] * x1[i];
            a12 += x1[i] * x2[i];
            a22 += x2[i] * x2[i];
            b1 += x1[i] * y[i];
            b2 += x2[i] * y[i];
        }
        const det = a11 * a22 - a12 * a12;
        if (Math.abs(det) > 1e-9) {
            beta1 = clamp((b1 * a22 - b2 * a12) / det, 0.25, 1.35);
            beta2 = clamp((a11 * b2 - a12 * b1) / det, -0.30, 0.85);
        }
    } else {
        const lambda = 3.0;
        let sxx = 0, sxy = 0;
        for (let i = 0; i < n; i++) {
            sxx += x1[i] * x1[i];
            sxy += x1[i] * y[i];
        }
        beta1 = clamp((sxy + lambda * 1.0) / (sxx + lambda), 0.25, 1.35);
    }

    const preds = [];
    const absErrs = [];
    const backtestDays = [];
    let hits05 = 0;
    for (let i = 0; i < n; i++) {
        const pred = beta1 * x1[i] + (hasBench ? beta2 * x2[i] : 0);
        const dev = pred - y[i];
        if (Math.abs(dev) <= 0.5) hits05++;
        preds.push(pred);
        absErrs.push(Math.abs(dev));
        backtestDays.push({
            date: windowDates[i],
            estPct: Number(pred.toFixed(3)),
            officialPct: Number(y[i].toFixed(3)),
            deviation: Number(dev.toFixed(3))
        });
    }
    backtestDays.reverse();
    const meanY = y.reduce((s, v) => s + v, 0) / n;
    let ssRes = 0, ssTot = 0;
    for (let i = 0; i < n; i++) {
        ssRes += (y[i] - preds[i]) ** 2;
        ssTot += (y[i] - meanY) ** 2;
    }
    const r2 = ssTot > 1e-6 ? Math.max(-1, 1 - ssRes / ssTot) : 1;
    const mae30 = absErrs.reduce((s, v) => s + v, 0) / n;
    const split = Math.max(0, n - 10);
    const recentErrs = absErrs.slice(split);
    const priorErrs = absErrs.slice(0, split);
    const mae10 = recentErrs.reduce((s, v) => s + v, 0) / recentErrs.length;
    const maePrior = priorErrs.length ? priorErrs.reduce((s, v) => s + v, 0) / priorErrs.length : mae10;

    const driftSuspected = mode === 'holdings' && mae10 >= 0.65
        && (mae10 > 1.6 * Math.max(maePrior, 0.25) || r2 < 0.55 || beta1 < 0.55);

    let confidence = 'medium';
    if (mode === 'etf' || mode === 'index') {
        confidence = mae30 < 0.35 ? 'high' : 'medium';
    } else {
        confidence = (driftSuspected || mae10 >= 0.85) ? 'low'
            : (mae10 < 0.45 && r2 >= 0.78 ? 'high' : 'medium');
    }

    return {
        mode,
        sampleDays: n,
        beta1: Number(beta1.toFixed(4)),
        beta2: Number(beta2.toFixed(4)),
        r2: Number(r2.toFixed(3)),
        mae30: Number(mae30.toFixed(3)),
        mae10: Number(mae10.toFixed(3)),
        maePrior: Number(maePrior.toFixed(3)),
        hitRate05: Number(((hits05 / n) * 100).toFixed(1)),
        maxAbsDev: Number(Math.max(...absErrs).toFixed(3)),
        backtestDays,
        driftSuspected,
        confidence,
        calibratedAt: fundNow()
    };
}

function getCachedFundCalibration(code, now = fundNow()) {
    const mem = calibrationCache.get(code);
    if (mem && now - Number(mem.calibratedAt || 0) < FUND_CALIBRATION_TTL) return mem;
    const stored = readLocalJsonCache(FUND_CALIBRATION_CACHE_KEY);
    const entry = stored[code];
    if (entry && now - Number(entry.calibratedAt || 0) < FUND_CALIBRATION_TTL) {
        calibrationCache.set(code, entry);
        return entry;
    }
    return mem || entry || null;
}

function saveFundCalibration(code, cal) {
    calibrationCache.set(code, cal);
    const stored = readLocalJsonCache(FUND_CALIBRATION_CACHE_KEY);
    stored[code] = cal;
    writeLocalJsonCache(FUND_CALIBRATION_CACHE_KEY, stored, 80);
}

async function fetchFundNavDailyReturns(fundCode, limit = 45) {
    if (!/^\d{6}$/.test(String(fundCode || '')) || typeof fetch !== 'function') return {};
    const cacheKey = `nav:${fundCode}`;
    const now = fundNow();
    const cached = klineReturnCache.get(cacheKey);
    if (cached && now - cached.fetchedAt < KLINE_CACHE_TTL) return cached.returns;
    if (klineInFlight.has(cacheKey)) return klineInFlight.get(cacheKey);
    const task = (async () => {
        try {
            const payload = await fetchFundMobileData('FundMNHisNetList', fundCode, {
                pageIndex: '1', pageSize: String(limit)
            });
            const rows = normalizeFundHistory(payload);
            const returns = {};
            rows.forEach(r => {
                if (r.date && r.percent !== null && Number.isFinite(r.percent)) returns[r.date] = r.percent;
            });
            if (Object.keys(returns).length) {
                klineReturnCache.set(cacheKey, { returns, fetchedAt: fundNow() });
            }
            return returns;
        } catch {
            return {};
        } finally {
            klineInFlight.delete(cacheKey);
        }
    })();
    klineInFlight.set(cacheKey, task);
    return task;
}

function needsStyleModel(profile) {
    if (!profile || /货币|理财/.test(profile.ftype || '')) return false;
    if (profile.disclosure?.etfSymbol) return false;
    if ((/指数/.test(profile.ftype || '') || profile.indexCode)
        && profile.indexCode && resolveIndexQuoteTarget(profile.indexCode, profile.indexName)) {
        return false;
    }
    const rows = profile.disclosure?.rows || [];
    const validWeightSum = rows.reduce((s, r) => s + ((r.txSymbol || r.symbol) && Number.isFinite(r.weight) ? r.weight : 0), 0);
    const isBondOrMix = /债券|偏债/.test(profile.ftype || '') && !(Number.isFinite(profile.stockRatio) && profile.stockRatio >= 25);
    return validWeightSum < 25 || isBondOrMix;
}

function calibrateStyleRegression({ fundReturns, factorSeriesMap, factorDefs = STYLE_FACTOR_ETFS, today = formatDate() }) {
    if (!fundReturns || !factorSeriesMap || !Array.isArray(factorDefs) || !factorDefs.length) return null;
    const activeDefs = factorDefs.filter(def => factorSeriesMap[def.code] && Object.keys(factorSeriesMap[def.code]).length >= 15);
    if (!activeDefs.length) return null;

    const dates = Object.keys(fundReturns)
        .filter(d => validFundDate(d) && d < today && Number.isFinite(fundReturns[d])
            && activeDefs.every(def => Number.isFinite(factorSeriesMap[def.code][d])))
        .sort();
    if (dates.length < 15) return null;

    const windowDates = dates.slice(-30);
    const n = windowDates.length;
    const p = activeDefs.length;
    const y = windowDates.map(d => fundReturns[d]);
    const X = windowDates.map(d => activeDefs.map(def => factorSeriesMap[def.code][d]));

    const lambda = 2.0;
    const A = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j ? lambda : 0)));
    const b = Array(p).fill(0);
    for (let r = 0; r < n; r++) {
        for (let i = 0; i < p; i++) {
            b[i] += X[r][i] * y[r];
            for (let j = 0; j < p; j++) {
                A[i][j] += X[r][i] * X[r][j];
            }
        }
    }
    for (let i = 0; i < p; i++) {
        let maxRow = i;
        for (let r = i + 1; r < p; r++) {
            if (Math.abs(A[r][i]) > Math.abs(A[maxRow][i])) maxRow = r;
        }
        if (maxRow !== i) {
            [A[i], A[maxRow]] = [A[maxRow], A[i]];
            [b[i], b[maxRow]] = [b[maxRow], b[i]];
        }
        const piv = A[i][i];
        if (Math.abs(piv) < 1e-9) return null;
        for (let j = i; j < p; j++) A[i][j] /= piv;
        b[i] /= piv;
        for (let k = 0; k < p; k++) {
            if (k === i) continue;
            const f = A[k][i];
            for (let j = i; j < p; j++) A[k][j] -= f * A[i][j];
            b[k] -= f * b[i];
        }
    }

    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const betas = b.map(v => Number(clamp(v, -0.45, 1.35).toFixed(4)));
    const preds = [];
    const absErrs = [];
    const backtestDays = [];
    let hits05 = 0;
    for (let r = 0; r < n; r++) {
        let pred = 0;
        for (let j = 0; j < p; j++) pred += betas[j] * X[r][j];
        const dev = pred - y[r];
        if (Math.abs(dev) <= 0.5) hits05++;
        preds.push(pred);
        absErrs.push(Math.abs(dev));
        backtestDays.push({
            date: windowDates[r],
            estPct: Number(pred.toFixed(3)),
            officialPct: Number(y[r].toFixed(3)),
            deviation: Number(dev.toFixed(3))
        });
    }
    backtestDays.reverse();

    const meanY = y.reduce((s, v) => s + v, 0) / n;
    let ssRes = 0, ssTot = 0;
    for (let r = 0; r < n; r++) {
        ssRes += (y[r] - preds[r]) ** 2;
        ssTot += (y[r] - meanY) ** 2;
    }
    const r2 = ssTot > 1e-6 ? Math.max(-1, 1 - ssRes / ssTot) : 1;
    if (r2 < 0.45) return null;

    const mae30 = absErrs.reduce((s, v) => s + v, 0) / n;
    const split = Math.max(0, n - 10);
    const recentErrs = absErrs.slice(split);
    const priorErrs = absErrs.slice(0, split);
    const mae10 = recentErrs.reduce((s, v) => s + v, 0) / recentErrs.length;
    const maePrior = priorErrs.length ? priorErrs.reduce((s, v) => s + v, 0) / priorErrs.length : mae10;

    const driftSuspected = mae10 >= 0.65 && mae10 > 1.6 * Math.max(maePrior, 0.25);
    const confidence = (!driftSuspected && r2 >= 0.80 && mae10 < 0.45) ? 'high'
        : ((r2 >= 0.65 && mae10 < 0.80) ? 'medium' : 'low');

    return {
        mode: 'style',
        sampleDays: n,
        factors: activeDefs.map((def, i) => ({
            code: def.code, symbol: def.symbol, name: def.name, beta: betas[i]
        })),
        beta1: betas[0] ?? 0,
        beta2: betas[1] ?? 0,
        r2: Number(r2.toFixed(3)),
        mae30: Number(mae30.toFixed(3)),
        mae10: Number(mae10.toFixed(3)),
        maePrior: Number(maePrior.toFixed(3)),
        hitRate05: Number(((hits05 / n) * 100).toFixed(1)),
        maxAbsDev: Number(Math.max(...absErrs).toFixed(3)),
        backtestDays,
        driftSuspected,
        confidence,
        calibratedAt: fundNow()
    };
}

async function ensureFundCalibration(code, profile, today = formatDate(), force = false, preloadedFundRows = null) {
    if (!/^\d{6}$/.test(code) || !profile) return null;
    const now = fundNow();
    if (!force) {
        const cached = getCachedFundCalibration(code, now);
        if (cached && now - Number(cached.calibratedAt || 0) < FUND_CALIBRATION_TTL) return cached;
    }
    if (!force && calibrationInFlight.has(code)) return calibrationInFlight.get(code);
    const task = (async () => {
        try {
            let fundRows = preloadedFundRows;
            if (!Array.isArray(fundRows) || fundRows.length < 16) {
                const payload = await fetchFundMobileData('FundMNHisNetList', code, { pageIndex: '1', pageSize: '45' });
                fundRows = normalizeFundHistory(payload);
            }
            const fundReturns = {};
            fundRows.forEach(r => {
                if (r.date && r.percent !== null && Number.isFinite(r.percent)) fundReturns[r.date] = r.percent;
            });
            if (Object.keys(fundReturns).length < 15) return null;

            const etfCode = profile.disclosure?.etfCode;
            const etfKline = profile.disclosure?.etfSymbol && !profile.disclosure.etfSymbol.startsWith('bj')
                ? profile.disclosure.etfSymbol : null;
            const idxTarget = profile.indexCode ? resolveIndexQuoteTarget(profile.indexCode, profile.indexName) : null;

            let mode = null;
            let primarySeries = null;
            let benchmarkSeries = null;

            if (etfKline) {
                mode = 'etf';
                let rawEtf = etfCode ? await fetchFundNavDailyReturns(etfCode, 45) : {};
                if (Object.keys(rawEtf).length < 15) rawEtf = await fetchTencentDailyReturns(etfKline, 45);
                const wEtf = (Number.isFinite(profile.fundRatio) && profile.fundRatio > 50)
                    ? Math.min(0.99, (profile.fundRatio + Math.max(0, profile.stockRatio || 0)) / 100)
                    : (Number.isFinite(profile.stockRatio) && profile.stockRatio > 50 ? Math.min(0.99, profile.stockRatio / 100) : 0.94);
                primarySeries = {};
                Object.entries(rawEtf).forEach(([d, v]) => { primarySeries[d] = wEtf * v; });
            } else if ((/指数/.test(profile.ftype || '') || profile.indexCode) && idxTarget) {
                mode = 'index';
                let rawIdx = {};
                if (idxTarget.isProxyETF) {
                    const proxyCode = idxTarget.txSymbol.replace(/^[a-z]+/, '');
                    rawIdx = await fetchFundNavDailyReturns(proxyCode, 45);
                }
                if (Object.keys(rawIdx).length < 15 && idxTarget.klineSymbol) {
                    rawIdx = await fetchTencentDailyReturns(idxTarget.klineSymbol, 45);
                }
                const wIdx = Number.isFinite(profile.stockRatio) && profile.stockRatio > 50 ? Math.min(0.99, profile.stockRatio / 100) : 0.94;
                primarySeries = {};
                Object.entries(rawIdx).forEach(([d, v]) => { primarySeries[d] = wIdx * v; });
            } else if (needsStyleModel(profile)) {
                const factorEntries = await Promise.all(
                    STYLE_FACTOR_ETFS.map(async def => [def.code, await fetchFundNavDailyReturns(def.code, 45)])
                );
                const factorSeriesMap = Object.fromEntries(factorEntries);
                const styleCal = calibrateStyleRegression({ fundReturns, factorSeriesMap, factorDefs: STYLE_FACTOR_ETFS, today });
                if (styleCal) saveFundCalibration(code, styleCal);
                return styleCal;
            } else if (profile.disclosure?.rows?.length && !/债券|货币/.test(profile.ftype || '')) {
                const klineRows = profile.disclosure.rows.filter(r => r.klineSymbol && r.weight > 0);
                if (!klineRows.length) return null;
                const hasUS = profile.disclosure.rows.some(r => r.market === 'US');
                if (hasUS) return null;
                mode = 'holdings';
                const seriesPairs = await Promise.all([
                    ...klineRows.map(r => fetchTencentDailyReturns(r.klineSymbol, 45).then(ret => ({ row: r, ret }))),
                    fetchTencentDailyReturns('sh000300', 45).then(ret => ({ row: null, ret }))
                ]);
                benchmarkSeries = seriesPairs.pop().ret;
                const allDates = Object.keys(fundReturns).filter(d => d < today);
                const stockPctSum = klineRows.reduce((s, r) => s + r.weight, 0);
                const wStock = (Number.isFinite(profile.stockRatio) && profile.stockRatio > 15)
                    ? Math.min(0.98, profile.stockRatio / 100)
                    : Math.min(0.92, Math.max(stockPctSum / 100, 0.75));
                primarySeries = {};
                for (const d of allDates) {
                    let wSum = 0, weightedRet = 0;
                    for (const { row, ret } of seriesPairs) {
                        if (Number.isFinite(ret[d])) {
                            wSum += row.weight;
                            weightedRet += row.weight * ret[d];
                        }
                    }
                    if (wSum >= 25) {
                        primarySeries[d] = wStock * (weightedRet / wSum);
                    }
                }
            }
            if (!mode || !primarySeries) return null;
            const cal = calibrateFundRegression({ mode, fundReturns, primarySeries, benchmarkSeries, today });
            if (cal) saveFundCalibration(code, cal);
            return cal;
        } catch {
            return null;
        } finally {
            calibrationInFlight.delete(code);
        }
    })();
    calibrationInFlight.set(code, task);
    return task;
}

function formatBeijingTimestamp(ms) {
    const d = typeof beijingDate === 'function' ? beijingDate(ms) : new Date(Number(ms) + 8 * 3600 * 1000);
    return d.toISOString().slice(0, 19).replace('T', ' ');
}

function computeSmartFundEstimate(code, { profile, quotes = {}, calibration = null, baseNav = 0, name = '', today = formatDate(), now = fundNow(), marketOpen = false } = {}) {
    if (!/^\d{6}$/.test(code) || !profile || !(baseNav > 0)) return null;
    const fundName = name || profile.fundName || '';

    // 1. ETF 联接基金：直追目标 ETF IOPV / 实时价
    const etfSym = profile.disclosure?.etfSymbol;
    if (etfSym && quotes[etfSym] && isSecurityQuoteUsable(quotes[etfSym], 'CN', today, now, marketOpen)) {
        const q = quotes[etfSym];
        const wEtf = (Number.isFinite(profile.fundRatio) && profile.fundRatio > 50)
            ? Math.min(0.99, (profile.fundRatio + Math.max(0, profile.stockRatio || 0)) / 100)
            : (Number.isFinite(profile.stockRatio) && profile.stockRatio > 50 ? Math.min(0.99, profile.stockRatio / 100) : 0.94);
        const iopvUsed = q.iopvPercent !== null && q.iopvPercent !== undefined && Number.isFinite(q.iopvPercent);
        const rawPct = iopvUsed ? q.iopvPercent : q.percent;
        const beta1 = calibration && calibration.mode === 'etf' && Number.isFinite(calibration.beta1) ? calibration.beta1 : 1;
        const gszzl = Number((beta1 * wEtf * rawPct).toFixed(4));
        const gsz = Number((baseNav * (1 + gszzl / 100)).toFixed(4));
        return {
            code,
            name: fundName,
            dwjz: baseNav,
            gsz,
            gszzl,
            gztime: q.time,
            valueDate: today,
            source: 'smart-etf',
            market: 'CN',
            iopvUsed,
            modelLabel: iopvUsed ? '目标ETF IOPV穿透' : '目标ETF行情穿透',
            confidence: calibration?.mode === 'etf' ? calibration.confidence : (iopvUsed ? 'high' : 'medium'),
            driftSuspected: false,
            coveredWeight: Number((wEtf * 100).toFixed(2)),
            stockRatio: Number((wEtf * 100).toFixed(2)),
            calibrationInfo: calibration?.mode === 'etf' ? calibration : null,
            fetchedAt: now,
            receivedAt: q.receivedAt || now
        };
    }

    // 2. 普通指数 / 指数增强基金：映射标的指数或代理 ETF
    const isIndexFund = /指数/.test(profile.ftype || '') || Boolean(profile.indexCode);
    const idxTarget = profile.indexCode ? resolveIndexQuoteTarget(profile.indexCode, profile.indexName) : null;
    if (isIndexFund && idxTarget && quotes[idxTarget.txSymbol] && isSecurityQuoteUsable(quotes[idxTarget.txSymbol], idxTarget.market, today, now, marketOpen)) {
        const idxQ = quotes[idxTarget.txSymbol];
        const wIdx = Number.isFinite(profile.stockRatio) && profile.stockRatio > 50 ? Math.min(0.99, profile.stockRatio / 100) : 0.94;
        const useProxyIopv = idxTarget.isProxyETF && idxQ.iopvPercent !== null && idxQ.iopvPercent !== undefined;
        const rawIdxPct = useProxyIopv ? idxQ.iopvPercent : idxQ.percent;
        const idxBase = wIdx * rawIdxPct;
        const isEnhanced = /增强/.test(fundName + (profile.ftype || ''));
        let gszzl;
        let modelLabel = idxTarget.isProxyETF ? '代理ETF拟合穿透' : '标的指数仓位穿透';
        if (isEnhanced && profile.disclosure?.rows?.length) {
            const contrib = calculateHoldingContributions(profile.disclosure, quotes, today, now, marketOpen);
            if (contrib.coveredWeight >= 35 && contrib.contribution !== null) {
                const topAvg = (contrib.contribution / contrib.coveredWeight) * 100;
                gszzl = 0.75 * idxBase + 0.25 * (wIdx * topAvg);
                modelLabel = '指数+增强重仓穿透';
            } else {
                const beta1 = calibration && calibration.mode === 'index' && Number.isFinite(calibration.beta1) ? calibration.beta1 : 1;
                gszzl = beta1 * idxBase;
            }
        } else {
            const beta1 = calibration && calibration.mode === 'index' && Number.isFinite(calibration.beta1) ? calibration.beta1 : 1;
            gszzl = beta1 * idxBase;
        }
        gszzl = Number(gszzl.toFixed(4));
        const gsz = Number((baseNav * (1 + gszzl / 100)).toFixed(4));
        return {
            code,
            name: fundName,
            dwjz: baseNav,
            gsz,
            gszzl,
            gztime: idxQ.time,
            valueDate: today,
            source: 'smart-index',
            market: idxTarget.market,
            iopvUsed: useProxyIopv,
            modelLabel,
            confidence: calibration?.mode === 'index' ? calibration.confidence : (idxTarget.isProxyETF ? 'medium' : 'high'),
            driftSuspected: false,
            coveredWeight: Number((wIdx * 100).toFixed(2)),
            stockRatio: Number((wIdx * 100).toFixed(2)),
            calibrationInfo: calibration?.mode === 'index' ? calibration : null,
            fetchedAt: now,
            receivedAt: idxQ.receivedAt || now
        };
    }

    // 3. 主动偏股 / 沪港深 / QDII：A+港+美前十大重仓实时穿透 + 仓位缩放 + 30日回归校准
    const isBondOrMoney = /债券|货币/.test(profile.ftype || '') && !(Number.isFinite(profile.stockRatio) && profile.stockRatio >= 25);
    if (!isBondOrMoney && profile.disclosure?.rows?.length) {
        const contrib = calculateHoldingContributions(profile.disclosure, quotes, today, now, marketOpen);
        if (contrib.coveredWeight >= 25 && contrib.contribution !== null) {
            const topAvg = (contrib.contribution / contrib.coveredWeight) * 100;
            const wStock = (Number.isFinite(profile.stockRatio) && profile.stockRatio > 15)
                ? Math.min(0.98, profile.stockRatio / 100)
                : Math.min(0.92, Math.max(contrib.coveredWeight / 100, 0.75));
            const benchQ = quotes['sh000300'];
            const rBench = isSecurityQuoteUsable(benchQ, 'CN', today, now, marketOpen) ? benchQ.percent : null;
            const hasUS = contrib.rows.some(r => r.market === 'US' && r.contribution !== null);

            let gszzl;
            if (calibration && calibration.mode === 'holdings' && !hasUS) {
                gszzl = calibration.beta1 * (wStock * topAvg) + (rBench !== null ? calibration.beta2 * rBench : 0);
            } else if (rBench !== null && !hasUS && (wStock - contrib.coveredWeight / 100) > 0.25) {
                const uncovered = wStock - contrib.coveredWeight / 100;
                gszzl = (contrib.coveredWeight / 100) * topAvg + uncovered * (0.7 * topAvg + 0.3 * rBench);
            } else {
                gszzl = wStock * topAvg;
            }
            gszzl = Number(gszzl.toFixed(4));
            const gsz = Number((baseNav * (1 + gszzl / 100)).toFixed(4));

            let latestTime = '';
            let latestTs = 0;
            let hasCn = false, hasHk = false;
            for (const r of contrib.rows) {
                if (r.contribution === null) continue;
                const q = (r.txSymbol && quotes[r.txSymbol]) || (r.symbol && quotes[r.symbol]);
                if (!q) continue;
                if (q.market === 'CN') hasCn = true;
                else if (q.market === 'HK') hasHk = true;
                if (q.market !== 'US') {
                    const ts = Number.isFinite(q.timestamp) ? q.timestamp : (parseEstimateTimestamp(q.time) || 0);
                    if (ts >= latestTs) {
                        latestTs = ts;
                        latestTime = q.time;
                    }
                }
            }
            if (!latestTime) {
                // 纯美股 QDII：将其美东收盘时间戳折算为北京时间（若与今日不符但未超 26 小时，则落入今日开盘点）
                const usRow = contrib.rows.find(r => r.market === 'US' && r.contribution !== null);
                const usQ = usRow && quotes[usRow.txSymbol];
                const usTs = usQ ? usQ.timestamp : null;
                const bjtStr = usTs ? formatBeijingTimestamp(usTs) : '';
                if (bjtStr && bjtStr.slice(0, 10) === today) {
                    latestTime = bjtStr;
                } else if (usTs && now - usTs <= 26 * 3600 * 1000) {
                    latestTime = `${today} 09:30:00`;
                } else {
                    return null;
                }
            }

            const marketTag = hasCn && hasHk ? 'A+H' : (hasHk ? 'HK' : (hasUS ? 'US' : 'CN'));
            const driftSuspected = Boolean(calibration?.mode === 'holdings' && calibration.driftSuspected);
            const confidence = calibration?.mode === 'holdings'
                ? calibration.confidence
                : (contrib.coveredWeight >= 55 ? 'medium' : 'low');
            return {
                code,
                name: fundName,
                dwjz: baseNav,
                gsz,
                gszzl,
                gztime: latestTime,
                valueDate: today,
                source: 'smart-holdings',
                market: marketTag,
                iopvUsed: false,
                modelLabel: marketTag === 'A+H' ? 'A+港重仓穿透' : (marketTag === 'HK' ? '港股重仓穿透' : (marketTag === 'US' ? '美股重仓穿透' : '重仓实时穿透')),
                confidence,
                driftSuspected,
                coveredWeight: Number(contrib.coveredWeight.toFixed(2)),
                stockRatio: Number((wStock * 100).toFixed(2)),
                calibrationInfo: calibration?.mode === 'holdings' ? calibration : null,
                fetchedAt: now,
                receivedAt: now
            };
        }
    }

    // 4. 分散量化 / 固收+ 基金：30 日风格多因子 ETF 回归穿透
    if (calibration && calibration.mode === 'style' && Number(calibration.r2) >= 0.45
        && Array.isArray(calibration.factors) && calibration.factors.length) {
        let weightedPct = 0;
        let allIopv = true;
        let latestTime = '';
        let latestTs = 0;
        let allUsable = true;
        for (const f of calibration.factors) {
            const q = quotes[f.symbol];
            if (!isSecurityQuoteUsable(q, 'CN', today, now, marketOpen)) {
                allUsable = false;
                break;
            }
            const hasIopv = q.iopvPercent !== null && q.iopvPercent !== undefined && Number.isFinite(q.iopvPercent);
            if (!hasIopv) allIopv = false;
            weightedPct += Number(f.beta) * (hasIopv ? q.iopvPercent : q.percent);
            const ts = Number.isFinite(q.timestamp) ? q.timestamp : (parseEstimateTimestamp(q.time) || 0);
            if (ts >= latestTs) {
                latestTs = ts;
                latestTime = q.time;
            }
        }
        if (allUsable && latestTime) {
            const gszzl = Number(weightedPct.toFixed(4));
            const gsz = Number((baseNav * (1 + gszzl / 100)).toFixed(4));
            return {
                code,
                name: fundName,
                dwjz: baseNav,
                gsz,
                gszzl,
                gztime: latestTime,
                valueDate: today,
                source: 'smart-style',
                market: 'CN',
                iopvUsed: allIopv,
                modelLabel: '风格回归穿透',
                confidence: calibration.confidence || 'medium',
                driftSuspected: Boolean(calibration.driftSuspected),
                coveredWeight: Number.isFinite(profile.stockRatio) ? Number(profile.stockRatio.toFixed(2)) : null,
                stockRatio: Number.isFinite(profile.stockRatio) ? Number(profile.stockRatio.toFixed(2)) : null,
                calibrationInfo: calibration,
                fetchedAt: now,
                receivedAt: now
            };
        }
    }
    return null;
}

function reconcileFundEstimateCandidates(candidates, today = formatDate(), now = fundNow()) {
    const valid = (Array.isArray(candidates) ? candidates : []).filter(Boolean);
    if (!valid.length) return null;

    const todayOfficial = valid
        .filter(c => c.source === 'official' && c.valueDate === today)
        .reduce((best, cur) => selectPreferredFundEstimate(best, cur, today), null);
    if (todayOfficial) return todayOfficial;

    const todayIntraday = valid.filter(c => c.source !== 'official' && c.valueDate === today && Number.isFinite(Number(c.gszzl)));
    if (!todayIntraday.length) {
        return valid.reduce((best, cur) => selectPreferredFundEstimate(best, cur, today), null);
    }

    const smart = todayIntraday.find(c => String(c.source || '').startsWith('smart-')) || null;
    const externals = todayIntraday.filter(c => !String(c.source || '').startsWith('smart-'));

    if (smart) {
        if (smart.source === 'smart-etf' || smart.source === 'smart-index') {
            const normalExternals = [];
            let anomalyFiltered = false;
            for (const ext of externals) {
                if (Math.abs(Number(ext.gszzl) - Number(smart.gszzl)) >= 1.2) {
                    anomalyFiltered = true;
                } else {
                    normalExternals.push(ext);
                }
            }
            const smartTs = parseEstimateTimestamp(smart.gztime) || 0;
            const smartStale = now - smartTs >= cnDelayThresholdMs();
            const eastmoneyExt = normalExternals.find(c => c.source === 'realtime');
            if (!smartStale) {
                return anomalyFiltered ? { ...smart, anomalyFiltered: true } : smart;
            }
            const bestNormal = normalExternals.reduce((b, c) => selectPreferredFundEstimate(b, c, today), null);
            const chosen = selectPreferredFundEstimate(smart, eastmoneyExt || bestNormal, today);
            return anomalyFiltered && chosen ? { ...chosen, anomalyFiltered: true } : chosen;
        }

        if (smart.source === 'smart-holdings' || smart.source === 'smart-style') {
            let anomalyFiltered = false;
            const trustedExternals = [];
            const minCoverage = smart.source === 'smart-style' ? 40 : Number(smart.coveredWeight);
            for (const ext of externals) {
                const diff = Math.abs(Number(ext.gszzl) - Number(smart.gszzl));
                if (minCoverage >= 35 && diff >= 1.5) {
                    const hasConfirm = externals.some(other => other !== ext && Math.abs(Number(other.gszzl) - Number(smart.gszzl)) < 1.2);
                    if (hasConfirm || minCoverage >= 50 || smart.source === 'smart-style') {
                        anomalyFiltered = true;
                        continue;
                    }
                }
                trustedExternals.push(ext);
            }
            if (smart.driftSuspected && trustedExternals.length) {
                const bestExt = trustedExternals.reduce((b, c) => selectPreferredFundEstimate(b, c, today), null);
                if (bestExt && Math.abs(Number(bestExt.gszzl) - Number(smart.gszzl)) < 1.5) {
                    const blendedPct = Number((0.6 * Number(smart.gszzl) + 0.4 * Number(bestExt.gszzl)).toFixed(4));
                    const baseNav = smart.dwjz > 0 ? smart.dwjz : bestExt.dwjz;
                    return {
                        ...smart,
                        gszzl: blendedPct,
                        gsz: baseNav > 0 ? Number((baseNav * (1 + blendedPct / 100)).toFixed(4)) : smart.gsz,
                        anomalyFiltered,
                        modelLabel: `${smart.modelLabel} · 漂移平滑`
                    };
                }
            }
            return anomalyFiltered ? { ...smart, anomalyFiltered: true } : smart;
        }
    }

    if (externals.length >= 3) {
        const sortedPct = externals.map(c => Number(c.gszzl)).sort((a, b) => a - b);
        const median = sortedPct[Math.floor(sortedPct.length / 2)];
        const filtered = externals.filter(c => Math.abs(Number(c.gszzl) - median) < 1.8);
        if (filtered.length >= 2) {
            const chosen = filtered.reduce((best, cur) => selectPreferredFundEstimate(best, cur, today), null);
            return filtered.length < externals.length && chosen ? { ...chosen, anomalyFiltered: true } : chosen;
        }
    }

    return todayIntraday.reduce((best, cur) => selectPreferredFundEstimate(best, cur, today), null);
}

function inferFundShareClass(name) {
    const match = String(name || '').trim().match(/(?:[\u4e00-\u9fa5\d)）])([AC])(?:类|份额)?$/);
    return match ? match[1] : '';
}

function getFundShareBaseName(name) {
    return String(name || '')
        .trim()
        .replace(/([AC])(?:类|份额)?$/i, '')
        .replace(/人民币$/, '')
        .trim();
}

function groupFundBoardByShareClass(rows, selectedShareMap = {}, forcedShareClass = '全部') {
    const list = Array.isArray(rows) ? rows : [];
    const forced = String(forcedShareClass || '全部');
    if (forced === 'A' || forced === 'C') {
        return list.map(row => ({
            ...row,
            groupKey: row.code,
            baseName: row.name,
            variants: []
        }));
    }

    const groups = new Map();
    const order = [];
    for (const row of list) {
        if (!row) continue;
        const shareClass = row.shareClass || inferFundShareClass(row.name);
        const rawBase = getFundShareBaseName(row.name);
        // 仅当包含份额后缀且去掉后缀后仍有效时按基础名称合并（例：天弘恒生科技ETF联接 A/C、广发纳斯达克100ETF联接人民币(QDII) A/C）
        const normalizedBase = String(row.name || '').trim().replace(/(?:人民币)?([AC])(?:类|份额)?$/i, (m, c) => '').replace(/\(\s*\)/g, '');
        const groupKey = shareClass ? (normalizedBase || rawBase || row.code) : row.code;
        if (!groups.has(groupKey)) {
            groups.set(groupKey, { groupKey, baseName: groupKey, rows: [] });
            order.push(groupKey);
        }
        groups.get(groupKey).rows.push({ ...row, shareClass });
    }

    const classRank = cls => (cls === 'A' ? 0 : (cls === 'C' ? 1 : 2));
    return order.map(groupKey => {
        const g = groups.get(groupKey);
        if (g.rows.length === 1) {
            const single = g.rows[0];
            return {
                ...single,
                groupKey,
                baseName: single.name,
                variants: []
            };
        }
        const variants = g.rows
            .slice()
            .sort((a, b) => classRank(a.shareClass) - classRank(b.shareClass) || String(a.code).localeCompare(String(b.code)))
            .map(r => ({ shareClass: r.shareClass || 'A', code: r.code, row: r }));
        const preferredCls = selectedShareMap && selectedShareMap[groupKey];
        const chosen = (preferredCls && variants.find(v => v.shareClass === preferredCls))
            || variants.find(v => v.code === g.rows[0].code)
            || variants[0];
        return {
            ...chosen.row,
            groupKey,
            baseName: g.baseName,
            variants
        };
    });
}

function formatBoardQuoteTimeLabel(row) {
    if (!row || !row.hasData) return '';
    if (row.isSnapshotFallback) return `昨日收盘快照 ${row.time || ''}`.trim();
    if (row.isOfficial) return `官方净值 ${row.time || ''}`.trim();
    const t = String(row.time || '').trim();
    const isQdii = Boolean(
        row.isQdii
        || /QDII|纳斯达克|标普|海外|中韩/i.test(row.name || '')
        || (Array.isArray(row.themes) && row.themes.includes('美股海外'))
    );
    const hmMatch = t.match(/^(\d{2}):(\d{2})/);
    const hour = hmMatch ? Number(hmMatch[1]) : -1;
    if (isQdii) {
        if (hour >= 0 && hour < 9) return `美股隔夜 ${t} 北京时间`;
        return `跨境估值 ${t} 北京时间`.trim();
    }
    return `盘中估值 ${t}${row.sourceLabel ? ' · ' + row.sourceLabel : ''}`.trim();
}

function filterAndSortFundBoard(rows, options = {}) {
    const {
        category = '全部',
        theme = '全部',
        shareClass = '全部',
        keyword = '',
        sortBy = 'gainDesc'
    } = options || {};
    const q = String(keyword || '').trim().toLowerCase();

    const filtered = (Array.isArray(rows) ? rows : []).filter(row => {
        if (!row) return false;
        if (category !== '全部') {
            const cats = Array.isArray(row.categories) && row.categories.length ? row.categories : [row.category];
            if (!cats.includes(category)) return false;
        }
        if (theme !== '全部') {
            if (!Array.isArray(row.themes) || !row.themes.includes(theme)) return false;
        }
        if (shareClass !== '全部') {
            const cls = row.shareClass || inferFundShareClass(row.name);
            if (cls !== shareClass) return false;
        }
        if (q) {
            const haystack = [
                row.code,
                row.name,
                row.category,
                ...(Array.isArray(row.categories) ? row.categories : []),
                ...(Array.isArray(row.themes) ? row.themes : [])
            ].filter(Boolean).join(' ').toLowerCase();
            if (!haystack.includes(q)) return false;
        }
        return true;
    });

    const hasVal = row => Boolean(row.hasData && Number.isFinite(Number(row.percent)));
    return filtered.slice().sort((a, b) => {
        if (sortBy === 'codeAsc') {
            return String(a.code || '').localeCompare(String(b.code || ''));
        }
        if (sortBy === 'liveFirst') {
            const aLive = hasVal(a) && !a.isOfficial ? 2 : (hasVal(a) ? 1 : 0);
            const bLive = hasVal(b) && !b.isOfficial ? 2 : (hasVal(b) ? 1 : 0);
            if (bLive !== aLive) return bLive - aLive;
            if (aLive > 0) {
                const diff = Math.abs(Number(b.percent)) - Math.abs(Number(a.percent));
                if (diff !== 0) return diff;
            }
            return String(a.code || '').localeCompare(String(b.code || ''));
        }
        const aHas = hasVal(a) ? 1 : 0;
        const bHas = hasVal(b) ? 1 : 0;
        if (bHas !== aHas) return bHas - aHas;
        if (aHas) {
            const pa = Number(a.percent);
            const pb = Number(b.percent);
            if (sortBy === 'lossDesc') {
                if (pa !== pb) return pa - pb;
            } else if (pb !== pa) {
                return pb - pa;
            }
        }
        return String(a.code || '').localeCompare(String(b.code || ''));
    });
}

function analyzeFundOverlap(fundItems) {
    const list = (Array.isArray(fundItems) ? fundItems : []).filter(item => item && /^\d{6}$/.test(String(item.code || '')));
    const parsedAmounts = list.map(item => {
        const n = Number(item.amount);
        return Number.isFinite(n) && n > 0 ? n : 0;
    });
    const totalAmount = parsedAmounts.reduce((sum, v) => sum + v, 0);
    const isEqualWeighted = !(list.length > 0 && parsedAmounts.every(v => v > 0) && totalAmount > 0);

    const funds = list.map((item, idx) => {
        const portfolioWeight = list.length
            ? (isEqualWeighted ? 1 / list.length : parsedAmounts[idx] / totalAmount)
            : 0;
        const weightPct = portfolioWeight * 100;
        const disclosure = item.disclosure || null;
        const rawRows = Array.isArray(disclosure && disclosure.rows) ? disclosure.rows : [];
        const validRows = [];
        const seenKeys = new Set();
        for (const r of rawRows) {
            if (!r) continue;
            const w = Number(r.weight);
            if (!Number.isFinite(w) || w <= 0) continue;
            const stockCode = String(r.code || '').trim().toUpperCase();
            const stockName = String(r.name || stockCode || '').trim();
            const key = stockCode || stockName;
            if (!key || seenKeys.has(key)) continue;
            seenKeys.add(key);
            validRows.push({
                key,
                code: stockCode || key,
                name: stockName || key,
                weight: w,
                symbol: r.symbol || null,
                txSymbol: r.txSymbol || r.symbol || null,
                market: r.market || null
            });
        }
        const disclosedWeight = validRows.reduce((sum, r) => sum + r.weight, 0);
        const linkedETF = String((disclosure && disclosure.linkedETF) || '').trim();
        const isFeederLimited = Boolean(linkedETF && disclosedWeight < 10);
        return {
            code: String(item.code),
            name: item.name || `基金 ${item.code}`,
            amount: parsedAmounts[idx],
            portfolioWeight,
            weightPct,
            disclosureDate: (disclosure && disclosure.date) || '',
            linkedETF,
            disclosedWeight,
            stockCount: validRows.length,
            isFeederLimited,
            hasDisclosure: Boolean(disclosure),
            error: item.error || '',
            nav: item.nav !== null && item.nav !== undefined && Number.isFinite(Number(item.nav)) ? Number(item.nav) : null,
            percent: item.percent !== null && item.percent !== undefined && Number.isFinite(Number(item.percent)) ? Number(item.percent) : null,
            isEstimate: Boolean(item.isEstimate),
            time: item.time || '',
            rows: validRows
        };
    });

    const stockMap = new Map();
    for (const f of funds) {
        for (const r of f.rows) {
            let entry = stockMap.get(r.key);
            if (!entry) {
                entry = {
                    key: r.key,
                    code: r.code,
                    name: r.name,
                    symbol: r.symbol,
                    txSymbol: r.txSymbol || r.symbol || null,
                    market: r.market || null,
                    totalPortfolioWeight: 0,
                    holders: []
                };
                stockMap.set(r.key, entry);
            } else {
                if (!entry.symbol && r.symbol) entry.symbol = r.symbol;
                if (!entry.txSymbol && (r.txSymbol || r.symbol)) entry.txSymbol = r.txSymbol || r.symbol;
                if (!entry.market && r.market) entry.market = r.market;
            }
            const contributionPct = f.portfolioWeight * r.weight;
            entry.totalPortfolioWeight += contributionPct;
            entry.holders.push({
                code: f.code,
                fundName: f.name,
                fundWeightPct: f.weightPct,
                stockWeight: r.weight,
                contributionPct
            });
        }
    }

    const mergedStocks = [...stockMap.values()].map(s => {
        s.holders.sort((a, b) => b.contributionPct - a.contributionPct || a.code.localeCompare(b.code));
        return {
            ...s,
            fundCount: s.holders.length,
            isOverlapped: s.holders.length >= 2
        };
    }).sort((a, b) =>
        (b.totalPortfolioWeight - a.totalPortfolioWeight)
        || (b.fundCount - a.fundCount)
        || a.code.localeCompare(b.code)
    );

    const overlappedStocks = mergedStocks.filter(s => s.isOverlapped);
    const top10PenetrationTotal = mergedStocks.slice(0, 10).reduce((sum, s) => sum + s.totalPortfolioWeight, 0);
    const totalDisclosedCoverage = funds.reduce((sum, f) => sum + f.portfolioWeight * f.disclosedWeight, 0);

    const pairs = [];
    for (let i = 0; i < funds.length; i++) {
        for (let j = i + 1; j < funds.length; j++) {
            const fa = funds[i];
            const fb = funds[j];
            const mapB = new Map(fb.rows.map(r => [r.key, r]));
            const sharedStocks = [];
            for (const ra of fa.rows) {
                const rb = mapB.get(ra.key);
                if (!rb) continue;
                sharedStocks.push({
                    code: ra.code,
                    name: ra.name,
                    weightA: ra.weight,
                    weightB: rb.weight,
                    minWeight: Math.min(ra.weight, rb.weight)
                });
            }
            sharedStocks.sort((a, b) => b.minWeight - a.minWeight || a.code.localeCompare(b.code));
            const sharedCount = sharedStocks.length;
            const weightOverlapPct = sharedStocks.reduce((sum, s) => sum + s.minWeight, 0);
            const minDisclosed = Math.min(fa.disclosedWeight, fb.disclosedWeight);
            const limited = fa.isFeederLimited || fb.isFeederLimited || !fa.rows.length || !fb.rows.length;
            const relativeOverlapPct = (!limited && minDisclosed > 0)
                ? Math.min(100, (weightOverlapPct / minDisclosed) * 100)
                : null;
            let level = 'low';
            if (limited) level = 'limited';
            else if (sharedCount >= 4 || weightOverlapPct >= 20 || (relativeOverlapPct !== null && relativeOverlapPct >= 40)) level = 'high';
            else if (sharedCount >= 2 || weightOverlapPct >= 8 || (relativeOverlapPct !== null && relativeOverlapPct >= 15)) level = 'medium';
            pairs.push({
                codeA: fa.code,
                nameA: fa.name,
                codeB: fb.code,
                nameB: fb.name,
                sharedCount,
                sharedStocks,
                weightOverlapPct,
                relativeOverlapPct,
                level,
                limited
            });
        }
    }
    pairs.sort((a, b) =>
        (Number(a.limited) - Number(b.limited))
        || (b.weightOverlapPct - a.weightOverlapPct)
        || (b.sharedCount - a.sharedCount)
    );

    const analyzedCount = funds.filter(f => f.hasDisclosure && !f.error).length;
    const feederCount = funds.filter(f => f.isFeederLimited).length;
    const top1Stock = mergedStocks[0] || null;
    const measurablePairs = pairs.filter(p => !p.limited);
    const maxPair = measurablePairs[0] || pairs[0] || null;
    const hasHighPair = measurablePairs.some(p => p.level === 'high');

    let concentrationLevel = '相对分散';
    if (funds.length < 2 || analyzedCount === 0) {
        concentrationLevel = '待选择对比';
    } else if ((top1Stock && top1Stock.totalPortfolioWeight >= 10) || hasHighPair) {
        concentrationLevel = '高集中';
    } else if (overlappedStocks.length >= 2 || (top1Stock && top1Stock.totalPortfolioWeight >= 6)) {
        concentrationLevel = '中度集中';
    }

    let headline = '';
    if (funds.length < 2) {
        headline = '请选择至少 2 只基金（最多 6 只）开始重仓股穿透分析。';
    } else if (!mergedStocks.length && feederCount > 0) {
        headline = `所选 ${funds.length} 只基金中有 ${feederCount} 只为 ETF 联接基金，季报仅披露目标 ETF，未直接公布底层前十大个股。`;
    } else if (!mergedStocks.length) {
        headline = '暂未获取到有效的前十大股票披露数据，请点击刷新或更换基金重试。';
    } else {
        const parts = [];
        if (overlappedStocks.length > 0) {
            parts.push(`共发现 ${overlappedStocks.length} 只交叉重复重仓股`);
        } else {
            parts.push('已披露前十大重仓股暂未发现交叉重合');
        }
        if (top1Stock) {
            parts.push(`第一大隐形重仓为 ${top1Stock.name}（穿透占组合 ${top1Stock.totalPortfolioWeight.toFixed(2)}%）`);
        }
        if (maxPair && !maxPair.limited && maxPair.sharedCount > 0) {
            parts.push(`「${maxPair.nameA}」与「${maxPair.nameB}」重合 ${maxPair.sharedCount} 只（仓位重合 ${maxPair.weightOverlapPct.toFixed(2)}%）`);
        }
        if (feederCount > 0) {
            parts.push(`另有 ${feederCount} 只为 ETF 联接基金（直接持股很少，未穿透目标 ETF）`);
        }
        headline = parts.join('；') + '。';
    }

    return {
        funds,
        mergedStocks,
        overlappedStocks,
        pairs,
        summary: {
            fundCount: funds.length,
            analyzedCount,
            feederCount,
            isEqualWeighted,
            totalAmount,
            uniqueStockCount: mergedStocks.length,
            overlappedStockCount: overlappedStocks.length,
            top1Stock,
            top10PenetrationTotal,
            totalDisclosedCoverage,
            maxPair,
            concentrationLevel,
            headline
        }
    };
}

function createFundWorkspace(holdings, history, showToast, currentTime, isTradingTime, initialDetailCode = '', clearedPositions = null) {
    let initial = { groups: [], archive: {} }, storageReadable = true;
    const workspaceError = ref('');
    try { initial = readFundWorkspace(); }
    catch { storageReadable = false; workspaceError.value = '本地分组或行情档案读取失败，原始记录未改写。请先保留浏览器数据，再检查备份。'; }
    const groups = ref(initial.groups), fundArchive = ref(initial.archive), activeGroup = ref('*');
    const groupEditorOpen = ref(false), groupName = ref(''), renameGroupFrom = ref(null);
    const backupOpen = ref(false), backupText = ref(''), importPreview = ref(null), importOverwrite = ref(false), importError = ref('');
    const normalizedInitialDetailCode = /^\d{6}$/.test(String(initialDetailCode || '').trim()) ? String(initialDetailCode).trim() : '';
    const detailCode = ref(normalizedInitialDetailCode), detailTab = ref('trend'), chartMode = ref('history');
    const snapshotRevision = ref(0);
    const detailCache = reactive({});
    let saveTimer = null, returnFocus = null;
    function notifySnapshotLoaded() {
        snapshotRevision.value++;
    }

    function saveWorkspace() {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = null;
        if (!storageReadable) return;
        try {
            localStorage.setItem(FUND_WORKSPACE_KEY, JSON.stringify({ groups: groups.value, archive: fundArchive.value }));
            workspaceError.value = '';
        } catch { workspaceError.value = '本地存储空间不足，新增行情尚未保存，请导出备份。'; }
    }
    function recordObservation(code, data) {
        if (!storageReadable || !recordFundObservation(fundArchive.value, code, data)) return;
        if (!saveTimer) saveTimer = setTimeout(saveWorkspace, 500);
    }
    function commitHoldings(nextHoldings, nextGroups = groups.value) {
        if (!storageReadable) throw new Error(workspaceError.value);
        commitFundBackup({ holdings: nextHoldings, groups: nextGroups, archive: fundArchive.value, history: history.value });
        holdings.value = nextHoldings;
        groups.value = nextGroups;
    }
    function saveGroup() {
        try {
            const name = validateGroupName(groupName.value), previous = renameGroupFrom.value;
            if (groups.value.includes(name) && name !== previous) throw new Error('该分组已存在');
            const nextGroups = previous === null ? [...groups.value, name] : groups.value.map(g => g === previous ? name : g);
            validateFundGroups(nextGroups);
            commitHoldings(holdings.value.map(h => previous !== null && h.group === previous ? { ...h, group: name } : h), nextGroups);
            if (activeGroup.value === previous) activeGroup.value = name;
            groupName.value = ''; renameGroupFrom.value = null;
            showToast('分组已保存', 'success');
        } catch (error) { showToast(error.message, 'error'); }
    }
    function removeGroup(name) {
        try {
            commitHoldings(holdings.value.map(h => h.group === name ? { ...h, group: '' } : h), groups.value.filter(g => g !== name));
            if (activeGroup.value === name) activeGroup.value = '';
            if (renameGroupFrom.value === name) { renameGroupFrom.value = null; groupName.value = ''; }
            showToast('分组已移除，基金保留在未分组', 'info');
        } catch (error) { showToast(error.message, 'error'); }
    }
    function assignGroup(code, name) {
        if (name && !groups.value.includes(name)) return;
        try { commitHoldings(holdings.value.map(h => h.code === code ? { ...h, group: name } : h)); }
        catch (error) { showToast(error.message, 'error'); }
    }
    function exportBackup() {
        const data = { format: 'fund-portfolio', version: 1, exportedAt: new Date(fundNow()).toISOString(),
            holdings: holdings.value, groups: groups.value, archive: fundArchive.value, history: history.value,
            clearedPositions: clearedPositions ? clearedPositions.value : [] };
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url; link.download = `持仓视界备份-${formatDate()}.json`;
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    function previewBackup() {
        importPreview.value = null; importError.value = '';
        try { importPreview.value = parseFundBackup(backupText.value); }
        catch (error) { importError.value = error.message; }
    }
    async function readBackupFile(event) {
        const file = event.target.files[0];
        if (!file) return;
        importPreview.value = null; importError.value = '';
        try {
            if (file.size > 5 * 1024 * 1024) throw new Error('备份文件超过 5 MB');
            backupText.value = await file.text(); previewBackup();
        } catch (error) { importError.value = error.message; }
        event.target.value = '';
    }
    const importCounts = computed(() => {
        const incoming = importPreview.value ? importPreview.value.holdings : [];
        const duplicates = incoming.filter(item => holdings.value.some(h => h.code === item.code)).length;
        return { added: incoming.length - duplicates, duplicates };
    });
    function applyBackup() {
        if (!importPreview.value) return false;
        try {
            if (!storageReadable) throw new Error(workspaceError.value);
            const currentState = { holdings: holdings.value, groups: groups.value, archive: fundArchive.value, history: history.value };
            if (clearedPositions) currentState.clearedPositions = clearedPositions.value;
            const merged = mergeFundBackup(currentState, importPreview.value, importOverwrite.value);
            commitFundBackup(merged);
            holdings.value = merged.holdings; groups.value = merged.groups; fundArchive.value = merged.archive; history.value = merged.history;
            if (clearedPositions && Array.isArray(merged.clearedPositions)) clearedPositions.value = merged.clearedPositions;
            importPreview.value = null; backupText.value = ''; backupOpen.value = false;
            showToast('备份已合并，已有基金按预览设置处理', 'success');
            return true;
        } catch (error) { importError.value = error.message; return false; }
    }

    const selectedHolding = computed(() => holdings.value.find(h => h.code === detailCode.value) || null);
    const detailState = computed(() => detailCache[detailCode.value] || {});
    const detailEntry = computed(() => fundArchive.value[detailCode.value] || { days: [], intraday: [] });
    const detailOfficial = computed(() => detailEntry.value.days.filter(day => day.official).slice(-1)[0] || null);
    const detailEstimate = computed(() => detailEntry.value.days.filter(day => day.estimate).slice(-1)[0] || null);
    const reviewRows = computed(() => fundReviewRows(detailEntry.value));
    const reviewStats = computed(() => {
        const pairs = reviewRows.value.filter(row => row.deviation !== null);
        return { count: pairs.length, mae: pairs.length ? pairs.reduce((sum, row) => sum + Math.abs(row.deviation), 0) / pairs.length : null };
    });
    const combinedReviewRows = computed(() => {
        snapshotRevision.value;
        const serverLive = getServerFundReview(detailCode.value)?.liveReview || [];
        return mergeFundReviewRows(detailEntry.value, serverLive);
    });
    const combinedReviewStats = computed(() => {
        const pairs = combinedReviewRows.value.filter(row => row.deviation !== null);
        return { count: pairs.length, mae: pairs.length ? pairs.reduce((sum, row) => sum + Math.abs(row.deviation), 0) / pairs.length : null };
    });
    const detailBacktestReview = computed(() => {
        snapshotRevision.value;
        const code = detailCode.value;
        if (!code) return null;
        const serverBt = getServerFundReview(code)?.backtestReview;
        if (serverBt && Array.isArray(serverBt.days) && serverBt.days.length) return serverBt;
        const cal = detailState.value.calibration || getCachedFundCalibration(code);
        if (cal && Array.isArray(cal.backtestDays) && cal.backtestDays.length) {
            return {
                mode: cal.mode,
                sampleDays: cal.sampleDays || cal.backtestDays.length,
                r2: cal.r2,
                mae: cal.mae30,
                hitRate05: cal.hitRate05,
                maxAbsDev: cal.maxAbsDev,
                days: cal.backtestDays
            };
        }
        return null;
    });
    const detailChart = computed(() => {
        const intraday = chartMode.value === 'intraday';
        const points = intraday ? detailEntry.value.intraday.filter(p => p.quoteTime.slice(0, 10) === formatDate(currentTime.value))
            .map(p => ({ time: parseEstimateTimestamp(p.quoteTime), label: p.quoteTime, value: p.nav }))
            : detailEntry.value.days.filter(day => day.official).map(day => ({ time: Date.parse(day.date + 'T12:00:00+08:00'), label: day.date, value: day.official.nav }));
        return buildFundChart(points, intraday);
    });
    const detailContributions = computed(() => {
        const state = detailState.value;
        const now = beijingDate(currentTime.value);
        const time = now.getUTCHours() * 100 + now.getUTCMinutes();
        const stockSession = isTradingTime.value && ((time >= 930 && time <= 1130) || (time >= 1300 && time <= 1500));
        const hkSession = isTradingTime.value && ((time >= 930 && time <= 1200) || (time >= 1300 && time <= 1600));
        return state.disclosure ? calculateHoldingContributions(state.disclosure, state.quotes || {}, formatDate(currentTime.value), currentTime.value.getTime(), { cn: stockSession, hk: hkSession }) : null;
    });
    async function refreshDetailQuotes() {
        const state = detailCache[detailCode.value];
        if (!state || !state.disclosure || state.quotesLoading) return;
        state.quotesLoading = true; state.quotesError = '';
        try { state.quotes = await fetchHoldingQuotes(state.disclosure.rows); state.quotesAt = fundNow(); }
        catch { state.quotes = {}; state.quotesError = '股票行情暂不可用，贡献不按零计算。'; }
        finally { state.quotesLoading = false; }
    }
    async function loadFundDetails(force = false) {
        const code = detailCode.value;
        if (!code) return;
        if (!detailCache[code]) detailCache[code] = {};
        const state = detailCache[code];
        if (state.loading) return;
        if (!force && state.loadedAt && fundNow() - state.loadedAt < 5 * 60000) {
            if (!state.profile) state.profile = getCachedStructuralProfile(code);
            if (!state.calibration) state.calibration = getCachedFundCalibration(code);
            await refreshDetailQuotes();
            return;
        }
        state.loading = true; state.historyError = ''; state.holdingsError = '';
        let historyRows = null;
        const cachedProfile = !force ? getCachedStructuralProfile(code) : null;
        if (cachedProfile) {
            state.profile = cachedProfile;
            if (!state.calibration) state.calibration = getCachedFundCalibration(code);
            if (cachedProfile.disclosure) {
                state.disclosure = cachedProfile.disclosure;
                if (detailCode.value === code) refreshDetailQuotes();
            }
        }
        const holdingsTask = (cachedProfile && cachedProfile.disclosure)
            ? Promise.resolve()
            : fetchFundMobileData('FundMNInverstPosition', code).then(async payload => {
                state.disclosure = normalizeFundHoldings(payload);
                if (detailCode.value === code) await refreshDetailQuotes();
            }).catch(() => { state.holdingsError = '披露持仓获取失败，请稍后重试。'; });
        await Promise.allSettled([
            fetchFundMobileData('FundMNHisNetList', code, { pageIndex: '1', pageSize: '90' }).then(payload => {
                const rows = normalizeFundHistory(payload);
                if (!rows.length) throw new Error('暂无正式净值历史');
                historyRows = rows;
                rows.forEach(row => recordObservation(code, { source: 'official', valueDate: row.date, gsz: row.nav, gszzl: row.percent, receivedAt: fundNow() }));
            }).catch(() => { state.historyError = '历史净值获取失败；已有本地记录仍可查看。'; }),
            holdingsTask
        ]);
        state.loadedAt = fundNow(); state.loading = false;
        if (!state.historyError || !state.holdingsError) {
            fetchFundStructuralProfile(code, force, state.disclosure ? { disclosure: state.disclosure } : {})
                .then(profile => {
                    if (!profile) return null;
                    state.profile = profile;
                    return ensureFundCalibration(code, profile, formatDate(currentTime.value), force, historyRows);
                })
                .then(cal => { if (cal) state.calibration = cal; })
                .catch(() => {});
        }
    }
    function openFundDetails(code) {
        returnFocus = document.activeElement;
        detailCode.value = code; detailTab.value = 'trend';
        nextTick(() => document.getElementById('fund-detail-close')?.focus());
        loadFundDetails();
    }
    function closeFundDetails() {
        detailCode.value = '';
        if (returnFocus && returnFocus.isConnected) returnFocus.focus();
    }
    function openWorkspaceDialog(type) {
        returnFocus = document.activeElement;
        if (type === 'groups') groupEditorOpen.value = true;
        else backupOpen.value = true;
        nextTick(() => document.getElementById(type === 'groups' ? 'group-name' : 'backup-text')?.focus());
    }
    function closeWorkspaceDialog() {
        groupEditorOpen.value = false; backupOpen.value = false;
        if (returnFocus && returnFocus.isConnected) returnFocus.focus();
    }
    function trapFundDialog(event) {
        if (event.key !== 'Tab') return;
        const nodes = [...event.currentTarget.querySelectorAll('button, input, select, textarea, summary, [tabindex="0"]')]
            .filter(node => !node.disabled && node.getClientRects().length);
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (!first) return;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    onMounted(() => { window.addEventListener('pagehide', saveWorkspace); });
    onBeforeUnmount(() => { saveWorkspace(); window.removeEventListener('pagehide', saveWorkspace); });
    return { groups, activeGroup, groupEditorOpen, groupName, renameGroupFrom, workspaceError, fundArchive, detailCache,
        saveGroup, removeGroup, assignGroup, recordObservation, exportBackup, backupOpen, backupText, importPreview, importOverwrite, importError,
        previewBackup, readBackupFile, importCounts, applyBackup, detailCode, detailTab, chartMode, selectedHolding, detailState, detailEntry,
        detailOfficial, detailEstimate, reviewRows, reviewStats, combinedReviewRows, combinedReviewStats, detailBacktestReview,
        notifySnapshotLoaded, detailChart, detailContributions, openFundDetails, closeFundDetails,
        loadFundDetails, refreshDetailQuotes, trapFundDialog, openWorkspaceDialog, closeWorkspaceDialog, fundObservationSource };
}
;
/* =========================================================
 * 持仓视界 P1 核心模块（零服务端图片上传）
 * 1. 本机浏览器 OCR 截图解析 + 全市场基金模糊匹配 + 文本批量解析
 * 2. 15:00 收盘日报卡数据汇总 & Canvas 分享图生成
 * 3. 20:30 晚间净值揭晓自动对账 & Canvas 分享图生成
 * ========================================================= */

function p1Round2(n) {
    const num = Number(n);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function p1SafeNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}

function p1NullableNum(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

function p1FormatSignedPct(v, digits = 2) {
    const n = p1NullableNum(v);
    if (n === null) return '—';
    const fixed = Math.abs(n).toFixed(digits);
    return (n > 0 ? '+' : (n < 0 ? '-' : '')) + fixed + '%';
}

function p1FormatMoney(v) {
    const n = p1NullableNum(v);
    if (n === null) return '—';
    return '¥' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function p1FormatSignedMoney(v) {
    const n = p1NullableNum(v);
    if (n === null) return '—';
    const sign = n > 0 ? '+' : (n < 0 ? '-' : '');
    return sign + '¥' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const OCR_UI_NOISE_RE = /(?:支付宝|天天基金|余额宝|财富号|理财智库|自选基金|持有基金|基金详情|金选|定投中|已定投|日定投|周定投|月定投|定投|满7天|免申购费|免赎回费|低费率|待更新|场外|热销|人气|热|净值估算|更新中|收益明细|查看全部|昨日收益|持有收益|累计收益|持仓金额|当前市值|预估收益|持有(?!期))/g;
const OCR_CHROME_ROW_RE = /^(?:全部|偏股|偏债|指数|黄金|QDII|货币|债基|固收|混合|股票|定投|排序|管理|添加|编辑|筛选|搜索|首页|理财|基金|自选|我的|(?:基金|账户|持仓|理财)?总(?:资产|金额|市值)(?:\([元￥]\))?|总资产|总金额|昨日收益|持有收益|累计收益|收益明细|查看全部|金额\/昨日|名称|持有|估值|涨跌幅|收益率)$/i;

function normalizeOcrFundName(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    s = s
        .replace(/[（【〔]/g, '(')
        .replace(/[）】〕]/g, ')')
        .replace(/[·•・`'"“”‘’|｜\\/_~～*＊#@$￥¥]/g, '')
        .replace(/(?:\.\.\.|…)+$/g, '')
        .replace(OCR_UI_NOISE_RE, '');

    const replacements = [
        [/混台/g, '混合'],
        [/联按/g, '联接'],
        [/联搂/g, '联接'],
        [/蓝等/g, '蓝筹'],
        [/白洒/g, '白酒'],
        [/半导休/g, '半导体'],
        [/医庁/g, '医疗'],
        [/指致/g, '指数'],
        [/发起试/g, '发起式'],
        [/发超/g, '发起'],
        [/L[0O]F/gi, 'LOF'],
        [/[0O]DII|QD11|QDI1|QD1I/gi, 'QDII'],
        [/[E工]丁F|工TF|ET下/gi, 'ETF']
    ];
    for (const [re, rep] of replacements) {
        s = s.replace(re, rep);
    }
    return s.replace(/\s+/g, '').trim();
}

function normalizeOcrNumber(raw) {
    if (raw === null || raw === undefined) return null;
    let s = String(raw).trim();
    if (!s) return null;
    s = s
        .replace(/[¥￥元,\s]/g, '')
        .replace(/^[—–－一]/, '-')
        .replace(/^十/, '+')
        .replace(/(\d)。(\d)/g, '$1.$2')
        .replace(/[Oo]/g, '0')
        .replace(/[lI|]/g, '1');
    const isPercent = s.endsWith('%');
    if (isPercent) s = s.slice(0, -1);
    if (!/^[+-]?\d+(?:\.\d+)?$/.test(s)) return null;
    const value = Number(s);
    if (!Number.isFinite(value)) return null;
    return {
        value,
        hasExplicitSign: /^[+-]/.test(s),
        isPercent,
        raw: String(raw)
    };
}

function extractShareClassP1(name) {
    const clean = String(name || '').trim().replace(/(?:\.\.\.|…)+$/g, '');
    const m = clean.match(/(?:[\u4e00-\u9fa5\d)）])([ACEYI])(?:类|份额)?$/i);
    return m ? m[1].toUpperCase() : '';
}

function compactFundKey(name) {
    return normalizeOcrFundName(name)
        .replace(/[()（）\-]/g, '')
        .toUpperCase();
}

function buildFundNameMatcher(catalogPairs = [], preferredCodes = []) {
    const preferredSet = new Set(Array.isArray(preferredCodes) ? preferredCodes : [...(preferredCodes || [])]);
    const items = [];
    const byCode = new Map();
    const bigramIndex = new Map();

    const addEntry = (code, name) => {
        const cleanCode = String(code || '').trim();
        const cleanName = String(name || '').trim();
        if (!/^\d{6}$/.test(cleanCode) || !cleanName || byCode.has(cleanCode)) return;
        const normName = normalizeOcrFundName(cleanName);
        const compact = compactFundKey(cleanName);
        if (!compact) return;
        const bigrams = new Set();
        for (let i = 0; i < compact.length - 1; i++) {
            bigrams.add(compact.slice(i, i + 2));
        }
        const entry = {
            code: cleanCode,
            name: cleanName,
            normName,
            compact,
            bigrams,
            shareClass: extractShareClassP1(cleanName),
            preferred: preferredSet.has(cleanCode)
        };
        const idx = items.length;
        items.push(entry);
        byCode.set(cleanCode, entry);
        for (const bg of bigrams) {
            let list = bigramIndex.get(bg);
            if (!list) {
                list = [];
                bigramIndex.set(bg, list);
            }
            list.push(idx);
        }
    };

    for (const row of (catalogPairs || [])) {
        if (Array.isArray(row)) addEntry(row[0], row[1]);
        else if (row && typeof row === 'object') addEntry(row.code, row.name);
    }

    function scoreCandidate(entry, qCompact, qClass) {
        if (!qCompact) return 0;
        if (entry.compact === qCompact) return 100;
        let score = 0;
        if (qCompact.length >= 4 && entry.compact.startsWith(qCompact)) {
            score = Math.max(score, Math.min(92, 62 + (qCompact.length / entry.compact.length) * 30));
        } else if (qCompact.length >= 4 && entry.compact.includes(qCompact)) {
            score = Math.max(score, Math.min(82, 52 + (qCompact.length / entry.compact.length) * 28));
        } else if (entry.compact.length >= 4 && qCompact.startsWith(entry.compact)) {
            score = Math.max(score, Math.min(85, 55 + (entry.compact.length / qCompact.length) * 28));
        }

        // 顺序子序列字符覆盖度 + 2-gram Jaccard 重合度
        let qi = 0;
        let matchedChars = 0;
        for (let ei = 0; ei < entry.compact.length && qi < qCompact.length; ei++) {
            if (entry.compact[ei] === qCompact[qi]) {
                matchedChars++;
                qi++;
            }
        }
        const seqCov = matchedChars / qCompact.length;
        let inter = 0;
        const qBgCount = Math.max(1, qCompact.length - 1);
        for (let i = 0; i < qCompact.length - 1; i++) {
            if (entry.bigrams.has(qCompact.slice(i, i + 2))) inter++;
        }
        const union = qBgCount + Math.max(1, entry.bigrams.size) - inter;
        const jaccard = union > 0 ? inter / union : 0;
        const qBgCov = inter / qBgCount;
        const fuzzyScore = seqCov * 34 + qBgCov * 24 + jaccard * 18;
        score = Math.max(score, Math.min(84, fuzzyScore));

        if (qClass && entry.shareClass) {
            score += qClass === entry.shareClass ? 12 : -15;
        }
        if (entry.preferred) score += 3;
        return Math.max(0, Math.min(99, Math.round(score)));
    }

    function match(rawName, explicitCode = '') {
        const cleanExplicit = String(explicitCode || '').trim();
        if (/^\d{6}$/.test(cleanExplicit) && byCode.has(cleanExplicit)) {
            const hit = byCode.get(cleanExplicit);
            return {
                code: hit.code,
                name: hit.name,
                score: 100,
                confidence: 'high',
                candidates: [{ code: hit.code, name: hit.name, score: 100 }]
            };
        }
        const rawStr = String(rawName || '').trim();
        const codeInName = rawStr.match(/(?:^|\D)(\d{6})(?:\D|$)/);
        if (codeInName && byCode.has(codeInName[1])) {
            const hit = byCode.get(codeInName[1]);
            return {
                code: hit.code,
                name: hit.name,
                score: 100,
                confidence: 'high',
                candidates: [{ code: hit.code, name: hit.name, score: 100 }]
            };
        }

        const qNorm = normalizeOcrFundName(rawStr);
        const qClass = extractShareClassP1(qNorm || rawStr);
        const qCompact = compactFundKey(rawStr);
        if (!qCompact || qCompact.length < 2) {
            return { code: '', name: '', score: 0, confidence: 'low', candidates: [] };
        }

        const hitCounts = new Map();
        for (let i = 0; i < qCompact.length - 1; i++) {
            const list = bigramIndex.get(qCompact.slice(i, i + 2));
            if (!list) continue;
            for (const idx of list) {
                hitCounts.set(idx, (hitCounts.get(idx) || 0) + 1);
            }
        }
        // 同时优先考察所有热门基金，避免短名截断漏掉高权重热门基金
        const candidateSet = new Set(
            [...hitCounts.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 160)
                .map(x => x[0])
        );
        for (let i = 0; i < items.length && candidateSet.size < 220; i++) {
            if (items[i].preferred) candidateSet.add(i);
        }

        const scored = [];
        for (const idx of candidateSet) {
            const entry = items[idx];
            const score = scoreCandidate(entry, qCompact, qClass);
            if (score >= 28) {
                scored.push({ code: entry.code, name: entry.name, score, preferred: entry.preferred });
            }
        }
        scored.sort((a, b) => b.score - a.score || (b.preferred ? 1 : 0) - (a.preferred ? 1 : 0) || a.code.localeCompare(b.code));
        const top3 = scored.slice(0, 3).map(({ code, name, score }) => ({ code, name, score }));
        const best = top3[0];
        if (!best) {
            return { code: '', name: '', score: 0, confidence: 'low', candidates: [] };
        }
        return {
            code: best.code,
            name: best.name,
            score: best.score,
            confidence: best.score >= 75 ? 'high' : (best.score >= 48 ? 'medium' : 'low'),
            candidates: top3
        };
    }

    return { size: items.length, get: code => byCode.get(String(code || '').trim()) || null, match };
}

function finalizeParsedHoldingRow(fields, matcher, rowIdx) {
    let { rawName = '', explicitCode = '', amount = null, profit = null, rate = null } = fields;
    if (amount !== null && rate !== null && profit === null && rate > -99) {
        profit = p1Round2(amount - amount / (1 + rate / 100));
    }
    if (profit !== null && profit > 0 && rate !== null && rate < -0.2) {
        profit = -Math.abs(profit);
    }
    const cleanName = normalizeOcrFundName(rawName) || String(rawName || '').trim();
    const matched = matcher
        ? matcher.match(cleanName || rawName, explicitCode)
        : { code: explicitCode || '', name: cleanName, score: explicitCode ? 100 : 0, confidence: explicitCode ? 'high' : 'low', candidates: [] };
    if (!matched.code && amount === null && profit === null) return null;
    if (!cleanName && !explicitCode) return null;
    return {
        id: `ocr-${rowIdx}-${matched.code || Date.now()}`,
        rawName: String(rawName || '').trim() || matched.name || explicitCode,
        code: matched.code || explicitCode || '',
        name: matched.name || cleanName || (explicitCode ? `基金 ${explicitCode}` : ''),
        candidates: matched.candidates || [],
        score: matched.score || 0,
        confidence: matched.confidence || 'low',
        amount: amount !== null ? p1Round2(amount) : '',
        profit: profit !== null ? p1Round2(profit) : (amount !== null ? 0 : ''),
        rate: rate !== null ? p1Round2(rate) : null,
        watchlistOnly: Boolean(matched.code && amount === null && profit === null),
        selected: Boolean(matched.code && ((amount !== null && amount > 0) || (amount === null && profit === null)))
    };
}

function deduplicateParsedRows(rows) {
    const seen = new Map();
    const result = [];
    for (const row of rows) {
        if (!row) continue;
        if (!row.code) {
            result.push(row);
            continue;
        }
        const prevIdx = seen.get(row.code);
        if (prevIdx === undefined) {
            seen.set(row.code, result.length);
            result.push(row);
        } else {
            const prev = result[prevIdx];
            const prevReady = (prev.amount > 0 ? 2 : 0) + (prev.score || 0) / 100;
            const curReady = (row.amount > 0 ? 2 : 0) + (row.score || 0) / 100;
            if (curReady > prevReady) result[prevIdx] = row;
        }
    }
    return result;
}

function parseOcrTextLine(lineText, matcher) {
    const line = String(lineText || '').trim();
    if (!line || OCR_CHROME_ROW_RE.test(line.replace(/\s+/g, ''))) return null;
    const tokens = line
        .replace(/[，,;\t]+/g, ' ')
        .split(/\s+/)
        .filter(Boolean);
    if (!tokens.length) return null;

    let explicitCode = '';
    const textParts = [];
    const numTokens = [];
    for (const tok of tokens) {
        if (!explicitCode && /^\d{6}$/.test(tok)) {
            explicitCode = tok;
            continue;
        }
        const parsedNum = normalizeOcrNumber(tok);
        if (parsedNum) {
            numTokens.push(parsedNum);
        } else {
            textParts.push(tok);
        }
    }
    const rawName = textParts.join(' ').trim();
    if (!rawName && !explicitCode) return { isNumericOnly: numTokens.length > 0, numTokens };

    let amount = null;
    let profit = null;
    let rate = null;
    for (const nt of numTokens) {
        if (nt.isPercent) {
            if (rate === null) rate = nt.value;
        } else if (nt.hasExplicitSign && amount !== null && profit === null) {
            profit = nt.value;
        } else if (amount === null && !nt.hasExplicitSign && nt.value >= 0.01) {
            amount = nt.value;
        } else if (profit === null) {
            profit = nt.value;
        }
    }
    return { isNumericOnly: false, rawName, explicitCode, amount, profit, rate };
}

function parseTextHoldings(rawText, matcher) {
    const lines = String(rawText || '').split(/\r?\n/);
    const staged = [];
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || /^#/.test(line)) continue;
        const multiTokens = line.replace(/[，,;；、|\t]+/g, ' ').split(/\s+/).filter(Boolean);
        if (multiTokens.length >= 2 && multiTokens.every(t => /^\d{6}$/.test(t))) {
            const isMultiCodeLine = multiTokens.length >= 3
                || /^0/.test(multiTokens[1])
                || Boolean(matcher && typeof matcher.get === 'function' && matcher.get(multiTokens[1]));
            if (isMultiCodeLine) {
                for (const tok of multiTokens) {
                    staged.push({ isNumericOnly: false, rawName: '', explicitCode: tok, amount: null, profit: null, rate: null });
                }
                continue;
            }
        }
        const parsed = parseOcrTextLine(line, matcher);
        if (!parsed) continue;
        if (parsed.isNumericOnly) {
            const last = staged[staged.length - 1];
            if (last) {
                for (const nt of parsed.numTokens) {
                    if (nt.isPercent && last.rate === null) last.rate = nt.value;
                    else if (last.amount === null && !nt.hasExplicitSign && nt.value >= 0.01) last.amount = nt.value;
                    else if (last.profit === null) last.profit = nt.value;
                }
            }
            continue;
        }
        if (!/[\u4e00-\u9fa5]/.test(parsed.rawName) && !parsed.explicitCode) continue;
        staged.push(parsed);
    }
    return deduplicateParsedRows(staged.map((item, i) => finalizeParsedHoldingRow(item, matcher, i)));
}

function extractBboxWords(ocrInput) {
    if (Array.isArray(ocrInput?.words) && ocrInput.words.length) {
        return ocrInput.words.filter(w => w && w.text && w.bbox);
    }
    if (Array.isArray(ocrInput?.lines) && ocrInput.lines.length) {
        const words = [];
        for (const line of ocrInput.lines) {
            if (Array.isArray(line?.words) && line.words.length) {
                for (const w of line.words) {
                    if (w && w.text && w.bbox) words.push(w);
                }
            } else if (line && line.text && line.bbox) {
                words.push({ text: line.text, bbox: line.bbox });
            }
        }
        return words;
    }
    return [];
}

function parseOcrHoldings(ocrInput, matcher) {
    if (typeof ocrInput === 'string') {
        return parseTextHoldings(ocrInput, matcher);
    }
    const words = extractBboxWords(ocrInput);
    if (!words.length) {
        return parseTextHoldings(ocrInput?.text || '', matcher);
    }

    const widths = words.map(w => p1SafeNum(w.bbox.x1));
    const heights = words.map(w => Math.max(4, p1SafeNum(w.bbox.y1) - p1SafeNum(w.bbox.y0)));
    heights.sort((a, b) => a - b);
    const medH = heights[Math.floor(heights.length / 2)] || 24;
    const W = p1SafeNum(ocrInput.width) || Math.max(...widths, 1000);
    const H = p1SafeNum(ocrInput.height) || Math.max(...words.map(w => p1SafeNum(w.bbox.y1)), 1800);

    // 过滤手机顶部系统状态栏（时间 / 信号 / 电量）
    const filteredWords = words
        .filter(w => String(w.text || '').trim() && p1SafeNum(w.bbox.y0) >= H * 0.04)
        .map(w => ({
            text: String(w.text).trim(),
            x0: p1SafeNum(w.bbox.x0),
            y0: p1SafeNum(w.bbox.y0),
            x1: p1SafeNum(w.bbox.x1),
            y1: p1SafeNum(w.bbox.y1),
            cy: (p1SafeNum(w.bbox.y0) + p1SafeNum(w.bbox.y1)) / 2
        }))
        .sort((a, b) => a.cy - b.cy || a.x0 - b.x0);

    const rows = [];
    for (const w of filteredWords) {
        const last = rows[rows.length - 1];
        if (last && Math.abs(w.cy - last.cy) <= medH * 0.65) {
            last.words.push(w);
            last.y0 = Math.min(last.y0, w.y0);
            last.y1 = Math.max(last.y1, w.y1);
            last.cy = (last.y0 + last.y1) / 2;
        } else {
            rows.push({ words: [w], y0: w.y0, y1: w.y1, cy: w.cy });
        }
    }

    // 把每行按横坐标间隔拼接成列区块
    const structuredRows = rows.map(row => {
        const sorted = row.words.slice().sort((a, b) => a.x0 - b.x0);
        const cells = [];
        for (const w of sorted) {
            const prev = cells[cells.length - 1];
            const gap = prev ? (w.x0 - prev.x1) : Infinity;
            const prevIsNum = prev && normalizeOcrNumber(prev.text) !== null;
            const curParsed = normalizeOcrNumber(w.text);
            const curIsNum = curParsed !== null;
            const isAmountToken = curIsNum && (curParsed.hasExplicitSign || curParsed.isPercent || /[,.\u002B\u002D]/.test(w.text) || w.x0 >= W * 0.42);
            const sameSide = prev && ((prev.x0 < W * 0.45 && w.x0 < W * 0.48 && !isAmountToken) || (prevIsNum === curIsNum && gap <= medH * 0.55));
            if (prev && !(!prevIsNum && isAmountToken) && (gap <= medH * 0.45 || (sameSide && gap <= medH * 0.9))) {
                prev.text += w.text;
                prev.x1 = Math.max(prev.x1, w.x1);
            } else {
                cells.push({ text: w.text, x0: w.x0, x1: w.x1 });
            }
        }
        return { y0: row.y0, y1: row.y1, cy: row.cy, cells, joined: cells.map(c => c.text).join('') };
    });

    // 查找表头（如「名称 / 金额 / 持有收益」），忽略上方总资产卡片
    let bodyStartIdx = 0;
    for (let i = 0; i < structuredRows.length; i++) {
        const txt = structuredRows[i].joined.replace(/\s+/g, '');
        if (/名称/.test(txt) && /(金额|持有收益|昨日|估值|收益率|最新净值)/.test(txt)) {
            bodyStartIdx = i + 1;
            break;
        }
    }

    const bodyRows = structuredRows.slice(bodyStartIdx);
    const items = [];
    for (let i = 0; i < bodyRows.length; i++) {
        const row = bodyRows[i];
        const cleanJoined = row.joined.replace(/\s+/g, '');
        if (!cleanJoined || OCR_CHROME_ROW_RE.test(cleanJoined) || /^(?:\d{1,2}:\d{2}|[45]G|\d+%)$/.test(cleanJoined)) {
            continue;
        }

        const leftCells = [];
        const numCells = [];
        let explicitCode = '';
        for (const c of row.cells) {
            const cleanCell = c.text.trim();
            if (!cleanCell) continue;
            if (/^\d{6}$/.test(cleanCell) && !explicitCode) {
                explicitCode = cleanCell;
                continue;
            }
            const parsedNum = normalizeOcrNumber(cleanCell);
            if (parsedNum) {
                numCells.push({ ...parsedNum, x0: c.x0, x1: c.x1 });
            } else if (c.x0 < W * 0.62) {
                leftCells.push(cleanCell);
            }
        }

        const rawNameCandidate = leftCells.join('').trim();
        const cleanedLabel = normalizeOcrFundName(rawNameCandidate);
        const hasFundName = (/[\u4e00-\u9fa5]{2,}/.test(cleanedLabel) && !OCR_CHROME_ROW_RE.test(cleanedLabel)) || Boolean(explicitCode);
        if (!hasFundName) continue;

        let amount = null;
        let profit = null;
        let rate = null;

        // 按 X 坐标从左到右判定数值列（中列多为持有金额，右列多为收益）
        const nonPctNums = numCells.filter(n => !n.isPercent).sort((a, b) => a.x0 - b.x0);
        const pctNums = numCells.filter(n => n.isPercent);
        if (pctNums.length) rate = pctNums[0].value;

        if (nonPctNums.length >= 2) {
            const first = nonPctNums[0];
            const second = nonPctNums[nonPctNums.length - 1];
            amount = first.value >= 0.01 ? first.value : null;
            profit = second.value;
        } else if (nonPctNums.length === 1) {
            const only = nonPctNums[0];
            if (only.hasExplicitSign || only.x0 >= W * 0.72) {
                profit = only.value;
            } else if (only.value >= 0.01) {
                amount = only.value;
            }
        }

        // 检查紧随其后的次行（常见于支付宝/天天基金两行样式：第2行带收益率 % 与昨日收益）
        let consumedNextRows = 0;
        for (let look = 1; look <= 2 && i + look < bodyRows.length; look++) {
            const nextRow = bodyRows[i + look];
            const anchorY1 = bodyRows[i + look - 1].y1;
            if (nextRow.y0 - anchorY1 > medH * 2.8) break;
            const nextLeft = nextRow.cells.filter(c => c.x0 < W * 0.56 && !normalizeOcrNumber(c.text) && !/^\d{6}$/.test(c.text.trim()))
                .map(c => normalizeOcrFundName(c.text)).join('');
            const nextHasNewFund = /[\u4e00-\u9fa5]{3,}/.test(nextLeft) && !OCR_CHROME_ROW_RE.test(nextLeft);
            if (nextHasNewFund) break;

            for (const c of nextRow.cells) {
                const nt = normalizeOcrNumber(c.text);
                if (!nt) continue;
                if (nt.isPercent && rate === null) {
                    rate = nt.value;
                } else if (!nt.isPercent) {
                    if (amount === null && !nt.hasExplicitSign && c.x0 < W * 0.7 && nt.value >= 0.01) {
                        amount = nt.value;
                    } else if (profit === null && (nt.hasExplicitSign || c.x0 >= W * 0.6)) {
                        profit = nt.value;
                    }
                }
            }
            consumedNextRows += 1;
        }
        i += consumedNextRows;

        const finalized = finalizeParsedHoldingRow({
            rawName: rawNameCandidate,
            explicitCode,
            amount,
            profit,
            rate
        }, matcher, items.length);
        if (finalized) items.push(finalized);
    }

    return deduplicateParsedRows(items);
}

function deriveHoldingAmounts(row, amountMode = 'value', options = {}) {
    const amount = p1NullableNum(row?.amount);
    const profit = p1NullableNum(row?.profit) ?? 0;
    const allowWatchlist = Boolean(options && options.allowWatchlist);
    if (allowWatchlist && (amount === null || amount === 0) && profit === 0) {
        return { costAmount: 0, cumulativeProfit: 0, isWatchlistOnly: true, valid: true, error: '' };
    }
    if (amount === null || !(amount > 0)) {
        return { costAmount: 0, cumulativeProfit: p1Round2(profit), valid: false, error: '金额需大于 0' };
    }
    const costAmount = amountMode === 'cost' ? p1Round2(amount) : p1Round2(amount - profit);
    const cumulativeProfit = p1Round2(profit);
    if (!(costAmount > 0)) {
        return { costAmount, cumulativeProfit, valid: false, error: '折算投入需大于 0（若为总投入请切换模式）' };
    }
    if (!((costAmount + cumulativeProfit) > 0)) {
        return { costAmount, cumulativeProfit, valid: false, error: '当前市值需大于 0' };
    }
    return { costAmount, cumulativeProfit, valid: true, error: '' };
}

function computePercentile(hist, total, p) {
    const target = total * p;
    let acc = 0;
    for (let i = 0; i < 256; i++) {
        acc += hist[i];
        if (acc >= target) return i;
    }
    return 255;
}

function preprocessOcrCanvas(imageSource) {
    if (typeof document === 'undefined') return null;
    const rawW = imageSource.naturalWidth || imageSource.width || 1080;
    const rawH = imageSource.naturalHeight || imageSource.height || 1920;
    const targetW = Math.min(2000, Math.max(1400, rawW * (rawW < 900 ? 2 : 1)));
    const scale = targetW / rawW;
    const width = Math.round(rawW * scale);
    const height = Math.round(rawH * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(imageSource, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const d = imgData.data;
    const totalPixels = width * height;
    const hist = new Uint32Array(256);
    const gray = new Uint8Array(totalPixels);
    let lumSum = 0;

    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
        gray[p] = g;
        hist[g]++;
        lumSum += g;
    }

    const isDarkMode = (lumSum / Math.max(1, totalPixels)) < 125;
    const pLow = computePercentile(hist, totalPixels, 0.04);
    const pHigh = Math.max(pLow + 16, computePercentile(hist, totalPixels, 0.96));
    const span = 255 / (pHigh - pLow);

    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
        let v = Math.max(0, Math.min(255, Math.round((gray[p] - pLow) * span)));
        if (isDarkMode) v = 255 - v;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas;
}

let tesseractScriptPromise = null;
function loadTesseractScript() {
    if (typeof window === 'undefined') return Promise.reject(new Error('仅支持浏览器环境运行 OCR'));
    if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
        return Promise.resolve(window.Tesseract);
    }
    if (tesseractScriptPromise) return tesseractScriptPromise;
    tesseractScriptPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = '/assets/vendor/tesseract/tesseract.min.js';
        script.async = true;
        script.onload = () => {
            if (window.Tesseract && typeof window.Tesseract.createWorker === 'function') {
                resolve(window.Tesseract);
            } else {
                reject(new Error('Tesseract 脚本加载异常'));
            }
        };
        script.onerror = () => {
            tesseractScriptPromise = null;
            reject(new Error('未能加载本机 OCR 引擎脚本'));
        };
        document.head.appendChild(script);
    });
    return tesseractScriptPromise;
}

function loadImageFromFile(file) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error(`图片无法读取：${file?.name || '未知文件'}`));
        };
        img.src = url;
    });
}

async function runLocalScreenshotOcr(files, options = {}) {
    const fileList = [...(files || [])].slice(0, 5);
    if (!fileList.length) return { rows: [], rawText: '' };
    const { onProgress, catalog = [], preferredCodes = [] } = options;
    const reportProgress = (pct, label) => {
        if (typeof onProgress === 'function') onProgress({ progress: pct, label });
    };

    reportProgress(5, '正在加载本机 OCR 识别引擎（首次约 3–5 秒，截图不会上传）…');
    const Tesseract = await loadTesseractScript();
    const origin = (typeof window !== 'undefined' && window.location && window.location.origin) ? window.location.origin : '';
    let activeFileIndex = 0;

    const worker = await Tesseract.createWorker('chi_sim+eng', 1, {
        workerPath: `${origin}/assets/vendor/tesseract/worker.min.js`,
        corePath: `${origin}/assets/vendor/tesseract`,
        langPath: `${origin}/assets/vendor/tesseract/lang-data`,
        workerBlobURL: false,
        logger: msg => {
            if (!msg) return;
            if (msg.status === 'recognizing text' && Number.isFinite(msg.progress)) {
                const overall = 25 + ((activeFileIndex + msg.progress) / fileList.length) * 70;
                reportProgress(Math.round(overall), `正在识别第 ${activeFileIndex + 1}/${fileList.length} 张截图 (${Math.round(msg.progress * 100)}%)…`);
            } else if (msg.status === 'loading language traineddata' && Number.isFinite(msg.progress)) {
                reportProgress(10 + Math.round(msg.progress * 14), '正在载入中文词库到本机内存…');
            }
        }
    });

    const matcher = buildFundNameMatcher(catalog, preferredCodes);
    const allRows = [];
    const rawChunks = [];

    try {
        for (let i = 0; i < fileList.length; i++) {
            activeFileIndex = i;
            reportProgress(Math.round(25 + (i / fileList.length) * 70), `正在预处理第 ${i + 1}/${fileList.length} 张截图…`);
            const img = await loadImageFromFile(fileList[i]);
            const canvas = preprocessOcrCanvas(img);
            const res = await worker.recognize(canvas);
            const data = res?.data || {};
            if (data.text) rawChunks.push(data.text);
            const parsed = parseOcrHoldings({
                width: canvas.width,
                height: canvas.height,
                words: data.words,
                lines: data.lines,
                text: data.text || ''
            }, matcher);
            allRows.push(...parsed);
        }
    } finally {
        await worker.terminate().catch(() => {});
    }

    reportProgress(100, '本地识别完成，请核对代码与金额');
    return {
        rows: deduplicateParsedRows(allRows),
        rawText: rawChunks.join('\n---\n')
    };
}

/* =========================================================
 * 2. 15:00 收盘日报卡数据汇总 & Canvas 分享图
 * ========================================================= */

function buildClosingReportData({
    date = '',
    metrics = [],
    summary = {},
    insights = {},
    benchmark = null,
    vsBenchmark = null,
    portfolioOverlap = null,
    hideAmounts = false,
    isTradingTime = false,
    isOfficialAll = false
} = {}) {
    const priced = (metrics || []).filter(m => m && m.hasValuation);
    const totalCount = (metrics || []).length;
    const pricedCount = priced.length;
    const gainers = insights.gainers ?? priced.filter(m => m.estChangePercent > 0).length;
    const losers = insights.losers ?? priced.filter(m => m.estChangePercent < 0).length;

    const totalDailyReturn = p1NullableNum(summary.totalDailyReturn);
    const totalDailyProfit = p1NullableNum(summary.totalDailyProfit);
    const hs300Pct = benchmark && Number.isFinite(Number(benchmark.changePercent)) ? Number(benchmark.changePercent) : null;
    const vsHs300 = vsBenchmark !== null && vsBenchmark !== undefined && Number.isFinite(Number(vsBenchmark))
        ? Number(vsBenchmark)
        : (totalDailyReturn !== null && hs300Pct !== null && pricedCount > 0 ? totalDailyReturn - hs300Pct : null);

    let bestFund = insights.best || null;
    if (!bestFund && priced.length) {
        bestFund = priced.slice().sort((a, b) => (p1SafeNum(b.dailyProfit ?? b.estChangePercent) - p1SafeNum(a.dailyProfit ?? a.estChangePercent)))[0];
    }
    let worstFund = insights.worst || null;
    if (!worstFund && priced.length) {
        worstFund = priced.slice().sort((a, b) => (p1SafeNum(a.dailyProfit ?? a.estChangePercent) - p1SafeNum(b.dailyProfit ?? b.estChangePercent)))[0];
    }

    let warning = { level: 'info', title: '组合分布提示', text: '暂未获取到足够重仓股披露，可稍后打开重仓穿透面板核对集中度。' };
    const ovSum = portfolioOverlap?.summary;
    if (ovSum && ovSum.analyzedCount >= 2 && ovSum.top1Stock) {
        const top1 = ovSum.top1Stock;
        const maxPair = ovSum.maxPair && !ovSum.maxPair.limited ? ovSum.maxPair : null;
        if ((maxPair && maxPair.weightOverlapPct >= 20) || top1.totalPortfolioWeight >= 8) {
            const pairPart = maxPair && maxPair.weightOverlapPct >= 20
                ? `「${maxPair.nameA}」与「${maxPair.nameB}」前十大重仓重合达 ${maxPair.weightOverlapPct.toFixed(1)}%`
                : `共 ${ovSum.overlappedStockCount} 只交叉重仓股`;
            warning = {
                level: 'danger',
                title: '高集中度穿透警告',
                text: `第一大隐形重仓 ${top1.name} 已占组合 ${top1.totalPortfolioWeight.toFixed(2)}%（${top1.fundCount} 只基金共持），${pairPart}，波动时同涨同跌效应较强。`
            };
        } else if (ovSum.overlappedStockCount >= 2) {
            warning = {
                level: 'warn',
                title: '中等重合度提示',
                text: `组合内发现 ${ovSum.overlappedStockCount} 只交叉重仓股，头号隐形重仓 ${top1.name} 占组合 ${top1.totalPortfolioWeight.toFixed(2)}%，建议关注单一风格暴露。`
            };
        } else {
            warning = {
                level: 'ok',
                title: '分散度健康',
                text: `穿透前十大重仓分散度良好，头号隐形单股 ${top1.name} 仅占组合 ${top1.totalPortfolioWeight.toFixed(2)}%。`
            };
        }
    } else if (insights.top && p1SafeNum(insights.topWeight) >= 40) {
        warning = {
            level: 'warn',
            title: '单基仓位偏高警告',
            text: `第一大持仓「${insights.top.name}」占组合市值 ${insights.topWeight.toFixed(1)}%，组合净值波动高度受单只基金影响。`
        };
    }

    const sessionLabel = isOfficialAll ? '官方净值终版' : (isTradingTime ? '盘中实时快报' : '收盘日报');
    const cardTitle = isOfficialAll ? '每日收益日报（官方）' : (isTradingTime ? '盘中实时快报' : '每日收盘日报');
    const buttonLabel = isTradingTime ? '盘中快报卡' : '收盘日报卡';
    const enSubtitle = isTradingTime ? 'PORTFOLIO INTRADAY' : 'PORTFOLIO DAILY';
    let beatLabel = '等待沪深300基准';
    if (vsHs300 !== null) {
        beatLabel = vsHs300 > 0.005 ? `跑赢沪深300 +${vsHs300.toFixed(2)}%`
            : (vsHs300 < -0.005 ? `跑输沪深300 ${vsHs300.toFixed(2)}%` : '与沪深300基本持平');
    }

    return {
        date: date || new Date().toISOString().slice(0, 10),
        isTradingTime: Boolean(isTradingTime),
        isIntraday: Boolean(isTradingTime),
        sessionLabel,
        cardTitle,
        buttonLabel,
        enSubtitle,
        hideAmounts: Boolean(hideAmounts),
        totalCount,
        pricedCount,
        gainers,
        losers,
        totalDailyReturn,
        totalDailyProfit,
        hs300Pct,
        vsHs300,
        beatLabel,
        bestFund: bestFund ? {
            code: bestFund.code,
            name: bestFund.name || bestFund.code,
            percent: p1NullableNum(bestFund.estChangePercent),
            dailyProfit: p1NullableNum(bestFund.dailyProfit)
        } : null,
        worstFund: worstFund ? {
            code: worstFund.code,
            name: worstFund.name || worstFund.code,
            percent: p1NullableNum(worstFund.estChangePercent),
            dailyProfit: p1NullableNum(worstFund.dailyProfit)
        } : null,
        penetrationWarning: warning
    };
}

function formatClosingReportText(data) {
    if (!data) return '';
    const profitText = data.hideAmounts ? '' : `（${p1FormatSignedMoney(data.totalDailyProfit)}）`;
    const bestText = data.bestFund
        ? `${data.bestFund.name} ${p1FormatSignedPct(data.bestFund.percent)}${data.hideAmounts ? '' : ' ' + p1FormatSignedMoney(data.bestFund.dailyProfit)}`
        : '—';
    const worstText = data.worstFund
        ? `${data.worstFund.name} ${p1FormatSignedPct(data.worstFund.percent)}${data.hideAmounts ? '' : ' ' + p1FormatSignedMoney(data.worstFund.dailyProfit)}`
        : '—';
    return [
        `【持仓视界 · ${data.date} ${data.sessionLabel}】`,
        `今日组合收益：${p1FormatSignedPct(data.totalDailyReturn)}${profitText} · ${data.gainers}涨 ${data.losers}跌`,
        `大盘对照：${data.beatLabel}${data.hs300Pct !== null ? `（沪深300 ${p1FormatSignedPct(data.hs300Pct)}）` : ''}`,
        `贡献第一名：${bestText}`,
        `拖累第一名：${worstText}`,
        `穿透警告：${data.penetrationWarning?.text || ''}`,
        '工具来源：https://113688.xyz/zh/'
    ].join('\n');
}

/* =========================================================
 * 3. 20:30 晚间净值揭晓自动对账 & Canvas 分享图
 * ========================================================= */

function buildEveningRevealReport({
    holdings = [],
    metrics = [],
    fundArchive = {},
    officialFundNAVs = {},
    realtimeFundEstimates = {},
    getServerReview = null,
    today = '',
    beijingHour = 12,
    isTradingDay = true
} = {}) {
    const list = Array.isArray(holdings) ? holdings : [];
    if (!list.length) return null;

    // 确定目标日期：交易日始终对齐今日（防止盘中误显示昨日作为“目标日期”）；非交易日回溯最近一个有官方净值的交易日
    let latestOfficialDate = '';
    for (const h of list) {
        const off = officialFundNAVs[h.code];
        if (off && off.valueDate && off.valueDate > latestOfficialDate) latestOfficialDate = off.valueDate;
        const archDays = fundArchive?.[h.code]?.days || [];
        for (const d of archDays) {
            if (d?.official?.nav > 0 && d.date && d.date > latestOfficialDate) {
                latestOfficialDate = d.date;
            }
        }
        const srvRows = typeof getServerReview === 'function' ? (getServerReview(h.code)?.liveReview || []) : [];
        for (const sr of srvRows) {
            if (sr && sr.officialNav > 0 && sr.date && sr.date > latestOfficialDate) {
                latestOfficialDate = sr.date;
            }
        }
    }
    const targetDate = isTradingDay ? today : (latestOfficialDate || today);
    const metricByCode = new Map((metrics || []).map(m => [m.code, m]));

    function computeForDate(dateStr) {
        const rows = [];
        let publishedCount = 0;
        let pairedCount = 0;
        let savedEstimateCount = 0;
        let totalProfitDiffYuan = 0;
        let hasAnyProfitDiff = false;
        let absDevSum = 0;
        let weightedDevNum = 0;
        let weightedDevDen = 0;

        for (const h of list) {
            const code = h.code;
            const archDay = (fundArchive?.[code]?.days || []).find(d => d.date === dateStr) || null;
            const rtEst = realtimeFundEstimates?.[code];
            const liveOff = officialFundNAVs?.[code];
            const serverRows = typeof getServerReview === 'function' ? (getServerReview(code)?.liveReview || []) : [];
            const srvDay = Array.isArray(serverRows) ? serverRows.find(r => r && r.date === dateStr) : null;

            let est = null;
            let estOrigin = '';
            if (archDay?.estimate?.nav > 0) {
                est = archDay.estimate;
                estOrigin = '本机采样';
            } else if (rtEst && rtEst.valueDate === dateStr && rtEst.gsz > 0) {
                est = { nav: rtEst.gsz, percent: p1NullableNum(rtEst.gszzl), quoteTime: rtEst.gztime, source: rtEst.source };
                estOrigin = '本机采样';
            } else if (srvDay && p1NullableNum(srvDay.estNav) > 0) {
                est = {
                    nav: Number(srvDay.estNav),
                    percent: p1NullableNum(srvDay.estPct),
                    quoteTime: srvDay.estTime || `${dateStr} 15:00`,
                    source: srvDay.estSource || 'server-close'
                };
                estOrigin = '15:00定格';
            }

            let official = null;
            if (liveOff && liveOff.valueDate === dateStr && liveOff.gsz > 0) {
                official = { nav: liveOff.gsz, percent: p1NullableNum(liveOff.gszzl) };
            } else if (archDay?.official?.nav > 0) {
                official = { nav: archDay.official.nav, percent: p1NullableNum(archDay.official.percent) };
            } else if (srvDay && p1NullableNum(srvDay.officialNav) > 0) {
                official = { nav: Number(srvDay.officialNav), percent: p1NullableNum(srvDay.officialPct) };
            }

            if (est) savedEstimateCount++;
            if (official) publishedCount++;

            const shares = p1SafeNum(h.shares);
            let status = 'waiting';
            let deviationPct = null;
            let returnDiffPct = null;
            let profitDiffYuan = null;

            if (official && est) {
                status = 'paired';
                pairedCount++;
                deviationPct = (est.nav / official.nav - 1) * 100;
                absDevSum += Math.abs(deviationPct);
                if (est.percent !== null && official.percent !== null) {
                    returnDiffPct = est.percent - official.percent;
                }
                const weightBasis = shares > 0 ? shares * official.nav : p1SafeNum(h.costAmount);
                if (weightBasis > 0) {
                    weightedDevNum += deviationPct * weightBasis;
                    weightedDevDen += weightBasis;
                }
                if (shares > 0) {
                    profitDiffYuan = shares * (official.nav - est.nav);
                    totalProfitDiffYuan += profitDiffYuan;
                    hasAnyProfitDiff = true;
                }
            } else if (official) {
                status = 'official_only';
            }

            const m = metricByCode.get(code);
            rows.push({
                code,
                name: h.name || m?.name || `基金 ${code}`,
                status,
                estNav: est ? est.nav : null,
                estPct: est ? est.percent : null,
                estOrigin,
                officialNav: official ? official.nav : null,
                officialPct: official ? official.percent : null,
                deviationPct,
                returnDiffPct,
                profitDiffYuan,
                weightValue: m?.currentValue || p1SafeNum(h.costAmount)
            });
        }

        const pairedItems = rows.filter(x => x.status === 'paired');
        const sortedByAcc = pairedItems.slice().sort((a, b) => Math.abs(a.deviationPct) - Math.abs(b.deviationPct));
        const mostAccurate = sortedByAcc[0] || null;
        const largestMiss = sortedByAcc.length ? sortedByAcc[sortedByAcc.length - 1] : null;
        const avgAbsDeviation = pairedCount > 0 ? absDevSum / pairedCount : null;
        const weightedDeviationPct = weightedDevDen > 0 ? weightedDevNum / weightedDevDen : null;

        rows.sort((a, b) => {
            const order = { paired: 0, official_only: 1, waiting: 2 };
            if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
            return Math.abs(b.deviationPct || 0) - Math.abs(a.deviationPct || 0) || b.weightValue - a.weightValue;
        });

        return {
            date: dateStr,
            publishedCount,
            pairedCount,
            savedEstimateCount,
            avgAbsDeviation,
            weightedDeviationPct,
            totalProfitDiffYuan: hasAnyProfitDiff ? p1Round2(totalProfitDiffYuan) : null,
            hasAnyProfitDiff,
            mostAccurate,
            largestMiss,
            items: rows
        };
    }

    const cur = computeForDate(targetDate);
    let previousDay = null;
    if (isTradingDay && targetDate === today && cur.publishedCount === 0 && latestOfficialDate && latestOfficialDate < today) {
        const prev = computeForDate(latestOfficialDate);
        if (prev.publishedCount > 0) previousDay = prev;
    }

    let phase = 'daytime_pending';
    if (cur.pairedCount > 0 && targetDate === today) phase = 'reconciled';
    else if (cur.pairedCount > 0) phase = 'previous_day';
    else if (isTradingDay && beijingHour >= 19 && cur.publishedCount === 0) phase = 'evening_waiting';
    else if (cur.savedEstimateCount > 0) phase = 'daytime_armed';

    const isPostClose = Boolean(isTradingDay && beijingHour >= 15);
    let headline = '';
    let subline = '';
    if (phase === 'reconciled' || phase === 'previous_day') {
        const absText = Math.abs(cur.weightedDeviationPct ?? cur.avgAbsDeviation ?? 0).toFixed(2);
        const dirWord = (cur.weightedDeviationPct ?? 0) > 0.02 ? '高估' : ((cur.weightedDeviationPct ?? 0) < -0.02 ? '低估' : '仅偏差');
        const diffSuffix = cur.hasAnyProfitDiff
            ? ` · 实际比白天估值${cur.totalProfitDiffYuan >= 0 ? '多赚 ' : '少 '}${p1FormatSignedMoney(cur.totalProfitDiffYuan)}`
            : '';
        headline = `${targetDate === today ? '今天' : targetDate + ' '}组合估值${dirWord} ${absText}%（已对账 ${cur.pairedCount}/${list.length} 只${diffSuffix}）`;
        subline = `平均单基绝对偏差 ${cur.avgAbsDeviation.toFixed(2)}%${cur.mostAccurate ? ` · 最准 ${cur.mostAccurate.name}（${p1FormatSignedPct(cur.mostAccurate.deviationPct)}）` : ''}`;
    } else if (phase === 'evening_waiting') {
        headline = `${targetDate} 晚间净值待揭晓 · 已留存 ${cur.savedEstimateCount}/${list.length} 只收盘估值`;
        subline = '基金公司通常在 19:30–22:30 陆续更新官方净值，点击右侧刷新即可实时对账。';
    } else if (phase === 'daytime_armed') {
        headline = `已留存今日 ${cur.savedEstimateCount}/${list.length} 只估值 · 今晚 20:30 回来看净值揭晓对账`;
        subline = isPostClose
            ? `目标日期 ${targetDate} · 今日 15:02 收盘定格已完成，今晚 20:30 起可对账。`
            : `目标日期 ${targetDate} · 今日采样将于 15:02 收盘定格后补齐，今晚 20:30 起可对账。`;
    } else {
        headline = isPostClose
            ? '今日 15:02 收盘定格已完成，今晚 20:30 起可对账'
            : '今日采样将于 15:02 收盘定格后生成，今晚 20:30 起可对账';
        subline = isPostClose
            ? `目标日期 ${targetDate} · 等待晚间 19:30–22:30 官方净值公布后自动配对。`
            : `目标日期 ${targetDate} · 盘中停留或刷新本页也会自动留存本机估值样本。`;
    }

    return {
        targetDate,
        isToday: targetDate === today,
        isPostClose,
        phase,
        totalCount: list.length,
        publishedCount: cur.publishedCount,
        pairedCount: cur.pairedCount,
        savedEstimateCount: cur.savedEstimateCount,
        avgAbsDeviation: cur.avgAbsDeviation,
        weightedDeviationPct: cur.weightedDeviationPct,
        totalProfitDiffYuan: cur.totalProfitDiffYuan,
        mostAccurate: cur.mostAccurate,
        largestMiss: cur.largestMiss,
        headline,
        subline,
        items: cur.items,
        previousDay
    };
}

function formatEveningRevealText(report, { hideAmounts = false } = {}) {
    if (!report) return '';
    if (report.pairedCount === 0 && (report.phase === 'daytime_pending' || report.phase === 'daytime_armed')) {
        const lines = [
            `【持仓视界 · ${report.targetDate} 晚间净值对账预约】`,
            report.isPostClose
                ? '今日 15:02 收盘定格已完成，今晚 20:30 起可对账。'
                : '今日采样将于 15:02 收盘定格后生成，今晚 20:30 起可对账。',
            `已留存今日估值：${report.savedEstimateCount}/${report.totalCount} 只`
        ];
        if (report.previousDay && report.previousDay.pairedCount > 0) {
            lines.push(`【昨日 ${report.previousDay.date} 对账回顾】已配对 ${report.previousDay.pairedCount}/${report.totalCount} 只，平均偏差 ${(report.previousDay.avgAbsDeviation ?? 0).toFixed(2)}%`);
        }
        lines.push('工具来源：https://113688.xyz/zh/');
        return lines.join('\n');
    }
    const diffLine = (!hideAmounts && report.totalProfitDiffYuan !== null)
        ? `实际与白天估值差额：${p1FormatSignedMoney(report.totalProfitDiffYuan)}`
        : '实际与白天估值差额：金额已隐藏';
    const topRows = report.items.filter(x => x.status === 'paired').slice(0, 5).map(x =>
        `- ${x.name}：估 ${p1FormatSignedPct(x.estPct)} vs 官 ${p1FormatSignedPct(x.officialPct)}（偏差 ${p1FormatSignedPct(x.deviationPct)}）`
    );
    return [
        `【持仓视界 · ${report.targetDate} 晚间净值对账】`,
        report.headline.replace(/\s*·\s*实际比白天估值[^\）]+/, ''),
        diffLine,
        ...(topRows.length ? topRows : ['暂无已配对明细']),
        '工具来源：https://113688.xyz/zh/'
    ].join('\n');
}

/* =========================================================
 * 4. Canvas 高清票根卡片绘制工具（1080 × 1440 小红书 3:4 比例）
 * 四卡统一模板：暖纸外框 + 深绿渐变票面 + 半调点阵 + 金色票孔虚线撕线 + 竖排英文票根
 * ========================================================= */

const CARD_PALETTES = {
    dark: {
        outerBg: '#F7F5EF',
        bgTop: '#0E3B2E',
        bgBottom: '#14532D',
        dotColor: 'rgba(245, 241, 230, 0.08)',
        card: 'rgba(10, 44, 34, 0.56)',
        cardSoft: 'rgba(245, 241, 230, 0.08)',
        border: 'rgba(201, 162, 39, 0.65)',
        borderSoft: 'rgba(245, 241, 230, 0.16)',
        goldLine: 'rgba(201, 162, 39, 0.58)',
        text: '#F5F1E6',
        muted: 'rgba(245, 241, 230, 0.72)',
        accent: '#C9A227',
        accentText: '#0E3B2E',
        accentSoft: 'rgba(201, 162, 39, 0.16)',
        gain: '#FF6B60',
        gainSoft: 'rgba(217, 45, 32, 0.22)',
        loss: '#4ADE80',
        lossSoft: 'rgba(5, 150, 105, 0.22)',
        calm: '#4ADE80',
        warnBg: 'rgba(201, 162, 39, 0.14)',
        dangerBg: 'rgba(217, 45, 32, 0.18)'
    },
    light: {
        outerBg: '#E7E2D6',
        bgTop: '#FFFFFF',
        bgBottom: '#F7F5EF',
        dotColor: 'rgba(14, 59, 46, 0.05)',
        card: '#FFFFFF',
        cardSoft: '#F7F5EF',
        border: 'rgba(201, 162, 39, 0.72)',
        borderSoft: '#E7E2D6',
        goldLine: 'rgba(201, 162, 39, 0.72)',
        text: '#1A1F1C',
        muted: '#5C665F',
        accent: '#C9A227',
        accentText: '#FFFFFF',
        accentSoft: 'rgba(201, 162, 39, 0.12)',
        gain: '#D92D20',
        gainSoft: 'rgba(217, 45, 32, 0.08)',
        loss: '#059669',
        lossSoft: 'rgba(5, 150, 105, 0.08)',
        calm: '#14532D',
        warnBg: 'rgba(201, 162, 39, 0.10)',
        dangerBg: 'rgba(217, 45, 32, 0.08)'
    }
};

function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function drawSpacedText(ctx, text, x, y, spacing = 3) {
    let cursor = x;
    for (const ch of Array.from(String(text || ''))) {
        ctx.fillText(ch, cursor, y);
        cursor += ctx.measureText(ch).width + spacing;
    }
}

function traceTicketPath(ctx, tx, ty, tw, th, tr, tearY, notchR) {
    ctx.beginPath();
    ctx.moveTo(tx + tr, ty);
    ctx.lineTo(tx + tw - tr, ty);
    ctx.arcTo(tx + tw, ty, tx + tw, ty + tr, tr);
    ctx.lineTo(tx + tw, tearY - notchR);
    ctx.arc(tx + tw, tearY, notchR, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(tx + tw, ty + th - tr);
    ctx.arcTo(tx + tw, ty + th, tx + tw - tr, ty + th, tr);
    ctx.lineTo(tx + tr, ty + th);
    ctx.arcTo(tx, ty + th, tx, ty + th - tr, tr);
    ctx.lineTo(tx, tearY + notchR);
    ctx.arc(tx, tearY, notchR, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(tx, ty + tr);
    ctx.arcTo(tx, ty, tx + tr, ty, tr);
    ctx.closePath();
}

function drawTicketShell(ctx, {
    theme = 'dark',
    badgeChar = '值',
    title = '持仓视界',
    subtitle = '',
    pillText = '',
    serialDate = '',
    serialTag = 'DAILY',
    stubFootnote = '数据仅存本机浏览器 · 投资有风险，入市需谨慎'
} = {}) {
    const W = 1080;
    const H = 1440;
    const p = CARD_PALETTES[theme === 'light' ? 'light' : 'dark'];
    const fontSerif = '"Noto Serif SC", "Songti SC", "STSong", serif';
    const fontSans = '"Noto Sans SC", -apple-system, "PingFang SC", sans-serif';
    const fontMono = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, monospace';

    const tx = 28;
    const ty = 28;
    const tw = W - 56;
    const th = H - 56;
    const tr = 32;
    const tearY = 1200;
    const notchR = 24;

    ctx.fillStyle = p.outerBg;
    ctx.fillRect(0, 0, W, H);

    // 票面主体渐变与半调点阵纹理
    ctx.save();
    traceTicketPath(ctx, tx, ty, tw, th, tr, tearY, notchR);
    const bg = ctx.createLinearGradient(0, ty, 0, ty + th);
    bg.addColorStop(0, p.bgTop);
    bg.addColorStop(1, p.bgBottom);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = p.dotColor;
    for (let gx = tx + 16; gx < tx + tw; gx += 24) {
        for (let gy = ty + 16; gy < ty + th; gy += 24) {
            ctx.beginPath();
            ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();

    // 票面外金边与票孔边框
    ctx.save();
    traceTicketPath(ctx, tx, ty, tw, th, tr, tearY, notchR);
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    // 1px 虚线撕线
    ctx.save();
    ctx.strokeStyle = p.goldLine;
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.moveTo(tx + notchR + 14, tearY);
    ctx.lineTo(tx + tw - notchR - 14, tearY);
    ctx.stroke();
    ctx.restore();

    // 顶部品牌徽章 + 宋体标题
    drawRoundedRect(ctx, 72, 68, 56, 56, 14);
    ctx.fillStyle = p.accent;
    ctx.fill();
    ctx.fillStyle = p.accentText;
    ctx.font = `700 30px ${fontSerif}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeChar, 100, 97);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = p.text;
    ctx.font = `700 34px ${fontSerif}`;
    ctx.fillText(title, 144, 96);
    ctx.fillStyle = p.muted;
    ctx.font = `500 20px ${fontMono}`;
    ctx.fillText(subtitle, 144, 128);

    if (pillText) {
        drawRoundedRect(ctx, W - 268, 74, 196, 44, 22);
        ctx.fillStyle = p.accentSoft;
        ctx.fill();
        ctx.strokeStyle = p.border;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = p.accent;
        ctx.font = `600 20px ${fontSans}`;
        ctx.textAlign = 'center';
        ctx.fillText(pillText, W - 170, 103);
    }

    // 撕线下票根区：左日期编号与签名，右竖排金色英文 HOLDINGS VISTA · DAILY LEDGER
    const serialCode = (serialDate || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
    ctx.textAlign = 'left';
    ctx.fillStyle = p.accent;
    ctx.font = `600 18px ${fontMono}`;
    drawSpacedText(ctx, `NO.${serialCode}-${serialTag}`, 72, 1258, 2.5);

    ctx.fillStyle = p.text;
    ctx.font = `700 28px ${fontSerif}`;
    ctx.fillText('持仓视界 · 113688.xyz', 72, 1316);

    ctx.fillStyle = p.muted;
    ctx.font = `500 20px ${fontSans}`;
    ctx.fillText(stubFootnote, 72, 1358);

    // 票根右侧竖排条形装饰线 + 竖排金色英文
    const barWidths = [3, 1.5, 4, 2, 1.5, 3, 2, 4, 1.5, 2.5, 3.5, 1.5];
    let bx = 846;
    ctx.fillStyle = p.goldLine;
    for (const bw of barWidths) {
        ctx.fillRect(bx, 1244, bw, 118);
        bx += bw + 4;
    }

    ctx.save();
    ctx.translate(960, 1384);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = p.accent;
    ctx.font = `600 15px ${fontMono}`;
    ctx.textAlign = 'left';
    drawSpacedText(ctx, 'HOLDINGS VISTA', 0, -14, 3);
    drawSpacedText(ctx, 'DAILY LEDGER', 8, 12, 3);
    ctx.restore();

    return { W, H, p, fontSerif, fontSans, fontMono, tearY };
}

function wrapCanvasText(ctx, text, maxWidth, maxLines = 3) {
    const chars = Array.from(String(text || ''));
    const lines = [];
    let current = '';
    for (const ch of chars) {
        const next = current + ch;
        if (ctx.measureText(next).width > maxWidth && current) {
            lines.push(current);
            current = ch;
            if (lines.length >= maxLines) {
                lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
                return lines;
            }
        } else {
            current = next;
        }
    }
    if (current) lines.push(current);
    return lines;
}

function renderClosingReportCanvas(canvas, data, { theme = 'dark' } = {}) {
    if (!canvas || !data) return;
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const { W, p, fontSans, fontMono } = drawTicketShell(ctx, {
        theme,
        badgeChar: '值',
        title: '持仓视界 · ' + (data.cardTitle || (data.isTradingTime ? '盘中实时快报' : '每日收盘日报')),
        subtitle: `${data.date} · ${data.enSubtitle || (data.isTradingTime ? 'PORTFOLIO INTRADAY' : 'PORTFOLIO DAILY')}`,
        pillText: data.sessionLabel,
        serialDate: data.date,
        serialTag: data.isTradingTime ? 'INTRADAY' : 'DAILY',
        stubFootnote: '本机 OCR 建账 · 重仓穿透体检 · 20:30 官方净值对账（估值仅供参考）'
    });

    // 主收益区
    drawRoundedRect(ctx, 72, 174, W - 144, 382, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    const retVal = data.totalDailyReturn;
    const retColor = retVal > 0 ? p.gain : (retVal < 0 ? p.loss : p.text);
    ctx.textAlign = 'left';
    ctx.fillStyle = p.muted;
    ctx.font = `600 24px ${fontSans}`;
    ctx.fillText(`今日组合收益率（覆盖 ${data.pricedCount}/${data.totalCount} 只基金）`, 112, 232);

    ctx.fillStyle = retColor;
    ctx.font = `800 104px ${fontMono}`;
    ctx.fillText(p1FormatSignedPct(retVal), 108, 350);

    ctx.fillStyle = data.hideAmounts ? p.muted : retColor;
    ctx.font = `700 40px ${fontMono}`;
    ctx.fillText(data.hideAmounts ? '金额已隐藏（隐私模式）' : p1FormatSignedMoney(data.totalDailyProfit), 112, 412);

    // 跑赢沪深300 + 涨跌家数条
    drawRoundedRect(ctx, 112, 448, W - 224, 72, 14);
    ctx.fillStyle = data.vsHs300 > 0 ? p.gainSoft : (data.vsHs300 < 0 ? p.lossSoft : p.cardSoft);
    ctx.fill();
    ctx.fillStyle = p.text;
    ctx.font = `700 25px ${fontSans}`;
    ctx.fillText(data.beatLabel + (data.hs300Pct !== null ? `（沪深300 ${p1FormatSignedPct(data.hs300Pct)}）` : ''), 136, 493);
    ctx.textAlign = 'right';
    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText(`${data.gainers} 涨 · ${data.losers} 跌`, W - 136, 493);

    // 双列：贡献第一 / 拖累第一
    const colW = (W - 144 - 24) / 2;
    const cards = [
        { title: '今日贡献第一名', item: data.bestFund, fallback: '暂无上涨贡献', x: 72, tone: p.gain },
        { title: '今日拖累第一名', item: data.worstFund, fallback: '暂无下跌拖累', x: 72 + colW + 24, tone: p.loss }
    ];
    for (const c of cards) {
        drawRoundedRect(ctx, c.x, 584, colW, 266, 22);
        ctx.fillStyle = p.card;
        ctx.fill();
        ctx.strokeStyle = p.borderSoft;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = p.muted;
        ctx.font = `600 23px ${fontSans}`;
        ctx.fillText(c.title, c.x + 32, 634);

        if (c.item) {
            const nameLines = wrapCanvasText(ctx, c.item.name, colW - 64, 2);
            ctx.fillStyle = p.text;
            ctx.font = `700 28px ${fontSans}`;
            nameLines.forEach((ln, idx) => ctx.fillText(ln, c.x + 32, 690 + idx * 40));

            const itemVal = c.item.percent;
            ctx.fillStyle = itemVal > 0 ? p.gain : (itemVal < 0 ? p.loss : c.tone);
            ctx.font = `800 40px ${fontMono}`;
            ctx.fillText(p1FormatSignedPct(c.item.percent), c.x + 32, 804);
            if (!data.hideAmounts && c.item.dailyProfit !== null) {
                ctx.fillStyle = p.muted;
                ctx.font = `600 23px ${fontMono}`;
                ctx.fillText(p1FormatSignedMoney(c.item.dailyProfit), c.x + 224, 804);
            }
        } else {
            ctx.fillStyle = p.muted;
            ctx.font = `600 26px ${fontSans}`;
            ctx.fillText(c.fallback, c.x + 32, 722);
        }
    }

    // 重仓穿透警告区
    const warn = data.penetrationWarning || { level: 'info', title: '穿透提示', text: '' };
    drawRoundedRect(ctx, 72, 878, W - 144, 286, 22);
    ctx.fillStyle = warn.level === 'danger' ? p.dangerBg : (warn.level === 'warn' ? p.warnBg : p.cardSoft);
    ctx.fill();
    ctx.strokeStyle = warn.level === 'danger' ? p.gain : p.border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 先按正文行数算出纵向偏移：4 行时位置不变，行数少时标题与正文在框内垂直居中
    ctx.font = `500 26px ${fontSans}`;
    const warnLines = wrapCanvasText(ctx, warn.text, W - 216, 4);
    const warnDy = Math.round((4 - Math.max(1, warnLines.length)) * 22);

    // 矢量三角警示标（无 emoji）
    const warnStroke = warn.level === 'danger' ? p.gain : p.accent;
    ctx.save();
    ctx.strokeStyle = warnStroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(118, 916 + warnDy);
    ctx.lineTo(106, 938 + warnDy);
    ctx.lineTo(130, 938 + warnDy);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left';
    ctx.fillStyle = warnStroke;
    ctx.font = `700 26px ${fontSans}`;
    ctx.fillText(warn.title, 144, 936 + warnDy);

    ctx.fillStyle = p.text;
    ctx.font = `500 26px ${fontSans}`;
    warnLines.forEach((ln, idx) => ctx.fillText(ln, 108, 994 + warnDy + idx * 44));
}

function renderEveningRevealCanvas(canvas, report, { theme = 'dark', hideAmounts = false } = {}) {
    if (!canvas || !report) return;
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const { W, p, fontSans, fontMono } = drawTicketShell(ctx, {
        theme,
        badgeChar: '兑',
        title: '持仓视界 · 今晚净值揭晓对账',
        subtitle: `${report.targetDate} · 20:30 NAV RECONCILE`,
        pillText: '净值对账单',
        serialDate: report.targetDate,
        serialTag: 'NAV2030',
        stubFootnote: '实盘盘中估值对比基金公司官方净值 · 数据仅存本机浏览器'
    });

    // 顶部总偏差块
    drawRoundedRect(ctx, 72, 174, W - 144, 290, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = p.muted;
    ctx.font = `600 25px ${fontSans}`;
    ctx.fillText(`已对账 ${report.pairedCount} / ${report.totalCount} 只基金 · 组合净值偏差`, 112, 230);

    const devVal = report.weightedDeviationPct ?? report.avgAbsDeviation;
    ctx.fillStyle = p.accent;
    ctx.font = `800 88px ${fontMono}`;
    ctx.fillText(devVal !== null ? `偏 ${Math.abs(devVal).toFixed(2)}%` : '待公布', 108, 336);

    ctx.fillStyle = hideAmounts ? p.muted : (report.totalProfitDiffYuan >= 0 ? p.gain : p.loss);
    ctx.font = `700 28px ${fontSans}`;
    const diffSummary = hideAmounts
        ? '金额已隐藏（仅核对收益率偏差）'
        : (report.totalProfitDiffYuan !== null
            ? `实际收益比白天估值${report.totalProfitDiffYuan >= 0 ? '多赚 ' : '少 '}${p1FormatSignedMoney(report.totalProfitDiffYuan)}`
            : report.subline);
    const diffLines = wrapCanvasText(ctx, diffSummary, W - 224, 2);
    diffLines.forEach((ln, idx) => ctx.fillText(ln, 112, 404 + idx * 36));

    // 明细列表（最多 6 行）
    drawRoundedRect(ctx, 72, 492, W - 144, 672, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = p.muted;
    ctx.font = `600 22px ${fontSans}`;
    ctx.fillText('基金名称', 108, 546);
    ctx.textAlign = 'right';
    ctx.fillText('白天估值', 670, 546);
    ctx.fillText('官方净值', 835, 546);
    ctx.fillText('偏差', 972, 546);

    const rows = report.items.filter(x => x.status === 'paired').slice(0, 6);
    rows.forEach((r, idx) => {
        const y = 612 + idx * 90;
        drawRoundedRect(ctx, 100, y - 40, W - 200, 72, 14);
        ctx.fillStyle = p.cardSoft;
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.fillStyle = p.text;
        ctx.font = `600 24px ${fontSans}`;
        const label = r.name.length > 13 ? r.name.slice(0, 13) + '…' : r.name;
        ctx.fillText(label, 120, y + 4);

        ctx.textAlign = 'right';
        ctx.font = `600 23px ${fontMono}`;
        ctx.fillStyle = p.muted;
        ctx.fillText(p1FormatSignedPct(r.estPct), 670, y + 4);
        ctx.fillStyle = r.officialPct > 0 ? p.gain : (r.officialPct < 0 ? p.loss : p.text);
        ctx.fillText(p1FormatSignedPct(r.officialPct), 835, y + 4);
        ctx.fillStyle = Math.abs(r.deviationPct) <= 0.3 ? p.accent : p.text;
        ctx.fillText(p1FormatSignedPct(r.deviationPct), 972, y + 4);
    });

    if (!rows.length) {
        ctx.textAlign = 'center';
        ctx.fillStyle = p.muted;
        ctx.font = `600 26px ${fontSans}`;
        ctx.fillText(
            (report.phase === 'daytime_pending' || report.phase === 'daytime_armed')
                ? (report.isPostClose
                    ? '今日 15:02 收盘定格已完成，今晚 20:30 揭晓对账'
                    : '今日采样将于 15:02 定格，今晚 20:30 揭晓对账')
                : '等待当晚官方净值陆续公布后自动配对',
            W / 2,
            812
        );
    }
}

function buildSingleFundCardData({
    code = '',
    name = '',
    date = '',
    estPct = null,
    officialPct = null,
    deviationPct = null,
    mae30d = null,
    hitRate05 = null,
    modelLabel = '盘中穿透估值',
    topHoldings = [],
    isPostClose = false
} = {}) {
    const cleanCode = String(code || '').trim();
    const cleanName = String(name || '').trim() || `基金 ${cleanCode}`;
    const cleanDate = String(date || '').trim() || new Date().toISOString().slice(0, 10);
    const estNum = p1NullableNum(estPct);
    const offNum = p1NullableNum(officialPct);
    const devNum = p1NullableNum(deviationPct);
    const maeNum = p1NullableNum(mae30d);
    const hitNum = p1NullableNum(hitRate05);
    const primaryPct = offNum !== null ? offNum : estNum;
    const holdings = Array.isArray(topHoldings)
        ? topHoldings.slice(0, 5).map(h => ({
            name: String(h?.name || h?.code || '').trim(),
            weight: p1NullableNum(h?.weight)
        })).filter(h => h.name)
        : [];
    return {
        code: cleanCode,
        name: cleanName,
        date: cleanDate,
        estPct: estNum,
        officialPct: offNum,
        primaryPct,
        deviationPct: devNum,
        mae30d: maeNum,
        hitRate05: hitNum,
        modelLabel: String(modelLabel || '盘中穿透估值'),
        topHoldings: holdings,
        isPostClose: Boolean(isPostClose),
        siteName: '持仓视界',
        siteDomain: '113688.xyz'
    };
}

function formatSingleFundCardText(data) {
    if (!data) return '';
    const pctStr = data.primaryPct !== null ? p1FormatSignedPct(data.primaryPct) : '待更新';
    const parts = [
        `【持仓视界 · 今日估值卡】${data.date}`,
        `${data.name}（${data.code}）`,
        `${data.officialPct !== null ? '官方净值涨跌' : '盘中预估涨跌'}：${pctStr}`
    ];
    if (data.deviationPct !== null) {
        parts.push(`最新日对账偏差：${p1FormatSignedPct(data.deviationPct)}`);
    }
    if (data.mae30d !== null) {
        parts.push(`近 30 日模型 MAE：${Number(data.mae30d).toFixed(2)}%${data.hitRate05 !== null ? `（≤0.5% 命中率 ${Number(data.hitRate05).toFixed(1)}%）` : ''}`);
    }
    if (data.topHoldings && data.topHoldings.length) {
        parts.push('前五大重仓：' + data.topHoldings.map(h => `${h.name}${h.weight !== null ? ` ${h.weight.toFixed(1)}%` : ''}`).join('、'));
    }
    parts.push('仅展示涨跌与偏差比例，不含任何个人金额 · 估值仅供参考，以官方净值为准');
    parts.push('来源：持仓视界 113688.xyz');
    return parts.join('\n');
}

function renderSingleFundCardCanvas(canvas, data, { theme = 'dark' } = {}) {
    if (!canvas || !data) return;
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const { W, p, fontSans, fontMono } = drawTicketShell(ctx, {
        theme,
        badgeChar: '估',
        title: '持仓视界 · 单基今日估值卡',
        subtitle: `${data.date} · 113688.xyz · NO AMOUNTS`,
        pillText: data.officialPct !== null ? '已对账' : (data.isPostClose ? '收盘定格' : '盘中估值'),
        serialDate: data.date,
        serialTag: data.code || 'FUND',
        stubFootnote: '仅展示涨跌与偏差%，不露任何持仓金额 · 估值仅供参考，以官方净值为准'
    });

    // 主涨跌区
    drawRoundedRect(ctx, 72, 174, W - 144, 390, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = p.muted;
    ctx.font = `600 24px ${fontSans}`;
    ctx.fillText(`${data.code} · ${data.modelLabel}`, 112, 232);

    ctx.fillStyle = p.text;
    ctx.font = `700 38px ${fontSans}`;
    const titleLines = wrapCanvasText(ctx, data.name, W - 224, 2);
    titleLines.forEach((ln, idx) => ctx.fillText(ln, 112, 290 + idx * 48));

    const pct = data.primaryPct;
    ctx.fillStyle = pct > 0 ? p.gain : (pct < 0 ? p.loss : p.text);
    ctx.font = `800 108px ${fontMono}`;
    ctx.fillText(pct !== null ? p1FormatSignedPct(pct) : '--', 108, 470);

    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText(
        data.officialPct !== null ? '当日官方净值涨跌（仅百分比，无金额）' : '今日盘中实时预估涨跌（估值仅供参考）',
        112,
        526
    );

    // 对账偏差与 30 日精度双卡
    const colW = (W - 144 - 24) / 2;
    const statCards = [
        {
            label: '最新日对账偏差',
            val: data.deviationPct !== null ? p1FormatSignedPct(data.deviationPct) : '待晚间揭晓',
            sub: '每天公开对账、估错了摆出来',
            x: 72
        },
        {
            label: '近 30 日模型平均偏差 MAE',
            val: data.mae30d !== null ? `${Number(data.mae30d).toFixed(2)}%` : '样本积累中',
            sub: data.hitRate05 !== null ? `偏差 ≤0.5% 命中率 ${Number(data.hitRate05).toFixed(1)}%` : '基于季报重仓穿透复盘',
            x: 72 + colW + 24
        }
    ];
    for (const sc of statCards) {
        drawRoundedRect(ctx, sc.x, 590, colW, 210, 22);
        ctx.fillStyle = p.card;
        ctx.fill();
        ctx.strokeStyle = p.borderSoft;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'left';
        ctx.fillStyle = p.muted;
        ctx.font = `600 22px ${fontSans}`;
        ctx.fillText(sc.label, sc.x + 30, 640);
        ctx.fillStyle = p.accent;
        ctx.font = `800 44px ${fontMono}`;
        ctx.fillText(sc.val, sc.x + 30, 718);
        ctx.fillStyle = p.muted;
        ctx.font = `500 21px ${fontSans}`;
        ctx.fillText(sc.sub, sc.x + 30, 768);
    }

    // 季报前五大披露重仓（纯权重%）
    drawRoundedRect(ctx, 72, 828, W - 144, 336, 22);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText('最新披露重仓权重（仅百分比 · 持仓视界 113688.xyz）', 108, 880);

    if (data.topHoldings && data.topHoldings.length) {
        data.topHoldings.slice(0, 5).forEach((h, idx) => {
            const y = 934 + idx * 46;
            ctx.textAlign = 'left';
            ctx.fillStyle = p.text;
            ctx.font = `600 24px ${fontSans}`;
            ctx.fillText(`${idx + 1}. ${h.name}`, 108, y);
            ctx.textAlign = 'right';
            ctx.fillStyle = p.accent;
            ctx.font = `700 24px ${fontMono}`;
            ctx.fillText(h.weight !== null ? `${h.weight.toFixed(2)}%` : '—', W - 108, y);
        });
    } else {
        ctx.textAlign = 'left';
        ctx.fillStyle = p.muted;
        ctx.font = `500 24px ${fontSans}`;
        ctx.fillText('ETF 联接基金或暂未披露个股前十明细，盘中跟踪目标 ETF 估算。', 108, 960);
    }
}

const FundP1 = {
    normalizeOcrFundName,
    normalizeOcrNumber,
    extractShareClassP1,
    compactFundKey,
    buildFundNameMatcher,
    parseOcrHoldings,
    parseTextHoldings,
    deriveHoldingAmounts,
    preprocessOcrCanvas,
    runLocalScreenshotOcr,
    buildClosingReportData,
    formatClosingReportText,
    CARD_PALETTES,
    drawRoundedRect,
    wrapCanvasText,
    drawTicketShell,
    renderClosingReportCanvas,
    buildEveningRevealReport,
    formatEveningRevealText,
    renderEveningRevealCanvas,
    buildSingleFundCardData,
    formatSingleFundCardText,
    renderSingleFundCardCanvas
};
if (typeof globalThis !== 'undefined') globalThis.FundP1 = FundP1;
;
/* =========================================================
 * 持仓视界 P2 核心模块
 * 1. 山寺式身份随机化（无账号、无聊天）
 * 2. 基金近 2 年历史大跌回本周期统计 & 三行清醒事实
 * 3. 定投 108 念珠打卡状态机 & SVG 圆环坐标
 * 4. 轻量合成禅音（零外链音频文件）
 * 5. 1080×1440 静坐留念卡 & 定投 108 念珠卡 Canvas 生成
 * ========================================================= */

const ZEN_PROFILE_KEY = 'jijin_zen_profile_v1';
const DCA108_STORAGE_KEY = 'jijin_dca108_v1';

const MEDITATION_ALIASES = [
    '慢慢的脚步', '山间青松', '不急的竹子', '听雨定投', '稳步溪行', '静水微澜',
    '山谷晨雾', '守拙小舟', '清风徐来', '石上清泉', '晚风看云', '慢慢变富',
    '竹影清茶', '远山归鸟', '静待花开', '缓行青禾', '云卷云舒', '松下问风',
    '一叶知秋', '溪畔白石', '林间小鹿', '淡定拿住', '微风拂岸', '静夜观星',
    '青苔古道', '素心长持', '山寺听钟', '春风不急', '竹露清响', '雪落无声',
    '孤舟蓑笠', '晴耕雨读', '细水长流', '古木春深', '闲看落花', '守云待月'
];

const ZEN_AVATARS = [
    { symbol: '松', color: '#5ee6b5', bg: 'rgba(40, 199, 144, 0.16)' },
    { symbol: '山', color: '#93c5fd', bg: 'rgba(96, 165, 250, 0.16)' },
    { symbol: '竹', color: '#86efac', bg: 'rgba(74, 222, 128, 0.15)' },
    { symbol: '云', color: '#cbd5e1', bg: 'rgba(148, 163, 184, 0.16)' },
    { symbol: '月', color: '#fde68a', bg: 'rgba(231, 178, 76, 0.18)' },
    { symbol: '泉', color: '#67e8f9', bg: 'rgba(34, 211, 238, 0.15)' },
    { symbol: '舟', color: '#a5b4fc', bg: 'rgba(129, 140, 248, 0.16)' },
    { symbol: '茶', color: '#d9f99d', bg: 'rgba(163, 230, 53, 0.14)' },
    { symbol: '石', color: '#d6d3d1', bg: 'rgba(168, 162, 158, 0.16)' },
    { symbol: '灯', color: '#f4cc77', bg: 'rgba(231, 178, 76, 0.18)' },
    { symbol: '风', color: '#7dd3fc', bg: 'rgba(56, 189, 248, 0.15)' },
    { symbol: '谷', color: '#6ee7b7', bg: 'rgba(16, 185, 129, 0.16)' }
];

const DCA108_MOODS = ['按计划执行', '大跌敢买', '有点慌但忍住了', '机械定投中'];

function p2SafeNum(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
}

function p2NullableNum(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
}

function p2Round2(v) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function p2SignedPct(v, digits = 2) {
    const n = p2NullableNum(v);
    if (n === null) return '—';
    return (n > 0 ? '+' : (n < 0 ? '-' : '')) + Math.abs(n).toFixed(digits) + '%';
}

function p2Money(v) {
    const n = p2NullableNum(v);
    if (n === null) return '—';
    return '¥' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function createMeditationSessionId() {
    const rand = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
    return ('zen_' + rand).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);
}

function loadZenProfile() {
    const fallback = {
        sid: createMeditationSessionId(),
        alias: MEDITATION_ALIASES[Math.floor(Math.random() * MEDITATION_ALIASES.length)],
        avatar: Math.floor(Math.random() * ZEN_AVATARS.length),
        resistedCount: 0,
        totalSessions: 0
    };
    if (typeof localStorage === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(ZEN_PROFILE_KEY);
        if (!raw) {
            saveZenProfile(fallback);
            return fallback;
        }
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') {
            saveZenProfile(fallback);
            return fallback;
        }
        const prof = {
            sid: /^[A-Za-z0-9_-]{8,64}$/.test(String(parsed.sid || '')) ? String(parsed.sid) : fallback.sid,
            alias: String(parsed.alias || '').trim().slice(0, 14) || fallback.alias,
            avatar: Number.isInteger(parsed.avatar) && parsed.avatar >= 0 && parsed.avatar < ZEN_AVATARS.length ? parsed.avatar : fallback.avatar,
            resistedCount: Math.max(0, Math.floor(p2SafeNum(parsed.resistedCount))),
            totalSessions: Math.max(0, Math.floor(p2SafeNum(parsed.totalSessions)))
        };
        if (parsed.sid !== prof.sid || parsed.alias !== prof.alias || parsed.avatar !== prof.avatar) {
            saveZenProfile(prof);
        }
        return prof;
    } catch {
        saveZenProfile(fallback);
        return fallback;
    }
}

function saveZenProfile(profile) {
    if (typeof localStorage === 'undefined' || !profile) return;
    try {
        localStorage.setItem(ZEN_PROFILE_KEY, JSON.stringify(profile));
    } catch {}
}

function rerollZenAlias(profile) {
    const pool = MEDITATION_ALIASES.filter(a => a !== profile?.alias);
    const nextAlias = pool[Math.floor(Math.random() * pool.length)] || MEDITATION_ALIASES[0];
    const nextAvatar = Math.floor(Math.random() * ZEN_AVATARS.length);
    const next = {
        ...(profile || loadZenProfile()),
        alias: nextAlias,
        avatar: nextAvatar
    };
    saveZenProfile(next);
    return next;
}

function computeDrawdownRecoveryStats(historyRows) {
    const rows = (Array.isArray(historyRows) ? historyRows : [])
        .filter(r => r && r.date && p2NullableNum(r.nav) > 0)
        .slice()
        .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    if (rows.length < 20) return null;

    const wealth = [1.0];
    for (let i = 1; i < rows.length; i++) {
        const pct = p2NullableNum(rows[i].percent ?? rows[i].pct);
        if (pct !== null && pct > -95) {
            wealth.push(wealth[i - 1] * (1 + pct / 100));
        } else {
            wealth.push(wealth[i - 1] * (Number(rows[i].nav) / Number(rows[i - 1].nav)));
        }
    }

    let peakVal = wealth[0];
    let troughVal = wealth[0];
    let troughIdx = 0;
    let inDip = false;
    let maxDd = 0;
    let dipCount5 = 0;
    const recoveredDays = [];

    for (let i = 0; i < wealth.length; i++) {
        const w = wealth[i];
        if (w >= peakVal) {
            if (inDip) {
                dipCount5++;
                recoveredDays.push(Math.max(1, i - troughIdx));
            }
            peakVal = w;
            troughVal = w;
            troughIdx = i;
            inDip = false;
        } else {
            const dd = (w / peakVal - 1) * 100;
            if (dd < maxDd) maxDd = dd;
            if (w < troughVal) {
                troughVal = w;
                troughIdx = i;
            }
            if (dd <= -5.0) inDip = true;
        }
    }
    if (inDip) dipCount5++;
    const currentDd = (wealth[wealth.length - 1] / peakVal - 1) * 100;

    const medianInt = vals => {
        if (!vals.length) return null;
        const s = vals.slice().sort((a, b) => a - b);
        return s[Math.floor(s.length / 2)];
    };

    let sharpThreshold = -2.0;
    let sharpIndices = [];
    for (let i = 1; i < rows.length; i++) {
        const pct = p2NullableNum(rows[i].percent ?? rows[i].pct);
        if (pct !== null && pct <= -2.0) sharpIndices.push(i);
    }
    if (!sharpIndices.length) {
        sharpThreshold = -1.5;
        for (let i = 1; i < rows.length; i++) {
            const pct = p2NullableNum(rows[i].percent ?? rows[i].pct);
            if (pct !== null && pct <= -1.5) sharpIndices.push(i);
        }
    }

    const sharpRecDays = [];
    for (const idx of sharpIndices) {
        const preLevel = wealth[idx - 1];
        for (let j = idx + 1; j < wealth.length; j++) {
            if (wealth[j] >= preLevel) {
                sharpRecDays.push(j - idx);
                break;
            }
        }
    }

    return {
        sampleDays: rows.length,
        maxDrawdownPct: p2Round2(maxDd),
        currentDrawdownPct: p2Round2(currentDd),
        dipCount5,
        recoveredCount5: recoveredDays.length,
        medianRecoveryDays5: medianInt(recoveredDays),
        sharpThreshold,
        sharpDropCount: sharpIndices.length,
        sharpDropRecovered: sharpRecDays.length,
        sharpDropMedianDays: medianInt(sharpRecDays)
    };
}

function formatDrawdownRecoveryLine(stats, fundName = '该基金') {
    if (!stats || !stats.sampleDays) {
        return `正在统计「${fundName}」近 2 年历史回撤与回本天数…`;
    }
    const curNote = stats.currentDrawdownPct <= -3
        ? `（当前距近 ${stats.sampleDays} 日高点回撤 ${Math.abs(stats.currentDrawdownPct).toFixed(1)}%）`
        : '';

    if (stats.dipCount5 > 0 && stats.recoveredCount5 > 0) {
        const med5 = stats.medianRecoveryDays5 ?? 1;
        const weeks = Math.max(1, Math.round(med5 / 5));
        const sharpPart = (stats.sharpDropCount > 0 && stats.sharpDropMedianDays !== null)
            ? `；单日跌超 ${Math.abs(stats.sharpThreshold).toFixed(1)}% 后中位 ${stats.sharpDropMedianDays} 个交易日修复。`
            : '。';
        return `近 ${stats.sampleDays} 个交易日经历 ${stats.dipCount5} 次 ≥5% 回撤，已收复 ${stats.recoveredCount5} 次，低点到回本中位 ${med5} 个交易日（约 ${weeks} 周）${curNote}${sharpPart}`;
    }
    if (stats.sharpDropCount > 0 && stats.sharpDropRecovered > 0) {
        return `近 ${stats.sampleDays} 个交易日最大回撤 ${Math.abs(stats.maxDrawdownPct).toFixed(1)}%，共 ${stats.sharpDropCount} 次单日急跌（≤${stats.sharpThreshold.toFixed(1)}%），已修复 ${stats.sharpDropRecovered} 次、中位 ${stats.sharpDropMedianDays} 个交易日回本${curNote}。`;
    }
    if (stats.dipCount5 > 0) {
        return `近 ${stats.sampleDays} 个交易日最大回撤 ${Math.abs(stats.maxDrawdownPct).toFixed(1)}%，${stats.dipCount5} 次 ≥5% 回撤尚在修复途中${curNote}，跌势中割肉往往卖在底部左侧。`;
    }
    return `近 ${stats.sampleDays} 个交易日最大回撤仅 ${Math.abs(stats.maxDrawdownPct).toFixed(1)}%，历史波动相对温和${curNote}。`;
}

function shouldHighlightCalmBanner({
    summary = {},
    benchmark = null,
    hotBoardStats = null,
    metrics = [],
    thresholdPct = -1.5,
    hotBoardIsSnapshotFallback = false
} = {}) {
    const tVal = Number(thresholdPct);
    const threshold = (Number.isFinite(tVal) && tVal <= -0.5 && tVal >= -10) ? tVal : -1.5;
    const singleDropThreshold = Math.min(-2.5, threshold - 1.0);
    const priced = (metrics || []).filter(m => m && m.hasValuation);
    const portRet = priced.length > 0 && p2SafeNum(summary.dailyPricedCount) > 0
        ? p2NullableNum(summary.totalDailyReturn)
        : null;
    const hs300Ret = benchmark && Number.isFinite(Number(benchmark.changePercent))
        ? Number(benchmark.changePercent)
        : null;
    const boardAvg = (!hotBoardIsSnapshotFallback && hotBoardStats && Number.isFinite(Number(hotBoardStats.avg)))
        ? Number(hotBoardStats.avg)
        : null;

    let worstHolding = null;
    for (const m of priced) {
        const pct = p2NullableNum(m.estChangePercent);
        if (pct === null) continue;
        if (!worstHolding || pct < p2SafeNum(worstHolding.estChangePercent)) {
            worstHolding = m;
        }
    }
    let heaviestHolding = null;
    for (const m of (metrics || [])) {
        if (!heaviestHolding || p2SafeNum(m.currentValue || m.costAmount) > p2SafeNum(heaviestHolding.currentValue || heaviestHolding.costAmount)) {
            heaviestHolding = m;
        }
    }

    const worstPct = p2NullableNum(worstHolding?.estChangePercent);
    const reasons = [];
    if (portRet !== null && portRet <= threshold) reasons.push(`你的组合今日 ${p2SignedPct(portRet)}`);
    if (hs300Ret !== null && hs300Ret <= threshold) reasons.push(`沪深300 ${p2SignedPct(hs300Ret)}`);
    if (boardAvg !== null && boardAvg <= threshold && portRet === null) reasons.push(`热门基金均值 ${p2SignedPct(boardAvg)}`);
    if (worstHolding && worstPct !== null && worstPct <= singleDropThreshold) {
        reasons.push(`${worstHolding.name} ${p2SignedPct(worstPct)}`);
    }

    const focusFund = (worstHolding && worstPct !== null && worstPct < 0)
        ? worstHolding
        : (heaviestHolding || null);

    return {
        active: reasons.length > 0,
        reason: reasons.slice(0, 2).join(' · '),
        dropPct: portRet ?? hs300Ret ?? worstPct,
        focusCode: focusFund ? focusFund.code : 'all',
        thresholdPct: threshold
    };
}

function buildCalmThreeLines({
    roomCode = 'all',
    fundName = '',
    fundPercent = null,
    metrics = [],
    holding = null,
    holdingWeightPct = 0,
    disclosure = null,
    stockQuotes = {},
    portfolioOverlap = null,
    drawdownStats = null,
    today = ''
} = {}) {
    const isSingleFund = Boolean(roomCode && roomCode !== 'all');
    const cleanName = fundName || (holding && holding.name) || (isSingleFund ? `基金 ${roomCode}` : '当前组合');

    // 1. 你的穿透仓位
    let line1Text = '';
    const ovTop1 = portfolioOverlap?.summary?.top1Stock || null;
    const disclosedRows = Array.isArray(disclosure?.rows) ? disclosure.rows : [];
    const disclosedSum = disclosedRows.reduce((s, r) => s + p2SafeNum(r?.weight), 0);
    if (isSingleFund) {
        const wPart = holding && holdingWeightPct > 0
            ? `「${cleanName}」占你总组合 ${holdingWeightPct.toFixed(1)}%`
            : `正在查看「${cleanName}」（尚未计入本地持仓市值）`;
        const discPart = disclosure?.linkedETF
            ? `，主要跟踪 ${disclosure.linkedETF}`
            : (disclosedSum > 0 ? `，季报前十大重仓合计 ${disclosedSum.toFixed(1)}%` : '');
        const ovPart = ovTop1
            ? `；全组合第一大隐形重仓为 ${ovTop1.name}（穿透占组合 ${ovTop1.totalPortfolioWeight.toFixed(2)}%）。`
            : '。';
        line1Text = `${wPart}${discPart}${ovPart}`;
    } else if (ovTop1) {
        line1Text = `组合穿透第一隐形重仓「${ovTop1.name}」占总仓位 ${ovTop1.totalPortfolioWeight.toFixed(2)}%（${ovTop1.fundCount} 只基金共持），前十大交叉个股共 ${portfolioOverlap.summary.overlappedStockCount || 0} 只。`;
    } else if (metrics.length) {
        const sorted = metrics.slice().sort((a, b) => p2SafeNum(b.currentValue || b.costAmount) - p2SafeNum(a.currentValue || a.costAmount));
        const totalVal = metrics.reduce((s, m) => s + p2SafeNum(m.currentValue || m.costAmount), 0);
        const top = sorted[0];
        const topW = totalVal > 0 ? (p2SafeNum(top.currentValue || top.costAmount) / totalVal) * 100 : 0;
        line1Text = `当前共持有 ${metrics.length} 只基金，头号持仓「${top.name || top.code}」占组合 ${topW.toFixed(1)}%。`;
    } else {
        line1Text = '你当前尚未录入本地持仓，可先在此静坐 60 秒稳住节奏，或随时截图一键建账。';
    }

    // 2. 历史大跌后多久回本
    const line2Text = formatDrawdownRecoveryLine(drawdownStats, cleanName);

    // 3. 今天拖累最大的重仓股
    let line3Text = '';
    if (isSingleFund && disclosedRows.length) {
        let worstDrag = null;
        for (const r of disclosedRows) {
            const sym = r.txSymbol || r.symbol;
            const q = sym ? stockQuotes?.[sym] : null;
            const pct = q && Number.isFinite(Number(q.percent)) ? Number(q.percent) : null;
            const w = p2NullableNum(r.weight);
            if (pct === null || w === null || w <= 0) continue;
            const contrib = (w * pct) / 100;
            if (!worstDrag || contrib < worstDrag.contrib) {
                worstDrag = { name: r.name, code: r.code, weight: w, pct, contrib };
            }
        }
        if (worstDrag && worstDrag.pct < 0) {
            line3Text = `「${worstDrag.name} (${worstDrag.code})」今日 ${p2SignedPct(worstDrag.pct)}（占基金 ${worstDrag.weight.toFixed(2)}%），单只拖累基金 ${worstDrag.contrib.toFixed(3)} 个百分点。`;
        } else if (Object.keys(stockQuotes || {}).length > 0) {
            line3Text = `前十大重仓股今日整体未见明显急跌，当前估值波动（${p2SignedPct(fundPercent)}）多来自非前十隐形持仓或汇率折算。`;
        } else {
            line3Text = `前十大重仓中权重最大为「${disclosedRows[0].name}」（占 ${p2SafeNum(disclosedRows[0].weight).toFixed(2)}%），正在同步个股实时涨跌。`;
        }
    } else if (metrics.length) {
        const losers = metrics
            .filter(m => p2NullableNum(m.estChangePercent) !== null && Number(m.estChangePercent) < 0)
            .sort((a, b) => p2SafeNum(a.dailyProfit ?? a.estChangePercent) - p2SafeNum(b.dailyProfit ?? b.estChangePercent));
        if (losers.length) {
            const w = losers[0];
            line3Text = `组合今日最大拖累来自「${w.name || w.code}」（${p2SignedPct(w.estChangePercent)}），点击可切入单只基金穿透看是哪只重仓股在回调。`;
        } else {
            line3Text = '你的持仓今日暂无明显下跌拖累，保持节奏比频繁操作更重要。';
        }
    } else {
        line3Text = '选择任意一只热点基金进入静坐室，即可实时拆解它今天拖累最大的重仓股。';
    }

    return [
        { label: '1. 你的穿透仓位', text: line1Text },
        { label: '2. 这只基金大跌后多久回本', text: line2Text },
        { label: '3. 今天拖累最大的重仓股', text: line3Text }
    ];
}

/* =========================================================
 * 定投 108 挑战状态机与念珠环坐标
 * ========================================================= */

function normalizeDca108State(raw) {
    const base = { defaultAmount: 500, defaultFundCode: '', defaultFundName: '', soundEnabled: true, records: [] };
    if (!raw || typeof raw !== 'object') return base;
    const records = Array.isArray(raw.records)
        ? raw.records
            .filter(r => r && typeof r === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')))
            .map((r, i) => ({
                id: String(r.id || `dca-${i + 1}`),
                beadIndex: i + 1,
                date: String(r.date),
                amount: Math.max(0, p2Round2(p2SafeNum(r.amount))),
                fundCode: /^\d{6}$/.test(String(r.fundCode || '')) ? String(r.fundCode) : '',
                fundName: String(r.fundName || '').slice(0, 60),
                mood: String(r.mood || DCA108_MOODS[0]).slice(0, 20),
                marketPct: p2NullableNum(r.marketPct),
                backfill: Boolean(r.backfill)
            }))
        : [];
    return {
        defaultAmount: Math.max(10, p2Round2(p2SafeNum(raw.defaultAmount) || 500)),
        defaultFundCode: /^\d{6}$/.test(String(raw.defaultFundCode || '')) ? String(raw.defaultFundCode) : '',
        defaultFundName: String(raw.defaultFundName || '').slice(0, 60),
        soundEnabled: raw.soundEnabled !== false,
        records
    };
}

function loadDca108State() {
    if (typeof localStorage === 'undefined') return normalizeDca108State(null);
    try {
        const raw = localStorage.getItem(DCA108_STORAGE_KEY);
        return normalizeDca108State(raw ? JSON.parse(raw) : null);
    } catch {
        return normalizeDca108State(null);
    }
}

function saveDca108State(state) {
    const clean = normalizeDca108State(state);
    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(DCA108_STORAGE_KEY, JSON.stringify(clean));
        } catch {}
    }
    return clean;
}

function reindexDcaRecords(records) {
    return (records || []).map((r, idx) => ({ ...r, beadIndex: idx + 1 }));
}

function addDca108Checkin(state, input = {}) {
    const base = normalizeDca108State(state);
    const amount = Math.max(0, p2Round2(p2SafeNum(input.amount ?? base.defaultAmount)));
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(input.date || ''))
        ? String(input.date)
        : new Date().toISOString().slice(0, 10);
    const fundCode = /^\d{6}$/.test(String(input.fundCode || '')) ? String(input.fundCode) : '';
    const fundName = String(input.fundName || '').trim().slice(0, 60);
    const mood = String(input.mood || DCA108_MOODS[0]).slice(0, 20);
    const nextIdx = base.records.length + 1;
    const rec = {
        id: `dca-${Date.now()}-${nextIdx}`,
        beadIndex: nextIdx,
        date,
        amount,
        fundCode,
        fundName,
        mood,
        marketPct: p2NullableNum(input.marketPct),
        backfill: false
    };
    const nextState = {
        ...base,
        defaultAmount: amount > 0 ? amount : base.defaultAmount,
        defaultFundCode: fundCode || base.defaultFundCode,
        defaultFundName: fundName || base.defaultFundName,
        records: [...base.records, rec]
    };
    return {
        state: nextState,
        record: rec,
        justCompletedCycle: nextIdx % 108 === 0
    };
}

function backfillDca108Beads(state, count, amount = 500, fundCode = '', fundName = '', date = '') {
    const n = Math.max(1, Math.min(108, Math.floor(p2SafeNum(count))));
    const base = normalizeDca108State(state);
    const cleanAmt = Math.max(0, p2Round2(p2SafeNum(amount)));
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))
        ? String(date)
        : new Date().toISOString().slice(0, 10);
    const cleanCode = /^\d{6}$/.test(String(fundCode || '')) ? String(fundCode) : '';
    const added = [];
    for (let i = 0; i < n; i++) {
        added.push({
            id: `dca-bf-${Date.now()}-${i}`,
            beadIndex: i + 1,
            date: cleanDate,
            amount: cleanAmt,
            fundCode: cleanCode,
            fundName: String(fundName || '').slice(0, 60),
            mood: '历史补录',
            marketPct: null,
            backfill: true
        });
    }
    const merged = reindexDcaRecords([...added, ...base.records]);
    return { ...base, records: merged };
}

function removeDca108Record(state, id) {
    const base = normalizeDca108State(state);
    return {
        ...base,
        records: reindexDcaRecords(base.records.filter(r => r.id !== id))
    };
}

function computeDca108Stats(state, currentDate = '') {
    const clean = normalizeDca108State(state);
    const totalBeads = clean.records.length;
    const completedCycles = Math.floor(totalBeads / 108);
    const isExactFullCycle = totalBeads > 0 && totalBeads % 108 === 0;
    const currentCycle = totalBeads === 0 ? 1 : (isExactFullCycle ? completedCycles : completedCycles + 1);
    const currentCycleBeads = totalBeads === 0 ? 0 : (isExactFullCycle ? 108 : totalBeads % 108);
    const remainingInCycle = 108 - currentCycleBeads;
    const nextBeadInCycle = isExactFullCycle ? 1 : currentCycleBeads + 1;
    const totalAmount = p2Round2(clean.records.reduce((s, r) => s + p2SafeNum(r.amount), 0));
    const ym = /^\d{4}-\d{2}/.test(String(currentDate || ''))
        ? String(currentDate).slice(0, 7)
        : new Date().toISOString().slice(0, 7);
    const thisMonthCount = clean.records.filter(r => !r.backfill && r.date.startsWith(ym)).length;

    let milestoneLabel = '点亮第一颗定投念珠';
    if (isExactFullCycle) milestoneLabel = `🎉 第 ${completedCycles} 圈 108 颗圆满！`;
    else if (currentCycleBeads >= 81) milestoneLabel = `最后 ${remainingInCycle} 颗 · 即将满圈`;
    else if (currentCycleBeads >= 54) milestoneLabel = '过半行程 · 钝感拿稳';
    else if (currentCycleBeads >= 27) milestoneLabel = '四分之一节点 · 渐成习惯';
    else if (totalBeads > 0) milestoneLabel = '定投习惯养成中';

    return {
        totalBeads,
        completedCycles,
        isExactFullCycle,
        currentCycle,
        currentCycleBeads,
        remainingInCycle,
        nextBeadInCycle,
        totalAmount,
        thisMonthCount,
        milestoneLabel,
        recentRecords: clean.records.slice(-15).reverse()
    };
}

function buildDca108BeadCoords(cx = 160, cy = 160, r = 132) {
    const coords = [];
    for (let i = 0; i < 108; i++) {
        const angle = -Math.PI / 2 + (i / 108) * Math.PI * 2;
        const x = Number((cx + r * Math.cos(angle)).toFixed(2));
        const y = Number((cy + r * Math.sin(angle)).toFixed(2));
        const index = i + 1;
        coords.push({
            index,
            x,
            y,
            isQuarter: index % 27 === 0
        });
    }
    return coords;
}

/* =========================================================
 * 轻量 Web Audio 禅音（零外部资源文件）
 * ========================================================= */

let p2AudioCtx = null;
function getP2AudioContext() {
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    if (!p2AudioCtx) p2AudioCtx = new Ctor();
    if (p2AudioCtx.state === 'suspended' && typeof p2AudioCtx.resume === 'function') {
        p2AudioCtx.resume().catch(() => {});
    }
    return p2AudioCtx;
}

function playWoodenBeadClick() {
    try {
        const ctx = getP2AudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(190, now + 0.085);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.18, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.12);
    } catch {}
}

function playCalmChime() {
    try {
        const ctx = getP2AudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;
        [432, 648].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, now);
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.05, now + 0.04);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 2.0);
        });
    } catch {}
}

/* =========================================================
 * Canvas 1080×1440 留念卡绘制（复用 FundP1 统一票根模板）与文本摘要
 * ========================================================= */

function getP2TicketApi() {
    const p1 = typeof FundP1 !== 'undefined' ? FundP1 : null;
    if (p1 && typeof p1.drawTicketShell === 'function') return p1;
    throw new Error('FundP1.drawTicketShell is required to render ticket cards');
}

function formatMeditationShareText({
    date = '',
    alias = '静坐行者',
    roomName = '全站静室',
    liveCount = 1,
    todayCompleted = 1,
    resistedCount = 1,
    threeLines = []
} = {}) {
    const otherCount = Math.max(0, Number(liveCount || 0) - 1);
    const presenceLine = otherCount > 0
        ? `此刻除我外还有 ${otherCount} 位基民也在安静拿着（今日累计 ${todayCompleted} 人次静坐 · 已忍住冲动赎回 ${resistedCount} 次）`
        : `今日全站累计已完成 ${todayCompleted} 人次 60 秒静坐 · 我已累计忍住冲动赎回 ${resistedCount} 次`;
    const lines = (threeLines || []).map(x => `${x.label}：${x.text}`);
    return [
        `【持仓视界 · 回撤静坐室 (${date || new Date().toISOString().slice(0, 10)})】`,
        `静室名「${alias}」· 在「${roomName}」安静坐满了 60 秒`,
        presenceLine,
        ...lines,
        '大跌的时候，先来这里坐一会儿，再决定卖不卖 · https://113688.xyz/zh/'
    ].join('\n');
}

function renderMeditationCardCanvas(canvas, payload = {}, { theme = 'dark' } = {}) {
    if (!canvas) return;
    const ticket = getP2TicketApi();
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const { W, p, fontSerif, fontSans } = ticket.drawTicketShell(ctx, {
        theme,
        badgeChar: '静',
        title: '持仓视界 · 回撤静坐室',
        subtitle: `${payload.date || ''} · CALM BREATH ROOM`,
        pillText: '60秒静坐',
        serialDate: payload.date,
        serialTag: 'CALM60S',
        stubFootnote: '大跌的时候，先来这里坐一会儿，再决定卖不卖 · 禁言无喊单'
    });

    // 静室名与同坐卡片
    ticket.drawRoundedRect(ctx, 72, 174, W - 144, 314, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = p.accent;
    ctx.font = `600 24px ${fontSans}`;
    ctx.fillText(`静室代号：${payload.alias || '静坐行者'}   ·   ${payload.roomName || '全站静室'}`, 112, 228);

    ctx.fillStyle = p.text;
    ctx.font = `700 50px ${fontSerif}`;
    ctx.fillText('我在这里安静坐满了 60 秒', 112, 304);

    const otherCount = Math.max(0, p2SafeNum(payload.liveCount) - 1);
    ctx.fillStyle = p.calm;
    ctx.font = `600 27px ${fontSans}`;
    ctx.fillText(
        otherCount > 0
            ? `此刻除我外还有 ${otherCount} 位同室不说话 · 今日 ${Math.max(1, p2SafeNum(payload.todayCompleted))} 人次完成`
            : `今日全站累计 ${Math.max(1, p2SafeNum(payload.todayCompleted))} 人次坐满 60 秒 · 本刻独坐修行`,
        112,
        368
    );

    ticket.drawRoundedRect(ctx, 112, 400, 420, 54, 14);
    ctx.fillStyle = p.accentSoft;
    ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText(`已忍住冲动赎回 ${Math.max(0, p2SafeNum(payload.resistedCount))} 次 · 今天先拿着`, 132, 435);

    // 三行冷静数字
    const three = Array.isArray(payload.threeLines) ? payload.threeLines : [];
    three.slice(0, 3).forEach((item, idx) => {
        const y = 516 + idx * 222;
        ticket.drawRoundedRect(ctx, 72, y, W - 144, 198, 20);
        ctx.fillStyle = p.card;
        ctx.fill();
        ctx.strokeStyle = p.borderSoft;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = p.accent;
        ctx.font = `600 23px ${fontSans}`;
        ctx.fillText(item.label || '', 108, y + 48);

        ctx.fillStyle = p.text;
        ctx.font = `500 25px ${fontSans}`;
        const lines = ticket.wrapCanvasText(ctx, item.text || '', W - 216, 3);
        lines.forEach((ln, li) => ctx.fillText(ln, 108, y + 98 + li * 38));
    });
}

function formatDca108ShareText({ date = '', alias = '静坐行者', stats = {}, hideAmounts = false } = {}) {
    const amtPart = hideAmounts ? '定投金额已隐藏' : `累计已定投 ${p2Money(stats.totalAmount || 0)}`;
    return [
        `【持仓视界 · 定投 108 挑战 (${date || new Date().toISOString().slice(0, 10)})】`,
        `「${alias}」已点亮第 ${stats.currentCycleBeads || 0} / 108 颗定投念珠（第 ${stats.currentCycle || 1} 圈）`,
        `累计坚持 ${stats.totalBeads || 0} 期 · ${amtPart} · ${stats.milestoneLabel || ''}`,
        '市场波动时，我仍在场 · https://113688.xyz/zh/#dca-108'
    ].join('\n');
}

function renderDca108CardCanvas(canvas, payload = {}, { theme = 'dark', hideAmounts = false } = {}) {
    if (!canvas) return;
    const ticket = getP2TicketApi();
    canvas.width = 1080;
    canvas.height = 1440;
    const ctx = canvas.getContext('2d');
    const stats = payload.stats || {};
    const litCount = p2SafeNum(stats.currentCycleBeads);
    const { W, p, fontSans, fontMono } = ticket.drawTicketShell(ctx, {
        theme,
        badgeChar: '投',
        title: '持仓视界 · 定投 108 挑战',
        subtitle: `${payload.date || ''} · 108 BEADS RITUAL`,
        pillText: `第 ${stats.currentCycle || 1} 圈`,
        serialDate: payload.date,
        serialTag: 'DCA108',
        stubFootnote: '定投记录仅保存在你的本机浏览器 · 市场波动时，我仍在场'
    });

    // 108 念珠大圆环主区域
    ticket.drawRoundedRect(ctx, 72, 174, W - 144, 724, 24);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.border;
    ctx.lineWidth = 2;
    ctx.stroke();

    const cx = W / 2;
    const cy = 505;
    const coords = buildDca108BeadCoords(cx, cy, 264);
    for (const c of coords) {
        const lit = c.index <= litCount;
        ctx.beginPath();
        ctx.arc(c.x, c.y, c.isQuarter ? 9 : 6, 0, Math.PI * 2);
        if (lit) {
            ctx.fillStyle = c.isQuarter ? p.calm : p.accent;
            ctx.fill();
        } else {
            ctx.fillStyle = p.cardSoft;
            ctx.fill();
            ctx.strokeStyle = p.borderSoft;
            ctx.lineWidth = 1.5;
            ctx.stroke();
        }
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = p.muted;
    ctx.font = `600 25px ${fontSans}`;
    ctx.fillText(`第 ${stats.currentCycle || 1} 圈进度`, cx, cy - 56);

    ctx.fillStyle = p.accent;
    ctx.font = `800 92px ${fontMono}`;
    ctx.fillText(`${litCount}/108`, cx, cy + 36);

    ctx.fillStyle = p.text;
    ctx.font = `600 25px ${fontSans}`;
    ctx.fillText(stats.milestoneLabel || '拨完 108 颗，成定投一圈', cx, cy + 92);

    ctx.fillStyle = p.muted;
    ctx.font = `500 23px ${fontSans}`;
    ctx.fillText(`持灯人：${payload.alias || '静坐行者'}`, cx, 858);

    // 下方统计双卡
    ctx.textAlign = 'left';
    const colW = (W - 144 - 24) / 2;
    ticket.drawRoundedRect(ctx, 72, 926, colW, 232, 22);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText('累计打卡定投期数', 106, 984);
    ctx.fillStyle = p.text;
    ctx.font = `800 56px ${fontMono}`;
    ctx.fillText(`${stats.totalBeads || 0} 期`, 106, 1064);
    ctx.fillStyle = p.calm;
    ctx.font = `600 21px ${fontSans}`;
    ctx.fillText(`已圆满 ${stats.completedCycles || 0} 圈 · 本月已投 ${stats.thisMonthCount || 0} 期`, 106, 1118);

    const rx = 72 + colW + 24;
    ticket.drawRoundedRect(ctx, rx, 926, colW, 232, 22);
    ctx.fillStyle = p.card;
    ctx.fill();
    ctx.strokeStyle = p.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = p.muted;
    ctx.font = `600 23px ${fontSans}`;
    ctx.fillText('累计定投投入', rx + 34, 984);
    ctx.fillStyle = hideAmounts ? p.muted : p.accent;
    ctx.font = `800 44px ${fontMono}`;
    ctx.fillText(hideAmounts ? '金额已隐藏' : p2Money(stats.totalAmount || 0), rx + 34, 1064);
    ctx.fillStyle = p.muted;
    ctx.font = `500 21px ${fontSans}`;
    ctx.fillText('市场波动时，我仍在场', rx + 34, 1118);
}

const FundP2 = {
    MEDITATION_ALIASES,
    ZEN_AVATARS,
    DCA108_MOODS,
    createMeditationSessionId,
    loadZenProfile,
    saveZenProfile,
    rerollZenAlias,
    computeDrawdownRecoveryStats,
    formatDrawdownRecoveryLine,
    shouldHighlightCalmBanner,
    buildCalmThreeLines,
    normalizeDca108State,
    loadDca108State,
    saveDca108State,
    addDca108Checkin,
    backfillDca108Beads,
    removeDca108Record,
    computeDca108Stats,
    buildDca108BeadCoords,
    playWoodenBeadClick,
    playCalmChime,
    formatMeditationShareText,
    renderMeditationCardCanvas,
    formatDca108ShareText,
    renderDca108CardCanvas
};
if (typeof globalThis !== 'undefined') globalThis.FundP2 = FundP2;
;
const STORAGE_KEY = 'fund_estimate_holdings_v1';
const OFFICIAL_REFRESH_INTERVAL = 5 * 60 * 1000;
const ESTIMATE_DELAY_THRESHOLD = 90 * 1000;
const SINA_DISPLAY_DELAY_THRESHOLD = 4 * 60 * 1000;
const DAYFUND_FUND_CODE = '008989';
const DAYFUND_ESTIMATE_DELAY_THRESHOLD = 5 * 60 * 1000;
const DAYFUND_FETCH_TIMEOUT = 4500;
const DAYFUND_CLIENT_CACHE_MS = 50 * 1000;
const DAYFUND_FAILURE_BASE_COOLDOWN_MS = 2 * 60 * 1000;
const DAYFUND_FAILURE_MAX_COOLDOWN_MS = 10 * 60 * 1000;
const dayfundCircuitState = new Map();
const MARKET_PROXY_FAILURE_COOLDOWN_MS = 60 * 1000;
const marketProxyCooldownUntil = new Map();
const SINA_PROXY_BASE = '/api/sina-fund';
const SINA_INTRADAY_API_BASE = 'https://stock.finance.sina.com.cn/fundInfo/api/openapi.php/FdFundService.getEstimateNetworthPic';
const REALTIME_API_BASES = [
    'https://fundcomapi.tiantianfunds.com/mm/newCore/FundValuationLast',
    'https://fundcomapi.eastmoney.com/mm/newCore/FundValuationLast'
];
const OFFICIAL_API_BASE = 'https://fundmobapi.eastmoney.com/FundMNewApi/FundMNFInfo';
// 大盘指数：腾讯行情为主（同域代理），东方财富 ulist 为备用
const TX_QUOTE_PROXY_BASE = '/api/tx-quote';
const EASTMONEY_ULIST_BASES = [
    '/api/market/ulist', '/api/market-delay/ulist',
    'https://push2.eastmoney.com/api/qt/ulist.np/get',
    'https://push2delay.eastmoney.com/api/qt/ulist.np/get'
];
const INDEX_DEFINITIONS = [
    { secid: '1.000001', tx: 's_sh000001', name: '上证指数' },
    { secid: '0.399001', tx: 's_sz399001', name: '深证成指' },
    { secid: '0.399006', tx: 's_sz399006', name: '创业板指' },
    { secid: '1.000300', tx: 's_sh000300', name: '沪深300', benchmark: true }
];
const INDEX_CACHE_KEY = 'jijin_index_quotes_cache_v1';
const TX_INDEX_DAY_QUERY_BASE = 'https://web.ifzq.gtimg.cn/appstock/app/day/query';
const MARKET_TURNOVER_HIST_CACHE_KEY = 'jijin_market_turnover_hist_v1';
const MARKET_TURNOVER_RETRY_COOLDOWN_MS = 5 * 60 * 1000;
const PWA_VISIT_COUNT_KEY = 'jijin_pwa_visit_count_v1';
const PWA_DISMISSED_UNTIL_KEY = 'jijin_pwa_dismissed_until_v1';
const PWA_INSTALLED_KEY = 'jijin_pwa_installed_v1';
const PWA_DISMISS_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const SYNC_LAST_CODE_KEY = 'jijin_last_sync_code_v1';
const RETENTION_BOOKMARK_DISMISSED_KEY = 'jijin_bookmark_hint_dismissed_v1';
const RETENTION_BACKUP_DONE_KEY = 'jijin_backup_done_at_v1';
const RETENTION_BACKUP_DISMISSED_KEY = 'jijin_backup_hint_dismissed_v1';
const DEFAULT_ZH_DOC_TITLE = '基金实时估值与净值查询（免登录）- 重仓穿透与持仓对账 | 持仓视界';

// ===== P1-3 纯前端端到端加密（Web Crypto AES-128-GCM）与零依赖 QR SVG =====
function syncBytesToB64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function syncB64UrlToBytes(str) {
    const pad = '='.repeat((4 - (str.length % 4)) % 4);
    const bin = atob((str + pad).replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
}

function syncBytesToHex(bytes) {
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

function parseSyncCodeString(raw) {
    const txt = String(raw || '').trim();
    const m = txt.match(/HV1-([0-9a-f]{16})-([A-Za-z0-9_-]{20,32})/i);
    if (!m) return null;
    return { id: m[1].toLowerCase(), keyB64: m[2], code: `HV1-${m[1].toLowerCase()}-${m[2]}` };
}

async function computeSyncDeleteTokenHash(keyBytes) {
    const prefix = new TextEncoder().encode(':delete:v1');
    const buf = new Uint8Array(keyBytes.length + prefix.length);
    buf.set(keyBytes, 0);
    buf.set(prefix, keyBytes.length);
    const digest = await crypto.subtle.digest('SHA-256', buf);
    return syncBytesToHex(new Uint8Array(digest));
}

async function encryptSyncPayload(plainObj) {
    const idBytes = new Uint8Array(8);
    const keyBytes = new Uint8Array(16);
    const iv = new Uint8Array(12);
    crypto.getRandomValues(idBytes);
    crypto.getRandomValues(keyBytes);
    crypto.getRandomValues(iv);
    const id = syncBytesToHex(idBytes);
    const keyB64 = syncBytesToB64Url(keyBytes);
    const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt']);
    const encoded = new TextEncoder().encode(JSON.stringify(plainObj));
    const ctBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, encoded);
    const deleteTokenHash = await computeSyncDeleteTokenHash(keyBytes);
    return {
        code: `HV1-${id}-${keyB64}`,
        id,
        iv: syncBytesToB64Url(iv),
        ciphertext: syncBytesToB64Url(new Uint8Array(ctBuf)),
        deleteTokenHash
    };
}

async function decryptSyncPayload(keyB64, ivB64, ciphertextB64) {
    const keyBytes = syncB64UrlToBytes(keyB64);
    const iv = syncB64UrlToBytes(ivB64);
    const ct = syncB64UrlToBytes(ciphertextB64);
    const cryptoKey = await crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['decrypt']);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, cryptoKey, ct);
    return JSON.parse(new TextDecoder().decode(plainBuf));
}

// 极简标准 QR Code Version 5-L Byte-Mode 编码器（支持最长 106 字节 URL，零外部依赖，输出 SVG）
function renderQrCodeSvg(text, sizePx = 148) {
    const data = Array.from(new TextEncoder().encode(String(text || '')));
    if (data.length > 106) return '';
    // QR Version 5-L: 37x37, 108 data codewords, 26 EC codewords (1 block of 134 total)
    const V = 5, N = 37, DATA_CW = 108, EC_CW = 26;
    const bits = [];
    const pushBits = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    pushBits(0b0100, 4); // Byte mode
    pushBits(data.length, 8);
    for (const b of data) pushBits(b, 8);
    pushBits(0, Math.min(4, DATA_CW * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
        let v = 0;
        for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
        codewords.push(v);
    }
    const pads = [0xec, 0x11];
    let pi = 0;
    while (codewords.length < DATA_CW) codewords.push(pads[pi++ % 2]);

    // GF(256) Reed-Solomon (poly 0x11d)
    const exp = new Uint8Array(512), log = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x & 0x100) x ^= 0x11d; }
    for (let i = 255; i < 512; i++) exp[i] = exp[i - 255];
    const gfMul = (a, b) => (a && b ? exp[log[a] + log[b]] : 0);
    let gen = [1];
    for (let i = 0; i < EC_CW; i++) {
        const next = new Array(gen.length + 1).fill(0);
        for (let j = 0; j < gen.length; j++) {
            next[j] ^= gen[j];
            next[j + 1] ^= gfMul(gen[j], exp[i]);
        }
        gen = next;
    }
    const rem = new Array(EC_CW).fill(0);
    for (const cw of codewords) {
        const factor = cw ^ rem.shift();
        rem.push(0);
        for (let i = 0; i < EC_CW; i++) rem[i] ^= gfMul(gen[i + 1], factor);
    }
    const full = codewords.concat(rem);

    const mod = Array.from({ length: N }, () => new Int8Array(N).fill(-1));
    const isFn = Array.from({ length: N }, () => new Uint8Array(N));
    const setFn = (r, c, v) => { if (r >= 0 && r < N && c >= 0 && c < N) { mod[r][c] = v ? 1 : 0; isFn[r][c] = 1; } };

    // Finder patterns + separators
    for (const [fr, fc] of [[0, 0], [0, N - 7], [N - 7, 0]]) {
        for (let r = -1; r <= 7; r++) {
            for (let c = -1; c <= 7; c++) {
                const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
                const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
                setFn(fr + r, fc + c, dark ? 1 : 0);
            }
        }
    }
    // Alignment pattern for V=5 at (30, 30)
    for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
            setFn(30 + r, 30 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1 ? 1 : 0);
        }
    }
    // Timing patterns
    for (let i = 8; i < N - 8; i++) { setFn(6, i, i % 2 === 0 ? 1 : 0); setFn(i, 6, i % 2 === 0 ? 1 : 0); }
    // Dark module + reserve format info
    setFn(4 * V + 9, 8, 1);
    for (let i = 0; i < 9; i++) { if (!isFn[8][i]) setFn(8, i, 0); if (!isFn[i][8]) setFn(i, 8, 0); }
    for (let i = N - 8; i < N; i++) { setFn(8, i, 0); setFn(i, 8, 0); }

    // Place data bits with mask 0 ((r + c) % 2 === 0)
    let bitIdx = 0;
    const totalBits = full.length * 8;
    for (let right = N - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        const upward = (((right + 1) >> 1) & 1) === 1;
        for (let step = 0; step < N; step++) {
            const r = upward ? (N - 1 - step) : step;
            for (let dx = 0; dx < 2; dx++) {
                const c = right - dx;
                if (isFn[r][c]) continue;
                let b = 0;
                if (bitIdx < totalBits) {
                    b = (full[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
                    bitIdx++;
                }
                if (((r + c) & 1) === 0) b ^= 1;
                mod[r][c] = b;
            }
        }
    }
    // Format info for EC Level L (01) + Mask 0 (000) -> 15-bit BCH(15,5) ^ 0x5412 = 0x77c4
    const fmt = 0x77c4;
    for (let i = 0; i < 15; i++) {
        const bit = (fmt >> i) & 1;
        if (i < 6) mod[i][8] = bit;
        else if (i < 8) mod[i + 1][8] = bit;
        else mod[N - 15 + i][8] = bit;
        if (i < 8) mod[8][N - 1 - i] = bit;
        else if (i < 9) mod[8][15 - i] = bit;
        else mod[8][14 - i] = bit;
    }

    const q = 2;
    const vb = N + q * 2;
    let rects = '';
    for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
            if (mod[r][c] === 1) rects += `<rect x="${c + q}" y="${r + q}" width="1" height="1"/>`;
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"><rect width="${vb}" height="${vb}" fill="#FFFFFF"/><g fill="#14532D">${rects}</g></svg>`;
}

function evaluatePwaPromptEligibility({ visitCount, trigger, nowMs, dismissedUntilMs, isInstalled, canPrompt }) {
    if (isInstalled || !canPrompt) return false;
    if (Number.isFinite(dismissedUntilMs) && nowMs < dismissedUntilMs) return false;
    if (trigger === 'holding_added') return true;
    return Number(visitCount) === 2;
}
const HISTORY_KEY = 'portfolio_history_v1';
const HISTORY_MAX_DAYS = 180;
const FETCH_TIMEOUT = 8000;
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;
let jsonpSequence = 0;
let serverTimeAnchor = null;
let serverTimeRequest = null;
let lastServerTimeAttemptAt = -Infinity;
let lastServerTimeAttemptWallAt = -Infinity;

function fundNow() {
    return serverTimeAnchor
        ? serverTimeAnchor.timestamp + Math.round(performance.now() - serverTimeAnchor.sampledAt)
        : Date.now();
}

function isServerTimeSynced() {
    return Boolean(serverTimeAnchor);
}

function needsServerTimeResync() {
    if (!serverTimeAnchor) return true;
    const wallElapsed = Date.now() - serverTimeAnchor.wallAtSample;
    const monoElapsed = performance.now() - serverTimeAnchor.sampledAt;
    return Math.abs(wallElapsed - monoElapsed) >= 5000;
}

function canAttemptServerTimeResync() {
    return (performance.now() - lastServerTimeAttemptAt) >= 5000
        || Math.abs(Date.now() - lastServerTimeAttemptWallAt) >= 5000;
}

function syncServerTime() {
    if (serverTimeRequest) return serverTimeRequest;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const startedAt = performance.now();
    lastServerTimeAttemptAt = startedAt;
    lastServerTimeAttemptWallAt = Date.now();
    serverTimeRequest = fetch('/api/server-time', { cache: 'no-store', signal: controller.signal })
        .then(async response => {
            if (!response.ok) return false;
            const body = (await response.text()).trim();
            if (!/^\d{10}(?:\.\d{1,3})?$/.test(body)) return false;
            const finishedAt = performance.now();
            // 用单调时钟推进服务器时间，同时记录采样时壁钟以检测休眠唤醒后的时钟停顿。
            serverTimeAnchor = {
                timestamp: Math.round(Number(body) * 1000),
                sampledAt: (startedAt + finishedAt) / 2,
                wallAtSample: Date.now()
            };
            return true;
        })
        .catch(() => false)
        .finally(() => {
            clearTimeout(timeout);
            serverTimeRequest = null;
        });
    return serverTimeRequest;
}

// ===== Data Layer =====
function loadHoldings() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed.map(normalizeHoldingRecord);
        }
    } catch (e) { console.error('读取持仓数据失败:', e); }
    // 旧数据格式不兼容（holdAmount ≠ shares），直接清除，让用户重新录入
    if (localStorage.getItem('funds')) {
        localStorage.removeItem('funds');
    }
    return [];
}

function saveHoldings(holdings) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(holdings)); }
    catch (e) { console.error('保存持仓数据失败:', e); }
}

// ===== 组合历史快照（用于收益曲线 + 最大回撤）=====
function loadHistory() {
    try {
        const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
        if (Array.isArray(raw)) return raw.filter(p => p && p.date && Number.isFinite(p.value));
    } catch (e) { console.warn('读取历史快照失败:', e); }
    return [];
}
function saveHistory(list) {
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(-HISTORY_MAX_DAYS))); }
    catch (e) { console.warn('保存历史快照失败:', e); }
}

// ===== 已清仓 / 已落袋收益账本 =====
function clearedPositionsStorageKey() {
    return typeof CLEARED_POSITIONS_KEY === 'string' ? CLEARED_POSITIONS_KEY : 'fund_cleared_positions_v1';
}
function roundMoney2(n) {
    const num = Number(n);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}
function normalizeClearedPositionRecord(raw, fallbackIdx = 0) {
    if (!raw || !/^\d{6}$/.test(String(raw.code || '').trim())) return null;
    const costAmount = Number(raw.costAmount);
    const realizedProfit = Number(raw.realizedProfit);
    if (!Number.isFinite(costAmount) || costAmount < 0 || !Number.isFinite(realizedProfit)) return null;
    const code = String(raw.code).trim();
    const rec = {
        id: String(raw.id || `clr-${fallbackIdx}-${code}`).slice(0, 80),
        code,
        name: String(raw.name || `基金${code}`).slice(0, 120),
        costAmount: roundMoney2(costAmount),
        realizedProfit: roundMoney2(realizedProfit),
        redeemAmount: Number.isFinite(Number(raw.redeemAmount))
            ? roundMoney2(raw.redeemAmount)
            : roundMoney2(costAmount + realizedProfit),
        clearedDate: /^\d{4}-\d{2}-\d{2}$/.test(String(raw.clearedDate || '')) ? String(raw.clearedDate) : '',
        clearedAt: typeof raw.clearedAt === 'string' ? raw.clearedAt.slice(0, 40) : '',
        group: typeof raw.group === 'string' ? raw.group.slice(0, 40) : ''
    };
    if (raw.snapshot && typeof raw.snapshot === 'object' && /^\d{6}$/.test(String(raw.snapshot.code || ''))) {
        rec.snapshot = { ...raw.snapshot, code: String(raw.snapshot.code) };
    }
    return rec;
}
function loadClearedPositions() {
    try {
        const raw = JSON.parse(localStorage.getItem(clearedPositionsStorageKey()) || '[]');
        if (Array.isArray(raw)) {
            return raw.map((item, idx) => normalizeClearedPositionRecord(item, idx)).filter(Boolean).slice(0, 200);
        }
    } catch (e) { console.warn('读取已清仓记录失败:', e); }
    return [];
}
function saveClearedPositions(list) {
    try { localStorage.setItem(clearedPositionsStorageKey(), JSON.stringify((Array.isArray(list) ? list : []).slice(0, 200))); }
    catch (e) { console.warn('保存已清仓记录失败:', e); }
}
function summarizeClearedPositions(list) {
    const items = Array.isArray(list) ? list.filter(Boolean) : [];
    let totalRealizedProfit = 0;
    let totalClearedCost = 0;
    for (const item of items) {
        totalRealizedProfit += safeNum(item.realizedProfit);
        totalClearedCost += safeNum(item.costAmount);
    }
    return {
        count: items.length,
        totalRealizedProfit: roundMoney2(totalRealizedProfit),
        totalClearedCost: roundMoney2(totalClearedCost)
    };
}
function createClearedPositionRecord(holding, metric, realizedProfitInput, now = fundNow()) {
    const { costAmount } = normalizeHoldingNumbers(holding || {});
    const cleanCost = roundMoney2(costAmount);
    const realizedProfit = roundMoney2(realizedProfitInput);
    const code = String(holding?.code || '').trim();
    const name = String((metric && metric.name) || holding?.name || `基金${code}`).slice(0, 120);
    return {
        id: `clr-${now}-${code}-${Math.random().toString(36).slice(2, 6)}`,
        code,
        name,
        costAmount: cleanCost,
        realizedProfit,
        redeemAmount: roundMoney2(cleanCost + realizedProfit),
        clearedDate: formatDate(now),
        clearedAt: new Date(now).toISOString(),
        group: holding?.group || '',
        snapshot: { ...holding }
    };
}
// 每日一份快照：同日覆盖，跨日追加
function upsertHistorySnapshot(list, snapshot) {
    const next = Array.isArray(list) ? list.slice() : [];
    const idx = next.findIndex(p => p.date === snapshot.date);
    if (idx >= 0) next[idx] = snapshot;
    else next.push(snapshot);
    next.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    return next.slice(-HISTORY_MAX_DAYS);
}
// 将累计收益率折算为净值序列，计算峰值到谷值的标准回撤比例
function computeMaxDrawdown(points) {
    if (!points || points.length < 2) return 0;
    let peak = 0, maxDD = 0;
    for (const p of points) {
        const wealth = 1 + safeNum(p.cumReturn) / 100;
        if (!(wealth > 0)) continue;
        if (wealth > peak) peak = wealth;
        const dd = peak > 0 ? ((peak - wealth) / peak) * 100 : 0;
        if (dd > maxDD) maxDD = dd;
    }
    return maxDD;
}

// ===== API Layer =====
function waitForPageLoad(maxWaitMs = 1200) {
    if (typeof document === 'undefined' || typeof window === 'undefined'
        || !window.addEventListener
        || (document.readyState !== 'loading' && document.readyState !== 'interactive')) {
        return Promise.resolve();
    }
    return new Promise(resolve => {
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            resolve();
        };
        const timer = setTimeout(finish, maxWaitMs);
        window.addEventListener('load', finish, { once: true });
    });
}

function fetchJsonp(url, params, errorLabel, timeoutMs = FETCH_TIMEOUT, callbackParam = 'cb') {
    return waitForPageLoad().then(() => new Promise((resolve, reject) => {
        const callbackName = `__eastmoney_jsonp_${Date.now()}_${jsonpSequence++}`;
        const script = document.createElement('script');
        script.async = true;
        let settled = false;
        const timeout = setTimeout(() => finish(new Error(`${errorLabel}请求超时`)), timeoutMs);

        function finish(error, data) {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            script.remove();
            if (error) {
                window[callbackName] = () => {};
                setTimeout(() => { try { delete window[callbackName]; } catch {} }, 30000);
                reject(error);
            } else {
                delete window[callbackName];
                resolve(data);
            }
        }

        window[callbackName] = data => finish(null, data);
        params.set(callbackParam, callbackName);
        script.src = url + '?' + params;
        script.onerror = () => finish(new Error(`${errorLabel}网络请求失败`));
        document.head.appendChild(script);
    }));
}

async function fetchEastmoneyList(params, apiBases) {
    let lastError;
    for (let i = 0; i < apiBases.length; i++) {
        try {
            if (apiBases[i].startsWith('/')) {
                const now = fundNow();
                if ((marketProxyCooldownUntil.get(apiBases[i]) || 0) > now) {
                    continue;
                }
                const controller = new AbortController();
                const timeout = setTimeout(() => controller.abort(), i === 0 ? 3000 : FETCH_TIMEOUT);
                try {
                    const response = await fetch(apiBases[i] + '?' + new URLSearchParams(params), {
                        cache: 'no-store', signal: controller.signal
                    });
                    const upstreamFlag = response.headers && typeof response.headers.get === 'function'
                        ? response.headers.get('x-market-upstream')
                        : '';
                    if (response.status === 204 || upstreamFlag === 'error') {
                        marketProxyCooldownUntil.set(apiBases[i], fundNow() + MARKET_PROXY_FAILURE_COOLDOWN_MS);
                        throw new Error('东方财富行情代理上游暂不可用');
                    }
                    if (!response.ok) {
                        if (response.status >= 500 || response.status === 429) {
                            marketProxyCooldownUntil.set(apiBases[i], fundNow() + MARKET_PROXY_FAILURE_COOLDOWN_MS);
                        }
                        throw new Error(`东方财富行情接口返回 ${response.status}`);
                    }
                    const payload = await response.json();
                    if (!Array.isArray(payload?.data?.diff)) throw new Error('东方财富行情接口数据格式异常');
                    const cacheState = (response.headers && typeof response.headers.get === 'function'
                        ? (response.headers.get('x-market-cache-state') || response.headers.get('x-market-cache') || '')
                        : '').toUpperCase();
                    const cachedAtHeader = response.headers && typeof response.headers.get === 'function'
                        ? (response.headers.get('x-market-cached-at') || '')
                        : '';
                    if (cacheState === 'STALE' || payload?._cache?.stale) {
                        payload._cacheMeta = {
                            stale: true,
                            cachedAt: payload?._cache?.cachedAt || cachedAtHeader || '',
                            displayTime: payload?._cache?.displayTime || (cachedAtHeader.length >= 16 ? cachedAtHeader.slice(11, 16) : '')
                        };
                    }
                    marketProxyCooldownUntil.delete(apiBases[i]);
                    return payload;
                } finally {
                    clearTimeout(timeout);
                }
            }
            return await fetchJsonp(
                apiBases[i], new URLSearchParams(params),
                '东方财富行情', i === 0 ? 3000 : FETCH_TIMEOUT
            );
        } catch (err) {
            lastError = err;
        }
    }
    throw lastError || new Error('东方财富行情请求失败');
}

let backgroundCalibrationRunning = false;
function scheduleBackgroundCalibrations(tasks, today = formatDate()) {
    if (backgroundCalibrationRunning || !Array.isArray(tasks) || !tasks.length) return;
    backgroundCalibrationRunning = true;
    (async () => {
        try {
            const queue = tasks.slice(0, 24);
            const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
                while (queue.length) {
                    const item = queue.shift();
                    if (!item || !item.code || !item.profile) continue;
                    await ensureFundCalibration(item.code, item.profile, today).catch(() => null);
                }
            });
            await Promise.allSettled(workers);
        } finally {
            backgroundCalibrationRunning = false;
        }
    })();
}

function resolveSmartBaseNav(baseEst, today = formatDate()) {
    if (!baseEst) return 0;
    if (baseEst.source === 'official') {
        if (baseEst.valueDate === today) return safeNum(baseEst.dwjz) || safeNum(baseEst.gsz);
        return safeNum(baseEst.gsz) || safeNum(baseEst.dwjz);
    }
    return safeNum(baseEst.dwjz) || safeNum(baseEst.gsz);
}

async function fetchBatchRealtimeEstimates(codes) {
    const uniqueCodes = [...new Set((Array.isArray(codes) ? codes : []).filter(code => /^\d{6}$/.test(code)))];
    if (!uniqueCodes.length) return {};
    const chunks = [];
    for (let i = 0; i < uniqueCodes.length; i += 25) {
        chunks.push(uniqueCodes.slice(i, i + 25));
    }
    const results = {};
    for (const chunk of chunks) {
        const params = new URLSearchParams({
            FCODES: chunk.join(','), FIELDS: 'FCODE,SHORTNAME,GSZZL,GZTIME,GSZ,NAV,PDATE'
        });
        let lastError;
        let chunkData = null;
        for (let i = 0; i < REALTIME_API_BASES.length; i++) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), i === 0 ? 3000 : FETCH_TIMEOUT);
            try {
                const requestStartedAt = fundNow();
                const response = await fetch(REALTIME_API_BASES[i] + '?' + params, {
                    cache: 'no-store', signal: controller.signal
                });
                if (!response.ok) throw new Error(`天天基金估值接口返回 ${response.status}`);
                const payload = await response.json();
                if (!payload || payload.success !== true || !Array.isArray(payload.data)) {
                    throw new Error('天天基金估值接口数据异常');
                }
                const now = fundNow();
                chunkData = {};
                payload.data.forEach(raw => {
                    if (!raw || !raw.FCODE) return;
                    const estimate = normalizeFundData(raw);
                    if (estimate) chunkData[raw.FCODE] = { ...estimate, requestStartedAt, receivedAt: now };
                });
                break;
            } catch (err) {
                lastError = err && err.name === 'AbortError' ? new Error('天天基金估值请求超时') : err;
            } finally {
                clearTimeout(timeout);
            }
        }
        if (chunkData === null) throw lastError;
        Object.assign(results, chunkData);
    }
    return results;
}

async function fetchRealtimeEstimate(code) {
    if (!/^\d{6}$/.test(code)) return null;
    const map = await fetchBatchRealtimeEstimates([code]);
    return map[code] || null;
}

function getDayfundCircuitEntry(code) {
    let entry = dayfundCircuitState.get(code);
    if (!entry) {
        entry = { failCount: 0, cooldownUntil: 0, cachedAt: 0, cachedEstimate: null, inFlight: null };
        dayfundCircuitState.set(code, entry);
    }
    return entry;
}

function recordDayfundFailure(entry, now) {
    entry.failCount = Math.min(entry.failCount + 1, 6);
    const backoff = Math.min(
        DAYFUND_FAILURE_MAX_COOLDOWN_MS,
        DAYFUND_FAILURE_BASE_COOLDOWN_MS * (2 ** (entry.failCount - 1))
    );
    entry.cooldownUntil = now + backoff;
}

async function fetchDayfundEstimate(code = DAYFUND_FUND_CODE) {
    if (!/^\d{6}$/.test(code)) return null;
    const requestStartedAt = fundNow();
    const entry = getDayfundCircuitEntry(code);
    if (entry.cooldownUntil > requestStartedAt) return null;
    if (entry.cachedEstimate && (requestStartedAt - entry.cachedAt) < DAYFUND_CLIENT_CACHE_MS) {
        return { ...entry.cachedEstimate };
    }
    if (entry.inFlight) return entry.inFlight;
    const minute = Math.floor(requestStartedAt / 60000);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DAYFUND_FETCH_TIMEOUT);
    const task = (async () => {
        try {
            const response = await fetch(`/api/fund-valuation/${code}?minute=${minute}`, {
                cache: 'no-store', signal: controller.signal
            });
            const upstreamFlag = response.headers && typeof response.headers.get === 'function'
                ? response.headers.get('x-dayfund-upstream')
                : '';
            if (response.status === 204 || upstreamFlag === 'error') {
                recordDayfundFailure(entry, fundNow());
                return null;
            }
            if (!response.ok) {
                const err = new Error(`基金速查估值接口返回 ${response.status}`);
                err.shouldTripCircuit = response.status >= 500 || response.status === 403 || response.status === 429;
                throw err;
            }
            const [navDate, nav, , , , percent, , estimatedNAV, , date, time] = (await response.text()).trim().split('|');
            if (!/^\d{4}-\d{2}-\d{2}$/.test(navDate) || navDate >= date
                || !/^[+-]?\d+(?:\.\d+)?%$/.test(percent)) {
                entry.failCount = 0;
                entry.cooldownUntil = 0;
                return null;
            }
            const estimate = normalizeFundData({
                FCODE: code, NAV: nav, GSZ: estimatedNAV,
                GSZZL: percent.slice(0, -1), GZTIME: `${date} ${time}`
            });
            if (!estimate || parseEstimateTimestamp(estimate.gztime) > fundNow()
                || Math.abs((estimate.gsz / estimate.dwjz - 1) * 100 - estimate.gszzl) > 0.03) {
                entry.failCount = 0;
                entry.cooldownUntil = 0;
                return null;
            }
            const receivedAt = fundNow();
            const result = { ...estimate, source: 'dayfund', requestStartedAt, receivedAt };
            entry.failCount = 0;
            entry.cooldownUntil = 0;
            entry.cachedAt = receivedAt;
            entry.cachedEstimate = result;
            return result;
        } catch (err) {
            if (err?.shouldTripCircuit !== false) {
                recordDayfundFailure(entry, fundNow());
            }
            throw err;
        } finally {
            clearTimeout(timeout);
            entry.inFlight = null;
        }
    })();
    entry.inFlight = task;
    return task;
}

async function fetchSmartFundEstimates(codes, { baseEstimates = {}, officialPromise = null, fetchMissingOfficial = true, marketOpen = false, triggerCalibration = true, onBatchProgress = null } = {}) {
    const uniqueCodes = [...new Set((Array.isArray(codes) ? codes : []).filter(code => /^\d{6}$/.test(code)))];
    if (!uniqueCodes.length) return {};
    const requestStartedAt = fundNow();
    const today = formatDate(requestStartedAt);

    const missingBaseCodes = uniqueCodes.filter(c => !(resolveSmartBaseNav(baseEstimates[c], today) > 0));
    const basePromise = missingBaseCodes.length
        ? (officialPromise
            ? Promise.resolve(officialPromise).catch(() => ({}))
            : (fetchMissingOfficial ? fetchOfficialEstimates(missingBaseCodes).catch(() => ({})) : Promise.resolve({})))
        : Promise.resolve({});

    let doneProfiles = 0;
    const totalProfiles = uniqueCodes.length;
    const profileResults = await Promise.allSettled(uniqueCodes.map(c => fetchFundStructuralProfile(c).finally(() => {
        doneProfiles++;
        if (typeof onBatchProgress === 'function' && (doneProfiles === totalProfiles || doneProfiles % 5 === 0)) {
            onBatchProgress(doneProfiles, totalProfiles);
        }
    })));

    const profiles = {};
    const txSymbols = new Set(['sh000300']);
    const calibrationQueue = [];
    const inlineStyleCalTasks = [];
    uniqueCodes.forEach((code, idx) => {
        const res = profileResults[idx];
        const profile = res && res.status === 'fulfilled' ? res.value : null;
        if (!profile) return;
        profiles[code] = profile;
        if (profile.disclosure?.etfSymbol) txSymbols.add(profile.disclosure.etfSymbol);
        if (profile.indexCode) {
            const idxTarget = resolveIndexQuoteTarget(profile.indexCode, profile.indexName);
            if (idxTarget?.txSymbol) txSymbols.add(idxTarget.txSymbol);
        }
        (profile.disclosure?.rows || []).forEach(r => {
            if (r.txSymbol || r.symbol) txSymbols.add(r.txSymbol || r.symbol);
        });
        const isStyle = needsStyleModel(profile);
        if (isStyle) {
            STYLE_FACTOR_ETFS.forEach(def => txSymbols.add(def.symbol));
        }
        if (triggerCalibration && !getCachedFundCalibration(code, requestStartedAt)) {
            if (isStyle) inlineStyleCalTasks.push(ensureFundCalibration(code, profile, today).catch(() => null));
            else calibrationQueue.push({ code, profile });
        }
    });

    if (!Object.keys(profiles).length) return {};
    const styleCalPromise = inlineStyleCalTasks.length
        ? Promise.race([
            Promise.allSettled(inlineStyleCalTasks),
            new Promise(resolve => setTimeout(resolve, 2500))
        ])
        : Promise.resolve();
    const [quotes, officialFallback] = await Promise.all([
        fetchTencentSecurityQuotes([...txSymbols]).catch(() => ({})),
        basePromise,
        styleCalPromise
    ]);
    if (!Object.keys(quotes).length) return {};

    const now = fundNow();
    const bj = beijingDate(now);
    const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();
    const isWeekday = bj.getUTCDay() !== 0 && bj.getUTCDay() !== 6;
    const sessionOpen = marketOpen === false ? { cn: false, hk: false } : {
        cn: isWeekday && ((hhmm >= 930 && hhmm <= 1130) || (hhmm >= 1300 && hhmm <= 1500)),
        hk: isWeekday && ((hhmm >= 930 && hhmm <= 1200) || (hhmm >= 1300 && hhmm <= 1600))
    };

    const results = {};
    uniqueCodes.forEach(code => {
        const profile = profiles[code];
        if (!profile) return;
        const baseObj = baseEstimates[code] || (officialFallback && officialFallback[code]) || null;
        const baseNav = resolveSmartBaseNav(baseObj, today);
        if (!(baseNav > 0)) return;
        const est = computeSmartFundEstimate(code, {
            profile,
            quotes,
            calibration: getCachedFundCalibration(code, now),
            baseNav,
            name: baseObj?.name || profile.fundName || '',
            today,
            now,
            marketOpen: sessionOpen
        });
        if (est) results[code] = { ...est, requestStartedAt };
    });

    if (triggerCalibration && calibrationQueue.length) {
        scheduleBackgroundCalibrations(calibrationQueue, today);
    }
    return results;
}

async function fetchSinaIntradayEstimate(code) {
    if (!/^\d{6}$/.test(code)) return null;
    const requestStartedAt = fundNow();
    const payload = await fetchJsonp(SINA_INTRADAY_API_BASE,
        new URLSearchParams({ symbol: code }), '新浪分时估值', FETCH_TIMEOUT, 'callback');
    const estimate = normalizeSinaIntradayData(payload, code);
    return estimate ? { ...estimate, requestStartedAt, receivedAt: fundNow() } : null;
}

async function fetchSinaEstimates(codes) {
    const uniqueCodes = [...new Set(codes.filter(code => /^\d{6}$/.test(code)))];
    if (uniqueCodes.length === 0) return {};

    const chunks = [];
    for (let i = 0; i < uniqueCodes.length; i += 30) {
        chunks.push(uniqueCodes.slice(i, i + 30));
    }

    const fetchChunk = async (chunkCodes) => {
        const requestStartedAt = fundNow();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
        const symbols = chunkCodes.map(code => 'fu_' + code).join(',');
        try {
            const response = await fetch(`${SINA_PROXY_BASE}/${symbols}`, {
                cache: 'no-store', signal: controller.signal
            });
            if (!response.ok) throw new Error(`新浪估值接口返回 ${response.status}`);

            const bytes = await response.arrayBuffer();
            const text = new TextDecoder('gb18030').decode(bytes);
            const today = formatDate();
            const estimates = {};
            const linePattern = /var\s+hq_str_fu_(\d{6})="([^"]*)";/g;
            let match;

            while ((match = linePattern.exec(text)) !== null) {
                const fields = match[2].split(',');
                const code = match[1];
                const estimateDate = fields[7] || '';
                if (estimateDate !== today) continue;
                const changePercent = nullableNum(fields[6]);
                if (changePercent === null) continue;

                const data = {
                    code, name: fields[0] || '',
                    dwjz: safeNum(fields[3]), gsz: safeNum(fields[2]),
                    gszzl: changePercent,
                    gztime: `${estimateDate} ${fields[1] || ''}`.trim(),
                    valueDate: estimateDate,
                    source: 'sina', fetchedAt: fundNow(), requestStartedAt
                };
                if (data.gsz > 0 && data.dwjz > 0) estimates[code] = data;
            }
            return estimates;
        } catch (err) {
            if (err && err.name === 'AbortError') throw new Error('新浪估值请求超时');
            throw err;
        } finally {
            clearTimeout(timeout);
        }
    };

    const settled = await Promise.allSettled(chunks.map(fetchChunk));
    const merged = {};
    let hasSuccess = false;
    let firstErr = null;
    for (const res of settled) {
        if (res.status === 'fulfilled') {
            hasSuccess = true;
            Object.assign(merged, res.value);
        } else if (!firstErr) {
            firstErr = res.reason;
        }
    }
    if (!hasSuccess && firstErr) throw firstErr;
    return merged;
}

async function fetchOfficialEstimates(codes) {
    const uniqueCodes = [...new Set(codes.filter(code => /^\d{6}$/.test(code)))];
    if (uniqueCodes.length === 0) return {};

    const chunks = [];
    for (let i = 0; i < uniqueCodes.length; i += 30) {
        chunks.push(uniqueCodes.slice(i, i + 30));
    }

    const fetchChunk = async (chunkCodes) => {
        const requestStartedAt = fundNow();
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT);
        const params = new URLSearchParams({
            pageIndex: '1', pageSize: String(chunkCodes.length),
            plat: 'Android', appType: 'ttjj', product: 'EFund',
            Version: '1', deviceid: 'web', Fcodes: chunkCodes.join(',')
        });

        try {
            const response = await fetch(OFFICIAL_API_BASE + '?' + params, {
                cache: 'no-store', signal: controller.signal
            });
            if (!response.ok) throw new Error(`官方净值接口返回 ${response.status}`);

            const payload = await response.json();
            if (!payload || !Array.isArray(payload.Datas)) throw new Error('官方净值接口数据格式异常');

            return payload.Datas.reduce((result, raw) => {
                const data = normalizeOfficialFundData(raw);
                if (data && data.code) result[data.code] = { ...data, requestStartedAt, receivedAt: fundNow() };
                return result;
            }, {});
        } catch (err) {
            if (err && err.name === 'AbortError') throw new Error('官方净值请求超时');
            throw err;
        } finally {
            clearTimeout(timeout);
        }
    };

    const settled = await Promise.allSettled(chunks.map(fetchChunk));
    const merged = {};
    let hasSuccess = false;
    let firstErr = null;
    for (const res of settled) {
        if (res.status === 'fulfilled') {
            hasSuccess = true;
            Object.assign(merged, res.value);
        } else if (!firstErr) {
            firstErr = res.reason;
        }
    }
    if (!hasSuccess && firstErr) throw firstErr;
    return merged;
}

async function fetchCatalogSnapshot(url) {
    if (!url || typeof fetch !== 'function') return null;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
        const response = await fetch(url, { cache: 'default', signal: controller.signal });
        if (!response.ok) return null;
        const payload = await response.json();
        return payload && payload.funds ? payload : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

async function fetchFundEstimate(code, onData = () => {}) {
    const today = formatDate();
    const officialTask = fetchOfficialEstimates([code]);
    const [realtimeResult, officialResult, intradayResult, smartResult] = await Promise.allSettled([
        fetchSinaEstimates([code]),
        officialTask,
        fetchSinaIntradayEstimate(code),
        fetchSmartFundEstimates([code], { officialPromise: officialTask, marketOpen: true, triggerCalibration: true })
    ]);
    const realtime = realtimeResult.status === 'fulfilled' ? realtimeResult.value[code] : null;
    const official = officialResult.status === 'fulfilled' ? officialResult.value[code] : null;
    const intraday = intradayResult.status === 'fulfilled' ? intradayResult.value : null;
    const smart = smartResult.status === 'fulfilled' ? smartResult.value[code] : null;
    [realtime, intraday, smart, official].filter(Boolean).forEach(onData);

    const now = fundNow();
    const sinaTs = realtime ? parseEstimateTimestamp(realtime.gztime || realtime.estTime) : null;
    const sinaDelayed = !realtime || realtime.valueDate !== today || (sinaTs && now - sinaTs >= ESTIMATE_DELAY_THRESHOLD);
    let emRealtime = null;
    if ((!smart && sinaDelayed) || (smart && smart.driftSuspected)) {
        emRealtime = await fetchRealtimeEstimate(code).catch(() => null);
        if (emRealtime) onData(emRealtime);
    }
    let selected = reconcileFundEstimateCandidates([official, smart, emRealtime, intraday, realtime], today, now);
    if (selected?.valueDate !== today && !smart && !emRealtime && sinaDelayed) {
        const fallback = await fetchDayfundEstimate(code).catch(() => null);
        if (fallback) {
            onData(fallback);
            selected = reconcileFundEstimateCandidates([official, fallback, intraday, realtime], today, now);
        }
    }

    if (selected) return { ...selected, name: selected.name || (realtime && realtime.name) || (official && official.name) || (smart && smart.name) || '' };
    if (realtimeResult.status === 'rejected') console.warn(`基金 ${code} 新浪估值获取失败:`, realtimeResult.reason);
    if (officialResult.status === 'rejected') console.warn(`基金 ${code} 官方净值获取失败:`, officialResult.reason);
    throw new Error(`基金 ${code} 暂无净值数据`);
}

// 腾讯简版行情：v_s_sh000001="1~上证指数~000001~3842.19~11.74~0.31~414560247~67939899~...";
function parseTencentIndexQuotes(text) {
    const quotes = {};
    const pattern = /v_(s_(?:sh|sz)\d{6})="([^"]*)";/g;
    let match;
    while ((match = pattern.exec(text)) !== null) {
        const fields = match[2].split('~');
        const price = nullableNum(fields[3]);
        const changePercent = nullableNum(fields[5]);
        if (price === null || price <= 0 || changePercent === null) continue;
        const rawWan = nullableNum(fields[7]);
        const turnoverYuan = (rawWan !== null && rawWan > 0) ? rawWan * 10000 : null;
        quotes[match[1]] = { price, changePercent, turnoverYuan };
    }
    return INDEX_DEFINITIONS.map(def => quotes[def.tx]
        ? { ...def, ...quotes[def.tx], hasData: true }
        : { ...def, price: 0, changePercent: 0, turnoverYuan: null, hasData: false });
}

async function fetchTencentIndexQuotes() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
        const symbols = INDEX_DEFINITIONS.map(def => def.tx).join(',');
        const response = await fetch(`${TX_QUOTE_PROXY_BASE}/${symbols}`, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error(`腾讯行情接口返回 ${response.status}`);
        const quotes = parseTencentIndexQuotes(new TextDecoder('gb18030').decode(await response.arrayBuffer()));
        if (!quotes.some(quote => quote.hasData)) throw new Error('腾讯行情暂无指数数据');
        return quotes;
    } finally {
        clearTimeout(timeout);
    }
}

async function fetchEastmoneyIndexQuotes() {
    const params = new URLSearchParams({
        fltt: '2', invt: '2',
        secids: INDEX_DEFINITIONS.map(item => item.secid).join(','),
        fields: 'f12,f13,f14,f2,f3,f6'
    });
    const payload = await fetchEastmoneyList(params, EASTMONEY_ULIST_BASES);
    const rows = payload && payload.data && payload.data.diff;
    if (!Array.isArray(rows)) throw new Error('大盘指数接口数据格式异常');
    const rowMap = Object.fromEntries(rows.map(row => [`${row.f13}.${row.f12}`, row]));
    const quotes = INDEX_DEFINITIONS.map(def => {
        const row = rowMap[def.secid];
        if (!row) return { ...def, price: 0, changePercent: 0, turnoverYuan: null, hasData: false };
        const rawAmt = nullableNum(row.f6);
        const turnoverYuan = (rawAmt !== null && rawAmt > 0) ? rawAmt : null;
        return {
            ...def,
            name: row.f14 || def.name,
            price: safeNum(row.f2),
            changePercent: safeNum(row.f3),
            turnoverYuan,
            hasData: true
        };
    });
    if (payload._cacheMeta?.stale) {
        quotes._stale = true;
        quotes._cachedAt = payload._cacheMeta.cachedAt || '';
        quotes._displayTime = payload._cacheMeta.displayTime || '';
    }
    return quotes;
}

function saveIndexQuotesCache(quotes, nowMs = fundNow()) {
    try {
        if (!Array.isArray(quotes) || !quotes.some(q => q && q.hasData)) return;
        const clean = quotes.map(q => ({
            secid: q.secid, tx: q.tx, name: q.name, benchmark: Boolean(q.benchmark),
            price: q.price, changePercent: q.changePercent,
            turnoverYuan: (Number.isFinite(q.turnoverYuan) && q.turnoverYuan > 0) ? q.turnoverYuan : null,
            hasData: Boolean(q.hasData)
        }));
        localStorage.setItem(INDEX_CACHE_KEY, JSON.stringify({ quotes: clean, cachedAtMs: nowMs }));
    } catch {}
}

function loadIndexQuotesCache() {
    try {
        const raw = localStorage.getItem(INDEX_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.quotes) || !parsed.quotes.some(q => q && q.hasData)) return null;
        const arr = parsed.quotes.slice();
        arr._stale = true;
        arr._cachedAtMs = Number(parsed.cachedAtMs || 0);
        return arr;
    } catch { return null; }
}

async function fetchIndexQuotes() {
    try {
        const live = await fetchTencentIndexQuotes();
        saveIndexQuotesCache(live);
        return live;
    } catch (err) {
        console.warn('腾讯指数获取失败，改用东方财富:', err);
        try {
            const em = await fetchEastmoneyIndexQuotes();
            if (!em._stale) saveIndexQuotesCache(em);
            return em;
        } catch (emErr) {
            const cached = loadIndexQuotesCache();
            if (cached) return cached;
            throw emErr;
        }
    }
}

// 热门基金估值榜：当日估值与最新官方净值取较新者，按涨跌幅从高到低排序
function buildHotFundBoard(catalog, sinaEstimates, officialEstimates, today = formatDate()) {
    return catalog.map(item => {
        const selected = selectPreferredFundEstimate(
            sinaEstimates[item.code] || null, officialEstimates[item.code] || null, today
        );
        if (!selected || !Number.isFinite(selected.gszzl)) return { ...item, hasData: false };
        const isOfficial = selected.source === 'official';
        return {
            ...item,
            percent: selected.gszzl,
            isOfficial,
            sourceLabel: isOfficial ? '官方净值' : (selected.modelLabel || fundObservationSource(selected.source)),
            confidence: selected.confidence || '',
            driftSuspected: Boolean(selected.driftSuspected),
            time: isOfficial ? String(selected.valueDate || '').slice(5) : String(selected.gztime || '').slice(11, 16),
            hasData: true
        };
    }).sort((a, b) => (b.hasData - a.hasData) || (a.hasData ? b.percent - a.percent : 0));
}

async function fetchHotFundBoard(catalog, onProgress = null) {
    const codes = catalog.map(item => item.code);
    const today = formatDate();

    const [sinaRes, officialRes] = await Promise.allSettled([
        fetchSinaEstimates(codes),
        fetchOfficialEstimates(codes)
    ]);
    const officialMap = officialRes.status === 'fulfilled' ? officialRes.value : {};
    const sinaMap = sinaRes.status === 'fulfilled' ? sinaRes.value : {};

    const phase1Selected = {};
    codes.forEach(code => {
        const sel = selectPreferredFundEstimate(sinaMap[code] || null, officialMap[code] || null, today);
        if (sel) phase1Selected[code] = sel;
    });
    const phase1Board = buildHotFundBoard(catalog, sinaMap, officialMap, today);
    if (typeof onProgress === 'function' && phase1Board.some(row => row.hasData)) {
        onProgress({ board: phase1Board, estimates: phase1Selected, phase: 1 });
    }

    const [smartRes, emRes] = await Promise.allSettled([
        fetchSmartFundEstimates(codes, {
            baseEstimates: officialMap,
            marketOpen: true,
            triggerCalibration: false,
            onBatchProgress: (done, total) => {
                if (typeof onProgress === 'function') {
                    onProgress({ phase: 'progress', done, total });
                }
            }
        }).catch(() => ({})),
        Promise.race([
            fetchBatchRealtimeEstimates(codes).catch(() => ({})),
            new Promise(resolve => setTimeout(() => resolve({}), 2500))
        ])
    ]);
    const smartMap = smartRes.status === 'fulfilled' ? smartRes.value : {};
    const emMap = emRes.status === 'fulfilled' ? emRes.value : {};

    if (sinaRes.status === 'rejected' && officialRes.status === 'rejected' && !Object.keys(emMap).length && !Object.keys(smartMap).length) {
        throw sinaRes.reason;
    }

    const now = fundNow();
    const mergedIntraday = {};
    const finalSelected = {};
    codes.forEach(code => {
        const chosen = reconcileFundEstimateCandidates([smartMap[code], emMap[code], sinaMap[code]], today, now);
        if (chosen && chosen.source !== 'official') mergedIntraday[code] = chosen;
        const preferred = selectPreferredFundEstimate(mergedIntraday[code] || null, officialMap[code] || null, today);
        if (preferred) finalSelected[code] = preferred;
    });
    const finalBoard = buildHotFundBoard(catalog, mergedIntraday, officialMap, today);
    if (typeof onProgress === 'function') {
        onProgress({ board: finalBoard, estimates: finalSelected, phase: 2 });
    }
    return finalBoard;
}

function normalizeSinaIntradayData(payload, code) {
    const result = payload && payload.result;
    const data = result && result.data;
    if (!result || !result.status || result.status.code !== 0 || !data || !Array.isArray(data.networth)) return null;
    const closeTime = ((data.time_range && data.time_range[1] && data.time_range[1][1]) || '15:00') + ':00';
    let latest = null;
    for (const row of data.networth) {
        if (!row || row.symbol !== code || row.min_time > closeTime) continue;
        const estimate = normalizeFundData({
            FCODE: code, NAV: data.worth, GSZ: row.pre_nav, GSZZL: row.nav_pct,
            GZTIME: `${row.pre_date || ''} ${row.min_time || ''}`
        });
        if (estimate && (!latest || parseEstimateTimestamp(estimate.gztime) > parseEstimateTimestamp(latest.gztime))) {
            latest = { ...estimate, source: 'sina-intraday' };
        }
    }
    return latest;
}

function normalizeFundData(raw) {
    const valueDate = typeof raw.GZTIME === 'string' ? raw.GZTIME.slice(0, 10) : '';
    const gsz = safeNum(raw.GSZ), dwjz = safeNum(raw.NAV);
    // 空估值表示该基金暂不提供盘中数据，不能当作零涨跌幅。
    if (gsz <= 0 || dwjz <= 0 || raw.GSZZL == null || String(raw.GSZZL).trim() === ''
        || !Number.isFinite(Number(raw.GSZZL)) || !parseEstimateTimestamp(raw.GZTIME)
        || valueDate !== formatDate()) return null;
    return {
        code: raw.FCODE || '', name: raw.SHORTNAME || '',
        dwjz, gsz,
        gszzl: Number(raw.GSZZL), gztime: raw.GZTIME,
        valueDate,
        source: 'realtime', fetchedAt: fundNow()
    };
}

function normalizeOfficialFundData(raw) {
    if (!raw || !/^\d{6}$/.test(String(raw.FCODE || '')) || !raw.PDATE) return null;
    const nav = safeNum(raw.NAV);
    if (nav <= 0) return null;
    const changePercent = nullableNum(raw.NAVCHGRT);
    const previousNAV = nav > 0 && changePercent !== null && changePercent > -100
        ? nav / (1 + changePercent / 100) : nav;

    return {
        code: raw.FCODE || '', name: raw.SHORTNAME || '',
        dwjz: previousNAV, gsz: nav, gszzl: changePercent,
        gztime: raw.PDATE ? raw.PDATE + ' 官方净值' : '',
        valueDate: raw.PDATE || '',
        source: 'official', fetchedAt: fundNow()
    };
}

function selectPreferredFundEstimate(candidateA, candidateB, today = formatDate()) {
    if (!candidateA) return candidateB || null;
    if (!candidateB) return candidateA || null;

    // 当日官方净值具有最高优先级
    const aIsTodayOfficial = candidateA.source === 'official' && candidateA.valueDate === today;
    const bIsTodayOfficial = candidateB.source === 'official' && candidateB.valueDate === today;
    if (aIsTodayOfficial && !bIsTodayOfficial) return candidateA;
    if (bIsTodayOfficial && !aIsTodayOfficial) return candidateB;
    if (aIsTodayOfficial && bIsTodayOfficial) {
        return safeNum(candidateB.fetchedAt) > safeNum(candidateA.fetchedAt) ? candidateB : candidateA;
    }

    // 盘中估值：如果是今天的估值，比较时间戳，较新的优先
    const aIsToday = candidateA.valueDate === today;
    const bIsToday = candidateB.valueDate === today;
    if (aIsToday && !bIsToday) return candidateA;
    if (!aIsToday && bIsToday) return candidateB;

    if (aIsToday && bIsToday) {
        const timeA = parseEstimateTimestamp(candidateA.gztime || candidateA.estTime);
        const timeB = parseEstimateTimestamp(candidateB.gztime || candidateB.estTime);
        if (timeA && timeB) {
            return timeB !== timeA ? (timeB > timeA ? candidateB : candidateA)
                : (safeNum(candidateB.fetchedAt) >= safeNum(candidateA.fetchedAt) ? candidateB : candidateA);
        }
        if (timeA && !timeB) return candidateA;
        if (!timeA && timeB) return candidateB;
        return safeNum(candidateB.fetchedAt) > safeNum(candidateA.fetchedAt) ? candidateB : candidateA;
    }

    if (candidateA.source === 'official' && candidateB.source !== 'official') return candidateA;
    if (candidateB.source === 'official' && candidateA.source !== 'official') return candidateB;
    if (candidateA.valueDate !== candidateB.valueDate) {
        return candidateB.valueDate > candidateA.valueDate ? candidateB : candidateA;
    }
    return safeNum(candidateB.fetchedAt) >= safeNum(candidateA.fetchedAt) ? candidateB : candidateA;
}

// ===== Calculation Engine =====
function normalizeHoldingNumbers(holding) {
    let shares = safeNum(holding.shares);
    let costPrice = safeNum(holding.costPrice);
    let costAmount = holding.costAmount != null ? safeNum(holding.costAmount) : 0;

    if (costAmount <= 0 && shares > 0 && costPrice > 0) {
        costAmount = shares * costPrice;
    }
    if (shares <= 0 && costAmount > 0 && costPrice > 0) {
        shares = costAmount / costPrice;
    }

    if (shares > 0 && costPrice > 0 && costAmount > 0) {
        const costByShares = shares * costPrice;
        const mismatchRatio = Math.abs(costByShares - costAmount) / Math.max(costAmount, 1);
        const sharesLooksLikeAmount = Math.abs(shares - costAmount) / Math.max(costAmount, 1) <= 0.02;

        if (mismatchRatio > 0.05 && sharesLooksLikeAmount) {
            shares = costAmount / costPrice;
        }
        costPrice = costAmount / shares;
    }

    return { shares, costPrice, costAmount };
}

function normalizeHoldingRecord(holding) {
    const normalized = { ...holding, ...normalizeHoldingNumbers(holding) };
    if (normalized.inputMode === 'amount') return normalized;
    return normalized;
}

// 录入累计收益以最近公布的正式净值为基准；盘中估值使用其前一日净值，避免重复计入今日涨跌。
function resolveBasisNAV(estimate) {
    const currentNAV = (estimate && estimate.gsz > 0) ? estimate.gsz
                     : (estimate && estimate.dwjz > 0) ? estimate.dwjz : 0;
    const yesterdayNAV = estimate ? safeNum(estimate.dwjz) : 0;
    const isOfficial = !!(estimate && estimate.source === 'official');
    return (!isOfficial && estimate && estimate.gsz > 0 && yesterdayNAV > 0)
        ? yesterdayNAV : currentNAV;
}

// 按持仓份额反推“截至基准净值”的累计收益，用于编辑时回填；原样保存不会改变持仓
function resolveBaselineProfit(holding, estimate) {
    const { shares, costAmount } = normalizeHoldingNumbers(holding);
    const basisNAV = resolveBasisNAV(estimate);
    if (shares > 0 && costAmount > 0 && basisNAV > 0) {
        return Number((shares * basisNAV - costAmount).toFixed(2));
    }
    return null;
}

function buildAmountBasedHolding(code, costAmount, cumulativeProfit, estimate, previous = {}) {
    const currentNAV = (estimate && estimate.gsz > 0) ? estimate.gsz
                     : (estimate && estimate.dwjz > 0) ? estimate.dwjz : 0;
    const basisNAV = resolveBasisNAV(estimate);
    const basisValue = costAmount + cumulativeProfit;

    if (basisNAV <= 0) throw new Error('暂无可用净值，无法按总投入计算');
    if (costAmount <= 0) throw new Error('总投入必须大于 0');
    if (basisValue <= 0) throw new Error('总投入 + 录入累计收益必须大于 0');

    const shares = basisValue / basisNAV;
    return {
        ...previous,
        code,
        name: (estimate && estimate.name) || previous.name || '',
        shares,
        costPrice: costAmount / shares,
        costAmount,
        inputMode: 'amount',
        baselineNAV: basisNAV,
        baselineProfit: cumulativeProfit,
        baselineUsesYesterdayNAV: basisNAV !== currentNAV,
        baselineAt: new Date(fundNow()).toISOString()
    };
}

function isSuspiciousDefaultHolding(holding) {
    if (holding && holding.inputMode === 'amount') return false;
    const { shares, costPrice, costAmount } = normalizeHoldingNumbers(holding);
    const looksLikeSeedData = Math.abs(shares - 10) <= 0.001
        && Math.abs(costPrice - 1) <= 0.0001
        && Math.abs(costAmount - 10) <= 0.01;
    const looksLikeAmountEnteredAsCostPrice = shares > 0
        && shares <= 20
        && costPrice >= 5
        && Math.abs(costAmount - shares * costPrice) <= 0.01;
    return looksLikeSeedData || looksLikeAmountEnteredAsCostPrice;
}

function isSmartEstimateSessionActive(estimate, now = fundNow(), marketOpen = false) {
    if (!marketOpen || !estimate) return false;
    if (estimate.market === 'US') return false;
    const bj = beijingDate(now);
    const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();
    if (estimate.market === 'HK' || estimate.market === 'A+H') {
        return (hhmm >= 930 && hhmm <= 1200) || (hhmm >= 1300 && hhmm <= 1600);
    }
    return (hhmm >= 930 && hhmm <= 1130) || (hhmm >= 1300 && hhmm <= 1500);
}

function calculateFundMetrics(holding, estimate, now = fundNow(), marketOpen = false) {
    const { shares, costPrice, costAmount } = normalizeHoldingNumbers(holding);
    const currentNAV = (estimate && estimate.gsz > 0) ? estimate.gsz
                     : (estimate && estimate.dwjz > 0) ? estimate.dwjz : 0;
    const apiYesterdayNAV = estimate ? safeNum(estimate.dwjz) : 0;
    // Use the baselineNAV stored at fund-creation time; fall back to API dwjz for legacy holdings
    const yesterdayNAV = (holding.baselineNAV > 0) ? holding.baselineNAV : apiYesterdayNAV;
    const isEstimate = !!(estimate && estimate.gsz > 0 && estimate.source !== 'official');
    const quoteTimestamp = estimate && estimate.source !== 'official'
        ? parseEstimateTimestamp(estimate.gztime || estimate.estTime) : null;
    const refreshFailed = !!(estimate && estimate.isStale);
    const isSmart = Boolean(estimate && String(estimate.source || '').startsWith('smart-'));
    const activeMarketOpen = isSmart ? isSmartEstimateSessionActive(estimate, now, marketOpen) : marketOpen;
    const delayThreshold = estimate?.source === 'dayfund'
        ? DAYFUND_ESTIMATE_DELAY_THRESHOLD
        : ((estimate?.source === 'sina' || estimate?.source === 'sina-intraday')
            ? SINA_DISPLAY_DELAY_THRESHOLD
            : ((estimate?.market === 'HK' || estimate?.market === 'A+H') ? 180 * 1000 : ESTIMATE_DELAY_THRESHOLD));
    const isStale = refreshFailed || !!(estimate && estimate.source !== 'official'
        && (estimate.valueDate !== formatDate(now)
            || (activeMarketOpen && quoteTimestamp && now - quoteTimestamp >= delayThreshold)));
    const hasValuation = currentNAV > 0;
    const hasPosition = shares > 0 && costPrice > 0 && costAmount > 0;
    const currentValue = (hasPosition && hasValuation) ? shares * currentNAV : 0;
    const cumulativeProfit = (hasPosition && hasValuation) ? currentValue - costAmount : 0;
    const cumulativeReturn = (hasPosition && hasValuation && costAmount > 0) ? (cumulativeProfit / costAmount) * 100 : 0;
    const dailyDataValid = hasPosition && hasValuation
        && estimate && estimate.valueDate === formatDate(now)
        && apiYesterdayNAV > 0 && nullableNum(estimate.gszzl) !== null;
    const displayDailyProfit = dailyDataValid ? shares * (currentNAV - apiYesterdayNAV) : null;
    // 当天延迟估算可在单只基金行查看，组合今日收益仍按有效行情汇总。
    const dailyProfit = estimate?.source === 'dayfund' && isStale ? null : displayDailyProfit;
    const dailyBasis = dailyProfit === null ? null : shares * apiYesterdayNAV;
    const dailyReturn = dailyProfit === null ? null : Number(estimate.gszzl);

    return {
        code: holding.code,
        name: (estimate && estimate.name) || holding.name || '',
        shares, costPrice, costAmount, currentNAV, currentValue,
        cumulativeProfit, cumulativeReturn, dailyProfit, dailyReturn, dailyBasis, displayDailyProfit,
        estNAV: estimate ? safeNum(estimate.gsz) : 0,
        yesterdayNAV,
        estChangePercent: estimate ? nullableNum(estimate.gszzl) : null,
        estTime: estimate ? estimate.gztime : '',
        receivedAt: estimate ? (estimate.receivedAt || estimate.fetchedAt) : null,
        displayedAt: estimate ? estimate.displayedAt : null,
        requestStartedAt: estimate ? estimate.requestStartedAt : null,
        sourceName: estimate ? ({
            sina: '新浪',
            'sina-intraday': '新浪分时',
            realtime: '天天基金',
            dayfund: '基金速查',
            'smart-etf': estimate.iopvUsed ? 'ETF IOPV穿透' : '目标ETF穿透',
            'smart-index': '指数穿透',
            'smart-holdings': '重仓穿透',
            'smart-style': '风格穿透',
            official: '正式净值·东方财富'
        }[estimate.source] || '') : '',
        confidence: estimate ? (estimate.confidence || '') : '',
        driftSuspected: Boolean(estimate && estimate.driftSuspected),
        modelLabel: estimate ? (estimate.modelLabel || '') : '',
        anomalyFiltered: Boolean(estimate && estimate.anomalyFiltered),
        isEstimate, isStale, refreshFailed, hasPosition, hasValuation, hasError: !hasValuation,
        errorMessage: hasValuation ? '' : '暂无估值数据'
    };
}

function calculatePortfolioSummary(metricsArray) {
    const s = v => isNaN(v) || v == null ? 0 : v;
    const totalCost = metricsArray.reduce((sum, m) => sum + s(m.costAmount), 0);
    const positionMetrics = metricsArray.filter(m => m && m.hasPosition);
    const watchlistMetrics = metricsArray.filter(m => m && !m.hasPosition);
    const valuedMetrics = metricsArray.filter(m => m && m.hasValuation);
    const pricedMetrics = positionMetrics.filter(m => m.hasValuation);
    const totalValuedCost = pricedMetrics.reduce((sum, m) => sum + s(m.costAmount), 0);
    const totalValue = pricedMetrics.reduce((sum, m) => sum + s(m.currentValue), 0);
    const totalCumProfit = pricedMetrics.reduce((sum, m) => sum + s(m.cumulativeProfit), 0);
    const dailyMetrics = pricedMetrics.filter(m => m.dailyProfit !== null);
    const totalDailyProfit = dailyMetrics.length
        ? dailyMetrics.reduce((sum, m) => sum + m.dailyProfit, 0) : null;
    const totalDailyBasis = dailyMetrics.length
        ? dailyMetrics.reduce((sum, m) => sum + m.dailyBasis, 0) : null;
    const totalCumReturn = totalValuedCost > 0 ? (totalCumProfit / totalValuedCost) * 100 : 0;
    const totalDailyReturn = totalDailyProfit !== null && totalDailyBasis > 0
        ? (totalDailyProfit / totalDailyBasis) * 100 : null;
    const pricedCount = pricedMetrics.length;
    const positionCount = positionMetrics.length;
    const watchlistCount = watchlistMetrics.length;
    const valuedCount = valuedMetrics.length;
    const missingCount = Math.max(metricsArray.length - valuedCount, 0);
    const isWatchlistOnly = metricsArray.length > 0 && positionCount === 0;
    const watchlistDailyMetrics = watchlistMetrics.filter(m => m.hasValuation && m.estChangePercent !== null && Number.isFinite(Number(m.estChangePercent)));
    const watchlistAvgDailyReturn = watchlistDailyMetrics.length > 0
        ? watchlistDailyMetrics.reduce((sum, m) => sum + Number(m.estChangePercent), 0) / watchlistDailyMetrics.length
        : null;
    const displayDailyReturn = totalDailyReturn !== null
        ? totalDailyReturn
        : (isWatchlistOnly ? watchlistAvgDailyReturn : null);
    return {
        totalCost, totalValue, totalCumProfit, totalCumReturn,
        totalDailyProfit, totalDailyReturn, totalValuedCost,
        pricedCount, dailyPricedCount: dailyMetrics.length, missingCount,
        positionCount, watchlistCount, valuedCount,
        isWatchlistOnly, watchlistAvgDailyReturn, displayDailyReturn
    };
}

function formatLiveTabTitle({
    hasHoldings = false,
    isDemo = false,
    isDetailOpen = false,
    isWatchlistOnly = false,
    isCoverageComplete = false,
    dailyReturn = null,
    isOfficialAll = false
} = {}) {
    if (isDetailOpen) return null;
    if (!hasHoldings || isDemo || !isCoverageComplete || dailyReturn === null || !Number.isFinite(Number(dailyReturn))) {
        return DEFAULT_ZH_DOC_TITLE;
    }
    const pctText = formatSignedPercent(Number(dailyReturn));
    if (isOfficialAll) return `已揭晓 ${pctText} · 持仓视界`;
    if (isWatchlistOnly) return `自选 ${pctText} · 持仓视界`;
    return `${pctText} · 持仓视界`;
}

function buildMonthlyCalendarData(historyPoints = [], yearMonth = '', todayStr = '') {
    const safeToday = /^\d{4}-\d{2}-\d{2}$/.test(String(todayStr || '')) ? String(todayStr) : formatDate();
    const targetMonth = /^\d{4}-\d{2}$/.test(String(yearMonth || '')) ? String(yearMonth) : safeToday.slice(0, 7);
    const [yearNum, monthNum] = targetMonth.split('-').map(Number);

    const sorted = (Array.isArray(historyPoints) ? historyPoints : [])
        .filter(p => p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.date)))
        .slice()
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    const byDate = new Map();
    const monthSet = new Set([safeToday.slice(0, 7)]);
    let prevPosSnap = null;
    for (const pt of sorted) {
        monthSet.add(pt.date.slice(0, 7));
        let dailyReturn = nullableNum(pt.dailyReturn);
        let dailyProfit = nullableNum(pt.dailyProfit);
        if (dailyReturn === null && !pt.watchlistOnly && prevPosSnap && Number.isFinite(pt.cumReturn) && Number.isFinite(prevPosSnap.cumReturn)) {
            const prevWealth = 1 + prevPosSnap.cumReturn / 100;
            const curWealth = 1 + pt.cumReturn / 100;
            if (prevWealth > 0 && curWealth > 0) {
                dailyReturn = Number((((curWealth / prevWealth) - 1) * 100).toFixed(2));
            }
        }
        if (dailyProfit === null && !pt.watchlistOnly && prevPosSnap && Number.isFinite(pt.cumProfit) && Number.isFinite(prevPosSnap.cumProfit)) {
            dailyProfit = Number((pt.cumProfit - prevPosSnap.cumProfit).toFixed(2));
        }
        byDate.set(pt.date, {
            date: pt.date,
            dailyReturn,
            dailyProfit,
            cumReturn: nullableNum(pt.cumReturn),
            cumProfit: nullableNum(pt.cumProfit),
            watchlistOnly: Boolean(pt.watchlistOnly)
        });
        if (!pt.watchlistOnly && pt.value > 0) {
            prevPosSnap = pt;
        }
    }

    const firstWeekday = (new Date(Date.UTC(yearNum, monthNum - 1, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0)).getUTCDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i++) {
        cells.push({
            date: `pad-pre-${i}`, day: '', inMonth: false, isWeekend: i >= 5, isToday: false,
            hasData: false, dailyReturn: null, dailyProfit: null, trendClass: ''
        });
    }

    let recordedDays = 0;
    let upDays = 0;
    let downDays = 0;
    let flatDays = 0;
    let monthProfitSum = 0;
    let hasProfitSum = false;
    let bestDay = null;
    let worstDay = null;

    for (let d = 1; d <= daysInMonth; d++) {
        const dd = String(d).padStart(2, '0');
        const dateStr = `${targetMonth}-${dd}`;
        const wd = (firstWeekday + d - 1) % 7;
        const isWeekend = wd >= 5;
        const entry = byDate.get(dateStr) || null;
        const hasData = Boolean(entry && (entry.dailyReturn !== null || entry.dailyProfit !== null));
        const dailyReturn = entry ? entry.dailyReturn : null;
        const dailyProfit = entry ? entry.dailyProfit : null;
        const metricVal = dailyReturn !== null ? dailyReturn : (dailyProfit !== null ? dailyProfit : 0);
        let trendClass = '';
        if (hasData) {
            recordedDays++;
            if (metricVal > 0.0001) {
                upDays++;
                trendClass = 'gain';
            } else if (metricVal < -0.0001) {
                downDays++;
                trendClass = 'loss';
            } else {
                flatDays++;
                trendClass = 'neutral';
            }
            if (dailyProfit !== null) {
                monthProfitSum += dailyProfit;
                hasProfitSum = true;
            }
            if (dailyReturn !== null) {
                if (!bestDay || dailyReturn > bestDay.dailyReturn) bestDay = { date: dateStr, dailyReturn, dailyProfit };
                if (!worstDay || dailyReturn < worstDay.dailyReturn) worstDay = { date: dateStr, dailyReturn, dailyProfit };
            }
        }
        cells.push({
            date: dateStr,
            day: d,
            inMonth: true,
            isWeekend,
            isToday: dateStr === safeToday,
            hasData,
            dailyReturn,
            dailyProfit,
            trendClass
        });
    }

    while (cells.length % 7 !== 0) {
        const idx = cells.length;
        cells.push({
            date: `pad-post-${idx}`, day: '', inMonth: false, isWeekend: (idx % 7) >= 5, isToday: false,
            hasData: false, dailyReturn: null, dailyProfit: null, trendClass: ''
        });
    }

    const availableMonths = [...monthSet].sort();
    return {
        yearMonth: targetMonth,
        label: `${yearNum}年${String(monthNum).padStart(2, '0')}月`,
        cells,
        recordedDays,
        upDays,
        downDays,
        flatDays,
        monthProfitSum: hasProfitSum ? Number(monthProfitSum.toFixed(2)) : null,
        hasProfitSum,
        bestDay,
        worstDay,
        availableMonths,
        canNextMonth: targetMonth < safeToday.slice(0, 7)
    };
}

// ===== Utilities =====
function safeNum(val) {
    if (val === null || val === undefined || val === '') return 0;
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
}
function nullableNum(val) {
    if (val === null || val === undefined || String(val).trim() === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
}
function formatMoney(v) {
    return '¥' + safeNum(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function formatSignedMoney(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const n = safeNum(v);
    if (n === 0) return '¥0.00';
    return (n > 0 ? '+' : '-') + '¥' + Math.abs(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
// 将时间平移到北京时间后，用 UTC 字段读取日历和时段。
function beijingDate(date = fundNow()) {
    return new Date(Number(date) + BEIJING_OFFSET_MS);
}
function formatDate(date) {
    return beijingDate(date).toISOString().slice(0, 10);
}
function formatNAV(v) { return safeNum(v).toFixed(4); }
function formatShares(v) { return safeNum(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
function formatSignedPercent(v) {
    if (v === null || v === undefined || !Number.isFinite(Number(v))) return '—';
    const n = safeNum(v);
    if (n === 0) return '0.00%';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
}
function formatIndexValue(v) {
    return safeNum(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function profitClass(v) {
    const n = safeNum(v);
    if (n > 0) return 'gain';
    if (n < 0) return 'loss';
    return 'neutral';
}

function parseEstimateTimestamp(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!match) return null;
    const [, year, month, day, hour, minute, second = '00'] = match;
    const timestamp = Date.parse(`${year}-${month}-${day}T${hour}:${minute}:${second}+08:00`);
    return Number.isFinite(timestamp) ? timestamp : null;
}

function formatAgeLabel(ageMs) {
    const seconds = Math.max(0, Math.floor(safeNum(ageMs) / 1000));
    if (seconds < 10) return '刚刚';
    if (seconds < 60) return `${seconds}秒前`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}分前`;
    return `${Math.floor(minutes / 60)}小时前`;
}

function shouldRefreshOfficial(lastAttemptAt, now = fundNow(), force = false) {
    return force || !lastAttemptAt || now - lastAttemptAt >= OFFICIAL_REFRESH_INTERVAL;
}

// ===== 沪深两市实时成交量能与较昨日同期/全天对比 =====
function formatTurnoverAmount(yuan) {
    if (yuan === null || yuan === undefined) return '--';
    const n = Number(yuan);
    if (!Number.isFinite(n) || n <= 0) return '--';
    if (n >= 1e12) return `${(n / 1e12).toFixed(2)}万亿`;
    if (n >= 1e9) return `${Math.round(n / 1e8).toLocaleString('zh-CN')}亿`;
    return `${(n / 1e8).toFixed(1)}亿`;
}

function formatSignedTurnoverDiff(diffYuan) {
    if (diffYuan === null || diffYuan === undefined) return '';
    const n = Number(diffYuan);
    if (!Number.isFinite(n)) return '';
    const abs = Math.abs(n);
    if (abs < 0.5e8) return '持平';
    const sign = n > 0 ? '+' : '-';
    if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}万亿`;
    if (abs >= 1e9) return `${sign}${Math.round(abs / 1e8).toLocaleString('zh-CN')}亿`;
    return `${sign}${(abs / 1e8).toFixed(1)}亿`;
}

function formatSignedTurnoverPct(pct) {
    if (pct === null || pct === undefined) return '';
    const n = Number(pct);
    if (!Number.isFinite(n)) return '';
    if (Math.abs(n) < 0.05) return '0.0%';
    return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function parseSingleIndexDayQuery(payload, code) {
    const days = payload && payload.data && payload.data[code] && payload.data[code].data;
    if (!Array.isArray(days)) return [];
    const parsed = [];
    for (const dayObj of days) {
        const date = String((dayObj && dayObj.date) || '').trim();
        if (!/^\d{8}$/.test(date) || !Array.isArray(dayObj.data)) continue;
        const points = {};
        for (const row of dayObj.data) {
            const parts = String(row || '').trim().split(/\s+/);
            if (parts.length < 4) continue;
            const hhmm = parts[0];
            if (!/^\d{4}$/.test(hhmm)) continue;
            const amt = Number(parts[3]);
            if (!Number.isFinite(amt) || amt <= 0) continue;
            points[hhmm] = amt;
        }
        const minutes = Object.keys(points).sort();
        if (!minutes.length) continue;
        const lastMinute = minutes[minutes.length - 1];
        parsed.push({ date, points, fullDayYuan: points[lastMinute], lastMinute });
    }
    parsed.sort((a, b) => b.date.localeCompare(a.date));
    return parsed;
}

function parseTencentMarketTurnoverDays(shPayload, szPayload, nowMs = fundNow()) {
    const shDays = parseSingleIndexDayQuery(shPayload, 'sh000001');
    const szDays = parseSingleIndexDayQuery(szPayload, 'sz399001');
    const szByDate = new Map(szDays.map(d => [d.date, d]));
    const common = shDays
        .filter(d => szByDate.has(d.date))
        .map(d => ({ date: d.date, sh: d, sz: szByDate.get(d.date) }));
    common.sort((a, b) => b.date.localeCompare(a.date));
    if (common.length < 2) return null;

    const latest = common[0];
    const prev = common[1];
    const minuteSet = new Set([...Object.keys(prev.sh.points), ...Object.keys(prev.sz.points)]);
    const minutes = Array.from(minuteSet).sort();
    const prevByMinute = {};
    let lastSh = 0;
    let lastSz = 0;
    for (const hhmm of minutes) {
        if (prev.sh.points[hhmm] > 0) lastSh = prev.sh.points[hhmm];
        if (prev.sz.points[hhmm] > 0) lastSz = prev.sz.points[hhmm];
        if (lastSh > 0 && lastSz > 0) {
            prevByMinute[hhmm] = Math.round(lastSh + lastSz);
        }
    }
    if (!Object.keys(prevByMinute).length) return null;

    const latestLastMinute = latest.sh.lastMinute >= latest.sz.lastMinute
        ? latest.sh.lastMinute
        : latest.sz.lastMinute;
    const nowEpoch = Number(nowMs instanceof Date ? nowMs.getTime() : nowMs);

    return {
        latestDate: latest.date,
        latestLastMinute,
        latestFullDayYuan: Math.round(latest.sh.fullDayYuan + latest.sz.fullDayYuan),
        latestShFullDayYuan: Math.round(latest.sh.fullDayYuan),
        latestSzFullDayYuan: Math.round(latest.sz.fullDayYuan),
        prevDate: prev.date,
        prevFullDayYuan: Math.round(prev.sh.fullDayYuan + prev.sz.fullDayYuan),
        prevShFullDayYuan: Math.round(prev.sh.fullDayYuan),
        prevSzFullDayYuan: Math.round(prev.sz.fullDayYuan),
        prevByMinute,
        fetchedAtMs: Number.isFinite(nowEpoch) ? nowEpoch : fundNow()
    };
}

function loadMarketTurnoverHistoryCache() {
    try {
        if (typeof localStorage === 'undefined') return null;
        const raw = localStorage.getItem(MARKET_TURNOVER_HIST_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;
        if (typeof parsed.latestDate !== 'string' || !/^\d{8}$/.test(parsed.latestDate)) return null;
        if (typeof parsed.prevDate !== 'string' || !/^\d{8}$/.test(parsed.prevDate)) return null;
        if (!Number.isFinite(parsed.latestFullDayYuan) || parsed.latestFullDayYuan <= 0) return null;
        if (!Number.isFinite(parsed.prevFullDayYuan) || parsed.prevFullDayYuan <= 0) return null;
        if (!parsed.prevByMinute || typeof parsed.prevByMinute !== 'object' || Array.isArray(parsed.prevByMinute)) return null;
        if (!Object.keys(parsed.prevByMinute).length) return null;
        return parsed;
    } catch { return null; }
}

function saveMarketTurnoverHistoryCache(hist) {
    try {
        if (typeof localStorage === 'undefined' || !hist || typeof hist !== 'object') return;
        localStorage.setItem(MARKET_TURNOVER_HIST_CACHE_KEY, JSON.stringify(hist));
    } catch {}
}

function shouldRefreshMarketTurnoverHistory(cached, nowMs = fundNow(), lastAttemptMs = 0) {
    const nowEpoch = Number(nowMs instanceof Date ? nowMs.getTime() : nowMs);
    const ts = Number.isFinite(nowEpoch) ? nowEpoch : fundNow();
    const todayCompact = formatDate(ts).replace(/-/g, '');
    const bj = beijingDate(ts);
    const day = bj.getUTCDay();
    const isWeekday = day >= 1 && day <= 5;
    const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();
    const cooldownPassed = !lastAttemptMs || (ts - lastAttemptMs) >= MARKET_TURNOVER_RETRY_COOLDOWN_MS;
    if (!cached) return cooldownPassed;
    if (cached.latestDate === todayCompact) return false;
    if (isWeekday && hhmm >= 930) return cooldownPassed;
    const cacheAgeMs = ts - Number(cached.fetchedAtMs || 0);
    return cacheAgeMs >= 6 * 60 * 60 * 1000 && cooldownPassed;
}

async function fetchMarketTurnoverHistory(nowMs = fundNow()) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
        const [shRes, szRes] = await Promise.all([
            fetch(`${TX_INDEX_DAY_QUERY_BASE}?code=sh000001`, { cache: 'no-store', signal: controller.signal }),
            fetch(`${TX_INDEX_DAY_QUERY_BASE}?code=sz399001`, { cache: 'no-store', signal: controller.signal })
        ]);
        if (!shRes.ok || !szRes.ok) {
            throw new Error(`两市历史量能接口返回 ${shRes.status}/${szRes.status}`);
        }
        const [shPayload, szPayload] = await Promise.all([shRes.json(), szRes.json()]);
        const parsed = parseTencentMarketTurnoverDays(shPayload, szPayload, nowMs);
        if (!parsed) throw new Error('两市历史量能数据不足');
        saveMarketTurnoverHistoryCache(parsed);
        return parsed;
    } finally {
        clearTimeout(timeout);
    }
}

function clampTradingMinute(hhmm) {
    const n = Number(hhmm);
    if (!Number.isFinite(n) || n <= 930) return '0930';
    if (n >= 1500) return '1500';
    if (n > 1130 && n < 1300) return '1130';
    return String(Math.trunc(n)).padStart(4, '0');
}

function lookupCumulativeAtMinute(byMinute, targetHHMM) {
    if (!byMinute || typeof byMinute !== 'object') return null;
    const target = String(targetHHMM || '');
    if (!/^\d{4}$/.test(target)) return null;
    const direct = Number(byMinute[target]);
    if (Number.isFinite(direct) && direct > 0) return direct;
    const candidates = Object.keys(byMinute)
        .filter(k => /^\d{4}$/.test(k) && k <= target && Number.isFinite(Number(byMinute[k])) && Number(byMinute[k]) > 0)
        .sort();
    if (!candidates.length) return null;
    return Number(byMinute[candidates[candidates.length - 1]]);
}

function computeMarketTurnoverSummary(quotes, history, nowMs = fundNow()) {
    if (!Array.isArray(quotes)) return null;
    const shQuote = quotes.find(q => q && (q.secid === '1.000001' || q.tx === 's_sh000001'));
    const szQuote = quotes.find(q => q && (q.secid === '0.399001' || q.tx === 's_sz399001'));
    if (!shQuote || !szQuote || !shQuote.hasData || !szQuote.hasData) return null;
    const shYuan = Number(shQuote.turnoverYuan);
    const szYuan = Number(szQuote.turnoverYuan);
    if (!Number.isFinite(shYuan) || shYuan <= 0 || !Number.isFinite(szYuan) || szYuan <= 0) return null;

    const totalYuan = shYuan + szYuan;
    const totalText = formatTurnoverAmount(totalYuan);
    const nowEpoch = Number(nowMs instanceof Date ? nowMs.getTime() : nowMs);
    const ts = Number.isFinite(nowEpoch) ? nowEpoch : fundNow();
    const todayCompact = formatDate(ts).replace(/-/g, '');
    const bj = beijingDate(ts);
    const day = bj.getUTCDay();
    const isWeekday = day >= 1 && day <= 5;
    const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();

    let hasComparison = false;
    let isIntraday = false;
    let compareLabel = '';
    let compareMinute = '';
    let prevRefYuan = null;
    let prevFullDayYuan = null;
    let diffYuan = null;
    let diffPct = null;
    let estimatedFullDayYuan = null;
    let isAuctionProtection = false;

    const hasValidHist = Boolean(
        history
        && typeof history.latestDate === 'string'
        && Number(history.prevFullDayYuan) > 0
    );

    if (hasValidHist) {
        if (history.latestDate === todayCompact) {
            if (hhmm >= 930 && hhmm < 1500) {
                compareMinute = clampTradingMinute(hhmm);
                const refVal = lookupCumulativeAtMinute(history.prevByMinute, compareMinute);
                if (refVal !== null && refVal > 0) {
                    hasComparison = true;
                    isIntraday = true;
                    compareLabel = '较昨同期';
                    prevRefYuan = refVal;
                    prevFullDayYuan = Number(history.prevFullDayYuan);
                    diffYuan = totalYuan - prevRefYuan;
                    diffPct = (diffYuan / prevRefYuan) * 100;
                    if (prevFullDayYuan > 0) {
                        estimatedFullDayYuan = (totalYuan / prevRefYuan) * prevFullDayYuan;
                    }
                }
            } else if (hhmm >= 1500) {
                hasComparison = true;
                isIntraday = false;
                compareLabel = '较昨';
                prevRefYuan = Number(history.prevFullDayYuan);
                prevFullDayYuan = prevRefYuan;
                diffYuan = totalYuan - prevRefYuan;
                diffPct = (diffYuan / prevRefYuan) * 100;
            }
        } else if (history.latestDate < todayCompact) {
            isAuctionProtection = Boolean(
                isWeekday && hhmm >= 915 && hhmm < 935
                && Number(history.latestFullDayYuan) > 0
                && totalYuan < Number(history.latestFullDayYuan) * 0.25
            );
            if (!isAuctionProtection) {
                hasComparison = true;
                isIntraday = false;
                compareLabel = '较上日';
                prevRefYuan = Number(history.prevFullDayYuan);
                prevFullDayYuan = prevRefYuan;
                diffYuan = totalYuan - prevRefYuan;
                diffPct = (diffYuan / prevRefYuan) * 100;
            }
        }
    }

    const diffText = hasComparison ? formatSignedTurnoverDiff(diffYuan) : '';
    const diffPctText = hasComparison ? formatSignedTurnoverPct(diffPct) : '';
    const formatCompactMD = d => (typeof d === 'string' && d.length === 8) ? `${d.slice(4, 6)}-${d.slice(6, 8)}` : '';
    const formatHHMM = m => (typeof m === 'string' && m.length === 4) ? `${m.slice(0, 2)}:${m.slice(2, 4)}` : '';

    const baseLine = `沪 ${formatTurnoverAmount(shYuan)} + 深 ${formatTurnoverAmount(szYuan)} = ${totalText}`;
    let tooltip = baseLine;
    if (hasComparison && isIntraday) {
        const prevDateLabel = formatCompactMD(history.prevDate);
        const minuteLabel = formatHHMM(compareMinute);
        tooltip = `${baseLine}\n昨日(${prevDateLabel})同期(${minuteLabel}): ${formatTurnoverAmount(prevRefYuan)} (${diffText} / ${diffPctText})\n昨日全天: ${formatTurnoverAmount(prevFullDayYuan)} · 预计全天约 ${formatTurnoverAmount(estimatedFullDayYuan)}`;
    } else if (hasComparison) {
        const prevDateLabel = formatCompactMD(history.prevDate);
        const refDayText = compareLabel === '较昨' ? '昨日' : '上日';
        tooltip = `${baseLine}\n${refDayText}(${prevDateLabel})全天: ${formatTurnoverAmount(prevRefYuan)} (${diffText} / ${diffPctText})`;
    } else if (isAuctionProtection) {
        tooltip = `${baseLine}\n开盘集合竞价阶段，连续竞价开盘后对比昨日同期`;
    }

    return {
        shYuan,
        szYuan,
        totalYuan,
        totalText,
        hasComparison,
        isIntraday,
        compareLabel,
        compareMinute,
        prevRefYuan,
        prevFullDayYuan,
        diffYuan,
        diffPct,
        estimatedFullDayYuan,
        diffText,
        diffPctText,
        tooltip
    };
}

// ===== Vue App =====
if (typeof document !== 'undefined' && document.getElementById) {
    const ssrSnapshotEl = document.getElementById('zh-ssr-snapshot');
    const workspaceTplEl = document.getElementById('zh-workspace-template');
    const tplHtml = workspaceTplEl
        ? workspaceTplEl.innerHTML
        : (typeof window !== 'undefined' && typeof window.__ZH_WORKSPACE_TEMPLATE__ === 'string'
            ? window.__ZH_WORKSPACE_TEMPLATE__
            : '');
    if (ssrSnapshotEl && tplHtml) {
        const isFundRoute = typeof window !== 'undefined' && /\/zh\/fund\/\d{6}\.html$/.test(String(window.location?.pathname || ''));
        if (isFundRoute && typeof ssrSnapshotEl.insertAdjacentHTML === 'function') {
            ssrSnapshotEl.insertAdjacentHTML('beforebegin', tplHtml);
            if (ssrSnapshotEl.classList) ssrSnapshotEl.classList.add('is-fund-dossier-live');
        } else {
            ssrSnapshotEl.outerHTML = tplHtml;
        }
    }
}
function resolveRouteFundCode() {
    try {
        if (typeof window === 'undefined' || !window.location) return '';
        const pm = String(window.location.pathname || '').match(/\/zh\/fund\/(\d{6})\.html$/);
        if (pm) return pm[1];
        const up = new URLSearchParams(window.location.search || '');
        const cp = up.get('code');
        return cp && /^\d{6}$/.test(cp) ? cp : '';
    } catch { return ''; }
}

const { createApp, ref, reactive, computed, watch, nextTick, onMounted, onBeforeUnmount } = Vue;

createApp({
    setup() {
        const initialRouteCode = resolveRouteFundCode();
        const initialHoldings = loadHoldings();
        const holdings = ref(initialHoldings);
        watch(() => holdings.value.length, (len) => {
            try {
                if (typeof document !== 'undefined' && document.documentElement?.classList) {
                    document.documentElement.classList.toggle('zh-has-holdings', len > 0);
                }
            } catch {}
        }, { immediate: true });
        const demoMode = ref(false);
        const fundEstimates = reactive({});
        const realtimeFundEstimates = reactive({});
        const officialFundNAVs = reactive({});
        const boardEstimates = reactive({});
        const realtimeCandidatePool = reactive({});
        const hotBoard = ref([]);
        const hotBoardUpdatedAt = ref(null);
        const hotBoardError = ref('');
        const hotBoardInitialLoading = ref(true);
        const hotBoardDataSource = ref('loading');
        const snapshotLatestDate = ref('');
        const isMarketUpdating = ref(false);
        const isMarketInitialFetching = ref(false);
        const hotBoardSyncProgress = reactive({ done: 0, total: 60, refining: false });
        const hotBoardExpanded = ref(false);
        const hotBoardStats = computed(() => {
            const rows = hotBoard.value.filter(row => row.hasData);
            if (!rows.length) return null;
            return {
                up: rows.filter(row => row.percent > 0).length,
                down: rows.filter(row => row.percent < 0).length,
                avg: rows.reduce((sum, row) => sum + row.percent, 0) / rows.length,
                max: Math.max(1, ...rows.map(row => Math.abs(row.percent)))
            };
        });
        const indexQuotes = ref(INDEX_DEFINITIONS.map(item => ({ ...item, price: 0, changePercent: 0, turnoverYuan: null, hasData: false })));
        const indexUpdatedAt = ref(null);
        const indexError = ref('');
        const indexCacheBanner = ref('');
        const marketTurnoverHistory = ref(loadMarketTurnoverHistoryCache());
        let marketTurnoverLastAttemptAt = 0;
        let marketTurnoverInFlight = null;
        const marketTurnover = computed(() =>
            computeMarketTurnoverSummary(indexQuotes.value, marketTurnoverHistory.value, currentTime.value)
        );
        async function ensureMarketTurnoverHistory(force = false) {
            const nowMs = fundNow();
            if (!force && !shouldRefreshMarketTurnoverHistory(marketTurnoverHistory.value, nowMs, marketTurnoverLastAttemptAt)) {
                return marketTurnoverHistory.value;
            }
            if (marketTurnoverInFlight) return marketTurnoverInFlight;
            marketTurnoverLastAttemptAt = nowMs;
            marketTurnoverInFlight = fetchMarketTurnoverHistory(nowMs)
                .then(hist => {
                    if (hist) marketTurnoverHistory.value = hist;
                    return hist;
                })
                .catch(err => {
                    console.warn('两市历史成交量能获取失败:', err);
                    return marketTurnoverHistory.value;
                })
                .finally(() => {
                    marketTurnoverInFlight = null;
                });
            return marketTurnoverInFlight;
        }
        const history = ref(loadHistory());
        const clearedPositions = ref(loadClearedPositions());
        const clearedModalOpen = ref(false);
        const removeModalOpen = ref(false);
        const removeTarget = reactive({
            index: -1,
            code: '',
            name: '',
            costAmount: 0,
            estimatedProfit: 0,
            realizedProfitInput: ''
        });
        const formOpen = ref(false);
        const editingIndex = ref(-1);
        const codeInput = ref(null);
        const costInput = ref(null);
        const isUpdating = ref(false);
        const lastUpdated = ref(null);
        const displayUpdatedAt = ref(null);
        const serverTimeSynced = ref(isServerTimeSynced());
        const dataStatus = ref('');
        const currentTime = ref(new Date(fundNow()));
        const isTradingTime = ref(false);
        let lastUpdatedFromServer = false;
        let displayUpdatedFromServer = false;
        const toasts = ref([]);
        const workspace = createFundWorkspace(holdings, history, showToast, currentTime, isTradingTime, initialRouteCode, clearedPositions);
        watch(() => workspace.detailCode.value, (code) => {
            try {
                if (typeof document !== 'undefined' && document.documentElement?.classList) {
                    document.documentElement.classList.toggle('zh-fund-route', Boolean(code));
                }
            } catch {}
        }, { immediate: true });

        // P1 状态：本机 OCR 导入 · 收盘日报卡 · 20:30 净值揭晓对账
        const p1 = typeof FundP1 !== 'undefined' ? FundP1 : null;
        const ocrImportOpen = ref(false);
        const ocrInputTab = ref('screenshot');
        const ocrDragOver = ref(false);
        const ocrBusy = ref(false);
        const ocrProgress = ref(0);
        const ocrProgressLabel = ref('');
        const ocrError = ref('');
        const ocrPasteText = ref('');
        const ocrAmountMode = ref('value');
        const ocrOverwriteExisting = ref(false);
        const ocrRows = ref([]);
        const ocrImporting = ref(false);
        const ocrFileInput = ref(null);
        const ocrPostImportBanner = ref(null);
        const fundNameIndexPairs = ref([]);
        let fundNameIndexPromise = null;

        const eveningRevealExpanded = ref(false);
        let autoExpandedEveningOnce = false;
        const summaryMode = ref('today');

        // ===== P0-2 轻量核心埋点（严格仅 6 个事件、5 个非敏感字段，绝不采集金额/份额/成本） =====
        const ALLOWED_TRACK_EVENTS = new Set([
            'fund_search',
            'holding_add',
            'penetration_run',
            'reconcile_view',
            'push_subscribe',
            'share_click'
        ]);
        const recentTrackedEvents = [];
        let lastPenetrationTrackAt = 0;

        function formatBeijingIso(ms) {
            const bj = new Date((Number.isFinite(ms) ? ms : Date.now()) + 8 * 3600 * 1000);
            const pad2 = n => String(n).padStart(2, '0');
            return `${bj.getUTCFullYear()}-${pad2(bj.getUTCMonth() + 1)}-${pad2(bj.getUTCDate())}T${pad2(bj.getUTCHours())}:${pad2(bj.getUTCMinutes())}:${pad2(bj.getUTCSeconds())}+08:00`;
        }

        function resolveCleanTrackPage(customPage) {
            const raw = String(customPage || (typeof window !== 'undefined' && window.location?.pathname) || '/zh/').trim();
            const noQuery = raw.split('?')[0].split('#')[0] || '/zh/';
            return noQuery.startsWith('/') ? noQuery.slice(0, 80) : `/${noQuery.slice(0, 79)}`;
        }

        function trackEvent(eventName, opts = {}) {
            const ev = String(eventName || '').trim();
            if (!ALLOWED_TRACK_EVENTS.has(ev)) return null;
            const rawCode = String(opts.code || '').trim();
            const payload = {
                event: ev,
                ts: formatBeijingIso(fundNow()),
                page: resolveCleanTrackPage(opts.page),
                code: /^\d{6}$/.test(rawCode) ? rawCode : '',
                isDemo: Boolean(opts.isDemo !== undefined ? opts.isDemo : demoMode.value)
            };
            recentTrackedEvents.push(payload);
            if (recentTrackedEvents.length > 50) recentTrackedEvents.shift();
            try {
                const body = JSON.stringify(payload);
                if (opts.beacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && typeof Blob !== 'undefined') {
                    navigator.sendBeacon('/api/event', new Blob([body], { type: 'application/json' }));
                } else if (typeof fetch === 'function') {
                    Promise.resolve(fetch('/api/event', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body,
                        keepalive: true
                    })).catch(() => {});
                }
            } catch {}
            return payload;
        }

        function trackPenetrationOnce(primaryCode = '') {
            const nowMs = Date.now();
            if (nowMs - lastPenetrationTrackAt < 600) return;
            lastPenetrationTrackAt = nowMs;
            trackEvent('penetration_run', { code: primaryCode || overlapItems.value[0]?.code || '' });
        }

        function recordPushSubscribe(code = '') {
            return trackEvent('push_subscribe', { code });
        }

        // ===== P1-3 可选端到端加密同步码（默认关闭，非账号系统） =====
        const syncModalOpen = ref(false);
        const syncBusy = ref(false);
        const syncError = ref('');
        const syncCodeValue = ref('');
        const syncExpiresAt = ref('');
        const syncRestoreInput = ref('');
        const syncQrSvg = computed(() => {
            if (!syncCodeValue.value) return '';
            return renderQrCodeSvg(`https://113688.xyz/zh/#sync=${syncCodeValue.value}`, 136);
        });

        function openSyncModal(prefillCode = '') {
            syncError.value = '';
            if (!syncCodeValue.value) {
                try {
                    const saved = JSON.parse(localStorage.getItem(SYNC_LAST_CODE_KEY) || 'null');
                    if (saved && saved.code) {
                        syncCodeValue.value = saved.code;
                        syncExpiresAt.value = saved.expiresAt || '';
                    }
                } catch {}
            }
            if (prefillCode) syncRestoreInput.value = prefillCode;
            syncModalOpen.value = true;
        }

        function closeSyncModal() {
            syncModalOpen.value = false;
            syncError.value = '';
        }

        async function generateEncryptedSyncCode() {
            if (syncBusy.value || demoMode.value || holdings.value.length === 0) return;
            syncBusy.value = true;
            syncError.value = '';
            try {
                if (typeof crypto === 'undefined' || !crypto.subtle) {
                    throw new Error('当前浏览器环境不支持 Web Crypto 端到端加密（需 HTTPS）');
                }
                const payload = {
                    v: 1,
                    exportedAt: new Date(fundNow()).toISOString(),
                    holdings: holdings.value.map(h => ({
                        code: h.code,
                        name: h.name || '',
                        shares: safeNum(h.shares),
                        costPrice: safeNum(h.costPrice),
                        costAmount: safeNum(h.costAmount),
                        group: h.group || '',
                        inputMode: h.inputMode || 'amount',
                        baselineNAV: h.baselineNAV || 0,
                        baselineProfit: h.baselineProfit ?? 0,
                        baselineAt: h.baselineAt || ''
                    })),
                    groups: Array.isArray(workspace.groups.value) ? workspace.groups.value.slice() : [],
                    clearedPositions: Array.isArray(clearedPositions.value) ? clearedPositions.value.slice() : []
                };
                const enc = await encryptSyncPayload(payload);
                const res = await fetch('/api/sync', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        id: enc.id,
                        iv: enc.iv,
                        ciphertext: enc.ciphertext,
                        deleteTokenHash: enc.deleteTokenHash
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.ok) throw new Error(data.error || '同步密文保存失败，请重试');
                syncCodeValue.value = enc.code;
                syncExpiresAt.value = data.expiresAt || '';
                try {
                    localStorage.setItem(SYNC_LAST_CODE_KEY, JSON.stringify({ code: enc.code, expiresAt: syncExpiresAt.value }));
                } catch {}
                markBackupOrSyncDone();
                showToast('加密同步码已生成（仅本机持有密钥，30 天有效）', 'success');
            } catch (err) {
                syncError.value = err?.message || '生成同步码失败';
            } finally {
                syncBusy.value = false;
            }
        }

        async function restoreFromSyncCode() {
            if (syncBusy.value) return;
            const parsed = parseSyncCodeString(syncRestoreInput.value);
            if (!parsed) {
                syncError.value = '同步码格式无效，应类似 HV1-16位编号-密钥';
                return;
            }
            syncBusy.value = true;
            syncError.value = '';
            try {
                const res = await fetch(`/api/sync/${parsed.id}`, { cache: 'no-store' });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.ok) throw new Error('同步码不存在、已过期或已被删除');
                const plain = await decryptSyncPayload(parsed.keyB64, data.iv, data.ciphertext);
                if (!plain || !Array.isArray(plain.holdings) || plain.holdings.length === 0) {
                    throw new Error('解密后的持仓数据为空');
                }
                const restored = plain.holdings.map(normalizeHoldingRecord).filter(h => /^\d{6}$/.test(h.code));
                if (!restored.length) throw new Error('未识别到有效基金记录');
                demoMode.value = false;
                holdings.value = restored;
                saveHoldings(restored);
                if (Array.isArray(plain.groups) && plain.groups.length && workspace.groups) {
                    const mergedGroups = [...new Set([...(workspace.groups.value || []), ...plain.groups])];
                    workspace.groups.value = mergedGroups;
                }
                if (Array.isArray(plain.clearedPositions)) {
                    const restoredCleared = plain.clearedPositions
                        .map((item, idx) => normalizeClearedPositionRecord(item, idx))
                        .filter(Boolean)
                        .slice(0, 200);
                    clearedPositions.value = restoredCleared;
                    saveClearedPositions(restoredCleared);
                }
                syncRestoreInput.value = '';
                syncModalOpen.value = false;
                showToast(`已端到端解密并恢复 ${restored.length} 只持仓到本机`, 'success');
                refreshAll(true, true);
            } catch (err) {
                syncError.value = err?.message || '解密失败，请核对同步码是否完整';
            } finally {
                syncBusy.value = false;
            }
        }

        async function deleteEncryptedSyncCode(rawOverride = '') {
            if (syncBusy.value) return;
            const parsed = parseSyncCodeString(rawOverride || syncCodeValue.value);
            if (!parsed) {
                syncError.value = '请先提供有效的同步码再删除';
                return;
            }
            syncBusy.value = true;
            syncError.value = '';
            try {
                const delHash = await computeSyncDeleteTokenHash(syncB64UrlToBytes(parsed.keyB64));
                const res = await fetch(`/api/sync/${parsed.id}`, {
                    method: 'DELETE',
                    headers: { 'X-Sync-Delete-Token': delHash }
                });
                if (!res.ok && res.status !== 404) {
                    const data = await res.json().catch(() => ({}));
                    throw new Error(data.error || '删除失败');
                }
                if (!rawOverride || parsed.code === syncCodeValue.value) {
                    syncCodeValue.value = '';
                    syncExpiresAt.value = '';
                    try { localStorage.removeItem(SYNC_LAST_CODE_KEY); } catch {}
                }
                if (rawOverride) syncRestoreInput.value = '';
                showToast('已从服务器物理删除该同步码密文', 'success');
            } catch (err) {
                syncError.value = err?.message || '删除云端密文失败';
            } finally {
                syncBusy.value = false;
            }
        }

        async function copySyncCode() {
            if (!syncCodeValue.value) return;
            try {
                await navigator.clipboard.writeText(syncCodeValue.value);
                showToast('同步码已复制', 'success');
            } catch {
                showToast('请手动选中同步码复制', 'info');
            }
        }

        async function copySyncLink() {
            if (!syncCodeValue.value) return;
            try {
                await navigator.clipboard.writeText(`https://113688.xyz/zh/#sync=${syncCodeValue.value}`);
                showToast('加密换机链接已复制（密钥位于 # 片段，不经过服务器日志）', 'success');
            } catch {
                showToast('复制失败，请手动复制同步码', 'info');
            }
        }

        // ===== P1-2 PWA 桌面安装引导（仅第 2 次访问或刚录完持仓出现一次，被拒后 30 天内不弹） =====
        const pwaPromptVisible = ref(false);
        const pwaPromptMode = ref('native'); // 'native' | 'ios'
        let pwaDeferredPrompt = null;
        let pwaShownThisSession = false;
        let pwaVisitCount = 0;

        function isPwaStandalone() {
            try {
                if (typeof window === 'undefined') return false;
                if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true;
                if (typeof navigator !== 'undefined' && navigator.standalone === true) return true;
                return localStorage.getItem(PWA_INSTALLED_KEY) === '1';
            } catch { return false; }
        }

        function isIosSafariBrowser() {
            try {
                if (typeof navigator === 'undefined') return false;
                const ua = navigator.userAgent || '';
                return /iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
            } catch { return false; }
        }

        function readPwaDismissedUntil() {
            try { return Number(localStorage.getItem(PWA_DISMISSED_UNTIL_KEY) || '0') || 0; } catch { return 0; }
        }

        function maybeShowPwaPrompt(trigger = 'visit') {
            if (pwaShownThisSession) return false;
            const hasNative = Boolean(pwaDeferredPrompt);
            const hasIos = !hasNative && isIosSafariBrowser();
            const eligible = evaluatePwaPromptEligibility({
                visitCount: pwaVisitCount,
                trigger,
                nowMs: fundNow(),
                dismissedUntilMs: readPwaDismissedUntil(),
                isInstalled: isPwaStandalone(),
                canPrompt: hasNative || hasIos
            });
            if (!eligible) return false;
            pwaPromptMode.value = hasNative ? 'native' : 'ios';
            pwaPromptVisible.value = true;
            pwaShownThisSession = true;
            return true;
        }

        function dismissPwaPrompt() {
            pwaPromptVisible.value = false;
            try {
                localStorage.setItem(PWA_DISMISSED_UNTIL_KEY, String(fundNow() + PWA_DISMISS_COOLDOWN_MS));
            } catch {}
        }

        async function triggerPwaInstall() {
            if (!pwaDeferredPrompt) {
                dismissPwaPrompt();
                return;
            }
            const promptEvent = pwaDeferredPrompt;
            pwaDeferredPrompt = null;
            try {
                await promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                if (choice && choice.outcome === 'accepted') {
                    pwaPromptVisible.value = false;
                    try { localStorage.setItem(PWA_INSTALLED_KEY, '1'); } catch {}
                    showToast('已添加到桌面，可随时全屏打开持仓视界', 'success');
                } else {
                    dismissPwaPrompt();
                }
            } catch {
                dismissPwaPrompt();
            }
        }

        function handleBeforeInstallPrompt(e) {
            if (e && typeof e.preventDefault === 'function') e.preventDefault();
            pwaDeferredPrompt = e;
            maybeShowPwaPrompt('visit');
        }

        function handleAppInstalled() {
            pwaPromptVisible.value = false;
            pwaDeferredPrompt = null;
            try { localStorage.setItem(PWA_INSTALLED_KEY, '1'); } catch {}
        }

        // ===== P1-1 Web Push 双触点订阅（交易日 14:30 / 20:45 · 仅传代码不传金额） =====
        const pushSupported = ref(typeof window !== 'undefined' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window);
        const pushSubscribed = ref(false);
        const pushBusy = ref(false);
        let swRegistrationPromise = null;

        function urlBase64ToUint8Array(base64String) {
            const pad = '='.repeat((4 - (base64String.length % 4)) % 4);
            const b64 = (base64String + pad).replace(/-/g, '+').replace(/_/g, '/');
            const raw = atob(b64);
            const out = new Uint8Array(raw.length);
            for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
            return out;
        }

        async function ensureServiceWorkerRegistered() {
            if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
            if (!swRegistrationPromise) {
                swRegistrationPromise = navigator.serviceWorker.register('/zh/sw.js', { scope: '/zh/' }).catch(() => null);
            }
            return swRegistrationPromise;
        }

        async function syncPushSubscriptionCodes() {
            if (!pushSubscribed.value || demoMode.value) return;
            try {
                const reg = await ensureServiceWorkerRegistered();
                const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
                if (!sub) { pushSubscribed.value = false; return; }
                const codes = holdings.value.map(h => h.code).filter(c => /^\d{6}$/.test(c));
                await fetch('/api/push/subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ subscription: sub.toJSON(), hasHoldings: codes.length > 0, codes })
                }).catch(() => {});
            } catch {}
        }

        async function togglePushSubscription() {
            if (pushBusy.value) return;
            if (!pushSupported.value) {
                showToast('当前浏览器暂不支持 Web Push，可先添加到桌面主屏幕后再试', 'info');
                return;
            }
            if (demoMode.value || holdings.value.length === 0) {
                showToast('请先录入真实持仓后再开启交易日提醒', 'info');
                return;
            }
            pushBusy.value = true;
            try {
                const reg = await ensureServiceWorkerRegistered();
                if (!reg || !reg.pushManager) throw new Error('Service Worker 未就绪');
                const existing = await reg.pushManager.getSubscription();
                if (pushSubscribed.value && existing) {
                    const ep = existing.endpoint;
                    await existing.unsubscribe();
                    await fetch('/api/push/unsubscribe', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ endpoint: ep })
                    }).catch(() => {});
                    pushSubscribed.value = false;
                    showToast('已关闭交易日 14:30 / 20:45 提醒', 'info');
                    return;
                }
                if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
                    showToast('浏览器已拦截通知权限，请在地址栏站点设置中允许通知', 'error');
                    return;
                }
                const perm = typeof Notification !== 'undefined' ? await Notification.requestPermission() : 'granted';
                if (perm !== 'granted') {
                    showToast('未授予通知权限，已取消开启', 'info');
                    return;
                }
                const keyRes = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
                const keyData = await keyRes.json();
                if (!keyRes.ok || !keyData?.publicKey) throw new Error('暂无法获取推送公钥');
                const sub = existing || await reg.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: urlBase64ToUint8Array(keyData.publicKey)
                });
                const codes = holdings.value.map(h => h.code).filter(c => /^\d{6}$/.test(c));
                const subRes = await fetch('/api/push/subscribe', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ subscription: sub.toJSON(), hasHoldings: codes.length > 0, codes })
                });
                if (!subRes.ok) throw new Error('订阅保存失败');
                pushSubscribed.value = true;
                recordPushSubscribe(codes[0] || '');
                showToast('已开启交易日 14:30 与 20:45 提醒（仅含涨跌/偏差%，不含金额）', 'success');
            } catch (err) {
                showToast(err?.message || '开启提醒失败，请稍后重试', 'error');
            } finally {
                pushBusy.value = false;
            }
        }
        const TABLE_DENSITY_KEY = 'jijin_table_density_v1';
        let initTableDensity = 'compact';
        try {
            const savedDensity = localStorage.getItem(TABLE_DENSITY_KEY);
            if (savedDensity === 'compact' || savedDensity === 'comfortable') initTableDensity = savedDensity;
        } catch {}
        const tableDensity = ref(initTableDensity);
        function setTableDensity(mode) {
            if (mode !== 'compact' && mode !== 'comfortable') return;
            tableDensity.value = mode;
            try { localStorage.setItem(TABLE_DENSITY_KEY, mode); } catch {}
        }
        function shortFundName(name) {
            const raw = String(name || '').trim();
            if (!raw) return '未知基金';
            let s = raw
                .replace(/\(QDII(?:-FOF)?\)/gi, '')
                .replace(/（QDII(?:-[A-Z]+)?）/gi, '')
                .replace(/\(LOF\)/gi, '')
                .replace(/（LOF）/gi, '')
                .replace(/人民币/g, '');
            const shareMatch = s.match(/([A-HXYI])$/i);
            const share = shareMatch ? shareMatch[1].toUpperCase() : '';
            if (share) s = s.slice(0, -1);
            s = s
                .replace(/发起式?/g, '')
                .replace(/灵活配置/g, '')
                .replace(/(?:混合型|股票型|债券型|指数型|混合|股票|型)$/g, '')
                .replace(/发起式?$/g, '')
                .trim();
            if (s.length >= 8) {
                s = s
                    .replace(/主题/g, '')
                    .replace(/智选/g, '')
                    .replace(/勘探及生产/g, '')
                    .replace(/行业/g, '');
            }
            if (s.length > 10) {
                s = s
                    .replace(/精选|优选|优势/g, '')
                    .replace(/纳斯达克/g, '纳指')
                    .replace(/指数增强/g, '指增')
                    .replace(/成份/g, '')
                    .replace(/指数/g, '')
                    .replace(/联接/g, '')
                    .replace(/中证|国证|上证/g, '');
            }
            return (s || raw) + share;
        }
        const reportCardOpen = ref(false);
        const reportCardTab = ref('closing');
        const reportCardTheme = ref('dark');
        const reportCardHideAmounts = ref(true);
        const singleFundCardCode = ref('');
        const reportCanvas = ref(null);
        const reportOverlapLoading = ref(false);

        // P2 状态：回撤静坐室 & 定投 108 挑战
        const p2 = typeof FundP2 !== 'undefined' ? FundP2 : null;
        const zenProfile = ref(p2 ? p2.loadZenProfile() : { sid: 'zen_local', alias: '静坐行者', avatar: 0, resistedCount: 0, totalSessions: 0 });
        const meditationOpen = ref(false);
        const meditationRoomCode = ref('all');
        const meditationSecondsLeft = ref(60);
        const meditationRunning = ref(false);
        const meditationCompleted = ref(false);
        const meditationSoundEnabled = ref(true);
        const meditationPresence = reactive({ roomLiveCount: 1, totalLiveCount: 1, todayCompleted: 0, totalCompleted: 0, sitters: [] });
        const meditationDrawdownMap = reactive({});
        const meditationQuotes = reactive({});
        let meditationBreathTimer = null;
        let meditationHeartbeatTimer = null;

        const dca108State = ref(p2 ? p2.loadDca108State() : { defaultAmount: 500, defaultFundCode: '', defaultFundName: '', soundEnabled: true, records: [] });
        const dca108Form = reactive({
            amount: dca108State.value.defaultAmount || 500,
            fundCode: dca108State.value.defaultFundCode || '',
            mood: p2 ? p2.DCA108_MOODS[0] : '按计划执行'
        });
        const dca108BackfillCount = ref('12');
        const dca108BackfillAmount = ref('500');

        // 公开工具站扩展状态
        const quickSearchInput = ref('');
        const publicFundNames = reactive({});

        const HOT_FUNDS_CATALOG = [
            { code: '005827', name: '易方达蓝筹精选混合', category: '主动偏股', categories: ['主动偏股'], themes: ['消费白酒', '港股互联网'], shareClass: '' },
            { code: '012348', name: '天弘恒生科技ETF联接A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网', '科技芯片'], shareClass: 'A' },
            { code: '000961', name: '天弘沪深300ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '002611', name: '博时黄金ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['黄金贵金属'], shareClass: 'C' },
            { code: '018125', name: '永赢先进制造智选混合发起C', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造'], shareClass: 'C' },
            { code: '161725', name: '招商中证白酒指数(LOF)A', category: '指数基金', categories: ['指数基金'], themes: ['消费白酒'], shareClass: 'A' },
            { code: '001875', name: '前海开源沪港深优势精选混合A', category: '港股/跨境', categories: ['港股/跨境', '主动偏股'], themes: ['港股互联网', '黄金贵金属'], shareClass: 'A' },
            { code: '320007', name: '诺安成长混合A', category: '主动偏股', categories: ['主动偏股'], themes: ['科技芯片'], shareClass: 'A' },
            { code: '001594', name: '天弘中证银行ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['金融红利'], shareClass: 'A' },
            { code: '011452', name: '华泰柏瑞质量成长C', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造', '科技芯片'], shareClass: 'C' },
            { code: '003095', name: '中欧医疗健康混合A', category: '主动偏股', categories: ['主动偏股'], themes: ['医药医疗'], shareClass: 'A' },
            { code: '008888', name: '华夏国证半导体芯片ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '012414', name: '招商中证白酒指数(LOF)C', category: '指数基金', categories: ['指数基金'], themes: ['消费白酒'], shareClass: 'C' },
            { code: '017519', name: '汇添富北证50成份指数A', category: '指数基金', categories: ['指数基金'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '000248', name: '汇添富中证主要消费ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['消费白酒'], shareClass: 'A' },
            { code: '001618', name: '天弘中证电子ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '110011', name: '易方达优质精选混合(QDII)', category: '港股/跨境', categories: ['港股/跨境', '主动偏股'], themes: ['消费白酒', '港股互联网'], shareClass: '' },
            { code: '001630', name: '天弘中证计算机ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '025491', name: '平安中证卫星产业ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['高端制造', '科技芯片'], shareClass: 'C' },
            { code: '001180', name: '广发医药卫生联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['医药医疗'], shareClass: 'A' },
            { code: '001156', name: '申万菱信新能源汽车主题灵活配置混合A', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造'], shareClass: 'A' },
            { code: '014193', name: '汇添富中证芯片产业指数增强发起式A', category: '指数基金', categories: ['指数基金'], themes: ['科技芯片'], shareClass: 'A' },
            { code: '013841', name: '银华集成电路混合C', category: '主动偏股', categories: ['主动偏股'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '161121', name: '易方达中证银行ETF联接(LOF)A', category: 'ETF联接', categories: ['ETF联接', '指数基金'], themes: ['金融红利'], shareClass: 'A' },
            { code: '018853', name: '博时标普石油天然气勘探及生产精选行业指数发起(QDII)C人民币', category: '港股/跨境', categories: ['港股/跨境', '指数基金'], themes: ['美股海外'], shareClass: 'C' },
            { code: '029389', name: '中银添利债券发起Y', category: '债券固收', categories: ['债券固收'], themes: ['债券固收'], shareClass: '' },
            { code: '110020', name: '易方达沪深300ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '005918', name: '天弘沪深300ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'C' },
            { code: '160706', name: '嘉实沪深300ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '000311', name: '景顺长城沪深300指数增强A', category: '指数基金', categories: ['指数基金'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '161017', name: '富国中证500指数增强(LOF)A', category: '指数基金', categories: ['指数基金'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '110026', name: '易方达创业板ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数', '高端制造'], shareClass: 'A' },
            { code: '004744', name: '易方达创业板ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数', '高端制造'], shareClass: 'C' },
            { code: '011608', name: '易方达上证科创50联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数', '科技芯片'], shareClass: 'A' },
            { code: '011609', name: '易方达上证科创50联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数', '科技芯片'], shareClass: 'C' },
            { code: '022430', name: '华夏中证A500ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['宽基指数'], shareClass: 'A' },
            { code: '007467', name: '华泰柏瑞中证红利低波ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['金融红利'], shareClass: 'C' },
            { code: '270042', name: '广发纳斯达克100ETF联接人民币(QDII)A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['美股海外', '科技芯片'], shareClass: 'A' },
            { code: '006479', name: '广发纳斯达克100ETF联接人民币(QDII)C', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['美股海外', '科技芯片'], shareClass: 'C' },
            { code: '050025', name: '博时标普500ETF联接A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['美股海外', '宽基指数'], shareClass: 'A' },
            { code: '017436', name: '华宝纳斯达克精选股票发起式(QDII)A', category: '港股/跨境', categories: ['港股/跨境', '主动偏股'], themes: ['美股海外', '科技芯片'], shareClass: 'A' },
            { code: '017091', name: '景顺长城纳斯达克科技ETF联接(QDII)A人民币', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['美股海外', '科技芯片'], shareClass: 'A' },
            { code: '164906', name: '交银中证海外中国互联网指数(LOF)A', category: '指数基金', categories: ['指数基金', '港股/跨境'], themes: ['港股互联网'], shareClass: 'A' },
            { code: '006327', name: '易方达中证海外互联网50ETF联接(QDII)A', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网'], shareClass: 'A' },
            { code: '012349', name: '天弘恒生科技ETF联接C', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网', '科技芯片'], shareClass: 'C' },
            { code: '013403', name: '华夏恒生科技ETF发起式联接(QDII)C', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['港股互联网', '科技芯片'], shareClass: 'C' },
            { code: '000216', name: '华安黄金ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['黄金贵金属'], shareClass: 'A' },
            { code: '000217', name: '华安黄金ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['黄金贵金属'], shareClass: 'C' },
            { code: '004253', name: '国泰黄金ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['黄金贵金属'], shareClass: 'C' },
            { code: '001595', name: '天弘中证银行ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['金融红利'], shareClass: 'C' },
            { code: '007301', name: '国联安中证半导体ETF联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '019455', name: '华泰柏瑞中韩半导体ETF发起式联接(QDII)C', category: 'ETF联接', categories: ['ETF联接', '港股/跨境'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '018124', name: '永赢先进制造智选混合发起A', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造'], shareClass: 'A' },
            { code: '014880', name: '天弘中证机器人ETF发起联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['高端制造', '科技芯片'], shareClass: 'A' },
            { code: '012769', name: '华夏中证动漫游戏ETF发起式联接C', category: 'ETF联接', categories: ['ETF联接'], themes: ['科技芯片'], shareClass: 'C' },
            { code: '012831', name: '南方中证新能源ETF联接A', category: 'ETF联接', categories: ['ETF联接'], themes: ['高端制造'], shareClass: 'A' },
            { code: '003096', name: '中欧医疗健康混合C', category: '主动偏股', categories: ['主动偏股'], themes: ['医药医疗'], shareClass: 'C' },
            { code: '161726', name: '招商国证生物医药指数(LOF)A', category: '指数基金', categories: ['指数基金'], themes: ['医药医疗'], shareClass: 'A' },
            { code: '012417', name: '招商国证生物医药指数(LOF)C', category: '指数基金', categories: ['指数基金'], themes: ['医药医疗'], shareClass: 'C' },
            { code: '163406', name: '兴全合润混合A', category: '主动偏股', categories: ['主动偏股'], themes: ['高端制造', '消费白酒'], shareClass: 'A' }
        ];
        const hotFundsList = ref(HOT_FUNDS_CATALOG);

        const SCREENER_CATEGORIES = ['全部', 'ETF联接', '指数基金', '主动偏股', '港股/跨境', '债券固收'];
        const SCREENER_THEMES = ['全部', '科技芯片', '消费白酒', '医药医疗', '港股互联网', '美股海外', '宽基指数', '高端制造', '黄金贵金属', '金融红利', '债券固收'];
        const SCREENER_SHARES = [
            { value: '全部', label: '全部份额' },
            { value: 'A', label: 'A类' },
            { value: 'C', label: 'C类' }
        ];
        const screenerCategory = ref('全部');
        const screenerTheme = ref('全部');
        const screenerShareClass = ref('全部');
        const screenerKeyword = ref('');
        const screenerSort = ref('gainDesc');
        const screenerFiltersOpen = ref(false);
        const selectedBoardShareClass = reactive({});
        const overlapExpanded = ref(false);
        const activeWorkspaceTab = ref('portfolio');
        const HASH_TAB_MAP = {
            '#my-holdings': 'portfolio',
            '#calm-room': 'portfolio',
            '#dca-108': 'portfolio',
            '#fund-screener': 'board',
            '#fund-overlap': 'overlap'
        };
        function switchWorkspaceTab(tab, updateHash = false) {
            if (!['portfolio', 'board', 'overlap'].includes(tab)) return;
            const prevTab = activeWorkspaceTab.value;
            activeWorkspaceTab.value = tab;
            if (tab === 'overlap') {
                overlapExpanded.value = true;
                if (prevTab !== 'overlap' && overlapItems.value.length >= 2) {
                    trackPenetrationOnce(overlapItems.value[0]?.code || '');
                }
            }
            if (updateHash && typeof window !== 'undefined' && window.history?.replaceState) {
                const hash = tab === 'board' ? '#fund-screener' : (tab === 'overlap' ? '#fund-overlap' : '#my-holdings');
                try { window.history.replaceState(null, '', window.location.pathname + window.location.search + hash); } catch {}
            }
        }
        function syncTabFromHash() {
            try {
                const hash = typeof window !== 'undefined' ? window.location.hash : '';
                const mapped = HASH_TAB_MAP[hash];
                if (mapped) switchWorkspaceTab(mapped);
            } catch {}
        }
        function closeClosestDetails(event) {
            const details = event?.currentTarget?.closest?.('details');
            if (details) details.open = false;
        }
        function handleGlobalDetailsClick(event) {
            if (typeof document === 'undefined' || !document.querySelectorAll) return;
            const target = event?.target;
            document.querySelectorAll('details.more-actions-menu[open]').forEach((el) => {
                if (!target || !el.contains(target)) el.open = false;
            });
        }
        const dca108Expanded = ref(false);
        const CALM_THRESHOLD_KEY = 'jijin_calm_threshold_v1';
        let initCalmThreshold = -1.5;
        try {
            const savedTh = Number(localStorage.getItem(CALM_THRESHOLD_KEY));
            if (Number.isFinite(savedTh) && savedTh <= -0.5 && savedTh >= -10) initCalmThreshold = savedTh;
        } catch {}
        const calmThresholdPct = ref(initCalmThreshold);
        function setCalmThreshold(val) {
            const num = Number(val);
            if (!Number.isFinite(num) || num > -0.5 || num < -10) return;
            calmThresholdPct.value = num;
            try { localStorage.setItem(CALM_THRESHOLD_KEY, String(num)); } catch {}
        }
        const activeScreenerFilterCount = computed(() =>
            (screenerCategory.value !== '全部' ? 1 : 0)
            + (screenerTheme.value !== '全部' ? 1 : 0)
            + (screenerShareClass.value !== '全部' ? 1 : 0)
        );
        const hasActiveScreenerFilters = computed(() =>
            screenerCategory.value !== '全部'
            || screenerTheme.value !== '全部'
            || screenerShareClass.value !== '全部'
            || Boolean(screenerKeyword.value.trim())
            || screenerSort.value !== 'gainDesc'
        );
        function resetScreenerFilters() {
            screenerCategory.value = '全部';
            screenerTheme.value = '全部';
            screenerShareClass.value = '全部';
            screenerKeyword.value = '';
            screenerSort.value = 'gainDesc';
        }
        const screenerRows = computed(() => {
            const byCode = new Map(hotBoard.value.map(row => [row.code, row]));
            return HOT_FUNDS_CATALOG.map(item => {
                const live = byCode.get(item.code);
                return live ? { ...item, ...live } : { ...item, hasData: false, percent: null, isOfficial: false, time: '' };
            });
        });
        const filteredHotBoard = computed(() => filterAndSortFundBoard(screenerRows.value, {
            category: screenerCategory.value,
            theme: screenerTheme.value,
            shareClass: screenerShareClass.value,
            keyword: screenerKeyword.value,
            sortBy: screenerSort.value
        }));
        const groupedHotBoard = computed(() => (
            typeof groupFundBoardByShareClass === 'function'
                ? groupFundBoardByShareClass(filteredHotBoard.value, selectedBoardShareClass, screenerShareClass.value)
                : filteredHotBoard.value
        ));
        const displayedHotBoard = computed(() => (
            hotBoardExpanded.value ? groupedHotBoard.value : groupedHotBoard.value.slice(0, 10)
        ));
        function selectBoardShareVariant(groupKey, shareClass) {
            if (!groupKey || !shareClass) return;
            selectedBoardShareClass[groupKey] = shareClass;
        }
        function formatBoardTime(row) {
            if (typeof formatBoardQuoteTimeLabel === 'function') {
                return formatBoardQuoteTimeLabel(row);
            }
            if (!row || !row.hasData) return '';
            return (row.isOfficial ? '净值 ' : '估值 ') + (row.time || '');
        }

        const OVERLAP_PRESETS = [
            { id: 'liquor', label: '白酒消费重叠体检', codes: ['005827', '161725', '110011'] },
            { id: 'tech', label: '科技芯片赛道体检', codes: ['320007', '014193', '013841'] },
            { id: 'balanced', label: '宽基+黄金+蓝筹均衡对照', codes: ['000961', '002611', '005827'] }
        ];
        const overlapItems = ref([]);
        const overlapCodeInput = ref('');
        const overlapLoading = ref(false);
        const overlapErrors = reactive({});
        const overlapStockQuotes = reactive({});

        function resolveFundName(code) {
            if (publicFundNames[code]) return publicFundNames[code];
            const est = fundEstimates[code];
            if (est && est.name) return est.name;
            const held = holdings.value.find(h => h.code === code);
            if (held && held.name) return held.name;
            const hot = HOT_FUNDS_CATALOG.find(h => h.code === code);
            return hot ? hot.name : `基金 ${code}`;
        }
        function isInOverlap(code) {
            return overlapItems.value.some(item => item.code === code);
        }
        const overlapReport = computed(() => {
            const enriched = overlapItems.value.map(item => {
                const est = fundEstimates[item.code] || boardEstimates[item.code] || null;
                const hb = hotBoard.value.find(row => row.code === item.code) || null;
                const disclosure = workspace.detailCache[item.code]?.disclosure || getCachedStructuralProfile(item.code)?.disclosure || null;
                const nav = est && est.gsz > 0 ? est.gsz : null;
                const percent = est && Number.isFinite(Number(est.gszzl))
                    ? Number(est.gszzl)
                    : (hb && hb.hasData ? hb.percent : null);
                return {
                    code: item.code,
                    name: (est && est.name) || item.name || resolveFundName(item.code),
                    amount: item.amount,
                    disclosure,
                    nav,
                    percent,
                    isEstimate: est ? est.source !== 'official' : (hb ? !hb.isOfficial : false),
                    time: est ? est.gztime : (hb ? hb.time : ''),
                    error: overlapErrors[item.code] || ''
                };
            });
            return analyzeFundOverlap(enriched);
        });
        const overlapVerdictClass = computed(() => {
            const lvl = overlapReport.value.summary.concentrationLevel;
            if (lvl === '高集中') return 'high';
            if (lvl === '中度集中') return 'medium';
            return 'low';
        });
        function formatOverlapLevel(level) {
            return ({ high: '高度重合', medium: '中度重合', low: '分散良好', limited: 'ETF联接待穿透' })[level] || '分散良好';
        }
        function overlapAmountValue(code) {
            const item = overlapItems.value.find(x => x.code === code);
            return item && item.amount !== '' && item.amount !== null && item.amount !== undefined ? item.amount : '';
        }
        function updateOverlapAmount(code, value) {
            const item = overlapItems.value.find(x => x.code === code);
            if (item) item.amount = value === '' ? '' : value;
        }
        function resetOverlapEqualWeights() {
            overlapItems.value = overlapItems.value.map(item => ({ ...item, amount: '' }));
        }
        function clearOverlapFunds() {
            overlapItems.value = [];
        }
        function removeOverlapFund(code) {
            overlapItems.value = overlapItems.value.filter(item => item.code !== code);
        }
        async function loadOverlapData(codes, force = false) {
            const targets = [...new Set((codes || []).filter(c => /^\d{6}$/.test(c)))];
            if (!targets.length) return;
            if (overlapItems.value.length >= 2) {
                trackPenetrationOnce(overlapItems.value[0]?.code || targets[0] || '');
            }
            overlapLoading.value = true;
            try {
                const posTasks = targets.map(async code => {
                    if (!workspace.detailCache[code]) workspace.detailCache[code] = {};
                    const state = workspace.detailCache[code];
                    if (!force && state.disclosure) {
                        overlapErrors[code] = '';
                        return;
                    }
                    if (!force) {
                        const cached = getCachedStructuralProfile(code);
                        if (cached && cached.disclosure) {
                            state.disclosure = cached.disclosure;
                            overlapErrors[code] = '';
                            return;
                        }
                    }
                    try {
                        const payload = await fetchFundMobileData('FundMNInverstPosition', code);
                        state.disclosure = normalizeFundHoldings(payload);
                        overlapErrors[code] = '';
                    } catch {
                        overlapErrors[code] = '季报重仓获取失败，可稍后刷新重试';
                    }
                });

                const needEstCodes = force
                    ? targets
                    : targets.filter(c => {
                        const cur = fundEstimates[c] || boardEstimates[c];
                        return !cur || !cur.gsz;
                    });
                const estTask = needEstCodes.length
                    ? Promise.allSettled([
                        fetchSinaEstimates(needEstCodes),
                        fetchOfficialEstimates(needEstCodes),
                        fetchSmartFundEstimates(needEstCodes, { baseEstimates: officialFundNAVs, marketOpen: isTradingTime.value, triggerCalibration: false })
                    ]).then(([sinaRes, offRes, smartRes]) => {
                        const sinaMap = sinaRes.status === 'fulfilled' ? sinaRes.value : {};
                        const offMap = offRes.status === 'fulfilled' ? offRes.value : {};
                        const smartMap = smartRes.status === 'fulfilled' ? smartRes.value : {};
                        needEstCodes.forEach(code => {
                            if (offMap[code]) cacheFundEstimate(code, offMap[code]);
                            if (sinaMap[code]) cacheFundEstimate(code, sinaMap[code]);
                            if (smartMap[code]) cacheFundEstimate(code, smartMap[code]);
                            const latest = fundEstimates[code];
                            if (latest && latest.name) {
                                publicFundNames[code] = latest.name;
                                const entry = overlapItems.value.find(x => x.code === code);
                                if (entry) entry.name = latest.name;
                            }
                        });
                    })
                    : Promise.resolve();

                // 先等重仓披露就绪并立刻拉重仓股实时涨跌，不阻塞在多路估值上
                await Promise.allSettled(posTasks);
                const stockRows = overlapReport.value.mergedStocks.slice(0, 20).filter(s => s.txSymbol || s.symbol);
                const quoteTask = stockRows.length
                    ? fetchHoldingQuotes(stockRows).then(quotes => {
                        Object.entries(quotes).forEach(([sym, quote]) => {
                            overlapStockQuotes[sym] = quote;
                        });
                    }).catch(() => {})
                    : Promise.resolve();

                await Promise.allSettled([quoteTask, estTask]);
            } finally {
                overlapLoading.value = false;
            }
        }
        function addOverlapFunds(entries, scrollToPanel = false) {
            const addedCodes = [];
            for (const raw of entries) {
                const code = typeof raw === 'string' ? raw : raw.code;
                if (!/^\d{6}$/.test(code) || isInOverlap(code)) continue;
                if (overlapItems.value.length >= 6) {
                    showToast('重仓对比台最多支持 6 只基金', 'info');
                    break;
                }
                const amount = typeof raw === 'object' && raw.amount > 0 ? Number(raw.amount.toFixed(2)) : '';
                overlapItems.value.push({ code, name: (typeof raw === 'object' && raw.name) || resolveFundName(code), amount });
                addedCodes.push(code);
            }
            if (addedCodes.length) {
                overlapExpanded.value = true;
                loadOverlapData(addedCodes);
            }
            if (scrollToPanel) {
                nextTick(() => document.getElementById('fund-overlap')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
            }
        }
        function toggleOverlapFund(code) {
            if (isInOverlap(code)) {
                removeOverlapFund(code);
                showToast(`已从重仓对比台移除 ${code}`, 'info');
                return;
            }
            if (overlapItems.value.length >= 6) {
                showToast('对比台已满 6 只，请先移除一只后再添加', 'info');
                return;
            }
            addOverlapFunds([code]);
            showToast(`已将 ${resolveFundName(code)} 加入重仓对比`, 'success');
        }
        function addOverlapFromInput() {
            const q = overlapCodeInput.value.trim();
            if (!q) return;
            let code = '';
            if (/^\d{6}$/.test(q)) {
                code = q;
            } else {
                const match = HOT_FUNDS_CATALOG.find(h => h.name.includes(q) || h.code.includes(q));
                if (match) code = match.code;
            }
            if (!code) {
                showToast('请输入有效的 6 位基金代码，或榜单内基金简称', 'info');
                return;
            }
            if (isInOverlap(code)) {
                showToast(`${code} 已在重仓对比台中`, 'info');
                overlapCodeInput.value = '';
                return;
            }
            if (overlapItems.value.length >= 6) {
                showToast('对比台最多同时对比 6 只基金', 'info');
                return;
            }
            overlapCodeInput.value = '';
            addOverlapFunds([code]);
        }
        function applyOverlapPreset(preset) {
            overlapExpanded.value = true;
            overlapItems.value = preset.codes.map(code => ({ code, name: resolveFundName(code), amount: '' }));
            loadOverlapData(preset.codes);
        }
        function importHoldingsToOverlap() {
            const list = metrics.value.slice(0, 6).map(m => ({
                code: m.code,
                name: m.name || resolveFundName(m.code),
                amount: m.currentValue > 0 ? m.currentValue : m.costAmount
            }));
            if (list.length < 2) {
                showToast('需要至少 2 只本地持仓才能导入对比', 'info');
                return;
            }
            overlapExpanded.value = true;
            overlapItems.value = list;
            loadOverlapData(list.map(x => x.code));
            showToast(`已导入 ${list.length} 只持仓计算重仓穿透`, 'success');
        }
        function compareFilteredTop() {
            const top = groupedHotBoard.value.slice(0, 4).map(row => row.code);
            if (top.length < 2) {
                showToast('当前筛选结果不足 2 只，请放宽条件', 'info');
                return;
            }
            switchWorkspaceTab('overlap');
            overlapExpanded.value = true;
            overlapItems.value = top.map(code => ({ code, name: resolveFundName(code), amount: '' }));
            loadOverlapData(top);
            nextTick(() => document.getElementById('fund-overlap')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
        }
        function refreshOverlapData() {
            if (!overlapItems.value.length || overlapLoading.value) return;
            loadOverlapData(overlapItems.value.map(x => x.code), true);
        }

        const currentDetailTitle = computed(() => {
            const code = workspace.detailCode.value;
            if (!code) return '';
            if (workspace.selectedHolding.value && workspace.selectedHolding.value.name) {
                return `${workspace.selectedHolding.value.name} (${code})`;
            }
            if (publicFundNames[code]) {
                return `${publicFundNames[code]} (${code})`;
            }
            const hot = HOT_FUNDS_CATALOG.find(h => h.code === code);
            if (hot) return `${hot.name} (${code})`;
            return `基金 ${code}`;
        });

        const detailModelSummary = computed(() => {
            const code = workspace.detailCode.value;
            if (!code) return null;
            const est = fundEstimates[code] || null;
            const dState = workspace.detailState.value || {};
            const profile = dState.profile || getCachedStructuralProfile(code) || null;
            const cal = est?.calibrationInfo || dState.calibration || getCachedFundCalibration(code) || null;
            if (!est && !profile && !cal) return null;

            const modelLabel = est?.modelLabel
                || (profile?.disclosure?.etfSymbol ? '目标ETF穿透'
                : (profile?.indexCode ? '标的指数映射'
                : (cal?.mode === 'style' ? '风格回归穿透'
                : (profile?.disclosure?.rows?.length ? '前十重仓穿透' : fundObservationSource(est?.source)))));
            const driftSuspected = Boolean(est?.driftSuspected || cal?.driftSuspected);
            const confidence = est?.confidence || cal?.confidence || (profile?.disclosure?.etfSymbol ? 'high' : 'medium');
            const confidenceClass = (driftSuspected || confidence === 'low') ? 'low' : (confidence === 'high' ? 'high' : 'medium');
            const confidenceText = driftSuspected ? '低置信 · 疑似调仓'
                : (confidence === 'high' ? '高置信' : (confidence === 'low' ? '低置信' : '中置信'));

            let positionText = '';
            if (profile?.disclosure?.etfSymbol) {
                const etfLabel = profile.disclosure.linkedETF || profile.disclosure.etfCode;
                const pct = Number.isFinite(profile.fundRatio) ? profile.fundRatio : profile.stockRatio;
                positionText = `跟踪 ${etfLabel}${Number.isFinite(pct) ? `（仓位 ${pct.toFixed(1)}%）` : ''}`;
            } else if (profile?.indexCode) {
                const idxLabel = profile.indexName || profile.indexCode;
                positionText = `标的 ${idxLabel}${Number.isFinite(profile.stockRatio) ? ` · 股票 ${profile.stockRatio.toFixed(1)}%` : ''}`;
            } else if (profile) {
                const parts = [];
                if (Number.isFinite(profile.stockRatio)) parts.push(`股票仓位 ${profile.stockRatio.toFixed(1)}%`);
                if (cal?.mode === 'style' && Array.isArray(cal.factors)) {
                    const topFac = cal.factors.slice().sort((a, b) => Math.abs(b.beta) - Math.abs(a.beta))[0];
                    if (topFac) parts.push(`主暴露 ${topFac.name} ${topFac.beta >= 0 ? '+' : ''}${topFac.beta.toFixed(2)}`);
                } else if (Number.isFinite(est?.coveredWeight)) {
                    parts.push(`前十实时覆盖 ${est.coveredWeight.toFixed(1)}%`);
                }
                positionText = parts.join(' · ');
            }

            const calibrationText = cal
                ? (cal.mode === 'style'
                    ? `${cal.sampleDays}日4因子拟合 · R² ${cal.r2.toFixed(2)} · 近10日MAE ${cal.mae10.toFixed(2)}%`
                    : `${cal.sampleDays}日样本 · R² ${cal.r2.toFixed(2)} · 近10日MAE ${cal.mae10.toFixed(2)}% · β ${cal.beta1.toFixed(2)}${cal.beta2 ? ` / ${cal.beta2.toFixed(2)}` : ''}`)
                : '';

            return {
                modelLabel: modelLabel || '盘中估算',
                confidenceClass,
                confidenceText,
                positionText,
                calibrationText,
                driftSuspected,
                anomalyFiltered: Boolean(est?.anomalyFiltered)
            };
        });

        function updatePageSeo(code, name) {
            const ssrRe = /^(005827|012348|000961|002611|018125|161725|001875|320007|001594|011452|003095|008888|012414|017519|000248|001618|110011|001630|025491|001180|001156|014193|013841|161121|018853|029389|110020|005918|160706|000311|161017|110026|004744|011608|011609|022430|007467|270042|006479|050025|017436|017091|164906|006327|012349|013403|000216|000217|004253|001595|007301|019455|018124|014880|012769|012831|003096|161726|012417|163406)$/;
            const relPath = ssrRe.test(code) ? `/zh/fund/${code}.html` : `/zh/?code=${code}`;
            const canonical = document.querySelector('link[rel="canonical"]');
            if (canonical) canonical.setAttribute('href', `https://113688.xyz${relPath}`);
            const fundLabel = name ? `${code} ${name}` : `${code} 基金`;
            document.title = `${fundLabel} 最新净值与盘中估值（免登录）| 持仓视界`;
            const descEl = document.querySelector('meta[name="description"]');
            if (descEl) {
                descEl.setAttribute('content', `${fundLabel} 最新正式净值、历史净值走势与盘中估值查询，免费免登录支持前十大重仓股贡献穿透与估值偏差复盘。盘中估值仅供参考，以基金公司公布净值为准。`);
            }
            return relPath;
        }

        function restoreDefaultSeo() {
            const canonical = document.querySelector('link[rel="canonical"]');
            if (canonical) canonical.setAttribute('href', 'https://113688.xyz/zh/');
            document.title = '基金实时估值与净值查询（免登录）- 重仓穿透与持仓对账 | 持仓视界';
            const descEl = document.querySelector('meta[name="description"]');
            if (descEl) {
                descEl.setAttribute('content', '免费免登录查场外基金盘中参考估值与最新净值：支持任意 6 位代码、截图本地导入持仓、前十大重仓穿透及晚间官方净值偏差对账，数据仅存本机，仅供参考。');
            }
        }

        function openFundByCode(code, pushUrl = true) {
            const cleanCode = String(code || '').trim();
            if (!/^\d{6}$/.test(cleanCode)) {
                showToast('请输入有效的 6 位基金代码', 'error');
                return;
            }
            const boardSeed = boardEstimates[cleanCode];
            if (boardSeed && !fundEstimates[cleanCode]) {
                cacheFundEstimate(cleanCode, boardSeed);
            }
            workspace.openFundDetails(cleanCode);
            if (!holdings.value.some(holding => holding.code === cleanCode)) {
                fetchSingle(cleanCode);
            }
            const hot = HOT_FUNDS_CATALOG.find(h => h.code === cleanCode);
            const fundName = workspace.selectedHolding.value?.name || publicFundNames[cleanCode] || (hot ? hot.name : '');
            const targetPath = updatePageSeo(cleanCode, fundName);
            if (pushUrl) {
                try {
                    window.history.pushState({ code: cleanCode }, '', targetPath);
                } catch (e) {}
            }
            if (!fundName) {
                fetchOfficialEstimates([cleanCode]).then(res => {
                    if (res && res[cleanCode] && res[cleanCode].name) {
                        publicFundNames[cleanCode] = res[cleanCode].name;
                        updatePageSeo(cleanCode, res[cleanCode].name);
                    }
                }).catch(() => {});
            }
        }

        function onHotFundLinkClick(event) {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
            const link = event.target?.closest?.('a[href*="/zh/fund/"], a[href*="code="]');
            if (!link) return;
            const href = String(link.getAttribute('href') || '');
            const m = href.match(/\/zh\/fund\/(\d{6})\.html/) || href.match(/code=(\d{6})/);
            if (m) {
                event.preventDefault();
                openFundByCode(m[1]);
            }
        }

        function closeFundDetailsAndUrl() {
            workspace.closeFundDetails();
            restoreDefaultSeo();
            try {
                window.history.pushState(null, '', '/zh/');
            } catch (e) {}
        }

        function doQuickSearch() {
            const query = quickSearchInput.value.trim();
            if (!query) return;
            if (/^\d{6}$/.test(query)) {
                trackEvent('fund_search', { code: query });
                openFundByCode(query);
                quickSearchInput.value = '';
                return;
            }
            const match = HOT_FUNDS_CATALOG.find(h => h.name.includes(query) || h.code.includes(query));
            if (match) {
                trackEvent('fund_search', { code: match.code });
                openFundByCode(match.code);
                quickSearchInput.value = '';
                return;
            }
            trackEvent('fund_search', { code: '' });
            showToast('未找到匹配基金，请输入 6 位基金代码精确查询', 'info');
        }

        function readStorageFlag(key) {
            try { return Boolean(localStorage.getItem(key)); } catch { return false; }
        }
        const bookmarkHintDismissed = ref(readStorageFlag(RETENTION_BOOKMARK_DISMISSED_KEY));
        const backupHintDismissed = ref(readStorageFlag(RETENTION_BACKUP_DISMISSED_KEY));
        const hasBackupOrSync = ref(readStorageFlag(RETENTION_BACKUP_DONE_KEY) || readStorageFlag(SYNC_LAST_CODE_KEY));
        const yesterdayRecapDismissedDate = ref('');
        const isMacPlatform = /Mac|iPhone|iPad/i.test(
            (typeof navigator !== 'undefined' && (navigator.platform || navigator.userAgent)) || ''
        );
        const bookmarkShortcutLabel = isMacPlatform ? '⌘ + D' : 'Ctrl + D';

        function markBackupOrSyncDone() {
            hasBackupOrSync.value = true;
            try { localStorage.setItem(RETENTION_BACKUP_DONE_KEY, String(fundNow())); } catch {}
        }

        function dismissBookmarkHint() {
            bookmarkHintDismissed.value = true;
            try { localStorage.setItem(RETENTION_BOOKMARK_DISMISSED_KEY, '1'); } catch {}
        }

        function dismissBackupHint() {
            backupHintDismissed.value = true;
            try { localStorage.setItem(RETENTION_BACKUP_DISMISSED_KEY, '1'); } catch {}
        }

        function openYesterdayRecap() {
            summaryMode.value = 'reconcile';
            eveningRevealExpanded.value = true;
        }

        function dismissYesterdayRecap() {
            yesterdayRecapDismissedDate.value = formatDate(currentTime.value);
        }

        function exportBackupWithMark() {
            markBackupOrSyncDone();
            if (typeof workspace.exportBackup === 'function') workspace.exportBackup();
        }

        const pnlCalendarExpanded = ref(false);
        const pnlCalendarMonth = ref('');
        const monthlyCalendar = computed(() => buildMonthlyCalendarData(
            history.value,
            pnlCalendarMonth.value || formatDate(currentTime.value).slice(0, 7),
            formatDate(currentTime.value)
        ));
        function shiftPnlCalendarMonth(delta) {
            const curYm = pnlCalendarMonth.value || formatDate(currentTime.value).slice(0, 7);
            const [y, m] = curYm.split('-').map(Number);
            const dt = new Date(Date.UTC(y, m - 1 + Number(delta || 0), 1));
            const nextYm = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
            const maxYm = formatDate(currentTime.value).slice(0, 7);
            pnlCalendarMonth.value = nextYm > maxYm ? maxYm : nextYm;
        }

        function isInWatchlist(code) {
            const cleanCode = String(code || '').trim();
            if (!/^\d{6}$/.test(cleanCode) || demoMode.value) return false;
            return holdings.value.some(h => h.code === cleanCode);
        }

        function toggleWatchlistFund(code, explicitName = '') {
            const cleanCode = String(code || '').trim();
            if (!/^\d{6}$/.test(cleanCode)) {
                showToast('请输入有效的 6 位基金代码', 'error');
                return false;
            }
            if (demoMode.value) {
                demoMode.value = false;
                holdings.value = loadHoldings();
            }
            const existIdx = holdings.value.findIndex(h => h.code === cleanCode);
            if (existIdx >= 0) {
                const existing = holdings.value[existIdx];
                if (normalizeHoldingNumbers(existing).costAmount > 0) {
                    showToast('该基金已在您的持仓列表中', 'info');
                    return false;
                }
                holdings.value.splice(existIdx, 1);
                saveHoldings(holdings.value);
                showToast('已移出自选关注', 'info');
                return false;
            }
            const hot = HOT_FUNDS_CATALOG.find(h => h.code === cleanCode);
            const boardSeed = boardEstimates[cleanCode];
            const name = String(explicitName || '').trim() || publicFundNames[cleanCode] || (hot ? hot.name : '') || (boardSeed && boardSeed.name) || `基金${cleanCode}`;
            if (boardSeed && !fundEstimates[cleanCode]) {
                cacheFundEstimate(cleanCode, boardSeed);
            }
            holdings.value.push({
                code: cleanCode,
                name,
                shares: 0,
                costPrice: 0,
                costAmount: 0,
                group: ''
            });
            saveHoldings(holdings.value);
            trackEvent('holding_add', { code: cleanCode, isDemo: false });
            maybeShowPwaPrompt('holding_added');
            showToast(`已关注 ${name}（0 金额自选）`, 'success');
            refreshAll();
            return true;
        }

        function addCurrentToWatchlist() {
            const code = workspace.detailCode.value;
            if (!code) return;
            toggleWatchlistFund(code);
        }

        function addFormCodeAsWatchlist() {
            const code = String(form.code || '').trim();
            if (!/^\d{6}$/.test(code)) {
                showToast('请先输入 6 位基金代码', 'error');
                return;
            }
            const added = toggleWatchlistFund(code);
            if (added) {
                if (form.group) {
                    const rec = holdings.value.find(h => h.code === code);
                    if (rec) {
                        rec.group = form.group;
                        saveHoldings(holdings.value);
                    }
                }
                resetForm();
            }
        }
        const form = reactive({ group: '', code: '', costAmount: '', cumulativeProfit: '', cumulativeRate: '' });

        let fundRefreshTimer = null;
        let marketRefreshTimer = null;
        let tradingCheckTimer = null;
        let clockTimer = null;
        let toastSeq = 0;
        let currentFundInterval = 0;
        let currentMarketInterval = 0;
        let fundRefreshInFlight = false;
        let lastOfficialAttemptAt = 0;

        const metrics = computed(() => {
            return holdings.value.map(h => {
                const est = fundEstimates[h.code] || null;
                return calculateFundMetrics(h, est, currentTime.value.getTime(), isTradingTime.value);
            });
        });

        const filteredMetrics = computed(() => metrics.value.filter(m => workspace.activeGroup.value === '*'
            || (holdings.value.find(h => h.code === m.code)?.group || '') === workspace.activeGroup.value));
        const holdingIndex = code => holdings.value.findIndex(h => h.code === code);
        const holdingGroup = code => holdings.value.find(h => h.code === code)?.group || '';
        function importPortfolio() {
            if (workspace.applyBackup()) refreshAll(true, true);
        }

        const summary = computed(() => calculatePortfolioSummary(metrics.value));
        const realizedSummary = computed(() => summarizeClearedPositions(clearedPositions.value));
        const totalCumulativeAllProfit = computed(() => roundMoney2((summary.value.totalCumProfit || 0) + (realizedSummary.value.totalRealizedProfit || 0)));
        const removePreviewRedeemAmount = computed(() => {
            const p = nullableNum(removeTarget.realizedProfitInput);
            return p === null ? null : roundMoney2(safeNum(removeTarget.costAmount) + p);
        });
        const isPortfolioCoverageComplete = computed(() => {
            if (holdings.value.length === 0) return false;
            if (summary.value.positionCount > 0) return summary.value.pricedCount === summary.value.positionCount;
            return summary.value.valuedCount === holdings.value.length;
        });
        const allMetricsOfficial = computed(() => metrics.value.length > 0 && metrics.value.every(m => m.hasValuation && !m.isEstimate));
        const liveTabTitle = computed(() => formatLiveTabTitle({
            hasHoldings: holdings.value.length > 0,
            isDemo: demoMode.value,
            isDetailOpen: Boolean(workspace.detailCode.value),
            isWatchlistOnly: summary.value.isWatchlistOnly,
            isCoverageComplete: isPortfolioCoverageComplete.value,
            dailyReturn: summary.value.displayDailyReturn,
            isOfficialAll: allMetricsOfficial.value
        }));
        const activeRetentionNudge = computed(() => {
            if (demoMode.value || holdings.value.length < 2) return null;
            if (holdings.value.length >= 3 && !hasBackupOrSync.value && !backupHintDismissed.value && !ocrPostImportBanner.value) {
                return 'backup';
            }
            if (!bookmarkHintDismissed.value && !pwaPromptVisible.value) {
                return 'bookmark';
            }
            return null;
        });
        const staleCount = computed(() => metrics.value.filter(m => m.isStale).length);
        const quoteFreshness = computed(() => {
            const targetMetrics = metrics.value.filter(m => m.isEstimate);
            const timestamps = targetMetrics
                .map(m => parseEstimateTimestamp(m.estTime))
                .filter(Number.isFinite);
            if (timestamps.length === 0) return null;
            const oldestTimestamp = Math.min(...timestamps);
            const newestTimestamp = Math.max(...timestamps);
            const ageMs = Math.max(0, currentTime.value.getTime() - oldestTimestamp);
            const oldestTime = formatTime(oldestTimestamp).slice(0, 5);
            const newestTime = formatTime(newestTimestamp).slice(0, 5);
            return {
                time: oldestTime === newestTime ? oldestTime : `${oldestTime}–${newestTime}`,
                ageLabel: (oldestTime === newestTime ? '' : '最旧') + formatAgeLabel(ageMs),
                delayed: targetMetrics.some(m => m.isStale),
                title: `组合盘中估值（北京时间）：最早 ${formatDate(oldestTimestamp)} ${formatTime(oldestTimestamp)}，最新 ${formatDate(newestTimestamp)} ${formatTime(newestTimestamp)}`
            };
        });

        const tradingStatusLabel = computed(() => isTradingTime.value ? '交易时段 · 估值更新中' : '非交易时段 · 最新净值');
        const marketFreshnessLabel = computed(() => {
            if (hotBoardUpdatedAt.value) return '榜单更新 ' + formatTime(hotBoardUpdatedAt.value);
            if (snapshotLatestDate.value) return '净值快照 ' + snapshotLatestDate.value;
            return '精选 60 只 · 实时同步';
        });

        function syncBoardRowEstimate(code, est) {
            if (!est || !Number.isFinite(Number(est.gszzl))) return;
            boardEstimates[code] = est;
            if (!hotBoard.value.length) return;
            const idx = hotBoard.value.findIndex(r => r.code === code);
            if (idx < 0) return;
            const isOfficial = est.source === 'official';
            const updated = {
                ...hotBoard.value[idx],
                percent: Number(est.gszzl),
                isOfficial,
                sourceLabel: isOfficial ? '官方净值' : (est.modelLabel || fundObservationSource(est.source)),
                confidence: est.confidence || hotBoard.value[idx].confidence || '',
                driftSuspected: Boolean(est.driftSuspected),
                time: isOfficial ? String(est.valueDate || '').slice(5) : String(est.gztime || '').slice(11, 16),
                hasData: true
            };
            hotBoard.value = hotBoard.value.map((r, i) => (i === idx ? updated : r));
        }

        function applyCatalogSnapshot(snapshot) {
            if (!snapshot || !snapshot.funds) return;
            seedFromCatalogSnapshot(snapshot);
            workspace.notifySnapshotLoaded();
            if (snapshot.latestNavDate) snapshotLatestDate.value = snapshot.latestNavDate;
            const today = formatDate();
            const bj = beijingDate(currentTime.value);
            const isTradingDay = bj.getUTCDay() !== 0 && bj.getUTCDay() !== 6;
            const isSnapshotDayStale = Boolean(isTradingDay && snapshot.latestNavDate && snapshot.latestNavDate !== today);
            const officialSeed = {};
            for (const item of HOT_FUNDS_CATALOG) {
                const sf = snapshot.funds[item.code];
                if (!sf || !sf.nav || !sf.navDate) continue;
                const nav = safeNum(sf.nav);
                const pct = nullableNum(sf.navChangeNum ?? String(sf.navChange || '').replace('%', ''));
                if (!(nav > 0)) continue;
                const prevNav = pct !== null && pct > -100 ? nav / (1 + pct / 100) : nav;
                const estObj = {
                    code: item.code,
                    name: sf.name || item.name,
                    dwjz: prevNav,
                    gsz: nav,
                    gszzl: pct,
                    gztime: `${sf.navDate} 官方净值`,
                    valueDate: sf.navDate,
                    source: 'official',
                    fetchedAt: fundNow()
                };
                officialSeed[item.code] = estObj;
                if (!officialFundNAVs[item.code]) officialFundNAVs[item.code] = estObj;
                if (!boardEstimates[item.code]) boardEstimates[item.code] = estObj;
            }
            if (!hotBoard.value.some(row => row.hasData) && Object.keys(officialSeed).length) {
                hotBoard.value = buildHotFundBoard(HOT_FUNDS_CATALOG, {}, officialSeed, today)
                    .map(row => isSnapshotDayStale && row.hasData ? { ...row, isSnapshotFallback: true } : row);
                hotBoardInitialLoading.value = false;
                hotBoardDataSource.value = isSnapshotDayStale ? 'snapshot' : 'live';
            }
        }

        const detailEstimate = computed(() => {
            const code = workspace.detailCode.value;
            const live = code ? fundEstimates[code] : null;
            if (live && live.source !== 'official' && live.gsz > 0 && live.gztime) {
                return {
                    date: live.valueDate || formatDate(),
                    estimate: {
                        nav: live.gsz,
                        percent: nullableNum(live.gszzl),
                        quoteTime: live.gztime,
                        source: live.source
                    }
                };
            }
            return workspace.detailEstimate.value;
        });

        const DEMO_PORTFOLIO_CODES = [
            '005827', '161725', '110011', '320007', '014193',
            '018125', '003095', '161726', '012348', '000961',
            '002611', '008888', '001594', '270042', '163406'
        ];
        const DEMO_OVERLAP_CODES = ['005827', '161725', '110011', '320007', '014193', '003095'];

        function loadDemoHoldings() {
            const now = fundNow();
            const today = formatDate(now);
            const demoDefs = DEMO_PORTFOLIO_CODES.map(code => ({ code, costAmount: 10, profit: 0 }));
            demoMode.value = true;
            holdings.value = demoDefs.map(d => {
                const seedEst = fundEstimates[d.code] || boardEstimates[d.code] || officialFundNAVs[d.code] || null;
                if (seedEst && !fundEstimates[d.code]) {
                    fundEstimates[d.code] = { ...seedEst, isStale: false };
                }
                const est = fundEstimates[d.code] || { name: resolveFundName(d.code), gsz: 1.5, dwjz: 1.5, source: 'official', valueDate: today };
                const baseNav = resolveBasisNAV(est) || 1.5;
                const shares = (d.costAmount + d.profit) / baseNav;
                return {
                    code: d.code,
                    name: est.name || resolveFundName(d.code),
                    shares,
                    costPrice: d.costAmount / shares,
                    costAmount: d.costAmount,
                    group: '',
                    inputMode: 'amount',
                    baselineNAV: baseNav,
                    baselineProfit: d.profit,
                    baselineAt: new Date(now).toISOString()
                };
            });
            overlapItems.value = DEMO_OVERLAP_CODES.map(code => ({
                code,
                name: resolveFundName(code),
                amount: 10
            }));
            overlapExpanded.value = true;
            activeWorkspaceTab.value = 'portfolio';
            showToast('已载入 15 只示例组合（各 ¥10 · 仅内存体验，不覆盖本地数据）', 'info');
            refreshAll(true);
            loadOverlapData(DEMO_OVERLAP_CODES);
        }

        function openDemoPenetration() {
            if (overlapItems.value.length < 2 && holdings.value.length >= 2) {
                const seedCodes = demoMode.value
                    ? DEMO_OVERLAP_CODES
                    : holdings.value.slice(0, 6).map(h => h.code);
                overlapItems.value = seedCodes.map(code => ({
                    code,
                    name: resolveFundName(code),
                    amount: demoMode.value ? 10 : ''
                }));
                loadOverlapData(seedCodes);
            }
            switchWorkspaceTab('overlap');
            overlapExpanded.value = true;
        }

        function openDemoReconcile() {
            switchWorkspaceTab('portfolio');
            summaryMode.value = 'reconcile';
            eveningRevealExpanded.value = true;
        }

        function clearDemoHoldings() {
            demoMode.value = false;
            holdings.value = loadHoldings();
            overlapItems.value = [];
            showToast('已退出示例组合，已恢复本机持仓', 'info');
        }

        function cacheFundEstimate(code, data, today = formatDate()) {
            if (!data) return null;
            const isOfficial = data.source === 'official';
            if (isOfficial) {
                const previous = officialFundNAVs[code] || null;
                const latest = selectPreferredFundEstimate(previous, data, today);
                if (latest) {
                    officialFundNAVs[code] = latest;
                    workspace.recordObservation(code, latest);
                }
            } else if (data.valueDate === today) {
                const pool = realtimeCandidatePool[code] || (realtimeCandidatePool[code] = {});
                Object.keys(pool).forEach(k => {
                    if (pool[k]?.valueDate !== today) delete pool[k];
                });
                const srcKey = data.source || 'realtime';
                pool[srcKey] = selectPreferredFundEstimate(pool[srcKey] || null, data, today) || data;
                const latest = reconcileFundEstimateCandidates(Object.values(pool), today, fundNow());
                if (latest) {
                    realtimeFundEstimates[code] = latest;
                    workspace.recordObservation(code, latest);
                }
            } else {
                const previous = realtimeFundEstimates[code] || null;
                const latest = selectPreferredFundEstimate(previous, data, today);
                if (latest) {
                    realtimeFundEstimates[code] = latest;
                    workspace.recordObservation(code, latest);
                }
            }

            const previousEst = fundEstimates[code] || null;
            const selected = selectPreferredFundEstimate(
                realtimeFundEstimates[code], officialFundNAVs[code], today
            );
            if (!selected) return null;
            fundEstimates[code] = {
                ...selected,
                name: selected.name || (previousEst && previousEst.name) || data.name || '',
                isStale: false
            };
            syncBoardRowEstimate(code, fundEstimates[code]);
            const isServerClock = isServerTimeSynced();
            const displayed = fundEstimates[code];
            nextTick(() => {
                if (fundEstimates[code] !== displayed) return;
                const displayedNow = fundNow();
                const displayedServerClock = isServerTimeSynced();
                displayed.displayedAt = displayedNow;
                if (!displayUpdatedAt.value
                    || (displayedServerClock && !displayUpdatedFromServer)
                    || (displayedServerClock === displayUpdatedFromServer && displayedNow >= displayUpdatedAt.value.getTime())) {
                    displayUpdatedAt.value = new Date(displayedNow);
                    displayUpdatedFromServer = displayedServerClock;
                }
            });
            const receivedAt = Number(data.receivedAt || data.fetchedAt) || fundNow();
            if (!lastUpdated.value
                || (isServerClock && !lastUpdatedFromServer)
                || (isServerClock === lastUpdatedFromServer && receivedAt > lastUpdated.value.getTime())) {
                lastUpdated.value = new Date(receivedAt);
                lastUpdatedFromServer = isServerClock;
            }
            return selected;
        }
        const suspiciousHoldings = computed(() => {
            return holdings.value
                .map((holding, index) => ({ holding, index }))
                .filter(item => isSuspiciousDefaultHolding(item.holding));
        });

        // 组合洞察：涨跌家数 / 当日金额贡献 / 头号持仓集中度（仅用现有数据，无需新接口）
        const insights = computed(() => {
            if (summary.value.isWatchlistOnly) {
                const valued = metrics.value.filter(m => m && m.hasValuation && m.estChangePercent !== null && Number.isFinite(Number(m.estChangePercent)));
                let gainers = 0, losers = 0, best = null, worst = null;
                valued.forEach(m => {
                    const pct = Number(m.estChangePercent);
                    if (pct > 0) {
                        gainers++;
                        if (!best || pct > Number(best.estChangePercent)) best = m;
                    } else if (pct < 0) {
                        losers++;
                        if (!worst || pct < Number(worst.estChangePercent)) worst = m;
                    }
                });
                return { count: valued.length, gainers, losers, best, worst, top: null, topWeight: 0, isWatchlistOnly: true };
            }
            const priced = metrics.value.filter(m => m && m.hasPosition && m.hasValuation && m.currentValue > 0);
            const totalValue = summary.value.totalValue;
            let gainers = 0, losers = 0, best = null, worst = null, top = null;
            priced.forEach(m => {
                if (m.dailyProfit !== null && m.dailyProfit > 0) {
                    gainers++;
                    if (!best || m.dailyProfit > best.dailyProfit) best = m;
                } else if (m.dailyProfit !== null && m.dailyProfit < 0) {
                    losers++;
                    if (!worst || m.dailyProfit < worst.dailyProfit) worst = m;
                }
                if (!top || m.currentValue > top.currentValue) top = m;
            });
            const topWeight = (top && totalValue > 0) ? (top.currentValue / totalValue) * 100 : 0;
            return { count: priced.length, gainers, losers, best, worst, top, topWeight, isWatchlistOnly: false };
        });
        // 单只持仓占组合市值的比重（集中度）
        function holdingWeight(m) {
            const tv = summary.value.totalValue;
            if (!m || !m.hasPosition || !m.hasValuation || !(m.currentValue > 0) || tv <= 0) return 0;
            return (m.currentValue / tv) * 100;
        }

        // 大盘基准对照（以沪深300为基准）
        const benchmark = computed(() => {
            const b = indexQuotes.value.find(i => i.benchmark && i.hasData);
            return b ? { name: b.name, changePercent: b.changePercent } : null;
        });
        const vsBenchmark = computed(() => {
            if (!benchmark.value || holdings.value.length === 0) return null;
            if (summary.value.positionCount > 0) {
                if (summary.value.dailyPricedCount !== summary.value.positionCount || summary.value.totalDailyReturn === null) return null;
                return summary.value.totalDailyReturn - benchmark.value.changePercent;
            }
            if (summary.value.isWatchlistOnly) {
                if (summary.value.valuedCount !== holdings.value.length || summary.value.watchlistAvgDailyReturn === null) return null;
                return summary.value.watchlistAvgDailyReturn - benchmark.value.changePercent;
            }
            return null;
        });

        // 持仓重仓穿透体检（用于 15:00 收盘日报卡警告）
        const portfolioOverlapReport = computed(() => {
            if (!holdings.value.length || typeof analyzeFundOverlap !== 'function') return null;
            const weighted = metrics.value
                .slice()
                .sort((a, b) => (b.currentValue || b.costAmount || 0) - (a.currentValue || a.costAmount || 0))
                .slice(0, 10)
                .map(m => ({
                    code: m.code,
                    name: m.name || resolveFundName(m.code),
                    amount: m.currentValue > 0 ? m.currentValue : (m.costAmount > 0 ? m.costAmount : 1000),
                    disclosure: workspace.detailCache[m.code]?.disclosure || getCachedStructuralProfile(m.code)?.disclosure || null
                }));
            return weighted.length >= 2 ? analyzeFundOverlap(weighted) : null;
        });

        const isPostCloseSession = computed(() => {
            const bj = beijingDate(currentTime.value);
            const day = bj.getUTCDay();
            const hhmm = bj.getUTCHours() * 100 + bj.getUTCMinutes();
            return day === 0 || day === 6 || hhmm >= 1500;
        });

        const closingReportData = computed(() => {
            if (!p1 || !holdings.value.length) return null;
            const bj = beijingDate(currentTime.value);
            const day = bj.getUTCDay();
            const isTradingDay = day !== 0 && day !== 6;
            const today = formatDate(currentTime.value);
            const priced = metrics.value.filter(m => m && m.hasValuation);
            const estDates = priced.map(m => fundEstimates[m.code]?.valueDate).filter(Boolean).sort();
            const latestDate = estDates.length ? estDates[estDates.length - 1] : today;
            const hasTodayRealtime = priced.some(m => fundEstimates[m.code]?.valueDate === today && m.isEstimate);
            const reportDate = isTradingDay ? today : (hasTodayRealtime ? today : latestDate);
            const isOfficialAll = priced.length > 0 && priced.every(m => !m.isEstimate);
            return p1.buildClosingReportData({
                date: reportDate,
                metrics: metrics.value,
                summary: summary.value,
                insights: insights.value,
                benchmark: benchmark.value,
                vsBenchmark: vsBenchmark.value,
                portfolioOverlap: portfolioOverlapReport.value,
                hideAmounts: reportCardHideAmounts.value,
                isTradingTime: !isPostCloseSession.value,
                isOfficialAll: isOfficialAll && isPostCloseSession.value
            });
        });

        const eveningReveal = computed(() => {
            if (!p1 || !holdings.value.length) return null;
            workspace.snapshotRevision?.value;
            const bj = beijingDate(currentTime.value);
            const day = bj.getUTCDay();
            const today = formatDate(currentTime.value);
            return p1.buildEveningRevealReport({
                holdings: holdings.value,
                metrics: metrics.value,
                fundArchive: workspace.fundArchive.value,
                officialFundNAVs,
                realtimeFundEstimates,
                getServerReview: typeof getServerFundReview === 'function' ? getServerFundReview : null,
                today,
                beijingHour: bj.getUTCHours(),
                isTradingDay: day !== 0 && day !== 6
            });
        });

        const showYesterdayRecapStrip = computed(() => Boolean(
            !demoMode.value
            && summaryMode.value === 'today'
            && eveningReveal.value?.previousDay?.pairedCount > 0
            && yesterdayRecapDismissedDate.value !== formatDate(currentTime.value)
        ));

        const singleFundCardData = computed(() => {
            if (!p1 || !singleFundCardCode.value) return null;
            const code = singleFundCardCode.value;
            const est = fundEstimates[code] || boardEstimates[code] || officialFundNAVs[code] || null;
            const srv = typeof getServerFundReview === 'function' ? getServerFundReview(code) : null;
            const bt = srv?.backtestReview || null;
            const liveRows = Array.isArray(srv?.liveReview) ? srv.liveReview : [];
            const latestLive = liveRows.find(r => r && r.deviation !== null && r.deviation !== undefined) || null;
            const latestBt = bt && Array.isArray(bt.days) && bt.days.length ? bt.days[0] : null;
            const profile = workspace.detailCache[code]?.disclosure || getCachedStructuralProfile(code)?.disclosure || null;
            const estPct = est && est.source !== 'official' ? nullableNum(est.gszzl) : (latestBt ? nullableNum(latestBt.estPct) : null);
            const offPct = est && est.source === 'official' ? nullableNum(est.gszzl) : (officialFundNAVs[code] ? nullableNum(officialFundNAVs[code].gszzl) : null);
            const devPct = latestLive ? nullableNum(latestLive.deviation) : (latestBt ? nullableNum(latestBt.deviation) : null);
            return p1.buildSingleFundCardData({
                code,
                name: (est && est.name) || resolveFundName(code),
                date: formatDate(currentTime.value),
                estPct,
                officialPct: offPct,
                deviationPct: devPct,
                mae30d: bt ? bt.mae : null,
                hitRate05: bt ? bt.hitRate05 : null,
                modelLabel: est?.modelLabel || (est?.source === 'official' ? '官方最新净值' : '盘中穿透估值'),
                topHoldings: profile?.rows || [],
                isPostClose: isPostCloseSession.value
            });
        });

        const activeReportText = computed(() => {
            if (reportCardTab.value === 'fund') {
                return p1 && singleFundCardData.value ? p1.formatSingleFundCardText(singleFundCardData.value) : '';
            }
            if (reportCardTab.value === 'meditation') {
                return p2 ? p2.formatMeditationShareText({
                    date: formatDate(currentTime.value),
                    alias: zenProfile.value.alias,
                    roomName: meditationRoomName.value,
                    liveCount: meditationPresence.roomLiveCount,
                    todayCompleted: meditationPresence.todayCompleted,
                    resistedCount: zenProfile.value.resistedCount,
                    threeLines: calmThreeLines.value
                }) : '';
            }
            if (reportCardTab.value === 'dca108') {
                return p2 ? p2.formatDca108ShareText({
                    date: formatDate(currentTime.value),
                    alias: zenProfile.value.alias,
                    stats: dca108Stats.value,
                    hideAmounts: reportCardHideAmounts.value
                }) : '';
            }
            if (!p1) return '';
            return reportCardTab.value === 'evening'
                ? p1.formatEveningRevealText(eveningReveal.value, { hideAmounts: reportCardHideAmounts.value })
                : p1.formatClosingReportText(closingReportData.value);
        });

        const zenAvatarsList = p2 ? p2.ZEN_AVATARS : [{ symbol: '静', color: '#e7b24c', bg: 'rgba(231,178,76,0.16)' }];
        const zenSelfAvatar = computed(() => zenAvatarsList[zenProfile.value.avatar % zenAvatarsList.length] || zenAvatarsList[0]);

        const calmBanner = computed(() => {
            if (!p2) return { active: false, reason: '', dropPct: null, focusCode: 'all', thresholdPct: calmThresholdPct.value };
            return p2.shouldHighlightCalmBanner({
                summary: summary.value,
                benchmark: benchmark.value,
                hotBoardStats: hotBoardStats.value,
                metrics: metrics.value,
                thresholdPct: calmThresholdPct.value,
                hotBoardIsSnapshotFallback: hotBoardDataSource.value === 'snapshot'
            });
        });
        const calmBannerShortReason = computed(() => {
            const b = calmBanner.value;
            if (!b || !b.active) return '';
            if (b.focusCode && b.focusCode !== 'all') {
                const focusMetric = metrics.value.find(m => m && m.code === b.focusCode && m.hasValuation);
                if (focusMetric && nullableNum(focusMetric.estChangePercent) !== null && focusMetric.estChangePercent < 0) {
                    return `${shortFundName(focusMetric.name || focusMetric.code)} ${formatSignedPercent(focusMetric.estChangePercent)}`;
                }
            }
            return b.reason || '';
        });
        const meditationOtherLiveCount = computed(() => Math.max(0, Number(meditationPresence.roomLiveCount || 0) - 1));

        const meditationRoomOptions = computed(() => {
            const seen = new Set();
            const list = [];
            for (const m of metrics.value) {
                if (!m?.code || seen.has(m.code)) continue;
                seen.add(m.code);
                list.push({ code: m.code, name: m.name || resolveFundName(m.code), pct: nullableNum(m.estChangePercent) });
            }
            for (const item of HOT_FUNDS_CATALOG) {
                if (seen.has(item.code)) continue;
                seen.add(item.code);
                const est = fundEstimates[item.code] || boardEstimates[item.code];
                list.push({ code: item.code, name: item.name, pct: est ? nullableNum(est.gszzl) : null });
            }
            return list;
        });

        const meditationRoomName = computed(() => {
            if (!meditationRoomCode.value || meditationRoomCode.value === 'all') return '全站静室';
            return `${resolveFundName(meditationRoomCode.value)} (${meditationRoomCode.value})`;
        });

        const meditationDisplaySitters = computed(() => {
            const list = (meditationPresence.sitters || []).map(s => ({
                ...s,
                avatarObj: zenAvatarsList[Number(s.avatar || 0) % zenAvatarsList.length] || zenAvatarsList[0]
            }));
            if (!list.some(s => s.isSelf)) {
                list.unshift({ alias: zenProfile.value.alias, avatarObj: zenSelfAvatar.value, isSelf: true });
            }
            return list;
        });

        const breathPhase = computed(() => {
            if (meditationCompleted.value) return { label: '静坐圆满', cls: 'hold' };
            if (!meditationRunning.value) return { label: '准备开始', cls: '' };
            const elapsed = 60 - meditationSecondsLeft.value;
            const cycle = elapsed % 14;
            if (cycle < 4) return { label: '深吸气 4s', cls: 'inhale' };
            if (cycle < 8) return { label: '轻屏息 4s', cls: 'hold' };
            return { label: '慢呼气 6s', cls: 'exhale' };
        });

        const calmThreeLines = computed(() => {
            if (!p2) return [];
            workspace.snapshotRevision?.value;
            let code = meditationRoomCode.value;
            let focusName = '';
            if (code === 'all' && metrics.value.length) {
                const sorted = metrics.value.slice().sort((a, b) => safeNum(a.estChangePercent ?? 0) - safeNum(b.estChangePercent ?? 0));
                const pick = sorted[0] || metrics.value[0];
                focusName = pick?.name || resolveFundName(pick?.code);
            }
            const ddCode = code !== 'all'
                ? code
                : (metrics.value[0]?.code || '005827');
            const ddStats = meditationDrawdownMap[ddCode]
                || (typeof getServerFundDrawdown === 'function' ? getServerFundDrawdown(ddCode) : null)
                || null;
            const holding = code !== 'all' ? holdings.value.find(h => h.code === code) || null : null;
            const metric = code !== 'all' ? metrics.value.find(m => m.code === code) || null : null;
            const est = code !== 'all' ? (fundEstimates[code] || boardEstimates[code] || null) : null;
            const disclosure = code !== 'all'
                ? (workspace.detailCache[code]?.disclosure || getCachedStructuralProfile(code)?.disclosure || null)
                : null;
            return p2.buildCalmThreeLines({
                roomCode: code,
                fundName: code !== 'all' ? resolveFundName(code) : (focusName || resolveFundName(ddCode)),
                fundPercent: est ? nullableNum(est.gszzl) : null,
                metrics: metrics.value,
                holding,
                holdingWeightPct: metric ? holdingWeight(metric) : 0,
                disclosure,
                stockQuotes: meditationQuotes,
                portfolioOverlap: portfolioOverlapReport.value,
                drawdownStats: ddStats,
                today: formatDate(currentTime.value)
            });
        });

        const dca108MoodOptions = p2 ? p2.DCA108_MOODS : ['按计划执行'];
        const dca108BeadCoords = p2 ? p2.buildDca108BeadCoords(160, 160, 132) : [];
        const dca108Stats = computed(() => (p2 ? p2.computeDca108Stats(dca108State.value, formatDate(currentTime.value)) : {
            totalBeads: 0, completedCycles: 0, isExactFullCycle: false, currentCycle: 1, currentCycleBeads: 0,
            remainingInCycle: 108, nextBeadInCycle: 1, totalAmount: 0, thisMonthCount: 0, milestoneLabel: '点亮第一颗定投念珠', recentRecords: []
        }));
        const dca108FundOptions = computed(() => {
            const seen = new Set();
            const out = [];
            for (const h of holdings.value) {
                if (h?.code && !seen.has(h.code)) { seen.add(h.code); out.push({ code: h.code, name: h.name || resolveFundName(h.code) }); }
            }
            for (const h of HOT_FUNDS_CATALOG) {
                if (!seen.has(h.code)) { seen.add(h.code); out.push({ code: h.code, name: h.name }); }
            }
            return out;
        });

        // 收益曲线 + 最大回撤（基于每日累计收益率快照）
        const positionHistory = computed(() => history.value.filter(p => !p.watchlistOnly && p.value > 0 && Number.isFinite(p.cumReturn)));
        const maxDrawdown = computed(() => computeMaxDrawdown(positionHistory.value));
        const curve = computed(() => {
            const pts = positionHistory.value;
            if (pts.length < 2) return null;
            const ys = pts.map(p => p.cumReturn);
            const minY = Math.min(...ys), maxY = Math.max(...ys);
            const spanY = (maxY - minY) || 1;
            const W = 100, H = 30;
            const coords = pts.map((p, i) => {
                const x = (i / (pts.length - 1)) * W;
                const y = H - ((p.cumReturn - minY) / spanY) * (H - 3) - 1.5;
                return [x, y];
            });
            const line = coords.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)} ${y.toFixed(2)}`).join(' ');
            const area = `${line} L100 ${H} L0 ${H} Z`;
            return { line, area, up: ys[ys.length - 1] >= ys[0], count: pts.length };
        });

        // 每日一份组合快照（同日覆盖）——收益曲线、回撤与收益月历的数据来源
        watch(summary, (s) => {
            if (!serverTimeAnchor || demoMode.value || !s) return;
            let snap = null;
            if (s.pricedCount > 0 && s.totalValue > 0) {
                snap = {
                    date: formatDate(),
                    value: Number(s.totalValue.toFixed(2)),
                    cost: Number(s.totalValuedCost.toFixed(2)),
                    cumProfit: Number(s.totalCumProfit.toFixed(2)),
                    cumReturn: Number(s.totalCumReturn.toFixed(4)),
                    dailyProfit: s.totalDailyProfit !== null ? Number(s.totalDailyProfit.toFixed(2)) : null,
                    dailyReturn: s.totalDailyReturn !== null ? Number(s.totalDailyReturn.toFixed(4)) : null
                };
            } else if (s.isWatchlistOnly && s.valuedCount === holdings.value.length && s.watchlistAvgDailyReturn !== null) {
                snap = {
                    date: formatDate(),
                    value: 0,
                    cost: 0,
                    cumProfit: 0,
                    cumReturn: 0,
                    dailyProfit: null,
                    dailyReturn: Number(s.watchlistAvgDailyReturn.toFixed(4)),
                    watchlistOnly: true
                };
            }
            if (!snap) return;
            const previous = history.value.find(item => item.date === snap.date);
            if (previous && Object.keys(snap).every(key => previous[key] === snap[key])) return;
            const next = upsertHistorySnapshot(history.value, snap);
            history.value = next;
            saveHistory(next);
        });

        function showToast(message, type = 'info') {
            const id = ++toastSeq;
            toasts.value.push({ id, message, type });
            setTimeout(() => { toasts.value = toasts.value.filter(t => t.id !== id); }, 3000);
        }

        async function getEstimateForForm(code) {
            const today = formatDate();
            const cached = selectPreferredFundEstimate(realtimeFundEstimates[code], officialFundNAVs[code], today);
            if (cached?.gsz > 0 && cached.valueDate === today) return cached;
            try {
                const estimate = await fetchFundEstimate(code, item => cacheFundEstimate(code, item));
                return selectPreferredFundEstimate(cached, estimate);
            } catch (err) {
                if (cached?.source === 'official' && cached.gsz > 0) return cached;
                throw err;
            }
        }

        // 累计收益（元）与累计收益率（%）以总投入为桥双向联动，只保留 2 位小数避免来回换算漂移
        function round2(n) { return Math.round(n * 100) / 100; }

        function syncRateFromProfit() {
            const cost = safeNum(form.costAmount);
            form.cumulativeRate = (cost > 0 && form.cumulativeProfit !== '')
                ? String(round2(safeNum(form.cumulativeProfit) / cost * 100)) : '';
        }

        function onCostInput(val) {
            form.costAmount = val;
            syncRateFromProfit();
        }

        function onProfitInput(val) {
            form.cumulativeProfit = val;
            syncRateFromProfit();
        }

        function onRateInput(val) {
            form.cumulativeRate = val;
            const cost = safeNum(form.costAmount);
            if (val === '') form.cumulativeProfit = '';
            else if (cost > 0) form.cumulativeProfit = String(round2(cost * safeNum(val) / 100));
        }

        async function submitForm() {
            const code = form.code.trim();
            if (!code) return showToast('请输入基金代码', 'error');
            if (!/^\d{6}$/.test(code)) return showToast('基金代码应为6位数字', 'error');

            const costAmount = safeNum(form.costAmount);
            const cumulativeProfit = safeNum(form.cumulativeProfit);

            if (costAmount <= 0) return showToast('总投入必须大于 0', 'error');
            if (costAmount + cumulativeProfit <= 0) return showToast('总投入 + 录入累计收益必须大于 0', 'error');

            let nextHolding;
            isUpdating.value = true;
            try {
                await syncServerTime();
                if (!serverTimeAnchor) throw new Error('暂时无法校准服务器时间，请重试');
                updateTradingClock();
                const estimate = await getEstimateForForm(code);
                const previous = editingIndex.value >= 0 ? holdings.value[editingIndex.value] : {};
                nextHolding = { ...buildAmountBasedHolding(code, costAmount, cumulativeProfit, estimate, previous), group: form.group };
            } catch (err) {
                console.warn(err);
                showToast(err.message || '获取净值失败，暂时无法计算', 'error');
                isUpdating.value = false;
                return;
            }
            isUpdating.value = false;

            const replacedDemo = demoMode.value;
            if (demoMode.value) {
                demoMode.value = false;
                holdings.value = loadHoldings();
                editingIndex.value = -1;
            }
            const savedAt = nextHolding.baselineAt;
            if (editingIndex.value >= 0) {
                holdings.value[editingIndex.value] = { ...nextHolding, updatedAt: savedAt };
                showToast('已更新: ' + code, 'success');
            } else {
                const existIdx = holdings.value.findIndex(h => h.code === code);
                if (existIdx >= 0) {
                    if (confirm('该基金已存在，是否更新持仓数据？')) {
                        holdings.value[existIdx] = { ...nextHolding, createdAt: holdings.value[existIdx].createdAt, updatedAt: savedAt };
                        showToast('已更新: ' + code, 'success');
                    } else { return; }
                } else {
                    holdings.value.push({ ...nextHolding, createdAt: savedAt, updatedAt: savedAt });
                    trackEvent('holding_add', { code, isDemo: false });
                    maybeShowPwaPrompt('holding_added');
                    showToast(replacedDemo ? ('已一键替换示例组合并保存: ' + code) : ('已添加: ' + code), 'success');
                }
            }
            saveHoldings(holdings.value);
            resetForm();
            fetchSingle(code);
        }

        function startEdit(index) {
            const h = holdings.value[index];
            const m = metrics.value[index];
            editingIndex.value = index;
            form.code = h.code;
            form.group = h.group || '';
            form.costAmount = h.costAmount || '';
            // 回填当前实际累计收益（按份额反推），而不是建仓时录入的那个初始值
            const derived = resolveBaselineProfit(h, fundEstimates[h.code]);
            form.cumulativeProfit = derived != null ? derived
                : (h.baselineProfit != null ? h.baselineProfit
                : (m && m.hasPosition ? Number(m.cumulativeProfit.toFixed(2)) : ''));
            syncRateFromProfit();
            formOpen.value = true;
            nextTick(() => costInput.value && costInput.value.focus());
        }

        function openCreateForm() {
            editingIndex.value = -1;
            form.code = '';
            form.costAmount = '';
            form.cumulativeProfit = '0';
            form.group = workspace.activeGroup.value === '*' ? '' : workspace.activeGroup.value;
            form.cumulativeRate = '';
            formOpen.value = true;
            nextTick(() => codeInput.value && codeInput.value.focus());
        }

        function resetForm() {
            editingIndex.value = -1;
            form.code = ''; form.costAmount = ''; form.cumulativeProfit = ''; form.cumulativeRate = '';
            formOpen.value = false;
        }

        function recalculateHoldings(silent = false) {
            holdings.value = holdings.value.map(normalizeHoldingRecord);
            if (!demoMode.value) saveHoldings(holdings.value);
            if (!silent) showToast('已整理持仓成本，正在重新估值', 'success');
            refreshAll(silent, !silent);
        }

        function editFirstSuspicious() {
            if (suspiciousHoldings.value.length === 0) return;
            startEdit(suspiciousHoldings.value[0].index);
        }

        function clearSuspiciousHoldings() {
            const count = suspiciousHoldings.value.length;
            if (count === 0) return;
            if (!confirm(`确定清除 ${count} 只旧版误填持仓？清除后可按「基金代码 + 总投入 + 录入累计收益」重新录入。`)) return;
            const suspiciousCodes = new Set(suspiciousHoldings.value.map(item => item.holding.code));
            holdings.value = holdings.value.filter(h => !suspiciousCodes.has(h.code));
            suspiciousCodes.forEach(code => {
                delete fundEstimates[code];
                delete realtimeFundEstimates[code];
                delete officialFundNAVs[code];
                delete realtimeCandidatePool[code];
            });
            resetForm();
            if (!demoMode.value) saveHoldings(holdings.value);
            showToast(`已清除 ${count} 只疑似数据`, 'success');
        }

        function removeHoldingAtIndex(index) {
            if (index < 0 || index >= holdings.value.length) return null;
            const removed = holdings.value[index];
            const code = removed.code;
            holdings.value.splice(index, 1);
            delete fundEstimates[code];
            delete realtimeFundEstimates[code];
            delete officialFundNAVs[code];
            delete realtimeCandidatePool[code];
            if (!demoMode.value) saveHoldings(holdings.value);
            if (editingIndex.value === index) resetForm();
            else if (editingIndex.value > index) editingIndex.value--;
            return removed;
        }

        function deleteFund(index) {
            if (index < 0 || index >= holdings.value.length) return;
            const holding = holdings.value[index];
            const { costAmount } = normalizeHoldingNumbers(holding);
            if (demoMode.value || !(costAmount > 0)) {
                const msg = demoMode.value ? '确定从示例组合中移除该基金？' : '确定移除该自选关注？';
                if (typeof confirm === 'function' && !confirm(msg)) return;
                removeHoldingAtIndex(index);
                showToast('已移出列表', 'info');
                return;
            }
            const metric = metrics.value.find(m => m.code === holding.code);
            const estProfit = metric && metric.hasPosition && metric.hasValuation
                ? roundMoney2(metric.cumulativeProfit)
                : roundMoney2(safeNum(holding.baselineProfit));
            removeTarget.index = index;
            removeTarget.code = holding.code;
            removeTarget.name = (metric && metric.name) || holding.name || `基金${holding.code}`;
            removeTarget.costAmount = roundMoney2(costAmount);
            removeTarget.estimatedProfit = estProfit;
            removeTarget.realizedProfitInput = String(estProfit);
            removeModalOpen.value = true;
        }

        function closeRemoveModal() {
            removeModalOpen.value = false;
            removeTarget.index = -1;
        }

        function confirmClearPosition() {
            const idx = holdings.value.findIndex(h => h.code === removeTarget.code);
            if (idx < 0) {
                closeRemoveModal();
                return false;
            }
            const profitVal = nullableNum(removeTarget.realizedProfitInput);
            if (profitVal === null) {
                showToast('请输入有效的落袋收益金额（亏损填负数）', 'error');
                return false;
            }
            const holding = holdings.value[idx];
            const metric = metrics.value.find(m => m.code === holding.code) || null;
            const rec = createClearedPositionRecord(holding, metric, profitVal, fundNow());
            clearedPositions.value = [rec, ...clearedPositions.value].slice(0, 200);
            saveClearedPositions(clearedPositions.value);
            removeHoldingAtIndex(idx);
            closeRemoveModal();
            showToast(`已清仓归档 ${rec.name} · 落袋 ${formatSignedMoney(rec.realizedProfit)} 已计入累计总收益`, 'success');
            return true;
        }

        function confirmHardDeletePosition() {
            const idx = holdings.value.findIndex(h => h.code === removeTarget.code);
            const label = removeTarget.name || removeTarget.code;
            if (idx >= 0) removeHoldingAtIndex(idx);
            closeRemoveModal();
            showToast(`已彻底删除 ${label}（不计入历史收益）`, 'info');
            return true;
        }

        function openClearedModal() {
            clearedModalOpen.value = true;
        }

        function closeClearedModal() {
            clearedModalOpen.value = false;
        }

        function restoreClearedPosition(id) {
            const recIdx = clearedPositions.value.findIndex(r => r && r.id === id);
            if (recIdx < 0) return false;
            const rec = clearedPositions.value[recIdx];
            if (demoMode.value) {
                demoMode.value = false;
                holdings.value = loadHoldings();
            }
            if (holdings.value.some(h => h.code === rec.code)) {
                showToast('该基金已在当前持仓中，请直接编辑合并', 'info');
                return false;
            }
            if (!rec.snapshot) {
                showToast('该条历史清仓记录缺少原始持仓快照，请手工重新录入', 'error');
                return false;
            }
            const restored = normalizeHoldingRecord(rec.snapshot);
            holdings.value.push(restored);
            saveHoldings(holdings.value);
            clearedPositions.value = clearedPositions.value.filter(r => r && r.id !== id);
            saveClearedPositions(clearedPositions.value);
            showToast(`已撤销清仓，${rec.name} 已恢复至当前持仓`, 'success');
            refreshAll();
            return true;
        }

        function deleteClearedRecord(id) {
            clearedPositions.value = clearedPositions.value.filter(r => r && r.id !== id);
            saveClearedPositions(clearedPositions.value);
            showToast('已删除该条清仓记录', 'info');
        }

        function fetchSingle(code) {
            fetchFundEstimate(code, item => cacheFundEstimate(code, item)).then(data => {
                dataStatus.value = data.source === 'official'
                    ? (data.valueDate === formatDate() ? '当日官方净值' : '最新官方净值')
                    : '当日实时估算';
                const h = holdings.value.find(h => h.code === code);
                if (h && !h.name && data.name) { h.name = data.name; saveHoldings(holdings.value); }
            }).catch(err => { console.warn(err.message); });
        }

        async function refreshAll(silent = false, forceOfficial = false, isRetry = false) {
            if (holdings.value.length === 0 || fundRefreshInFlight) return;
            fundRefreshInFlight = true;
            if (!silent) isUpdating.value = true;

            const codes = holdings.value.map(h => h.code);
            const freshCodes = new Set();
            const receivedKinds = new Map(codes.map(code => [code, new Set()]));
            const today = formatDate();

            try {
                // 1. 并发启动官方净值查询（非阻塞主源与备用源）
                const officialAttemptAt = fundNow();
                let officialPromise = null;
                let officialSnapshotPromise = Promise.resolve(officialFundNAVs);
                if (shouldRefreshOfficial(lastOfficialAttemptAt, officialAttemptAt, forceOfficial)) {
                    lastOfficialAttemptAt = officialAttemptAt;
                    officialPromise = fetchOfficialEstimates(codes).then(estimates => {
                        codes.forEach(code => applyFundEstimate(code, estimates && estimates[code]));
                        return estimates || {};
                    }).catch(err => {
                        console.warn('官方净值获取失败:', err);
                        return {};
                    });
                    officialSnapshotPromise = officialPromise;
                } else {
                    codes.forEach(code => {
                        const estimate = officialFundNAVs[code];
                        if (estimate && estimate.source === 'official'
                            && fundNow() - safeNum(estimate.fetchedAt) < OFFICIAL_REFRESH_INTERVAL) {
                            receivedKinds.get(code).add('official');
                        }
                    });
                }

                // 辅助函数：更新单只基金估值
                function applyFundEstimate(code, data) {
                    if (!data) return;
                    cacheFundEstimate(code, data, today);
                    receivedKinds.get(code).add(data.source === 'official' ? 'official' : 'estimate');
                }

                // 判断估值是否延迟（>= 90 秒）
                function isDelayedEstimate(est) {
                    if (!est) return true;
                    if (est.valueDate !== today) return true;
                    const ts = parseEstimateTimestamp(est.gztime || est.estTime);
                    if (!ts) return false;
                    return (fundNow() - ts) >= ESTIMATE_DELAY_THRESHOLD;
                }

                // 2. 备用源调度
                const fallbackPromises = new Map();
                function triggerFallback(code) {
                    if (!isTradingTime.value || fallbackPromises.has(code)) return;
                    const sources = [fetchRealtimeEstimate];
                    if (code === DAYFUND_FUND_CODE) sources.push(fetchDayfundEstimate);
                    const p = Promise.all(sources.map(fetchEstimate => Promise.resolve().then(() => fetchEstimate(code))
                        .then(fallbackData => {
                            if (fallbackData) {
                                applyFundEstimate(code, fallbackData);
                            }
                        })
                        .catch(err => {
                            console.warn(`基金 ${code} 备用估值获取失败:`, err);
                        })));
                    fallbackPromises.set(code, p);
                }

                // 分时接口与批量快照并行，逐只应用更新的数据，不等待其他基金。
                const intradayPromises = codes.map(code => fetchSinaIntradayEstimate(code)
                    .then(data => applyFundEstimate(code, data))
                    .catch(err => console.warn(`基金 ${code} 新浪分时估值获取失败:`, err)));

                // 2.5 智能分类型穿透估值（与新浪并发启动，复用官方净值请求不重复发请求）
                const smartPromise = isTradingTime.value
                    ? fetchSmartFundEstimates(codes, {
                        baseEstimates: { ...officialFundNAVs, ...fundEstimates },
                        officialPromise: officialSnapshotPromise,
                        fetchMissingOfficial: false,
                        marketOpen: isTradingTime.value,
                        triggerCalibration: true
                    }).then(smartMap => {
                        codes.forEach(code => {
                            if (smartMap && smartMap[code]) applyFundEstimate(code, smartMap[code]);
                        });
                    }).catch(err => console.warn('智能穿透估值失败:', err))
                    : Promise.resolve();

                // 3. 批量快照查询与超时调度（若 800ms 内未响应，立即拉取备用源）
                const PRIMARY_GRACE_MS = 800;
                let primaryResolved = false;
                const graceTimer = setTimeout(() => {
                    if (!primaryResolved && isTradingTime.value) {
                        codes.forEach(code => triggerFallback(code));
                    }
                }, PRIMARY_GRACE_MS);

                const primaryPromise = Promise.resolve().then(() => fetchSinaEstimates(codes))
                    .then(sinaEstimates => {
                        primaryResolved = true;
                        clearTimeout(graceTimer);
                        (codes || []).forEach(code => {
                            const sinaData = sinaEstimates && sinaEstimates[code];
                            if (sinaData) {
                                applyFundEstimate(code, sinaData);
                                if (isDelayedEstimate(sinaData)) {
                                    triggerFallback(code);
                                }
                            } else {
                                triggerFallback(code);
                            }
                        });
                    })
                    .catch(err => {
                        primaryResolved = true;
                        clearTimeout(graceTimer);
                        console.warn('新浪估值获取失败:', err);
                        codes.forEach(code => triggerFallback(code));
                    });

                // 4. 等待主源及已触发的备用源
                await Promise.all([primaryPromise, smartPromise, ...intradayPromises]);
                if (fallbackPromises.size > 0) {
                    await Promise.allSettled(Array.from(fallbackPromises.values()));
                }

                // 5. 官方净值已在返回时应用，此处只等待查询完成。
                if (officialPromise) await officialPromise;

                // 6. 整理 stale 标记与基金名称
                codes.forEach(code => {
                    const estimate = fundEstimates[code];
                    if (estimate) {
                        const kind = estimate.source === 'official' ? 'official' : 'estimate';
                        if (receivedKinds.get(code).has(kind)) freshCodes.add(code);
                        estimate.isStale = !freshCodes.has(code);
                    }
                    const h = holdings.value.find(item => item.code === code);
                    if (h && !h.name && estimate && estimate.name) h.name = estimate.name;
                });

                const staleCodes = metrics.value.filter(metric => metric.isStale).map(metric => metric.code);
                const unavailableCodes = codes.filter(code => !freshCodes.has(code) && !fundEstimates[code]);
                const failCount = staleCodes.length + unavailableCodes.length;
                const freshData = codes.filter(code => freshCodes.has(code)).map(code => fundEstimates[code]).filter(Boolean);
                const realtimeTotal = freshData.filter(item => item.source !== 'official').length;
                const officialCount = freshData.filter(item => item.source === 'official').length;
                const officialTodayCount = freshData.filter(item =>
                    item.source === 'official' && item.valueDate === formatDate()
                ).length;
                const freshStatus = realtimeTotal > 0
                    ? (officialCount > 0 ? '实时估算 / 官方净值' : '当日实时估算')
                    : (officialCount > 0
                        ? (officialTodayCount > 0 ? '当日官方净值' : '最新官方净值')
                        : '数据不可用');
                dataStatus.value = freshData.length > 0
                    ? freshStatus + (staleCodes.length > 0 ? ` · ${staleCodes.length}只旧数据` : '')
                    : (staleCodes.length > 0 ? '刷新失败 · 显示旧数据' : '数据不可用');

                if (!demoMode.value) saveHoldings(holdings.value);
                // 自动重试机制：若处于交易时段且全部刷新失败，1.5秒后自动静默重试一次
                if (!isRetry && isTradingTime.value && freshCodes.size === 0 && staleCodes.length > 0) {
                    setTimeout(() => {
                        refreshAll(true, false, true);
                    }, 1500);
                }

                if (!silent) {
                    if (failCount > 0 && failCount < codes.length) showToast(`${failCount} 只基金当前显示过期或旧数据`, 'error');
                    else if (failCount === codes.length && staleCodes.length > 0) showToast('行情时间较旧，当前保留已有数据', 'error');
                    else if (failCount === codes.length) showToast('所有基金获取失败，请检查网络', 'error');
                    else if (realtimeTotal === 0) showToast(`已刷新，当前显示${dataStatus.value}`, 'info');
                    else showToast('刷新完成', 'success');
                }
            } finally {
                if (!silent) isUpdating.value = false;
                fundRefreshInFlight = false;
            }
        }
        async function refreshMarket(silent = false) {
            if (isMarketUpdating.value) return;
            isMarketUpdating.value = true;
            isMarketInitialFetching.value = true;
            hotBoardSyncProgress.done = 0;
            hotBoardSyncProgress.total = HOT_FUNDS_CATALOG.length;
            hotBoardSyncProgress.refining = false;

            const handleBoardProgress = ({ board, estimates, phase, done, total }) => {
                if (phase === 'progress') {
                    hotBoardSyncProgress.done = Number(done || 0);
                    hotBoardSyncProgress.total = Number(total || HOT_FUNDS_CATALOG.length);
                    return;
                }
                if (estimates) {
                    Object.entries(estimates).forEach(([code, est]) => {
                        boardEstimates[code] = est;
                        if (est.source === 'official') {
                            const prevOff = officialFundNAVs[code];
                            const nextOff = selectPreferredFundEstimate(prevOff, est, formatDate());
                            if (nextOff) officialFundNAVs[code] = nextOff;
                        }
                    });
                }
                if (Array.isArray(board) && board.some(row => row.hasData)) {
                    hotBoard.value = board;
                    hotBoardUpdatedAt.value = new Date(fundNow());
                    hotBoardError.value = '';
                    hotBoardInitialLoading.value = false;
                    hotBoardDataSource.value = 'live';
                }
                if (phase === 1) {
                    isMarketInitialFetching.value = false;
                    hotBoardSyncProgress.refining = true;
                }
            };

            const indexTask = fetchIndexQuotes().then(quotes => {
                indexQuotes.value = quotes;
                indexUpdatedAt.value = new Date(fundNow());
                indexError.value = '';
                if (quotes && quotes._stale) {
                    const labelTime = quotes._displayTime
                        || (quotes._cachedAt && quotes._cachedAt.length >= 16 ? quotes._cachedAt.slice(11, 16) : '')
                        || (quotes._cachedAtMs ? formatTime(new Date(quotes._cachedAtMs)) : '');
                    indexCacheBanner.value = labelTime ? `行情缓存兜底 ${labelTime}` : '行情缓存兜底';
                } else {
                    indexCacheBanner.value = '';
                }
                if (Array.isArray(quotes) && quotes.some(q => q && q.hasData && q.turnoverYuan > 0)) {
                    ensureMarketTurnoverHistory();
                }
                return { ok: true };
            }).catch(err => {
                console.warn('大盘指数获取失败:', err);
                const cached = loadIndexQuotesCache();
                if (cached) {
                    indexQuotes.value = cached;
                    indexError.value = '';
                    indexCacheBanner.value = cached._cachedAtMs
                        ? `行情缓存兜底 ${formatTime(new Date(cached._cachedAtMs))}`
                        : '行情缓存兜底';
                    return { ok: true };
                }
                indexError.value = '指数暂不可用';
                return { ok: false };
            });

            const boardTask = fetchHotFundBoard(HOT_FUNDS_CATALOG, handleBoardProgress).then(board => {
                if (board && board.some(row => row.hasData)) {
                    hotBoard.value = board;
                    hotBoardUpdatedAt.value = new Date(fundNow());
                    hotBoardError.value = '';
                    hotBoardDataSource.value = 'live';
                }
                return { ok: true };
            }).catch(err => {
                if (!hotBoard.value.some(row => row.hasData)) {
                    console.warn('热门基金估值获取失败:', err);
                    hotBoardError.value = '估值暂不可用';
                }
                return { ok: false };
            });

            const [boardResult, indexResult] = await Promise.all([boardTask, indexTask]);
            hotBoardInitialLoading.value = false;
            isMarketInitialFetching.value = false;
            hotBoardSyncProgress.refining = false;

            if (!silent) {
                const hasError = !indexResult.ok || !boardResult.ok || Boolean(hotBoardError.value);
                showToast(hasError ? '部分市场数据获取失败' : '市场数据已刷新', hasError ? 'error' : 'success');
            }
            isMarketUpdating.value = false;
        }

        async function refreshDashboard() {
            if (isUpdating.value || isMarketInitialFetching.value) return;
            if (needsServerTimeResync()) {
                await syncServerTime();
                updateTradingClock();
            }
            if (holdings.value.length === 0) {
                await refreshMarket(false);
                return;
            }
            await Promise.all([
                refreshAll(false, true),
                refreshMarket(true)
            ]);
        }

        function checkTradingTime() {
            const now = beijingDate(currentTime.value);
            const day = now.getUTCDay();
            if (day === 0 || day === 6) { isTradingTime.value = false; return; }
            const hhmm = now.getUTCHours() * 100 + now.getUTCMinutes();
            isTradingTime.value = (hhmm >= 900 && hhmm <= 1130) || (hhmm >= 1300 && hhmm <= 1600);
        }

        function updateTradingClock() {
            serverTimeSynced.value = isServerTimeSynced();
            currentTime.value = new Date(fundNow());
            checkTradingTime();
        }

        function getFundRefreshInterval() {
            const day = beijingDate(currentTime.value).getUTCDay();
            if (day === 0 || day === 6) return 30 * 60 * 1000;
            if (isTradingTime.value) return 10 * 1000;
            return 5 * 60 * 1000;
        }

        function getMarketRefreshInterval() {
            const day = beijingDate(currentTime.value).getUTCDay();
            if (day === 0 || day === 6) return 30 * 60 * 1000;
            if (isTradingTime.value) return 30 * 1000;
            return 5 * 60 * 1000;
        }

        function stopAutoRefresh() {
            if (fundRefreshTimer) clearInterval(fundRefreshTimer);
            if (marketRefreshTimer) clearInterval(marketRefreshTimer);
            fundRefreshTimer = null;
            marketRefreshTimer = null;
            currentFundInterval = 0;
            currentMarketInterval = 0;
        }

        function startAutoRefresh() {
            if (document.hidden) {
                stopAutoRefresh();
                return;
            }
            const fundInterval = getFundRefreshInterval();
            const marketInterval = getMarketRefreshInterval();

            if (fundRefreshTimer && fundInterval !== currentFundInterval) {
                clearInterval(fundRefreshTimer);
                fundRefreshTimer = null;
            }
            if (!fundRefreshTimer) {
                currentFundInterval = fundInterval;
                fundRefreshTimer = setInterval(() => {
                    refreshAll(true);
                    workspace.refreshDetailQuotes();
                }, fundInterval);
            }

            if (marketRefreshTimer && marketInterval !== currentMarketInterval) {
                clearInterval(marketRefreshTimer);
                marketRefreshTimer = null;
            }
            if (!marketRefreshTimer) {
                currentMarketInterval = marketInterval;
                marketRefreshTimer = setInterval(() => {
                    refreshMarket(true);
                }, marketInterval);
            }
        }

        async function handleVisibilityChange() {
            if (document.hidden) {
                stopAutoRefresh();
                return;
            }
            await syncServerTime();
            if (!clockTimer || document.hidden) return;
            updateTradingClock();
            if (holdings.value.length > 0) refreshAll(true);
            refreshMarket(true);
            startAutoRefresh();
        }

        function formatTime(date) {
            if (!date) return '';
            return beijingDate(date).toISOString().slice(11, 19);
        }

        function getMergedFundCatalogPairs() {
            const seen = new Set();
            const merged = [];
            for (const item of HOT_FUNDS_CATALOG) {
                if (!seen.has(item.code)) {
                    seen.add(item.code);
                    merged.push([item.code, item.name]);
                }
            }
            for (const h of holdings.value) {
                if (h?.code && h?.name && !seen.has(h.code)) {
                    seen.add(h.code);
                    merged.push([h.code, h.name]);
                }
            }
            for (const pair of fundNameIndexPairs.value) {
                if (Array.isArray(pair) && pair[0] && pair[1] && !seen.has(pair[0])) {
                    seen.add(pair[0]);
                    merged.push(pair);
                }
            }
            return merged;
        }

        function ensureFundNameIndex() {
            if (fundNameIndexPairs.value.length > 0) return Promise.resolve(getMergedFundCatalogPairs());
            if (fundNameIndexPromise) return fundNameIndexPromise;
            fundNameIndexPromise = fetch('/zh/fund-name-index.json', { cache: 'force-cache' })
                .then(res => (res.ok ? res.json() : null))
                .then(payload => {
                    if (payload && Array.isArray(payload.funds)) {
                        fundNameIndexPairs.value = payload.funds;
                    }
                    return getMergedFundCatalogPairs();
                })
                .catch(() => getMergedFundCatalogPairs())
                .finally(() => { fundNameIndexPromise = null; });
            return fundNameIndexPromise;
        }

        function buildCurrentMatcher() {
            if (!p1) return null;
            return p1.buildFundNameMatcher(getMergedFundCatalogPairs(), HOT_FUNDS_CATALOG.map(h => h.code));
        }

        const ocrSelectedValidCount = computed(() => {
            if (!p1) return 0;
            return ocrRows.value.filter(row => {
                if (!row.selected || !/^\d{6}$/.test(String(row.code || '').trim())) return false;
                return p1.deriveHoldingAmounts(row, ocrAmountMode.value, { allowWatchlist: true }).valid;
            }).length;
        });

        function openOcrImport(initialTab = 'screenshot') {
            ocrError.value = '';
            ocrDragOver.value = false;
            ocrInputTab.value = initialTab === 'text' ? 'text' : 'screenshot';
            ocrImportOpen.value = true;
            ensureFundNameIndex();
        }

        function closeOcrImport() {
            if (ocrImporting.value) return;
            ocrImportOpen.value = false;
            ocrDragOver.value = false;
        }

        function switchFormToOcrImport(initialTab = 'screenshot') {
            resetForm();
            openOcrImport(initialTab);
        }

        function triggerOcrFilePicker() {
            if (ocrFileInput.value) ocrFileInput.value.click();
        }

        async function runOcrOnFiles(files) {
            const imgs = [...(files || [])].filter(f => f && (!f.type || f.type.startsWith('image/'))).slice(0, 5);
            if (!imgs.length || !p1) {
                if (!imgs.length) ocrError.value = '请选择有效的持仓截图图片（PNG/JPG/WebP）';
                return;
            }
            ocrInputTab.value = 'screenshot';
            ocrBusy.value = true;
            ocrProgress.value = 5;
            ocrProgressLabel.value = '正在准备全市场基金索引…';
            ocrError.value = '';
            try {
                const catalog = await ensureFundNameIndex();
                const res = await p1.runLocalScreenshotOcr(imgs, {
                    catalog,
                    preferredCodes: HOT_FUNDS_CATALOG.map(h => h.code),
                    onProgress: ({ progress, label }) => {
                        ocrProgress.value = progress;
                        ocrProgressLabel.value = label;
                    }
                });
                if (!res.rows.length) {
                    ocrError.value = '未从截图中识别出基金条目，请裁剪保留清晰的「基金名称 / 金额 / 收益」区域，或切换到文本批量粘贴。';
                } else {
                    const existing = new Set(ocrRows.value.map(r => r.code).filter(Boolean));
                    for (const r of res.rows) {
                        if (r.code && existing.has(r.code)) continue;
                        if (r.code) existing.add(r.code);
                        ocrRows.value.push(r);
                    }
                    showToast(`本机识别出 ${res.rows.length} 只基金，请核对后导入`, 'success');
                }
            } catch (err) {
                console.warn(err);
                ocrError.value = err?.message || '本机 OCR 识别失败，请检查截图或使用文本粘贴。';
            } finally {
                ocrBusy.value = false;
            }
        }

        function onOcrFilesChange(event) {
            const files = event?.target?.files;
            if (files && files.length) runOcrOnFiles(files);
            if (event?.target) event.target.value = '';
        }

        function onOcrDrop(event) {
            ocrDragOver.value = false;
            const files = event?.dataTransfer?.files;
            if (files && files.length) runOcrOnFiles(files);
        }

        function handleOcrPaste(event) {
            if (!ocrImportOpen.value || ocrInputTab.value !== 'screenshot' || ocrBusy.value) return;
            const items = event?.clipboardData?.items || [];
            const files = [];
            for (const it of items) {
                if (it.kind === 'file' && it.type.startsWith('image/')) {
                    const f = it.getAsFile();
                    if (f) files.push(f);
                }
            }
            if (files.length) {
                event.preventDefault();
                runOcrOnFiles(files);
            }
        }

        async function parsePastedHoldingsText() {
            if (!p1) return;
            ocrError.value = '';
            await ensureFundNameIndex();
            const matcher = buildCurrentMatcher();
            const parsed = p1.parseTextHoldings(ocrPasteText.value, matcher);
            if (!parsed.length) {
                ocrError.value = '未能识别出基金代码或名称，支持粘贴多个 6 位代码（如 005827 012414 000216）或「代码 金额 收益」格式。';
                return;
            }
            ocrRows.value = parsed;
            showToast(`已解析 ${parsed.length} 条待导入记录`, 'success');
        }

        function clearOcrRows() {
            ocrRows.value = [];
            ocrError.value = '';
        }

        function addBlankOcrRow() {
            ocrRows.value.push({
                id: `ocr-manual-${Date.now()}-${ocrRows.value.length}`,
                rawName: '',
                code: '',
                name: '',
                candidates: [],
                score: 0,
                confidence: 'low',
                amount: '',
                profit: 0,
                rate: null,
                selected: true
            });
        }

        function removeOcrRow(idx) {
            ocrRows.value.splice(idx, 1);
        }

        function onOcrCodeInput(row) {
            const code = String(row.code || '').replace(/\D/g, '').slice(0, 6);
            row.code = code;
            if (/^\d{6}$/.test(code)) {
                const matcher = buildCurrentMatcher();
                const hit = matcher ? matcher.get(code) : null;
                if (hit) {
                    row.name = hit.name;
                    row.confidence = 'high';
                    row.score = 100;
                } else {
                    const hot = HOT_FUNDS_CATALOG.find(h => h.code === code);
                    row.name = hot ? hot.name : (publicFundNames[code] || `基金 ${code}`);
                    row.confidence = 'medium';
                }
            }
        }

        function applyOcrCandidate(row, code) {
            row.code = code;
            onOcrCodeInput(row);
        }

        function isHoldingDuplicate(code) {
            return /^\d{6}$/.test(String(code || '')) && holdings.value.some(h => h.code === code);
        }

        function previewOcrRowStatus(row) {
            if (!p1) return { valid: false, text: '—' };
            if (!/^\d{6}$/.test(String(row.code || '').trim())) {
                return { valid: false, text: '需填 6 位代码' };
            }
            const derived = p1.deriveHoldingAmounts(row, ocrAmountMode.value, { allowWatchlist: true });
            if (!derived.valid) return { valid: false, text: derived.error };
            if (derived.isWatchlistOnly) return { valid: true, text: '仅自选（0 金额）' };
            return { valid: true, text: `投入 ${formatMoney(derived.costAmount)}` };
        }

        async function confirmOcrImport() {
            if (!p1 || ocrImporting.value) return;
            const picked = [];
            const seen = new Set();
            for (const row of ocrRows.value) {
                const code = String(row.code || '').trim();
                if (!row.selected || !/^\d{6}$/.test(code) || seen.has(code)) continue;
                const derived = p1.deriveHoldingAmounts(row, ocrAmountMode.value, { allowWatchlist: true });
                if (!derived.valid) continue;
                seen.add(code);
                picked.push({ row, code, ...derived });
            }
            if (!picked.length) {
                showToast('没有可导入的有效基金行，请核对代码和金额', 'error');
                return;
            }
            ocrImporting.value = true;
            try {
                await syncServerTime();
                updateTradingClock();
                const codes = picked.map(x => x.code);
                const estMap = {};
                for (let i = 0; i < codes.length; i += 30) {
                    const chunk = codes.slice(i, i + 30);
                    const [offRes, sinaRes] = await Promise.allSettled([
                        fetchOfficialEstimates(chunk),
                        fetchSinaEstimates(chunk)
                    ]);
                    if (offRes.status === 'fulfilled' && offRes.value) {
                        Object.entries(offRes.value).forEach(([c, v]) => { estMap[c] = v; });
                    }
                    if (sinaRes.status === 'fulfilled' && sinaRes.value) {
                        Object.entries(sinaRes.value).forEach(([c, v]) => {
                            estMap[c] = selectPreferredFundEstimate(estMap[c] || null, v, formatDate()) || v;
                        });
                    }
                }
                const missingCodes = picked.filter(item => !item.isWatchlistOnly && !(estMap[item.code]?.gsz > 0)).map(x => x.code);
                for (const code of missingCodes) {
                    try {
                        const est = await getEstimateForForm(code);
                        if (est) estMap[code] = est;
                    } catch {}
                }

                if (demoMode.value) {
                    demoMode.value = false;
                    holdings.value = loadHoldings();
                }

                let added = 0;
                let updated = 0;
                let skipped = 0;
                for (const item of picked) {
                    const est = estMap[item.code] || fundEstimates[item.code] || boardEstimates[item.code] || officialFundNAVs[item.code] || null;
                    const existIdx = holdings.value.findIndex(h => h.code === item.code);
                    const prev = existIdx >= 0 ? holdings.value[existIdx] : {};
                    if (existIdx >= 0 && !ocrOverwriteExisting.value) {
                        skipped++;
                        continue;
                    }
                    if (item.isWatchlistOnly) {
                        const watchName = (est && est.name) || item.row.name || resolveFundName(item.code);
                        const nowIso = new Date(fundNow()).toISOString();
                        const watchRec = {
                            code: item.code,
                            name: watchName,
                            shares: 0,
                            costPrice: 0,
                            costAmount: 0,
                            group: existIdx >= 0 ? (prev.group || '') : '',
                            createdAt: existIdx >= 0 ? (prev.createdAt || nowIso) : nowIso,
                            updatedAt: nowIso
                        };
                        if (est) cacheFundEstimate(item.code, est);
                        if (existIdx >= 0) {
                            holdings.value[existIdx] = watchRec;
                            updated++;
                        } else {
                            holdings.value.push(watchRec);
                            if (added === 0) {
                                trackEvent('holding_add', { code: item.code, isDemo: false });
                                maybeShowPwaPrompt('holding_added');
                            }
                            added++;
                        }
                        continue;
                    }
                    if (!est || !(resolveBasisNAV(est) > 0)) {
                        skipped++;
                        continue;
                    }
                    const enrichedEst = { ...est, name: est.name || item.row.name || resolveFundName(item.code) };
                    const nextRec = buildAmountBasedHolding(item.code, item.costAmount, item.cumulativeProfit, enrichedEst, prev);
                    if (existIdx >= 0) {
                        holdings.value[existIdx] = { ...nextRec, group: prev.group || '', createdAt: prev.createdAt || nextRec.baselineAt, updatedAt: nextRec.baselineAt };
                        updated++;
                    } else {
                        holdings.value.push({ ...nextRec, group: '', createdAt: nextRec.baselineAt, updatedAt: nextRec.baselineAt });
                        if (added === 0) {
                            trackEvent('holding_add', { code: item.code, isDemo: false });
                            maybeShowPwaPrompt('holding_added');
                        }
                        added++;
                    }
                }

                if (added + updated > 0) {
                    saveHoldings(holdings.value);
                    ocrImportOpen.value = false;
                    ocrRows.value = [];
                    ocrPostImportBanner.value = { added, updated, skipped };
                    refreshAll(true, true);
                    showToast(`导入完成：新增 ${added} 只，更新 ${updated} 只${skipped ? `，跳过 ${skipped} 只` : ''}`, 'success');
                } else {
                    showToast(`未能导入（跳过 ${skipped} 只；若已存在请勾选覆盖）`, 'error');
                }
            } catch (err) {
                console.warn(err);
                showToast(err?.message || '批量导入失败，请稍后重试', 'error');
            } finally {
                ocrImporting.value = false;
            }
        }

        function exportHoldingsJsonDirect() {
            markBackupOrSyncDone();
            if (typeof workspace.downloadBackup === 'function') {
                workspace.downloadBackup();
                return;
            }
            try {
                const payload = {
                    version: 1,
                    exportedAt: new Date(fundNow()).toISOString(),
                    holdings: holdings.value,
                    groups: workspace.groups ? workspace.groups.value : [],
                    clearedPositions: clearedPositions.value
                };
                const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `持仓视界-本机备份-${formatDate(currentTime.value)}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
                showToast('已导出本机持仓 JSON 备份', 'success');
            } catch {
                workspace.openWorkspaceDialog('backup');
            }
        }

        function redrawReportCanvas() {
            if (!reportCardOpen.value || !reportCanvas.value) return;
            if (reportCardTab.value === 'fund') {
                if (p1 && singleFundCardData.value) {
                    p1.renderSingleFundCardCanvas(reportCanvas.value, singleFundCardData.value, {
                        theme: reportCardTheme.value
                    });
                }
                return;
            }
            if (reportCardTab.value === 'meditation') {
                if (p2) {
                    p2.renderMeditationCardCanvas(reportCanvas.value, {
                        date: formatDate(currentTime.value),
                        alias: zenProfile.value.alias,
                        roomName: meditationRoomName.value,
                        liveCount: meditationPresence.roomLiveCount,
                        todayCompleted: meditationPresence.todayCompleted,
                        resistedCount: zenProfile.value.resistedCount,
                        threeLines: calmThreeLines.value
                    }, { theme: reportCardTheme.value });
                }
                return;
            }
            if (reportCardTab.value === 'dca108') {
                if (p2) {
                    p2.renderDca108CardCanvas(reportCanvas.value, {
                        date: formatDate(currentTime.value),
                        alias: zenProfile.value.alias,
                        stats: dca108Stats.value
                    }, { theme: reportCardTheme.value, hideAmounts: reportCardHideAmounts.value });
                }
                return;
            }
            if (!p1) return;
            if (reportCardTab.value === 'evening') {
                p1.renderEveningRevealCanvas(reportCanvas.value, eveningReveal.value, {
                    theme: reportCardTheme.value,
                    hideAmounts: reportCardHideAmounts.value
                });
            } else {
                p1.renderClosingReportCanvas(reportCanvas.value, closingReportData.value, {
                    theme: reportCardTheme.value
                });
            }
        }

        async function hydratePortfolioOverlapForCard() {
            const topCodes = metrics.value
                .slice()
                .sort((a, b) => (b.currentValue || b.costAmount || 0) - (a.currentValue || a.costAmount || 0))
                .slice(0, 8)
                .map(m => m.code);
            const missingDisclosures = topCodes.filter(c => !(workspace.detailCache[c]?.disclosure || getCachedStructuralProfile(c)?.disclosure));
            const needMarket = !benchmark.value;
            if (!missingDisclosures.length && !needMarket) return;
            reportOverlapLoading.value = true;
            try {
                const tasks = missingDisclosures.map(async code => {
                    if (!workspace.detailCache[code]) workspace.detailCache[code] = {};
                    try {
                        const payload = await fetchFundMobileData('FundMNInverstPosition', code);
                        workspace.detailCache[code].disclosure = normalizeFundHoldings(payload);
                    } catch {}
                });
                if (needMarket) tasks.push(refreshMarket(true));
                await Promise.allSettled(tasks);
            } finally {
                reportOverlapLoading.value = false;
                nextTick(redrawReportCanvas);
            }
        }

        function openReportCard(tab = 'closing') {
            const validTabs = ['fund', 'closing', 'evening', 'meditation', 'dca108'];
            const nextTab = validTabs.includes(tab) ? tab : 'closing';
            if ((nextTab === 'closing' || nextTab === 'evening') && !holdings.value.length) {
                showToast('请先添加持仓或载入示例持仓后再生成估值/对账卡片', 'info');
                return;
            }
            reportCardTab.value = nextTab;
            reportCardOpen.value = true;
            trackEvent('share_click', { code: nextTab === 'fund' ? singleFundCardCode.value : (workspace.detailCode.value || '') });
            nextTick(redrawReportCanvas);
            if (nextTab === 'closing') hydratePortfolioOverlapForCard();
        }

        function openTodayCard(tab = 'closing') {
            reportCardHideAmounts.value = true;
            openReportCard(tab === 'evening' ? 'evening' : 'closing');
        }

        function openSingleFundTodayCard(code) {
            const clean = String(code || workspace.detailCode.value || '').trim();
            if (!/^\d{6}$/.test(clean)) return;
            singleFundCardCode.value = clean;
            reportCardHideAmounts.value = true;
            openReportCard('fund');
        }

        function closeReportCard() {
            reportCardOpen.value = false;
        }

        function downloadReportCard() {
            if (!reportCanvas.value) return;
            redrawReportCanvas();
            const link = document.createElement('a');
            const prefixMap = {
                fund: `持仓视界-今日卡-${singleFundCardCode.value || '单基'}`,
                closing: isPostCloseSession.value ? '持仓视界-收盘估值卡' : '持仓视界-盘中估值卡',
                evening: '持仓视界-今日对账卡',
                meditation: '持仓视界-静坐留念',
                dca108: '持仓视界-定投108挑战'
            };
            const namePrefix = prefixMap[reportCardTab.value] || '持仓视界-日报卡';
            link.download = `${namePrefix}-${formatDate(currentTime.value)}.png`;
            link.href = reportCanvas.value.toDataURL('image/png');
            document.body.appendChild(link);
            link.click();
            link.remove();
            trackEvent('share_click', { code: workspace.detailCode.value || '' });
            showToast('已下载高清日报卡片 PNG', 'success');
        }

        async function copyReportCardImage() {
            if (!reportCanvas.value || !navigator?.clipboard?.write || typeof ClipboardItem === 'undefined') {
                showToast('当前浏览器不支持一键复制图片，请点击「下载高清 PNG」', 'info');
                return;
            }
            redrawReportCanvas();
            try {
                const blob = await new Promise(resolve => reportCanvas.value.toBlob(resolve, 'image/png'));
                if (!blob) throw new Error('生成图片失败');
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                trackEvent('share_click', { code: workspace.detailCode.value || '' });
                showToast('日报卡片图片已复制到剪贴板', 'success');
            } catch {
                showToast('浏览器未授予剪贴板图片权限，请直接点击「下载高清 PNG」', 'info');
            }
        }

        async function copyReportCardText() {
            const text = activeReportText.value;
            if (!text) return;
            try {
                await navigator.clipboard.writeText(text);
                trackEvent('share_click', { code: workspace.detailCode.value || '' });
                showToast('文字战报已复制到剪贴板', 'success');
            } catch {
                showToast('请手动全选下方文本框复制', 'info');
            }
        }

        // ===== P2 回撤静坐室与定投 108 交互 =====
        function applyMeditationPresence(data) {
            if (!data || !data.ok) return;
            meditationPresence.roomLiveCount = Number(data.roomLiveCount || 0);
            meditationPresence.totalLiveCount = Number(data.totalLiveCount || 0);
            meditationPresence.todayCompleted = Number(data.todayCompleted || 0);
            meditationPresence.totalCompleted = Number(data.totalCompleted || 0);
            if (Array.isArray(data.sitters)) meditationPresence.sitters = data.sitters;
        }

        async function fetchMeditationStatus() {
            try {
                const res = await fetch('/api/meditation/status', { cache: 'no-store' });
                if (res.ok) applyMeditationPresence(await res.json());
            } catch {}
        }

        async function sendMeditationHeartbeat() {
            if (!meditationOpen.value) return;
            const room = meditationRoomCode.value || 'all';
            const est = room !== 'all' ? (fundEstimates[room] || boardEstimates[room]) : null;
            try {
                const res = await fetch('/api/meditation/heartbeat', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    cache: 'no-store',
                    body: JSON.stringify({
                        sid: zenProfile.value.sid,
                        room,
                        alias: zenProfile.value.alias,
                        avatar: zenProfile.value.avatar,
                        pct: est && Number.isFinite(Number(est.gszzl)) ? Number(est.gszzl) : summary.value.totalDailyReturn
                    })
                });
                if (res.ok) applyMeditationPresence(await res.json());
            } catch {}
        }

        function sendMeditationLeave(useBeacon = false) {
            const body = JSON.stringify({ sid: zenProfile.value.sid });
            if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
                try {
                    navigator.sendBeacon('/api/meditation/leave', new Blob([body], { type: 'application/json' }));
                    return;
                } catch {}
            }
            try {
                fetch('/api/meditation/leave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
            } catch {}
        }

        async function ensureMeditationFundData(code) {
            if (!p2) return;
            const target = /^\d{6}$/.test(String(code || '')) ? String(code) : (metrics.value[0]?.code || '005827');
            if (!meditationDrawdownMap[target]) {
                const cachedSrv = typeof getServerFundDrawdown === 'function' ? getServerFundDrawdown(target) : null;
                if (cachedSrv) {
                    meditationDrawdownMap[target] = cachedSrv;
                } else {
                    fetchFundMobileData('FundMNHisNetList', target, { pageIndex: '1', pageSize: '500' })
                        .then(payload => {
                            const rows = normalizeFundHistory(payload);
                            const computed = p2.computeDrawdownRecoveryStats(rows);
                            if (computed) meditationDrawdownMap[target] = computed;
                        })
                        .catch(() => {});
                }
            }
            if (/^\d{6}$/.test(String(code || '')) && code !== 'all') {
                if (!workspace.detailCache[code]) workspace.detailCache[code] = {};
                let disc = workspace.detailCache[code].disclosure || getCachedStructuralProfile(code)?.disclosure;
                if (!disc) {
                    try {
                        const payload = await fetchFundMobileData('FundMNInverstPosition', code);
                        disc = normalizeFundHoldings(payload);
                        workspace.detailCache[code].disclosure = disc;
                    } catch {}
                }
                if (disc && Array.isArray(disc.rows) && disc.rows.length) {
                    try {
                        const quotes = await fetchHoldingQuotes(disc.rows);
                        Object.entries(quotes || {}).forEach(([k, v]) => { meditationQuotes[k] = v; });
                    } catch {}
                }
            }
        }

        function stopMeditationBreathTimer() {
            if (meditationBreathTimer) {
                clearInterval(meditationBreathTimer);
                meditationBreathTimer = null;
            }
            meditationRunning.value = false;
        }

        function startMeditationTimer() {
            if (meditationRunning.value || meditationCompleted.value) return;
            meditationRunning.value = true;
            meditationBreathTimer = setInterval(() => {
                if (meditationSecondsLeft.value > 1) {
                    meditationSecondsLeft.value -= 1;
                } else {
                    meditationSecondsLeft.value = 0;
                    stopMeditationBreathTimer();
                    meditationCompleted.value = true;
                    if (meditationSoundEnabled.value && p2) p2.playCalmChime();
                    zenProfile.value = {
                        ...zenProfile.value,
                        totalSessions: Number(zenProfile.value.totalSessions || 0) + 1
                    };
                    if (p2) p2.saveZenProfile(zenProfile.value);
                    fetch('/api/meditation/complete', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            sid: zenProfile.value.sid,
                            room: meditationRoomCode.value || 'all',
                            alias: zenProfile.value.alias
                        })
                    }).then(r => (r.ok ? r.json() : null)).then(res => {
                        if (res && res.ok) {
                            meditationPresence.todayCompleted = Number(res.todayCompleted || meditationPresence.todayCompleted);
                            meditationPresence.totalCompleted = Number(res.totalCompleted || meditationPresence.totalCompleted);
                        }
                    }).catch(() => {});
                }
            }, 1000);
        }

        function pauseMeditationTimer() {
            stopMeditationBreathTimer();
        }

        function resetMeditationTimer() {
            stopMeditationBreathTimer();
            meditationCompleted.value = false;
            meditationSecondsLeft.value = 60;
        }

        function calmRoomUrl(code = '', pct = null) {
            const params = new URLSearchParams();
            const cleanCode = String(code || '').trim();
            if (/^\d{6}$/.test(cleanCode)) params.set('code', cleanCode);
            if (pct !== null && pct !== undefined && pct !== '' && Number.isFinite(Number(pct))) {
                params.set('pct', Number(pct).toFixed(2));
            }
            const qs = params.toString();
            return qs ? `/zh/calm.html?${qs}` : '/zh/calm.html';
        }

        function openMeditationRoom(code = 'all') {
            meditationRoomCode.value = /^\d{6}$/.test(String(code || '')) ? String(code) : 'all';
            meditationOpen.value = true;
            resetMeditationTimer();
            startMeditationTimer();
            sendMeditationHeartbeat();
            if (meditationHeartbeatTimer) clearInterval(meditationHeartbeatTimer);
            meditationHeartbeatTimer = setInterval(sendMeditationHeartbeat, 25000);
            ensureMeditationFundData(meditationRoomCode.value);
            hydratePortfolioOverlapForCard();
        }

        function closeMeditationRoom() {
            meditationOpen.value = false;
            stopMeditationBreathTimer();
            if (meditationHeartbeatTimer) {
                clearInterval(meditationHeartbeatTimer);
                meditationHeartbeatTimer = null;
            }
            sendMeditationLeave(false);
        }

        function onMeditationRoomChange() {
            sendMeditationHeartbeat();
            ensureMeditationFundData(meditationRoomCode.value);
        }

        function rerollMyZenAlias() {
            if (!p2) return;
            zenProfile.value = p2.rerollZenAlias(zenProfile.value);
            sendMeditationHeartbeat();
        }

        function confirmHoldCalmly() {
            zenProfile.value = {
                ...zenProfile.value,
                resistedCount: Number(zenProfile.value.resistedCount || 0) + 1
            };
            if (p2) p2.saveZenProfile(zenProfile.value);
            showToast(`已记下「${zenProfile.value.alias}」第 ${zenProfile.value.resistedCount} 次克制冲动，继续拿稳`, 'success');
            closeMeditationRoom();
        }

        function submitDca108Checkin() {
            if (!p2) return;
            const fundName = dca108Form.fundCode ? resolveFundName(dca108Form.fundCode) : '';
            const res = p2.addDca108Checkin(dca108State.value, {
                date: formatDate(currentTime.value),
                amount: dca108Form.amount,
                fundCode: dca108Form.fundCode,
                fundName,
                mood: dca108Form.mood,
                marketPct: benchmark.value ? benchmark.value.changePercent : null
            });
            dca108State.value = p2.saveDca108State(res.state);
            if (dca108State.value.soundEnabled) p2.playWoodenBeadClick();
            showToast(res.justCompletedCycle
                ? '🎉 108 颗定投念珠已满一圈！为你坚持的纪律喝彩'
                : `已点亮第 ${res.record.beadIndex} 颗定投念珠（本圈 ${dca108Stats.value.currentCycleBeads}/108）`, 'success');
        }

        function toggleDca108Sound(enabled) {
            if (!p2) return;
            dca108State.value = p2.saveDca108State({ ...dca108State.value, soundEnabled: Boolean(enabled) });
        }

        function applyDca108Backfill() {
            if (!p2) return;
            const cnt = Math.max(1, Math.min(108, Math.floor(safeNum(dca108BackfillCount.value))));
            const amt = Math.max(0, safeNum(dca108BackfillAmount.value));
            const fundName = dca108Form.fundCode ? resolveFundName(dca108Form.fundCode) : '';
            dca108State.value = p2.saveDca108State(p2.backfillDca108Beads(dca108State.value, cnt, amt, dca108Form.fundCode, fundName, formatDate(currentTime.value)));
            if (dca108State.value.soundEnabled) p2.playWoodenBeadClick();
            showToast(`已补录 ${cnt} 期历史定投到念珠进度`, 'success');
        }

        function deleteDca108Record(id) {
            if (!p2) return;
            dca108State.value = p2.saveDca108State(p2.removeDca108Record(dca108State.value, id));
        }

        function handleMeditationPageHide() {
            if (meditationOpen.value) sendMeditationLeave(true);
        }

        watch([reportCardOpen, reportCardTab, reportCardTheme, reportCardHideAmounts, singleFundCardCode, singleFundCardData, closingReportData, eveningReveal, meditationPresence, calmThreeLines, dca108Stats], () => {
            if (reportCardOpen.value) nextTick(redrawReportCanvas);
        });
        watch(holdings, () => {
            if (pushSubscribed.value && !demoMode.value) syncPushSubscriptionCodes();
        }, { deep: true });
        watch(summaryMode, (mode) => {
            if (mode === 'reconcile') trackEvent('reconcile_view');
        });
        watch(eveningRevealExpanded, (expanded, prev) => {
            if (expanded && !prev) trackEvent('reconcile_view');
        });
        watch(() => workspace.detailTab.value, (tab) => {
            if (tab === 'review') trackEvent('reconcile_view', { code: workspace.detailCode.value || '' });
        });
        watch(eveningReveal, (rev) => {
            if (!autoExpandedEveningOnce && rev && rev.phase === 'reconciled' && beijingDate(currentTime.value).getUTCHours() >= 19) {
                eveningRevealExpanded.value = true;
                autoExpandedEveningOnce = true;
            }
        });
        watch(liveTabTitle, (nextTitle) => {
            try {
                if (typeof document !== 'undefined' && nextTitle && document.title !== nextTitle) {
                    document.title = nextTitle;
                }
            } catch {}
        }, { immediate: true });

        onMounted(async () => {
            const storedHoldings = loadHoldings();
            if (holdings.value !== initialHoldings || storedHoldings.length !== holdings.value.length) {
                holdings.value = storedHoldings;
            }
            clockTimer = setInterval(() => {
                serverTimeSynced.value = isServerTimeSynced();
                currentTime.value = new Date(fundNow());
                if (!document.hidden && needsServerTimeResync() && canAttemptServerTimeResync()) {
                    syncServerTime().then(synced => {
                        if (synced && clockTimer) updateTradingClock();
                    });
                }
            }, 1000);
            document.addEventListener('visibilitychange', handleVisibilityChange);
            document.addEventListener('click', handleGlobalDetailsClick);
            syncTabFromHash();
            try {
                const hSync = String(window.location?.hash || '');
                const sm = hSync.match(/#sync=(HV1-[0-9a-f]{16}-[A-Za-z0-9_-]{20,32})/i);
                if (sm) {
                    window.history.replaceState(null, '', window.location.pathname + window.location.search);
                    nextTick(() => openSyncModal(sm[1]));
                }
            } catch {}
            if (typeof window !== 'undefined' && window.addEventListener) {
                window.addEventListener('paste', handleOcrPaste);
                window.addEventListener('pagehide', handleMeditationPageHide);
                window.addEventListener('hashchange', syncTabFromHash);
                window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
                window.addEventListener('appinstalled', handleAppInstalled);
            }
            try {
                pwaVisitCount = (Number(localStorage.getItem(PWA_VISIT_COUNT_KEY) || '0') || 0) + 1;
                localStorage.setItem(PWA_VISIT_COUNT_KEY, String(pwaVisitCount));
                maybeShowPwaPrompt('visit');
            } catch {}
            const snapshotUrl = typeof document !== 'undefined' && document.getElementById
                ? document.getElementById('app')?.getAttribute?.('data-snapshot-url')
                : '';
            const snapshotPromise = snapshotUrl
                ? fetchCatalogSnapshot(snapshotUrl).then(snap => {
                    if (snap && clockTimer) applyCatalogSnapshot(snap);
                }).catch(() => {})
                : Promise.resolve();
            // 路由直达：首屏同步承接静态/参数基金路由，避免等 syncServerTime() 引起英雄区高度跳变
            try {
                if (initialRouteCode) {
                    nextTick(() => { openFundByCode(initialRouteCode, false); });
                }
                window.addEventListener('popstate', () => {
                    const c = resolveRouteFundCode();
                    if (c) {
                        openFundByCode(c, false);
                    } else if (workspace.detailCode.value) {
                        workspace.closeFundDetails();
                        restoreDefaultSeo();
                    }
                });
            } catch (err) {}
            await syncServerTime();
            if (!clockTimer) return;
            updateTradingClock();
            await snapshotPromise;
            await waitForPageLoad(400);
            if (!clockTimer) return;
            fetchMeditationStatus();
            if (holdings.value.length > 0) refreshAll();
            if (pushSupported.value) {
                ensureServiceWorkerRegistered().then(async reg => {
                    try {
                        const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription() : null;
                        if (sub) pushSubscribed.value = true;
                    } catch {}
                });
            }
            // P0-4: 首屏先完成搜索框与汇总骨架渲染，60 只大表与大盘行情异步补齐
            const scheduleBoardHydration = () => {
                if (!clockTimer) return;
                refreshMarket(true);
            };
            if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(scheduleBoardHydration, { timeout: 350 });
            } else if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
                window.requestAnimationFrame(() => setTimeout(scheduleBoardHydration, 0));
            } else {
                scheduleBoardHydration();
            }
            startAutoRefresh();
            tradingCheckTimer = setInterval(async () => {
                if (!document.hidden) await syncServerTime();
                if (!clockTimer) return;
                updateTradingClock();
                startAutoRefresh();
            }, 60 * 1000);
        });

        onBeforeUnmount(() => {
            stopAutoRefresh();
            if (tradingCheckTimer) clearInterval(tradingCheckTimer);
            if (clockTimer) clearInterval(clockTimer);
            clockTimer = null;
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            document.removeEventListener('click', handleGlobalDetailsClick);
            stopMeditationBreathTimer();
            if (meditationHeartbeatTimer) clearInterval(meditationHeartbeatTimer);
            if (typeof window !== 'undefined' && window.removeEventListener) {
                window.removeEventListener('paste', handleOcrPaste);
                window.removeEventListener('pagehide', handleMeditationPageHide);
                window.removeEventListener('hashchange', syncTabFromHash);
                window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
                window.removeEventListener('appinstalled', handleAppInstalled);
            }
        });

        return {
            ...workspace, exportBackup: exportBackupWithMark, detailEstimate, filteredMetrics, holdingIndex, holdingGroup, importPortfolio,
            holdings, demoMode, loadDemoHoldings, clearDemoHoldings, openDemoPenetration, openDemoReconcile, applyCatalogSnapshot,
            fundEstimates, realtimeFundEstimates, officialFundNAVs, boardEstimates,
            form, formOpen, editingIndex, codeInput, costInput,
            isUpdating, lastUpdated, displayUpdatedAt, serverTimeSynced, dataStatus, currentTime, isTradingTime,
            tradingStatusLabel, marketFreshnessLabel, snapshotLatestDate, hotBoardInitialLoading,
            toasts, metrics, summary, realizedSummary, totalCumulativeAllProfit, clearedPositions, clearedModalOpen, removeModalOpen, removeTarget, removePreviewRedeemAmount,
            closeRemoveModal, confirmClearPosition, confirmHardDeletePosition, openClearedModal, closeClearedModal, restoreClearedPosition, deleteClearedRecord,
            isPortfolioCoverageComplete, allMetricsOfficial, liveTabTitle, staleCount, quoteFreshness, suspiciousHoldings, insights, holdingWeight,
            isMarketUpdating, isMarketInitialFetching, hotBoardDataSource, hotBoardSyncProgress, hotBoard, hotBoardUpdatedAt, hotBoardError, hotBoardExpanded, hotBoardStats,
            indexQuotes, indexUpdatedAt, indexError, indexCacheBanner, marketTurnover, benchmark, vsBenchmark, history, maxDrawdown, curve,
            submitForm, onCostInput, onProfitInput, onRateInput, openCreateForm, startEdit, resetForm, recalculateHoldings, editFirstSuspicious, clearSuspiciousHoldings, deleteFund, refreshAll, refreshMarket, refreshDashboard, formatTime,
            formatMoney, formatSignedMoney,
            formatNAV, formatShares, formatSignedPercent, formatIndexValue, profitClass, showToast,
            quickSearchInput, hotFundsList, HOT_FUNDS_CATALOG, currentDetailTitle, detailModelSummary,
            SCREENER_CATEGORIES, SCREENER_THEMES, SCREENER_SHARES,
            screenerCategory, screenerTheme, screenerShareClass, screenerKeyword, screenerSort,
            screenerFiltersOpen, activeScreenerFilterCount, hasActiveScreenerFilters, resetScreenerFilters,
            filteredHotBoard, groupedHotBoard, displayedHotBoard, selectBoardShareVariant, formatBoardTime,
            activeWorkspaceTab, switchWorkspaceTab, closeClosestDetails,
            OVERLAP_PRESETS, overlapItems, overlapExpanded, overlapCodeInput, overlapLoading, overlapErrors, overlapStockQuotes,
            overlapReport, overlapVerdictClass, formatOverlapLevel, isInOverlap, overlapAmountValue, updateOverlapAmount,
            resetOverlapEqualWeights, clearOverlapFunds, removeOverlapFund, toggleOverlapFund, addOverlapFromInput,
            applyOverlapPreset, importHoldingsToOverlap, compareFilteredTop, refreshOverlapData,
            openFundByCode, closeFundDetailsAndUrl, doQuickSearch, isInWatchlist, toggleWatchlistFund, addCurrentToWatchlist, addFormCodeAsWatchlist, onHotFundLinkClick,
            ocrImportOpen, ocrInputTab, ocrDragOver, ocrBusy, ocrProgress, ocrProgressLabel, ocrError, ocrPasteText,
            ocrAmountMode, ocrOverwriteExisting, ocrRows, ocrImporting, ocrFileInput, ocrSelectedValidCount, ocrPostImportBanner, exportHoldingsJsonDirect,
            openOcrImport, closeOcrImport, switchFormToOcrImport, triggerOcrFilePicker, onOcrFilesChange, onOcrDrop,
            parsePastedHoldingsText, clearOcrRows, addBlankOcrRow, removeOcrRow, onOcrCodeInput, applyOcrCandidate,
            isHoldingDuplicate, previewOcrRowStatus, confirmOcrImport,
            eveningReveal, eveningRevealExpanded, showYesterdayRecapStrip, openYesterdayRecap, dismissYesterdayRecap,
            bookmarkHintDismissed, backupHintDismissed, hasBackupOrSync, bookmarkShortcutLabel, activeRetentionNudge,
            markBackupOrSyncDone, dismissBookmarkHint, dismissBackupHint,
            pnlCalendarExpanded, pnlCalendarMonth, monthlyCalendar, shiftPnlCalendarMonth,
            summaryMode, tableDensity, setTableDensity, shortFundName, portfolioOverlapReport, isPostCloseSession, closingReportData, activeReportText,
            reportCardOpen, reportCardTab, reportCardTheme, reportCardHideAmounts, singleFundCardCode, singleFundCardData, reportCanvas, reportOverlapLoading,
            openReportCard, openTodayCard, openSingleFundTodayCard, closeReportCard, downloadReportCard, copyReportCardImage, copyReportCardText,
            zenProfile, zenSelfAvatar, calmBanner, calmBannerShortReason, calmThresholdPct, setCalmThreshold, meditationOtherLiveCount,
            meditationOpen, meditationRoomCode, meditationRoomOptions,
            meditationRoomName, meditationSecondsLeft, meditationRunning, meditationCompleted, meditationSoundEnabled,
            meditationPresence, meditationDisplaySitters, breathPhase, calmThreeLines,
            calmRoomUrl, openMeditationRoom, closeMeditationRoom, onMeditationRoomChange, startMeditationTimer,
            pauseMeditationTimer, resetMeditationTimer, rerollMyZenAlias, confirmHoldCalmly,
            dca108State, dca108Expanded, dca108Form, dca108MoodOptions, dca108BeadCoords, dca108Stats, dca108FundOptions,
            dca108BackfillCount, dca108BackfillAmount, submitDca108Checkin, toggleDca108Sound,
            applyDca108Backfill, deleteDca108Record,
            trackEvent, recordPushSubscribe, recentTrackedEvents,
            pushSupported, pushSubscribed, pushBusy, togglePushSubscription, ensureServiceWorkerRegistered,
            pwaPromptVisible, pwaPromptMode, triggerPwaInstall, dismissPwaPrompt, maybeShowPwaPrompt,
            syncModalOpen, syncBusy, syncError, syncCodeValue, syncExpiresAt, syncRestoreInput, syncQrSvg,
            openSyncModal, closeSyncModal, generateEncryptedSyncCode, restoreFromSyncCode, deleteEncryptedSyncCode, copySyncCode, copySyncLink
        };
    }
}).mount('#app');
