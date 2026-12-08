// PROTOTYPE for #293. Throwaway, never merge.
import { useAtomValue } from 'jotai'

import { probeLogAtom, probeMode } from './PROTOTYPE_dispatcherProbe'

export function ProbePanel() {
  const lines = useAtomValue(probeLogAtom)
  if (!probeMode) return null
  return (
    <pre
      data-testid="probe-log"
      className="pointer-events-none fixed right-2 bottom-2 z-50 max-h-[45vh] w-[46rem] overflow-auto rounded bg-black/85 p-2 font-mono text-[11px] leading-tight text-green-300"
    >
      {`PROTOTYPE #293 dispatcher probe (newest first)\n${lines.join('\n')}`}
    </pre>
  )
}
