import {
  Binoculars,
  Coins,
  Compass,
  Cpu,
  Crown,
  DraftingCompass,
  Dna,
  Microscope,
  Scale,
  ScrollText,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'
import type { AgentId } from '@/lib/types'

export const AGENT_ICONS: Record<AgentId, LucideIcon> = {
  commander: Crown,
  scout: Binoculars,
  analyst: Microscope,
  strategist: Compass,
  skeptic: ShieldAlert,
  cto: Cpu,
  cfo: Coins,
  moderator: Scale,
  synthesizer: ScrollText,
  evolver: Dna,
  architect: DraftingCompass,
}
