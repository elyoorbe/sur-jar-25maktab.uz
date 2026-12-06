import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isSafariIOS, setIsSafariIOS] = useState(false);
  const [needsSafariForIOS, setNeedsSafariForIOS] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const ua = window.navigator.userAgent.toLowerCase();
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
      ua.includes('maktab25androidapp');
    setIsInstalled(standalone);

    const touchMac =
      navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
    const iosDevice = /iphone|ipad|ipod/.test(ua) || touchMac;
    const mobileDevice = iosDevice || /android|mobile|huawei|xiaomi|samsung/i.test(ua);

    let inIframe = false;
    try {
      inIframe = window.self !== window.top;
    } catch {
      inIframe = true;
    }

    const isNonSafariIOS =
      /crios|fxios|edgios|opios|yabrowser|ucbrowser|telegram|tgweb|instagram|fbav|fban|line|wv/.test(ua);
    const safariIos = iosDevice && !standalone && !isNonSafariIOS && /safari/.test(ua) && !inIframe;

    setIsIOS(iosDevice);
    setIsSafariIOS(safariIos);
    setNeedsSafariForIOS(iosDevice && !standalone && !safariIos);
    setIsMobile(mobileDevice);

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isSafariIOS,
    needsSafariForIOS,
    isMobile,
    install,
  };
}
