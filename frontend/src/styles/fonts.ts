import type { FontPairing } from '../types/studio';

export interface FontPairingSpec {
  id: FontPairing;
  label: string;
  description: string;
  headlineFamily: string;
  headlineWeight: number;
  bodyFamily: string;
  bodyWeight: number;
}

export const FONT_PAIRINGS: Record<FontPairing, FontPairingSpec> = {
  modern_tech: {
    id: 'modern_tech',
    label: 'Modern Tech',
    description: 'Plus Jakarta Sans — Fintech, SaaS, Global Apps',
    headlineFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
    headlineWeight: 800,
    bodyFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
    bodyWeight: 500,
  },
  editorial_bold: {
    id: 'editorial_bold',
    label: 'Editorial Bold',
    description: 'Space Grotesk + Inter — Dev tools, AI, Productivity',
    headlineFamily: '"Space Grotesk", "Inter", sans-serif',
    headlineWeight: 700,
    bodyFamily: '"Inter", sans-serif',
    bodyWeight: 500,
  },
  consumer_clean: {
    id: 'consumer_clean',
    label: 'Consumer Friendly',
    description: 'Outfit + Plus Jakarta Sans — Social, Messaging, Retail',
    headlineFamily: '"Outfit", "Inter", sans-serif',
    headlineWeight: 700,
    bodyFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
    bodyWeight: 500,
  },
  expressive: {
    id: 'expressive',
    label: 'Expressive Display',
    description: 'Bricolage Grotesque + DM Sans — Creative, Lifestyle',
    headlineFamily: '"Bricolage Grotesque", "Inter", sans-serif',
    headlineWeight: 800,
    bodyFamily: '"DM Sans", "Inter", sans-serif',
    bodyWeight: 500,
  },
  luxury_serif: {
    id: 'luxury_serif',
    label: 'Minimal Serif',
    description: 'Playfair Display + Plus Jakarta — Wellness, Fashion',
    headlineFamily: '"Playfair Display", Georgia, serif',
    headlineWeight: 700,
    bodyFamily: '"Plus Jakarta Sans", "Inter", sans-serif',
    bodyWeight: 500,
  },
};
