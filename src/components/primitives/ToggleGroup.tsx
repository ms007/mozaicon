// Our own component, because beui has no toggle group. Roles, `data-state` and keys match
// the Radix group it replaced: the arrows only move the focus, Space or Enter activates.

import { type ComponentProps, createContext, type KeyboardEvent, useContext, useState } from 'react'

import { cn } from '@/lib/utils'

type ToggleGroupContextValue = {
  value: string | null
  tabStop: string | undefined
  select: (value: string) => void
  onItemFocus: (value: string) => void
}

// The marker moves by the item width plus this gap.
const GAP = '0.125rem'

const ToggleGroupContext = createContext<ToggleGroupContextValue | null>(null)

function targetIndex(key: string, index: number, count: number): number | null {
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (index - 1 + count) % count
  if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % count
  if (key === 'Home' || key === 'PageUp') return 0
  if (key === 'End' || key === 'PageDown') return count - 1
  return null
}

function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
  // The Keyboard Router would nudge the selected shapes.
  if (event.key.startsWith('Arrow')) event.stopPropagation()
  if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return

  const group = event.currentTarget.closest('[role="group"]')
  const items = [...(group?.querySelectorAll<HTMLButtonElement>('[role="radio"]') ?? [])]
  const target = targetIndex(event.key, items.indexOf(event.currentTarget), items.length)
  if (target === null) return
  event.preventDefault()
  items[target].focus()
}

export type ToggleGroupProps = Omit<
  ComponentProps<'div'>,
  'role' | 'style' | 'defaultValue' | 'onBlur'
> & {
  /** The values of all items, in the order they are rendered. */
  values: readonly string[]
  /** The active value. No item is active when it is null or not in `values`. */
  value: string | null
  /** Runs when another item is activated, never for the active one. */
  onValueChange: (value: string) => void
  markerClassName?: string
}

export function ToggleGroup({
  values,
  value,
  onValueChange,
  markerClassName,
  className,
  children,
  ...props
}: ToggleGroupProps) {
  const [focused, setFocused] = useState<string | null>(null)
  const tabStop = [focused, value].find((v) => v !== null && values.includes(v)) ?? values[0]
  const activeIndex = value === null ? -1 : values.indexOf(value)

  return (
    <ToggleGroupContext
      value={{
        value,
        tabStop,
        select: (next) => {
          if (next !== value) onValueChange(next)
        },
        onItemFocus: setFocused,
      }}
    >
      <div
        {...props}
        role="group"
        data-slot="toggle-group"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null)
        }}
        className={cn('relative grid grid-rows-1 rounded-full', className)}
        style={{
          gap: GAP,
          gridTemplateColumns: `repeat(${String(values.length)}, minmax(0, 1fr))`,
        }}
      >
        {activeIndex >= 0 && (
          // Absolute, but placed in the first grid cell, so 100% is the width of one item.
          <span
            aria-hidden
            data-slot="toggle-group-marker"
            className={cn(
              'pointer-events-none absolute inset-0 col-start-1 col-end-2 row-start-1 row-end-2 rounded-full',
              'transition-[translate] duration-200 ease-out',
              markerClassName,
            )}
            style={{ translate: `calc(${String(activeIndex)} * (100% + ${GAP}))` }}
          />
        )}
        {children}
      </div>
    </ToggleGroupContext>
  )
}

export type ToggleGroupItemProps = Omit<
  ComponentProps<'button'>,
  'type' | 'role' | 'tabIndex' | 'value' | 'onFocus' | 'onKeyDown' | 'disabled'
> & { value: string }

export function ToggleGroupItem({ value, className, onClick, ...props }: ToggleGroupItemProps) {
  const group = useContext(ToggleGroupContext)
  if (!group) throw new Error('ToggleGroupItem must be used within <ToggleGroup>')
  const active = group.value === value

  return (
    <button
      {...props}
      type="button"
      role="radio"
      aria-checked={active}
      data-state={active ? 'on' : 'off'}
      data-slot="toggle-group-item"
      tabIndex={group.tabStop === value ? 0 : -1}
      onKeyDown={handleKeyDown}
      onFocus={() => {
        group.onItemFocus(value)
      }}
      onClick={(event) => {
        onClick?.(event)
        group.select(value)
      }}
      className={cn(
        'relative inline-flex min-w-0 cursor-pointer items-center justify-center gap-1 rounded-full whitespace-nowrap',
        'focus-visible:ring-ring transition-colors outline-none focus-visible:ring-2',
        "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
    />
  )
}
