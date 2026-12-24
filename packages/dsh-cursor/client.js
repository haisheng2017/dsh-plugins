/* Built from src/client/ by build.mjs — edit the sources, then run `node build.mjs`. */
/* Client module registration: the left-sidebar entry and the Cursor subscription panel. */
window.__ModuleLoader__.load({
  id: '@haisheng2017/dsh-cursor',
  factory: function (require) {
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

CUR.dicts = {
  zh: {
    panel: 'Cursor',
    title: 'Cursor 订阅',
    subtitle: '通过本机已登录的 cursor-agent 使用 Cursor 订阅模型。',
    refresh: '刷新',
    refreshing: '刷新中…',
    loading: '正在读取本地 Cursor 登录…',
    loadingHint: '面板只读取登录状态与模型列表，不显示凭据。',
    errorTitle: '无法读取 Cursor 状态',
    errorGeneric: 'Cursor 请求失败。',
    errorNoLogin: '未找到 Cursor 登录。请在终端运行 cursor-agent login，然后刷新。',
    errorAuth: 'Cursor 拒绝了当前登录。请重新运行 cursor-agent login，然后刷新。',
    errorEmpty: 'Cursor 返回了空响应。',
    errorRate: 'Cursor 正在限制此账号的请求频率，请稍后再试。',
    errorQuota: '此账号的 Cursor 用量限额已用尽。',
    errorAborted: '请求已取消。',
    sourceKeychain: 'macOS 钥匙串',
    sourceFile: '~/.cursor/auth.json',
    sourceEnvironment: 'CURSOR_ACCESS_TOKEN',
    sourceUnknown: '未知来源',
    signedOutTitle: '本机没有 Cursor 登录',
    signedOutBody: '此插件使用 cursor-agent 保存在本机的订阅会话，不会运行 cursor-agent 来发送 prompt。请在终端登录一次，然后刷新此面板。',
    loginCommand: 'cursor-agent login',
    loginHint: '登录信息来自系统钥匙串或 ~/.cursor/auth.json，只在本机使用，并且只发送给 Cursor。',
    statusTitle: '连接状态',
    statusConnected: '已连接',
    statusExpired: '已过期',
    statusDisconnected: '未登录',
    statusAccount: '账号',
    statusUnknownAccount: 'Cursor 账号',
    statusSource: '登录来源',
    statusExpires: '令牌到期时间',
    statusUnknownExpiry: '未知',
    statusModels: '模型数',
    statusRefreshable: '支持自动刷新令牌',
    statusDpop: 'DPoP 绑定登录',
    statusDpopDetail: '当前访问令牌在到期前可用；此插件无法刷新 DPoP 绑定登录。到期后请重新运行 cursor-agent login。',
    catalogWarning: '模型列表刷新警告',
    catalogWarningDetail: '无法刷新 Cursor 模型列表：{message}',
    providerMissing: '当前 profile 未注册 Cursor provider。请检查 LLM 服务是否已挂载。',
    credentialProblem: '本地 Cursor 登录存在问题',
    loginExpired: 'Cursor 登录已过期',
    loginExpiredBody: '保存的 Cursor 会话已过期且无法自动续期。请在终端运行 cursor-agent login，然后刷新此面板。',
    invalidCredentialTitle: '保存的凭据不是订阅会话',
    invalidCredentialBody: '保存的凭据看起来是 API key。此插件使用 cursor-agent 的订阅会话。请运行 cursor-agent login，然后刷新此面板。',
    credentialUnavailableTitle: '无法读取 Cursor 登录',
    credentialUnavailableBody: '请解锁系统钥匙串或修复本地 cursor-agent 凭据存储，然后刷新此面板。',
    useInChat: '要在对话中使用 Cursor，请在编辑器的模型选择器（或 /model）中选择 Cursor。下方模型列表只用于选择快速测试和默认模型。',
    quickTestTitle: '快速测试',
    quickTestBody: '通过已注册的 Cursor provider 直接发送一条短测试。这会真实使用订阅额度，但不会改变当前对话的模型。',
    modelLabel: '测试/默认模型',
    promptLabel: '测试提示词',
    promptPlaceholder: '回复：OK',
    runTest: '运行测试',
    testing: '测试中…',
    cancelTest: '取消',
    testResult: '回复',
    testReasoning: '思考',
    testEmpty: '模型没有返回可见文本。',
    testSuccess: 'Cursor 已通过订阅 provider 回复。',
    defaultButton: '设为默认模型',
    savingDefault: '保存中…',
    defaultDone: '已保存为新会话的默认模型。',
    defaultCurrent: '当前默认模型',
    defaultNone: '未设置',
    defaultNotListed: '不在当前 Cursor 模型列表中',
    defaultOtherProvider: '其他 provider：{provider}',
    defaultUnavailable: '当前 profile 未提供默认模型服务。',
    defaultHint: '新会话和未单独选择模型的会话会使用此默认值；已有对话可在模型选择器中切换。',
    modelsTitle: '可用模型',
    modelsCount: '{count} 个模型',
    modelsSearch: '筛选模型',
    modelsSearchPlaceholder: '搜索模型',
    modelsEmpty: '暂无模型。登录后请刷新。',
    modelsEmptyFilter: '没有符合筛选条件的模型。',
    modelsAutoHint: 'Auto 会让 Cursor 为当前账号选择可用模型。',
    modelsContext: '{tokens} 上下文',
    modelsDefaultBadge: '默认',
    footerNote: '在对话的模型选择器（或 /model）中选择 Cursor 即可使用这些模型。侧边栏负责默认模型和快速测试。',
    footerLimitation: '请求直接使用 Cursor 的私有 agent 协议，不通过 cursor-agent 发送 prompt。Cursor 内置工具已禁用；DeepSeek Harness 的工具通过 MCP 提供，并由 Harness 执行。',
    warningTitle: '提示',
    retry: '重试',
    progressLabel: '正在检查 Cursor',
    testError: '测试失败',
    defaultError: '保存默认模型失败',
    usageTitle: 'Cursor 账号用量',
    usageResets: '重置时间：{date}',
    usageMerged: '统一按量计费',
    usageCursorModels: 'Cursor 模型',
    usageOtherModels: '其他模型',
    usageTotal: '包含额度总用量',
    usageNoPercentages: 'Cursor 未返回该套餐的用量百分比。',
    usageOnDemand: '按量付费',
    usageOnDemandFixed: '已用 {used} / 上限 {limit}',
    usageOnDemandDisabled: '已关闭',
    usageOnDemandUnlimited: '已用 {used}，未设上限',
    usageOnDemandUnknown: '已用 {used}，上限未知',
    usageUnknown: '未知',
    usageTeamPool: '团队池',
    usageLast24h: '最近 24 小时',
    usageCalls: '{count} 次调用',
    usageInput: '输入',
    usageOutput: '输出',
    usageCacheRead: '缓存读取',
    usageCacheWrite: '缓存写入',
    usageEventsPartialNote: 'Token 统计仅覆盖最新 {fetched} 条记录。',
    usageNoEvents: '最近 24 小时没有用量记录。',
    usageProblems: '未能完整读取 Cursor 账号用量',
    usageUpdated: '更新于 {time}',
  },
  en: {
    panel: 'Cursor',
    title: 'Cursor subscription',
    subtitle: 'Use Cursor models through the cursor-agent login already on this machine.',
    refresh: 'Refresh',
    refreshing: 'Refreshing…',
    loading: 'Checking the local Cursor login…',
    loadingHint: 'The panel reads login status and the model list. It never shows credentials.',
    errorTitle: 'Cursor status unavailable',
    errorGeneric: 'Cursor request failed.',
    errorNoLogin: 'No Cursor login was found. Run cursor-agent login in a terminal, then select Refresh.',
    errorAuth: 'Cursor rejected the login. Run cursor-agent login again, then select Refresh.',
    errorEmpty: 'Cursor returned an empty response.',
    errorRate: 'Cursor is rate limiting this account. Try again later.',
    errorQuota: "Cursor's usage limit for this account was reached.",
    errorAborted: 'The request was aborted.',
    sourceKeychain: 'macOS Keychain',
    sourceFile: '~/.cursor/auth.json',
    sourceEnvironment: 'CURSOR_ACCESS_TOKEN',
    sourceUnknown: 'Unknown source',
    signedOutTitle: 'No local Cursor login',
    signedOutBody: 'This plugin uses the subscription session cursor-agent stores on this machine. It does not run cursor-agent to send prompts. Sign in once in a terminal, then refresh this panel.',
    loginCommand: 'cursor-agent login',
    loginHint: 'The login comes from the system keychain or ~/.cursor/auth.json. It stays on this machine and is sent only to Cursor.',
    statusTitle: 'Connection',
    statusConnected: 'Connected',
    statusExpired: 'Expired',
    statusDisconnected: 'Not signed in',
    statusAccount: 'Account',
    statusUnknownAccount: 'Cursor account',
    statusSource: 'Login source',
    statusExpires: 'Token expiry',
    statusUnknownExpiry: 'Unknown',
    statusModels: 'Models',
    statusRefreshable: 'Automatic token refresh available',
    statusDpop: 'DPoP-bound login',
    statusDpopDetail: 'The current access token works until it expires; this plugin cannot refresh a DPoP-bound login. Sign in again with cursor-agent when it expires.',
    catalogWarning: 'Model list warning',
    catalogWarningDetail: 'Could not refresh the Cursor model list: {message}',
    providerMissing: 'The Cursor provider is not registered in this profile. Check that the LLM service is mounted.',
    credentialProblem: 'Local Cursor login problem',
    loginExpired: 'Cursor login expired',
    loginExpiredBody: 'The stored Cursor session has expired and cannot be renewed automatically. Run cursor-agent login in a terminal, then refresh this panel.',
    invalidCredentialTitle: 'Stored credential is not a subscription session',
    invalidCredentialBody: 'The stored credential looks like an API key. This plugin uses the subscription session from cursor-agent. Run cursor-agent login, then refresh this panel.',
    credentialUnavailableTitle: 'Could not read the Cursor login',
    credentialUnavailableBody: 'Unlock the system keychain or repair the local cursor-agent credential store, then refresh this panel.',
    useInChat: 'To use Cursor in a conversation, choose Cursor in the composer model picker (or /model). The model list below only selects the quick-test and default model.',
    quickTestTitle: 'Quick test',
    quickTestBody: 'Send a small prompt directly through the registered Cursor provider. This is a real subscription request and does not change the current conversation\'s model.',
    modelLabel: 'Quick-test/default model',
    promptLabel: 'Test prompt',
    promptPlaceholder: 'Reply with exactly: OK',
    runTest: 'Run test',
    testing: 'Testing…',
    cancelTest: 'Cancel',
    testResult: 'Reply',
    testReasoning: 'Reasoning',
    testEmpty: 'The model returned no visible text.',
    testSuccess: 'Cursor replied through the subscription provider.',
    defaultButton: 'Set as default',
    savingDefault: 'Saving…',
    defaultDone: 'Default model saved for new sessions.',
    defaultCurrent: 'Current default',
    defaultNone: 'Not set',
    defaultNotListed: 'Not in the current Cursor model list',
    defaultOtherProvider: 'Other provider: {provider}',
    defaultUnavailable: 'The default-model service is not available in this profile.',
    defaultHint: 'New sessions and sessions without a chosen model use this default. Use the model picker to switch an existing conversation.',
    modelsTitle: 'Available models',
    modelsCount: '{count} models',
    modelsSearch: 'Filter models',
    modelsSearchPlaceholder: 'Search models',
    modelsEmpty: 'No models are available. Refresh after signing in.',
    modelsEmptyFilter: 'No models match this filter.',
    modelsAutoHint: 'Auto lets Cursor choose an available model for the account.',
    modelsContext: '{tokens} context',
    modelsDefaultBadge: 'Default',
    footerNote: 'Choose Cursor in the composer model picker (or /model) to use these models. The sidebar sets the default and runs quick checks.',
    footerLimitation: "Requests use Cursor's private agent protocol, not cursor-agent's prompt command. Cursor's own tools are disabled; DeepSeek Harness tools are offered through MCP and executed by the harness.",
    warningTitle: 'Notice',
    retry: 'Retry',
    progressLabel: 'Checking Cursor',
    testError: 'Test failed',
    defaultError: 'Could not save the default model',
    usageTitle: 'Cursor account usage',
    usageResets: 'Resets {date}',
    usageMerged: 'Unified usage-based billing',
    usageCursorModels: 'Cursor models',
    usageOtherModels: 'Other models',
    usageTotal: 'Total included usage',
    usageNoPercentages: 'Cursor did not report usage percentages for this plan.',
    usageOnDemand: 'On-demand',
    usageOnDemandFixed: '{used} of {limit}',
    usageOnDemandDisabled: 'Off',
    usageOnDemandUnlimited: '{used}, no limit set',
    usageOnDemandUnknown: '{used} used, limit unknown',
    usageUnknown: 'Unknown',
    usageTeamPool: 'team pool',
    usageLast24h: 'Last 24 hours',
    usageCalls: '{count} calls',
    usageInput: 'Input',
    usageOutput: 'Output',
    usageCacheRead: 'Cache read',
    usageCacheWrite: 'Cache write',
    usageEventsPartialNote: 'Token totals cover the latest {fetched} events.',
    usageNoEvents: 'No usage events in the last 24 hours.',
    usageProblems: 'Could not fully read Cursor account usage',
    usageUpdated: 'Updated {time}',
  },
}

CUR.Notice = function Notice(props) {
  const tone = props.tone || 'info'
  return h('div', {
    className: 'cur-notice cur-notice--' + tone,
    role: tone === 'error' ? 'alert' : 'status',
  },
  props.title ? h('strong', { className: 'cur-notice-title' }, props.title) : null,
  props.children ? h('div', { className: 'cur-notice-body' }, props.children) : null)
}

CUR.Stat = function Stat(props) {
  return h('div', { className: 'cur-stat' },
    h('div', { className: 'cur-stat-label' }, props.label),
    h('div', { className: 'cur-stat-value' }, props.value),
    props.sub ? h('div', { className: 'cur-stat-sub' }, props.sub) : null)
}

CUR.Loading = function Loading(props) {
  return h('div', { className: 'cur-state' },
    h('p', { className: 'cur-state-title' }, props.t('loading')),
    h('p', { className: 'cur-state-body' }, props.t('loadingHint')))
}

CUR.Page = function Page(props) {
  const t = props.tr
  const ctx = props.ctx
  const localeId = CUR.localeId(ctx)
  const [data, setData] = React.useState(null)
  const [status, setStatus] = React.useState('loading')
  const [error, setError] = React.useState(null)
  const [refreshing, setRefreshing] = React.useState(false)
  const [selectedModel, setSelectedModel] = React.useState('auto')
  const [filter, setFilter] = React.useState('')
  const [prompt, setPrompt] = React.useState('')
  const [test, setTest] = React.useState({ status: 'idle' })
  const [testPending, setTestPending] = React.useState(false)
  const [defaultPending, setDefaultPending] = React.useState(false)
  const [notice, setNotice] = React.useState(null)
  const dataRef = React.useRef(null)
  const initializedModelRef = React.useRef(false)
  const mountedRef = React.useRef(true)
  const loadControllerRef = React.useRef(null)
  const testControllerRef = React.useRef(null)
  const defaultControllerRef = React.useRef(null)

  const load = React.useCallback(function (force) {
    if (force && (testControllerRef.current !== null || defaultControllerRef.current !== null)) return
    if (loadControllerRef.current !== null) loadControllerRef.current.abort()
    const controller = new AbortController()
    loadControllerRef.current = controller
    const signal = controller.signal
    if (force) setRefreshing(true)
    if (dataRef.current === null && !force) setStatus('loading')
    if (force) setNotice(null)
    const run = async function () {
      try {
        const connection = ctx.get('connection')
        if (connection === undefined || !connection.rpc || typeof connection.rpc.call !== 'function') {
          throw new Error(t('errorGeneric'))
        }
        const result = await connection.rpc.call(CUR.CHANNEL, force ? 'refresh' : 'state', {}, signal)
        if (signal.aborted) return
        if (!result || result.ok !== true) {
          const notice = CUR.errorNotice(
            result && result.error ? result.error.code : 'UNKNOWN',
            result && result.error ? result.error.message : t('errorGeneric'),
            t,
          )
          setError(notice)
          setStatus(function (previous) { return dataRef.current === null ? 'error' : 'ready' })
          setRefreshing(false)
          return
        }
        dataRef.current = result.value
        setData(result.value)
        setStatus('ready')
        setError(null)
        setRefreshing(false)
      } catch (reason) {
        if (signal.aborted) return
        setError({ title: t('errorTitle'), detail: reason && reason.message ? reason.message : t('errorGeneric') })
        setStatus(function (previous) { return dataRef.current === null ? 'error' : 'ready' })
        setRefreshing(false)
      } finally {
        if (loadControllerRef.current === controller) loadControllerRef.current = null
      }
    }
    run()
  }, [ctx, t])

  React.useEffect(function () {
    mountedRef.current = true
    load(false)
    return function () {
      mountedRef.current = false
      if (loadControllerRef.current !== null) loadControllerRef.current.abort()
      if (testControllerRef.current !== null) testControllerRef.current.abort()
      if (defaultControllerRef.current !== null) defaultControllerRef.current.abort()
    }
  }, [load])

  React.useEffect(function () {
    if (data === null) return
    const models = Array.isArray(data.models) ? data.models : []
    if (models.length === 0) return
    if (!initializedModelRef.current) {
      initializedModelRef.current = true
      const current = data.defaultSelection
      if (current && current.provider === 'cursor'
        && models.some(function (model) { return model.id === current.model })) {
        setSelectedModel(current.model)
        return
      }
    }
    if (models.length > 0 && !models.some(function (model) { return model.id === selectedModel })) {
      setSelectedModel(models[0].id)
    }
  }, [data, selectedModel])

  const models = data && Array.isArray(data.models) ? data.models : []
  const normalizedFilter = filter.trim().toLowerCase()
  const filteredModels = normalizedFilter === ''
    ? models
    : models.filter(function (model) {
      return String(model.name || '').toLowerCase().indexOf(normalizedFilter) !== -1
        || String(model.id || '').toLowerCase().indexOf(normalizedFilter) !== -1
    })
  const isCurrentDefault = CUR.isDefaultSelection(data, selectedModel)
  const testRunning = testPending
  const defaultSaving = defaultPending
  const actionBusy = testPending || defaultPending
  const connected = Boolean(data && data.loggedIn && !data.expired)
  const bodyBusy = refreshing || status === 'loading' || actionBusy

  const selectModel = function (modelId) {
    if (loadControllerRef.current !== null
      || testControllerRef.current !== null
      || defaultControllerRef.current !== null) return
    setSelectedModel(modelId)
    setNotice(null)
    setTest(function (previous) { return previous.status === 'running' ? previous : { status: 'idle' } })
  }

  const runTest = async function () {
    if (!connected || actionBusy || refreshing || status === 'loading'
      || models.length === 0 || !data.providerRegistered
      || loadControllerRef.current !== null || defaultControllerRef.current !== null) return
    if (testControllerRef.current !== null) testControllerRef.current.abort()
    const controller = new AbortController()
    testControllerRef.current = controller
    const signal = controller.signal
    setTestPending(true)
    setTest({ status: 'running', model: selectedModel })
    try {
      const connection = ctx.get('connection')
      if (connection === undefined || !connection.rpc || typeof connection.rpc.call !== 'function') {
        throw new Error(t('errorGeneric'))
      }
      const result = await connection.rpc.call(CUR.CHANNEL, 'test', {
        model: selectedModel,
        prompt,
      }, signal)
      if (signal.aborted) return
      if (!result || result.ok !== true) {
        const info = CUR.errorNotice(
          result && result.error ? result.error.code : 'UNKNOWN',
          result && result.error ? result.error.message : t('errorGeneric'),
          t,
        )
        setTest({ status: 'error', model: selectedModel, info })
        return
      }
      setTest({
        status: 'done',
        model: result.value.model,
        text: typeof result.value.text === 'string' ? result.value.text : '',
        reasoning: typeof result.value.reasoning === 'string' ? result.value.reasoning : '',
        usage: result.value.usage,
      })
    } catch (reason) {
      if (signal.aborted) return
      setTest({
        status: 'error',
        model: selectedModel,
        info: {
          title: t('testError'),
          detail: reason && reason.message ? reason.message : t('errorGeneric'),
        },
      })
    } finally {
      if (testControllerRef.current === controller) {
        testControllerRef.current = null
        if (mountedRef.current) setTestPending(false)
      }
    }
  }

  const cancelTest = function () {
    const controller = testControllerRef.current
    if (controller === null) return
    testControllerRef.current = null
    controller.abort()
    if (mountedRef.current) {
      setTestPending(false)
      setTest({ status: 'idle' })
    }
  }

  const saveDefault = async function () {
    if (!connected || isCurrentDefault || actionBusy || refreshing || status === 'loading'
      || models.length === 0 || !data.providerRegistered
      || loadControllerRef.current !== null || testControllerRef.current !== null) return
    if (defaultControllerRef.current !== null) defaultControllerRef.current.abort()
    const controller = new AbortController()
    defaultControllerRef.current = controller
    const signal = controller.signal
    setDefaultPending(true)
    setNotice(null)
    try {
      const connection = ctx.get('connection')
      if (connection === undefined || !connection.rpc || typeof connection.rpc.call !== 'function') {
        throw new Error(t('errorGeneric'))
      }
      const result = await connection.rpc.call(CUR.CHANNEL, 'default', { model: selectedModel }, signal)
      if (signal.aborted) return
      if (!result || result.ok !== true) {
        const info = CUR.errorNotice(
          result && result.error ? result.error.code : 'UNKNOWN',
          result && result.error ? result.error.message : t('errorGeneric'),
          t,
        )
        setNotice({ tone: 'error', title: t('defaultError'), detail: info.detail || info.title })
        return
      }
      dataRef.current = result.value
      setData(result.value)
      setNotice({ tone: 'success', detail: t('defaultDone') })
    } catch (reason) {
      if (signal.aborted) return
      setNotice({
        tone: 'error',
        title: t('defaultError'),
        detail: reason && reason.message ? reason.message : t('errorGeneric'),
      })
    } finally {
      if (defaultControllerRef.current === controller) {
        defaultControllerRef.current = null
        if (mountedRef.current) setDefaultPending(false)
      }
    }
  }

  const locale = localeId
  const header = h('header', {
    className: 'cur-header',
    'data-window-drag': '',
  },
  h('div', { className: 'cur-heading' },
    h('h1', null, t('title')),
    h('p', null, t('subtitle'))),
  h('div', { className: 'cur-header-actions' },
    h('button', {
      type: 'button',
      className: 'cur-btn cur-btn--primary',
      disabled: bodyBusy,
      onClick: function () { load(true) },
    },
    h(CUR.RefreshIcon),
    refreshing ? t('refreshing') : t('refresh'))))

  const notices = []
  if (error !== null) {
    notices.push(h(CUR.Notice, {
      key: 'load-error',
      tone: 'error',
      title: error.title,
    }, error.detail || null))
  }
  if (data && data.providerRegistered === false) {
    notices.push(h(CUR.Notice, { key: 'provider-missing', tone: 'warning' }, t('providerMissing')))
  }
  if (data && !data.loggedIn && typeof data.problem === 'string' && data.problem !== 'not_logged_in') {
    notices.push(h(CUR.Notice, {
      key: 'credential-problem',
      tone: 'warning',
      title: t('credentialProblem'),
    }, data.hint || null))
  }
  if (data && data.catalogError && data.problem !== 'invalid_credential' && data.problem !== 'credential_unavailable') {
    notices.push(h(CUR.Notice, {
      key: 'catalog-error',
      tone: 'warning',
      title: t('catalogWarning'),
    }, h('span', null, t('catalogWarningDetail', { message: data.catalogError }))))
  }
  if (data && data.loggedIn && data.dpopBound) {
    notices.push(h(CUR.Notice, {
      key: 'dpop',
      tone: 'warning',
      title: t('statusDpop'),
    }, t('statusDpopDetail')))
  }
  if (data && data.loggedIn && !data.dpopBound && data.hint) {
    notices.push(h(CUR.Notice, { key: 'hint', tone: 'warning' }, data.hint))
  }
  if (data && data.persistenceWarning) {
    notices.push(h(CUR.Notice, { key: 'persist', tone: 'warning' }, data.persistenceWarning))
  }
  if (data && data.loggedIn && data.expired) {
    notices.push(h(CUR.Notice, {
      key: 'expired',
      tone: 'warning',
      title: t('loginExpired'),
    }, t('loginExpiredBody')))
  }

  let content
  if (status === 'loading' && data === null) {
    content = h(CUR.Loading, { t: t })
  } else if (status === 'error' && data === null) {
    content = h('div', { className: 'cur-state' },
      h(CUR.Notice, {
        tone: 'error',
        title: error && error.title ? error.title : t('errorTitle'),
      }, error && error.detail ? error.detail : null),
      h('div', { className: 'cur-state-actions' },
        h('button', {
          type: 'button',
          className: 'cur-btn cur-btn--primary',
          disabled: refreshing || status === 'loading',
          onClick: function () { load(true) },
        }, refreshing ? t('refreshing') : t('retry'))))
  } else if (data !== null && !connected) {
    const problem = data.problem || (data.expired ? 'expired' : null)
    const problemTitle = problem === 'expired'
      ? t('loginExpired')
      : problem === 'invalid_credential'
        ? t('invalidCredentialTitle')
        : problem === 'credential_unavailable'
          ? t('credentialUnavailableTitle')
          : t('signedOutTitle')
    const problemBody = problem === 'expired'
      ? t('loginExpiredBody')
      : problem === 'invalid_credential'
        ? t('invalidCredentialBody')
        : problem === 'credential_unavailable'
          ? t('credentialUnavailableBody')
          : t('signedOutBody')
    content = h(React.Fragment, null,
      notices.length > 0 ? h('div', { className: 'cur-notices' }, notices) : null,
      h('section', { className: 'cur-card cur-signedout' },
        h('h2', null, problemTitle),
        h('p', null, problemBody),
        h('pre', { className: 'cur-command' }, h('code', null, t('loginCommand'))),
        h('p', { className: 'cur-hint' }, t('loginHint')),
        h('div', { className: 'cur-actions' },
          h('button', {
            type: 'button',
            className: 'cur-btn cur-btn--primary',
            disabled: refreshing,
            onClick: function () { load(true) },
          }, h(CUR.RefreshIcon), refreshing ? t('refreshing') : t('refresh')))))
  } else if (data !== null) {
    const expiry = CUR.formatDateTime(data.expiresAt, locale) || t('statusUnknownExpiry')
    const source = CUR.sourceLabel(data, t)
    const currentDefault = data.defaultSelection
    let defaultLabel = t('defaultNone')
    let defaultSub = null
    if (currentDefault && typeof currentDefault === 'object') {
      if (currentDefault.provider === 'cursor') {
        const matched = models.find(function (model) { return model.id === currentDefault.model })
        defaultLabel = matched ? (matched.name || matched.id) : String(currentDefault.model || t('defaultNone'))
        if (!matched) defaultSub = t('defaultNotListed')
        else if (matched.name && matched.name !== matched.id) defaultSub = matched.id
      } else {
        defaultLabel = currentDefault.model || t('defaultNone')
        defaultSub = t('defaultOtherProvider', { provider: currentDefault.provider || '?' })
      }
    }
    const summary = h('section', { className: 'cur-summary', 'aria-label': t('statusTitle') },
      h(CUR.Stat, {
        label: t('statusTitle'),
        value: data.expired ? t('statusExpired') : t('statusConnected'),
        sub: source,
      }),
      h(CUR.Stat, {
        label: t('statusAccount'),
        value: data.email || t('statusUnknownAccount'),
      }),
      h(CUR.Stat, {
        label: t('statusModels'),
        value: String(data.modelCount || models.length || 0),
      }),
      h(CUR.Stat, {
        label: t('statusExpires'),
        value: expiry,
        sub: data.dpopBound ? t('statusDpop') : data.refreshable ? t('statusRefreshable') : null,
      }),
      h(CUR.Stat, {
        label: t('defaultCurrent'),
        value: defaultLabel,
        sub: defaultSub,
      }))

    const usage = data.usage && typeof data.usage === 'object' ? data.usage : null
    const usageMeters = []
    if (usage && usage.period && typeof usage.period === 'object') {
      const addMeter = function (key, label, value) {
        if (typeof value !== 'number' || !Number.isFinite(value)) return
        const width = Math.max(0, Math.min(100, value))
        const text = CUR.formatPercent(value, locale)
        usageMeters.push(h('div', { key: key, className: 'cur-usage-row' },
          h('div', { className: 'cur-usage-row-head' },
            h('span', null, label),
            h('span', null, text)),
          h('div', {
            className: 'cur-usage-bar',
            role: 'progressbar',
            'aria-valuemin': 0,
            'aria-valuemax': 100,
            'aria-valuenow': Math.round(width),
            'aria-label': label + ' ' + text,
          }, h('i', { style: { width: width + '%' } }))))
      }
      addMeter('cursor-models', t('usageCursorModels'), usage.period.cursorModelsPercent)
      addMeter('other-models', t('usageOtherModels'), usage.period.otherModelsPercent)
      addMeter('total', t('usageTotal'), usage.period.totalPercent)
    }
    let onDemandText = null
    if (usage && usage.onDemand && typeof usage.onDemand === 'object') {
      const onDemand = usage.onDemand
      if (onDemand.kind === 'fixed') {
        onDemandText = t('usageOnDemandFixed', {
          used: CUR.formatMoney(onDemand.usedDollars, locale) || '—',
          limit: CUR.formatMoney(onDemand.limitDollars, locale) || '—',
        })
        if (onDemand.teamPool === true) onDemandText += ' · ' + t('usageTeamPool')
      }
      else if (onDemand.kind === 'disabled') {
        onDemandText = t('usageOnDemandDisabled')
      }
      else if (onDemand.kind === 'unlimited') {
        onDemandText = t('usageOnDemandUnlimited', {
          used: CUR.formatMoney(onDemand.usedDollars, locale) || '—',
        })
      }
      else if (onDemand.kind === 'unknown') {
        onDemandText = typeof onDemand.usedDollars === 'number'
          ? t('usageOnDemandUnknown', {
            used: CUR.formatMoney(onDemand.usedDollars, locale) || '—',
          })
          : t('usageUnknown')
      }
    }
    const usageTokens = usage && usage.events && usage.events.tokens && typeof usage.events.tokens === 'object'
      ? usage.events.tokens
      : null
    const tokenStats = usageTokens ? [
      { key: 'input', label: t('usageInput'), value: usageTokens.input },
      { key: 'output', label: t('usageOutput'), value: usageTokens.output },
      { key: 'cache-read', label: t('usageCacheRead'), value: usageTokens.cacheRead },
      { key: 'cache-write', label: t('usageCacheWrite'), value: usageTokens.cacheWrite },
    ] : []
    const usageProblems = usage && Array.isArray(usage.problems) ? usage.problems : []
    const usagePlan = usage && typeof usage.plan === 'string' && usage.plan.trim() !== ''
      ? usage.plan.trim()
      : null
    const usageUpdated = usage && usage.fetchedAt
      ? CUR.formatDateTime(usage.fetchedAt, locale)
      : ''
    const usageCard = usage !== null
      ? h('section', { className: 'cur-card cur-usage-card' },
        h('div', { className: 'cur-card-head cur-card-head--split' },
          h('div', null,
            h('h2', null, t('usageTitle')),
            usage.period && usage.period.resetsAt
              ? h('p', null, t('usageResets', { date: CUR.formatDateTime(usage.period.resetsAt, locale) }))
              : null),
          usagePlan !== null ? h('span', { className: 'cur-badge' }, usagePlan) : null),
        usage.merged === true ? h('p', { className: 'cur-hint' }, t('usageMerged')) : null,
        usageMeters.length > 0
          ? h('div', { className: 'cur-usage-meters' }, usageMeters)
          : usage.period
            ? h('p', { className: 'cur-hint' }, t('usageNoPercentages'))
            : null,
        onDemandText !== null
          ? h('p', { className: 'cur-usage-fact' },
            h('span', { className: 'cur-usage-fact-label' }, t('usageOnDemand')),
            h('span', null, onDemandText))
          : null,
        usage.events
          ? h('div', { className: 'cur-usage-events' },
            h('div', { className: 'cur-usage-events-head' },
              h('span', null, t('usageLast24h')),
              h('span', null, t('usageCalls', { count: usage.events.total }))),
            usage.events.total > 0 && tokenStats.length > 0
              ? h('div', { className: 'cur-usage-tokens' }, tokenStats.map(function (stat) {
                return h('div', { key: stat.key, className: 'cur-usage-token' },
                  h('span', { className: 'cur-usage-token-label' }, stat.label),
                  h('span', { className: 'cur-usage-token-value' }, CUR.formatTokens(stat.value, locale) || '0'))
              }))
              : null,
            usage.events.total === 0
              ? h('p', { className: 'cur-hint' }, t('usageNoEvents'))
              : null,
            usage.events.complete === false
              ? h('p', { className: 'cur-hint' }, t('usageEventsPartialNote', { fetched: usage.events.fetched }))
              : null)
          : null,
        usageProblems.length > 0
          ? h(CUR.Notice, { tone: 'warning', title: t('usageProblems') },
            usageProblems.map(function (problem) {
              return problem && typeof problem.message === 'string' ? problem.message : ''
            }).filter(Boolean).join(' · ') || null)
          : null,
        usageUpdated !== ''
          ? h('p', { className: 'cur-hint' }, t('usageUpdated', { time: usageUpdated }))
          : null)
      : null

    const modelOptions = models.map(function (model) {
      const name = model.name || model.id
      const label = model.id === 'auto' || name.toLowerCase() === model.id.toLowerCase()
        ? name
        : name + ' (' + model.id + ')'
      return h('option', { key: model.id, value: model.id }, label)
    })
    const testNotice = test.status === 'error' ? test.info : null
    const testBlocks = []
    if (test.status === 'done') {
      if (test.text) {
        testBlocks.push(h('div', { key: 'text', className: 'cur-result-block' },
          h('div', { className: 'cur-result-label' }, t('testResult')),
          h('pre', { className: 'cur-result-text' }, test.text)))
      } else if (!test.reasoning) {
        testBlocks.push(h(CUR.Notice, { key: 'empty', tone: 'warning' }, t('testEmpty')))
      }
      if (test.reasoning) {
        testBlocks.push(h('details', { key: 'reasoning', className: 'cur-details' },
          h('summary', null, t('testReasoning')),
          h('pre', { className: 'cur-result-text' }, test.reasoning)))
      }
      if (test.text || test.reasoning) {
        testBlocks.push(h('p', { key: 'done', className: 'cur-test-success' }, t('testSuccess')))
      }
    }
    if (testNotice) {
      testBlocks.push(h(CUR.Notice, {
        key: 'test-error',
        tone: 'error',
        title: testNotice.title,
      }, testNotice.detail || null))
    }
    const formBusy = testRunning || defaultSaving || refreshing || status === 'loading'
    const testCard = h('section', { className: 'cur-card' },
      h('div', { className: 'cur-card-head' },
        h('h2', null, t('quickTestTitle')),
        h('p', null, t('quickTestBody'))),
      h('div', { className: 'cur-form-row' },
        h('label', { className: 'cur-field-label', htmlFor: 'cur-model' }, t('modelLabel')),
        h('select', {
          id: 'cur-model',
          className: 'cur-select',
          value: selectedModel,
          disabled: formBusy,
          onChange: function (event) { selectModel(event.target.value) },
        }, modelOptions)),
      h('div', { className: 'cur-field' },
        h('label', { className: 'cur-field-label', htmlFor: 'cur-prompt' }, t('promptLabel')),
        h('input', {
          id: 'cur-prompt',
          className: 'cur-input',
          type: 'text',
          value: prompt,
          placeholder: t('promptPlaceholder'),
          disabled: formBusy,
          onChange: function (event) {
            setPrompt(event.target.value)
            setTest(function (previous) { return previous.status === 'running' ? previous : { status: 'idle' } })
          },
          onKeyDown: function (event) {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              runTest()
            }
          },
        })),
      h('div', { className: 'cur-actions' },
        h('button', {
          type: 'button',
          className: 'cur-btn cur-btn--primary',
          disabled: formBusy || models.length === 0 || !data.providerRegistered,
          onClick: runTest,
        }, h(CUR.SparkIcon), testRunning ? t('testing') : t('runTest')),
        testRunning ? h('button', {
          type: 'button',
          className: 'cur-btn',
          onClick: cancelTest,
        }, t('cancelTest')) : null,
        h('button', {
          type: 'button',
          className: 'cur-btn',
          disabled: isCurrentDefault || formBusy || models.length === 0 || !data.providerRegistered,
          onClick: saveDefault,
        }, defaultSaving ? t('savingDefault') : isCurrentDefault ? t('defaultCurrent') : t('defaultButton'))),
      notice !== null ? h(CUR.Notice, {
        tone: notice.tone,
        title: notice.title || null,
      }, notice.detail || null) : null,
      h('p', { className: 'cur-hint' }, t('defaultHint')),
      testRunning ? h('div', { className: 'cur-progress', role: 'progressbar', 'aria-label': t('testing') }, h('i')) : null,
      h('div', { className: 'cur-test-output', 'aria-live': 'polite' }, testBlocks))

    const modelRows = filteredModels.map(function (model) {
      const isSelected = model.id === selectedModel
      const isDefault = CUR.isDefaultSelection(data, model.id)
      const context = CUR.formatTokens(model.contextWindow, locale)
      return h('button', {
        key: model.id,
        type: 'button',
        className: 'cur-model' + (isSelected ? ' cur-model--selected' : ''),
        'aria-pressed': isSelected,
        disabled: formBusy,
        onClick: function () { selectModel(model.id) },
      },
      h('span', { className: 'cur-model-main' },
        h('span', { className: 'cur-model-name' }, model.name || model.id,
          isDefault ? h('span', { className: 'cur-badge' }, t('modelsDefaultBadge')) : null),
        h('span', { className: 'cur-model-id' }, model.id)),
      context !== '' ? h('span', { className: 'cur-model-meta' }, t('modelsContext', { tokens: context })) : null)
    })
    const modelCard = h('section', { className: 'cur-card' },
      h('div', { className: 'cur-card-head cur-card-head--split' },
        h('div', null,
          h('h2', null, t('modelsTitle')),
          h('p', null, t('modelsCount', { count: models.length }))),
        h('label', { className: 'cur-sr', htmlFor: 'cur-filter' }, t('modelsSearch')),
        h('input', {
          id: 'cur-filter',
          className: 'cur-input cur-filter',
          type: 'search',
          value: filter,
          placeholder: t('modelsSearchPlaceholder'),
          onChange: function (event) { setFilter(event.target.value) },
        })),
      selectedModel === 'auto' ? h('p', { className: 'cur-hint' }, t('modelsAutoHint')) : null,
      h('div', { className: 'cur-model-list', role: 'group', 'aria-label': t('modelsTitle') },
        modelRows.length > 0
          ? modelRows
          : h('p', { className: 'cur-empty' }, models.length === 0 ? t('modelsEmpty') : t('modelsEmptyFilter'))))

    content = h(React.Fragment, null,
      summary,
      notices.length > 0 ? h('div', { className: 'cur-notices' }, notices) : null,
      usageCard,
      h(CUR.Notice, { tone: 'info' }, t('useInChat')),
      testCard,
      modelCard,
      h('footer', { className: 'cur-footer' },
        h('p', null, t('footerNote')),
        h('p', null, t('footerLimitation'))))
  } else {
    content = h(CUR.Loading, { t: t })
  }

  return h('div', {
    className: 'cur-root',
    'aria-busy': bodyBusy ? 'true' : 'false',
  },
    h('style', null, CUR.CSS),
    header,
    refreshing || (status === 'loading' && data === null)
      ? h('div', {
        className: 'cur-progress',
        role: 'progressbar',
        'aria-label': refreshing ? t('refreshing') : t('progressLabel'),
      }, h('i'))
      : null,
    h('div', { className: 'cur-body' },
      h('div', { className: 'cur-content' }, content)))
}

CUR.CSS = `
.cur-root {
  --cur-gutter: 24px;
  box-sizing: border-box;
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 14px;
  line-height: 1.6;
  container: cur / inline-size;
}

.cur-root *,
.cur-root *::before,
.cur-root *::after {
  box-sizing: border-box;
}

.cur-root h1,
.cur-root h2,
.cur-root h3,
.cur-root p,
.cur-root pre {
  margin: 0;
  padding: 0;
}

.cur-root pre,
.cur-root code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
}

.cur-header {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 28px var(--cur-gutter) 12px;
  border-bottom: 0.5px solid var(--dsw-alias-border-l2);
}

html[data-platform='darwin'] .cur-header {
  padding-top: max(52px, calc(28px + var(--dsh-frame-top-clearance, 0px)));
}

.cur-heading {
  flex: 1 1 260px;
  min-width: 0;
}

.cur-heading h1 {
  font-size: 20px;
  line-height: 28px;
  font-weight: 500;
}

.cur-heading p {
  margin-top: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-header-actions,
.cur-actions {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cur-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background-color: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.cur-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.cur-btn--primary {
  border-color: transparent;
  background-color: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-label-primary-foreground, var(--dsw-alias-bg-base));
}

.cur-root button:focus-visible,
.cur-root input:focus-visible,
.cur-root select:focus-visible,
.cur-root summary:focus-visible {
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 2px;
}

.cur-input,
.cur-select {
  min-width: 0;
  height: 32px;
  padding: 0 9px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background-color: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 20px;
}

.cur-input {
  width: 100%;
}

.cur-select {
  width: 100%;
  max-width: 420px;
}

.cur-filter {
  width: min(220px, 100%);
  margin-left: auto;
}

.cur-input:focus-visible,
.cur-select:focus-visible {
  border-color: var(--dsw-alias-brand-primary);
  outline: 2px solid var(--dsw-focus-ring-color, var(--dsw-alias-brand-primary));
  outline-offset: 1px;
}

.cur-input::placeholder {
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
}

.cur-progress {
  flex: none;
  height: 2px;
  overflow: hidden;
  background: var(--dsw-alias-border-l1);
}

.cur-progress i {
  display: block;
  width: 35%;
  height: 100%;
  background: var(--dsw-alias-brand-primary);
  animation: cur-indeterminate 1.2s ease-in-out infinite;
}

@keyframes cur-indeterminate {
  0% { transform: translateX(-100%); }
  100% { transform: translateX(300%); }
}

.cur-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 18px var(--cur-gutter) 40px;
}

.cur-content {
  display: grid;
  gap: 16px;
  max-width: 960px;
  margin: 0 auto;
}

.cur-summary {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
  gap: 10px;
}

.cur-stat {
  display: grid;
  gap: 2px;
  min-width: 0;
  padding: 12px 14px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}

.cur-stat-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}

.cur-stat-value {
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.cur-stat-sub {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}

.cur-card {
  display: grid;
  gap: 12px;
  min-width: 0;
  padding: 16px 18px 18px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
}

.cur-usage-meters {
  display: grid;
  gap: 10px;
}

.cur-usage-row {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.cur-usage-row-head,
.cur-usage-events-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}

.cur-usage-row-head {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-usage-row-head span:last-child {
  color: var(--dsw-alias-label-primary);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}

.cur-usage-bar {
  height: 6px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dsw-alias-border-l1);
}

.cur-usage-bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--dsw-alias-brand-primary);
}

.cur-usage-fact {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}

.cur-usage-fact-label {
  color: var(--dsw-alias-label-secondary);
}

.cur-usage-events {
  display: grid;
  gap: 6px;
  padding-top: 10px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}

.cur-usage-events-head {
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  font-weight: 600;
}

.cur-usage-events-head span:last-child {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 400;
}

.cur-usage-tokens {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
  gap: 8px 12px;
}

.cur-usage-token {
  display: grid;
  gap: 1px;
  min-width: 0;
}

.cur-usage-token-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}

.cur-usage-token-value {
  font-size: 14px;
  line-height: 20px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.cur-card-head {
  display: grid;
  gap: 2px;
  min-width: 0;
}

.cur-card-head h2 {
  font-size: 15px;
  line-height: 22px;
  font-weight: 600;
}

.cur-card-head p {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-card-head--split {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.cur-card-head--split > div {
  min-width: 0;
}

.cur-notices {
  display: grid;
  gap: 8px;
}

.cur-notice {
  display: grid;
  gap: 2px;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-left-width: 3px;
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}

.cur-notice--info {
  border-left-color: var(--dsw-alias-brand-primary);
}

.cur-notice--success {
  border-left-color: var(--dsw-alias-state-success-primary);
}

.cur-notice--warning {
  border-left-color: var(--dsw-alias-state-warn-primary);
}

.cur-notice--error {
  border-left-color: var(--dsw-alias-state-error-primary);
}

.cur-notice-title {
  font-size: 13px;
  font-weight: 600;
}

.cur-notice-body {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-state {
  display: grid;
  gap: 12px;
  align-content: start;
  padding: 24px 0;
}

.cur-state-title {
  font-size: 16px;
  line-height: 24px;
  font-weight: 600;
}

.cur-state-body {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-state-actions {
  display: flex;
  gap: 8px;
}

.cur-signedout {
  display: grid;
  gap: 12px;
  max-width: 720px;
}

.cur-signedout h2 {
  font-size: 16px;
  line-height: 24px;
  font-weight: 600;
}

.cur-signedout p {
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-command {
  padding: 10px 12px;
  overflow-x: auto;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}

.cur-hint {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-form-row,
.cur-field {
  display: grid;
  gap: 6px;
  min-width: 0;
  max-width: 720px;
}

.cur-field-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-test-output {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.cur-result-block {
  display: grid;
  gap: 4px;
  min-width: 0;
  padding: 10px 12px;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
}

.cur-result-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-result-text {
  max-height: 280px;
  overflow: auto;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.cur-details summary {
  margin-bottom: 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}

.cur-test-success {
  color: var(--dsw-alias-state-success-primary);
  font-size: 12px;
  line-height: 18px;
}

.cur-model-list {
  display: grid;
  gap: 4px;
  max-height: 360px;
  padding-top: 10px;
  overflow: auto;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
}

.cur-model {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-width: 0;
  padding: 8px 10px;
  border: 0.5px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.cur-model--selected {
  border-color: var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-layer-2);
}

.cur-model:disabled {
  opacity: 0.6;
  cursor: default;
}

.cur-model-main {
  display: grid;
  gap: 1px;
  min-width: 0;
}

.cur-model-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  overflow-wrap: anywhere;
}

.cur-model-id {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  overflow-wrap: anywhere;
}

.cur-model-meta {
  flex: none;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}

.cur-badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border: 0.5px solid color-mix(in srgb, var(--dsw-alias-brand-primary) 35%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
  color: var(--dsw-alias-brand-primary);
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
}

.cur-empty {
  padding: 10px 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}

.cur-footer {
  display: grid;
  gap: 4px;
  padding-top: 12px;
  border-top: 0.5px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}

.cur-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

@media (hover: hover) {
  .cur-btn:hover:not(:disabled) {
    background-color: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
  }

  .cur-btn--primary:hover:not(:disabled) {
    background-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 88%, var(--dsw-alias-label-primary));
  }

  .cur-model:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover, var(--dsw-alias-bg-layer-2));
  }
}

@media (pointer: coarse) {
  .cur-input,
  .cur-select {
    height: 36px;
    font-size: 16px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cur-progress i {
    width: 100%;
    animation: none;
    opacity: 0.55;
  }

  .cur-btn {
    transition: none;
  }
}

@container cur (max-width: 620px) {
  .cur-header,
  .cur-body {
    --cur-gutter: 16px;
  }

  .cur-header {
    padding-top: 22px;
  }

  html[data-platform='darwin'] .cur-header {
    padding-top: max(52px, calc(22px + var(--dsh-frame-top-clearance, 0px)));
  }

  .cur-body {
    padding-bottom: 28px;
  }

  .cur-card {
    padding: 14px;
  }

  .cur-card-head--split {
    align-items: stretch;
  }

  .cur-filter {
    width: 100%;
    margin-left: 0;
  }

  .cur-model {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .cur-model-meta {
    white-space: normal;
  }
}
`

    return {
      inject: ['slots', 'locale', 'connection'],
      apply: function (ctx) {
        ctx.effect(function () { return ctx.locale.register(CUR.NS, CUR.dicts) }, 'cursor: dictionaries')
        const t = ctx.locale.bind(CUR.NS)
        const Page = function (slotProps) { return h(CUR.Page, { ctx: ctx, tr: t, slotProps: slotProps }) }
        ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: CUR.PANEL_ID, locale: CUR.NS }, Page)
        })
        ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: CUR.PANEL_ID,
            order: 45,
            locale: CUR.NS,
            label: function () { return t('panel') },
          }, CUR.PanelIcon)
        })
      },
    }
  },
})
