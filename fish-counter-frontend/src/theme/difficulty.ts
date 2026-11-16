import { Anchor, Fish, Flame, Skull, type LucideIcon } from 'lucide-react'
import type { Difficulty } from '../types'

export interface DifficultyTheme {
  title: string
  tagline: string
  description: string
  icon: LucideIcon

  image: string

  accent: string

  badge: string

  ring: string
}

export const DIFFICULTY_THEME: Record<Difficulty, DifficultyTheme> = {
  EASY: {
    title: 'Shallow Reef',
    tagline: 'Count the fish',
    description: 'Calm, bright water. How many fish are swimming around?',
    icon: Fish,
    image: '/images/diff-easy.jpg',
    accent: 'text-turquoise',
    badge: 'bg-turquoise/20 text-turquoise',
    ring: 'hover:border-turquoise/50',
  },
  MEDIUM: {
    title: 'Sunken Cove',
    tagline: 'Fish plus chests',
    description: 'Treasure chests join the scene. Add the fish and the chests together.',
    icon: Anchor,
    image: '/images/diff-medium.jpg',
    accent: 'text-gold',
    badge: 'bg-gold/20 text-gold',
    ring: 'hover:border-gold/50',
  },
  HARD: {
    title: 'Dark Trench',
    tagline: 'The difference',
    description: 'Visibility drops. Work out the difference between fish and chests.',
    icon: Flame,
    image: '/images/diff-hard.jpg',
    accent: 'text-coral',
    badge: 'bg-coral/20 text-coral',
    ring: 'hover:border-coral/50',
  },
  HARDEST: {
    title: 'Abyss',
    tagline: 'The product',
    description: 'Only for the bold. Multiply the fish by the chests - and be quick.',
    icon: Skull,
    image: '/images/diff-hardest.jpg',
    accent: 'text-fuchsia-300',
    badge: 'bg-fuchsia-400/20 text-fuchsia-300',
    ring: 'hover:border-fuchsia-300/50',
  },
}
