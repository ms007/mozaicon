import { useCallback, useLayoutEffect, useRef, useState } from 'react'

import { INPUT_SURFACE_CLASSES } from '@/components/primitives/Input'
import { cn } from '@/lib/utils'

interface EditableLabelProps {
  name: string
  onRename: (next: string) => void
  /** Mirrors the internal edit state so the owning row can drive its own
   *  affordances (data-editing, hiding trailing actions, click guards). */
  onEditingChange?: (editing: boolean) => void
  /** Extra classes for the visible label text (e.g. dimming when hidden). */
  className?: string
}

export function EditableLabel({ name, onRename, onEditingChange, className }: EditableLabelProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(name)
  const inputRef = useRef<HTMLInputElement>(null)

  useLayoutEffect(() => {
    if (editing) {
      const el = inputRef.current
      if (el) {
        // Drop any prior document selection (e.g. the span word-select from
        // the dblclick that opened rename mode) so Chrome doesn't animate
        // from it into the input's full-text selection.
        window.getSelection()?.removeAllRanges()
        el.focus({ preventScroll: true })
        el.setSelectionRange(0, el.value.length)
      }
    }
  }, [editing])

  const enterEditMode = useCallback(() => {
    setDraft(name)
    setEditing(true)
    onEditingChange?.(true)
  }, [name, onEditingChange])

  const commit = useCallback(() => {
    const trimmed = draft.trim()
    setEditing(false)
    onEditingChange?.(false)
    if (trimmed && trimmed !== name) {
      onRename(trimmed)
    }
  }, [draft, name, onRename, onEditingChange])

  const cancel = useCallback(() => {
    setEditing(false)
    onEditingChange?.(false)
    setDraft(name)
  }, [name, onEditingChange])

  return (
    <span className="relative flex h-8 min-w-0 flex-1 items-center">
      {/* The owning row handles selection + keyboard; this span is a passive
          label whose only mouse affordances exist to suppress Chrome's native
          word-select on dblclick (which would leak a document selection into
          the rename input animation). */}
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
      <span
        onMouseDown={(e) => {
          if (e.detail >= 2) e.preventDefault()
        }}
        onDoubleClick={enterEditMode}
        className={cn(
          // The transparent border and the padding match the field, so the name
          // stays in place when editing starts.
          'block min-w-0 flex-1 truncate border border-transparent px-2.5 pt-0.5 text-sm',
          editing && 'invisible',
          className,
        )}
      >
        {name}
      </span>
      {editing && (
        <input
          ref={inputRef}
          type="text"
          data-slot="rename-field"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.stopPropagation()
              commit()
            } else if (e.key === 'Escape') {
              e.stopPropagation()
              cancel()
            }
          }}
          onBlur={commit}
          className={cn(
            INPUT_SURFACE_CLASSES,
            'text-foreground absolute inset-0 block w-full pt-0.5 text-sm',
          )}
        />
      )}
    </span>
  )
}
