import type { Translations } from '../i18n/translations'
import { SUBTITLE_STYLE_VALUES } from '../storage'
import type { SubtitleStyle, SubtitleStyleKey } from '../storage'
import type { SubtitleSlot } from './useSubtitles'

/** Rows of the settings tab. The list stays this long at most: 4 styles, 2 shifts, 1 default. */
export const MAX_SUBTITLE_SETTINGS = 7

export type SubtitleSettingId = SubtitleStyleKey | 'shiftMain' | 'shiftAdditional' | 'always'

export interface SubtitleSetting {
  id: SubtitleSettingId
  label: string
  value: string
  note?: string
}

export const SHIFT_SLOTS: Partial<Record<SubtitleSettingId, SubtitleSlot>> = {
  shiftMain: 'main',
  shiftAdditional: 'additional'
}

const STYLE_KEYS = Object.keys(SUBTITLE_STYLE_VALUES) as SubtitleStyleKey[]

export function isStyleKey(id: SubtitleSettingId): id is SubtitleStyleKey {
  return STYLE_KEYS.indexOf(id as SubtitleStyleKey) >= 0
}

/** The neighbouring value; `wrap` goes round, otherwise the ends hold. */
export function stepStyle(style: SubtitleStyle, key: SubtitleStyleKey, step: number, wrap: boolean): SubtitleStyle {
  const values = SUBTITLE_STYLE_VALUES[key] as readonly string[]
  const next = values.indexOf(style[key]) + step
  const index = wrap ? (next + values.length) % values.length : Math.max(0, Math.min(values.length - 1, next))
  return { ...style, [key]: values[index] }
}

export function shiftLabel(shift: number, t: Translations): string {
  if (shift === 0) return t.subtitlesShiftNone
  return `${Math.abs(shift).toFixed(1)} ${shift > 0 ? t.subtitlesLater : t.subtitlesEarlier}`
}

export function styleSettings(style: SubtitleStyle, t: Translations): SubtitleSetting[] {
  const size = {
    small: t.subtitlesSizeSmall, normal: t.subtitlesSizeNormal, large: t.subtitlesSizeLarge, huge: t.subtitlesSizeHuge
  }
  const color = { white: t.subtitlesColorWhite, yellow: t.subtitlesColorYellow, grey: t.subtitlesColorGrey }
  const background = {
    none: t.subtitlesBackgroundNone, normal: t.subtitlesBackgroundNormal, solid: t.subtitlesBackgroundSolid
  }
  const position = {
    low: t.subtitlesPositionLow,
    normal: t.subtitlesPositionNormal,
    high: t.subtitlesPositionHigh,
    higher: t.subtitlesPositionHigher
  }
  return [
    { id: 'size', label: t.subtitlesSize, value: size[style.size] },
    { id: 'color', label: t.subtitlesColor, value: color[style.color] },
    { id: 'background', label: t.subtitlesBackground, value: background[style.background] },
    { id: 'position', label: t.subtitlesPosition, value: position[style.position] }
  ]
}
