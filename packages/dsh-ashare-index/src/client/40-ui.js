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
