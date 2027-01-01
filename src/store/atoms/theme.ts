import { atomWithStorage, createJSONStorage, unstable_withStorageValidator } from 'jotai/utils'

import { type Theme, themeSchema } from '@/types/theme'

// The inline script in index.html reads the same key before the first paint.
export const THEME_STORAGE_KEY = 'mozaicon:theme'

const isTheme = (value: unknown): value is Theme => themeSchema.safeParse(value).success

export const themeAtom = atomWithStorage<Theme>(
  THEME_STORAGE_KEY,
  'system',
  unstable_withStorageValidator(isTheme)(createJSONStorage()),
)
