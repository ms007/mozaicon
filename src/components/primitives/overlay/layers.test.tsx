import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createStore, Provider } from 'jotai'
import { type PropsWithChildren, type ReactNode, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { describe, expect, it } from 'vitest'

import { useDismiss } from '@/components/primitives/overlay/useDismiss'
import { createCanvasBindings } from '@/features/canvas/bindings'
import { activeToolAtom, switchTool } from '@/features/canvas/input/activeTool'
import { buildBindings, type ShortcutBinding } from '@/features/shortcuts/registry'
import { useGlobalShortcuts } from '@/features/shortcuts/useGlobalShortcuts'
import { createToolbarBindings } from '@/features/toolbar/bindings'

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '../AlertDialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '../Tooltip'

function Overlay({ name, escape }: { name: string; escape?: boolean }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useDismiss(
    open,
    () => {
      // As in the browser, the layer is gone before the next window listener runs.
      flushSync(() => {
        setOpen(false)
      })
    },
    ref,
    { escape, outsidePress: false },
  )
  return (
    <>
      <button
        onClick={() => {
          setOpen(true)
        }}
      >
        Open {name}
      </button>
      {open && (
        <div ref={ref} role="dialog" aria-label={name}>
          <button>Inside {name}</button>
        </div>
      )}
    </>
  )
}

function ConfirmDelete() {
  const [open, setOpen] = useState(true)
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent>
        <AlertDialogTitle>Delete?</AlertDialogTitle>
        <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function Router({ bindings, children }: PropsWithChildren<{ bindings: ShortcutBinding[] }>) {
  useGlobalShortcuts(bindings)
  return children
}

// The rect tool is active, so an Escape that reaches the ladder switches to Select.
function setup(children: ReactNode) {
  const store = createStore()
  switchTool(store, 'rect')
  const tree = (bindings: ShortcutBinding[]) => (
    <Provider store={store}>
      <Router bindings={bindings}>{children}</Router>
    </Provider>
  )
  const makeBindings = () =>
    buildBindings([...createCanvasBindings(store), ...createToolbarBindings(store)])
  const { rerender } = render(tree(makeBindings()))
  return {
    user: userEvent.setup(),
    activeTool: () => store.get(activeToolAtom),
    reattachRouter: () => {
      rerender(tree(makeBindings()))
    },
  }
}

const openOverlay = (name: string) => screen.getByRole('button', { name: `Open ${name}` })
const overlay = (name: string) => screen.queryByRole('dialog', { name })

describe('Escape with an open beui overlay', () => {
  it('closes the overlay without running the ladder, then runs it again', async () => {
    const { user, activeTool } = setup(<Overlay name="Menu" />)
    await user.click(openOverlay('Menu'))

    await user.keyboard('{Escape}')
    expect(overlay('Menu')).not.toBeInTheDocument()
    expect(activeTool()).toBe('rect')

    await user.keyboard('{Escape}')
    expect(activeTool()).toBe('select')
  })

  it('skips the ladder when the router listens after the overlay', async () => {
    const { user, activeTool, reattachRouter } = setup(<Overlay name="Menu" />)
    await user.click(openOverlay('Menu'))
    reattachRouter()

    await user.keyboard('{Escape}')

    expect(overlay('Menu')).not.toBeInTheDocument()
    expect(activeTool()).toBe('rect')
  })

  it('closes two overlays one by one, innermost first', async () => {
    const { user, activeTool } = setup(
      <>
        <Overlay name="Inner" />
        <Overlay name="Outer" />
      </>,
    )
    await user.click(openOverlay('Outer'))
    await user.click(openOverlay('Inner'))

    await user.keyboard('{Escape}')
    expect(overlay('Inner')).not.toBeInTheDocument()
    expect(overlay('Outer')).toBeInTheDocument()
    expect(activeTool()).toBe('rect')

    await user.keyboard('{Escape}')
    expect(overlay('Outer')).not.toBeInTheDocument()
    expect(activeTool()).toBe('rect')

    await user.keyboard('{Escape}')
    expect(activeTool()).toBe('select')
  })

  it('runs the ladder when the open overlay ignores Escape', async () => {
    const { user, activeTool } = setup(<Overlay name="Hint" escape={false} />)
    await user.click(openOverlay('Hint'))

    await user.keyboard('{Escape}')

    expect(overlay('Hint')).toBeInTheDocument()
    expect(activeTool()).toBe('select')
  })
})

describe('other keys with an open beui overlay', () => {
  it('leaves a key pressed inside an overlay without a focus trap to the bindings', async () => {
    const { user, activeTool } = setup(<Overlay name="Menu" />)
    await user.click(openOverlay('Menu'))
    screen.getByRole('button', { name: 'Inside Menu' }).focus()

    await user.keyboard('v')

    expect(overlay('Menu')).toBeInTheDocument()
    expect(activeTool()).toBe('select')
  })

  it('keeps every key while an alert dialog is open, wherever the focus is', async () => {
    const { user, activeTool } = setup(<ConfirmDelete />)
    await screen.findByRole('alertdialog')
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()

    await user.keyboard('v')

    expect(activeTool()).toBe('rect')
  })

  it('leaves a key pressed on the trigger of an open tooltip to the bindings', async () => {
    const { user, activeTool } = setup(
      <Tooltip>
        <TooltipTrigger>Undo</TooltipTrigger>
        <TooltipContent>Undo the last step</TooltipContent>
      </Tooltip>,
    )
    await user.tab()
    await screen.findByRole('tooltip')

    await user.keyboard('v')

    expect(activeTool()).toBe('select')
  })
})

describe('Escape with an open alert dialog', () => {
  it('closes the dialog without running the ladder, then runs it again', async () => {
    const { user, activeTool } = setup(<ConfirmDelete />)

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(activeTool()).toBe('rect')

    await user.keyboard('{Escape}')
    expect(activeTool()).toBe('select')
  })
})

describe('Escape with an open tooltip', () => {
  const tooltip = (
    <Tooltip defaultOpen>
      <TooltipTrigger>Undo</TooltipTrigger>
      <TooltipContent>Undo the last step</TooltipContent>
    </Tooltip>
  )
  const expectTooltipClosed = () =>
    waitFor(() => {
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    })

  it('closes the tooltip and runs the ladder', async () => {
    const { user, activeTool } = setup(tooltip)
    await screen.findByRole('tooltip')

    await user.keyboard('{Escape}')

    await expectTooltipClosed()
    expect(activeTool()).toBe('select')
  })

  it('closes a tooltip that opened after the router and runs the ladder', async () => {
    const { user, activeTool } = setup(
      <Tooltip>
        <TooltipTrigger>Undo</TooltipTrigger>
        <TooltipContent>Undo the last step</TooltipContent>
      </Tooltip>,
    )
    await user.tab()
    await screen.findByRole('tooltip')

    await user.keyboard('{Escape}')

    await expectTooltipClosed()
    expect(activeTool()).toBe('select')
  })

  it('closes only the tooltip when it lies above another overlay', async () => {
    const { user, activeTool } = setup(
      <>
        <Overlay name="Menu" />
        {tooltip}
      </>,
    )
    await user.click(openOverlay('Menu'))
    await user.hover(screen.getByRole('button', { name: 'Undo' }))
    await screen.findByRole('tooltip')

    await user.keyboard('{Escape}')
    await expectTooltipClosed()
    expect(overlay('Menu')).toBeInTheDocument()
    expect(activeTool()).toBe('rect')

    await user.keyboard('{Escape}')
    expect(overlay('Menu')).not.toBeInTheDocument()
    expect(activeTool()).toBe('rect')
  })
})
