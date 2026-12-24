/* Client module registration: the left-sidebar entry and the Cursor subscription panel. */
window.__ModuleLoader__.load({
  id: '@haisheng2017/dsh-cursor',
  factory: function (require) {
    /*__SOURCES__*/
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
