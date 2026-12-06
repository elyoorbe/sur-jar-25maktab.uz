import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Share,
  ShieldCheck,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { translate } from '../data/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Lang } from '../types/school';

interface ApkPackageInfo {
  available: boolean;
  filename: string;
  downloadUrl: string | null;
  sizeBytes: number | null;
  iosProfileUrl?: string;
}

function formatFileSize(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AppDownloadSection({ lang }: { lang: Lang }) {
  const { isInstallable, isInstalled, isIOS, needsSafariForIOS, install } = usePWAInstall();
  const [apkInfo, setApkInfo] = useState<ApkPackageInfo | null>(null);
  const [guideMode, setGuideMode] = useState<'ios' | 'android' | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const iosProfileUrl = apkInfo?.iosProfileUrl || '/25-maktab.mobileconfig';

  useEffect(() => {
    let active = true;
    fetch('/api/app-package')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ApkPackageInfo | null) => {
        if (active && data) {
          setApkInfo(data);
        }
      })
      .catch(() => {
        if (active) {
          setApkInfo({
            available: false,
            filename: '25-maktab.apk',
            downloadUrl: null,
            sizeBytes: null,
            iosProfileUrl: '/25-maktab.mobileconfig',
          });
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleAndroidInstall = async () => {
    if (isInstallable) {
      const ok = await install();
      if (ok) return;
    }
    setGuideMode('android');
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

  return (
    <section className="sec app-dl" id="app-download" aria-labelledby="app-dl-title">
      <div className="wrap">
        <div className="app-dl-card">
          <div className="app-dl-copy">
            <span className="eyebrow">{translate(lang, 'app.eyebrow')}</span>
            <h2 id="app-dl-title">{translate(lang, 'app.h2')}</h2>
            <p className="sub">{translate(lang, 'app.sub')}</p>

            <ul className="app-dl-feats">
              <li>
                <Smartphone className="w-4 h-4 shrink-0" />
                <span>{translate(lang, 'app.feat1')}</span>
              </li>
              <li>
                <WifiOff className="w-4 h-4 shrink-0" />
                <span>{translate(lang, 'app.feat2')}</span>
              </li>
              <li>
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{translate(lang, 'app.feat3')}</span>
              </li>
            </ul>

            {isIOS && needsSafariForIOS && !isInstalled && (
              <div className="rounded-2xl border border-amber-300/40 bg-amber-400/15 p-3.5 text-sm space-y-2.5">
                <div className="flex items-start gap-2.5 text-amber-100">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                  <p className="leading-snug">{translate(lang, 'app.ios.safari.warn')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyPortalUrl()}
                  className="btn sun sm"
                >
                  {copiedUrl ? (
                    <Check className="w-4 h-4 shrink-0" />
                  ) : (
                    <Copy className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {translate(lang, copiedUrl ? 'app.ios.copied' : 'app.ios.copy')}
                  </span>
                </button>
              </div>
            )}

            <div className="app-dl-actions">
              {isInstalled ? (
                <div className="app-dl-installed">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{translate(lang, 'app.installed')}</span>
                </div>
              ) : isIOS ? (
                <>
                  <button
                    type="button"
                    className="btn sun"
                    onClick={() => setGuideMode('ios')}
                  >
                    <Share className="w-4 h-4 shrink-0" />
                    <span>{translate(lang, 'app.ios.btn')}</span>
                  </button>

                  <a
                    href={iosProfileUrl}
                    className="btn ghost app-dl-ghost"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{translate(lang, 'app.ios.profile.btn')}</span>
                  </a>
                </>
              ) : (
                <>
                  {apkInfo?.available && apkInfo.downloadUrl ? (
                    <a
                      href={apkInfo.downloadUrl}
                      download={apkInfo.filename}
                      target="_blank"
                      rel="noopener"
                      className="btn sun"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>
                        {translate(lang, 'app.apk.btn')}
                        {apkInfo.sizeBytes ? ` (${formatFileSize(apkInfo.sizeBytes)})` : ''}
                      </span>
                    </a>
                  ) : null}

                  <button
                    type="button"
                    className={apkInfo?.available ? 'btn ghost app-dl-ghost' : 'btn'}
                    onClick={() => void handleAndroidInstall()}
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>{translate(lang, 'app.android.btn')}</span>
                  </button>

                  <button
                    type="button"
                    className="btn ghost app-dl-ghost"
                    onClick={() => setGuideMode('ios')}
                  >
                    <Share className="w-4 h-4 shrink-0" />
                    <span>{translate(lang, 'app.ios.btn')}</span>
                  </button>
                </>
              )}
            </div>

            {isIOS ? (
              <div className="space-y-2">
                <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs space-y-1">
                  <p className="font-semibold text-white">{translate(lang, 'app.ios.why')}</p>
                  <p className="opacity-85 leading-relaxed">{translate(lang, 'app.ios.why.desc')}</p>
                </div>
                <p className="app-dl-note opacity-90">{translate(lang, 'app.ios.profile.hint')}</p>
                {apkInfo?.available && apkInfo.downloadUrl && (
                  <p className="app-dl-note opacity-75">
                    <a
                      href={apkInfo.downloadUrl}
                      download={apkInfo.filename}
                      className="underline underline-offset-2 hover:opacity-100"
                    >
                      {translate(lang, 'app.android.apk.alt')}
                      {apkInfo.sizeBytes ? ` (${formatFileSize(apkInfo.sizeBytes)})` : ''}
                    </a>
                  </p>
                )}
              </div>
            ) : apkInfo && apkInfo.available ? (
              <div className="space-y-1.5">
                <p className="app-dl-note">{translate(lang, 'app.apk.ready')}</p>
                <p className="app-dl-note opacity-85">{translate(lang, 'app.ios.note')}</p>
              </div>
            ) : apkInfo && !apkInfo.available ? (
              <div className="space-y-1.5">
                <p className="app-dl-note">{translate(lang, 'app.apk.pending')}</p>
                <p className="app-dl-note opacity-85">{translate(lang, 'app.ios.note')}</p>
              </div>
            ) : null}
          </div>

          <div className="app-dl-preview" aria-hidden="true">
            <div className="app-dl-phone">
              <img
                src="/pwa-192x192.png"
                alt="25-maktab"
                width={84}
                height={84}
                className="app-dl-icon"
              />
              <div className="app-dl-meta">
                <b>{translate(lang, 'brand.name')}</b>
                <span>Android • iOS • PWA</span>
                {isIOS ? (
                  <code>25-maktab.mobileconfig · iOS</code>
                ) : apkInfo?.available && apkInfo.sizeBytes ? (
                  <code>25-maktab.apk · {formatFileSize(apkInfo.sizeBytes)}</code>
                ) : (
                  <code>25-maktab • WebAPK</code>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {guideMode && (
        <div
          className="fixed inset-0 z-[135] flex items-end sm:items-center justify-center p-3 sm:p-4 bg-slate-950/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={translate(
            lang,
            guideMode === 'ios' ? 'pwa.ios.title' : 'pwa.guide.title'
          )}
          onClick={(e) => {
            if (e.target === e.currentTarget) setGuideMode(null);
          }}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-[var(--cobalt)] text-[var(--btn-fg)] grid place-items-center shrink-0">
                  {guideMode === 'ios' ? (
                    <Share className="w-5 h-5" />
                  ) : (
                    <Download className="w-5 h-5" />
                  )}
                </span>
                <div>
                  <h3 className="text-lg font-bold leading-snug">
                    {translate(
                      lang,
                      guideMode === 'ios' ? 'pwa.ios.title' : 'pwa.guide.title'
                    )}
                  </h3>
                  <p className="text-xs text-[var(--muted)]">{translate(lang, 'brand.name')}</p>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setGuideMode(null)}
                aria-label={translate(lang, 'sx.aria')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {guideMode === 'ios' && needsSafariForIOS && (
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
              {guideMode === 'ios' ? (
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

            {guideMode === 'ios' && (
              <div className="space-y-2 pt-1">
                <a
                  href={iosProfileUrl}
                  target="_blank"
                  rel="noopener"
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
              onClick={() => setGuideMode(null)}
            >
              <span>{translate(lang, 'pwa.guide.ok')}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
