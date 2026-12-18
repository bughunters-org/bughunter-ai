import { TestingCategory } from '@/types';

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

export const CATEGORY_LABELS: Record<TestingCategory, string> = {
  ui_visual: 'UI & Visual Testing',
};

export const SHORT_CATEGORY_LABELS: Record<TestingCategory, string> = {
  ui_visual: 'UI & Visual',
};

export function formatCategory(category: TestingCategory): string {
  return CATEGORY_LABELS[category];
}
