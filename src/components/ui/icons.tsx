import type { ComponentProps, NamedExoticComponent } from 'react'
import { IconComponents } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconComponents'
import { IconFloppyDisk1 } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconFloppyDisk1'
import { IconLayoutGrid2 } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconLayoutGrid2'
import { IconArrowRedoDown } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconArrowRedoDown'
import { IconArrowUndoUp } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconArrowUndoUp'
import { IconLayersThree } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconLayersThree'
import { IconSidebarHiddenLeftWide } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconSidebarHiddenLeftWide'
import { IconSidebarHiddenRightWide } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconSidebarHiddenRightWide'
import { IconSettingsSliderHor } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconSettingsSliderHor'
import { IconMoon } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconMoon'
import { IconSun } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconSun'
import { IconCheckmark1 } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCheckmark1'
import { IconCheckmark1Small } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCheckmark1Small'
import { IconChevronRightSmall } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconChevronRightSmall'
import { IconChevronLeftSmall } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconChevronLeftSmall'
import { IconChevronDownSmall } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconChevronDownSmall'
import { IconCodeBrackets } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCodeBrackets'
import { IconPlay } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconPlay'
import { IconDotGrid1x3HorizontalTight } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconDotGrid1x3HorizontalTight'
import { IconTrashCanSimple } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconTrashCanSimple'
import { IconCircleInfo } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCircleInfo'
import { IconClipboard } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconClipboard'
import { IconCrossMedium } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconCrossMedium'
import { IconMagnifyingGlass } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconMagnifyingGlass'
import { IconArrowRight } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconArrowRight'
import { IconPlusSmall } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconPlusSmall'
import { IconMinusSmall } from '@central-icons-react/round-outlined-radius-2-stroke-1.5/IconMinusSmall'

import { cn } from '@/lib/utils'

type IconProps = ComponentProps<typeof IconLayoutGrid2>

function icon(Icon: NamedExoticComponent<IconProps>, name: string) {
  return function CanonIcon({ className, size = 20, ...props }: IconProps) {
    return <Icon size={size} className={cn(size === 20 && 'size-5', className)} {...props} data-canon-icon={name} />
  }
}

export const LabGridIcon = icon(IconLayoutGrid2, 'IconLayoutGrid2')
export const ComponentsIcon = icon(IconComponents, 'IconComponents')
export const Redo2Icon = icon(IconArrowRedoDown, 'IconArrowRedoDown')
export const Undo2Icon = icon(IconArrowUndoUp, 'IconArrowUndoUp')
export const LayersIcon = icon(IconLayersThree, 'IconLayersThree')
export const PanelLeftCloseIcon = icon(IconSidebarHiddenLeftWide, 'IconSidebarHiddenLeftWide')
export const PanelRightCloseIcon = icon(IconSidebarHiddenRightWide, 'IconSidebarHiddenRightWide')
export const SlidersHorizontalIcon = icon(IconSettingsSliderHor, 'IconSettingsSliderHor')
export const MoonIcon = icon(IconMoon, 'IconMoon')
export const SunIcon = icon(IconSun, 'IconSun')
export const CheckIcon = icon(IconCheckmark1, 'IconCheckmark1')
export const SmallCheckIcon = icon(IconCheckmark1Small, 'IconCheckmark1Small')
export const ChevronRightIcon = icon(IconChevronRightSmall, 'IconChevronRightSmall')
export const ChevronLeftIcon = icon(IconChevronLeftSmall, 'IconChevronLeftSmall')
export const ChevronDownIcon = icon(IconChevronDownSmall, 'IconChevronDownSmall')
export const CodeXmlIcon = icon(IconCodeBrackets, 'IconCodeBrackets')
export const PlayIcon = icon(IconPlay, 'IconPlay')
export const EllipsisIcon = icon(IconDotGrid1x3HorizontalTight, 'IconDotGrid1x3HorizontalTight')
export const Trash2Icon = icon(IconTrashCanSimple, 'IconTrashCanSimple')
export const AlertCircleIcon = icon(IconCircleInfo, 'IconCircleInfo')
export const ClipboardIcon = icon(IconClipboard, 'IconClipboard')
export const XIcon = icon(IconCrossMedium, 'IconCrossMedium')
export const SearchIcon = icon(IconMagnifyingGlass, 'IconMagnifyingGlass')
export const ArrowRightIcon = icon(IconArrowRight, 'IconArrowRight')
export const SaveIcon = icon(IconFloppyDisk1, 'IconFloppyDisk1')
export const PlusIcon = icon(IconPlusSmall, 'IconPlusSmall')
export const MinusIcon = icon(IconMinusSmall, 'IconMinusSmall')
