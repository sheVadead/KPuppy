import type { ComponentChildren } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { useI18n } from '../i18n'
import type { SeasonSummary } from '../utils/episodes'
import { isPointerActive } from '../utils/pointerActivity'
import { formatTime } from './formatTime'
import type { SubtitleSlot } from './useSubtitles'

interface PlayerPanelProps {
  title: string
  className?: string
  /** Changes when focus moves, to keep the focused option in view. */
  focusKey: string | number
  /** Fixes the list height for this many options, so that switching tabs moves nothing. */
  reserveOptions?: number
  header?: ComponentChildren
  children: ComponentChildren
}

function PlayerPanel({ title, className = '', focusKey, reserveOptions, header, children }: PlayerPanelProps) {
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const list = listRef.current
    const focused = list?.querySelector<HTMLElement>('.player-panel-item.focused')
    if (!list || !focused) return
    const listRect = list.getBoundingClientRect()
    const itemRect = focused.getBoundingClientRect()
    if (itemRect.top < listRect.top) {
      list.scrollTop += itemRect.top - listRect.top
    } else if (itemRect.bottom > listRect.bottom) {
      list.scrollTop += itemRect.bottom - listRect.bottom
    }
  }, [focusKey])

  return (
    <div class={`ui-panel player-panel ${className}`} onClick={(event) => event.stopPropagation()}>
      <h2 class="player-panel-title">{title}</h2>
      {header}
      <div
        class="player-panel-list"
        ref={listRef}
        style={reserveOptions ? { height: `${reserveOptions * 62}px` } : undefined}
      >
        {children}
      </div>
    </div>
  )
}

interface PlayerOptionProps {
  focused: boolean
  checked: boolean
  className?: string
  onHover: () => void
  onSelect: () => void
  children: ComponentChildren
}

function PlayerOption({ focused, checked, className = '', onHover, onSelect, children }: PlayerOptionProps) {
  return (
    <button
      type="button"
      class={`ui-option player-panel-item ${className} ${focused ? 'focused' : ''} ${checked ? 'checked' : ''}`}
      aria-pressed={checked}
      onMouseEnter={() => { if (isPointerActive()) onHover() }}
      onClick={(event) => {
        event.stopPropagation()
        onSelect()
      }}
    >
      {children}
    </button>
  )
}

interface ChoicePanelProps {
  title: string
  options: string[]
  focusedIndex: number
  checkedIndex: number
  onHover: (index: number) => void
  onSelect: (index: number) => void
}

/** Plain list: audio tracks, qualities. */
export function ChoicePanel({ title, options, focusedIndex, checkedIndex, onHover, onSelect }: ChoicePanelProps) {
  return (
    <PlayerPanel title={title} focusKey={focusedIndex}>
      {options.map((option, index) => (
        <PlayerOption
          key={index}
          focused={index === focusedIndex}
          checked={index === checkedIndex}
          onHover={() => onHover(index)}
          onSelect={() => onSelect(index)}
        >
          {option}
        </PlayerOption>
      ))}
    </PlayerPanel>
  )
}

interface SubtitlesPanelProps {
  labels: string[]
  slot: SubtitleSlot
  hasTabs: boolean
  /** Track indexes offered in this tab, starting with -1 for "off". */
  options: number[]
  focusedTrack: number
  checkedTrack: number
  /** Loading or failure note for a track. */
  noteFor: (track: number) => string
  onSlot: (slot: SubtitleSlot) => void
  onHover: (track: number) => void
  onSelect: (track: number) => void
}

