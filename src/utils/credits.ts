import type { SubtitleCue } from './subtitles'

/** Less than this after the last line: a scene or a preview runs to the very end. */
const MIN_CREDITS_S = 25
/** More than this: the file is incomplete, or a long scene has no words. */
const MAX_CREDITS_S = 480
const MAX_CREDITS_SHARE = 0.2
/** Fewer lines are signs and songs only, not the dialogue. */
const MIN_CUES = 20

const SONG = /[♪♫]|^#.*#$/
const MUSIC_NOTE = /^[[(][^\])]*(?:music|song|theme|музык|песн|музик|пісн)[^\])]*[\])]$/i
const SIGNATURE = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|ru|tv|ua)\b|subtitle|sync(?:ed|hroni)|субтитр|перев[её]л|переклад|перевод(?:чик)?(?:и)?\s*:/i

/** Songs over the credits and the translators' signature are not part of the story. */
function isDialogue(text: string): boolean {
  const line = text.replace(/\s+/g, ' ').trim()
  return !SONG.test(line) && !MUSIC_NOTE.test(line) && !SIGNATURE.test(line)
}

/** End of the last spoken line, or null when the file does not cover the dialogue. */
export function lastDialogueEnd(cues: SubtitleCue[]): number | null {
  if (cues.length < MIN_CUES) return null
  for (let i = cues.length - 1; i >= 0; i--) {
    if (isDialogue(cues[i].text)) return cues[i].end
  }
  return null
}

/**
 * Kinopub does not mark the credits, so they are taken to start after the last
 * spoken line. Of several files the latest line counts: better late than over a scene.
 */
export function estimateCreditsStart(dialogueEnds: number[], duration: number): number | null {
  const ends = dialogueEnds.filter(end => end > 0 && end <= duration)
  if (ends.length === 0) return null
  const start = Math.max(...ends)
  const length = duration - start
  return length >= MIN_CREDITS_S && length <= Math.min(MAX_CREDITS_S, duration * MAX_CREDITS_SHARE) ? start : null
}
