import type { CartItemType } from '../shared/types.ts';

export interface RecentlyViewedEntry {
  itemType: CartItemType;
  refId: number;
  slug: string;
  title: string;
  categoryName: string;
  imageUrl: string | null;
  priceHeadline: string;
  viewedAt: string;
}

const STORAGE_KEY = 'bookcraft_recently_viewed_v1';
const MAX_ITEMS = 8;

export function getRecentlyViewed(): RecentlyViewedEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RecentlyViewedEntry[]) : [];
  } catch {
    return [];
  }
}

export function recordRecentlyViewed(
  entry: Omit<RecentlyViewedEntry, 'viewedAt'>
): RecentlyViewedEntry[] {
  try {
    const existing = getRecentlyViewed().filter(
      (item) => !(item.itemType === entry.itemType && item.refId === entry.refId)
    );
    const updated: RecentlyViewedEntry[] = [
      {
        ...entry,
        viewedAt: new Date().toISOString(),
      },
      ...existing,
    ].slice(0, MAX_ITEMS);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('bookcraft-recently-viewed'));
    return updated;
  } catch {
    return [];
  }
}
