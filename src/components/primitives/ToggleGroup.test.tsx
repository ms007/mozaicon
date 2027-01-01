import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { ToggleGroup, ToggleGroupItem } from './ToggleGroup'

const VALUES = ['one', 'two', 'three']

function Example({
  initial = 'two',
  values = VALUES,
  onValueChange,
}: {
  initial?: string | null
  values?: string[]
  onValueChange?: (value: string) => void
}) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <button>before</button>
      <ToggleGroup
        aria-label="Numbers"
        values={values}
        value={value}
        onValueChange={(next) => {
          setValue(next)
          onValueChange?.(next)
        }}
      >
        {values.map((v) => (
          <ToggleGroupItem key={v} value={v}>
            {v}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <button>after</button>
    </>
  )
}

const item = (name: string) => screen.getByRole('radio', { name })
const button = (name: string) => screen.getByRole('button', { name })

describe('ToggleGroup', () => {
  it('exposes a named group of radios with one of them checked', () => {
    render(<Example />)

    expect(screen.getByRole('group', { name: 'Numbers' })).toBeInTheDocument()
    expect(item('two')).toBeChecked()
    expect(item('two')).toHaveAttribute('data-state', 'on')
    expect(item('one')).not.toBeChecked()
    expect(item('one')).toHaveAttribute('data-state', 'off')
  })

  describe('tab stop', () => {
    it('is the active item, and the next Tab leaves the group', async () => {
      render(<Example />)
      button('before').focus()

      await userEvent.tab()
      expect(item('two')).toHaveFocus()
      await userEvent.tab()
      expect(button('after')).toHaveFocus()
      await userEvent.tab({ shift: true })
      expect(item('two')).toHaveFocus()
      await userEvent.tab({ shift: true })
      expect(button('before')).toHaveFocus()
    })

    it.each([null, '', 'unknown'])('is the first item when the value is %j', async (initial) => {
      render(<Example initial={initial} />)
      button('before').focus()

      await userEvent.tab()
      expect(item('one')).toHaveFocus()
    })

    it('follows the focus inside the group and returns to the active item afterwards', async () => {
      render(<Example />)
      item('two').focus()

      await userEvent.keyboard('{ArrowRight}')
      await userEvent.tab({ shift: true })
      expect(button('before')).toHaveFocus()
      await userEvent.tab()
      expect(item('two')).toHaveFocus()
    })

    it('survives the removal of the focused item', async () => {
      const { rerender } = render(<Example />)
      item('three').focus()
      rerender(<Example values={['one', 'two']} />)
      button('before').focus()

      await userEvent.tab()
      expect(item('two')).toHaveFocus()
    })
  })

  describe('keys', () => {
    it.each([
      ['ArrowRight', 'two', 'three'],
      ['ArrowRight', 'three', 'one'],
      ['ArrowLeft', 'two', 'one'],
      ['ArrowLeft', 'one', 'three'],
      ['ArrowDown', 'two', 'three'],
      ['ArrowUp', 'two', 'one'],
      ['Home', 'three', 'one'],
      ['End', 'one', 'three'],
      ['PageUp', 'three', 'one'],
      ['PageDown', 'one', 'three'],
    ])('%s moves the focus from %s to %s without changing the value', async (key, from, to) => {
      const onValueChange = vi.fn()
      render(<Example onValueChange={onValueChange} />)
      item(from).focus()

      await userEvent.keyboard(`{${key}}`)

      expect(item(to)).toHaveFocus()
      expect(onValueChange).not.toHaveBeenCalled()
    })

    it.each([' ', '{Enter}'])('%j activates the focused item', async (key) => {
      const onValueChange = vi.fn()
      render(<Example onValueChange={onValueChange} />)
      item('three').focus()

      await userEvent.keyboard(key)

      expect(onValueChange).toHaveBeenCalledExactlyOnceWith('three')
      expect(item('three')).toBeChecked()
    })

    it('keeps the arrow keys from window, with a modifier too, and lets other keys through', async () => {
      const onWindowKey = vi.fn((event: KeyboardEvent) => event.key)
      window.addEventListener('keydown', onWindowKey)
      render(<Example />)
      item('two').focus()

      await userEvent.keyboard('{ArrowRight}{ArrowUp}{Shift>}{ArrowLeft}{/Shift}v')
      window.removeEventListener('keydown', onWindowKey)

      expect(onWindowKey.mock.results.map((r) => r.value as string)).toEqual(['Shift', 'v'])
      expect(item('two')).toHaveFocus()
    })
  })

  it.each([
    ['one', 1],
    [null, 0],
    ['unknown', 0],
  ])('shows a marker only for a known value (%j)', (initial, count) => {
    const { container } = render(<Example initial={initial} />)
    expect(container.querySelectorAll('[data-slot="toggle-group-marker"]')).toHaveLength(count)
  })

  it('does not deselect the active item on a click', async () => {
    const onValueChange = vi.fn()
    render(<Example onValueChange={onValueChange} />)

    await userEvent.click(item('two'))

    expect(onValueChange).not.toHaveBeenCalled()
    expect(item('two')).toBeChecked()
  })
})
