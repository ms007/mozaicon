import { atom } from 'jotai'

import type { ToolView } from '@/store/atoms/gestures/activeGesture'

import { activeToolDescriptor, canvasHoverAtom } from './activeTool'
import { toolStateAtom } from './applyTransition'

export const toolViewAtom = atom<ToolView>((get) => {
  const descriptor = activeToolDescriptor(get)
  const gesture = descriptor
    ? descriptor.tool.gesture(get(toolStateAtom(descriptor.tool)), get)
    : null
  return { gesture, hover: get(canvasHoverAtom) }
})
toolViewAtom.debugLabel = 'toolViewAtom'
