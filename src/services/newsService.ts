import { NewsCategory, NewsItem } from '../types/school';
import { normalizeSafeUrl } from '../utils/imageCompress';
import { apiFetch, refreshPortalSnapshot, subscribePortalSnapshot } from './d1Client';

const VALID_CATEGORIES = new Set<NewsCategory>([
  'announcement',
  'event',
  'achievement',
  'urgent',
]);

function extractMillis(ts: unknown): number {
  if (typeof ts === 'number' && Number.isFinite(ts)) {
    return ts;
  }
  if (ts && typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') {
      return maybe.toMillis();
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000;
    }
  }
  return Date.now();
}

function mapDocToNews(id: string, data: Record<string, unknown>): NewsItem {
  const rawCat = typeof data.category === 'string' ? data.category : 'announcement';
  const category: NewsCategory = VALID_CATEGORIES.has(rawCat as NewsCategory)
    ? (rawCat as NewsCategory)
    : 'announcement';

  return {
    id,
    title: typeof data.title === 'string' ? data.title.trim() : '',
    summary: typeof data.summary === 'string' ? data.summary.trim() : '',
    content: typeof data.content === 'string' ? data.content.trim() : '',
    category,
    imageUrl: typeof data.imageUrl === 'string' ? normalizeSafeUrl(data.imageUrl) : '',
    pinned: Boolean(data.pinned),
    authorName:
      typeof data.authorName === 'string' && data.authorName.trim()
        ? data.authorName.trim()
        : '25-maktab',
    createdBy: typeof data.createdBy === 'string' ? data.createdBy : '',
    createdAt: data.createdAtMillis ?? data.createdAt,
    updatedAt: data.updatedAt,
    createdAtMillis: extractMillis(data.createdAtMillis ?? data.createdAt),
  };
}

export function subscribeNews(
  onUpdate: (news: NewsItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  return subscribePortalSnapshot(
    (snapshot) => {
      const list: NewsItem[] = [];
      snapshot.news.forEach((row) => {
        const id = typeof row.id === 'string' ? row.id : '';
        if (!id) return;
        const mapped = mapDocToNews(id, row);
        if (mapped.title) list.push(mapped);
      });
      list.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.createdAtMillis - a.createdAtMillis || a.id.localeCompare(b.id);
      });
      onUpdate(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function createNewsId(): string {
  const rand = Math.random().toString(36).slice(2, 6);
  return `news-${Date.now().toString(36)}-${rand}`;
}

export async function saveNewsToFirestore(
  input: {
    id: string;
    title: string;
    summary: string;
    content: string;
    category: NewsCategory;
    imageUrl: string;
    pinned: boolean;
    authorName: string;
    createdBy?: string;
    createdAt?: unknown;
  },
  _uid: string,
  _isNew: boolean
): Promise<void> {
  const cleanTitle = input.title.trim().slice(0, 200);
  const cleanContent = input.content.trim().slice(0, 4000);
  const cleanSummary = (input.summary.trim() || cleanContent.slice(0, 220)).slice(0, 400);
  const cleanImage = normalizeSafeUrl(input.imageUrl).slice(0, 45000);
  const category: NewsCategory = VALID_CATEGORIES.has(input.category)
    ? input.category
    : 'announcement';

  await apiFetch('/api/news', {
    method: 'POST',
    body: JSON.stringify({
      id: input.id,
      title: cleanTitle,
      summary: cleanSummary,
      content: cleanContent,
      category,
      imageUrl: cleanImage,
      pinned: Boolean(input.pinned),
      authorName: (input.authorName.trim() || '25-maktab').slice(0, 140),
    }),
  });
  await refreshPortalSnapshot().catch(() => undefined);
}

export async function deleteNewsFromFirestore(newsId: string): Promise<void> {
  await apiFetch(`/api/news/${encodeURIComponent(newsId)}`, {
    method: 'DELETE',
  });
  await refreshPortalSnapshot().catch(() => undefined);
}
