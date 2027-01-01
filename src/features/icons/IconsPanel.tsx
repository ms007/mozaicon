import { useAtomValue, useSetAtom } from 'jotai'

import { PanelSection } from '@/components/PanelSection'
import { Button } from '@/components/primitives/Button'
import { IconSet } from '@/icons'
import { activeIconAtom, iconListAtom } from '@/store/atoms/project'
import { addIconCommand } from '@/store/commands/iconCommands'

import { IconItem } from './IconItem'

export function IconsPanel() {
  const icons = useAtomValue(iconListAtom)
  const activeName = useAtomValue(activeIconAtom).name
  const addIcon = useSetAtom(addIconCommand)

  return (
    <PanelSection
      id="icons"
      title="Icons"
      icon={<IconSet />}
      summary={<span className="truncate">{activeName}</span>}
      headerAction={
        <Button
          size="icon"
          variant="ghost"
          aria-label="Add icon"
          onClick={() => {
            addIcon()
          }}
        >
          +
        </Button>
      }
    >
      <div className="flex flex-col gap-0.5" role="listbox" aria-label="Icon list">
        {icons.map((icon) => (
          <IconItem key={icon.id} icon={icon} iconCount={icons.length} />
        ))}
      </div>
    </PanelSection>
  )
}
