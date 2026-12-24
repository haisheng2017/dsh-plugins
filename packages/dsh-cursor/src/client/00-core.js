/* Shared helpers for the Cursor subscription panel. */
const React = require('react')
const h = React.createElement
const CUR = {}

CUR.NS = 'cursorSubscription'
CUR.PANEL_ID = 'cursor'
CUR.CHANNEL = '/cursor'

CUR.localeId = function (ctx) {
  try {
    const locale = ctx.locale
    const snapshot = typeof locale.getSnapshot === 'function' ? locale.getSnapshot() : locale.getLocale()
    return snapshot && snapshot.active ? snapshot.active : 'en'
  } catch (error) {
    return 'en'
  }
}

CUR.intlLocale = function (localeId) {
  const value = String(localeId || 'en').toLowerCase()
  if (value.startsWith('zh')) return 'zh-CN'
  if (value.startsWith('en')) return 'en-US'
  return 'en-US'
}

CUR.formatDateTime = function (iso, localeId) {
  if (typeof iso !== 'string' || iso === '') return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat(CUR.intlLocale(localeId), { dateStyle: 'medium', timeStyle: 'short' }).format(date)
  } catch (error) {
    return date.toISOString()
  }
}

CUR.formatTokens = function (value, localeId) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return ''
  try {
    return new Intl.NumberFormat(CUR.intlLocale(localeId), { notation: 'compact', maximumFractionDigits: 1 }).format(value)
  } catch (error) {
    return String(value)
  }
}

CUR.formatPercent = function (value, localeId) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  try {
    return new Intl.NumberFormat(CUR.intlLocale(localeId), {
      style: 'percent',
      maximumFractionDigits: 1,
    }).format(value / 100)
  } catch (error) {
    return (Math.round(value * 10) / 10) + '%'
  }
}

CUR.formatMoney = function (value, localeId) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  try {
    return new Intl.NumberFormat(CUR.intlLocale(localeId), {
      style: 'currency',
      currency: 'USD',
    }).format(value)
  } catch (error) {
    return '$' + value.toFixed(2)
  }
}

CUR.sourceLabel = function (data, t) {
  if (data && data.source === 'keychain') return t('sourceKeychain')
  if (data && data.source === 'file') return t('sourceFile')
  if (data && data.source === 'environment') return t('sourceEnvironment')
  if (data && typeof data.sourceLabel === 'string' && data.sourceLabel !== '') return data.sourceLabel
  return t('sourceUnknown')
}

CUR.isDefaultSelection = function (data, modelId) {
  const current = data && data.defaultSelection
  return Boolean(current && current.provider === 'cursor' && current.model === modelId)
}

CUR.errorNotice = function (code, message, t) {
  const map = {
    ACCOUNT_SIGN_IN_REQUIRED: 'errorNoLogin',
    AUTH: 'errorAuth',
    EMPTY_RESPONSE: 'errorEmpty',
    RATE_LIMIT: 'errorRate',
    QUOTA: 'errorQuota',
    ACCOUNT_QUOTA: 'errorQuota',
    ABORTED: 'errorAborted',
  }
  const key = map[code]
  if (key) {
    return {
      title: t(key),
      detail: typeof message === 'string' && message !== '' && message !== t(key) ? message : '',
    }
  }
  return {
    title: t('errorGeneric'),
    detail: typeof message === 'string' && message !== '' ? message : String(code || ''),
  }
}

CUR.RefreshIcon = function RefreshIcon() {
  return h('svg', {
    width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true',
  },
  h('path', {
    d: 'M20 12a8 8 0 1 1-2.34-5.66',
    stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round',
  }),
  h('path', {
    d: 'M20 4v5h-5',
    stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
  }))
}

CUR.SparkIcon = function SparkIcon() {
  return h('svg', {
    width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true',
  },
  h('path', {
    d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z',
    stroke: 'currentColor', strokeWidth: 1.8, strokeLinejoin: 'round',
  }))
}

CUR.PanelIcon = function PanelIcon(props) {
  const size = props && typeof props.size === 'number' ? props.size : 16
  return h('svg', {
    width: size, height: size, viewBox: '0 0 36 36', fill: 'none', 'aria-hidden': 'true',
    style: { display: 'block' },
  },
  h('g', { transform: 'translate(-2.4 0)' },
    h('path', {
      d: 'M9.5 8.8L25.4 17.1L18.8 19.3L16.2 25.8L9.5 8.8Z',
      fill: 'currentColor', fillOpacity: 0.18,
      stroke: 'currentColor', strokeWidth: 2.2, strokeLinejoin: 'round',
    }),
    h('path', {
      d: 'M17.2 19.9L25.1 27.8',
      stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round',
    }),
    h('path', {
      d: 'M27.1 8.1L28.1 11.4L31.4 12.4L28.1 13.4L27.1 16.7L26.1 13.4L22.8 12.4L26.1 11.4L27.1 8.1Z',
      fill: 'currentColor', fillOpacity: 0.75,
    })))
}
