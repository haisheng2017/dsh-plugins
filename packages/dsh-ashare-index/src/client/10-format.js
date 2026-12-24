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
