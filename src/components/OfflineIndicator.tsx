import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { translate } from '../data/translations';
import { Lang } from '../types/school';

export function OfflineIndicator({ lang }: { lang: Lang }) {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed top-[calc(76px+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[85] flex items-center gap-2 rounded-full bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{translate(lang, 'pwa.offline')}</span>
    </div>
  );
}
