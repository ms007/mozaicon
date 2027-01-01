import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  foldedSectionsAtom,
  shrunkIslandsAtom,
  toggleIslandAtom,
  toggleSectionAtom,
} from '@/store/atoms/islands'
import { renderWithStore, type TestStore } from '@/test/renderWithStore'

import { PanelSection } from './PanelSection'

beforeEach(() => {
  localStorage.clear()
})

function renderSection(seed?: (store: TestStore) => void) {
  return renderWithStore(
    <PanelSection
      id="layout"
      title="Layout"
      icon={<svg />}
      summary="9 × 7"
      headerAction={<button>Add</button>}
    >
      <input aria-label="Width" />
    </PanelSection>,
    (store) => {
      store.set(foldedSectionsAtom, [])
      store.set(shrunkIslandsAtom, [])
      seed?.(store)
    },
  )
}

const title = () => screen.getByRole('button', { name: 'Layout' })
const body = () => document.getElementById(title().getAttribute('aria-controls') ?? '')

describe('PanelSection', () => {
  it('has the title as an h2 and its content below', () => {
    renderSection()
    expect(screen.getByRole('heading', { level: 2, name: 'Layout' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Width' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument()
  })

  it('folds and opens with a click on the title', async () => {
    renderSection()
    expect(title()).toHaveAttribute('aria-expanded', 'true')

    await userEvent.click(title())
    expect(title()).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(title())
    expect(title()).toHaveAttribute('aria-expanded', 'true')
  })

  it.each(['{Enter}', ' '])('folds from the keyboard with "%s"', async (key) => {
    renderSection()
    await userEvent.tab()
    expect(title()).toHaveFocus()

    await userEvent.keyboard(key)
    expect(title()).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows the summary only while folded', async () => {
    renderSection()
    expect(screen.queryByText('9 × 7')).not.toBeInTheDocument()

    await userEvent.click(title())
    expect(screen.getByText('9 × 7')).toBeInTheDocument()
    expect(title()).toHaveAccessibleDescription('9 × 7')
  })

  it('takes the controls of a folded section out of reach', () => {
    renderSection((store) => {
      store.set(toggleSectionAtom, 'layout')
    })
    expect(body()).toHaveAttribute('inert')
    expect(screen.queryByRole('textbox', { name: 'Width' })).not.toBeInTheDocument()
  })

  it('moves the focus to the title when a focused control folds away', () => {
    const { store } = renderSection()
    screen.getByRole('textbox', { name: 'Width' }).focus()

    act(() => {
      store.set(toggleIslandAtom, 'right')
    })
    expect(title()).toHaveFocus()
  })

  describe('in the strip', () => {
    const shrink = (store: TestStore) => {
      store.set(toggleIslandAtom, 'right')
    }

    it('is folded, and its action is out of reach', () => {
      renderSection(shrink)
      expect(title()).toHaveAttribute('aria-expanded', 'false')
      expect(body()).toHaveAttribute('inert')
      expect(screen.getByText('Add').closest('[inert]')).not.toBeNull()
    })

    it('opens the island and the section and highlights it for a moment', () => {
      vi.useFakeTimers()
      try {
        const { store, container } = renderSection((s) => {
          shrink(s)
          s.set(toggleSectionAtom, 'layout')
        })
        const section = container.querySelector('section')

        fireEvent.click(title())

        expect(store.get(shrunkIslandsAtom)).toEqual([])
        expect(title()).toHaveAttribute('aria-expanded', 'true')
        expect(section).toHaveAttribute('data-highlighted')
        act(() => {
          vi.advanceTimersByTime(2000)
        })
        expect(section).not.toHaveAttribute('data-highlighted')
      } finally {
        vi.useRealTimers()
      }
    })
  })

  it('stays folded when its island comes back from the strip', () => {
    const { store } = renderSection((s) => {
      s.set(toggleSectionAtom, 'layout')
      s.set(toggleIslandAtom, 'right')
    })
    act(() => {
      store.set(toggleIslandAtom, 'right')
    })
    expect(title()).toHaveAttribute('aria-expanded', 'false')
    expect(within(title()).getByText('9 × 7')).toBeInTheDocument()
  })
})
