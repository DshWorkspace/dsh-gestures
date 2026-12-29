import z from '@deepseek-ai/schemastery'
import { preferenceKeys } from './preferences.js'

/** 由 DSH 按 Profile 保存并实时下发，切换手势无需重载插件。 */
export const Config = z.object(Object.fromEntries(preferenceKeys.map(key => [
  key, z.boolean().default(true).volatile(),
])))

export function apply() {}
