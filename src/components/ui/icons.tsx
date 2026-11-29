import type { ComponentProps, NamedExoticComponent } from 'react'
import { IconHome } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconHome'
import { IconArrowRedoDown } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconArrowRedoDown'
import { IconArrowUndoUp } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconArrowUndoUp'
import { IconLayersThree } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconLayersThree'
import { IconSidebarHiddenLeftWide } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconSidebarHiddenLeftWide'
import { IconSidebarHiddenRightWide } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconSidebarHiddenRightWide'
import { IconSettingsSliderHor } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconSettingsSliderHor'
import { IconMoon } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconMoon'
import { IconSun } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconSun'
import { IconCheckmark1 } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCheckmark1'
import { IconChevronRightSmall } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconChevronRightSmall'
import { IconChevronLeftSmall } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconChevronLeftSmall'
import { IconChevronDownSmall } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconChevronDownSmall'
import { IconCodeBrackets } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCodeBrackets'
import { IconPlay } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconPlay'
import { IconCircleDotsCenter1 } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCircleDotsCenter1'
import { IconTrashCanSimple } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconTrashCanSimple'
import { IconCircleInfo } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCircleInfo'
import { IconClipboard } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconClipboard'
import { IconCrossMedium } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCrossMedium'
import { IconMagnifyingGlass } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconMagnifyingGlass'
import { IconArrowRight } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconArrowRight'

type IconProps = ComponentProps<typeof IconHome>

function icon(Icon: NamedExoticComponent<IconProps>, name: string) {
  return function CanonIcon(props: IconProps) {
    return <Icon size={16} {...props} data-canon-icon={name} />
  }
}

export const HouseIcon = icon(IconHome, 'IconHome')
export const Redo2Icon = icon(IconArrowRedoDown, 'IconArrowRedoDown')
export const Undo2Icon = icon(IconArrowUndoUp, 'IconArrowUndoUp')
export const LayersIcon = icon(IconLayersThree, 'IconLayersThree')
export const PanelLeftCloseIcon = icon(IconSidebarHiddenLeftWide, 'IconSidebarHiddenLeftWide')
export const PanelRightCloseIcon = icon(IconSidebarHiddenRightWide, 'IconSidebarHiddenRightWide')
export const SlidersHorizontalIcon = icon(IconSettingsSliderHor, 'IconSettingsSliderHor')
export const MoonIcon = icon(IconMoon, 'IconMoon')
export const SunIcon = icon(IconSun, 'IconSun')
export const CheckIcon = icon(IconCheckmark1, 'IconCheckmark1')
export const ChevronRightIcon = icon(IconChevronRightSmall, 'IconChevronRightSmall')
export const ChevronLeftIcon = icon(IconChevronLeftSmall, 'IconChevronLeftSmall')
export const ChevronDownIcon = icon(IconChevronDownSmall, 'IconChevronDownSmall')
export const CodeXmlIcon = icon(IconCodeBrackets, 'IconCodeBrackets')
export const PlayIcon = icon(IconPlay, 'IconPlay')
export const EllipsisIcon = icon(IconCircleDotsCenter1, 'IconCircleDotsCenter1')
export const Trash2Icon = icon(IconTrashCanSimple, 'IconTrashCanSimple')
export const AlertCircleIcon = icon(IconCircleInfo, 'IconCircleInfo')
export const ClipboardIcon = icon(IconClipboard, 'IconClipboard')
export const XIcon = icon(IconCrossMedium, 'IconCrossMedium')
export const SearchIcon = icon(IconMagnifyingGlass, 'IconMagnifyingGlass')
export const ArrowRightIcon = icon(IconArrowRight, 'IconArrowRight')
