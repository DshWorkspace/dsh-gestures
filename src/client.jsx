import { installConversationScroll } from './conversation-scroll.jsx'
import { installInput } from './input.js'
import { GestureSettings } from './settings.jsx'

const namespace = 'dsh-gestures'

const dictionaries = {
  zh: {
    title: '手势设置',
    openLeft: '展开左侧导航栏',
    closeLeft: '收起左侧导航栏',
    openRight: '展开右侧工具栏',
    closeRight: '收起右侧工具栏',
    scrollTop: '滚到顶部',
    scrollBottom: '滚到底部',
    wide: '在宽屏启用',
    directions: '在会话或右侧工具栏内双指上滑到顶、下滑到底。单指横滑控制侧栏。',
    bottomHelp: '会话已到底时，再下滑或右键下拖可收起底部全局终端。',
    wideHelp: '按住右键横拖控制侧栏，上拖到顶，下拖到底。',
    saveFailed: '无法保存手势设置。',
  },
  en: {
    title: 'Gesture settings',
    openLeft: 'Open left sidebar',
    closeLeft: 'Close left sidebar',
    openRight: 'Open right toolbar',
    closeRight: 'Close right toolbar',
    scrollTop: 'Scroll to top',
    scrollBottom: 'Scroll to bottom',
    wide: 'Enable on wide screens',
    directions: 'On phones, swipe up or down with two fingers in the conversation or right toolbar. Swipe sideways with one finger for the sidebars.',
    bottomHelp: 'At the bottom of the conversation, swipe or right-drag down again to collapse Global Terminal.',
    wideHelp: 'Hold the right mouse button and drag sideways for the sidebars, up for the top, or down for the bottom.',
    saveFailed: 'The gesture preference could not be saved.',
  },
}

export const inject = ['layout', 'slots', 'locale']

export function apply(ctx, config) {
  ctx.effect(() => ctx.locale.register(namespace, dictionaries), 'gestures: locale')
  const scrollConversation = installConversationScroll(ctx)
  ctx.effect(() => installInput(ctx, config, scrollConversation), 'gestures: input')

  const settingsSlot = 'settings.general.group.display.item'
  const rowSource = {
    subscribe: listener => ctx.slots.subscribe(settingsSlot, listener),
    getSnapshot: () => ctx.slots.entries(settingsSlot).find(row => row.options.id === 'developer-tools')?.component,
  }
  // 插件管理页就绪后只登记当前安装方式对应的入口，避免全局搜索出现无效的独立包。
  ctx.slots.inject('plugins.bundle.config', () => ctx.inject(['remote', 'remote.pluginManager', 'configForms'], async scope => {
    const bundles = await scope.remote.pluginManager.listBundles({ names: ['@lingsamuel/dsh-workspace', 'dsh-workspace'] })
    if (!bundles.ok) return
    const owner = bundles.value.find(pkg => pkg.enabled && pkg.rows.some(row => row.rowId === namespace && row.moduleName === namespace))
    const form = scope.configForms.get(namespace)
    scope.slots.register({
      name: owner ? 'plugins.row.config' : 'plugins.bundle.config',
      key: owner ? owner.name + '#' + namespace : namespace, locale: namespace,
      inject: () => ({
        hooks: { preferences: form }, rowSource,
        change: (key, value) => form.set(key, value),
      }),
    }, GestureSettings)
  }).dispose)
}
