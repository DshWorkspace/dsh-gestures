import { useId, useState, useSyncExternalStore } from 'react'
import { Switch } from '@deepseek-ai/dsh-client-ui-primitives'
import { preferenceKeys } from './preferences.js'

const helpKeys = { wide: 'wideHelp', scrollTop: 'directions', scrollBottom: 'bottomHelp' }

export function GestureSettings({ usePreferences, change, rowSource, t }) {
  const { value, status, writable } = usePreferences(state => state)
  const NativeRow = useSyncExternalStore(rowSource.subscribe, rowSource.getSnapshot)
  const fieldId = useId()
  const [failed, setFailed] = useState(false)
  if (status !== 'ready') return null

  return <div role="group" aria-label={t('title')} data-gesture-settings="">
    {/* 原生行自带底线，插件详情没有通用设置页的分组样式。只在相邻行之间画线。 */}
    <style>{`
      [data-gesture-settings] > div { border-bottom: 0; }
      [data-gesture-settings] > div + div { border-top: 0.5px solid var(--dsw-alias-border-l2); }
    `}</style>
    {preferenceKeys.map(key => {
      const checked = value[key]
      const label = t(key)
      const description = helpKeys[key] ? t(helpKeys[key]) : ''
      const helpId = `${fieldId}-${key}`
      // 原生设置行用 Promise 拒绝来显示错误，表单也可能以 false 表示 Host 拒绝写入。
      const setChecked = async next => {
        if (!await change(key, next)) throw new Error(t('saveFailed'))
      }

      if (NativeRow && writable) {
        // 复用通用设置的行布局、保存中的禁用状态和错误提示。
        const copy = {
          'developerTools.title': label,
          'developerTools.description': description,
          'developerTools.error': t('saveFailed'),
        }
        return <NativeRow key={key} useDeveloperTools={select => select(checked)}
          setEnabled={setChecked} t={id => copy[id]} />
      }

      return <div key={key}>
        <label>
          {label}{' '}
          <Switch label={label} checked={checked} disabled={!writable}
            onChange={next => { setFailed(false); setChecked(next).catch(() => setFailed(true)) }}
            describedBy={description ? helpId : undefined} />
        </label>
        {description && <p id={helpId}>{description}</p>}
      </div>
    })}
    {failed && <p role="alert">{t('saveFailed')}</p>}
  </div>
}
