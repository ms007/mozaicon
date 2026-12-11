import { match } from 'ts-pattern'

export type ArrowKey = 'ArrowUp' | 'ArrowDown'

type Anchor = { value: number | undefined; precision: number | undefined }

type Core = {
  buffer: string
  anchor: Anchor
  focused: boolean
  // One-render window after a commit or step in which the field adopts the
  // owner's next value even while focused, so it shows what the owner stored.
  followOwner: boolean
}

export type NumberInputState =
  | (Core & { status: 'idle' })
  | (Core & { status: 'typing' })
  | (Core & {
      status: 'stepping'
      heldKeys: ReadonlySet<ArrowKey>
      ignoreRepeats: boolean
    })

export type NumberInputAction =
  | { type: 'sync'; value: number | undefined; precision: number | undefined; disabled: boolean }
  | { type: 'focus' }
  | { type: 'blur' }
  | { type: 'edit'; buffer: string }
  | { type: 'commit'; value: number; precision: number | undefined }
  | { type: 'restore'; value: number | undefined; precision: number | undefined }
  | { type: 'escape'; value: number | undefined; precision: number | undefined }
  | {
      type: 'step'
      value: number
      precision: number | undefined
      key: ArrowKey
      run: boolean
    }
  | { type: 'keyUp'; key: ArrowKey }

export function formatDisplay(value: number | undefined, precision?: number): string {
  if (value == null) return ''
  if (precision != null) return value.toFixed(precision)
  const s = String(value)
  // String() switches to scientific notation for |value| < 1e-6, which
  // parseNumber rejects — expand small magnitudes back to plain decimals so the
  // display always round-trips through commit instead of locking the field.
  if (s.includes('e') && Math.abs(value) < 1) {
    return value.toFixed(20).replace(/\.?0+$/, '')
  }
  return s
}

export function initNumberInputState(anchor: Anchor): NumberInputState {
  return settle({
    buffer: formatDisplay(anchor.value, anchor.precision),
    anchor,
    focused: false,
    followOwner: false,
  })
}

function settle(core: Core): NumberInputState {
  const showsAnchor = core.buffer === formatDisplay(core.anchor.value, core.anchor.precision)
  return { ...core, status: showsAnchor ? 'idle' : 'typing' }
}

function coreOf(state: NumberInputState): Core {
  const { buffer, anchor, focused, followOwner } = state
  return { buffer, anchor, focused, followOwner }
}

function update(state: NumberInputState, core: Core): NumberInputState {
  if (state.status === 'stepping' && core.focused) return { ...state, ...core }
  return settle(core)
}

function reanchor(core: Core, value: number | undefined, precision: number | undefined): Core {
  return { ...core, buffer: formatDisplay(value, precision), anchor: { value, precision } }
}

function sync(
  state: NumberInputState,
  value: number | undefined,
  precision: number | undefined,
  disabled: boolean,
): NumberInputState {
  // browsers don't reliably fire blur when a focused input becomes disabled
  const focused = state.focused && !disabled
  if (state.status === 'stepping' && focused) {
    const buffer = formatDisplay(value, precision)
    const same =
      buffer === state.buffer &&
      value === state.anchor.value &&
      precision === state.anchor.precision &&
      !state.followOwner
    if (same) return state
    return { ...state, buffer, anchor: { value, precision }, followOwner: false }
  }
  const changed = value !== state.anchor.value || precision !== state.anchor.precision
  const follow = changed && (!state.focused || state.followOwner)
  if (focused === state.focused && !state.followOwner && !follow) return state
  const core = { ...coreOf(state), focused, followOwner: false }
  return update(state, follow ? reanchor(core, value, precision) : core)
}

export function numberInputReducer(
  state: NumberInputState,
  action: NumberInputAction,
): NumberInputState {
  const core = coreOf(state)
  return match(action)
    .returnType<NumberInputState>()
    .with({ type: 'sync' }, (a) => sync(state, a.value, a.precision, a.disabled))
    .with({ type: 'focus' }, () => update(state, { ...core, focused: true }))
    .with({ type: 'blur' }, () => settle({ ...core, focused: false }))
    .with({ type: 'edit' }, (a) => update(state, { ...core, buffer: a.buffer }))
    .with({ type: 'commit' }, (a) => {
      if (a.value === state.anchor.value) {
        return update(state, { ...core, buffer: formatDisplay(a.value, a.precision) })
      }
      const next = reanchor(core, a.value, a.precision)
      return update(state, { ...next, followOwner: true })
    })
    .with({ type: 'restore' }, (a) => update(state, reanchor(core, a.value, a.precision)))
    .with({ type: 'escape' }, (a) => {
      const next = reanchor(core, a.value, a.precision)
      if (state.status === 'stepping') return { ...state, ...next, ignoreRepeats: true }
      return settle(next)
    })
    .with({ type: 'step' }, (a) => {
      const next = { ...core, buffer: formatDisplay(a.value, a.precision) }
      if (!a.run) return settle({ ...next, followOwner: true })
      const held = state.status === 'stepping' ? state.heldKeys : new Set<ArrowKey>()
      return {
        ...next,
        followOwner: true,
        status: 'stepping',
        heldKeys: new Set([...held, a.key]),
        ignoreRepeats: false,
      }
    })
    .with({ type: 'keyUp' }, (a) => {
      if (state.status !== 'stepping') return state
      const heldKeys = new Set(state.heldKeys)
      heldKeys.delete(a.key)
      if (heldKeys.size > 0) return { ...state, heldKeys }
      return settle(core)
    })
    .exhaustive()
}
