import { useStore } from 'jotai'
import { useMemo } from 'react'

import { Island } from '@/components/Island'
import { TooltipProvider } from '@/components/primitives/Tooltip'
import { TopBar } from '@/components/TopBar'
import { Artboard } from '@/features/canvas/Artboard'
import { createCanvasBindings } from '@/features/canvas/bindings'
import { CanvasSettingsBar } from '@/features/canvas/CanvasSettingsBar'
import { createExportBindings } from '@/features/export/bindings'
import { createHistoryBindings } from '@/features/history/bindings'
import { IconsPanel } from '@/features/icons/IconsPanel'
import { createIslandBindings } from '@/features/islands/bindings'
import { createLayerBindings } from '@/features/layers/bindings'
import { LayersPanel } from '@/features/layers/LayersPanel'
import { PropertiesPanel } from '@/features/properties/PropertiesPanel'
import { buildBindings } from '@/features/shortcuts/registry'
import { useGlobalShortcuts } from '@/features/shortcuts/useGlobalShortcuts'
import { createToolbarBindings } from '@/features/toolbar/bindings'
import { Toolbar } from '@/features/toolbar/Toolbar'

export default function App() {
  const store = useStore()
  const bindings = useMemo(
    () =>
      buildBindings([
        ...createCanvasBindings(store),
        ...createToolbarBindings(store),
        ...createHistoryBindings(store),
        ...createLayerBindings(store),
        ...createExportBindings(store),
        ...createIslandBindings(store),
      ]),
    [store],
  )
  useGlobalShortcuts(bindings)

  return (
    <TooltipProvider>
      <div className="bg-muted dark:bg-background relative h-svh overflow-hidden">
        <TopBar />
        <Island id="left" label="Left panel" title="Project">
          <IconsPanel />
          <LayersPanel />
        </Island>
        <main className="absolute inset-0 flex items-center justify-center">
          <CanvasSettingsBar />
          <Toolbar />
          <Artboard />
        </main>
        <PropertiesPanel />
      </div>
    </TooltipProvider>
  )
}
