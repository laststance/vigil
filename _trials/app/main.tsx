/**
 * Trial harness entry point.
 *
 * Renders one pattern at a time behind a switcher so Phase 6 screenshots are taken from an
 * identical viewport, with identical data, and only the layout varying. The pattern is held
 * in the URL hash so a screenshot run can drive it without clicking.
 */
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'

import { TriageLanes } from '@/pattern-1-triage-lanes/components/TriageLanes'
import { DecayTimeline } from '@/pattern-2-decay-timeline/components/DecayTimeline'
import { MorningDelta } from '@/pattern-5-morning-delta/components/MorningDelta'
import { radar } from '@/shared/radar'

import '@/shared/trial.css'

const PATTERNS = [
  { id: 'p1', label: '1 · Triage Lanes', node: <TriageLanes /> },
  { id: 'p2', label: '2 · Decay Timeline', node: <DecayTimeline /> },
  { id: 'p5', label: '5 · Morning Delta', node: <MorningDelta /> },
] as const

type PatternId = (typeof PATTERNS)[number]['id']

const isPatternId = (v: string): v is PatternId => PATTERNS.some((p) => p.id === v)

function useHashPattern(): [PatternId, (id: PatternId) => void] {
  const read = (): PatternId => {
    const raw = window.location.hash.replace(/^#\/?/, '')
    return isPatternId(raw) ? raw : 'p1'
  }
  const [id, setId] = useState<PatternId>(read)
  // Screenshot runs navigate by hash rather than by clicking the switcher.
  useEffect(() => {
    const onHash = () => setId(read())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return [id, (next) => { window.location.hash = `/${next}` }]
}

function Harness() {
  const [id, setId] = useHashPattern()
  // Proves the colourblind remap is a one-attribute change, exactly as Primer does it.
  const [palette, setPalette] = useState<'default' | 'colorblind'>('default')
  const active = PATTERNS.find((p) => p.id === id) ?? PATTERNS[0]

  useEffect(() => {
    document.documentElement.dataset.palette = palette
  }, [palette])

  return (
    <div className="radar-pane flex h-full flex-col bg-canvas">
      <header className="flex shrink-0 items-center gap-1 border-b border-line px-3 py-2">
        <span className="mr-2 font-mono text-mini text-fg-4">trials</span>
        {PATTERNS.map((p) => (
          <button
            key={p.id}
            onClick={() => setId(p.id)}
            className={`rounded-control px-2 py-1 text-mini ${
              p.id === active.id ? 'bg-surface-raised text-fg-1' : 'text-fg-3 hover:text-fg-2'
            }`}
          >
            {p.label}
          </button>
        ))}
        <button
          onClick={() => setPalette(palette === 'default' ? 'colorblind' : 'default')}
          className="ml-auto rounded-control px-2 py-1 text-micro text-fg-4 hover:text-fg-2"
          title="Remaps success/danger to blue/orange — one attribute, no component changes"
        >
          palette: {palette}
        </button>
        <span className="ml-3 font-mono text-micro text-fg-4">
          {radar.repos.length} repos · {new Date(radar.generatedAt).toISOString().slice(0, 16).replace('T', ' ')}Z
        </span>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">{active.node}</main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Harness />
  </StrictMode>,
)
