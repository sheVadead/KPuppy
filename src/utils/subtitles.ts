import type { Subtitle } from '../api/kinopub'

const SUBTITLE_LANG_NAMES: Record<string, string> = {
  rus: 'Русский', ru: 'Русский',
  eng: 'English', en: 'English',
  ukr: 'Українська', uk: 'Українська',
  bel: 'Беларуская', be: 'Беларуская',
  tur: 'Türkçe', tr: 'Türkçe',
  deu: 'Deutsch', de: 'Deutsch', ger: 'Deutsch',
  fra: 'Français', fr: 'Français', fre: 'Français',
  spa: 'Español', es: 'Español',
  por: 'Português', pt: 'Português',
  ita: 'Italiano', it: 'Italiano',
  pol: 'Polski', pl: 'Polski',
  ces: 'Čeština', cs: 'Čeština', cze: 'Čeština',
  slk: 'Slovenčina', sk: 'Slovenčina', slo: 'Slovenčina',
  slv: 'Slovenščina', sl: 'Slovenščina',
  hun: 'Magyar', hu: 'Magyar',
  ron: 'Română', ro: 'Română', rum: 'Română',
  bul: 'Български', bg: 'Български',
  hrv: 'Hrvatski', hr: 'Hrvatski',
  srp: 'Srpski', sr: 'Srpski',
  bos: 'Bosanski', bs: 'Bosanski',
  mkd: 'Македонски', mk: 'Македонски', mac: 'Македонски',
  dut: 'Nederlands', nld: 'Nederlands', nl: 'Nederlands',
  nor: 'Norsk', no: 'Norsk', nob: 'Norsk', nno: 'Norsk',
  swe: 'Svenska', sv: 'Svenska',
  dan: 'Dansk', da: 'Dansk',
  fin: 'Suomi', fi: 'Suomi',
  est: 'Eesti', et: 'Eesti',
  lav: 'Latviešu', lv: 'Latviešu',
  lit: 'Lietuvių', lt: 'Lietuvių',
  ice: 'Icelandic', isl: 'Icelandic', is: 'Icelandic',
  ell: 'Greek', el: 'Greek', gre: 'Greek',
  cat: 'Català', ca: 'Català',
  tha: 'Thai', th: 'Thai',
  chi: 'Chinese', zho: 'Chinese', zh: 'Chinese', cmn: 'Chinese',
  kor: 'Korean', ko: 'Korean',
  jpn: 'Japanese', ja: 'Japanese',
  vie: 'Vietnamese', vi: 'Vietnamese',
  ind: 'Indonesia', id: 'Indonesia',
  msa: 'Melayu', may: 'Melayu', ms: 'Melayu',
  fil: 'Filipino', tl: 'Filipino', tgl: 'Filipino',
  ara: 'Arabic', ar: 'Arabic',
  heb: 'Hebrew', he: 'Hebrew',
  fas: 'Persian', fa: 'Persian', per: 'Persian',
  hin: 'Hindi', hi: 'Hindi',
  kaz: 'Қазақша', kk: 'Қазақша',
  aze: 'Azərbaycan', az: 'Azərbaycan',
  uzb: 'Oʻzbek', uz: 'Oʻzbek',
  geo: 'Georgian', kat: 'Georgian', ka: 'Georgian',
  arm: 'Armenian', hye: 'Armenian', hy: 'Armenian',
  mon: 'Монгол', mn: 'Монгол',
}

function normalizeSubtitleLang(lang: string): string {
  return (lang || '')
    .trim()
    .toLowerCase()
    .replace(/[_/]/g, '-')
    .replace(/-forced$/, '')
    .split('-')[0]
}

/** Human-readable language label for a subtitle track. */
export function subtitleLanguageLabel(lang: string, forced = false): string {
  const code = normalizeSubtitleLang(lang)
  const name = SUBTITLE_LANG_NAMES[code] || (code ? code.toUpperCase() : 'SUB')
  return forced || /-forced$/i.test(lang || '') ? `${name} Forced` : name
}

const SUBTITLE_LANG_PRIORITY: Record<string, number> = {
  ru: 0, rus: 0,
  uk: 1, ukr: 1,
  en: 2, eng: 2,
}

function isForcedSubtitle(sub: { lang: string; forced?: boolean }): boolean {
  return Boolean(sub.forced) || /-forced$/i.test(sub.lang || '')
}

