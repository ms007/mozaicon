// PROTOTYPE for #293. Throwaway, never merge. Enable with ?probe=observe or ?probe=own.
import { atom, useStore } from 'jotai'
import { useEffect } from 'react'

import { DRAW_TOOL_MAP } from '@/features/toolbar/registry'
import type { ToolCtx, ToolEvent } from '@/features/toolbar/tools/registry'
import { screenToViewBox } from '@/lib/svg/screenToViewBox'
import { shapeAtom, shapeAtomsAtom } from '@/store/atoms/project'
import { selectedIdsAtom } from '@/store/atoms/selection'
import { activeToolAtom } from '@/store/atoms/tool'

export const probeLogAtom = atom<string[]>([])
export const probeMode = new URLSearchParams(location.search).get('probe')
export const lockedPassthrough = new URLSearchParams(location.search).get('locked') === 'pass'

type Store = ReturnType<typeof useStore>

function describe(el: EventTarget | null) {
  if (!(el instanceof Element)) return el === null ? 'null' : 'non-element'
  const hit = el.getAttribute('data-hit')
  const id = el.getAttribute('data-id') ?? el.getAttribute('data-handle-hit') ?? ''
  return `${el.tagName.toLowerCase()}${hit ? `[${hit}${id ? `:${id.slice(-4)}` : ''}]` : ''}`
}

export function hitTest(store: Store, target: EventTarget | null) {
  if (!(target instanceof Element)) return 'empty'
  const el = target.closest('[data-hit]')
  if (!el) return 'empty'
  const kind = el.getAttribute('data-hit')
  if (kind === 'handle') return `handle:${el.getAttribute('data-handle-hit') ?? '?'}`
  const id = el.getAttribute('data-id') ?? ''
  const shape = store.get(shapeAtom(id))
  if (!shape) return `shape:${id.slice(-4)}(gone)`
  if (shape.locked) return `empty(locked ${id.slice(-4)})`
  return `shape:${id.slice(-4)}`
}

