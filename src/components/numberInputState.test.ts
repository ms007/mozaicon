import { describe, expect, it } from 'vitest'

import {
  initNumberInputState,
  type NumberInputAction,
  numberInputReducer,
  type NumberInputState,
} from '@/components/numberInputState'

function run(state: NumberInputState, ...actions: NumberInputAction[]): NumberInputState {
  return actions.reduce(numberInputReducer, state)
}

const at10 = initNumberInputState({ value: 10, precision: undefined })
const focused10 = run(at10, { type: 'focus' })

describe('numberInputReducer', () => {
  describe('init', () => {
    it('starts idle, showing the value', () => {
      expect(at10.status).toBe('idle')
      expect(at10.buffer).toBe('10')
    })

    it('formats with precision', () => {
      expect(initNumberInputState({ value: 3.5, precision: 2 }).buffer).toBe('3.50')
    })

    it('shows an absent value as an empty buffer', () => {
      expect(initNumberInputState({ value: undefined, precision: undefined }).buffer).toBe('')
    })
  })

  describe('edit', () => {
    it('enters typing when the buffer differs from the anchor', () => {
      const next = run(focused10, { type: 'edit', buffer: '12' })
      expect(next.status).toBe('typing')
      expect(next.buffer).toBe('12')
    })

    it('returns to idle when the buffer matches the anchor again', () => {
      const next = run(focused10, { type: 'edit', buffer: '1' }, { type: 'edit', buffer: '10' })
      expect(next.status).toBe('idle')
    })
  })

  describe('sync with the owner value', () => {
    const sync = (value: number | undefined, disabled = false): NumberInputAction => ({
      type: 'sync',
      value,
      precision: undefined,
      disabled,
    })

    it('returns the same state when nothing changed', () => {
      expect(run(focused10, sync(10))).toBe(focused10)
    })

    it('follows a new value while unfocused', () => {
      const next = run(at10, sync(20))
      expect(next.status).toBe('idle')
      expect(next.buffer).toBe('20')
    })

    it('leaves a typed buffer alone while focused', () => {
      const next = run(focused10, { type: 'edit', buffer: '15' }, sync(20))
      expect(next.status).toBe('typing')
      expect(next.buffer).toBe('15')
    })

    it('adopts the value the owner stored right after a commit', () => {
      const next = run(
        focused10,
        { type: 'commit', value: 10.126, precision: undefined },
        sync(10.13),
      )
      expect(next.status).toBe('idle')
      expect(next.buffer).toBe('10.13')
    })

    it('adopts only the very next value after a commit', () => {
      const next = run(
        focused10,
        { type: 'commit', value: 12, precision: undefined },
        sync(12),
        { type: 'edit', buffer: '123' },
        sync(40),
      )
      expect(next.buffer).toBe('123')
    })

    it('drops focus and follows the value when disabled', () => {
      const next = run(focused10, sync(undefined, true), sync(20))
      expect(next.buffer).toBe('20')
    })
  })

  describe('commit', () => {
    it('re-anchors to the committed value', () => {
      const next = run(
        focused10,
        { type: 'edit', buffer: '25' },
        { type: 'commit', value: 25, precision: undefined },
      )
      expect(next.status).toBe('idle')
      expect(next.buffer).toBe('25')
      expect(next.anchor.value).toBe(25)
    })

    it('normalises the buffer when the value equals the anchor', () => {
      const next = run(
        focused10,
        { type: 'edit', buffer: '10.0' },
        { type: 'commit', value: 10, precision: undefined },
      )
      expect(next.status).toBe('idle')
      expect(next.buffer).toBe('10')
    })
  })

  describe('restore and escape', () => {
    it('restore resets the buffer and anchor to the value', () => {
      const next = run(
        focused10,
        { type: 'edit', buffer: 'abc' },
        { type: 'restore', value: 12, precision: undefined },
      )
      expect(next.status).toBe('idle')
      expect(next.buffer).toBe('12')
      expect(next.anchor.value).toBe(12)
    })

    it('escape outside a run resets a typed buffer', () => {
      const next = run(
        focused10,
        { type: 'edit', buffer: '99' },
        { type: 'escape', value: 10, precision: undefined },
      )
      expect(next.status).toBe('idle')
      expect(next.buffer).toBe('10')
    })
  })

  describe('step without a run', () => {
    it('shows the stepped value and stays out of stepping', () => {
      const next = run(focused10, {
        type: 'step',
        value: 11,
        precision: undefined,
        key: 'ArrowUp',
        run: false,
      })
      expect(next.status).toBe('typing')
      expect(next.buffer).toBe('11')
      expect(next.anchor.value).toBe(10)
    })

    it('adopts the value when the owner stores the step', () => {
      const next = run(
        focused10,
        { type: 'step', value: 11, precision: undefined, key: 'ArrowUp', run: false },
        { type: 'sync', value: 11, precision: undefined, disabled: false },
      )
      expect(next.status).toBe('idle')
      expect(next.anchor.value).toBe(11)
    })
  })

  describe('step run', () => {
    const up: NumberInputAction = {
      type: 'step',
      value: 11,
      precision: undefined,
      key: 'ArrowUp',
      run: true,
    }
    const down: NumberInputAction = { ...up, value: 10, key: 'ArrowDown' }

    function held(state: NumberInputState) {
      return state.status === 'stepping' ? [...state.heldKeys].sort() : []
    }

    it('enters stepping with the held key', () => {
      const next = run(focused10, up)
      expect(next.status).toBe('stepping')
      expect(held(next)).toEqual(['ArrowUp'])
    })

    it('tracks both arrow keys in one run', () => {
      expect(held(run(focused10, up, down))).toEqual(['ArrowDown', 'ArrowUp'])
    })

    it('stays stepping while an arrow key is still held', () => {
      const next = run(focused10, up, down, { type: 'keyUp', key: 'ArrowUp' })
      expect(next.status).toBe('stepping')
      expect(held(next)).toEqual(['ArrowDown'])
    })

    it('leaves stepping when the last arrow key is released', () => {
      const next = run(
        focused10,
        up,
        { type: 'sync', value: 11, precision: undefined, disabled: false },
        { type: 'keyUp', key: 'ArrowUp' },
      )
      expect(next.status).toBe('idle')
      expect(next.buffer).toBe('11')
    })

    it('shows the owner value while stepping, even when the owner kept it', () => {
      const sync = { type: 'sync', value: 10, precision: undefined, disabled: false } as const
      const next = run(focused10, up, sync, up, sync)
      expect(next.status).toBe('stepping')
      expect(next.buffer).toBe('10')
    })

    it('ignores key-ups outside a run', () => {
      expect(run(focused10, { type: 'keyUp', key: 'ArrowUp' })).toBe(focused10)
    })

    it('escape while a key is held restores the value and ignores repeats', () => {
      const next = run(focused10, up, { type: 'escape', value: 10, precision: undefined })
      expect(next.status).toBe('stepping')
      expect(next.buffer).toBe('10')
      expect(next.status === 'stepping' && next.ignoreRepeats).toBe(true)
    })

    it('a fresh press after escape clears the repeat guard', () => {
      const next = run(focused10, up, { type: 'escape', value: 10, precision: undefined }, up)
      expect(next.status === 'stepping' && next.ignoreRepeats).toBe(false)
    })

    it('blur ends the run', () => {
      const next = run(focused10, up, { type: 'blur' })
      expect(next.status).toBe('typing')
      expect(next.focused).toBe(false)
    })
  })
})
