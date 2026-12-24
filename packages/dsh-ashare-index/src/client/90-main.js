/* Client module registration: the left-sidebar entry and the main panel it opens. */
window.__ModuleLoader__.load({
  id: '@haisheng2017/dsh-ashare-index',
  factory: function (require) {
    /*__SOURCES__*/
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
