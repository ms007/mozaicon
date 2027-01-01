import { atom } from 'jotai'
import { atomWithStorage, createJSONStorage, unstable_withStorageValidator } from 'jotai/utils'
import { z } from 'zod'

import {
  ISLAND_OF_SECTION,
  type IslandId,
  islandIdSchema,
  type SectionId,
  sectionIdSchema,
} from '@/types/islands'

export const FOLDED_SECTIONS_STORAGE_KEY = 'mozaicon:folded-sections'
export const SHRUNK_ISLANDS_STORAGE_KEY = 'mozaicon:shrunk-islands'

function storedListAtom<T>(key: string, itemSchema: z.ZodType<T>) {
  const isList = (value: unknown): value is T[] => z.array(itemSchema).safeParse(value).success
  return atomWithStorage<T[]>(
    key,
    [],
    unstable_withStorageValidator(isList)(createJSONStorage()),
    // Without it the first render shows every section open, and the app folds them on load.
    { getOnInit: true },
  )
}

export const foldedSectionsAtom = storedListAtom(FOLDED_SECTIONS_STORAGE_KEY, sectionIdSchema)
export const shrunkIslandsAtom = storedListAtom(SHRUNK_ISLANDS_STORAGE_KEY, islandIdSchema)

const without = <T>(list: readonly T[], item: T) => list.filter((other) => other !== item)
const toggled = <T>(list: readonly T[], item: T) =>
  list.includes(item) ? without(list, item) : [...list, item]

export const toggleSectionAtom = atom(null, (get, set, id: SectionId) => {
  set(foldedSectionsAtom, toggled(get(foldedSectionsAtom), id))
})

export const toggleIslandAtom = atom(null, (get, set, id: IslandId) => {
  set(shrunkIslandsAtom, toggled(get(shrunkIslandsAtom), id))
})

export const toggleAllIslandsAtom = atom(null, (get, set) => {
  const all = islandIdSchema.options
  const allShrunk = all.every((id) => get(shrunkIslandsAtom).includes(id))
  set(shrunkIslandsAtom, allShrunk ? [] : [...all])
})

export const openSectionAtom = atom(null, (get, set, id: SectionId) => {
  set(shrunkIslandsAtom, without(get(shrunkIslandsAtom), ISLAND_OF_SECTION[id]))
  set(foldedSectionsAtom, without(get(foldedSectionsAtom), id))
})
