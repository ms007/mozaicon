import { useAtom } from 'jotai'

import { Segmented, type SegmentedOption } from '@/components/Segmented'
import { themeAtom } from '@/store/atoms/theme'
import type { Theme } from '@/types/theme'

const OPTIONS: SegmentedOption<Theme>[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

export function ThemeSwitch() {
  const [theme, setTheme] = useAtom(themeAtom)

  return (
    <Segmented
      aria-label="Theme"
      options={OPTIONS}
      value={theme}
      onChange={setTheme}
      className="w-48"
    />
  )
}
