import './index.css'

import { getDefaultStore } from 'jotai'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { toolViewAtom } from '@/features/canvas/input/toolView'
import { followReducedMotion } from '@/lib/reducedMotion'
import { registerToolView } from '@/store/atoms/gestures/activeGesture'
import { followTheme } from '@/store/followTheme'

import App from './App.tsx'

registerToolView(toolViewAtom)
followReducedMotion()
followTheme(getDefaultStore())

const rootElement = document.getElementById('root')
if (!rootElement) {
  throw new Error('Root element #root not found in index.html')
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
