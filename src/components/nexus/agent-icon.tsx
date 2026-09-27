import {
  Binoculars,
  Compass,
  Crown,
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
  moderator: Scale,
  synthesizer: ScrollText,
  evolver: Dna,
}
