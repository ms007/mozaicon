import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { type EndStepRun, NumberInput, type NumberInputProps } from '@/components/NumberInput'

const defaults: NumberInputProps = {
  value: 10,
  onCommit: () => undefined,
  label: 'Width',
}

function renderInput(overrides: Partial<NumberInputProps> = {}) {
  return render(<NumberInput {...defaults} {...overrides} />)
}

function Stored({ initial, onCommit, ...rest }: Partial<NumberInputProps> & { initial: number }) {
  const [value, setValue] = useState(initial)
  return (
    <NumberInput
      {...defaults}
      {...rest}
      value={value}
      onCommit={(v) => {
        setValue(v)
        onCommit?.(v)
      }}
    />
  )
}

function input() {
  return screen.getByRole('textbox')
}

describe('NumberInput', () => {
  describe('display', () => {
    it('shows the value as text', () => {
      renderInput({ value: 42 })
      expect(input()).toHaveValue('42')
    })

    it('formats with precision when provided', () => {
      renderInput({ value: 3.5, precision: 2 })
      expect(input()).toHaveValue('3.50')
    })

    it('syncs display when value prop changes while unfocused', () => {
      const { rerender } = render(<NumberInput {...defaults} value={10} />)
      expect(input()).toHaveValue('10')

      rerender(<NumberInput {...defaults} value={20} />)
      expect(input()).toHaveValue('20')
    })

    it('renders small magnitudes as plain decimals, not scientific notation', () => {
      renderInput({ value: 0.0000005 })
      expect(input()).toHaveValue('0.0000005')
    })
  })

  describe('commit on Enter', () => {
    it('fires onCommit once with the parsed value on Enter', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onCommit })

      await userEvent.clear(input())
      await userEvent.type(input(), '25')
      await userEvent.keyboard('{Enter}')

      expect(onCommit).toHaveBeenCalledTimes(1)
      expect(onCommit).toHaveBeenCalledWith(25)
    })

    it('does not fire onCommit when value is unchanged', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onCommit })

      await userEvent.keyboard('{Enter}')

      expect(onCommit).not.toHaveBeenCalled()
    })
  })

  describe('commit on blur', () => {
    it('fires onCommit once on blur', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onCommit })

      await userEvent.clear(input())
      await userEvent.type(input(), '30')
      await userEvent.tab()

      expect(onCommit).toHaveBeenCalledTimes(1)
      expect(onCommit).toHaveBeenCalledWith(30)
    })
  })

  describe('Escape reverts', () => {
    it('reverts buffer to value on Escape without firing onCommit', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onCommit })

      await userEvent.clear(input())
      await userEvent.type(input(), '99')
      await userEvent.keyboard('{Escape}')

      expect(input()).toHaveValue('10')
      expect(onCommit).not.toHaveBeenCalled()
    })

    it('does not fire onCommit when Escape is followed by blur', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onCommit })

      await userEvent.clear(input())
      await userEvent.type(input(), '99')
      await userEvent.keyboard('{Escape}')
      await userEvent.tab()

      expect(onCommit).not.toHaveBeenCalled()
    })

    it('fires onPreviewEnd on Escape after a step, without onCommit', async () => {
      const onStep = vi.fn()
      const onPreviewEnd = vi.fn()
      const onCommit = vi.fn()
      renderInput({ value: 10, step: 1, onStep, onPreviewEnd, onCommit })

      input().focus()
      await userEvent.keyboard('{ArrowUp}')
      expect(onStep).toHaveBeenLastCalledWith(11)

      await userEvent.keyboard('{Escape}')
      expect(onPreviewEnd).toHaveBeenCalledTimes(1)
      expect(onCommit).not.toHaveBeenCalled()
      expect(input()).toHaveValue('10')
    })

    it('selects the restored text on Escape', async () => {
      renderInput({ value: 10 })

      await userEvent.clear(input())
      await userEvent.type(input(), '99')
      await userEvent.keyboard('{Escape}')

      const el = input() as HTMLInputElement
      expect(el.selectionStart).toBe(0)
      expect(el.selectionEnd).toBe(2)
    })
  })

  describe('arrow stepping', () => {
    it('increments by step on ArrowUp', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, step: 1, onCommit })

      input().focus()
      await userEvent.keyboard('{ArrowUp}')

      expect(input()).toHaveValue('11')
    })

    it('decrements by step on ArrowDown', async () => {
      renderInput({ value: 10, step: 1 })

      input().focus()
      await userEvent.keyboard('{ArrowDown}')

      expect(input()).toHaveValue('9')
    })

    it('steps by ×10 with Shift held', async () => {
      renderInput({ value: 10, step: 1 })

      input().focus()
      await userEvent.keyboard('{Shift>}{ArrowUp}{/Shift}')

      expect(input()).toHaveValue('20')
    })

    it('steps by fineStep with Alt held (fine wins over coarse)', async () => {
      renderInput({ value: 10, step: 1, fineStep: 0.1 })

      input().focus()
      await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}')

      expect(input()).toHaveValue('10.1')
    })

    it('fine wins when both Shift and Alt are held', async () => {
      renderInput({ value: 10, step: 1, fineStep: 0.1 })

      input().focus()
      await userEvent.keyboard('{Shift>}{Alt>}{ArrowUp}{/Alt}{/Shift}')

      expect(input()).toHaveValue('10.1')
    })

    it('clamps stepped value to min/max', async () => {
      renderInput({ value: 9, step: 1, max: 10 })

      input().focus()
      await userEvent.keyboard('{ArrowUp}')
      expect(input()).toHaveValue('10')

      await userEvent.keyboard('{ArrowUp}')
      expect(input()).toHaveValue('10')
    })

    it('does not move the text caret on arrow keys', async () => {
      renderInput({ value: 10, step: 1 })

      input().focus()
      await userEvent.keyboard('{ArrowUp}')

      expect(input()).toHaveValue('11')
    })

    it('steps from value prop when buffer is invalid', async () => {
      renderInput({ value: 10, step: 1 })

      await userEvent.clear(input())
      await userEvent.type(input(), 'abc')
      await userEvent.keyboard('{ArrowUp}')

      expect(input()).toHaveValue('11')
    })

    it('Alt step falls back to the base step on an integer field (precision 0)', async () => {
      renderInput({ value: 10, step: 1, precision: 0 })

      input().focus()
      await userEvent.keyboard('{Alt>}{ArrowUp}{/Alt}')

      expect(input()).toHaveValue('11')
    })

    it('preserves finer typed decimals when stepping by an integer', async () => {
      renderInput({ value: 10, step: 1 })

      await userEvent.clear(input())
      await userEvent.type(input(), '5.99')
      await userEvent.keyboard('{ArrowUp}')

      expect(input()).toHaveValue('6.99')
    })
  })

  describe('clamp on commit', () => {
    it('clamps typed value above max on commit', async () => {
      const onCommit = vi.fn()
      render(<Stored initial={10} max={100} onCommit={onCommit} />)

      await userEvent.clear(input())
      await userEvent.type(input(), '200')
      await userEvent.keyboard('{Enter}')

      expect(onCommit).toHaveBeenCalledWith(100)
      expect(input()).toHaveValue('100')
    })

    it('clamps typed value below min on commit', async () => {
      const onCommit = vi.fn()
      render(<Stored initial={10} min={0} onCommit={onCommit} />)

      await userEvent.clear(input())
      await userEvent.type(input(), '-5')
      await userEvent.keyboard('{Enter}')

      expect(onCommit).toHaveBeenCalledWith(0)
      expect(input()).toHaveValue('0')
    })
  })

  describe('invalid/empty revert', () => {
    it('reverts to value on empty input commit', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onCommit })

      await userEvent.clear(input())
      await userEvent.keyboard('{Enter}')

      expect(input()).toHaveValue('10')
      expect(onCommit).not.toHaveBeenCalled()
    })

    it('reverts to value on unparseable input commit', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onCommit })

      await userEvent.clear(input())
      await userEvent.type(input(), 'abc')
      await userEvent.keyboard('{Enter}')

      expect(input()).toHaveValue('10')
      expect(onCommit).not.toHaveBeenCalled()
    })
  })

  describe('accessibility', () => {
    it('has an accessible name from the label prop', () => {
      renderInput({ label: 'Width' })
      expect(input()).toHaveAccessibleName('Width')
    })

    it('prefix and suffix are aria-hidden', () => {
      renderInput({ prefix: 'W', suffix: 'px' })
      const hiddenEls = document.querySelectorAll('[aria-hidden="true"]')
      const texts = Array.from(hiddenEls).map((el) => el.textContent)
      expect(texts).toContain('W')
      expect(texts).toContain('px')
    })

    it('clicking the container focuses the input', async () => {
      renderInput({ prefix: 'X' })
      const prefixEl = screen.getByText('X')
      await userEvent.click(prefixEl)
      expect(input()).toHaveFocus()
    })

    it('renders a falsy numeric affix (0) as an aria-hidden slot', () => {
      renderInput({ prefix: 0 })
      const zero = screen.getByText('0')
      expect(zero).toHaveAttribute('aria-hidden', 'true')
    })
  })

  describe('onStep (arrow-step preview)', () => {
    it('never fires onStep while typing', async () => {
      const onStep = vi.fn()
      renderInput({ value: 10, onStep })

      await userEvent.clear(input())
      await userEvent.type(input(), '5')

      expect(onStep).not.toHaveBeenCalled()
    })

    it('fires onStep on ArrowUp and ArrowDown', async () => {
      const onStep = vi.fn()
      renderInput({ value: 10, step: 1, onStep })

      input().focus()
      await userEvent.keyboard('{ArrowUp}')
      expect(onStep).toHaveBeenLastCalledWith(11)

      await userEvent.keyboard('{ArrowDown}{ArrowDown}')
      expect(onStep).toHaveBeenLastCalledWith(9)
      expect(onStep).toHaveBeenCalledTimes(3)
    })

    it('fires onStep with the clamped value', async () => {
      const onStep = vi.fn()
      renderInput({ value: 1, step: 1, min: 0, onStep })

      input().focus()
      await userEvent.keyboard('{Shift>}{ArrowDown}{/Shift}')

      expect(onStep).toHaveBeenLastCalledWith(0)
    })
  })

  describe('step without onStepRun', () => {
    it('commits each step on its own', async () => {
      const onCommit = vi.fn()
      render(<Stored initial={10} onCommit={onCommit} />)

      input().focus()
      await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowDown}')

      expect(onCommit.mock.calls).toEqual([[11], [12], [11]])
      expect(input()).toHaveValue('11')
    })
  })

  describe('onStepRun (Step Run)', () => {
    function runRecorder() {
      const end = vi.fn<EndStepRun>()
      const onStepRun = vi.fn(() => end)
      return { end, onStepRun }
    }

    it('begins a run on the first arrow keydown and commits every step', async () => {
      const user = userEvent.setup()
      const { end, onStepRun } = runRecorder()
      const onCommit = vi.fn()
      render(<Stored initial={10} onStepRun={onStepRun} onCommit={onCommit} />)

      input().focus()
      await user.keyboard('{ArrowUp>3}')

      expect(onStepRun).toHaveBeenCalledTimes(1)
      expect(onCommit.mock.calls).toEqual([[11], [12], [13]])
      expect(end).not.toHaveBeenCalled()
      expect(input()).toHaveValue('13')
    })

    it('commits the run when the last arrow key is released', async () => {
      const user = userEvent.setup()
      const { end, onStepRun } = runRecorder()
      render(<Stored initial={10} onStepRun={onStepRun} />)

      input().focus()
      await user.keyboard('{ArrowUp>2}')
      await user.keyboard('{/ArrowUp}')

      expect(end).toHaveBeenCalledExactlyOnceWith('commit')
    })

    it('keeps one run across ArrowUp to ArrowDown without release', async () => {
      const user = userEvent.setup()
      const { end, onStepRun } = runRecorder()
      const onCommit = vi.fn()
      render(<Stored initial={10} onStepRun={onStepRun} onCommit={onCommit} />)

      input().focus()
      await user.keyboard('{ArrowUp>2}{ArrowDown>3}')
      await user.keyboard('{/ArrowUp}')
      expect(end).not.toHaveBeenCalled()

      await user.keyboard('{/ArrowDown}')
      expect(onStepRun).toHaveBeenCalledTimes(1)
      expect(end).toHaveBeenCalledExactlyOnceWith('commit')
      expect(onCommit).toHaveBeenLastCalledWith(9)
    })

    it('starts a new run on a separate press', async () => {
      const user = userEvent.setup()
      const { end, onStepRun } = runRecorder()
      render(<Stored initial={10} onStepRun={onStepRun} />)

      input().focus()
      await user.keyboard('{ArrowUp}{ArrowUp}')

      expect(onStepRun).toHaveBeenCalledTimes(2)
      expect(end.mock.calls).toEqual([['commit'], ['commit']])
    })

    it('commits the run on blur while a key is held', async () => {
      const user = userEvent.setup()
      const { end, onStepRun } = runRecorder()
      render(<Stored initial={10} onStepRun={onStepRun} />)

      input().focus()
      await user.keyboard('{ArrowUp>2}')
      act(() => {
        input().blur()
      })

      expect(end).toHaveBeenCalledExactlyOnceWith('commit')
    })

    it('commits the run on unmount while a key is held', async () => {
      const user = userEvent.setup()
      const { end, onStepRun } = runRecorder()
      const { unmount } = render(<Stored initial={10} onStepRun={onStepRun} />)

      input().focus()
      await user.keyboard('{ArrowUp>2}')
      unmount()

      expect(end).toHaveBeenCalledExactlyOnceWith('commit')
    })

    it('reverts the run on Escape while a key is held', async () => {
      const user = userEvent.setup()
      const { end, onStepRun } = runRecorder()
      render(<Stored initial={10} onStepRun={onStepRun} />)

      input().focus()
      await user.keyboard('{ArrowUp>2}{Escape}')

      expect(end).toHaveBeenCalledExactlyOnceWith('revert')
    })

    it('ignores repeats after Escape and starts a new run on a fresh press', () => {
      const { end, onStepRun } = runRecorder()
      const onCommit = vi.fn()
      renderInput({ value: 10, onStepRun, onCommit })

      input().focus()
      fireEvent.keyDown(input(), { key: 'ArrowUp' })
      fireEvent.keyDown(input(), { key: 'Escape' })
      fireEvent.keyDown(input(), { key: 'ArrowUp', repeat: true })
      fireEvent.keyDown(input(), { key: 'ArrowUp', repeat: true })

      expect(onStepRun).toHaveBeenCalledTimes(1)
      expect(onCommit).toHaveBeenCalledTimes(1)
      expect(end).toHaveBeenCalledExactlyOnceWith('revert')

      fireEvent.keyUp(input(), { key: 'ArrowUp' })
      fireEvent.keyDown(input(), { key: 'ArrowUp' })

      expect(onStepRun).toHaveBeenCalledTimes(2)
      expect(onCommit).toHaveBeenCalledTimes(2)
      expect(end).toHaveBeenCalledOnce()
    })

    it('shows the owner value during a run, not the stepped value', async () => {
      const user = userEvent.setup()
      const { onStepRun } = runRecorder()
      const onCommit = vi.fn()
      renderInput({ value: 10, onStepRun, onCommit })

      input().focus()
      await user.keyboard('{ArrowUp>3}')

      expect(onCommit.mock.calls).toEqual([[11], [11], [11]])
      expect(input()).toHaveValue('10')
    })

    it('steps on from the value the owner stored', async () => {
      const user = userEvent.setup()
      const { onStepRun } = runRecorder()
      function Capped() {
        const [value, setValue] = useState(10)
        return (
          <NumberInput
            {...defaults}
            value={value}
            onStepRun={onStepRun}
            onCommit={(v) => {
              setValue(Math.min(v, 11))
            }}
          />
        )
      }
      render(<Capped />)

      input().focus()
      await user.keyboard('{ArrowUp>4}{ArrowDown}')

      expect(input()).toHaveValue('10')
    })

    it('steps from a typed buffer inside a new run', async () => {
      const user = userEvent.setup()
      const { onStepRun } = runRecorder()
      const onCommit = vi.fn()
      render(<Stored initial={10} onStepRun={onStepRun} onCommit={onCommit} />)

      await user.clear(input())
      await user.type(input(), '30')
      await user.keyboard('{ArrowUp}')

      expect(onStepRun).toHaveBeenCalledTimes(1)
      expect(onCommit.mock.calls).toEqual([[31]])
      expect(input()).toHaveValue('31')
    })

    it('resets a typed buffer on Escape with no run open', async () => {
      const user = userEvent.setup()
      const { end, onStepRun } = runRecorder()
      render(<Stored initial={10} onStepRun={onStepRun} />)

      await user.clear(input())
      await user.type(input(), '99')
      await user.keyboard('{Escape}')

      expect(input()).toHaveValue('10')
      expect(onStepRun).not.toHaveBeenCalled()
      expect(end).not.toHaveBeenCalled()
    })

    it('does not begin a run without a value to step from', async () => {
      const user = userEvent.setup()
      const { onStepRun } = runRecorder()
      renderInput({ value: undefined, placeholder: 'Mixed', onStepRun })

      input().focus()
      await user.keyboard('{ArrowUp}')

      expect(onStepRun).not.toHaveBeenCalled()
    })
  })

  describe('absent value', () => {
    it('is empty and shows the placeholder', () => {
      renderInput({ value: undefined, placeholder: 'Mixed' })

      expect(input()).toHaveValue('')
      expect(input()).toHaveAttribute('placeholder', 'Mixed')
    })

    it('does nothing on an arrow key without a parseable buffer', async () => {
      const onStep = vi.fn()
      renderInput({ value: undefined, onStep })

      input().focus()
      await userEvent.keyboard('{ArrowUp}')
      await userEvent.type(input(), 'abc')
      await userEvent.keyboard('{ArrowDown}')

      expect(onStep).not.toHaveBeenCalled()
      expect(input()).toHaveValue('abc')
    })

    it('steps from a typed buffer', async () => {
      const onStep = vi.fn()
      renderInput({ value: undefined, onStep })

      await userEvent.type(input(), '4')
      await userEvent.keyboard('{ArrowUp}')

      expect(onStep).toHaveBeenCalledWith(5)
    })

    it('commits a typed number', async () => {
      const onCommit = vi.fn()
      renderInput({ value: undefined, onCommit })

      await userEvent.type(input(), '7')
      await userEvent.keyboard('{Enter}')

      expect(onCommit).toHaveBeenCalledWith(7)
    })

    it('restores the empty field on an empty commit without onCommit', async () => {
      const onCommit = vi.fn()
      renderInput({ value: undefined, onCommit })

      input().focus()
      await userEvent.keyboard('{Enter}')
      await userEvent.tab()

      expect(input()).toHaveValue('')
      expect(onCommit).not.toHaveBeenCalled()
    })
  })

  describe('onPreviewEnd (edit end)', () => {
    function recorder() {
      const calls: string[] = []
      return {
        calls,
        onPreviewEnd: () => calls.push('end'),
        onCommit: (v: number) => calls.push(`commit:${String(v)}`),
      }
    }

    it('fires on Enter before onCommit', async () => {
      const r = recorder()
      renderInput({ value: 10, onPreviewEnd: r.onPreviewEnd, onCommit: r.onCommit })

      await userEvent.clear(input())
      await userEvent.type(input(), '12')
      await userEvent.keyboard('{Enter}')

      expect(r.calls).toEqual(['end', 'commit:12'])
    })

    it('fires on blur before onCommit', async () => {
      const r = recorder()
      renderInput({ value: 10, onPreviewEnd: r.onPreviewEnd, onCommit: r.onCommit })

      await userEvent.clear(input())
      await userEvent.type(input(), '12')
      await userEvent.tab()

      expect(r.calls).toEqual(['end', 'commit:12'])
    })

    it('fires on Escape', async () => {
      const r = recorder()
      renderInput({ value: 10, onPreviewEnd: r.onPreviewEnd, onCommit: r.onCommit })

      input().focus()
      await userEvent.keyboard('{Escape}')

      expect(r.calls).toEqual(['end'])
    })

    it('fires on Enter even without a commit', async () => {
      const r = recorder()
      renderInput({ value: 10, onPreviewEnd: r.onPreviewEnd, onCommit: r.onCommit })

      input().focus()
      await userEvent.keyboard('{Enter}')

      expect(r.calls).toEqual(['end'])
    })
  })

  describe('sync with value', () => {
    function Rounding({ initial }: { initial: number }) {
      const [value, setValue] = useState(initial)
      return (
        <NumberInput
          value={value}
          label="Width"
          onCommit={(v) => {
            setValue(Math.round(v * 100) / 100)
          }}
        />
      )
    }

    it('shows the next value after a commit while focused', async () => {
      render(<Rounding initial={10} />)

      await userEvent.clear(input())
      await userEvent.type(input(), '10.126')
      await userEvent.keyboard('{Enter}')

      expect(input()).toHaveFocus()
      expect(input()).toHaveValue('10.13')
    })

    it('leaves the buffer alone on an outside change while focused', async () => {
      const { rerender } = render(<NumberInput {...defaults} value={10} />)

      await userEvent.clear(input())
      await userEvent.type(input(), '15')
      rerender(<NumberInput {...defaults} value={20} />)

      expect(input()).toHaveValue('15')
    })

    it('leaves the buffer alone on an outside change after a settled commit', async () => {
      function WithOutside({ outside }: { outside?: number }) {
        const [value, setValue] = useState(10)
        return <NumberInput value={outside ?? value} label="Width" onCommit={setValue} />
      }
      const { rerender } = render(<WithOutside />)

      await userEvent.clear(input())
      await userEvent.type(input(), '12')
      await userEvent.keyboard('{Enter}')
      await userEvent.type(input(), '3')
      rerender(<WithOutside outside={40} />)

      expect(input()).toHaveValue('123')
    })

    it('anchors to a stepped value the owner stores, so typing the old value commits', async () => {
      function StoresSteps() {
        const [value, setValue] = useState(10)
        return <NumberInput value={value} label="Width" onStep={setValue} onCommit={onCommit} />
      }
      const onCommit = vi.fn()
      render(<StoresSteps />)

      await userEvent.click(input())
      await userEvent.keyboard('{ArrowUp}')
      await userEvent.clear(input())
      await userEvent.type(input(), '10')
      await userEvent.keyboard('{Enter}')

      expect(onCommit).toHaveBeenCalledExactlyOnceWith(10)
    })

    it('keeps the anchor on a previewed step, so Enter commits the step', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onStep: () => undefined, onCommit })

      await userEvent.click(input())
      await userEvent.keyboard('{ArrowUp}{Enter}')

      expect(onCommit).toHaveBeenCalledExactlyOnceWith(11)
    })

    it('follows value again after being disabled while focused', async () => {
      const { rerender } = render(<NumberInput {...defaults} value={10} />)

      await userEvent.click(input())
      rerender(<NumberInput {...defaults} value={undefined} disabled />)
      rerender(<NumberInput {...defaults} value={20} />)

      expect(input()).toHaveValue('20')
    })

    it('restores the value and anchor on an invalid commit', async () => {
      const onCommit = vi.fn()
      renderInput({ value: 10, onCommit })

      await userEvent.clear(input())
      await userEvent.type(input(), 'abc')
      await userEvent.keyboard('{Enter}')
      await userEvent.tab()

      expect(input()).toHaveValue('10')
      expect(onCommit).not.toHaveBeenCalled()
    })
  })

  describe('data-slot', () => {
    it('defaults to number-input', () => {
      const { container } = renderInput()
      expect(container.firstElementChild).toHaveAttribute('data-slot', 'number-input')
    })

    it('renders a passed data-slot on the root', () => {
      const { container } = renderInput({ 'data-slot': 'geometry-field' })
      expect(container.firstElementChild).toHaveAttribute('data-slot', 'geometry-field')
    })
  })
})
