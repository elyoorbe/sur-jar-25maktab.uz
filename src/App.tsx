import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Pencil, ShieldCheck } from 'lucide-react';
import { AdminLoginView } from './components/AdminLoginView';
import type { AdminSectionTab } from './components/AdminModal';
import { AppDownloadSection } from './components/AppDownloadSection';

const AdminModal = lazy(() =>
  import('./components/AdminModal').then((m) => ({ default: m.AdminModal }))
);
import { HeroSection } from './components/HeroSection';
import { NewsNotificationToast } from './components/NewsNotificationToast';
import { NewsSection } from './components/NewsSection';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ScheduleEditorModal } from './components/ScheduleEditorModal';
import { ScheduleSection } from './components/ScheduleSection';
import { Ico, SvgSprite } from './components/SvgIcons';
import { SheetState, TeacherAndClassSheets } from './components/TeacherAndClassSheets';
import {
  buildClasses,
  CO_GRADIENTS,
  CO_ORDER,
  COORDINATORS,
  DEFAULT_TEACHERS,
  formatRoom,
  formatStudents,
  formatYears,
  GROUP_GRADIENTS,
  resolveSubjectText,
  STAFF_GRADIENTS,
} from './data/schoolData';
import { formatTr, translate } from './data/translations';
import {
  clearAdminOverviewCache,
  D1AuthStatus,
  initAuthSession,
  logoutFromD1,
  PortalUser,
  subscribeAuth,
} from './services/d1Client';
import {
  generateAdmissionRefId,
  submitAdmissionToD1,
} from './services/admissionsService';
import { subscribeNews } from './services/newsService';
import { subscribeSchedules } from './services/schedulesService';
import {
  subscribeTeachers,
  syncBaselineTeachersToFirestore,
} from './services/teachersService';
import {
  ClassScheduleRecord,
  Lang,
  NewsItem,
  TeacherAccountRecord,
  TeacherRecord,
} from './types/school';

interface FinderItem {
  kind: string;
  label: string;
  meta: string;
  search: string;
  onSelect: () => void;
}

