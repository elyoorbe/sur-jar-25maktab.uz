import { useState } from 'react';
import { Check, Copy, Download, Share, Smartphone, X } from 'lucide-react';
import { translate } from '../data/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Lang } from '../types/school';

export function PWAInstallButton({
  lang,
  variant = 'header',
}: {
  lang: Lang;
  variant?: 'header' | 'banner';
}) {
  const { isInstallable, isInstalled, isIOS, needsSafariForIOS, isMobile, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(() => {
    try {
      return sessionStorage.getItem('m25-pwa-banner-dismissed') === '1';
    } catch {
      return false;
    }
  });

  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setShowGuide(true);
  };

  const handleCopyPortalUrl = async () => {
    const url = window.location.origin;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        throw new Error('Clipboard unavailable');
      }
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 3000);
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopiedUrl(true);
        window.setTimeout(() => setCopiedUrl(false), 3000);
      } catch {
        // ignore copy errors
      }
    }
  };

  const canShowControl = isInstallable || isIOS || isMobile;
  if (!canShowControl) {
    return null;
  }

  const dismissBanner = () => {
    setBannerDismissed(true);
    try {
      sessionStorage.setItem('m25-pwa-banner-dismissed', '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <>
      {variant === 'header' ? (
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="pwa-btn"
          title={translate(lang, isIOS ? 'pwa.ios.title' : 'pwa.install')}
          aria-label={translate(lang, isIOS ? 'pwa.ios.title' : 'pwa.install')}
        >
          {isIOS ? (
            <Share className="w-4 h-4 shrink-0" />
          ) : (
            <Download className="w-4 h-4 shrink-0" />
          )}
          <span className="pwa-btn-label">{translate(lang, 'pwa.install.short')}</span>
        </button>
      ) : !bannerDismissed ? (
        <div className="pwa-banner" role="region" aria-label={translate(lang, 'pwa.install')}>
          <div className="pwa-banner-main">
            <span className="pwa-banner-ic">
              <Smartphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="pwa-banner-title">{translate(lang, 'pwa.banner.title')}</div>
              <div className="pwa-banner-sub">{translate(lang, 'pwa.banner.sub')}</div>
            </div>
          </div>
          <div className="pwa-banner-actions">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="btn sm"
            >
              {isIOS ? <Share className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
              <span>{translate(lang, 'pwa.install.short')}</span>
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              className="pwa-banner-close"
              aria-label={translate(lang, 'sx.aria')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : null}

      {showGuide && (
        <div
          className="fixed inset-0 z-[135] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={translate(lang, 'pwa.guide.title')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-[var(--cobalt)] text-[var(--btn-fg)] grid place-items-center shrink-0">
                  {isIOS ? <Share className="w-5 h-5" /> : <Download className="w-5 h-5" />}
                </span>
                <div>
                  <h3 className="text-lg font-bold leading-snug">
                    {translate(lang, isIOS ? 'pwa.ios.title' : 'pwa.guide.title')}
                  </h3>
                  <p className="text-xs text-[var(--muted)]">{translate(lang, 'brand.name')}</p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowGuide(false)}
                aria-label={translate(lang, 'sx.aria')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS && needsSafariForIOS && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs space-y-2.5">
                <p className="leading-relaxed font-medium text-[var(--ink)]">
                  {translate(lang, 'app.ios.safari.warn')}
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyPortalUrl()}
                  className="btn sm w-full justify-center"
                >
                  {copiedUrl ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {translate(lang, copiedUrl ? 'app.ios.copied' : 'app.ios.copy')}
                  </span>
                </button>
              </div>
            )}

            <ol className="space-y-2.5 text-sm text-[var(--ink)] bg-[var(--surface2)] rounded-2xl p-4">
              {isIOS ? (
                <>
                  <li>1. {translate(lang, 'pwa.ios.step1')}</li>
                  <li>2. {translate(lang, 'pwa.ios.step2')}</li>
                  <li>3. {translate(lang, 'pwa.ios.step3')}</li>
                </>
              ) : (
                <>
                  <li>1. {translate(lang, 'pwa.android.step1')}</li>
                  <li>2. {translate(lang, 'pwa.android.step2')}</li>
                  <li>3. {translate(lang, 'pwa.android.step3')}</li>
                </>
              )}
            </ol>

            {isIOS && (
              <div className="space-y-2 pt-1">
                <a
                  href="/25-maktab.mobileconfig"
                  className="btn ghost w-full justify-center"
                  style={{ color: 'var(--ink)' }}
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{translate(lang, 'app.ios.profile.btn')}</span>
                </a>
                <p className="text-[11px] leading-snug text-[var(--muted)] text-center">
                  {translate(lang, 'app.ios.profile.hint')}
                </p>
              </div>
            )}

            <button
              type="button"
              className="btn w-full justify-center"
              onClick={() => setShowGuide(false)}
            >
              <span>{translate(lang, 'pwa.guide.ok')}</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
