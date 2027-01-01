import { Badge } from '@/components/primitives/Badge'
import { ThemeSwitch } from '@/components/ThemeSwitch'
import { Wordmark } from '@/components/Wordmark'

export function TopBar() {
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-12 items-center gap-2 px-3 *:pointer-events-auto">
      <Wordmark height={20} className="text-foreground" />
      {/* Bespoke off-token gradient flourish — intentionally not a DS Badge variant. */}
      <Badge
        variant="outline"
        className="h-[18px] border-0 bg-gradient-to-r from-violet-500 to-fuchsia-500 font-semibold tracking-wide text-white uppercase shadow-[0_0_10px] shadow-fuchsia-500/50"
      >
        beta
      </Badge>
      <div className="ml-auto">
        <ThemeSwitch />
      </div>
    </header>
  )
}