export function SubtitlesPanel({
  labels, slot, hasTabs, options, focusedTrack, checkedTrack, noteFor, onSlot, onHover, onSelect
}: SubtitlesPanelProps) {
  const { t } = useI18n()
  const tabs: Array<[SubtitleSlot, string]> = [['main', t.subtitlesMain], ['additional', t.subtitlesAdditional]]
  return (
    <PlayerPanel
      title={t.subtitles}
      className="player-panel-subtitles"
      focusKey={`${slot}:${focusedTrack}`}
      reserveOptions={hasTabs ? labels.length + 1 : undefined}
      header={hasTabs && (
        <div class="player-panel-tabs" role="tablist">
          {tabs.map(([id, label]) => (
            <button
              type="button"
              key={id}
              role="tab"
              aria-selected={id === slot}
              class={`ui-pill player-panel-tab ${id === slot ? 'active' : ''}`}
              onClick={(event) => {
                event.stopPropagation()
                onSlot(id)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    >
      {options.map(track => {
        const note = noteFor(track)
        return (
          <PlayerOption
            key={track}
            focused={track === focusedTrack}
            checked={track === checkedTrack}
            onHover={() => onHover(track)}
            onSelect={() => onSelect(track)}
          >
            {track < 0 ? t.subtitlesOff : labels[track]}
            {note && <span class="player-panel-note">{note}</span>}
          </PlayerOption>
        )
      })}
    </PlayerPanel>
  )
}

interface EpisodesPanelProps {
  title: string
  seasons: SeasonSummary[]
  /** Movie versions instead of episodes. */
  versions: boolean
  seasonIndex: number
  episodeIndex: number
  season?: number
  episode?: number
  onSeason: (index: number) => void
  onHover: (index: number) => void
  onSelect: (index: number) => void
}

export function EpisodesPanel({
  title, seasons, versions, seasonIndex, episodeIndex, season, episode, onSeason, onHover, onSelect
}: EpisodesPanelProps) {
  const { t } = useI18n()
  const seasonsRef = useRef<HTMLDivElement>(null)
  const shown = seasons[seasonIndex]

  useEffect(() => {
    const row = seasonsRef.current
    const active = row?.querySelector<HTMLElement>('.active')
    if (row && active) row.scrollLeft = active.offsetLeft - (row.clientWidth - active.offsetWidth) / 2
  }, [seasonIndex])

  return (
    <PlayerPanel
      title={title}
      className="player-panel-episodes"
      focusKey={`${seasonIndex}:${episodeIndex}`}
      header={seasons.length > 1 && (
        <div class="player-episodes-seasons" ref={seasonsRef}>
          {seasons.map((summary, index) => (
            <button
              type="button"
              key={summary.number}
              class={`ui-pill player-episodes-season-chip ${index === seasonIndex ? 'active' : ''}`}
              onClick={(event) => {
                event.stopPropagation()
                onSeason(index)
              }}
            >
              {t.season} {summary.number}
            </button>
          ))}
        </div>
      )}
    >
      {(shown?.episodes || []).map((summary, index) => {
        const isCurrent = summary.number === episode && (season == null || shown.number === season)
        const watched = summary.watched === 1 || summary.watching?.status === 1
        const watchedTime = summary.watching?.time || 0
        const duration = summary.duration || 0
        const showProgress = duration > 0 && watchedTime > 0 && !watched
        return (
          <PlayerOption
            key={summary.number}
            className={`player-episode-item ${isCurrent ? 'current' : ''}`}
            focused={index === episodeIndex}
            checked={isCurrent}
            onHover={() => onHover(index)}
            onSelect={() => onSelect(index)}
          >
            <span class="player-episode-item-main">
              <span class="player-episode-item-title">
                {watched ? '✓ ' : ''}
                {versions
                  ? (summary.title || `${t.videoVersion} ${summary.number}`)
                  : `${summary.number}. ${summary.title || `${t.episode} ${summary.number}`}`}
              </span>
              {duration > 0 && (
                <span class="player-episode-item-duration">
                  {showProgress ? `${formatTime(watchedTime)} / ${formatTime(duration)}` : formatTime(duration)}
                </span>
              )}
            </span>
            {showProgress && (
              <span class="player-episode-progress" aria-hidden="true">
                <span
                  class="player-episode-progress-fill"
                  style={{ width: `${Math.min(100, (watchedTime / duration) * 100)}%` }}
                />
              </span>
            )}
          </PlayerOption>
        )
      })}
    </PlayerPanel>
  )
}
