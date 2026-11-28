import type { AppIconId } from '@app/modules/define-module'
import {
  CommandIcon,
  FileTextIcon,
  FolderIcon,
  HomeIcon,
  LayersIcon,
  type LucideIcon,
  SettingsIcon,
  ShieldIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TerminalIcon,
} from 'lucide-react'

const iconMap: Record<AppIconId, LucideIcon> = {
  home: HomeIcon,
  settings: SettingsIcon,
  layers: LayersIcon,
  sparkles: SparklesIcon,
  folder: FolderIcon,
  terminal: TerminalIcon,
  'file-text': FileTextIcon,
  shield: ShieldIcon,
  sliders: SlidersHorizontalIcon,
  command: CommandIcon,
}

export function AppIcon({
  id,
  className,
}: {
  readonly id: AppIconId
  readonly className?: string
}) {
  const Icon = iconMap[id] ?? HomeIcon
  return <Icon className={className} aria-hidden="true" />
}
