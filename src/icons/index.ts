import { Chevron } from './Chevron'
import { CornerBottomLeft } from './CornerBottomLeft'
import { CornerBottomRight } from './CornerBottomRight'
import { CornersAll } from './CornersAll'
import { CornerTopLeft } from './CornerTopLeft'
import { CornerTopRight } from './CornerTopRight'
import { DesignGrid } from './DesignGrid'
import { Download } from './Download'
import { Draw } from './Draw'
import { Ellipse } from './Ellipse'
import { Erase } from './Erase'
import { ExpandPanel } from './ExpandPanel'
import { Eye } from './Eye'
import { EyeOff } from './EyeOff'
import { Fill } from './Fill'
import { IconSet } from './IconSet'
import { Layers } from './Layers'
import { Line } from './Line'
import { Moon } from './Moon'
import { Pointer } from './Pointer'
import { Position } from './Position'
import { Rect } from './Rect'
import { Redo } from './Redo'
import { ShrinkPanel } from './ShrinkPanel'
import { Size } from './Size'
import { SnapGrid } from './SnapGrid'
import { StrokeWidth } from './StrokeWidth'
import { Sun } from './Sun'
import { Undo } from './Undo'

export {
  Chevron,
  CornerBottomLeft,
  CornerBottomRight,
  CornersAll,
  CornerTopLeft,
  CornerTopRight,
  DesignGrid,
  Download,
  Draw,
  Ellipse,
  Erase,
  ExpandPanel,
  Eye,
  EyeOff,
  Fill,
  IconSet,
  Layers,
  Line,
  Moon,
  Pointer,
  Position,
  Rect,
  Redo,
  ShrinkPanel,
  Size,
  SnapGrid,
  StrokeWidth,
  Sun,
  Undo,
}
export { Icon } from './Icon'

export const toolIcons = [
  { name: 'Draw', component: Draw },
  { name: 'Erase', component: Erase },
  { name: 'Line', component: Line },
  { name: 'Rect', component: Rect },
  { name: 'Ellipse', component: Ellipse },
  { name: 'Fill', component: Fill },
] as const

export const headerIcons = [
  { name: 'Undo', component: Undo },
  { name: 'Redo', component: Redo },
  { name: 'Sun', component: Sun },
  { name: 'Moon', component: Moon },
] as const

export const utilityIcons = [
  { name: 'Eye', component: Eye },
  { name: 'EyeOff', component: EyeOff },
  { name: 'SnapGrid', component: SnapGrid },
  { name: 'DesignGrid', component: DesignGrid },
] as const

export const cornerIcons = [
  { name: 'CornersAll', component: CornersAll },
  { name: 'CornerTopLeft', component: CornerTopLeft },
  { name: 'CornerTopRight', component: CornerTopRight },
  { name: 'CornerBottomRight', component: CornerBottomRight },
  { name: 'CornerBottomLeft', component: CornerBottomLeft },
] as const

export const panelIcons = [
  { name: 'IconSet', component: IconSet },
  { name: 'Layers', component: Layers },
  { name: 'Position', component: Position },
  { name: 'Size', component: Size },
  { name: 'StrokeWidth', component: StrokeWidth },
  { name: 'Download', component: Download },
  { name: 'Chevron', component: Chevron },
  { name: 'ShrinkPanel', component: ShrinkPanel },
  { name: 'ExpandPanel', component: ExpandPanel },
] as const