/** RU / UK / EN first, then A–Z by visible name. Forced stays next to its language. */
export function sortSubtitleTracks<T extends { lang: string; forced?: boolean }>(subs: T[]): T[] {
  return subs
    .map((sub, index) => ({ sub, index }))
    .sort((a, b) => {
      const pa = SUBTITLE_LANG_PRIORITY[normalizeSubtitleLang(a.sub.lang)] ?? 100
      const pb = SUBTITLE_LANG_PRIORITY[normalizeSubtitleLang(b.sub.lang)] ?? 100
      if (pa !== pb) return pa - pb
      if (pa === 100) {
        const byName = subtitleLanguageLabel(a.sub.lang, false).localeCompare(
          subtitleLanguageLabel(b.sub.lang, false),
          'uk'
        )
        if (byName !== 0) return byName
      }
      const forced = Number(isForcedSubtitle(a.sub)) - Number(isForcedSubtitle(b.sub))
      if (forced !== 0) return forced
      return a.index - b.index
    })
    .map(({ sub }) => sub)
}

/**
 * Collapse duplicate language codes for item metadata, e.g.
 * RUS RUS RUS ENG ENG → "Русский ×3 · English ×2"
 */
export function summarizeSubtitleTracks(subs: Subtitle[]): string {
  const counts = new Map<string, number>()
  for (const sub of sortSubtitleTracks(subs)) {
    const label = subtitleLanguageLabel(sub.lang, sub.forced)
    counts.set(label, (counts.get(label) || 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([label, count]) => (count > 1 ? `${label} ×${count}` : label))
    .join(' · ')
}

export interface SubtitleCue {
  start: number
  end: number
  text: string
}

/** Fetch a remote SRT or VTT file; null when it cannot be read or has no cues. */
export async function fetchSubtitleCues(src: string): Promise<SubtitleCue[] | null> {
  try {
    const response = await fetch(src)
    if (!response.ok) return null

    const buffer = await response.arrayBuffer()
    let text = new TextDecoder('utf-8').decode(buffer)
    if (text.includes('\uFFFD')) {
      try {
        text = new TextDecoder('windows-1251').decode(buffer)
      } catch {
        // keep utf-8
      }
    }

    const cues = parseSubtitleCues(text)
    return cues.length > 0 ? cues : null
  } catch {
    return null
  }
}

const CUE_TIMING = /(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})\s*-->\s*(?:(\d+):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})/

function toSeconds(h: string | undefined, m: string, s: string, fraction: string): number {
  return Number(h || 0) * 3600 + Number(m) * 60 + Number(s) + Number(`0.${fraction}`)
}

const ENTITIES: Record<string, string> = {
  '&lt;': '<', '&gt;': '>', '&nbsp;': ' ', '&quot;': '"', '&#39;': "'", '&lrm;': '', '&rlm;': '', '&amp;': '&'
}

/** Drop <i>, <c.x>, {\an8} and similar markup; the overlay renders plain text. */
function cleanCueText(text: string): string {
  return text
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\{\\[^}]*\}/g, '')
    .replace(/&(?:lt|gt|nbsp|quot|#39|lrm|rlm|amp);/g, entity => ENTITIES[entity])
    .trim()
}

/** Parse SRT or WebVTT, sorted by start time. */
export function parseSubtitleCues(source: string): SubtitleCue[] {
  const lines = source.split(/\r\n|\r|\n/)
  const cues: SubtitleCue[] = []

  for (let i = 0; i < lines.length; i++) {
    const timing = CUE_TIMING.exec(lines[i])
    if (!timing) continue

    const body: string[] = []
    while (i + 1 < lines.length && lines[i + 1].trim() !== '' && !CUE_TIMING.test(lines[i + 1])) {
      i++
      body.push(lines[i])
    }
    const text = cleanCueText(body.join('\n'))
    if (!text) continue
    cues.push({
      start: toSeconds(timing[1], timing[2], timing[3], timing[4]),
      end: toSeconds(timing[5], timing[6], timing[7], timing[8]),
      text
    })
  }

  return cues.sort((a, b) => a.start - b.start)
}

export function subtitleTextAt(cues: SubtitleCue[], time: number): string {
  const active: string[] = []
  for (const cue of cues) {
    if (cue.start > time) break
    if (time < cue.end) active.push(cue.text)
  }
  return active.join('\n')
}