export function useDispatcherProbe(hostRef: React.RefObject<HTMLDivElement | null>) {
  const store = useStore()

  useEffect(() => {
    const host = hostRef.current
    if (!probeMode || !host) return
    const svg = host.querySelector('svg')
    if (!svg) return

    let seq = 0
    const log = (line: string) => {
      seq += 1
      const entry = `${String(seq).padStart(3, '0')} ${line}`
      console.info('[probe]', entry)
      store.set(probeLogAtom, (prev) => [entry, ...prev].slice(0, 40))
    }

    let owned: number | null = null
    let sawEnd = false
    let movesOutside = 0
    const ctx: ToolCtx = {
      store,
      completeTool: () => {
        store.set(activeToolAtom, null)
      },
    }
    const toolEvent = (e: PointerEvent): ToolEvent => ({
      point: screenToViewBox(svg, e.clientX, e.clientY),
      screenPoint: { x: e.clientX, y: e.clientY },
      modifiers: { shift: e.shiftKey, alt: e.altKey, meta: e.metaKey, ctrl: e.ctrlKey },
      pointerId: e.pointerId,
      buttons: e.buttons,
    })
    const ownTool = () => {
      const id = store.get(activeToolAtom)
      return probeMode === 'own' && id ? DRAW_TOOL_MAP[id] : undefined
    }

    const onDownCapture = (e: PointerEvent) => {
      if (e.button !== 0) return
      const hit = hitTest(store, e.target)
      const tool = ownTool()
      log(
        `down target=${describe(e.target)} hit=${hit} tool=${store.get(activeToolAtom) ?? 'select'}${tool ? ' OWNED' : ''}`,
      )
      sawEnd = false
      movesOutside = 0
      if (!tool) return
      e.stopPropagation()
      owned = e.pointerId
      host.setPointerCapture(e.pointerId)
      tool.onPointerDown(ctx, toolEvent(e))
    }
    const onWindowDownBubble = (e: PointerEvent) => {
      log(
        `  down reached window bubble (old React path did not stop it), target=${describe(e.target)}`,
      )
    }
    const onMove = (e: PointerEvent) => {
      if (owned !== e.pointerId) return
      const r = host.getBoundingClientRect()
      const outside =
        e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
      const outWin =
        e.clientX < 0 || e.clientY < 0 || e.clientX > innerWidth || e.clientY > innerHeight
      if (outside) {
        movesOutside += 1
        if (movesOutside === 1 || movesOutside % 20 === 0)
          log(
            `  move outside ${outWin ? 'WINDOW' : 'artboard'} #${String(movesOutside)} (${String(Math.round(e.clientX))},${String(Math.round(e.clientY))}) target=${describe(e.target)}`,
          )
      }
      ownTool()?.onPointerMove(ctx, toolEvent(e))
    }
    const onUp = (e: PointerEvent) => {
      sawEnd = true
      if (owned !== e.pointerId) return
      log(
        `up target=${describe(e.target)} at (${String(Math.round(e.clientX))},${String(Math.round(e.clientY))})`,
      )
      ownTool()?.onPointerUp(ctx, toolEvent(e))
      owned = null
    }
    const onCancel = (e: PointerEvent) => {
      sawEnd = true
      if (owned !== e.pointerId) return
      log('pointercancel')
      owned = null
    }
    const onGot = (e: PointerEvent) => {
      log(`  gotpointercapture on ${describe(e.target)}`)
    }
    const onLost = (e: PointerEvent) => {
      log(
        `  lostpointercapture on ${describe(e.target)}${sawEnd || e.target !== host ? '' : '  <-- WITHOUT up/cancel'}`,
      )
      if (e.target === host && owned === e.pointerId) owned = null
    }
    const onBlur = () => {
      log(`window blur${owned !== null ? '  <-- while OWNED gesture active' : ''}`)
    }

    // No lock UI exists yet, so the prototype writes the flag directly.
    Object.assign(window, {
      __probeState: () => ({
        tool: store.get(activeToolAtom) ?? 'select',
        selected: store.get(selectedIdsAtom).map((i) => i.slice(-4)),
        shapes: [...svg.querySelectorAll('[data-hit="shape"]')].map((g) => {
          const r = g.getBoundingClientRect()
          const id = g.getAttribute('data-id') ?? ''
          return `${id.slice(-4)}${store.get(shapeAtom(id))?.locked ? '(L)' : ''}@${String(Math.round(r.x))},${String(Math.round(r.y))} ${String(Math.round(r.width))}x${String(Math.round(r.height))}`
        }),
      }),
      __probeLockLast: () => {
        const el = [...svg.querySelectorAll('[data-hit="shape"]')].at(-1)
        const id = el?.getAttribute('data-id')
        const a = store.get(shapeAtomsAtom).find((x) => store.get(x).id === id)
        if (!id || !a) return null
        const s = store.get(a)
        store.set(a, { ...s, locked: !s.locked })
        log(`locked toggled on topmost shape ${id.slice(-4)} -> ${String(!s.locked)}`)
        return id
      },
    })
    host.addEventListener('pointerdown', onDownCapture, true)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onCancel)
    host.addEventListener('gotpointercapture', onGot, true)
    host.addEventListener('lostpointercapture', onLost, true)
    window.addEventListener('pointerdown', onWindowDownBubble)
    window.addEventListener('blur', onBlur)
    log(`probe mode=${probeMode} locked=${lockedPassthrough ? 'pass-through' : 'hit-as-empty'}`)
    return () => {
      host.removeEventListener('pointerdown', onDownCapture, true)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onCancel)
      host.removeEventListener('gotpointercapture', onGot, true)
      host.removeEventListener('lostpointercapture', onLost, true)
      window.removeEventListener('pointerdown', onWindowDownBubble)
      window.removeEventListener('blur', onBlur)
    }
  }, [hostRef, store])
}
