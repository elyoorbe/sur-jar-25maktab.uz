import { BellRing, ArrowRight, X } from 'lucide-react';
import { translate } from '../data/translations';
import { Lang, NewsItem } from '../types/school';

export function NewsNotificationToast({
  lang,
  item,
  onRead,
  onDismiss,
}: {
  lang: Lang;
  item: NewsItem | null;
  onRead: (item: NewsItem) => void;
  onDismiss: () => void;
}) {
  if (!item) return null;

  return (
    <div
      className="news-alert"
      role="status"
      aria-live="polite"
    >
      <div className="news-alert-ic">
        <BellRing className="w-5 h-5" />
      </div>
      <div className="news-alert-body">
        <div className="flex items-center gap-2">
          <span className="news-alert-badge">{translate(lang, 'news.toast.badge')}</span>
          <span className="text-[11px] font-mono text-[var(--muted)]">
            {translate(lang, `news.cat.${item.category}`)}
          </span>
        </div>
        <h4 className="text-sm font-bold leading-snug line-clamp-2 mt-0.5">{item.title}</h4>
        <p className="text-xs text-[var(--muted)] line-clamp-2 mt-0.5">
          {item.summary || item.content}
        </p>
        <div className="flex items-center gap-2 mt-2.5">
          <button
            type="button"
            className="btn sm"
            onClick={() => onRead(item)}
          >
            <span>{translate(lang, 'news.toast.view')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            className="text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] px-2 py-1"
            onClick={onDismiss}
          >
            {translate(lang, 'news.toast.dismiss')}
          </button>
        </div>
      </div>
      <button
        type="button"
        className="p-1.5 rounded-lg text-[var(--muted)] hover:bg-[var(--surface2)] shrink-0 self-start"
        onClick={onDismiss}
        aria-label={translate(lang, 'news.toast.dismiss')}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
