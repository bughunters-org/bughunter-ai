import { TestingCategory } from '@/types';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export const CATEGORY_LABELS: Record<TestingCategory, string> = {
  functional: 'Functional Testing',
  ui_visual: 'UI & Visual Testing',
  security: 'Security Testing',
  accessibility: 'Accessibility Testing',
  ai_investigation: 'AI Investigation',
};

export const SHORT_CATEGORY_LABELS: Record<TestingCategory, string> = {
  functional: 'Functional',
  ui_visual: 'UI & Visual',
  security: 'Security',
  accessibility: 'Accessibility',
  ai_investigation: 'AI Investigation',
};

export function formatCategory(category: TestingCategory): string {
  return CATEGORY_LABELS[category];
}
