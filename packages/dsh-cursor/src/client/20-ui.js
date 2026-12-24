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
