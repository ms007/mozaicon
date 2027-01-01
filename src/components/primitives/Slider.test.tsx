import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Slider, type SliderProps } from './Slider'

const WIDTH = 200

function renderSlider({ value: initial = 50, ...props }: Partial<SliderProps> = {}) {
  const onValueChange = vi.fn<(value: number) => void>()
  const onValueCommit = vi.fn<(value: number) => void>()
  function Harness() {
    const [value, setValue] = useState(initial)
    return (
      <Slider
        label="Smoothing"
        value={value}
        onValueChange={(next) => {
          onValueChange(next)
          setValue(next)
        }}
        onValueCommit={onValueCommit}
        {...props}
      />
    )
  }
  render(<Harness />)
  return { onValueChange, onValueCommit, slider: screen.getByRole('slider') }
}

const calls = (fn: ReturnType<typeof renderSlider>['onValueChange']) => fn.mock.calls.flat()

describe('Slider', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows its label and value and announces both', () => {
    const { slider } = renderSlider({ format: (value) => `${String(value)}%` })
    expect(screen.getByText('Smoothing')).toBeVisible()
    expect(screen.getByText('50%')).toBeVisible()
    expect(slider).toHaveAccessibleName('Smoothing')
    expect(slider).toHaveAttribute('aria-valuenow', '50')
    expect(slider).toHaveAttribute('aria-valuetext', '50%')
    expect(slider).toHaveAttribute('aria-valuemin', '0')
    expect(slider).toHaveAttribute('aria-valuemax', '100')
  })

  it.each([
    ['{ArrowRight}', 51],
    ['{ArrowUp}', 51],
    ['{ArrowLeft}', 49],
    ['{ArrowDown}', 49],
    ['{Shift>}{ArrowRight}{/Shift}', 60],
    ['{Shift>}{ArrowDown}{/Shift}', 40],
    ['{PageUp}', 60],
    ['{PageDown}', 40],
    ['{Home}', 0],
    ['{End}', 100],
  ])('%s moves the value from 50 to %i', async (keys, expected) => {
    const { slider, onValueChange, onValueCommit } = renderSlider()
    await userEvent.tab()
    expect(slider).toHaveFocus()
    await userEvent.keyboard(keys)
    expect(slider).toHaveAttribute('aria-valuenow', String(expected))
    expect(calls(onValueChange)).toEqual([expected])
    expect(calls(onValueCommit)).toEqual([expected])
  })

  it('reports nothing when a key cannot move the value', async () => {
    const { onValueChange, onValueCommit } = renderSlider({ value: 100 })
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}{End}')
    expect(onValueChange).not.toHaveBeenCalled()
    expect(onValueCommit).not.toHaveBeenCalled()
  })

  it('keeps its keys from reaching the window', async () => {
    const onKeyDown = vi.fn<(key: string) => void>()
    const listener = (event: KeyboardEvent) => {
      onKeyDown(event.key)
    }
    window.addEventListener('keydown', listener)
    renderSlider()
    await userEvent.tab()
    onKeyDown.mockClear()
    await userEvent.keyboard('{ArrowRight}{Home}r')
    window.removeEventListener('keydown', listener)
    expect(onKeyDown.mock.calls).toEqual([['r']])
  })

  describe('with the pointer', () => {
    function renderTrack(props?: Partial<SliderProps>) {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, WIDTH, 32),
      )
      const result = renderSlider(props)
      const fire = (
        type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
        clientX: number,
      ) => {
        act(() => {
          fireEvent[type](result.slider, { clientX, pointerId: 1, button: 0 })
        })
      }
      return { ...result, fire }
    }

    it('reports every change of a drag and then the final value once', () => {
      const { fire, onValueChange, onValueCommit, slider } = renderTrack({ value: 0 })
      fire('pointerDown', WIDTH / 2)
      fire('pointerMove', WIDTH * 0.75)
      fire('pointerMove', WIDTH * 2)
      expect(slider).toHaveAttribute('aria-valuenow', '100')
      expect(onValueChange).toHaveBeenCalledTimes(3)
      expect(onValueCommit).not.toHaveBeenCalled()

      fire('pointerUp', WIDTH * 2)
      expect(calls(onValueCommit)).toEqual([100])
      expect(slider).toHaveFocus()
    })

    it('reports the final value once when the browser cancels the drag', () => {
      const { fire, onValueChange, onValueCommit } = renderTrack({ value: 0 })
      fire('pointerDown', WIDTH / 2)
      fire('pointerCancel', 0)
      fire('pointerMove', WIDTH)
      fire('pointerUp', WIDTH)
      expect(calls(onValueCommit)).toEqual([50])
      expect(onValueChange).toHaveBeenCalledTimes(1)
    })

    it('keeps the value it was released on', () => {
      const { fire, onValueChange, slider } = renderTrack({ value: 0 })
      fire('pointerDown', WIDTH * 0.53)
      const pressed = slider.getAttribute('aria-valuenow')
      fire('pointerUp', WIDTH * 0.53)
      expect(slider).toHaveAttribute('aria-valuenow', pressed)
      expect(onValueChange).toHaveBeenCalledTimes(1)
    })

    it('does not change the value when the handle is only grabbed', () => {
      const { fire, onValueChange, onValueCommit } = renderTrack({ value: 0 })
      fire('pointerDown', 12)
      fire('pointerUp', 12)
      expect(onValueChange).not.toHaveBeenCalled()
      expect(onValueCommit).not.toHaveBeenCalled()
    })

    it('ignores the pointer while it is disabled', () => {
      const { fire, onValueChange } = renderTrack({ disabled: true })
      fire('pointerDown', 10)
      fire('pointerMove', 150)
      expect(onValueChange).not.toHaveBeenCalled()
    })
  })
})
