import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'

import { ThemeSwitch } from '@/components/ThemeSwitch'
import { canUndoAtom } from '@/store/atoms/history'
import { activeIconAtom } from '@/store/atoms/project'
import { themeAtom } from '@/store/atoms/theme'
import { renderArtboard } from '@/test/artboard'
import { makeIcon, makeRect } from '@/test/fixtures/shapes'
import { renderWithStore } from '@/test/renderWithStore'
import { seedSelection } from '@/test/seedSelection'

describe('ThemeSwitch', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('is named and starts on System', () => {
    renderWithStore(<ThemeSwitch />)

    expect(screen.getByRole('group', { name: 'Theme' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'System' })).toBeChecked()
  })

  it('changes the theme on click', async () => {
    const { store } = renderWithStore(<ThemeSwitch />)
    await userEvent.click(screen.getByRole('radio', { name: 'Dark' }))

    expect(store.get(themeAtom)).toBe('dark')
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeChecked()
  })

  it('changes the theme from the keyboard', async () => {
    const { store } = renderWithStore(<ThemeSwitch />)
    await userEvent.tab()
    await userEvent.keyboard('{ArrowLeft}{Enter}')

    expect(store.get(themeAtom)).toBe('dark')
  })

  it('does not nudge the selected shape with its arrow keys', async () => {
    const { store } = renderArtboard(
      (s) => {
        s.set(activeIconAtom, makeIcon([makeRect({ id: 'a', x: 4, y: 4 })]))
        seedSelection(s, ['a'])
      },
      <ThemeSwitch />,
    )
    screen.getByRole('radio', { name: 'System' }).focus()
    await userEvent.keyboard('{ArrowLeft}')

    expect(store.get(activeIconAtom).shapes[0]).toMatchObject({ x: 4, y: 4 })
    expect(store.get(canUndoAtom)).toBe(false)
  })
})
