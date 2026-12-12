import '@testing-library/jest-dom/vitest'

import { toolViewAtom } from '@/features/canvas/input/toolView'
import { registerToolView } from '@/store/atoms/gestures/activeGesture'

registerToolView(toolViewAtom)
