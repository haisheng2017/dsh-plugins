/* Built from src/client/ by build.mjs — edit the sources, then run `node build.mjs`. */
/* Client module registration: the left-sidebar entry and the main panel it opens. */
window.__ModuleLoader__.load({
  id: '@haisheng2017/dsh-ashare-index',
  factory: function (require) {
    /* Shared namespace and constants for the A-share index panel. */
const ASH = {}

ASH.NS = 'ashareIndex'
ASH.PANEL_ID = 'ashare-index'
ASH.CHANNEL = '/ashare-index'

/** Selectable windows in trading days: up to five years. */
ASH.RANGES = [20, 60, 120, 250, 750, 1250]
ASH.DEFAULT_RANGE = 60

ASH.clamp = function (value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value
}

ASH.isNum = function (value) {
  return typeof value === 'number' && Number.isFinite(value)
}

ASH.messageOf = function (error) {
  return error instanceof Error ? error.message : String(error)
}

/* Number and date formatting, the derived series the charts draw, and axis ticks. */

ASH.YI = 1e8
ASH.DASH = '—'

/** Fixed digits, never "-0.00", a real plus sign for positives when asked. */
ASH.fmt = function (value, digits, signed) {
  if (!ASH.isNum(value)) return ASH.DASH
  const text = Math.abs(value).toFixed(digits)
  if (Number(text) === 0) return text
  return (value < 0 ? '-' : signed ? '+' : '') + text
}

/** Fixed digits with thousands separators. */
ASH.fmtGrouped = function (value, digits) {
  if (!ASH.isNum(value)) return ASH.DASH
  const parts = Math.abs(value).toFixed(digits).split('.')
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return (value < 0 ? '-' : '') + parts.join('.')
}

/** Yuan as yi yuan (100 million), grouped, never "-0.00". */
ASH.fmtYi = function (yuan, digits, signed) {
  if (!ASH.isNum(yuan)) return ASH.DASH
  const places = digits === undefined ? 2 : digits
  const value = yuan / ASH.YI
  const text = ASH.fmtGrouped(Math.abs(value), places)
  if (Number(Math.abs(value).toFixed(places)) === 0) return text
  return (value < 0 ? '-' : signed ? '+' : '') + text
}

ASH.fmtPct = function (percent, signed) {
  const text = ASH.fmt(percent, 2, signed)
  return text === ASH.DASH ? text : text + '%'
}

/** "12-15" for an axis label. */
ASH.fmtDate = function (date) {
  return typeof date === 'string' && date.length >= 10 ? date.slice(5) : ASH.DASH
}

/** "2026-12" for an axis label that spans years. */
ASH.fmtMonth = function (date) {
  return typeof date === 'string' && date.length >= 7 ? date.slice(0, 7) : ASH.DASH
}

/**
 * Indices for month labels: the first day of every k-th month in the window, at most `max` of
 * them, and the last day unless its month is already labelled.
 */
ASH.monthTicks = function (days, max) {
  const starts = []
  let last = null
  for (let i = 0; i < days.length; i++) {
    const month = days[i].date.slice(0, 7)
    if (month !== last) { starts.push(i); last = month }
  }
  const stride = Math.max(1, Math.ceil(starts.length / Math.max(1, max)))
  const out = []
  for (let k = 0; k < starts.length; k += stride) out.push(starts[k])
  const lastIndex = days.length - 1
  const lastTick = out[out.length - 1]
  if (lastIndex > 0 && lastTick !== lastIndex && days[lastIndex].date.slice(0, 7) !== days[lastTick].date.slice(0, 7)) out.push(lastIndex)
  return out
}

/** The label of a range button: trading days up to a year, years beyond it (250 trading days to the year). */
ASH.rangeLabel = function (t, count) {
  return count >= 250 ? t('rangeYear', { n: count / 250 }) : t('rangeShort', { n: count })
}

/** Local "2026-12-15 14:30:12" for an ISO instant. */
ASH.fmtDateTime = function (iso) {
  const at = new Date(iso)
  if (Number.isNaN(at.getTime())) return ASH.DASH
  const pad = function (n) { return String(n).padStart(2, '0') }
  return at.getFullYear() + '-' + pad(at.getMonth() + 1) + '-' + pad(at.getDate())
    + ' ' + pad(at.getHours()) + ':' + pad(at.getMinutes()) + ':' + pad(at.getSeconds())
}

/** Axis label: grouped, at most `digits` decimals, trailing zeros dropped. */
ASH.fmtTick = function (value, digits) {
  if (!ASH.isNum(value)) return ASH.DASH
  const parts = Number(Math.abs(value).toFixed(digits)).toString().split('.')
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return (value < 0 ? '-' : '') + parts.join('.')
}

/**
 * The window the charts draw: the last `count` sessions, with turnover in yi yuan and shares in
 * units of 100 million. Every figure is already an aggregate over the index's ETFs, and carries
 * how many of them it covers.
 */
ASH.window = function (days, count) {
  const out = []
  const from = Math.max(0, days.length - count)
  let previous = null
  for (let i = from; i < days.length; i++) {
    const day = days[i]
    // The change is only meaningful between days that sum the same funds.
    const sharesChangePct = previous !== null && ASH.isNum(day.totalShares) && ASH.isNum(previous.totalShares)
      && previous.totalShares > 0 && previous.sharesCount === day.sharesCount
      ? (day.totalShares / previous.totalShares - 1) * 100
      : null
    if (ASH.isNum(day.totalShares)) previous = day
    out.push({
      sharesChangePct,
      date: day.date,
      close: day.close,
      changePct: day.changePct,
      amount: day.amount,
      amountCount: day.amountCount,
      avgPrice: day.avgPrice,
      priceCount: day.priceCount,
      totalShares: day.totalShares,
      sharesCount: day.sharesCount,
      amountYi: ASH.isNum(day.amount) ? day.amount / ASH.YI : null,
      totalSharesYi: ASH.isNum(day.totalShares) ? day.totalShares / ASH.YI : null,
    })
  }
  return out
}

/**
 * Evenly spaced tick values covering [min, max], at most about `count` of them.
 * A coarse step can leave only one or two ticks across the plot; the next finer step is taken then.
 */
ASH.niceTicks = function (min, max, count) {
  if (!ASH.isNum(min) || !ASH.isNum(max) || min === max) return [min]
  const raw = (max - min) / Math.max(1, count)
  const magnitude = Math.pow(10, Math.floor(Math.log10(raw)))
  const ladder = [1, 2, 2.5, 5, 10]
  let level = ladder.findIndex(step => raw / magnitude <= step)
  if (level < 0) level = ladder.length - 1
  const ticksFor = function (step) {
    const ticks = []
    for (let k = Math.ceil(min / step - 1e-9); k * step <= max + step * 1e-9; k++) ticks.push(Number((k * step).toFixed(10)))
    return ticks
  }
  let ticks = ticksFor(ladder[level] * magnitude)
  while (ticks.length < Math.min(3, count) && level > 0) {
    level -= 1
    ticks = ticksFor(ladder[level] * magnitude)
  }
  return ticks
}

/** Up to `max` evenly spaced indices, the first and the last included. */
ASH.tickIndices = function (n, max) {
  if (n <= 0) return []
  if (n <= max) return Array.from({ length: n }, function (_, i) { return i })
  const out = []
  const last = max - 1
  for (let k = 0; k <= last; k++) out.push(Math.round(k * (n - 1) / last))
  return out.filter(function (value, index) { return index === 0 || value !== out[index - 1] })
}

/** SVG path through the points; a null point breaks the line. */
ASH.linePath = function (points) {
  let d = ''
  let open = false
  for (const point of points) {
    if (point === null) { open = false; continue }
    d += (open ? 'L' : 'M') + point.x.toFixed(2) + ' ' + point.y.toFixed(2)
    open = true
  }
  return d
}

/* Dictionaries for the Client locale service (namespace ASH.NS). Both languages carry the same keys. */

ASH.dicts = {
  zh: {
    panel: 'A股指数',
    title: 'A股宽基指数观测',
    source: '数据源：上交所、深交所',
    updated: '最后更新',
    intraday: '盘中',
    snapshot: '内置快照',
    local: '本地数据',
    snapshotNote: '实时数据获取失败，当前显示 {date} 的内置快照。点“更新”重试。',
    refresh: '更新',
    refreshing: '更新中',
    staleNote: '部分数据源获取失败，缺失的部分沿用本地保存的数据。',
    partialHistory: '该指数的部分 ETF 缺少更早的行情，早期数据只计入 {n}/{total} 只。',
    shortHistory: '所选区间需要 {want} 个交易日，目前只有 {have} 个；更早的行情会在后续更新中逐步补齐。',
    sharesCoverage: '份额覆盖 {have}/{total} 个交易日',
    loading: '正在获取数据…',
    loadingHint: '首次打开拉取一次，之后只有点“更新”才会重新拉取。',
    loadFailed: '数据获取失败',
    refreshFailed: '更新失败',
    noSeries: '没有可显示的指数数据',
    'err.detail': '（{message}）',
    'err.requestFailed': '请求失败',
    'err.forbidden': '仅所有者可访问该面板',
    retry: '重试',
    configSummary: '本地数据存储：保存到磁盘或只放在内存里，以及保存位置',
    configLocalStore: '本地数据存储',
    configIntro: '拉取到的日线和份额保存在哪里。',
    configLocalStoreLabel: '存储方式',
    configLocalStoreHint: 'json 保存到磁盘，重启后还在；memory 只保存在内存里。',
    configJson: 'json（保存到磁盘）',
    configMemory: 'memory（仅内存）',
    configDataDir: '保存位置',
    configDataDirHint: 'json 时的保存目录。填绝对路径，留空则用 DSH 的存储目录。',
    configDataDirPlaceholder: '默认（DSH 存储目录）',
    configApplyHint: '改完后，下一次打开面板或点“更新”时生效。',
    configSave: '保存',
    configSaving: '保存中…',
    configSaved: '已保存',
    configFailed: '保存失败',
    configUnavailable: '当前读取不到这项配置。',
    range: '区间',
    rangeOption: '近 {n} 个交易日',
    rangeShort: '{n}日',
    rangeYear: '{n}年',
    tablist: '选择指数',
    'index.hs300': '沪深300',
    'index.star50': '科创50',
    'index.chinext': '创业板指',
    etfCount: '前 {n} 只 ETF 合计',
    sharesAsOf: '份额截至 {date}',
    dateRange: '{from} 至 {to}',
    points: '点数',
    amount: '成交额',
    totalShares: '总份额',
    sharesPending: '暂无数据',
    yiShares: '亿份',
    avgPrice: '平均价格',
    change: '涨跌幅',
    date: '日期',
    yi: '亿',
    yiScale: '1',
    yuan: '元',
    sumOf: '（{n}/{total} 只）',
    'chart.amount.title': '当日成交额',
    'chart.amount.sub': '前 {n} 只 ETF 二级市场成交额合计 · 亿元',
    'chart.combined.title': '总份额与平均价格走势',
    'chart.combined.sub': '总份额（左轴，亿份）· 平均价格（右轴，元，{n} 只 ETF 收盘价简单平均）',
    chartEmpty: '在图例中至少保留一项',
    readout: '单日数据',
    readoutHint: '悬停或点击图表查看单日数据，方向键切换日期',
    pinned: '已固定',
    unpin: '取消固定',
    'warn.part': '有 {n} 只 ETF 的{part}数据获取失败，未计入合计',
    'part.bars': '行情',
    'part.shares': '份额',
    seriesFailed: '{name} 数据获取失败',
    'note.shares': '总份额 = 当日有份额数据的 ETF 之和；不足 {n} 只的日子柱形变浅，数字后注明只数。份额比行情晚一天公布，最新一根柱对应上一个交易日。沪市份额按交易日逐日取回并保存；深交所的接口只提供最近几个交易日，更早的日期由插件每天保存后逐步补齐。',
    'note.price': '平均价格 = {n} 只 ETF 当日二级市场收盘价的简单平均。',
    chartAria: '{title}，{first} 至 {last}，共 {n} 个交易日',
    empty: '所选区间内没有数据',
    seriesEmpty: '该指标暂无数据',
  },
  en: {
    panel: 'A-shares',
    title: 'A-share broad-based indices',
    source: 'Sources: Shanghai and Shenzhen Stock Exchanges',
    updated: 'Last updated',
    intraday: 'Intraday',
    snapshot: 'Bundled snapshot',
    local: 'Local data',
    snapshotNote: 'The live sources failed; showing the bundled snapshot of {date}. Press "Update" to retry.',
    refresh: 'Update',
    refreshing: 'Updating',
    staleNote: 'Some sources failed; missing parts fall back to the data kept locally.',
    partialHistory: 'Some ETFs of this index have no older bars; earlier days count only {n} of {total}.',
    shortHistory: 'The range asks for {want} trading days and {have} are available; earlier days fill in as the plugin keeps each update.',
    sharesCoverage: 'shares cover {have} of {total} trading days',
    loading: 'Fetching data…',
    loadingHint: 'Fetched once when the panel opens; after that only "Update" fetches again.',
    loadFailed: 'Could not fetch the data',
    refreshFailed: 'Update failed',
    noSeries: 'No index data to show',
    'err.detail': ' ({message})',
    'err.requestFailed': 'The request failed',
    'err.forbidden': 'The panel is available to the owner only',
    retry: 'Retry',
    configSummary: 'Local data store: on disk or in memory only, and where it is kept',
    configLocalStore: 'Local data store',
    configIntro: 'Where the fetched bars and shares are kept.',
    configLocalStoreLabel: 'Storage',
    configLocalStoreHint: 'json is kept on disk and survives a restart; memory lasts until the Host restarts.',
    configJson: 'json (on disk)',
    configMemory: 'memory (in memory only)',
    configDataDir: 'Location',
    configDataDirHint: 'The directory json writes to. An absolute path; leave it empty for the DSH storage directory.',
    configDataDirPlaceholder: 'Default (DSH storage directory)',
    configApplyHint: 'A change applies the next time the panel opens or "Update" is pressed.',
    configSave: 'Save',
    configSaving: 'Saving…',
    configSaved: 'Saved',
    configFailed: 'Could not save',
    configUnavailable: 'This setting cannot be read right now.',
    range: 'Range',
    rangeOption: 'Last {n} trading days',
    rangeShort: '{n}d',
    rangeYear: '{n}y',
    tablist: 'Choose an index',
    'index.hs300': 'CSI 300',
    'index.star50': 'STAR 50',
    'index.chinext': 'ChiNext',
    etfCount: 'Top {n} ETFs combined',
    sharesAsOf: 'shares as of {date}',
    dateRange: '{from} to {to}',
    points: 'Points',
    amount: 'Turnover',
    totalShares: 'Total shares',
    sharesPending: 'No data yet',
    yiShares: '100M units',
    avgPrice: 'Average price',
    change: 'Change',
    date: 'Date',
    yi: 'B CNY',
    yiScale: '0.1',
    yuan: 'CNY',
    sumOf: ' ({n}/{total} ETFs)',
    'chart.amount.title': 'Daily turnover',
    'chart.amount.sub': 'Sum of the {n} ETFs\' secondary-market turnover · B CNY',
    'chart.combined.title': 'Total shares and average price',
    'chart.combined.sub': 'Total shares (left axis, 100M units) · average price (right axis, CNY, simple mean of the {n} ETFs\' closes)',
    chartEmpty: 'Keep at least one series in the legend',
    readout: 'Single day',
    readoutHint: 'Hover or click a chart for one day; arrow keys move the day',
    pinned: 'Pinned',
    unpin: 'Unpin',
    'warn.part': '{part} data is unavailable for {n} ETFs and left out of the sums',
    'part.bars': 'Quote',
    'part.shares': 'Share',
    seriesFailed: '{name} data is unavailable',
    'note.shares': 'Total shares = the sum of the ETFs that have a share figure on that day; on days with fewer than {n} the bar is lighter and the figure says how many. Shares are published a day after the quotes, so the newest bar is the previous trading day. Shanghai figures are fetched day by day and kept; the Shenzhen endpoint serves only its recent days, and earlier days fill in as the plugin saves each day\'s figures.',
    'note.price': 'Average price = the simple mean of the {n} ETFs\' secondary-market closes on that day.',
    chartAria: '{title}, {first} to {last}, {n} trading days',
    empty: 'No data in the selected range',
    seriesEmpty: 'No data for this measure',
  },
}

/* React UI: the panel page, its cards, and the SVG charts. */
const React = require('react')
const h = React.createElement
const Fragment = React.Fragment

const CHART_HEIGHT = 236
const PAD_LEFT = 56
const PAD_RIGHT = 14
const PAD_TOP = 12
const PAD_BOTTOM = 26

function signClass(value) {
  if (!ASH.isNum(value) || value === 0) return ''
  return value > 0 ? 'ash-pos' : 'ash-neg'
}

/** "12.34 亿", or the dash when the value is missing; the locale scales 亿 to its own unit. */
function yiText(t, yuan, digits) {
  if (!ASH.isNum(yuan)) return ASH.DASH
  return ASH.fmtYi(yuan * Number(t('yiScale')), digits === undefined ? 2 : digits) + ' ' + t('yi')
}

/** "2026-12-14", or "2026-12-11 至 2026-12-14" when the funds' share figures carry different dates. */
function sharesAsOf(t, etfs) {
  const dates = etfs.map(function (etf) { return etf.sharesDate }).filter(function (value) { return typeof value === 'string' }).sort()
  if (dates.length === 0) return ASH.DASH
  const first = dates[0]
  const last = dates[dates.length - 1]
  return first === last ? first : t('dateRange', { from: first, to: last })
}

/** "12.3 亿份", or the dash when the value is missing. */
function sharesText(t, shares) {
  return ASH.isNum(shares) ? ASH.fmtGrouped(shares / ASH.YI, 1) + ' ' + t('yiShares') : ASH.DASH
}

/** "（4/5 只）" only when a figure covers fewer ETFs than the index has. */
function covered(t, n, total) {
  const count = ASH.isNum(n) ? n : 0
  return count < total ? t('sumOf', { n: count, total: total }) : ''
}

/** The host's own message kept as a detail after the localized reason. */
function errorText(t, raw) {
  const message = typeof raw === 'string' ? raw : raw === null || raw === undefined ? '' : ASH.messageOf(raw)
  return message === '' ? '' : t('err.detail', { message: message })
}

function RefreshIcon() {
  return h('svg', {
    width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  }, h('path', { d: 'M13.5 8a5.5 5.5 0 1 1-1.6-3.9M11.9 1.6v2.5H9.4' }))
}

/** Sidebar glyph: three bars under a rising line. The sidebar owns the button, its label and the selected state. */
function PanelIcon(props) {
  return h('svg', {
    width: props.size, height: props.size, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor',
    strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
  },
    h('path', { d: 'M2.5 13.5h11' }),
    h('path', { d: 'M4.5 13.5V10M8 13.5V7.6M11.5 13.5V9.6' }),
    h('path', { d: 'M3 6.6l3-2.3 2.4 1.1L13 2.5' }))
}

/** The rendered width of one chart, measured before the first paint and followed through ResizeObserver. */
function useElementWidth() {
  const ref = React.useRef(null)
  const [width, setWidth] = React.useState(0)
  React.useLayoutEffect(function () {
    const node = ref.current
    if (node === null) return undefined
    const measure = function () { setWidth(Math.floor(node.getBoundingClientRect().width)) }
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return function () { window.removeEventListener('resize', measure) }
    }
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return function () { observer.disconnect() }
  }, [])
  return [ref, width]
}

/**
 * One chart: bars and lines on a shared date axis, one or two value axes, a crosshair on the
 * active day, and a tooltip. The parent owns the active day; this component only reports hover,
 * click and arrow-key movement by date.
 */
function Chart(props) {
  const [ref, width] = useElementWidth()
  const days = props.days
  const n = days.length
  const hidden = props.hidden || {}
  const series = props.series
  const total = props.total
  const visible = React.useMemo(function () {
    return series.filter(function (s) { return hidden[s.key] !== true })
  }, [series, hidden])
  // A line series always draws a path, so emptiness is about values, not marks.
  const hasData = visible.some(function (s) {
    return days.some(function (day) { return ASH.isNum(day[s.key]) })
  })
  // The right gutter follows the declared series, so hiding one never moves the plot.
  const dual = series.some(function (s) { return s.axis === 'right' })
  // The chart renders at its measured width; it is never scaled, so text and the tooltip stay in pixels.
  const W = width > 0 ? width : 320
  const H = CHART_HEIGHT
  const left = PAD_LEFT
  const right = W - (dual ? PAD_LEFT : PAD_RIGHT)
  const top = PAD_TOP
  const bottom = H - PAD_BOTTOM
  const plotW = Math.max(1, right - left)
  const plotH = Math.max(1, bottom - top)
  const step = n > 0 ? plotW / n : plotW
  const xOf = function (i) { return left + (i + 0.5) * step }

  const axes = React.useMemo(function () {
    const out = {}
    for (const axis of ['left', 'right']) {
      const list = visible.filter(function (s) { return s.axis === axis })
      if (list.length === 0) continue
      let min = Infinity
      let max = -Infinity
      for (const day of days) {
        for (const s of list) {
          const value = day[s.key]
          if (!ASH.isNum(value)) continue
          if (value < min) min = value
          if (value > max) max = value
        }
      }
      // With no value at all the scale is a placeholder, and its ticks would only be noise.
      const empty = min === Infinity
      if (empty) { min = 0; max = 1 }
      // Bars are read against zero; lines get a little air at both ends.
      const zeroBased = list.some(function (s) { return s.kind === 'bar' })
      if (zeroBased) { min = Math.min(min, 0); max = Math.max(max, 0) }
      if (min === max) { min -= 1; max += 1 }
      if (!zeroBased) { const air = (max - min) * 0.06; min -= air; max += air }
      out[axis] = { min: min, max: max, ticks: empty ? [] : ASH.niceTicks(min, max, 4), format: list[0].tickFormat }
    }
    return out
  }, [days, visible])
  const yOf = function (value, axis) {
    const a = axes[axis]
    return bottom - (value - a.min) / (a.max - a.min) * plotH
  }

  // The marks do not depend on the active day, so hovering redraws only the crosshair and the tooltip.
  const marks = React.useMemo(function () {
    const list = []
    // Below one pixel per day the bars narrow with the pitch, so a missing day stays a gap.
    const barWidth = Math.max(Math.min(1, step), Math.min(step * 0.72, 20))
    for (const s of visible) {
      if (s.kind === 'bar') {
        const zero = yOf(0, s.axis)
        for (let i = 0; i < n; i++) {
          const value = days[i][s.key]
          if (!ASH.isNum(value)) continue
          // A bar that sums fewer funds than the index has is drawn lighter, so its height is not read as a fall.
          const partial = s.countKey !== undefined && ASH.isNum(days[i][s.countKey]) && days[i][s.countKey] < total
          list.push(h('rect', {
            key: s.key + ':' + i, x: xOf(i) - barWidth / 2, y: Math.min(zero, yOf(value, s.axis)), width: barWidth,
            height: Math.max(1, Math.abs(zero - yOf(value, s.axis))), fill: s.color,
            className: partial ? 'ash-bar ash-bar--partial' : 'ash-bar',
          }))
        }
        continue
      }
      let lastCount
      const points = days.map(function (day, i) {
        if (!ASH.isNum(day[s.key])) return null
        const count = s.countKey === undefined ? undefined : day[s.countKey]
        const joined = count !== lastCount
        lastCount = count
        // A line drawn across days that average different funds would show a step that never happened.
        return joined ? null : { x: xOf(i), y: yOf(day[s.key], s.axis) }
      })
      list.push(h('path', {
        key: s.key + ':line', d: ASH.linePath(points), stroke: s.color,
        className: s.dashed === true ? 'ash-line ash-line--alt' : 'ash-line',
      }))
    }
    return list
  }, [days, visible, axes, n, step, left, bottom, plotH, total])

  const grid = []
  const labels = []
  for (const axis of hasData ? Object.keys(axes) : []) {
    const a = axes[axis]
    for (const tick of a.ticks) {
      const y = yOf(tick, axis)
      // The left axis draws the grid; the right axis only labels its own ticks.
      if (axis === 'left') {
        grid.push(h('line', { key: axis + ':' + tick, x1: left, x2: right, y1: y, y2: y, className: tick === 0 ? 'ash-zero' : 'ash-gridline' }))
      }
      labels.push(h('text', {
        key: 'label:' + axis + ':' + tick, x: axis === 'left' ? left - 6 : right + 6, y: y + 3.5,
        textAnchor: axis === 'left' ? 'end' : 'start', className: 'ash-axis-text',
      }, a.format(tick)))
    }
  }

  const xLabels = React.useMemo(function () {
    // A window of more than a few months is labelled by month, so the labels never repeat.
    const byMonth = n > 120
    const indices = byMonth ? ASH.monthTicks(days, Math.max(2, Math.floor(plotW / 70))) : ASH.tickIndices(n, Math.max(2, Math.floor(plotW / 92)))
    return indices.map(function (i, k) {
      // The first and last labels are anchored inside the plot, so neither is clipped at the edge.
      const anchor = k === 0 ? 'start' : k === indices.length - 1 ? 'end' : 'middle'
      return h('text', { key: 'x:' + i, x: left + (i + 0.5) * step, y: bottom + 17, textAnchor: anchor, className: 'ash-axis-text' }, byMonth ? ASH.fmtMonth(days[i].date) : ASH.fmtDate(days[i].date))
    })
  }, [days, n, plotW, left, bottom, step])

  const active = props.activeIndex >= 0 && props.activeIndex < n ? props.activeIndex : null
  const cursor = []
  if (active !== null) {
    const x = xOf(active)
    cursor.push(h('line', { key: 'cursor', x1: x, x2: x, y1: top, y2: bottom, className: 'ash-cursor' }))
    for (const s of visible) {
      if (s.kind !== 'line' || !ASH.isNum(days[active][s.key])) continue
      cursor.push(h('circle', { key: 'dot:' + s.key, cx: x, cy: yOf(days[active][s.key], s.axis), r: 3.5, fill: s.color, className: 'ash-dot' }))
    }
  }

  const emptyText = visible.length === 0 ? props.emptyLabel : hasData ? null : props.noDataLabel
  const empty = emptyText === null || emptyText === undefined
    ? null
    : h('text', { x: (left + right) / 2, y: (top + bottom) / 2, textAnchor: 'middle', className: 'ash-axis-text' }, emptyText)

  const indexAt = function (event) {
    if (n === 0) return null
    const box = event.currentTarget.getBoundingClientRect()
    const scale = box.width > 0 ? W / box.width : 1
    const px = (event.clientX - box.left) * scale - left
    return ASH.clamp(Math.floor(px / step), 0, n - 1)
  }
  const onPointerMove = function (event) {
    const index = indexAt(event)
    if (index !== null) props.onHover(days[index].date)
  }
  const onPointerLeave = function () { props.onHover(null) }
  const onClick = function (event) {
    const index = indexAt(event)
    if (index !== null) props.onPin(days[index].date)
  }
  const onKeyDown = function (event) {
    if (n === 0) return
    const current = active === null ? n - 1 : active
    let next = null
    if (event.key === 'ArrowLeft') next = Math.max(0, current - 1)
    else if (event.key === 'ArrowRight') next = Math.min(n - 1, current + 1)
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = n - 1
    else if (event.key === 'Escape') { event.preventDefault(); props.onPin(null); return }
    // At an edge of the range the key keeps the pin where it is instead of releasing it.
    if (next === null || next === current) return
    event.preventDefault()
    props.onPin(days[next].date)
  }

  // The tooltip sits beside the crosshair, on whichever side keeps it inside the plot.
  const tipRef = React.useRef(null)
  const [tipWidth, setTipWidth] = React.useState(0)
  React.useLayoutEffect(function () {
    const node = tipRef.current
    const next = node === null ? 0 : node.offsetWidth
    setTipWidth(function (previous) { return previous === next ? previous : next })
  }, [active, visible])
  const activeX = active === null ? 0 : xOf(active)
  const tipSide = activeX + 10 + tipWidth > W && activeX - 10 - tipWidth >= 0 ? 'left' : 'right'
  const tip = active === null ? null : h('div', {
    ref: tipRef, className: 'ash-tip', 'data-side': tipSide, style: { left: (activeX + (tipSide === 'left' ? -10 : 10)) + 'px' },
  },
    h('strong', null, days[active].date),
    visible.map(function (s) {
      const value = days[active][s.key]
      const swatch = ASH.isNum(value) ? s.color : 'var(--dsw-alias-border-l2)'
      const count = s.countKey === undefined ? '' : covered(props.tr, days[active][s.countKey], total)
      const change = s.changeKey !== undefined && ASH.isNum(days[active][s.changeKey]) ? ' ' + ASH.fmtPct(days[active][s.changeKey], true) : ''
      return h('span', { key: s.key },
        h('i', { style: { background: swatch } }),
        h('span', { className: 'ash-tip-label' }, s.label),
        h('b', null, s.valueFormat(value) + count + change))
    }))

  return h('div', { className: 'ash-plot', ref: ref },
    h('svg', {
      className: props.focus ? 'ash-svg ash-svg--focus' : 'ash-svg', width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'group', tabIndex: 0,
      'aria-label': props.ariaLabel, onPointerMove: onPointerMove, onPointerLeave: onPointerLeave,
      onClick: onClick, onKeyDown: onKeyDown,
    }, grid, marks, cursor, labels, xLabels, empty),
    tip)
}

/** A titled card around one chart, with a legend button that shows or hides each series it marks. */
function ChartCard(props) {
  const hidden = props.hidden || {}
  const legend = props.series.map(function (s) {
    const on = hidden[s.key] !== true
    return h('button', {
      key: s.key, type: 'button', className: 'ash-legend', 'aria-pressed': on ? 'true' : 'false',
      onClick: function () { props.onToggle(s.key) },
    }, h('i', { style: { background: s.color } }), s.label)
  })
  return h('section', { className: 'ash-card' },
    h('div', { className: 'ash-card-head' },
      h('div', { className: 'ash-card-title' }, h('h2', null, props.title), h('p', null, props.subtitle)),
      h('div', { className: 'ash-card-tools' }, h('div', { className: 'ash-legends' }, legend))),
    props.children)
}

/** One key-value pair of the single-day readout. */
function ReadoutItem(props) {
  return h('span', { className: 'ash-kv' },
    h('span', { className: 'ash-kv-label' }, props.label),
    h('b', { className: props.tone || '' }, props.value))
}

/** The aggregates of the active day. */
function Readout(props) {
  const t = props.t
  const day = props.day
  if (day === null) return null
  const total = props.total
  const price = ASH.isNum(day.avgPrice) ? ASH.fmt(day.avgPrice, 4) + ' ' + t('yuan') : ASH.DASH
  return h('div', { className: 'ash-readout', 'aria-live': 'polite' },
    h('span', { className: 'ash-readout-title' }, t('readout')),
    h(ReadoutItem, { label: t('date'), value: day.date }),
    h(ReadoutItem, { label: t('points'), value: ASH.fmtGrouped(day.close, 2) }),
    h(ReadoutItem, { label: t('change'), value: ASH.fmtPct(day.changePct, true), tone: signClass(day.changePct) }),
    h(ReadoutItem, { label: t('amount'), value: yiText(t, day.amount) + covered(t, day.amountCount, total) }),
    h(ReadoutItem, { label: t('avgPrice'), value: price + covered(t, day.priceCount, total) }),
    h(ReadoutItem, {
      label: t('totalShares'),
      value: ASH.isNum(day.totalShares)
        ? sharesText(t, day.totalShares) + covered(t, day.sharesCount, total)
          + (ASH.isNum(day.sharesChangePct) ? ' ' + ASH.fmtPct(day.sharesChangePct, true) : '')
        : t('sharesPending'),
    }),
    props.pinned
      ? h('span', { className: 'ash-pinned' }, t('pinned'),
        h('button', { type: 'button', className: 'ash-btn ash-btn--ghost', onClick: props.onUnpin }, t('unpin')))
      : h('span', { className: 'ash-readout-hint' }, t('readoutHint')))
}

/** The three indices as cards that also select the tab; each shows its latest session and the ETFs' combined figures. */
function IndexTabs(props) {
  const t = props.t
  const onKeyDown = function (event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const ids = props.series.map(function (item) { return item.id })
    const at = ids.indexOf(props.selected)
    if (at < 0) return
    event.preventDefault()
    const next = ids[(at + (event.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]
    props.onSelect(next)
    const node = document.getElementById('ash-tab-' + next)
    if (node !== null) node.focus()
  }
  return h('div', { className: 'ash-tabs', role: 'tablist', 'aria-label': t('tablist'), onKeyDown: onKeyDown },
    props.series.map(function (item) {
      const name = t('index.' + item.id)
      const last = item.ok && item.days.length > 0 ? item.days[item.days.length - 1] : null
      const etfs = Array.isArray(item.etfs) ? item.etfs : []
      // Shares are published a day late, so the card shows the latest day that has them.
      const shareDay = last === null ? null : item.days.slice().reverse().find(day => ASH.isNum(day.totalShares)) ?? null
      const selected = item.id === props.selected
      return h('button', {
        key: item.id, type: 'button', role: 'tab', id: 'ash-tab-' + item.id, tabIndex: selected ? 0 : -1,
        'aria-selected': selected ? 'true' : 'false', 'aria-controls': 'ash-panel',
        className: selected ? 'ash-tab ash-tab--on' : 'ash-tab',
        onClick: function () { props.onSelect(item.id) },
      },
        h('span', { className: 'ash-tab-name' }, name, h('small', null, item.indexCode)),
        last === null
          ? h('span', { className: 'ash-tab-failed' }, t('seriesFailed', { name: name }))
          : h(Fragment, null,
            h('span', { className: 'ash-tab-points' },
              ASH.fmtGrouped(last.close, 2),
              h('em', { className: signClass(last.changePct) }, ASH.fmtPct(last.changePct, true))),
            h('span', { className: 'ash-tab-meta' }, t('etfCount', { n: etfs.length }) + ' · ' + t('sharesAsOf', { date: sharesAsOf(t, etfs) })),
            h('span', { className: 'ash-tab-kv' }, h('span', null, t('amount')), h('b', null, yiText(t, last.amount) + covered(t, last.amountCount, etfs.length))),
            h('span', { className: 'ash-tab-kv' }, h('span', null, t('totalShares')),
              h('b', null, shareDay === null ? ASH.DASH : sharesText(t, shareDay.totalShares) + covered(t, shareDay.sharesCount, etfs.length)))))
    }))
}

/** Indeterminate progress line for the one operation the reader waits for. */
function Progress(props) {
  return h('div', { className: 'ash-progress', role: 'progressbar', 'aria-label': props.label },
    h('i', null))
}

function Toolbar(props) {
  const t = props.t
  return h('div', { className: 'ash-toolbar' },
    h('div', { className: 'ash-seg', role: 'group', 'aria-label': t('range') },
      ASH.RANGES.map(function (count) {
        return h('button', {
          key: count, type: 'button', 'aria-pressed': count === props.range ? 'true' : 'false',
          title: t('rangeOption', { n: count }), onClick: function () { props.onRange(count) },
        }, ASH.rangeLabel(t, count))
      })),
    h('button', {
      type: 'button', className: 'ash-btn ash-btn--outline', disabled: props.busy, onClick: props.onRefresh,
    }, h(RefreshIcon, null), props.busy ? t('refreshing') : t('refresh')))
}

/**
 * The row's configuration on the Plugins page: where the data is kept, and in which directory.
 * The page owner passes the Host's values (`form.state`) and write action (`form.mutate`) for this
 * row's entry, and renders the entry again whenever those values change.
 */
ASH.ConfigPage = function ConfigPage(props) {
  const t = props.tr
  const form = props.form
  const state = form === undefined || form === null ? null : form.state
  const [draft, setDraft] = React.useState(null)
  const [saving, setSaving] = React.useState(false)
  const [result, setResult] = React.useState(null)
  if (props.view === 'summary') return t('configSummary')
  if (state === null || state.status !== 'ready' || state.value === undefined || state.value === null) {
    return h('p', { className: 'ash-dim' }, t('configUnavailable'))
  }
  const stored = state.value.localStore === 'memory' ? 'memory' : 'json'
  const storedDir = typeof state.value.dataDir === 'string' ? state.value.dataDir : ''
  const value = draft === null ? stored : draft.localStore
  const dir = draft === null ? storedDir : draft.dataDir
  const dirty = value !== stored || dir.trim() !== storedDir
  const writable = state.writable !== false
  const change = function (next) {
    setDraft({ localStore: value, dataDir: dir, ...next })
    setResult(null)
  }
  const save = function () {
    setSaving(true)
    setResult(null)
    const done = function (ok) {
      setSaving(false)
      setResult(ok)
      if (ok) setDraft(null)
    }
    const ops = []
    if (value !== stored) ops.push({ op: 'set', path: ['localStore'], value: value })
    if (dir.trim() !== storedDir) ops.push({ op: 'set', path: ['dataDir'], value: dir.trim() })
    try {
      Promise.resolve(form.mutate(ops, state.revision)).then(function (ok) { done(ok === true) }, function () { done(false) })
    } catch (error) {
      done(false)
    }
  }
  // The form carries its own stylesheet: the Plugins page is shown without the panel open.
  return h('div', { className: 'ash-config' },
    h('style', null, ASH.CSS),
    h('div', { className: 'ash-config-head' },
      h('h3', null, t('configLocalStore')),
      h('p', null, t('configIntro'))),
    h('div', { className: 'ash-config-row' },
      h('div', { className: 'ash-config-text' },
        h('label', { className: 'ash-config-label', htmlFor: 'ashare-index-config-store' }, t('configLocalStoreLabel')),
        h('span', { className: 'ash-config-hint' }, t('configLocalStoreHint'))),
      h('select', {
        id: 'ashare-index-config-store', className: 'ash-config-control', value: value, disabled: saving || !writable,
        onChange: function (event) { change({ localStore: event.target.value }) },
      },
        h('option', { value: 'json' }, t('configJson')),
        h('option', { value: 'memory' }, t('configMemory')))),
    h('div', { className: 'ash-config-row' },
      h('div', { className: 'ash-config-text' },
        h('label', { className: 'ash-config-label', htmlFor: 'ashare-index-config-dir' }, t('configDataDir')),
        h('span', { className: 'ash-config-hint' }, t('configDataDirHint'))),
      h('input', {
        id: 'ashare-index-config-dir', className: 'ash-config-control', type: 'text', value: dir, spellCheck: false,
        placeholder: t('configDataDirPlaceholder'), disabled: saving || !writable || value === 'memory',
        onChange: function (event) { change({ dataDir: event.target.value }) },
      })),
    h('div', { className: 'ash-config-foot' },
      h('button', {
        type: 'button', className: 'ash-btn ash-btn--outline', disabled: saving || !writable || !dirty, onClick: save,
      }, saving ? t('configSaving') : t('configSave')),
      result === true ? h('span', { className: 'ash-config-hint', role: 'status' }, t('configSaved'))
        : result === false ? h('span', { className: 'ash-neg', role: 'status' }, t('configFailed')) : null,
      h('span', { className: 'ash-config-hint ash-config-apply' }, t('configApplyHint'))))
}

/**
 * The page registered into the `main` panel: header, index cards, the single-day readout, and two
 * charts over the selected index's aggregates — daily turnover, and total shares with average price.
 * Data is fetched once when the panel opens and on the update button only; there is no timer.
 */
ASH.AsharePage = function AsharePage(props) {
  const t = props.tr
  const [data, setData] = React.useState(null)
  const [status, setStatus] = React.useState('loading')
  const [error, setError] = React.useState(null)
  const [refreshing, setRefreshing] = React.useState(false)
  const [tab, setTab] = React.useState('hs300')
  const [range, setRange] = React.useState(ASH.DEFAULT_RANGE)
  const [hoverDate, setHoverDate] = React.useState(null)
  const [pinnedDate, setPinnedDate] = React.useState(null)
  const [hidden, setHidden] = React.useState({})
  const controllerRef = React.useRef(null)

  const start = React.useCallback(function (endpoint) {
    if (controllerRef.current !== null) controllerRef.current.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    const signal = controller.signal
    if (endpoint === 'refresh') setRefreshing(true)
    else { setStatus('loading'); setError(null) }
    const run = async function () {
      try {
        const connection = props.ctx.get('connection')
        const result = await connection.rpc.call(ASH.CHANNEL, endpoint, null, signal)
        if (signal.aborted) return
        if (!result.ok) {
          // The host's message stays as detail; the headline is the reader's language.
          const detail = result.error !== null && typeof result.error === 'object' ? result.error : {}
          const failure = new Error(t('err.requestFailed') + errorText(t, typeof detail.message === 'string' ? detail.message : ''))
          failure.localized = true
          if (detail.code === 'ashare-index/forbidden') failure.message = t('err.forbidden')
          throw failure
        }
        setData(result.value)
        setStatus('ready')
        setError(null)
        setRefreshing(false)
        // The Host answered from local data and said a fetch would add to it: fetch the
        // difference in the background, with the local data already on screen.
        if (endpoint === 'snapshot' && result.value.needsUpdate === true) start('refresh')
      } catch (reason) {
        if (signal.aborted) return
        setError(reason !== null && typeof reason === 'object' && reason.localized === true
          ? reason.message
          : t('err.requestFailed') + errorText(t, reason))
        setRefreshing(false)
        setStatus(function (previous) { return previous === 'ready' ? 'ready' : 'error' })
      }
    }
    run()
  }, [props.ctx, t])

  React.useEffect(function () {
    start('snapshot')
    return function () {
      if (controllerRef.current !== null) controllerRef.current.abort()
    }
  }, [start])

  const series = data !== null && Array.isArray(data.series) ? data.series : []
  const current = series.find(function (item) { return item.id === tab }) || series[0] || null
  const etfs = current !== null && Array.isArray(current.etfs) ? current.etfs : []
  const days = React.useMemo(function () {
    return current !== null && current.ok ? ASH.window(current.days, range) : []
  }, [current, range])

  const indexOf = React.useCallback(function (date) {
    if (date === null) return -1
    for (let i = 0; i < days.length; i++) if (days[i].date === date) return i
    return -1
  }, [days])
  const hoverIndex = indexOf(hoverDate)
  const pinnedIndex = indexOf(pinnedDate)
  // A pinned day stays selected under the pointer, so the arrow keys move what the reader sees.
  const activeIndex = pinnedIndex >= 0 ? pinnedIndex : hoverIndex >= 0 ? hoverIndex : days.length - 1
  const focus = hoverIndex >= 0 || pinnedIndex >= 0
  const activeDay = activeIndex >= 0 ? days[activeIndex] : null

  // A pin that the new index or range no longer contains is dropped, not kept for later.
  React.useEffect(function () {
    if (pinnedDate !== null && pinnedIndex < 0) setPinnedDate(null)
  }, [pinnedDate, pinnedIndex])

  const onPin = React.useCallback(function (date) {
    setPinnedDate(function (previous) { return previous === date ? null : date })
  }, [])
  const onToggle = React.useCallback(function (key) {
    setHidden(function (previous) {
      const next = Object.assign({}, previous)
      if (next[key] === true) delete next[key]
      else next[key] = true
      return next
    })
  }, [])

  const busy = status === 'loading' || refreshing
  const subtitle = data === null
    ? t('source')
    : t('source') + ' · ' + t('updated') + ' ' + ASH.fmtDateTime(data.fetchedAt)
      + (data.intraday ? ' · ' + t('intraday') : '')
      + (data.source === 'snapshot' ? ' · ' + t('snapshot') : data.source === 'local' ? ' · ' + t('local') : '')

  const header = h('header', { className: 'ash-header', 'data-window-drag': '' },
    h('div', { className: 'ash-heading' }, h('h1', null, t('title')), h('p', null, subtitle)),
    h(Toolbar, {
      t: t, range: range, busy: busy, onRefresh: function () { start('refresh') },
      onRange: function (count) { setRange(count); setHoverDate(null) },
    }),
    busy ? h(Progress, { label: refreshing ? t('refreshing') : t('loading') }) : null)

  let body
  if (data === null && status === 'loading') {
    body = h('div', { className: 'ash-state' },
      h('p', null, t('loading')),
      h('p', { className: 'ash-dim' }, t('loadingHint')))
  } else if (data === null) {
    body = h('div', { className: 'ash-state' },
      h('p', null, t('loadFailed')),
      h('p', { className: 'ash-dim' }, error || ''),
      h('button', { type: 'button', className: 'ash-btn ash-btn--outline', onClick: function () { start('snapshot') } }, t('retry')))
  } else {
    const retry = h('button', { type: 'button', className: 'ash-btn ash-btn--outline', onClick: function () { start('refresh') } }, t('retry'))
    // A failed update keeps the data already on screen and says so; only a cold failure shows the snapshot.
    const stale = data.stale === true ? t('staleNote') : ''
    const notice = data.source === 'snapshot'
      ? t('snapshotNote', { date: data.latestDate || ASH.DASH }) + errorText(t, data.error)
      : error !== null || data.error
        ? t('refreshFailed') + (error !== null ? ' · ' + error : errorText(t, data.error)) + (stale === '' ? '' : ' · ' + stale)
        : stale === '' ? null : stale
    let panel
    if (current === null) {
      panel = h('div', { className: 'ash-state' }, h('p', null, t('noSeries')), retry)
    } else if (!current.ok) {
      panel = h('div', { className: 'ash-state' },
        h('p', null, t('seriesFailed', { name: t('index.' + current.id) })),
        h('p', { className: 'ash-dim' }, errorText(t, current.error)),
        retry)
    } else {
      const chartProps = {
        days: days, activeIndex: activeIndex, focus: focus, emptyLabel: t('chartEmpty'), noDataLabel: t('seriesEmpty'),
        onHover: setHoverDate, onPin: onPin, tr: t, total: etfs.length,
      }
      // One line per kind of source that is missing for some ETFs.
      const warnings = (Array.isArray(current.warnings) ? current.warnings : []).map(function (warning) {
        return h('p', { key: warning.part }, t('warn.part', { n: warning.count, part: t('part.' + warning.part) }))
      })
      // The sources serve different windows, so the selected range can be longer than the history there is.
      const hints = []
      if (days.length > 0 && days.length < range) hints.push(t('shortHistory', { have: days.length, want: range }))
      // Older bars of a Shenzhen-listed fund can be missing, so the earliest days sum fewer funds.
      if (days.length > 0 && days[0].amountCount < etfs.length) hints.push(t('partialHistory', { n: days[0].amountCount, total: etfs.length }))
      const shareDays = days.filter(day => ASH.isNum(day.totalShares)).length
      const combinedSeries = [
        {
          key: 'totalSharesYi', kind: 'bar', axis: 'left', label: t('totalShares'), color: 'var(--ash-bar)',
          countKey: 'sharesCount', changeKey: 'sharesChangePct',
          tickFormat: function (v) { return ASH.fmtTick(v, 0) },
          valueFormat: function (v) { return ASH.isNum(v) ? ASH.fmtGrouped(v, 1) + ' ' + t('yiShares') : ASH.DASH },
        },
        {
          key: 'avgPrice', kind: 'line', axis: 'right', dashed: true, countKey: 'priceCount', label: t('avgPrice'), color: 'var(--ash-price)',
          tickFormat: function (v) { return ASH.fmtTick(v, 3) },
          valueFormat: function (v) { return ASH.isNum(v) ? ASH.fmt(v, 4) + ' ' + t('yuan') : ASH.DASH },
        },
      ]
      const first = days.length > 0 ? days[0].date : ''
      const last = days.length > 0 ? days[days.length - 1].date : ''
      const aria = function (title) { return t('chartAria', { title: title, first: first, last: last, n: days.length }) }
      panel = h(Fragment, null,
        h(Readout, {
          t: t, day: activeDay, total: etfs.length, pinned: pinnedIndex >= 0,
          onUnpin: function () { setPinnedDate(null) },
        }),
        warnings.length > 0 ? h('div', { className: 'ash-warnings' }, warnings) : null,
        hints.length > 0 ? h('div', { className: 'ash-hints' }, hints.map(hint => h('p', { key: hint }, hint))) : null,
        days.length === 0
          ? h('div', { className: 'ash-state' }, h('p', null, t('empty')))
          : h('div', { className: 'ash-grid' },
            h(ChartCard, { title: t('chart.amount.title'), subtitle: t('chart.amount.sub', { n: etfs.length }), series: [] },
              h(Chart, Object.assign({}, chartProps, {
                ariaLabel: aria(t('chart.amount.title')),
                series: [{
                  key: 'amountYi', kind: 'bar', axis: 'left', label: t('amount'), color: 'var(--ash-bar)', countKey: 'amountCount',
                  // The axis is in yi yuan; the locale scales it to the unit it names.
                  tickFormat: function (v) { return ASH.fmtTick(v * Number(t('yiScale')), 1) },
                  valueFormat: function (v) { return yiText(t, v * ASH.YI) },
                }],
              }))),
            h(ChartCard, {
              title: t('chart.combined.title'), hidden: hidden, onToggle: onToggle,
              subtitle: t('chart.combined.sub', { n: etfs.length }) + ' · ' + t('sharesAsOf', { date: sharesAsOf(t, etfs) })
                + (shareDays < days.length ? ' · ' + t('sharesCoverage', { have: shareDays, total: days.length }) : ''),
              series: combinedSeries,
            },
              h(Chart, Object.assign({}, chartProps, {
                ariaLabel: aria(t('chart.combined.title')), hidden: hidden, series: combinedSeries,
              })))),
        h('footer', { className: 'ash-notes' },
          h('p', null, t('note.shares', { n: etfs.length })),
          h('p', null, t('note.price', { n: etfs.length }))))
    }
    body = h('div', { className: 'ash-body' },
      notice === null ? null : h('p', { className: data.source === 'snapshot' ? 'ash-banner' : 'ash-banner ash-banner--error', role: 'status' }, notice),
      series.length > 0
        ? h(IndexTabs, { t: t, series: series, selected: current.id, onSelect: function (id) { setTab(id); setHoverDate(null) } })
        : null,
      h('div', {
        className: 'ash-panel', id: 'ash-panel', role: 'tabpanel',
        'aria-labelledby': current !== null ? 'ash-tab-' + current.id : undefined,
        // Escape releases the pin from anywhere in the panel; a focused chart handles its own first.
        onKeyDown: function (event) {
          if (event.key === 'Escape' && !event.defaultPrevented && pinnedDate !== null) setPinnedDate(null)
        },
      }, panel))
  }

  return h('div', { className: 'ash-root' },
    h('style', null, ASH.CSS),
    header,
    body)
}

/* Styles for the A-share index panel. Host tokens for surfaces and text; class names carry the ash- prefix. */
ASH.CSS = `
.ash-root {
  --ash-gutter: 20px;
  /* A-share convention: red for a rise, green for a fall. */
  --ash-up: #d92d20;
  --ash-down: #0f9d58;
  --ash-price: #b7791f;
  /* Bars stay neutral; the price line is amber. */
  --ash-bar: var(--dsw-alias-label-secondary);
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 14px;
  line-height: 1.6;
  /* The breakpoints below follow the panel's own width, not the window's. */
  container-type: inline-size;
}

body[data-ds-dark-theme] .ash-root {
  --ash-up: #ff6b5e;
  --ash-down: #34c27b;
  --ash-price: #f0b429;
}

.ash-root *,
.ash-root *::before,
.ash-root *::after {
  box-sizing: border-box;
}

.ash-root h1,
.ash-root h2,
.ash-root p {
  margin: 0;
}

/* Header: the title on the left, the toolbar on the right. On macOS desktop the traffic
   lights and, while the sidebar is collapsed, its reopen controls sit in the window's top
   strip; the frame publishes that strip's height as --dsh-frame-top-clearance, and the
   header starts below it (never less than the sidebar's own 52px strip), so the title and
   the toolbar never land under the window buttons in either sidebar state. The row marks
   itself data-window-drag so its blank area drags the window; its controls stay clickable. */
.ash-header {
  flex: none;
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  /* The host entry pages' 28px top inset, so this title sits level with theirs. */
  padding: 28px var(--ash-gutter) 12px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l3, var(--dsw-alias-border-l2));
}

html[data-platform='darwin'] .ash-header {
  padding-top: max(52px, calc(28px + var(--dsh-frame-top-clearance, 0px)));
}

.ash-heading {
  flex: 1 1 240px;
  min-width: 0;
}

.ash-heading h1 {
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
}

.ash-heading p {
  margin-top: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.ash-toolbar {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* Controls follow the host button geometry. */
.ash-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: var(--dsw-radius-md, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
}

.ash-btn:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.ash-btn--outline {
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
}

.ash-btn--ghost {
  height: 24px;
  padding: 0 8px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}

.ash-btn:active:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-active, var(--dsw-alias-bg-layer-2));
}

.ash-seg {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-bg-layer-2);
}

.ash-seg button {
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: var(--dsw-radius-xs, 4px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  cursor: pointer;
}

.ash-seg button[aria-pressed='true'] {
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
}

.ash-btn:focus-visible,
.ash-seg button:focus-visible,
.ash-tab:focus-visible,
.ash-legend:focus-visible,
.ash-svg:focus-visible {
  outline: var(--dsw-focus-ring-width, 1.5px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 1px;
}

@media (hover: hover) {
  .ash-btn:hover:not(:disabled),
  .ash-seg button:hover,
  .ash-tab:hover,
  .ash-legend:hover {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
  }
}

/* Indeterminate progress for the one operation the reader waits for; it lies on the
   header's bottom edge so showing it never moves the content below. */
.ash-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  overflow: hidden;
}

.ash-progress i {
  position: absolute;
  inset: 0;
  width: 40%;
  background: var(--dsw-alias-brand-primary);
  animation: ash-progress 1.2s ease-in-out infinite;
}

@keyframes ash-progress {
  from { transform: translateX(-100%); }
  to { transform: translateX(250%); }
}

.ash-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
  min-height: 0;
  padding: 16px var(--ash-gutter) 24px;
  overflow-y: auto;
  scrollbar-gutter: stable;
}

.ash-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

.ash-banner {
  padding: 8px 12px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.ash-banner--error {
  color: var(--dsw-alias-state-error-primary);
}

/* Index cards double as the tab list. */
.ash-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.ash-tab {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  padding: 12px 14px;
  border: 0;
  border-radius: var(--dsw-radius-lg, 12px);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.ash-tab--on {
  background: var(--dsw-alias-bg-base);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary);
}

.ash-tab-name {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}

.ash-tab-name small {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.ash-tab-points {
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: 22px;
  line-height: 30px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ash-tab-points em {
  font-size: 13px;
  font-style: normal;
  font-weight: 400;
}

.ash-tab-meta {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-tab-kv {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}

.ash-tab-kv b {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ash-tab-failed {
  color: var(--dsw-alias-state-error-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.ash-pos {
  color: var(--ash-up);
}

.ash-neg {
  color: var(--ash-down);
}

.ash-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 20px;
  padding: 10px 14px;
  border-radius: var(--dsw-radius-md, 8px);
  background: var(--dsw-alias-bg-layer-1);
}

.ash-kv {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  font-size: 13px;
  line-height: 20px;
}

.ash-kv-label {
  color: var(--dsw-alias-label-secondary);
}

.ash-kv b {
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.ash-readout-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-readout-title {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-pinned {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-warnings {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--dsw-alias-state-warn-primary);
  font-size: 12px;
  line-height: 18px;
}

.ash-hints {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-config {
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 680px;
  padding: 16px 18px 14px;
  border-radius: var(--dsw-radius-lg, 12px);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  font-size: 13px;
  line-height: 20px;
}

.ash-config-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.ash-config-head h3 {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
}

.ash-config-head p,
.ash-config-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

/* One field: its name and note on the left, its control on the right. */
.ash-config-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: start;
  gap: 4px 24px;
}

.ash-config-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.ash-config-label {
  font-weight: 500;
}

.ash-config-control {
  width: 100%;
  min-width: 0;
  padding: 6px 10px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
}

.ash-config-control:disabled {
  opacity: 0.55;
}

.ash-config-control:focus-visible {
  outline: var(--dsw-focus-ring-width, 1.5px) solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 1px;
}

.ash-config-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
  padding-top: 14px;
  border-top: var(--dsh-hairline-width, 0.5px) solid var(--dsw-alias-border-l1);
}

.ash-config-apply {
  margin-left: auto;
}

@container (max-width: 480px) {
  .ash-config-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .ash-config-apply {
    margin-left: 0;
  }
}

.ash-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ash-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 12px 14px 10px;
  border-radius: var(--dsw-radius-lg, 12px);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
}

.ash-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 4px 12px;
}

.ash-card-title h2 {
  font-size: 14px;
  line-height: 22px;
  font-weight: 500;
}

.ash-card-title p {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-legends {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
}

.ash-card-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
}

.ash-legend {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 24px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 6px);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
}

button.ash-legend {
  cursor: pointer;
}

.ash-legend[aria-pressed='false'] {
  opacity: 0.45;
}

.ash-legend i,
.ash-tip i {
  flex: none;
  width: 8px;
  height: 8px;
  border-radius: 2px;
}

.ash-plot {
  position: relative;
  min-width: 0;
}

.ash-svg {
  display: block;
  cursor: crosshair;
  touch-action: pan-y;
}

.ash-svg:focus-visible {
  outline-offset: -2px;
}

.ash-gridline {
  stroke: var(--dsw-alias-border-l1);
  stroke-width: 0.5;
}

.ash-zero {
  stroke: var(--dsw-alias-border-l2);
  stroke-width: 1;
}

.ash-axis-text {
  fill: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.ash-bar {
  opacity: 0.9;
}

/* A bar that sums fewer funds than the index has. */
.ash-bar--partial {
  opacity: 0.5;
}

/* While one day is under the crosshair, the other bars step back. */
.ash-svg--focus .ash-bar {
  opacity: 0.32;
}

.ash-svg--focus .ash-bar--partial {
  opacity: 0.2;
}

.ash-line {
  fill: none;
  stroke-width: 1.6;
  stroke-linejoin: round;
  stroke-linecap: round;
}

/* The price line over the bars, told apart from them without relying on colour. */
.ash-line--alt {
  stroke-dasharray: 5 3;
}

.ash-cursor {
  stroke: var(--dsw-alias-label-secondary);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.ash-dot {
  stroke: var(--dsw-alias-bg-base);
  stroke-width: 1.5;
}

.ash-tip {
  position: absolute;
  top: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 10px;
  border-radius: var(--dsw-radius-sm, 6px);
  background: var(--dsw-alias-bg-overlay);
  box-shadow: var(--dsw-elevation-soft, 0 4px 12px rgb(0 0 0 / 12%));
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  pointer-events: none;
}

.ash-tip[data-side='left'] {
  transform: translateX(-100%);
}

.ash-tip strong {
  font-weight: 500;
}

.ash-tip > span {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-secondary);
  font-variant-numeric: tabular-nums;
}

.ash-tip-label {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ash-tip b {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}

.ash-notes {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.ash-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 160px;
  padding: 24px;
  color: var(--dsw-alias-label-secondary);
  text-align: center;
}

.ash-dim {
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}

@container (max-width: 720px) {
  /* A container query cannot restyle its own container, so the gutter moves on the rows that read it. */
  .ash-header,
  .ash-body {
    --ash-gutter: 14px;
  }

  .ash-tabs {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ash-progress i {
    width: 100%;
    animation: none;
    opacity: 0.5;
  }
}
`

    return {
      inject: ['slots', 'locale', 'connection'],
      apply: function (ctx) {
        ctx.effect(function () { return ctx.locale.register(ASH.NS, ASH.dicts) }, 'ashare-index: dictionaries')
        const t = ctx.locale.bind(ASH.NS)
        const Page = function () { return h(ASH.AsharePage, { ctx: ctx, tr: t }) }
        // The Plugins page opens this entry from the row's configure control.
        const ConfigPage = function (props) { return h(ASH.ConfigPage, Object.assign({ tr: t }, props)) }
        ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: ASH.PANEL_ID, locale: ASH.NS }, Page)
        })
        ctx.slots.inject('plugins.row.config', function () {
          return ctx.slots.register({ name: 'plugins.row.config', key: '@haisheng2017/dsh-ashare-index#ashare-index', locale: ASH.NS }, ConfigPage)
        })
        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist', id: ASH.PANEL_ID, order: 20, locale: ASH.NS,
            label: function () { return t('panel') },
          }, PanelIcon)
        })
      },
    }
  },
})