export default function App() {
  const [lang, setLang] = useState<Lang>(() => {
    try {
      const saved = localStorage.getItem('m25-lang');
      if (saved === 'ru' || saved === 'en') return saved;
    } catch {
      // ignore storage failure
    }
    return 'uz';
  });

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('m25-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore storage failure
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light';
  });

  const [reduceMotion] = useState(() =>
    Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const progressBarRef = useRef<HTMLElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const toTopRef = useRef<HTMLButtonElement | null>(null);

  // D1 Auth & Admin / Teacher state
  const [user, setUser] = useState<PortalUser | null>(null);
  const [authStatus, setAuthStatus] = useState<D1AuthStatus | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [teacherAccount, setTeacherAccount] = useState<TeacherAccountRecord | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminInitialTeacher, setAdminInitialTeacher] = useState<TeacherRecord | null>(null);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminSectionTab>('teachers');
  const [adminInitialNews, setAdminInitialNews] = useState<NewsItem | null>(null);
  const [adminCreateNews, setAdminCreateNews] = useState(false);
  const autoSeededRef = useRef(false);

  // Live Firestore teachers, schedules & news state
  const [teachers, setTeachers] = useState<TeacherRecord[]>(DEFAULT_TEACHERS);
  const [persistedCount, setPersistedCount] = useState(0);
  const [schedules, setSchedules] = useState<Map<string, ClassScheduleRecord>>(new Map());
  const [news, setNews] = useState<NewsItem[]>([]);
  const [seenNewsIds, setSeenNewsIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('m25-seen-news-v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === 'string');
      }
    } catch {
      // ignore storage errors
    }
    return [];
  });
  const [newsAlert, setNewsAlert] = useState<NewsItem | null>(null);
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.Maktab25Bridge?.showNotification) {
      return true;
    }
    return typeof Notification !== 'undefined' && Notification.permission === 'granted';
  });
  const initialNewsLoadedRef = useRef(false);
  const knownNewsIdsRef = useRef<Set<string>>(new Set());
  const [scheduleEditorOpen, setScheduleEditorOpen] = useState(false);
  const [scheduleEditorClassId, setScheduleEditorClassId] = useState('5-A');
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);

  // Directory filters
  const [teacherGroup, setTeacherGroup] = useState('all');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [showAllTeachers, setShowAllTeachers] = useState(false);
  const [classLevel, setClassLevel] = useState<'all' | '0' | '1' | '2'>('all');

  // Coordinator accordion & flash highlight
  const [openCoords, setOpenCoords] = useState<Record<number, boolean>>({});
  const [flashCoord, setFlashCoord] = useState<number | null>(null);

  // Finder search
  const [finderQuery, setFinderQuery] = useState('');
  const [finderOpen, setFinderOpen] = useState(false);
  const finderInputRef = useRef<HTMLInputElement | null>(null);
  const finderBoxRef = useRef<HTMLDivElement | null>(null);

  // Detail slide-over sheet
  const [sheet, setSheet] = useState<SheetState>(null);

  // Admission form
  const [admName, setAdmName] = useState('');
  const [admPhone, setAdmPhone] = useState('');
  const [admCls, setAdmCls] = useState('');
  const [admMsg, setAdmMsg] = useState('');
  const [admErrors, setAdmErrors] = useState<{ name?: string; phone?: string; cls?: string }>({});
  const [admSubmitting, setAdmSubmitting] = useState(false);
  const [admServerError, setAdmServerError] = useState('');
  const [admDoneRef, setAdmDoneRef] = useState<string | null>(null);

  // Toast
  const [toastMsg, setToastMsg] = useState('');
  const [toastOn, setToastOn] = useState(false);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastOn(true);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastOn(false), 2200);
  }, []);

  if (firestoreError) {
    throw firestoreError;
  }

  // Sync document lang & theme attributes
  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
    try {
      localStorage.setItem('m25-lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('m25-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const triggerSystemNotification = useCallback((item: NewsItem) => {
    const body = item.summary || item.content.slice(0, 140);
    if (typeof window !== 'undefined' && window.Maktab25Bridge?.showNotification) {
      try {
        window.Maktab25Bridge.showNotification(item.title, body);
      } catch {
        // ignore native bridge notification failure
      }
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      const options: NotificationOptions = {
        body,
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        tag: `m25-news-${item.id}`,
      };
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(item.title, options))
          .catch(() => {
            try {
              new Notification(item.title, options);
            } catch {
              // ignore
            }
          });
      } else {
        try {
          new Notification(item.title, options);
        } catch {
          // ignore
        }
      }
    }
  }, []);

  // Real-time Firestore teachers, schedules & news subscriptions (visible to everyone)
  useEffect(() => {
    const unsubTeachers = subscribeTeachers(
      (merged, count) => {
        setTeachers(merged);
        setPersistedCount(count);
      },
      (err) => {
        setFirestoreError(err);
      }
    );
    const unsubSchedules = subscribeSchedules(
      (nextMap) => {
        setSchedules(nextMap);
      },
      (err) => {
        setFirestoreError(err);
      }
    );
    const unsubNews = subscribeNews(
      (nextNews) => {
        setNews(nextNews);

        if (!initialNewsLoadedRef.current) {
          initialNewsLoadedRef.current = true;
          nextNews.forEach((n) => knownNewsIdsRef.current.add(n.id));
          let storedSeen: string[] = [];
          try {
            const raw = localStorage.getItem('m25-seen-news-v1');
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) storedSeen = parsed;
            }
          } catch {
            // ignore
          }
          const seenSet = new Set(storedSeen);
          const unreadLatest = nextNews.find((n) => !seenSet.has(n.id));
          if (unreadLatest) {
            setNewsAlert(unreadLatest);
          }
          return;
        }

        const newlyArrived = nextNews.filter((n) => !knownNewsIdsRef.current.has(n.id));
        nextNews.forEach((n) => knownNewsIdsRef.current.add(n.id));
        if (newlyArrived.length > 0) {
          const newest = newlyArrived[0];
          setNewsAlert(newest);
          triggerSystemNotification(newest);
        }
      },
      (err) => {
        setFirestoreError(err);
      }
    );
    return () => {
      unsubTeachers();
      unsubSchedules();
      unsubNews();
    };
  }, [triggerSystemNotification]);

  // Auth listener & initial D1 status check
  useEffect(() => {
    const unsub = subscribeAuth((currentUser, loading, status) => {
      setUser(currentUser);
      setAuthStatus(status);
      setAuthLoading(loading);
      if (!currentUser) {
        setIsAdmin(false);
        setTeacherAccount(null);
        return;
      }
      const adminOk = currentUser.role === 'super_admin' || currentUser.role === 'admin';
      setIsAdmin(adminOk);
      if (currentUser.role === 'teacher' && currentUser.teacherId) {
        setTeacherAccount({
          uid: currentUser.uid,
          teacherId: currentUser.teacherId,
          username: currentUser.username,
          authEmail: currentUser.email,
          createdBy: '',
        });
      } else {
        setTeacherAccount(null);
      }
    });
    void initAuthSession();
    return unsub;
  }, []);

  // Auto-seed baseline teachers into D1 once if admin connects to an empty table
  useEffect(() => {
    if (isAdmin && user && persistedCount === 0 && !autoSeededRef.current) {
      autoSeededRef.current = true;
      void syncBaselineTeachersToFirestore(DEFAULT_TEACHERS, user.uid).catch(() => {
        autoSeededRef.current = false;
      });
    }
  }, [isAdmin, user, persistedCount]);

  // rAF-coalesced DOM-only scroll tracking (zero React re-renders while scrolling)
  useEffect(() => {
    let rafId = 0;
    const applyScroll = () => {
      rafId = 0;
      const h = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      const p = h > 0 ? Math.min(1, Math.max(0, y / h)) : 0;
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
      }
      if (headerRef.current) {
        headerRef.current.classList.toggle('scrolled', y > 20);
      }
      if (toTopRef.current) {
        toTopRef.current.classList.toggle('on', y > 900);
      }
    };
    const onScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyScroll);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    applyScroll();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Global "/" shortcut & outside click for finder
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)
      ) {
        e.preventDefault();
        finderInputRef.current?.focus();
        finderInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (finderBoxRef.current && !finderBoxRef.current.contains(e.target as Node)) {
        setFinderOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onDocClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onDocClick);
    };
  }, []);

  // Classes derived live from teachers & persisted schedules
  const classes = useMemo(() => buildClasses(teachers, schedules), [teachers, schedules]);

  const teacherGroups = useMemo(() => {
    const groups = ['all'];
    teachers.forEach((t) => {
      if (t.grp && !groups.includes(t.grp)) groups.push(t.grp);
    });
    return groups;
  }, [teachers]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    return teachers.filter((t) => {
      if (teacherGroup !== 'all' && t.grp !== teacherGroup) return false;
      if (!q) return true;
      const searchable = `${t.name} ${resolveSubjectText(lang, t.subj)} ${t.home} ${t.classes}`.toLowerCase();
      return searchable.includes(q);
    });
  }, [teachers, teacherGroup, teacherSearch, lang]);

  const isTeacherListLimited =
    teacherGroup === 'all' && !teacherSearch.trim() && !showAllTeachers;

  const displayedTeachers = useMemo(() => {
    if (!isTeacherListLimited) return filteredTeachers;
    return [...filteredTeachers]
      .sort((a, b) => {
        const aScore = (a.home || a.certificates.length > 0 ? 2 : 0) + (a.img ? 1 : 0);
        const bScore = (b.home || b.certificates.length > 0 ? 2 : 0) + (b.img ? 1 : 0);
        return bScore - aScore;
      })
      .slice(0, 8);
  }, [filteredTeachers, isTeacherListLimited]);

  const filteredClasses = useMemo(
    () => classes.filter((c) => classLevel === 'all' || c.lv === Number(classLevel)),
    [classes, classLevel]
  );

  const teacherById = useMemo(
    () => new Map(teachers.map((t) => [t.id, t])),
    [teachers]
  );

  const focusCoordinator = useCallback((coIndex: number) => {
    setSheet(null);
    const el = document.getElementById(`co-${coIndex}`);
    if (!el) return;
    window.setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setOpenCoords((prev) => ({ ...prev, [coIndex]: true }));
      setFlashCoord(coIndex);
      window.setTimeout(() => setFlashCoord(null), 1800);
    }, 60);
  }, []);

  // Finder index
  const finderItems = useMemo<FinderItem[]>(() => {
    const items: FinderItem[] = [];
    teachers.forEach((t) => {
      items.push({
        kind: translate(lang, 'k.teacher'),
        label: t.name,
        meta: [resolveSubjectText(lang, t.subj), t.home, t.classes].filter(Boolean).join(' · '),
        search: `${t.name} ${resolveSubjectText(lang, t.subj)} ${t.home} ${t.classes}`.toLowerCase(),
        onSelect: () => setSheet({ type: 'teacher', teacherId: t.id }),
      });
    });
    classes.forEach((c) => {
      const homeTeacher = c.homeTeacherId ? teacherById.get(c.homeTeacherId) : null;
      const hn = homeTeacher?.name || '';
      items.push({
        kind: translate(lang, 'k.class'),
        label: formatTr(lang, 'cls.title', { id: c.id }),
        meta: hn ? formatTr(lang, 'f.classm', { n: hn }) : translate(lang, c.prof),
        search: `${c.id} ${hn} ${translate(lang, c.prof)}`.toLowerCase(),
        onSelect: () => setSheet({ type: 'class', classId: c.id }),
      });
    });
    COORDINATORS.forEach((c, idx) => {
      items.push({
        kind: translate(lang, 'c.co'),
        label: c.name,
        meta: translate(lang, c.role),
        search: `${c.name} ${translate(lang, c.role)} ${translate(lang, c.scope)}`.toLowerCase(),
        onSelect: () => focusCoordinator(idx),
      });
    });
    news.forEach((n) => {
      items.push({
        kind: translate(lang, 'nav.news'),
        label: n.title,
        meta: n.summary || translate(lang, `news.cat.${n.category}`),
        search: `${n.title} ${n.summary} ${n.content}`.toLowerCase(),
        onSelect: () => {
          document.getElementById('news')?.scrollIntoView({ behavior: 'smooth' });
        },
      });
    });
    return items;
  }, [teachers, classes, teacherById, news, lang, focusCoordinator]);

  const unreadNewsCount = useMemo(() => {
    const seenSet = new Set(seenNewsIds);
    return news.filter((n) => !seenSet.has(n.id)).length;
  }, [news, seenNewsIds]);

  const markAllNewsSeen = useCallback(() => {
    const ids = news.map((n) => n.id);
    setSeenNewsIds(ids);
    setNewsAlert(null);
    try {
      localStorage.setItem('m25-seen-news-v1', JSON.stringify(ids.slice(0, 100)));
    } catch {
      // ignore storage errors
    }
  }, [news]);

  const handleEnableNotifications = useCallback(async () => {
    if (typeof window !== 'undefined' && window.Maktab25Bridge?.showNotification) {
      setNotificationsEnabled(true);
      window.Maktab25Bridge.showNotification(
        translate(lang, 'brand.name'),
        translate(lang, 'news.notify.granted')
      );
      showToast(translate(lang, 'news.notify.granted'));
      return;
    }
    if (typeof Notification === 'undefined') {
      const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
      const isAppleMobile =
        /iphone|ipad|ipod/.test(ua) ||
        (typeof navigator !== 'undefined' &&
          navigator.platform === 'MacIntel' &&
          navigator.maxTouchPoints > 1);
      showToast(translate(lang, isAppleMobile ? 'news.notify.ios' : 'news.notify.granted'));
      setNotificationsEnabled(true);
      return;
    }
    if (Notification.permission === 'granted') {
      setNotificationsEnabled(true);
      showToast(translate(lang, 'news.notify.granted'));
      return;
    }
    if (Notification.permission === 'denied') {
      showToast(translate(lang, 'news.notify.blocked'));
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setNotificationsEnabled(true);
        showToast(translate(lang, 'news.notify.granted'));
      } else {
        showToast(translate(lang, 'news.notify.blocked'));
      }
    } catch {
      showToast(translate(lang, 'news.notify.blocked'));
    }
  }, [lang, showToast]);

  const finderResults = useMemo(() => {
    const q = finderQuery.trim().toLowerCase();
    if (!q) return [];
    const parts = q.split(/\s+/);
    return finderItems.filter((item) => parts.every((p) => item.search.includes(p))).slice(0, 7);
  }, [finderQuery, finderItems]);

  const handleAdminSignIn = async () => {
    setAdminModalOpen(true);
  };

  const handleAdminSignOut = async () => {
    await logoutFromD1();
    clearAdminOverviewCache();
  };

  const openAdminDashboard = () => {
    setAdminInitialTeacher(null);
    setAdminInitialNews(null);
    setAdminCreateNews(false);
    setAdminInitialTab('teachers');
    setAdminModalOpen(true);
  };

  const openAdminTeacherEditor = (teacher: TeacherRecord) => {
    setSheet(null);
    setAdminInitialNews(null);
    setAdminCreateNews(false);
    setAdminInitialTeacher(teacher);
    setAdminModalOpen(true);
  };

  const openAdminCreateNews = () => {
    setAdminInitialTeacher(null);
    setAdminInitialNews(null);
    setAdminInitialTab('news');
    setAdminCreateNews(true);
    setAdminModalOpen(true);
  };

  const openAdminEditNews = (item: NewsItem) => {
    setAdminInitialTeacher(null);
    setAdminCreateNews(false);
    setAdminInitialTab('news');
    setAdminInitialNews(item);
    setAdminModalOpen(true);
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(translate(lang, 'toast.copy'));
    } catch {
      showToast(translate(lang, 'toast.sel'));
    }
  };

  const handleAdmissionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: { name?: string; phone?: string; cls?: string } = {};
    if (admName.trim().length < 3) errs.name = translate(lang, 'err.name');
    if (admPhone.replace(/\D/g, '').length < 9) errs.phone = translate(lang, 'err.phone');
    if (!admCls) errs.cls = translate(lang, 'err.cls');
    setAdmErrors(errs);
    setAdmServerError('');
    if (Object.keys(errs).length > 0) return;

    const refId = generateAdmissionRefId();
    const payload = {
      refId,
      name: admName.trim(),
      phone: admPhone.trim(),
      cls: admCls,
      msg: admMsg.trim(),
      lang,
    };

    setAdmSubmitting(true);
    try {
      const res = await submitAdmissionToD1(payload);
      setAdmDoneRef(res.refId || refId);
    } catch (err) {
      setAdmServerError(
        err instanceof Error && err.message ? err.message : translate(lang, 'f.err.send')
      );
    } finally {
      setAdmSubmitting(false);
    }
  };

  return (
    <>
      <SvgSprite />

      <div className="progress" aria-hidden="true">
        <i ref={progressBarRef} />
      </div>

      {/* HEADER */}
      <header className="hdr" ref={headerRef}>
        <div className="wrap">
          <a className="brand" href="#top" aria-label={translate(lang, 'brand.aria')}>
            <span className="logo">
              <Ico name="i-cap" style={{ width: 22, height: 22 }} />
            </span>
            <span>{translate(lang, 'brand.name')}</span>
          </a>

          <nav
            className={`nav ${menuOpen ? 'open' : ''}`}
            aria-label={translate(lang, 'nav.aria')}
          >
            <a href="#teachers" onClick={() => setMenuOpen(false)}>
              {translate(lang, 'nav.teachers')}
            </a>
            <a href="#classes" onClick={() => setMenuOpen(false)}>
              {translate(lang, 'nav.classes')}
            </a>
            <a href="#schedule" onClick={() => setMenuOpen(false)}>
              {translate(lang, 'nav.schedule')}
            </a>
            <a href="#news" onClick={() => { setMenuOpen(false); markAllNewsSeen(); }}>
              <span>{translate(lang, 'nav.news')}</span>
              {unreadNewsCount > 0 && (
                <span className="nav-badge" aria-label={String(unreadNewsCount)}>
                  {unreadNewsCount}
                </span>
              )}
            </a>
            <a href="#coordinators" onClick={() => setMenuOpen(false)}>
              {translate(lang, 'nav.coordinators')}
            </a>
            <a href="#admit" onClick={() => setMenuOpen(false)}>
              {translate(lang, 'nav.admit')}
            </a>
            <a href="#contact" onClick={() => setMenuOpen(false)}>
              {translate(lang, 'nav.contact')}
            </a>
          </nav>

          <div className="hdr-actions">
            <div className="lang" role="group" aria-label={translate(lang, 'lang.aria')}>
              {(['uz', 'ru', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={lang === code}
                  onClick={() => setLang(code)}
                >
                  {code.toUpperCase()}
                </button>
              ))}
            </div>

            <PWAInstallButton lang={lang} variant="header" />

            <button
              type="button"
              className={`adm-trigger ${isAdmin || teacherAccount ? 'active' : ''}`}
              onClick={openAdminDashboard}
              title={translate(lang, !isAdmin && teacherAccount ? 'teacher.panel.title' : 'adm.panel')}
              aria-label={translate(lang, !isAdmin && teacherAccount ? 'teacher.panel.title' : 'adm.panel')}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span className="adm-trigger-label">
                {translate(lang, !isAdmin && teacherAccount ? 'teacher.panel.btn' : 'adm.btn')}
              </span>
            </button>

            <button
              className="icon-btn"
              type="button"
              aria-label={translate(lang, 'theme.aria')}
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            >
              <Ico name={theme === 'dark' ? 'i-sun' : 'i-moon'} />
            </button>

            <a className="btn top-cta" href="#admit">
              <span>{translate(lang, 'nav.admit')}</span>
              <Ico name="i-arrow" />
            </a>

            <button
              className="icon-btn menu-btn"
              type="button"
              aria-label={translate(lang, 'menu.aria')}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <Ico name="i-menu" />
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* HERO */}
        <HeroSection
          lang={lang}
          teacherCount={teachers.length}
          classCount={classes.length}
          coordinatorCount={COORDINATORS.length}
          reduceMotion={reduceMotion}
        />

        {/* HUB & FINDER */}
        <section className="sec hub" id="hub" style={{ paddingBottom: 'clamp(40px,6vw,72px)' }}>
          <div className="wrap">
            <div className="head">
              <div>
                <span className="eyebrow">{translate(lang, 'hub.eyebrow')}</span>
                <h2>{translate(lang, 'hub.h2')}</h2>
              </div>
              <div className="finder" ref={finderBoxRef}>
                <Ico name="i-search" />
                <label className="sr" htmlFor="finder">
                  {translate(lang, 'search.sr')}
                </label>
                <input
                  id="finder"
                  ref={finderInputRef}
                  type="search"
                  value={finderQuery}
                  onChange={(e) => {
                    setFinderQuery(e.target.value);
                    setFinderOpen(true);
                  }}
                  onFocus={() => setFinderOpen(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && finderResults[0]) {
                      e.preventDefault();
                      setFinderOpen(false);
                      finderResults[0].onSelect();
                    }
                    if (e.key === 'Escape') setFinderOpen(false);
                  }}
                  placeholder={translate(lang, 'hub.ph')}
                  autoComplete="off"
                />
                {finderOpen && finderQuery.trim() && (
                  <ul className="on" role="listbox" aria-label={translate(lang, 'fres.aria')}>
                    {finderResults.length > 0 ? (
                      finderResults.map((res, idx) => (
                        <li key={`${res.kind}-${res.label}-${idx}`}>
                          <button
                            type="button"
                            onClick={() => {
                              setFinderOpen(false);
                              res.onSelect();
                            }}
                          >
                            <span className="fr-k">{res.kind}</span>
                            <span>
                              <b>{res.label}</b>
                              {res.meta && <small>{res.meta}</small>}
                            </span>
                          </button>
                        </li>
                      ))
                    ) : (
                      <li className="fr-none">{translate(lang, 'f.none')}</li>
                    )}
                  </ul>
                )}
              </div>
            </div>

            <div className="hub-grid">
              <a className="hub-card k1" href="#teachers">
                <span className="deco" aria-hidden="true" />
                <span className="deco d2" aria-hidden="true" />
                <div className="hub-tags">
                  <span>{translate(lang, 'sub.mat')}</span>
                  <span>{translate(lang, 'grp.till')}</span>
                  <span>{translate(lang, 'sub.fiz')}</span>
                  <span>{translate(lang, 'grp.bosh')}</span>
                </div>
                <div>
                  <b className="num">{teachers.length}</b>
                  <h3>{translate(lang, 'nav.teachers')}</h3>
                  <p>{translate(lang, 'hub1.p')}</p>
                </div>
                <span className="go">
                  <span>{translate(lang, 'hub1.go')}</span>
                  <i>
                    <Ico name="i-arrow" />
                  </i>
                </span>
              </a>

              <a className="hub-card k2" href="#classes">
                <span className="deco" aria-hidden="true" />
                <span className="deco d2" aria-hidden="true" />
                <div className="hub-tags">
                  <span>{translate(lang, 'hub.tag.range')}</span>
                  <span>{translate(lang, 'hub.tag.tt')}</span>
                </div>
                <div>
                  <b className="num">{classes.length}</b>
                  <h3>{translate(lang, 'nav.classes')}</h3>
                  <p>{translate(lang, 'hub2.p')}</p>
                </div>
                <span className="go">
                  <span>{translate(lang, 'hub2.go')}</span>
                  <i>
                    <Ico name="i-arrow" />
                  </i>
                </span>
              </a>

              <a className="hub-card k3" href="#coordinators">
                <span className="deco" aria-hidden="true" />
                <span className="deco d2" aria-hidden="true" />
                <div className="hub-tags">
                  <span>{translate(lang, 'nav.admit')}</span>
                  <span>{translate(lang, 'tag.stages')}</span>
                  <span>{translate(lang, 'tag.parents')}</span>
                </div>
                <div>
                  <b className="num">{COORDINATORS.length}</b>
                  <h3>{translate(lang, 'nav.coordinators')}</h3>
                  <p>{translate(lang, 'hub3.p')}</p>
                </div>
                <span className="go">
                  <span>{translate(lang, 'hub3.go')}</span>
                  <i>
                    <Ico name="i-arrow" />
                  </i>
                </span>
              </a>
            </div>
          </div>
        </section>

        {/* TEACHERS DIRECTORY */}
        <section className="sec" id="teachers" style={{ paddingTop: 'clamp(40px,6vw,72px)' }}>
          <div className="wrap">
            <div className="head">
              <div>
                <span className="eyebrow">{translate(lang, 'nav.teachers')}</span>
                <h2>{translate(lang, 't.h2')}</h2>
              </div>
              <div className="flex flex-col items-start gap-3">
                <p className="sub">{translate(lang, 't.sub')}</p>
                {isAdmin && (
                  <button type="button" className="btn sm" onClick={openAdminDashboard}>
                    <Pencil className="w-4 h-4" />
                    <span>{translate(lang, 'adm.panel')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="toolbar">
              <div className="chips" role="group" aria-label={translate(lang, 't.chips.aria')}>
                {teacherGroups.map((gr) => (
                  <button
                    key={gr}
                    className="chipf"
                    type="button"
                    aria-pressed={teacherGroup === gr}
                    onClick={() => setTeacherGroup(gr)}
                  >
                    {gr === 'all' ? translate(lang, 'g.all') : translate(lang, gr)}
                  </button>
                ))}
              </div>
              <label className="search">
                <span className="sr">{translate(lang, 't.search.sr')}</span>
                <Ico name="i-search" />
                <input
                  type="search"
                  value={teacherSearch}
                  onChange={(e) => setTeacherSearch(e.target.value)}
                  placeholder={translate(lang, 't.search.ph')}
                  autoComplete="off"
                />
              </label>
            </div>

            <div className="tgrid" aria-live="polite">
              {displayedTeachers.length > 0 ? (
                displayedTeachers.map((t, k) => {
                  const grad = GROUP_GRADIENTS[t.grp] || STAFF_GRADIENTS[k % STAFF_GRADIENTS.length];
                  return (
                    <div key={t.id} className="teacher-wrap">
                      {isAdmin && (
                        <button
                          type="button"
                          className="teacher-edit-fab"
                          onClick={() => openAdminTeacherEditor(t)}
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{translate(lang, 'adm.edit')}</span>
                        </button>
                      )}
                      <button
                        className="card teacher"
                        type="button"
                        onClick={() => setSheet({ type: 'teacher', teacherId: t.id })}
                      >
                        <div className="avatar" style={{ '--g': grad } as React.CSSProperties}>
                          {t.img ? (
                            <img
                              className="ph"
                              src={t.img}
                              alt={t.name}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : null}
                          {t.ini}
                        </div>
                        <h3>{t.name}</h3>
                        <div className="role">
                          {resolveSubjectText(lang, t.subj)}
                          {t.exp != null ? ` · ${formatYears(lang, t.exp)}` : ''}
                        </div>
                        {t.q && (
                          <p className="qt">
                            «{t.q.startsWith('q') ? translate(lang, t.q) : t.q}»
                          </p>
                        )}
                        {(t.home || t.classes || t.certificates.length > 0) && (
                          <div className="teacher-badges">
                            {t.home && (
                              <span className="hr">
                                {translate(lang, 't.hr')} · {t.home}
                              </span>
                            )}
                            {!t.home && t.classes && <span className="hr">{t.classes}</span>}
                            {t.certificates.length > 0 && (
                              <span className="cert-tag">
                                <Award className="w-3 h-3" />
                                <span>{t.certificates.length}</span>
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    </div>
                  );
                })
              ) : (
                <p className="empty">{translate(lang, 't.empty')}</p>
              )}
            </div>

            <div className="more">
              <span className="muted">
                {isTeacherListLimited
                  ? formatTr(lang, 't.note.limited', { n: displayedTeachers.length })
                  : formatTr(lang, 't.note.results', { n: filteredTeachers.length })}
              </span>
              {isTeacherListLimited && filteredTeachers.length > displayedTeachers.length && (
                <button
                  className="btn ghost"
                  type="button"
                  style={{ color: 'var(--ink)' }}
                  onClick={() => setShowAllTeachers(true)}
                >
                  {formatTr(lang, 't.more.all', { n: filteredTeachers.length })}
                </button>
              )}
            </div>
          </div>
        </section>

        {/* CLASSES */}
        <section className="sec reviews" id="classes">
          <div className="wrap">
            <div className="head">
              <div>
                <span className="eyebrow">{translate(lang, 'nav.classes')}</span>
                <h2>{translate(lang, 'hub.tag.range')}</h2>
              </div>
              <p className="sub">{translate(lang, 'c.sub')}</p>
            </div>

            <div className="toolbar">
              <div className="chips" role="group" aria-label={translate(lang, 'c.chips.aria')}>
                {(
                  [
                    ['all', 'c.all'],
                    ['0', 'lv.0'],
                    ['1', 'lv.1'],
                    ['2', 'lv.2'],
                  ] as const
                ).map(([lvl, key]) => (
                  <button
                    key={lvl}
                    className="chipf"
                    type="button"
                    aria-pressed={classLevel === lvl}
                    onClick={() => setClassLevel(lvl)}
                  >
                    {translate(lang, key)}
                  </button>
                ))}
              </div>
              <span className="muted">
                {formatTr(lang, 'c.count', { n: filteredClasses.length })}
              </span>
            </div>

            <div className="cgrid" aria-live="polite">
              {filteredClasses.map((c, k) => {
                const pct = Math.round((c.st / c.cap) * 100);
                const homeTeacher = c.homeTeacherId ? teacherById.get(c.homeTeacherId) : null;
                return (
                  <button
                    key={c.id}
                    className={`cc lv${c.lv}`}
                    type="button"
                    onClick={() => setSheet({ type: 'class', classId: c.id })}
                  >
                    <span className="cc-top">
                      <span className="big">
                        {c.g}
                        <em>-{c.L}</em>
                      </span>
                      <span className="rgw">
                        <svg className="rg" viewBox="0 0 36 36" aria-hidden="true">
                          <circle className="bg" cx="18" cy="18" r="15.9" />
                          <circle
                            className="fg"
                            cx="18"
                            cy="18"
                            r="15.9"
                            pathLength="100"
                            style={{ '--off': 100 - pct } as React.CSSProperties}
                          />
                        </svg>
                        <i>{c.st}</i>
                      </span>
                    </span>
                    <span className="cc-h">{translate(lang, 't.hr')}</span>
                    <b>{homeTeacher ? homeTeacher.name : '—'}</b>
                    <span className="cc-m">
                      {formatStudents(lang, c.st)}
                      {c.room ? ` · ${formatRoom(lang, c.room)}` : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* TIMETABLE (JADVAL) */}
        <ScheduleSection
          lang={lang}
          classes={classes}
          teachers={teachers}
          isAdmin={isAdmin}
          canEditSchedule={isAdmin || Boolean(teacherAccount)}
          onEditSchedule={(classId) => {
            setScheduleEditorClassId(classId);
            setScheduleEditorOpen(true);
          }}
          onOpenTeacher={(teacherId) => setSheet({ type: 'teacher', teacherId })}
          onToast={showToast}
        />

        {/* NEWS & ANNOUNCEMENTS (YANGILIKLAR) */}
        <NewsSection
          lang={lang}
          news={news}
          isAdmin={isAdmin}
          notificationsEnabled={notificationsEnabled}
          onEnableNotifications={() => void handleEnableNotifications()}
          onOpenAdminNews={openAdminCreateNews}
          onEditNews={openAdminEditNews}
          onMarkAllSeen={markAllNewsSeen}
        />

        {/* COORDINATORS */}
        <section className="sec" id="coordinators">
          <div className="wrap">
            <div className="head">
              <div>
                <span className="eyebrow">{translate(lang, 'nav.coordinators')}</span>
                <h2>{translate(lang, 'co.h2')}</h2>
              </div>
              <p className="sub">{translate(lang, 'co.sub')}</p>
            </div>

            <div className="cogrid">
              {CO_ORDER.map((oi, k) => {
                const x = COORDINATORS[oi];
                const isOpen = Boolean(openCoords[oi]);
                const isFlashing = flashCoord === oi;
                return (
                  <article
                    key={x.name}
                    className={`card co ${isOpen ? 'open' : ''} ${isFlashing ? 'flash' : ''}`}
                    id={`co-${oi}`}
                  >
                    <div className="co-top">
                      <div
                        className="avatar co-av"
                        style={{ '--g': CO_GRADIENTS[k % CO_GRADIENTS.length] } as React.CSSProperties}
                      >
                        {x.ini}
                      </div>
                      <span className="tag">{translate(lang, x.scope)}</span>
                    </div>
                    <h3>{x.name}</h3>
                    <p className="role">{translate(lang, x.role)}</p>
                    <p className="muted">
                      {formatRoom(lang, x.room)} · {translate(lang, `day.${x.hdays}`)} {x.htime}
                    </p>
                    <div className="duties">
                      <ul>
                        {x.duties.map((d) => (
                          <li key={d}>{translate(lang, d)}</li>
                        ))}
                      </ul>
                    </div>
                    <button
                      className="tg"
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setOpenCoords((prev) => ({ ...prev, [oi]: !prev[oi] }))
                      }
                    >
                      <span>{translate(lang, 'co.duties')}</span>
                      <Ico name="i-plus" />
                    </button>
                  </article>
                );
              })}
            </div>

            <div className="org" aria-label={translate(lang, 'org.cap')}>
              <span className="org-cap">{translate(lang, 'org.cap')}</span>
              <div className="org-row">
                <div className="node top">{translate(lang, 'org.dir')}</div>
              </div>
              <div className="org-line" />
              <div className="org-row">
                <div className="node">{translate(lang, 'org.dep1')}</div>
                <div className="node">{translate(lang, 'org.dep2')}</div>
              </div>
              <div className="org-line" />
              <div className="org-row">
                {CO_ORDER.map((oi) => (
                  <button
                    key={oi}
                    className="node link"
                    type="button"
                    onClick={() => focusCoordinator(oi)}
                  >
                    {translate(lang, COORDINATORS[oi].s)}
                  </button>
                ))}
              </div>
              <div className="org-line" />
              <div className="org-row">
                <a className="node link" href="#classes">
                  {formatTr(lang, 'org.hr_count', { n: classes.length })}
                </a>
              </div>
              <div className="org-line" />
              <div className="org-row">
                <a className="node link" href="#teachers">
                  {formatTr(lang, 'org.tcount', { n: teachers.length })}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ADMISSION */}
        <section className="sec admit" id="admit">
          <div className="wrap admit-grid">
            <div>
              <span className="eyebrow">{translate(lang, 'nav.admit')}</span>
              <h2
                style={{
                  fontSize: 'clamp(2rem,4.8vw,3.8rem)',
                  fontWeight: 800,
                  margin: '14px 0 16px',
                }}
              >
                {translate(lang, 'a.h2')}
              </h2>
              <p style={{ color: 'var(--band-muted)', maxWidth: '48ch' }}>
                {translate(lang, 'a.p')}
              </p>
              <ol className="steps">
                <li>
                  <div>
                    <b>{translate(lang, 's1.t')}</b>
                    <span>{translate(lang, 's1.d')}</span>
                  </div>
                </li>
                <li>
                  <div>
                    <b>{translate(lang, 's2.t')}</b>
                    <span>{translate(lang, 's2.d')}</span>
                  </div>
                </li>
                <li>
                  <div>
                    <b>{translate(lang, 's3.t')}</b>
                    <span>{translate(lang, 's3.d')}</span>
                  </div>
                </li>
                <li>
                  <div>
                    <b>{translate(lang, 's4.t')}</b>
                    <span>{translate(lang, 's4.d')}</span>
                  </div>
                </li>
              </ol>
            </div>

            <div className="form">
              {!admDoneRef ? (
                <form onSubmit={(e) => void handleAdmissionSubmit(e)} noValidate>
                  <h3>{translate(lang, 'form.h3')}</h3>
                  <p className="muted">{translate(lang, 'form.p')}</p>

                  {admServerError && (
                    <div
                      role="alert"
                      className="mt-4 p-3.5 rounded-2xl border border-[var(--coral)] bg-red-500/10 text-sm text-[var(--coral)] font-medium"
                    >
                      {admServerError}
                    </div>
                  )}

                  <div className={`fld ${admErrors.name ? 'bad' : ''}`}>
                    <label htmlFor="name">{translate(lang, 'f.name')}</label>
                    <input
                      id="name"
                      value={admName}
                      onChange={(e) => setAdmName(e.target.value)}
                      autoComplete="name"
                      placeholder={translate(lang, 'f.name.ph')}
                    />
                    <span className="err">{admErrors.name || ''}</span>
                  </div>

                  <div className="row2">
                    <div className={`fld ${admErrors.phone ? 'bad' : ''}`}>
                      <label htmlFor="phone">{translate(lang, 'f.phone')}</label>
                      <input
                        id="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={admPhone}
                        onChange={(e) => setAdmPhone(e.target.value)}
                        placeholder={translate(lang, 'f.phone.ph')}
                      />
                      <span className="err">{admErrors.phone || ''}</span>
                    </div>
                    <div className={`fld ${admErrors.cls ? 'bad' : ''}`}>
                      <label htmlFor="cls">{translate(lang, 'f.cls')}</label>
                      <select
                        id="cls"
                        value={admCls}
                        onChange={(e) => setAdmCls(e.target.value)}
                      >
                        <option value="">{translate(lang, 'cls.pick')}</option>
                        {Array.from({ length: 11 }, (_, idx) => idx + 1).map((n) => (
                          <option key={n} value={String(n)}>
                            {formatTr(lang, 'cls.opt', { n })}
                          </option>
                        ))}
                      </select>
                      <span className="err">{admErrors.cls || ''}</span>
                    </div>
                  </div>

                  <div className="fld">
                    <label htmlFor="msg">{translate(lang, 'f.msg')}</label>
                    <textarea
                      id="msg"
                      rows={3}
                      value={admMsg}
                      onChange={(e) => setAdmMsg(e.target.value)}
                      placeholder={translate(lang, 'f.msg.ph')}
                    />
                  </div>

                  <button className="btn" type="submit" disabled={admSubmitting}>
                    <span>{translate(lang, admSubmitting ? 'f.sending' : 'f.submit')}</span>
                    <Ico name="i-arrow" />
                  </button>
                  <p className="note">{translate(lang, 'f.note')}</p>
                </form>
              ) : (
                <div className="done" role="status">
                  <div className="tick">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </div>
                  <h3>{translate(lang, 'done.h3')}</h3>
                  <p className="muted" style={{ marginTop: '8px' }}>
                    <span>{translate(lang, 'done.pre')}</span> <b>{admDoneRef}</b>
                    <span>{translate(lang, 'done.post')}</span>
                  </p>
                  <button
                    className="btn ghost"
                    type="button"
                    style={{ marginTop: '20px', width: 'auto', color: 'var(--ink)' }}
                    onClick={() => {
                      setAdmDoneRef(null);
                      setAdmName('');
                      setAdmPhone('');
                      setAdmCls('');
                      setAdmMsg('');
                    }}
                  >
                    {translate(lang, 'done.again')}
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* CONTACT */}
        <section className="sec" id="contact" style={{ paddingTop: 'clamp(52px,7vw,92px)' }}>
          <div className="wrap">
            <div className="head">
              <div>
                <span className="eyebrow">{translate(lang, 'nav.contact')}</span>
                <h2>{translate(lang, 'ct.h2')}</h2>
              </div>
            </div>
            <div className="contact">
              <div className="card cbox">
                <div className="ic">
                  <Ico name="i-pin" />
                </div>
                <h3>{translate(lang, 'ct.addr.h3')}</h3>
                <div className="val">{translate(lang, 'ct.addr.v')}</div>
                <span className="muted">{translate(lang, 'ct.addr.note')}</span>
              </div>

              <div className="card cbox">
                <div className="ic">
                  <Ico name="i-phone" />
                </div>
                <h3>{translate(lang, 'ct.phone.h3')}</h3>
                <div className="val">
                  <a href="tel:+998970074011" className="hover:underline">
                    +998 97 007 40 11
                  </a>
                  <button
                    className="copy"
                    type="button"
                    onClick={() => void handleCopy('+998970074011')}
                  >
                    {translate(lang, 'ct.copy')}
                  </button>
                </div>
                <span className="muted">{translate(lang, 'ct.phone.note')}</span>
              </div>

              <div className="card cbox">
                <div className="ic">
                  <Ico name="i-mail" />
                </div>
                <h3>{translate(lang, 'ct.mail.h3')}</h3>
                <div className="val">
                  <a href="mailto:elyorbe911@gmail.com" className="hover:underline break-all">
                    elyorbe911@gmail.com
                  </a>
                  <button
                    className="copy"
                    type="button"
                    onClick={() => void handleCopy('elyorbe911@gmail.com')}
                  >
                    {translate(lang, 'ct.copy')}
                  </button>
                </div>
                <span className="muted">{translate(lang, 'ct.mail.note')}</span>
              </div>
            </div>
          </div>
        </section>

        {/* MOBILE APP / APK DOWNLOAD */}
        <AppDownloadSection lang={lang} />
      </main>

      {/* FOOTER */}
      <footer className="footer">
        <div className="wrap">
          <div className="foot-grid">
            <div>
              <a className="brand" href="#top" style={{ padding: 0, color: '#fff' }}>
                <span className="logo">
                  <Ico name="i-cap" style={{ width: 22, height: 22 }} />
                </span>
                <span>{translate(lang, 'brand.name')}</span>
              </a>
              <p style={{ marginTop: '14px' }}>{translate(lang, 'ft.about')}</p>
            </div>
            <div>
              <h4>{translate(lang, 'ft.h4a')}</h4>
              <a href="#teachers">{translate(lang, 'nav.teachers')}</a>
              <a href="#classes">{translate(lang, 'nav.classes')}</a>
              <a href="#schedule">{translate(lang, 'nav.schedule')}</a>
              <a href="#news">{translate(lang, 'nav.news')}</a>
              <a href="#coordinators">{translate(lang, 'nav.coordinators')}</a>
            </div>
            <div>
              <h4>{translate(lang, 'nav.contact')}</h4>
              <a href="tel:+998970074011">+998 97 007 40 11</a>
              <a href="mailto:elyorbe911@gmail.com">elyorbe911@gmail.com</a>
              <a href="#admit">{translate(lang, 'form.h3')}</a>
              <a href="#contact">{translate(lang, 'ft.addrphone')}</a>
              <a href="#app-download">{translate(lang, 'ft.app')}</a>
            </div>
          </div>
        </div>
        <div className="copyline">
          <div
            className="wrap"
            style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}
          >
            <span>{translate(lang, 'ft.copy')}</span>
            <span>{translate(lang, 'ft.demo')}</span>
          </div>
        </div>
      </footer>

      <button
        ref={toTopRef}
        className="totop"
        type="button"
        aria-label={translate(lang, 'totop.aria')}
        onClick={() => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })}
      >
        <Ico name="i-arrow" />
      </button>

      <div className={`toast ${toastOn ? 'on' : ''}`} role="status" aria-live="polite">
        {toastMsg}
      </div>

      {/* DETAIL SLIDE-OVER SHEET */}
      <TeacherAndClassSheets
        lang={lang}
        sheet={sheet}
        teachers={teachers}
        classes={classes}
        isAdmin={isAdmin}
        editableTeacherId={teacherAccount?.teacherId || null}
        canEditSchedule={isAdmin || Boolean(teacherAccount)}
        onClose={() => setSheet(null)}
        onOpenTeacher={(teacherId) => setSheet({ type: 'teacher', teacherId })}
        onOpenClass={(classId) => setSheet({ type: 'class', classId })}
        onFocusCoordinator={focusCoordinator}
        onEditTeacher={openAdminTeacherEditor}
        onEditSchedule={(classId) => {
          setSheet(null);
          setScheduleEditorClassId(classId);
          setScheduleEditorOpen(true);
        }}
        onToast={showToast}
      />

      {/* ANIMATED ADMIN & TEACHER LOGIN VIEW */}
      <AdminLoginView
        lang={lang}
        open={adminModalOpen && !isAdmin && !teacherAccount}
        user={user}
        isAdmin={isAdmin}
        hasTeacherAccess={Boolean(teacherAccount)}
        authLoading={authLoading}
        authStatus={authStatus}
        teacherCount={teachers.length}
        classCount={classes.length}
        onClose={() => setAdminModalOpen(false)}
      />

      {/* ADMIN & TEACHER PORTAL MODAL (loaded only for authenticated admin/teacher) */}
      {(isAdmin || Boolean(teacherAccount)) && (
        <Suspense fallback={null}>
          <AdminModal
            lang={lang}
            open={adminModalOpen}
            user={user}
            isAdmin={isAdmin}
            teacherAccount={teacherAccount}
            authLoading={authLoading}
            teachers={teachers}
            news={news}
            persistedCount={persistedCount}
            initialTeacher={adminInitialTeacher}
            initialTab={adminInitialTab}
            initialNewsItem={adminInitialNews}
            initialCreateNews={adminCreateNews}
            onClose={() => setAdminModalOpen(false)}
            onSignIn={handleAdminSignIn}
            onSignOut={handleAdminSignOut}
            onToast={showToast}
            onOpenScheduleEditor={() => {
              if (!isAdmin && teacherAccount) {
                const ownHome = teachers.find((t) => t.id === teacherAccount.teacherId)?.home;
                if (ownHome) {
                  setScheduleEditorClassId(ownHome);
                }
              }
              setAdminModalOpen(false);
              setScheduleEditorOpen(true);
            }}
          />
        </Suspense>
      )}

      {/* ADMIN & TEACHER SCHEDULE EDITOR MODAL */}
      {(isAdmin || Boolean(teacherAccount)) && user && (
        <ScheduleEditorModal
          lang={lang}
          open={scheduleEditorOpen}
          initialClassId={scheduleEditorClassId}
          schedules={schedules}
          uid={user.uid}
          onClose={() => setScheduleEditorOpen(false)}
          onToast={showToast}
        />
      )}

      {/* REAL-TIME NEWS NOTIFICATION ALERT */}
      <NewsNotificationToast
        lang={lang}
        item={newsAlert}
        onRead={() => {
          markAllNewsSeen();
          document.getElementById('news')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onDismiss={() => markAllNewsSeen()}
      />

      {/* MOBILE PWA INSTALL BANNER & OFFLINE INDICATOR */}
      <PWAInstallButton lang={lang} variant="banner" />
      <OfflineIndicator lang={lang} />
    </>
  );
}
