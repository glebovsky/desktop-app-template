import type { AppIconId, ShellIcon } from '@app/modules/define-module'
import {
  CommandIcon,
  FileTextIcon,
  FolderIcon,
  HomeIcon,
  LayersIcon,
  LayoutGridIcon,
  type LucideIcon,
  PaletteIcon,
  SettingsIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TerminalIcon,
  UsersIcon,
} from 'lucide-react'

const iconMap: Record<AppIconId, LucideIcon> = {
  home: HomeIcon,
  settings: SettingsIcon,
  palette: PaletteIcon,
  'layout-grid': LayoutGridIcon,
  layers: LayersIcon,
  sparkles: SparklesIcon,
  folder: FolderIcon,
  terminal: TerminalIcon,
  'file-text': FileTextIcon,
  shield: ShieldIcon,
  sliders: SlidersHorizontalIcon,
  command: CommandIcon,
  users: UsersIcon,
}

export function AppIcon({
  icon,
  className,
}: {
  readonly icon: ShellIcon
  readonly className?: string
}) {
  const Icon = typeof icon === 'string' ? (iconMap[icon] ?? HomeIcon) : icon
  return <Icon className={className} aria-hidden="true" />
}
