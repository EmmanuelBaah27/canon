import { CentralIcon, type CentralIconProps } from '@central-icons-react/all'

type IconProps = Omit<CentralIconProps, 'name' | 'fill' | 'join' | 'radius' | 'stroke'>

function icon(name: CentralIconProps['name']) {
  return function CanonIcon(props: IconProps) {
    return <CentralIcon name={name} fill="outlined" join="round" radius="2" stroke="1.5" size={16} {...props} data-canon-icon={name} />
  }
}

export const HouseIcon = icon('IconHome')
export const Redo2Icon = icon('IconArrowRedoDown')
export const Undo2Icon = icon('IconArrowUndoUp')
export const LayersIcon = icon('IconLayersThree')
export const PanelLeftCloseIcon = icon('IconSidebarHiddenLeftWide')
export const PanelRightCloseIcon = icon('IconSidebarHiddenRightWide')
export const SlidersHorizontalIcon = icon('IconSettingsSliderHor')
export const MoonIcon = icon('IconMoon')
export const SunIcon = icon('IconSun')
export const CheckIcon = icon('IconCheckmark1')
export const ChevronRightIcon = icon('IconChevronRightSmall')
export const ChevronLeftIcon = icon('IconChevronLeftSmall')
export const ChevronDownIcon = icon('IconChevronDownSmall')
export const CodeXmlIcon = icon('IconCodeBrackets')
export const PlayIcon = icon('IconPlay')
export const EllipsisIcon = icon('IconCircleDotsCenter1')
export const Trash2Icon = icon('IconTrashCanSimple')
export const AlertCircleIcon = icon('IconCircleInfo')
export const ClipboardIcon = icon('IconClipboard')
export const XIcon = icon('IconCrossMedium')
export const SearchIcon = icon('IconMagnifyingGlass')
export const ArrowRightIcon = icon('IconArrowRight')
