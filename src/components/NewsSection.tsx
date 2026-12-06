import { memo, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BellRing,
  Calendar,
  Megaphone,
  Newspaper,
  Pencil,
  Pin,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { translate } from '../data/translations';
import { Lang, NewsCategory, NewsItem } from '../types/school';
import { normalizeSafeUrl } from '../utils/imageCompress';

function formatNewsDate(millis: number, lang: Lang): string {
  try {
    const locale = lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-US' : 'uz-UZ';
    return new Date(millis).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function getCategoryColor(cat: NewsCategory): string {
  switch (cat) {
    case 'urgent':
      return 'bg-red-500/15 text-[var(--coral)] border-red-500/30';
    case 'achievement':
      return 'bg-emerald-500/15 text-[var(--mint)] border-emerald-500/30';
    case 'event':
      return 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30';
    default:
      return 'bg-[var(--surface2)] text-[var(--cobalt)] border-[var(--line)]';
  }
}

function CategoryIcon({ cat }: { cat: NewsCategory }) {
  if (cat === 'urgent') return <BellRing className="w-3.5 h-3.5" />;
  if (cat === 'achievement') return <Award className="w-3.5 h-3.5" />;
  if (cat === 'event') return <Calendar className="w-3.5 h-3.5" />;
  return <Megaphone className="w-3.5 h-3.5" />;
}

export const NewsSection = memo(function NewsSection({
  lang,
  news,
  isAdmin,
  notificationsEnabled,
  onEnableNotifications,
  onOpenAdminNews,
  onEditNews,
  onMarkAllSeen,
}: {
  lang: Lang;
  news: NewsItem[];
  isAdmin: boolean;
  notificationsEnabled: boolean;
  onEnableNotifications: () => void;
  onOpenAdminNews: () => void;
  onEditNews: (item: NewsItem) => void;
  onMarkAllSeen: () => void;
}) {
  const [catFilter, setCatFilter] = useState<'all' | NewsCategory>('all');
  const [selectedArticle, setSelectedArticle] = useState<NewsItem | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const visibleNews = useMemo(() => {
    if (catFilter === 'all') return news;
    return news.filter((item) => item.category === catFilter);
  }, [news, catFilter]);

  const handleOpenArticle = (item: NewsItem) => {
    setSelectedArticle(item);
    onMarkAllSeen();
  };

  return (
    <section className="sec" id="news" aria-labelledby="news-title">
      <div className="wrap">
        <div className="head">
          <div>
            <span className="eyebrow">{translate(lang, 'news.eyebrow')}</span>
            <h2 id="news-title">{translate(lang, 'news.h2')}</h2>
          </div>
          <div className="flex flex-col items-start gap-3">
            <p className="sub">{translate(lang, 'news.sub')}</p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={`adm-trigger ${notificationsEnabled ? 'active' : ''}`}
                onClick={onEnableNotifications}
              >
                {notificationsEnabled ? (
                  <BellRing className="w-4 h-4 shrink-0" />
                ) : (
                  <Bell className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {translate(
                    lang,
                    notificationsEnabled ? 'news.notify.on' : 'news.notify.enable'
                  )}
                </span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={onOpenAdminNews}
                >
                  <Plus className="w-4 h-4" />
                  <span>{translate(lang, 'news.add')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Category Filter */}
        <div className="toolbar">
          <div className="chips" role="group" aria-label={translate(lang, 'news.eyebrow')}>
            {(
              [
                ['all', 'news.all'],
                ['announcement', 'news.cat.announcement'],
                ['event', 'news.cat.event'],
                ['achievement', 'news.cat.achievement'],
                ['urgent', 'news.cat.urgent'],
              ] as const
            ).map(([key, labelKey]) => (
              <button
                key={key}
                type="button"
                className="chipf"
                aria-pressed={catFilter === key}
                onClick={() => setCatFilter(key)}
              >
                {translate(lang, labelKey)}
              </button>
            ))}
          </div>
        </div>

        {visibleNews.length === 0 ? (
          <div className="card p-8 sm:p-10 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--surface2)] text-[var(--cobalt)] grid place-items-center">
              <Newspaper className="w-7 h-7" />
            </div>
            <p className="text-sm sm:text-base text-[var(--muted)] max-w-md mx-auto">
              {translate(lang, 'news.empty')}
            </p>
            {isAdmin && (
              <button
                type="button"
                className="btn sm mx-auto"
                onClick={onOpenAdminNews}
              >
                <Plus className="w-4 h-4" />
                <span>{translate(lang, 'news.add')}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="news-grid" aria-live="polite">
            {visibleNews.map((item) => {
              const safeImg = !brokenImages[item.id] ? normalizeSafeUrl(item.imageUrl) : '';
              return (
                <article
                  key={item.id}
                  className={`card news-card ${item.pinned ? 'news-pinned' : ''}`}
                >
                  {safeImg && (
                    <div className="news-cover">
                      <img
                        src={safeImg}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setBrokenImages((prev) => ({ ...prev, [item.id]: true }))
                        }
                      />
                    </div>
                  )}

                  <div className="news-body">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${getCategoryColor(
                            item.category
                          )}`}
                        >
                          <CategoryIcon cat={item.category} />
                          <span>{translate(lang, `news.cat.${item.category}`)}</span>
                        </span>
                        {item.pinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--sun)] text-[#0B1A33]">
                            <Pin className="w-3 h-3" />
                            <span>{translate(lang, 'news.pinned')}</span>
                          </span>
                        )}
                      </div>
                      <time className="text-xs font-mono text-[var(--muted)]">
                        {formatNewsDate(item.createdAtMillis, lang)}
                      </time>
                    </div>

                    <h3 className="text-lg sm:text-xl font-bold leading-snug line-clamp-2">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[var(--muted)] line-clamp-3 flex-1">
                      {item.summary || item.content}
                    </p>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
                      <button
                        type="button"
                        className="text-sm font-semibold text-[var(--cobalt)] hover:underline inline-flex items-center gap-1.5"
                        onClick={() => handleOpenArticle(item)}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{translate(lang, 'news.read')}</span>
                      </button>

                      {isAdmin && (
                        <button
                          type="button"
                          className="adm-trigger"
                          onClick={() => onEditNews(item)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{translate(lang, 'adm.edit')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Full News Reader Modal */}
      {selectedArticle && (
        <div
          className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-950/75"
          role="dialog"
          aria-modal="true"
          aria-label={selectedArticle.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedArticle(null);
          }}
        >
          <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--line)] bg-[var(--surface2)]">
              <div className="flex items-center gap-2 flex-wrap min-w-0">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border ${getCategoryColor(
                    selectedArticle.category
                  )}`}
                >
                  <CategoryIcon cat={selectedArticle.category} />
                  <span>{translate(lang, `news.cat.${selectedArticle.category}`)}</span>
                </span>
                <time className="text-xs font-mono text-[var(--muted)]">
                  {formatNewsDate(selectedArticle.createdAtMillis, lang)}
                </time>
              </div>
              <button
                type="button"
                className="icon-btn shrink-0"
                onClick={() => setSelectedArticle(null)}
                aria-label={translate(lang, 'sx.aria')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-4">
              {selectedArticle.imageUrl && !brokenImages[selectedArticle.id] && (
                <img
                  src={normalizeSafeUrl(selectedArticle.imageUrl)}
                  alt={selectedArticle.title}
                  className="w-full max-h-80 object-cover rounded-2xl border border-[var(--line)]"
                  referrerPolicy="no-referrer"
                />
              )}
              <h3 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                {selectedArticle.title}
              </h3>
              <p className="text-xs font-mono uppercase tracking-wider text-[var(--muted)]">
                {selectedArticle.authorName}
              </p>
              <div className="text-base leading-relaxed whitespace-pre-line text-[var(--ink)]">
                {selectedArticle.content}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-[var(--line)] bg-[var(--surface2)] flex justify-end gap-2">
              {isAdmin && (
                <button
                  type="button"
                  className="adm-trigger"
                  onClick={() => {
                    const target = selectedArticle;
                    setSelectedArticle(null);
                    onEditNews(target);
                  }}
                >
                  <Pencil className="w-4 h-4" />
                  <span>{translate(lang, 'adm.edit')}</span>
                </button>
              )}
              <button
                type="button"
                className="btn sm"
                onClick={() => setSelectedArticle(null)}
              >
                {translate(lang, 'news.toast.dismiss')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
