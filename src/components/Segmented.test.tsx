import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Segmented, type SegmentedOption } from '@/components/Segmented'

const UNIT_OPTIONS: SegmentedOption[] = [
  { value: 'px', label: 'px' },
  { value: '%', label: '%' },
  { value: 'em', label: 'em' },
]

const noop = () => undefined

describe('Segmented', () => {
  it('fires onChange with the segment value when a segment is clicked', async () => {
    const onChange = vi.fn()
    render(<Segmented options={UNIT_OPTIONS} value="px" onChange={onChange} />)

    await userEvent.click(screen.getByText('%'))

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange).toHaveBeenCalledWith('%')
  })

  it('does not deselect when the active segment is re-clicked', async () => {
    const onChange = vi.fn()
    render(<Segmented options={UNIT_OPTIONS} value="px" onChange={onChange} />)

    await userEvent.click(screen.getByText('px'))

    expect(onChange).not.toHaveBeenCalled()
  })

  it('checks no segment when `value` is not in options', () => {
    render(<Segmented options={UNIT_OPTIONS} value="rem" onChange={noop} />)
    for (const segment of screen.getAllByRole('radio')) expect(segment).not.toBeChecked()
  })

  it('selects the next segment via keyboard arrow navigation', async () => {
    const onChange = vi.fn()
    render(<Segmented options={UNIT_OPTIONS} value="px" onChange={onChange} />)

    // Roving focus: the active item is the tab-stop. Focus it, arrow-right
    // moves focus, Space activates the newly focused item.
    const active = screen.getByText('px').closest('button')
    if (!active) throw new Error('Active segment button not found')
    active.focus()

    await userEvent.keyboard('{ArrowRight}')
    await userEvent.keyboard(' ')

    expect(onChange).toHaveBeenCalledWith('%')
  })

  it('keeps its arrow keys from the listeners on window', async () => {
    const onWindowKey = vi.fn()
    window.addEventListener('keydown', onWindowKey)
    render(<Segmented options={UNIT_OPTIONS} value="px" onChange={noop} />)
    screen.getByRole('radio', { name: 'px' }).focus()

    await userEvent.keyboard('{ArrowRight}')
    expect(onWindowKey).not.toHaveBeenCalled()

    await userEvent.keyboard('v')
    expect(onWindowKey).toHaveBeenCalledTimes(1)
    window.removeEventListener('keydown', onWindowKey)
  })
})
