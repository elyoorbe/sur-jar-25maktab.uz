import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  CalendarDays,
  Camera,
  Check,
  Copy,
  Database,
  Download,
  Inbox,
  KeyRound,
  LogIn,
  LogOut,
  Newspaper,
  Pencil,
  Phone,
  Pin,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ALL_CLASS_IDS,
  getInitials,
  resolveSubjectText,
  SUBJECT_GROUPS,
  SUBJECT_OPTIONS,
} from '../data/schoolData';
import { TEACHER_PHOTOS } from '../data/teacherPhotos';
import { formatTr, translate } from '../data/translations';
import {
  deleteAdmissionRecord,
  subscribeAdmissions,
  updateAdmissionStatus,
} from '../services/admissionsService';
import {
  createNewsId,
  deleteNewsFromFirestore,
  saveNewsToFirestore,
} from '../services/newsService';
import {
  changeOwnPassword,
  PortalUser,
  refreshAdminOverview,
  refreshPortalSnapshot,
} from '../services/d1Client';
import {
  addDelegatedAdmin,
  createNewTeacherId,
  deleteTeacherFromFirestore,
  provisionTeacherAccount,
  provisionTeacherAccountsBatch,
  removeDelegatedAdmin,
  saveTeacherToFirestore,
  subscribeDelegatedAdmins,
  subscribeTeacherAccounts,
  syncBaselineTeachersToFirestore,
} from '../services/teachersService';
import {
  AdmissionRecord,
  AdmissionStatus,
  Certificate,
  DelegatedAdminRecord,
  Lang,
  NewsCategory,
  NewsItem,
  TeacherAccountRecord,
  TeacherRecord,
} from '../types/school';
import { compressImageToDataUrl, normalizeSafeUrl } from '../utils/imageCompress';
import {
  buildTeacherCredentialsList,
  buildTeacherDefaultPassword,
  generateTeacherRandomCode,
} from '../utils/adminCredentialProvisioner';

const sharedTeacherEntropyMap = new Map<string, string>();
const sharedIssuedPasswords: Record<string, string> = {};

type DashboardFilter = 'all' | 'withClass' | 'withCert' | 'incomplete';
type LoginFilter = 'all' | 'active' | 'pending';
export type AdminSectionTab = 'teachers' | 'logins' | 'news' | 'admissions';

export function AdminModal({
  lang,
  open,
  user,
  isAdmin,
  teacherAccount = null,
  authLoading,
  teachers,
  news,
  persistedCount,
  initialTeacher,
  initialTab,
  initialNewsItem,
  initialCreateNews,
  onClose,
  onSignIn,
  onSignOut,
  onToast,
  onOpenScheduleEditor,
}: {
  lang: Lang;
  open: boolean;
  user: PortalUser | null;
  isAdmin: boolean;
  teacherAccount?: TeacherAccountRecord | null;
  authLoading: boolean;
  teachers: TeacherRecord[];
  news: NewsItem[];
  persistedCount: number;
  initialTeacher: TeacherRecord | null;
  initialTab?: AdminSectionTab;
  initialNewsItem?: NewsItem | null;
  initialCreateNews?: boolean;
  onClose: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onToast: (msg: string) => void;
  onOpenScheduleEditor?: () => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<DashboardFilter>('all');
  const [editing, setEditing] = useState<TeacherRecord | null>(null);
  const [isNewTeacher, setIsNewTeacher] = useState(false);

  // Editor form states
  const [name, setName] = useState('');
  const [subjSelect, setSubjSelect] = useState('sub.teacher');
  const [customSubj, setCustomSubj] = useState('');
  const [grp, setGrp] = useState('');
  const [exp, setExp] = useState('');
  const [cat, setCat] = useState('');
  const [room, setRoom] = useState('');
  const [home, setHome] = useState('');
  const [classesStr, setClassesStr] = useState('');
  const [education, setEducation] = useState('');
  const [about, setAbout] = useState('');
  const [quote, setQuote] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const [certificates, setCertificates] = useState<Certificate[]>([]);

  // Certificate draft state
  const [certEditingId, setCertEditingId] = useState<string | null>(null);
  const [certTitle, setCertTitle] = useState('');
  const [certIssuer, setCertIssuer] = useState('');
  const [certDate, setCertDate] = useState('');
  const [certUrl, setCertUrl] = useState('');
  const [certUploading, setCertUploading] = useState(false);

  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [formError, setFormError] = useState('');

  // Delegated admins state (super admin only)
  const isBootstrappedAdmin = user?.role === 'super_admin';
  const [showAdminsPanel, setShowAdminsPanel] = useState(false);
  const [delegatedAdmins, setDelegatedAdmins] = useState<DelegatedAdminRecord[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminPanelError, setAdminPanelError] = useState('');

  // Link/update password state for signed-in admin
  const [showSetPassPanel, setShowSetPassPanel] = useState(false);
  const [newAccountPass, setNewAccountPass] = useState('');
  const [setPassBusy, setSetPassBusy] = useState(false);
  const [setPassError, setSetPassError] = useState('');

  // Teacher logins management (admin only) & teacher self-service mode
  const isTeacherMode = Boolean(!isAdmin && teacherAccount);
  const [teacherAccounts, setTeacherAccounts] = useState<TeacherAccountRecord[]>([]);
  const [loginSearch, setLoginSearch] = useState('');
  const [loginFilter, setLoginFilter] = useState<LoginFilter>('all');
  const [provisioningId, setProvisioningId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [loginPanelError, setLoginPanelError] = useState('');
  const [secretSuffix, setSecretSuffix] = useState('');
  const [copiedLoginId, setCopiedLoginId] = useState<string | null>(null);
  const [issuedPasswords, setIssuedPasswords] = useState<Record<string, string>>(() => ({
    ...sharedIssuedPasswords,
  }));
  const bulkAbortRef = useRef(false);

  // Admissions tab state
  const [activeTab, setActiveTab] = useState<AdminSectionTab>('teachers');
  const [admissions, setAdmissions] = useState<AdmissionRecord[]>([]);
  const [admissionBusyId, setAdmissionBusyId] = useState<string | null>(null);

  // News editor states
  const [editingNews, setEditingNews] = useState<NewsItem | null>(null);
  const [isNewNews, setIsNewNews] = useState(false);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsCategory, setNewsCategory] = useState<NewsCategory>('announcement');
  const [newsAuthor, setNewsAuthor] = useState('25-maktab');
  const [newsSummary, setNewsSummary] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsImageUrl, setNewsImageUrl] = useState('');
  const [newsPinned, setNewsPinned] = useState(false);
  const [newsImgUploading, setNewsImgUploading] = useState(false);
  const [newsBusy, setNewsBusy] = useState(false);
  const [newsError, setNewsError] = useState('');

  useEffect(() => {
    if (!open || !isBootstrappedAdmin) return;
    const unsub = subscribeDelegatedAdmins(
      (list) => setDelegatedAdmins(list),
      () => {
        // ignore transient subscription errors
      }
    );
    return unsub;
  }, [open, isBootstrappedAdmin]);

  useEffect(() => {
    if (!open || !isAdmin) return;
    const unsub = subscribeAdmissions(
      (list) => setAdmissions(list),
      () => {
        // ignore transient errors
      }
    );
    return unsub;
  }, [open, isAdmin]);

  useEffect(() => {
    if (!open || !isAdmin) return;
    const unsub = subscribeTeacherAccounts(
      (list) => setTeacherAccounts(list),
      () => {
        // ignore transient errors
      }
    );
    return unsub;
  }, [open, isAdmin]);

  const loadTeacherIntoEditor = (t: TeacherRecord, isNew = false) => {
    setEditingNews(null);
    setEditing(t);
    setIsNewTeacher(isNew);
    setName(t.name);
    const isKnownSubj = (SUBJECT_OPTIONS as readonly string[]).includes(t.subj);
    if (isKnownSubj || !t.subj) {
      setSubjSelect(t.subj || 'sub.teacher');
      setCustomSubj('');
    } else {
      setSubjSelect('__custom__');
      setCustomSubj(t.subj);
    }
    setGrp(t.grp || '');
    setExp(t.exp != null ? String(t.exp) : '');
    setCat(t.cat || '');
    setRoom(t.room || '');
    setHome(t.home || '');
    setClassesStr(t.classes || '');
    setEducation(t.education || '');
    setAbout(t.about || '');
    setQuote(t.q || '');
    setPhotoUrl(t.photoUrl || '');
    setCertificates(t.certificates ? [...t.certificates] : []);
    setCertEditingId(null);
    setCertTitle('');
    setCertIssuer('');
    setCertDate('');
    setCertUrl('');
    setFormError('');
  };

  const loadNewsIntoEditor = (item: NewsItem | null, createNew = false) => {
    setEditing(null);
    setActiveTab('news');
    setIsNewNews(createNew);
    setNewsError('');
    if (createNew || !item) {
      const blank: NewsItem = {
        id: createNewsId(),
        title: '',
        summary: '',
        content: '',
        category: 'announcement',
        imageUrl: '',
        pinned: false,
        authorName: user?.displayName || translate(lang, 'brand.name'),
        createdBy: user?.uid || '',
        createdAtMillis: Date.now(),
      };
      setEditingNews(blank);
      setNewsTitle('');
      setNewsCategory('announcement');
      setNewsAuthor(blank.authorName);
      setNewsSummary('');
      setNewsContent('');
      setNewsImageUrl('');
      setNewsPinned(false);
    } else {
      setEditingNews(item);
      setNewsTitle(item.title);
      setNewsCategory(item.category);
      setNewsAuthor(item.authorName || translate(lang, 'brand.name'));
      setNewsSummary(item.summary || '');
      setNewsContent(item.content || '');
      setNewsImageUrl(item.imageUrl || '');
      setNewsPinned(Boolean(item.pinned));
    }
  };

  const ownTeacher = useMemo(
    () =>
      teacherAccount
        ? teachers.find((t) => t.id === teacherAccount.teacherId) || null
        : null,
    [teachers, teacherAccount]
  );

  useEffect(() => {
    if (!open) {
      bulkAbortRef.current = true;
      return;
    }
    if (isTeacherMode) {
      if (ownTeacher) {
        loadTeacherIntoEditor(ownTeacher, false);
      } else {
        setEditing(null);
      }
      setEditingNews(null);
      setShowSetPassPanel(false);
      return;
    }
    if (initialTeacher) {
      loadTeacherIntoEditor(initialTeacher, false);
    } else if (initialNewsItem) {
      loadNewsIntoEditor(initialNewsItem, false);
    } else if (initialCreateNews) {
      loadNewsIntoEditor(null, true);
    } else {
      setEditing(null);
      setEditingNews(null);
      setIsNewTeacher(false);
      setFormError('');
      setNewsError('');
      if (initialTab) {
        setActiveTab(initialTab);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, isTeacherMode, ownTeacher?.id, initialTeacher, initialNewsItem, initialCreateNews, initialTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const homeroomOwnerMap = useMemo(() => {
    const map = new Map<string, TeacherRecord>();
    teachers.forEach((t) => {
      if (t.home) map.set(t.home, t);
    });
    return map;
  }, [teachers]);

  const stats = useMemo(() => {
    let homerooms = 0;
    let totalCerts = 0;
    teachers.forEach((t) => {
      if (t.home) homerooms++;
      totalCerts += t.certificates.length;
    });
    return {
      total: teachers.length,
      homerooms,
      totalCerts,
      persistedCount,
    };
  }, [teachers, persistedCount]);

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (filter === 'withClass' && !t.home && !t.classes) return false;
      if (filter === 'withCert' && t.certificates.length === 0) return false;
      if (filter === 'incomplete' && (t.home || t.classes || t.certificates.length > 0)) {
        return false;
      }
      if (!q) return true;
      const haystack = `${t.name} ${resolveSubjectText(lang, t.subj)} ${t.home} ${t.classes}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [teachers, search, filter, lang]);

  const selectedClassSet = useMemo(() => {
    return new Set(
      classesStr
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    );
  }, [classesStr]);

  const toggleTaughtClass = (clsId: string) => {
    const list = classesStr
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const exists = list.includes(clsId);
    const next = exists ? list.filter((c) => c !== clsId) : [...list, clsId];
    setClassesStr(next.join(', '));
  };

  const handleTeacherPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPhotoUploading(true);
    setFormError('');
    try {
      const compressed = await compressImageToDataUrl(file, 44000, 360);
      setPhotoUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Rasm yuklashda xatolik');
    } finally {
      setPhotoUploading(false);
    }
  };

  const handleCertFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCertUploading(true);
    setFormError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setCertUrl(compressed);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Rasm yuklashda xatolik');
    } finally {
      setCertUploading(false);
    }
  };

  const handleNewsImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNewsImgUploading(true);
    setNewsError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setNewsImageUrl(compressed);
    } catch (err) {
      setNewsError(err instanceof Error ? err.message : 'Rasm yuklashda xatolik');
    } finally {
      setNewsImgUploading(false);
    }
  };

  const handleAddOrUpdateCertificate = () => {
    const normalizedUrl = normalizeSafeUrl(certUrl).slice(0, 45000);
    const cleanTitle =
      certTitle.trim() ||
      (normalizedUrl || certIssuer.trim() ? translate(lang, 't.certificate') : '');
    if (!cleanTitle) {
      setFormError(translate(lang, 'adm.cert.title'));
      return;
    }
    if (!certEditingId && certificates.length >= 15) {
      setFormError(translate(lang, 'adm.cert.max'));
      return;
    }
    setFormError('');
    const nextCert: Certificate = {
      id: certEditingId || `cert-${Date.now().toString(36)}`,
      title: cleanTitle.slice(0, 200),
      issuer: certIssuer.trim().slice(0, 200),
      date: certDate.trim().slice(0, 40),
      url: normalizedUrl,
    };

    if (certEditingId) {
      setCertificates((prev) => prev.map((c) => (c.id === certEditingId ? nextCert : c)));
    } else {
      setCertificates((prev) => [...prev, nextCert]);
    }

    setCertEditingId(null);
    setCertTitle('');
    setCertIssuer('');
    setCertDate('');
    setCertUrl('');
  };

  const handleEditCertificate = (cert: Certificate) => {
    setCertEditingId(cert.id);
    setCertTitle(cert.title);
    setCertIssuer(cert.issuer);
    setCertDate(cert.date);
    setCertUrl(cert.url);
  };

  const handleRemoveCertificate = (certId: string) => {
    setCertificates((prev) => prev.filter((c) => c.id !== certId));
    if (certEditingId === certId) {
      setCertEditingId(null);
      setCertTitle('');
      setCertIssuer('');
      setCertDate('');
      setCertUrl('');
    }
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editing) return;
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setFormError(translate(lang, 'err.name'));
      return;
    }

    const finalSubj =
      subjSelect === '__custom__' ? customSubj.trim() || 'sub.teacher' : subjSelect;

    // Auto-commit pending certificate edits or unsubmitted draft fields so certificates are never silently dropped
    let finalCerts = certificates.map((c) => ({
      ...c,
      title: (c.title || translate(lang, 't.certificate')).trim().slice(0, 200),
      issuer: (c.issuer || '').trim().slice(0, 200),
      date: (c.date || '').trim().slice(0, 40),
      url: normalizeSafeUrl(c.url || '').slice(0, 45000),
    }));

    const hasDraftCert = Boolean(
      certTitle.trim() || certUrl.trim() || certIssuer.trim() || certDate.trim()
    );
    if (certEditingId) {
      const normalizedDraftUrl = normalizeSafeUrl(certUrl).slice(0, 45000);
      const editedCert: Certificate = {
        id: certEditingId,
        title: (certTitle.trim() || translate(lang, 't.certificate')).slice(0, 200),
        issuer: certIssuer.trim().slice(0, 200),
        date: certDate.trim().slice(0, 40),
        url: normalizedDraftUrl,
      };
      finalCerts = finalCerts.map((c) => (c.id === certEditingId ? editedCert : c));
    } else if (hasDraftCert && finalCerts.length < 15) {
      const normalizedDraftUrl = normalizeSafeUrl(certUrl).slice(0, 45000);
      finalCerts.push({
        id: `cert-${Date.now().toString(36)}`,
        title: (certTitle.trim() || translate(lang, 't.certificate')).slice(0, 200),
        issuer: certIssuer.trim().slice(0, 200),
        date: certDate.trim().slice(0, 40),
        url: normalizedDraftUrl,
      });
    }

    const parsedExp = exp.trim() === '' ? null : Number(exp);
    const updatedTeacher: TeacherRecord = {
      ...editing,
      name: isTeacherMode ? editing.name : cleanName,
      ini: isTeacherMode ? editing.ini || getInitials(editing.name) : getInitials(cleanName),
      subj: finalSubj,
      grp,
      exp: parsedExp !== null && Number.isFinite(parsedExp) ? Math.max(0, Math.min(80, Math.round(parsedExp))) : null,
      cat,
      home: isTeacherMode ? editing.home : home,
      classes: classesStr.trim(),
      room: room.trim(),
      education: education.trim(),
      about: about.trim(),
      q: quote.trim(),
      photoUrl: photoUrl === 'none' ? 'none' : normalizeSafeUrl(photoUrl).slice(0, 45000),
      certificates: finalCerts,
    };

    const prevOwner =
      !isTeacherMode && updatedTeacher.home ? homeroomOwnerMap.get(updatedTeacher.home) || null : null;

    setSaving(true);
    setFormError('');
    try {
      await saveTeacherToFirestore(
        updatedTeacher,
        user.uid,
        prevOwner && prevOwner.id !== updatedTeacher.id ? prevOwner : null
      );
      onToast(translate(lang, 'adm.saved'));
      if (isTeacherMode) {
        onClose();
      } else {
        setEditing(null);
        setIsNewTeacher(false);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Saqlashda xatolik');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTeacher = async () => {
    if (!editing || !isAdmin) return;
    setSaving(true);
    setFormError('');
    try {
      await deleteTeacherFromFirestore(editing.id);
      onToast(translate(lang, 'adm.deleted'));
      setEditing(null);
      setIsNewTeacher(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "O'chirishda xatolik");
    } finally {
      setSaving(false);
    }
  };

  const handleSeedAll = async () => {
    if (!user || !isAdmin) return;
    setSyncing(true);
    try {
      await syncBaselineTeachersToFirestore(teachers, user.uid);
      onToast(translate(lang, 'adm.seed.done'));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Sinxronlashda xatolik');
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateNewTeacher = () => {
    const newId = createNewTeacherId(teachers);
    const blank: TeacherRecord = {
      id: newId,
      order: teachers.length,
      name: '',
      ini: '',
      subj: 'sub.teacher',
      grp: '',
      exp: null,
      cat: '',
      home: '',
      classes: '',
      room: '',
      q: '',
      about: '',
      education: '',
      photoUrl: '',
      certificates: [],
      isPersisted: false,
    };
    loadTeacherIntoEditor(blank, true);
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isBootstrappedAdmin) return;
    setAdminBusy(true);
    setAdminPanelError('');
    try {
      await addDelegatedAdmin(newAdminEmail, newAdminPass);
      setNewAdminEmail('');
      setNewAdminPass('');
      onToast(translate(lang, 'adm.admins.added'));
    } catch (err) {
      setAdminPanelError(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleRemoveAdmin = async (targetUid: string) => {
    if (!isBootstrappedAdmin) return;
    setAdminBusy(true);
    setAdminPanelError('');
    try {
      await removeDelegatedAdmin(targetUid);
      onToast(translate(lang, 'adm.admins.removed'));
    } catch (err) {
      setAdminPanelError(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleSetAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (newAccountPass.length < 6) {
      setSetPassError(translate(lang, 'login.err.passlen'));
      return;
    }
    setSetPassBusy(true);
    setSetPassError('');
    try {
      await changeOwnPassword(newAccountPass);
      setNewAccountPass('');
      setShowSetPassPanel(false);
      onToast(translate(lang, 'adm.setpass.done'));
    } catch (err) {
      setSetPassError(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setSetPassBusy(false);
    }
  };

  const newAdmissionsCount = useMemo(
    () => admissions.filter((a) => a.status === 'new').length,
    [admissions]
  );

  const handleAdmissionStatusChange = async (id: string, status: AdmissionStatus) => {
    setAdmissionBusyId(id);
    try {
      await updateAdmissionStatus(id, status);
      onToast(translate(lang, 'adm.saved'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setAdmissionBusyId(null);
    }
  };

  const handleDeleteAdmission = async (id: string) => {
    setAdmissionBusyId(id);
    try {
      await deleteAdmissionRecord(id);
      onToast(translate(lang, 'adm.deleted'));
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setAdmissionBusyId(null);
    }
  };

  const handleSaveNews = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !editingNews) return;
    if (newsTitle.trim().length < 3) {
      setNewsError(translate(lang, 'adm.news.title'));
      return;
    }
    if (newsContent.trim().length < 5) {
      setNewsError(translate(lang, 'adm.news.content'));
      return;
    }

    setNewsBusy(true);
    setNewsError('');
    try {
      await saveNewsToFirestore(
        {
          id: editingNews.id,
          title: newsTitle,
          summary: newsSummary,
          content: newsContent,
          category: newsCategory,
          imageUrl: newsImageUrl,
          pinned: newsPinned,
          authorName: newsAuthor,
          createdBy: editingNews.createdBy,
          createdAt: editingNews.createdAt,
        },
        user.uid,
        isNewNews
      );
      onToast(translate(lang, 'adm.news.saved'));
      setEditingNews(null);
      setIsNewNews(false);
    } catch (err) {
      setNewsError(err instanceof Error ? err.message : 'Saqlashda xatolik');
    } finally {
      setNewsBusy(false);
    }
  };

  const handleDeleteNews = async (newsId: string) => {
    setNewsBusy(true);
    setNewsError('');
    try {
      await deleteNewsFromFirestore(newsId);
      onToast(translate(lang, 'adm.news.deleted'));
      setEditingNews(null);
      setIsNewNews(false);
    } catch (err) {
      setNewsError(err instanceof Error ? err.message : 'O‘chirishda xatolik');
    } finally {
      setNewsBusy(false);
    }
  };

  const credentialSpecs = useMemo(
    () => buildTeacherCredentialsList(teachers, secretSuffix, sharedTeacherEntropyMap),
    [teachers, secretSuffix]
  );

  const accountByTeacherId = useMemo(() => {
    const map = new Map<string, TeacherAccountRecord>();
    teacherAccounts.forEach((acc) => {
      map.set(acc.teacherId, acc);
    });
    return map;
  }, [teacherAccounts]);

  const filteredCredentials = useMemo(() => {
    const q = loginSearch.trim().toLowerCase();
    return credentialSpecs.filter((spec) => {
      const linked = accountByTeacherId.has(spec.teacher.id);
      if (loginFilter === 'active' && !linked) return false;
      if (loginFilter === 'pending' && linked) return false;
      if (!q) return true;
      const issuedPass = issuedPasswords[spec.teacher.id] || (!linked ? spec.defaultPassword : '');
      const haystack = `${spec.teacher.name} ${spec.username} ${issuedPass} ${resolveSubjectText(
        lang,
        spec.teacher.subj
      )}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [credentialSpecs, accountByTeacherId, issuedPasswords, loginSearch, loginFilter, lang]);

  const activeLoginsCount = useMemo(
    () =>
      credentialSpecs.filter((spec) => accountByTeacherId.has(spec.teacher.id))
        .length,
    [credentialSpecs, accountByTeacherId]
  );

  const handleProvisionSingle = async (teacherId: string) => {
    if (!user || !isAdmin) return;
    const spec = credentialSpecs.find((s) => s.teacher.id === teacherId);
    if (!spec) return;
    const wasActive = accountByTeacherId.has(teacherId);
    const nextCode = wasActive ? generateTeacherRandomCode(6) : sharedTeacherEntropyMap.get(teacherId);
    if (nextCode) {
      sharedTeacherEntropyMap.set(teacherId, nextCode);
    }
    const passwordToSet = wasActive
      ? buildTeacherDefaultPassword(spec.teacher.name, secretSuffix, nextCode).password
      : spec.defaultPassword;

    setProvisioningId(teacherId);
    setLoginPanelError('');
    try {
      await provisionTeacherAccount(
        spec.teacher,
        spec.username,
        passwordToSet,
        user.uid
      );
      sharedIssuedPasswords[teacherId] = passwordToSet;
      setIssuedPasswords((prev) => ({ ...prev, [teacherId]: passwordToSet }));
      onToast(translate(lang, wasActive ? 'adm.logins.reset.done' : 'adm.logins.created.one'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Xatolik';
      if (msg === 'CUSTOM_PASSWORD_EXISTS') {
        setLoginPanelError(
          `${spec.teacher.name}: ${translate(lang, 'adm.logins.custompass')}`
        );
      } else if (msg.includes('operation-not-allowed')) {
        setLoginPanelError(translate(lang, 'login.err.disabled'));
      } else {
        setLoginPanelError(msg);
      }
    } finally {
      setProvisioningId(null);
    }
  };

  const handleProvisionAllPending = async () => {
    if (!user || !isAdmin || bulkBusy) return;
    const pending = credentialSpecs.filter(
      (spec) => !accountByTeacherId.has(spec.teacher.id)
    );
    if (pending.length === 0) return;

    bulkAbortRef.current = false;
    setBulkBusy(true);
    setLoginPanelError('');
    setBulkProgress({ done: 0, total: pending.length });
    let createdCount = 0;

    try {
      const CHUNK_SIZE = 2;
      for (let i = 0; i < pending.length; i += CHUNK_SIZE) {
        if (bulkAbortRef.current) break;
        const slice = pending.slice(i, i + CHUNK_SIZE);
        const count = await provisionTeacherAccountsBatch(
          slice.map((spec) => ({
            teacher: spec.teacher,
            username: spec.username,
            password: spec.defaultPassword,
          }))
        );
        const patch: Record<string, string> = {};
        slice.forEach((spec) => {
          sharedIssuedPasswords[spec.teacher.id] = spec.defaultPassword;
          patch[spec.teacher.id] = spec.defaultPassword;
        });
        setIssuedPasswords((prev) => ({ ...prev, ...patch }));
        createdCount += count;
        setBulkProgress({
          done: Math.min(pending.length, i + slice.length),
          total: pending.length,
        });
      }
      await Promise.all([
        refreshAdminOverview().catch(() => undefined),
        refreshPortalSnapshot().catch(() => undefined),
      ]);
      if (createdCount > 0) {
        onToast(formatTr(lang, 'adm.logins.created.bulk', { n: createdCount }));
      }
    } catch (err) {
      setLoginPanelError(err instanceof Error ? err.message : 'Xatolik yuz berdi');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleCopyCredential = async (teacherId: string, username: string, password: string) => {
    try {
      await navigator.clipboard.writeText(
        `Login: ${username}\nParol: ${password}`
      );
      setCopiedLoginId(teacherId);
      onToast(translate(lang, 'adm.logins.copied'));
      window.setTimeout(() => setCopiedLoginId(null), 1800);
    } catch {
      onToast(translate(lang, 'toast.sel'));
    }
  };

  const resolveVisiblePassword = (spec: { teacher: TeacherRecord; defaultPassword: string }) => {
    const isActive = accountByTeacherId.has(spec.teacher.id);
    const issued = issuedPasswords[spec.teacher.id];
    if (issued) return issued;
    if (!isActive) return spec.defaultPassword;
    return translate(lang, 'adm.logins.savedPass');
  };

  const handleExportCredentialsCsv = () => {
    const header = ['No', 'F.I.Sh.', 'Fan', 'Login', "Boshlang'ich parol", 'Holati'];
    const rows = credentialSpecs.map((spec, idx) => {
      const status = accountByTeacherId.has(spec.teacher.id)
        ? translate(lang, 'adm.logins.active')
        : translate(lang, 'adm.logins.pending');
      return [
        String(idx + 1),
        spec.teacher.name,
        resolveSubjectText(lang, spec.teacher.subj),
        spec.username,
        resolveVisiblePassword(spec),
        status,
      ].map((cell) => `"${String(cell || '').replace(/"/g, '""')}"`);
    });
    const csv = `\uFEFF${header.join(',')}\n${rows.map((r) => r.join(',')).join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '25-maktab-oqituvchi-loginlari.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopyAllCredentials = async () => {
    const lines = credentialSpecs.map(
      (spec, idx) =>
        `${idx + 1}. ${spec.teacher.name} — Login: ${spec.username} | Parol: ${resolveVisiblePassword(spec)}`
    );
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onToast(translate(lang, 'adm.logins.copyall.done'));
    } catch {
      onToast(translate(lang, 'toast.sel'));
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={translate(lang, isTeacherMode ? 'teacher.panel.title' : 'adm.panel')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[95dvh] sm:max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--line)] bg-[var(--surface2)]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[var(--cobalt)] text-[var(--btn-fg)] grid place-items-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-lg font-bold truncate">
                {translate(lang, isTeacherMode ? 'teacher.panel.title' : 'adm.panel')}
              </h3>
              {user && (
                <p className="text-xs text-[var(--muted)] truncate">
                  {isTeacherMode && teacherAccount?.username
                    ? `@${teacherAccount.username}`
                    : user.email}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isTeacherMode && onOpenScheduleEditor && (
              <button
                type="button"
                className="adm-trigger"
                onClick={onOpenScheduleEditor}
              >
                <CalendarDays className="w-4 h-4" />
                <span className="hidden sm:inline">{translate(lang, 'sch.edit')}</span>
              </button>
            )}
            {isTeacherMode && (
              <button
                type="button"
                className={`adm-trigger ${showSetPassPanel ? 'active' : ''}`}
                onClick={() => setShowSetPassPanel((v) => !v)}
              >
                <KeyRound className="w-4 h-4" />
                <span className="hidden sm:inline">{translate(lang, 'adm.setpass.btn')}</span>
              </button>
            )}
            {user && (
              <button
                type="button"
                className="adm-trigger"
                onClick={() => void onSignOut()}
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline">{translate(lang, 'adm.signout')}</span>
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label={translate(lang, 'sx.aria')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {authLoading ? (
            <div className="py-16 text-center text-[var(--muted)]">...</div>
          ) : !user ? (
            <div className="max-w-md mx-auto py-8 text-center space-y-5">
              <div className="w-16 h-16 mx-auto rounded-2xl bg-[var(--surface2)] text-[var(--cobalt)] grid place-items-center">
                <LogIn className="w-8 h-8" />
              </div>
              <h4 className="text-2xl font-bold">{translate(lang, 'adm.signin')}</h4>
              <p className="text-sm text-[var(--muted)] leading-relaxed">
                {translate(lang, 'adm.signin.desc')}
              </p>
              <button
                type="button"
                className="btn mx-auto"
                onClick={() => void onSignIn()}
              >
                <LogIn className="w-4 h-4" />
                <span>{translate(lang, 'adm.google')}</span>
              </button>
            </div>
          ) : !isAdmin && !isTeacherMode ? (
            <div className="max-w-md mx-auto py-8 text-center space-y-4">
              <p className="text-base font-semibold text-[var(--coral)]">
                {translate(lang, 'adm.denied')}
              </p>
              <p className="text-sm text-[var(--muted)]">{user.email}</p>
              <button
                type="button"
                className="btn ghost mx-auto"
                onClick={() => void onSignOut()}
              >
                <LogOut className="w-4 h-4" />
                <span>{translate(lang, 'adm.signout')}</span>
              </button>
            </div>
          ) : isTeacherMode && !editing ? (
            <div className="max-w-md mx-auto py-8 text-center space-y-4">
              <p className="text-base font-semibold text-[var(--coral)]">
                {translate(lang, 'teacher.panel.missing')}
              </p>
            </div>
          ) : editing ? (
            /* TEACHER EDITOR VIEW */
            <form onSubmit={handleSaveTeacher} className="space-y-6">
              {isTeacherMode && showSetPassPanel && (
                <div className="p-4 sm:p-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-3">
                  <div className="space-y-1">
                    <h4 className="font-bold text-base flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[var(--cobalt)]" />
                      <span>{translate(lang, 'teacher.panel.pass.title')}</span>
                    </h4>
                    <p className="text-xs text-[var(--muted)]">
                      {translate(lang, 'teacher.panel.pass.desc')}
                    </p>
                  </div>
                  {setPassError && (
                    <div className="p-3 rounded-xl border border-[var(--coral)] bg-red-500/10 text-xs text-[var(--coral)] font-medium">
                      {setPassError}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2.5">
                    <input
                      type="password"
                      value={newAccountPass}
                      onChange={(e) => setNewAccountPass(e.target.value)}
                      placeholder={translate(lang, 'adm.setpass.ph')}
                      minLength={6}
                      className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm"
                    />
                    <button
                      type="button"
                      className="btn sm"
                      disabled={setPassBusy}
                      onClick={(ev) =>
                        void handleSetAccountPassword(ev as unknown as React.FormEvent)
                      }
                    >
                      <Check className="w-4 h-4" />
                      <span>{setPassBusy ? '...' : translate(lang, 'adm.setpass.save')}</span>
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
                <div>
                  <span className="tag">
                    {isNewTeacher
                      ? translate(lang, 'adm.add.teacher')
                      : isTeacherMode
                      ? `@${teacherAccount?.username}`
                      : translate(lang, 'adm.edit')}
                  </span>
                  <h4 className="text-xl font-bold mt-1">
                    {name.trim() || translate(lang, 'adm.add.teacher')}
                  </h4>
                </div>
                {!isTeacherMode && (
                  <button
                    type="button"
                    className="adm-trigger"
                    onClick={() => setEditing(null)}
                  >
                    {translate(lang, 'adm.cancel')}
                  </button>
                )}
              </div>

              {isTeacherMode && (
                <div className="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--surface2)] text-xs sm:text-sm text-[var(--muted)]">
                  {translate(lang, 'teacher.panel.lockedHint')}
                </div>
              )}

              {formError && (
                <div className="p-3.5 rounded-2xl border border-[var(--coral)] bg-red-500/10 text-sm text-[var(--coral)] font-medium">
                  {formError}
                </div>
              )}

              {/* Profile photo editor */}
              {(() => {
                const archivePhoto =
                  TEACHER_PHOTOS[editing.name] || TEACHER_PHOTOS[name.trim()] || null;
                const cleanPhoto = photoUrl === 'none' ? 'none' : normalizeSafeUrl(photoUrl);
                const previewImg =
                  cleanPhoto === 'none' ? null : cleanPhoto || archivePhoto;
                const previewIni = getInitials(name.trim() || editing.name) || editing.ini || '?';
                return (
                  <div className="p-4 sm:p-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className="w-20 h-20 rounded-2xl bg-[var(--cobalt)] text-[var(--btn-fg)] font-extrabold text-xl grid place-items-center overflow-hidden shrink-0 border border-[var(--line)] relative">
                      <span>{previewIni}</span>
                      {previewImg && (
                        <img
                          src={previewImg}
                          alt={name.trim() || editing.name}
                          className="absolute inset-0 w-full h-full object-cover object-top"
                          referrerPolicy="no-referrer"
                          onError={(ev) => {
                            ev.currentTarget.style.display = 'none';
                          }}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0 space-y-2.5">
                      <div>
                        <h5 className="font-bold text-sm flex items-center gap-1.5">
                          <Camera className="w-4 h-4 text-[var(--cobalt)]" />
                          <span>{translate(lang, 'adm.fld.photo')}</span>
                        </h5>
                        <p className="text-xs text-[var(--muted)] mt-0.5">
                          {translate(lang, 'adm.fld.photo.hint')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={
                            photoUrl === 'none'
                              ? ''
                              : photoUrl.startsWith('data:image/')
                              ? '[Yuklangan rasm tayyor]'
                              : photoUrl
                          }
                          onChange={(ev) => setPhotoUrl(ev.target.value)}
                          placeholder={translate(lang, 'adm.fld.photo.url')}
                          className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm"
                        />
                        <label className="adm-trigger cursor-pointer">
                          <Upload className="w-4 h-4" />
                          <span>
                            {photoUploading ? '...' : translate(lang, 'adm.fld.photo.upload')}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(ev) => void handleTeacherPhotoUpload(ev)}
                          />
                        </label>
                        {archivePhoto && photoUrl !== '' && (
                          <button
                            type="button"
                            className="adm-trigger"
                            onClick={() => setPhotoUrl('')}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{translate(lang, 'adm.fld.photo.restore')}</span>
                          </button>
                        )}
                        {previewImg && (
                          <button
                            type="button"
                            className="adm-trigger text-[var(--coral)]"
                            onClick={() => setPhotoUrl('none')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{translate(lang, 'adm.fld.photo.remove')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Basic identity & subject */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="fld mt-0">
                  <label htmlFor="adm-name">{translate(lang, 'adm.fld.name')} *</label>
                  <input
                    id="adm-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    readOnly={isTeacherMode}
                    disabled={isTeacherMode}
                    maxLength={140}
                    className={isTeacherMode ? 'opacity-70 cursor-not-allowed' : ''}
                  />
                </div>

                <div className="fld mt-0">
                  <label htmlFor="adm-subj">{translate(lang, 'adm.fld.subj')}</label>
                  <select
                    id="adm-subj"
                    value={subjSelect}
                    onChange={(e) => setSubjSelect(e.target.value)}
                  >
                    {SUBJECT_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {translate(lang, opt)}
                      </option>
                    ))}
                    <option value="__custom__">+ ...</option>
                  </select>
                </div>

                {subjSelect === '__custom__' && (
                  <div className="fld mt-0 sm:col-span-2">
                    <label htmlFor="adm-subj-custom">{translate(lang, 'adm.fld.subj')}</label>
                    <input
                      id="adm-subj-custom"
                      value={customSubj}
                      onChange={(e) => setCustomSubj(e.target.value)}
                      maxLength={120}
                      placeholder={translate(lang, 'adm.fld.subj')}
                    />
                  </div>
                )}

                <div className="fld mt-0">
                  <label htmlFor="adm-grp">{translate(lang, 'adm.fld.grp')}</label>
                  <select id="adm-grp" value={grp} onChange={(e) => setGrp(e.target.value)}>
                    <option value="">{translate(lang, 'adm.none')}</option>
                    {SUBJECT_GROUPS.map((gKey) => (
                      <option key={gKey} value={gKey}>
                        {translate(lang, gKey)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="fld mt-0">
                    <label htmlFor="adm-exp">{translate(lang, 'adm.fld.exp')}</label>
                    <input
                      id="adm-exp"
                      type="number"
                      min={0}
                      max={80}
                      value={exp}
                      onChange={(e) => setExp(e.target.value)}
                    />
                  </div>
                  <div className="fld mt-0">
                    <label htmlFor="adm-cat">{translate(lang, 'adm.fld.cat')}</label>
                    <select id="adm-cat" value={cat} onChange={(e) => setCat(e.target.value)}>
                      <option value="">{translate(lang, 'adm.none')}</option>
                      <option value="hi">{translate(lang, 'cat.hi')}</option>
                      <option value="c1">{translate(lang, 'cat.c1')}</option>
                      <option value="c2">{translate(lang, 'cat.c2')}</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* CLASS ASSIGNMENTS SECTION */}
              <div className="p-4 sm:p-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-4">
                <h5 className="font-bold text-base flex items-center gap-2">
                  <span>{translate(lang, 'nav.classes')}</span>
                </h5>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="fld mt-0">
                    <label htmlFor="adm-home">{translate(lang, 'adm.fld.homeroom')}</label>
                    <select
                      id="adm-home"
                      value={home}
                      onChange={(e) => setHome(e.target.value)}
                      disabled={isTeacherMode}
                      className={isTeacherMode ? 'opacity-70 cursor-not-allowed' : ''}
                    >
                      <option value="">{translate(lang, 'adm.fld.homeroom.none')}</option>
                      {ALL_CLASS_IDS.map((cid) => {
                        const owner = homeroomOwnerMap.get(cid);
                        const suffix =
                          owner && owner.id !== editing.id ? ` (${owner.name})` : '';
                        return (
                          <option key={cid} value={cid}>
                            {cid}
                            {suffix}
                          </option>
                        );
                      })}
                    </select>
                    {!isTeacherMode &&
                      home &&
                      homeroomOwnerMap.get(home) &&
                      homeroomOwnerMap.get(home)?.id !== editing.id && (
                        <span className="text-xs text-[var(--coral)]">
                          {formatTr(lang, 'adm.fld.homeroom.taken', {
                            name: homeroomOwnerMap.get(home)?.name,
                          })}
                        </span>
                      )}
                  </div>

                  <div className="fld mt-0">
                    <label htmlFor="adm-room">{translate(lang, 'adm.fld.room')}</label>
                    <input
                      id="adm-room"
                      value={room}
                      onChange={(e) => setRoom(e.target.value)}
                      placeholder="210, lab-1, studiya, zal..."
                      maxLength={40}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-semibold text-sm">
                      {translate(lang, 'adm.fld.classes')}
                    </label>
                    <span className="text-xs text-[var(--muted)]">
                      {translate(lang, 'adm.fld.classes.hint')}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_CLASS_IDS.map((cid) => {
                      const active = selectedClassSet.has(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => toggleTaughtClass(cid)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                            active
                              ? 'bg-[var(--cobalt)] text-[var(--btn-fg)] border-[var(--cobalt)]'
                              : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)] hover:border-[var(--cobalt)]'
                          }`}
                        >
                          {cid}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={classesStr}
                    onChange={(e) => setClassesStr(e.target.value)}
                    placeholder="1-A, 2-B, 5-A"
                    maxLength={300}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm"
                  />
                </div>
              </div>

              {/* Bio & Education */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="fld mt-0">
                  <label htmlFor="adm-edu">{translate(lang, 'adm.fld.education')}</label>
                  <input
                    id="adm-edu"
                    value={education}
                    onChange={(e) => setEducation(e.target.value)}
                    maxLength={300}
                  />
                </div>
                <div className="fld mt-0">
                  <label htmlFor="adm-quote">{translate(lang, 'adm.fld.quote')}</label>
                  <input
                    id="adm-quote"
                    value={quote}
                    onChange={(e) => setQuote(e.target.value)}
                    maxLength={300}
                  />
                </div>
                <div className="fld mt-0 sm:col-span-2">
                  <label htmlFor="adm-about">{translate(lang, 'adm.fld.about')}</label>
                  <textarea
                    id="adm-about"
                    rows={2}
                    value={about}
                    onChange={(e) => setAbout(e.target.value)}
                    maxLength={2000}
                  />
                </div>
              </div>

              {/* CERTIFICATES SECTION */}
              <div className="p-4 sm:p-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h5 className="font-bold text-base flex items-center gap-2">
                    <Award className="w-4 h-4 text-[var(--cobalt)]" />
                    <span>
                      {translate(lang, 't.certificates')} ({certificates.length}/15)
                    </span>
                  </h5>
                </div>

                {certificates.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {certificates.map((cert) => (
                      <div
                        key={cert.id}
                        className="p-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          {cert.url.startsWith('data:image/') && (
                            <img
                              src={cert.url}
                              alt={cert.title}
                              className="w-full h-24 object-contain rounded-lg bg-[var(--surface2)] mb-1"
                            />
                          )}
                          <p className="font-semibold text-sm truncate">{cert.title}</p>
                          {(cert.issuer || cert.date) && (
                            <p className="text-xs text-[var(--muted)] truncate">
                              {[cert.issuer, cert.date].filter(Boolean).join(' · ')}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            className="p-1.5 rounded-lg hover:bg-[var(--surface2)]"
                            onClick={() => handleEditCertificate(cert)}
                            aria-label={translate(lang, 'adm.edit')}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            className="p-1.5 rounded-lg text-[var(--coral)] hover:bg-red-500/10"
                            onClick={() => handleRemoveCertificate(cert.id)}
                            aria-label={translate(lang, 'adm.delete')}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-3.5 rounded-xl border border-dashed border-[var(--line)] bg-[var(--surface)] space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                    {certEditingId ? translate(lang, 'adm.edit') : translate(lang, 'adm.cert.add')}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={certTitle}
                      onChange={(e) => setCertTitle(e.target.value)}
                      placeholder={translate(lang, 'adm.cert.title.ph')}
                      maxLength={200}
                      className="sm:col-span-3 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                    />
                    <input
                      type="text"
                      value={certIssuer}
                      onChange={(e) => setCertIssuer(e.target.value)}
                      placeholder={translate(lang, 'adm.cert.issuer.ph')}
                      maxLength={200}
                      className="sm:col-span-2 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                    />
                    <input
                      type="text"
                      value={certDate}
                      onChange={(e) => setCertDate(e.target.value)}
                      placeholder={translate(lang, 'adm.cert.date')}
                      maxLength={40}
                      className="px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={certUrl.startsWith('data:image/') ? '[Yuklangan rasm tayyor]' : certUrl}
                      onChange={(e) => setCertUrl(e.target.value)}
                      placeholder={translate(lang, 'adm.cert.url')}
                      className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--bg)] text-sm"
                    />
                    <label className="adm-trigger cursor-pointer">
                      <Upload className="w-4 h-4" />
                      <span>
                        {certUploading ? '...' : translate(lang, 'adm.cert.upload')}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) => void handleCertFileUpload(e)}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn sm"
                      onClick={handleAddOrUpdateCertificate}
                    >
                      <Plus className="w-4 h-4" />
                      <span>{certEditingId ? translate(lang, 'adm.save') : translate(lang, 'adm.cert.add')}</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div>
                  {!isTeacherMode &&
                  !isNewTeacher &&
                  editing.isPersisted &&
                  !editing.id.startsWith('t-0') &&
                  !editing.id.startsWith('t-10') ? (
                    <button
                      type="button"
                      className="adm-trigger text-[var(--coral)]"
                      onClick={() => void handleDeleteTeacher()}
                      disabled={saving}
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{translate(lang, 'adm.delete')}</span>
                    </button>
                  ) : null}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    className="adm-trigger"
                    onClick={() => (isTeacherMode ? onClose() : setEditing(null))}
                    disabled={saving}
                  >
                    {translate(lang, 'adm.cancel')}
                  </button>
                  <button type="submit" className="btn" disabled={saving}>
                    <Check className="w-4 h-4" />
                    <span>{saving ? translate(lang, 'adm.saving') : translate(lang, 'adm.save')}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : editingNews ? (
            /* NEWS EDITOR VIEW */
            <form onSubmit={handleSaveNews} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--line)]">
                <div>
                  <span className="tag">
                    {isNewNews ? translate(lang, 'adm.news.add') : translate(lang, 'adm.news.edit')}
                  </span>
                  <h4 className="text-xl font-bold mt-1">
                    {newsTitle.trim() || translate(lang, 'adm.news.add')}
                  </h4>
                </div>
                <button
                  type="button"
                  className="adm-trigger"
                  onClick={() => setEditingNews(null)}
                >
                  {translate(lang, 'adm.cancel')}
                </button>
              </div>

              {newsError && (
                <div className="p-3.5 rounded-2xl border border-[var(--coral)] bg-red-500/10 text-sm text-[var(--coral)] font-medium">
                  {newsError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="fld mt-0 sm:col-span-2">
                  <label htmlFor="adm-news-title">{translate(lang, 'adm.news.title')}</label>
                  <input
                    id="adm-news-title"
                    value={newsTitle}
                    onChange={(e) => setNewsTitle(e.target.value)}
                    placeholder={translate(lang, 'adm.news.title.ph')}
                    required
                    minLength={3}
                    maxLength={200}
                  />
                </div>

                <div className="fld mt-0">
                  <label htmlFor="adm-news-cat">{translate(lang, 'adm.news.cat')}</label>
                  <select
                    id="adm-news-cat"
                    value={newsCategory}
                    onChange={(e) => setNewsCategory(e.target.value as NewsCategory)}
                  >
                    <option value="announcement">{translate(lang, 'news.cat.announcement')}</option>
                    <option value="event">{translate(lang, 'news.cat.event')}</option>
                    <option value="achievement">{translate(lang, 'news.cat.achievement')}</option>
                    <option value="urgent">{translate(lang, 'news.cat.urgent')}</option>
                  </select>
                </div>

                <div className="fld mt-0">
                  <label htmlFor="adm-news-author">{translate(lang, 'adm.news.author')}</label>
                  <input
                    id="adm-news-author"
                    value={newsAuthor}
                    onChange={(e) => setNewsAuthor(e.target.value)}
                    maxLength={140}
                  />
                </div>

                <div className="fld mt-0 sm:col-span-2">
                  <label htmlFor="adm-news-summary">{translate(lang, 'adm.news.summary')}</label>
                  <input
                    id="adm-news-summary"
                    value={newsSummary}
                    onChange={(e) => setNewsSummary(e.target.value)}
                    maxLength={400}
                  />
                </div>

                <div className="fld mt-0 sm:col-span-2">
                  <label htmlFor="adm-news-content">{translate(lang, 'adm.news.content')}</label>
                  <textarea
                    id="adm-news-content"
                    rows={5}
                    value={newsContent}
                    onChange={(e) => setNewsContent(e.target.value)}
                    placeholder={translate(lang, 'adm.news.content.ph')}
                    required
                    minLength={5}
                    maxLength={4000}
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-3">
                <label className="text-sm font-semibold block">
                  {translate(lang, 'adm.news.image')}
                </label>
                {newsImageUrl && newsImageUrl.startsWith('data:image/') && (
                  <img
                    src={newsImageUrl}
                    alt={newsTitle || 'News preview'}
                    className="w-full max-h-48 object-cover rounded-xl border border-[var(--line)]"
                  />
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={newsImageUrl.startsWith('data:image/') ? '[Yuklangan rasm tayyor]' : newsImageUrl}
                    onChange={(e) => setNewsImageUrl(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm"
                  />
                  <label className="adm-trigger cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{newsImgUploading ? '...' : translate(lang, 'adm.cert.upload')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => void handleNewsImageUpload(e)}
                    />
                  </label>
                  {newsImageUrl && (
                    <button
                      type="button"
                      className="adm-trigger text-[var(--coral)]"
                      onClick={() => setNewsImageUrl('')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <label className="flex items-center gap-2.5 pt-2 cursor-pointer text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={newsPinned}
                    onChange={(e) => setNewsPinned(e.target.checked)}
                    className="w-4 h-4 rounded accent-[var(--cobalt)]"
                  />
                  <Pin className="w-4 h-4 text-[var(--sun)]" />
                  <span>{translate(lang, 'adm.news.pinned')}</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div>
                  {!isNewNews && (
                    <button
                      type="button"
                      className="adm-trigger text-[var(--coral)]"
                      onClick={() => void handleDeleteNews(editingNews.id)}
                      disabled={newsBusy}
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>{translate(lang, 'adm.delete')}</span>
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    className="adm-trigger"
                    onClick={() => setEditingNews(null)}
                    disabled={newsBusy}
                  >
                    {translate(lang, 'adm.cancel')}
                  </button>
                  <button type="submit" className="btn" disabled={newsBusy}>
                    <Check className="w-4 h-4" />
                    <span>{newsBusy ? translate(lang, 'adm.saving') : translate(lang, 'adm.save')}</span>
                  </button>
                </div>
              </div>
            </form>
          ) : (
            /* ADMIN DASHBOARD LIST */
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-[var(--surface2)] border border-[var(--line)]">
                <p className="text-xs sm:text-sm text-[var(--muted)]">
                  {translate(lang, 'adm.public.note')}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={`adm-trigger ${activeTab === 'teachers' ? 'active' : ''}`}
                    onClick={() => setActiveTab('teachers')}
                  >
                    <span>{translate(lang, 'adm.tab.teachers')}</span>
                  </button>
                  <button
                    type="button"
                    className={`adm-trigger ${activeTab === 'logins' ? 'active' : ''}`}
                    onClick={() => setActiveTab('logins')}
                  >
                    <Users className="w-4 h-4" />
                    <span>{translate(lang, 'adm.tab.logins')}</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-[var(--surface)] text-[var(--cobalt)] text-[10px] font-bold leading-none border border-[var(--line)]">
                      {activeLoginsCount}/{credentialSpecs.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    className={`adm-trigger ${activeTab === 'news' ? 'active' : ''}`}
                    onClick={() => setActiveTab('news')}
                  >
                    <Newspaper className="w-4 h-4" />
                    <span>{translate(lang, 'adm.tab.news')}</span>
                    {news.length > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[var(--surface)] text-[var(--cobalt)] text-[10px] font-bold leading-none border border-[var(--line)]">
                        {news.length}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    className={`adm-trigger ${activeTab === 'admissions' ? 'active' : ''}`}
                    onClick={() => setActiveTab('admissions')}
                  >
                    <Inbox className="w-4 h-4" />
                    <span>{translate(lang, 'adm.tab.admissions')}</span>
                    {newAdmissionsCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[var(--coral)] text-white text-[10px] font-bold leading-none">
                        {newAdmissionsCount}
                      </span>
                    )}
                  </button>
                  {onOpenScheduleEditor && (
                    <button
                      type="button"
                      className="adm-trigger"
                      onClick={onOpenScheduleEditor}
                    >
                      <CalendarDays className="w-4 h-4" />
                      <span>{translate(lang, 'adm.tab.schedules')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className={`adm-trigger ${showSetPassPanel ? 'active' : ''}`}
                    onClick={() => setShowSetPassPanel((v) => !v)}
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{translate(lang, 'adm.setpass.btn')}</span>
                  </button>
                  {isBootstrappedAdmin && (
                    <button
                      type="button"
                      className={`adm-trigger ${showAdminsPanel ? 'active' : ''}`}
                      onClick={() => setShowAdminsPanel((v) => !v)}
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{translate(lang, 'adm.admins.btn')}</span>
                    </button>
                  )}
                  {persistedCount < teachers.length && (
                    <button
                      type="button"
                      className="adm-trigger"
                      onClick={() => void handleSeedAll()}
                      disabled={syncing}
                    >
                      <Database className="w-4 h-4" />
                      <span>{syncing ? '...' : translate(lang, 'adm.seed')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn sm"
                    onClick={() =>
                      activeTab === 'news'
                        ? loadNewsIntoEditor(null, true)
                        : handleCreateNewTeacher()
                    }
                  >
                    <Plus className="w-4 h-4" />
                    <span>
                      {translate(
                        lang,
                        activeTab === 'news' ? 'adm.news.add' : 'adm.add.teacher'
                      )}
                    </span>
                  </button>
                </div>
              </div>

              {showSetPassPanel && (
                <div className="p-4 sm:p-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-3">
                  <div className="space-y-1">
                    <h4 className="font-bold text-base flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[var(--cobalt)]" />
                      <span>{translate(lang, 'adm.setpass.title')}</span>
                    </h4>
                    <p className="text-xs text-[var(--muted)]">{translate(lang, 'adm.setpass.desc')}</p>
                  </div>
                  {setPassError && (
                    <div className="p-3 rounded-xl border border-[var(--coral)] bg-red-500/10 text-xs text-[var(--coral)] font-medium">
                      {setPassError}
                    </div>
                  )}
                  <form onSubmit={(e) => void handleSetAccountPassword(e)} className="flex flex-wrap gap-2.5">
                    <input
                      type="password"
                      value={newAccountPass}
                      onChange={(e) => setNewAccountPass(e.target.value)}
                      placeholder={translate(lang, 'adm.setpass.ph')}
                      minLength={6}
                      required
                      className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm"
                    />
                    <button type="submit" className="btn sm" disabled={setPassBusy}>
                      <Check className="w-4 h-4" />
                      <span>{setPassBusy ? '...' : translate(lang, 'adm.setpass.save')}</span>
                    </button>
                  </form>
                </div>
              )}

              {isBootstrappedAdmin && showAdminsPanel && (
                <div className="p-4 sm:p-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-4">
                  <div className="space-y-1">
                    <h4 className="font-bold text-base flex items-center gap-2">
                      <UserPlus className="w-4 h-4 text-[var(--cobalt)]" />
                      <span>{translate(lang, 'adm.admins.title')}</span>
                    </h4>
                    <p className="text-xs text-[var(--muted)]">{translate(lang, 'adm.admins.desc')}</p>
                  </div>

                  {adminPanelError && (
                    <div className="p-3 rounded-xl border border-[var(--coral)] bg-red-500/10 text-xs text-[var(--coral)] font-medium">
                      {adminPanelError}
                    </div>
                  )}

                  <form onSubmit={(e) => void handleAddAdmin(e)} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                    <input
                      type="email"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      placeholder={translate(lang, 'adm.admins.email')}
                      maxLength={200}
                      required
                      className="sm:col-span-2 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm"
                    />
                    <input
                      type="password"
                      value={newAdminPass}
                      onChange={(e) => setNewAdminPass(e.target.value)}
                      placeholder={translate(lang, 'adm.admins.pass')}
                      minLength={6}
                      maxLength={128}
                      required
                      className="sm:col-span-2 px-3 py-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm"
                    />
                    <button type="submit" className="btn sm justify-center" disabled={adminBusy}>
                      <Plus className="w-4 h-4" />
                      <span>{translate(lang, 'adm.admins.add')}</span>
                    </button>
                  </form>

                  <div className="space-y-2">
                    {delegatedAdmins.length === 0 ? (
                      <p className="text-xs text-[var(--muted)]">{translate(lang, 'adm.admins.empty')}</p>
                    ) : (
                      delegatedAdmins.map((adm) => (
                        <div
                          key={adm.uid}
                          className="px-3.5 py-2.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{adm.email}</div>
                            <div className="text-xs font-mono text-[var(--muted)] truncate">{adm.uid}</div>
                          </div>
                          <button
                            type="button"
                            disabled={adminBusy}
                            onClick={() => void handleRemoveAdmin(adm.uid)}
                            className="p-2 rounded-lg text-[var(--coral)] hover:bg-red-500/10 transition shrink-0"
                            aria-label={translate(lang, 'adm.delete')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'logins' ? (
                <div className="space-y-4">
                  <div className="p-4 sm:p-5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 max-w-xl">
                        <h4 className="font-bold text-base flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-[var(--cobalt)]" />
                          <span>{translate(lang, 'adm.logins.title')}</span>
                        </h4>
                        <p className="text-xs text-[var(--muted)] leading-relaxed">
                          {translate(lang, 'adm.logins.desc')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          className="adm-trigger"
                          onClick={() => void handleCopyAllCredentials()}
                        >
                          <Copy className="w-4 h-4" />
                          <span>{translate(lang, 'adm.logins.copyall')}</span>
                        </button>
                        <button
                          type="button"
                          className="adm-trigger"
                          onClick={handleExportCredentialsCsv}
                        >
                          <Download className="w-4 h-4" />
                          <span>{translate(lang, 'adm.logins.export')}</span>
                        </button>
                        {activeLoginsCount < credentialSpecs.length && (
                          <button
                            type="button"
                            className="btn sm"
                            disabled={bulkBusy}
                            onClick={() => void handleProvisionAllPending()}
                          >
                            <UserPlus className="w-4 h-4" />
                            <span>
                              {bulkBusy
                                ? `${translate(lang, 'adm.logins.bulk.busy')} (${bulkProgress.done}/${bulkProgress.total})`
                                : translate(lang, 'adm.logins.bulk')}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <label
                        htmlFor="adm-secret-suffix"
                        className="text-xs font-semibold text-[var(--muted)]"
                      >
                        {translate(lang, 'adm.logins.secret')}:
                      </label>
                      <input
                        id="adm-secret-suffix"
                        type="text"
                        value={secretSuffix}
                        onChange={(e) => setSecretSuffix(e.target.value)}
                        placeholder={translate(lang, 'adm.logins.secret.ph')}
                        maxLength={16}
                        className="w-full sm:w-64 px-3 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xs font-mono"
                      />
                    </div>

                    {loginPanelError && (
                      <div className="p-3 rounded-xl border border-[var(--coral)] bg-red-500/10 text-xs text-[var(--coral)] font-medium">
                        {loginPanelError}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['all', 'adm.logins.filter.all'],
                          ['active', 'adm.logins.filter.active'],
                          ['pending', 'adm.logins.filter.pending'],
                        ] as const
                      ).map(([key, labelKey]) => (
                        <button
                          key={key}
                          type="button"
                          className="chipf"
                          aria-pressed={loginFilter === key}
                          onClick={() => setLoginFilter(key)}
                        >
                          {translate(lang, labelKey)}
                        </button>
                      ))}
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                      <input
                        type="search"
                        value={loginSearch}
                        onChange={(e) => setLoginSearch(e.target.value)}
                        placeholder={translate(lang, 't.search.ph')}
                        className="w-full pl-9 pr-3.5 py-2 rounded-full border border-[var(--line)] bg-[var(--bg)] text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    {filteredCredentials.map((spec) => {
                      const account = accountByTeacherId.get(spec.teacher.id);
                      const isActive = Boolean(account);
                      const isBusy = provisioningId === spec.teacher.id;
                      const isCopied = copiedLoginId === spec.teacher.id;
                      const displayUsername = account?.username || spec.username;
                      const knownPassword =
                        issuedPasswords[spec.teacher.id] ||
                        (!isActive ? spec.defaultPassword : null);

                      return (
                        <div
                          key={spec.teacher.id}
                          className="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-sm sm:text-base truncate">
                                {spec.teacher.name}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                  isActive
                                    ? 'bg-emerald-500/15 text-[var(--mint)]'
                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {translate(
                                  lang,
                                  isActive ? 'adm.logins.active' : 'adm.logins.pending'
                                )}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--line)] font-mono">
                                {translate(lang, 'adm.logins.username')}:{' '}
                                <strong className="text-[var(--cobalt)]">{displayUsername}</strong>
                              </span>
                              {knownPassword ? (
                                <span className="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--line)] font-mono">
                                  {translate(
                                    lang,
                                    isActive ? 'adm.logins.justSet' : 'adm.logins.pass'
                                  )}
                                  : <strong>{knownPassword}</strong>
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--line)] text-[var(--muted)]">
                                  {translate(lang, 'adm.logins.savedPass')}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {knownPassword && (
                              <button
                                type="button"
                                className="adm-trigger"
                                onClick={() =>
                                  void handleCopyCredential(
                                    spec.teacher.id,
                                    displayUsername,
                                    knownPassword
                                  )
                                }
                              >
                                {isCopied ? (
                                  <Check className="w-3.5 h-3.5 text-[var(--mint)]" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{translate(lang, 'adm.logins.copy')}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className={isActive ? 'adm-trigger' : 'btn sm'}
                              disabled={isBusy || bulkBusy}
                              onClick={() => void handleProvisionSingle(spec.teacher.id)}
                            >
                              {isActive ? (
                                <RotateCcw className="w-3.5 h-3.5" />
                              ) : (
                                <UserPlus className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isBusy
                                  ? '...'
                                  : translate(
                                      lang,
                                      isActive ? 'adm.logins.reset' : 'adm.logins.create'
                                    )}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {filteredCredentials.length === 0 && (
                      <p className="py-10 text-center text-sm text-[var(--muted)]">
                        {translate(lang, 't.empty')}
                      </p>
                    )}
                  </div>
                </div>
              ) : activeTab === 'news' ? (
                <div className="space-y-3">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      className="btn sm"
                      onClick={() => loadNewsIntoEditor(null, true)}
                    >
                      <Plus className="w-4 h-4" />
                      <span>{translate(lang, 'adm.news.add')}</span>
                    </button>
                  </div>
                  {news.length === 0 ? (
                    <p className="py-12 text-center text-sm text-[var(--muted)]">
                      {translate(lang, 'adm.news.empty')}
                    </p>
                  ) : (
                    news.map((item) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl border border-[var(--line)] bg-[var(--bg)] flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {item.imageUrl && (
                            <img
                              src={normalizeSafeUrl(item.imageUrl)}
                              alt={item.title}
                              className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[var(--line)]"
                              referrerPolicy="no-referrer"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                              <span className="px-2 py-0.5 rounded-full bg-[var(--surface2)] text-[var(--cobalt)] text-[11px] font-semibold">
                                {translate(lang, `news.cat.${item.category}`)}
                              </span>
                              {item.pinned && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--sun)] text-[#0B1A33] text-[11px] font-bold">
                                  {translate(lang, 'news.pinned')}
                                </span>
                              )}
                            </div>
                            <h5 className="font-bold text-sm sm:text-base truncate">{item.title}</h5>
                            <p className="text-xs text-[var(--muted)] truncate">
                              {item.summary || item.content}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            className="btn sm"
                            onClick={() => loadNewsIntoEditor(item, false)}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{translate(lang, 'adm.edit')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={newsBusy}
                            onClick={() => void handleDeleteNews(item.id)}
                            className="p-2 rounded-lg text-[var(--coral)] hover:bg-red-500/10 transition"
                            aria-label={translate(lang, 'adm.delete')}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : activeTab === 'admissions' ? (
                <div className="space-y-3">
                  {admissions.length === 0 ? (
                    <p className="py-12 text-center text-sm text-[var(--muted)]">
                      {translate(lang, 'adm.admissions.empty')}
                    </p>
                  ) : (
                    admissions.map((adm) => (
                      <div
                        key={adm.id}
                        className="p-4 rounded-2xl border border-[var(--line)] bg-[var(--bg)] space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-md bg-[var(--surface2)] text-[var(--cobalt)]">
                                {adm.id}
                              </span>
                              <span className="font-bold text-base">{adm.name}</span>
                              <span className="px-2 py-0.5 rounded-full bg-[var(--surface2)] text-xs font-semibold">
                                {formatTr(lang, 'cls.opt', { n: adm.cls })}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-[var(--muted)]">
                              <a
                                href={`tel:${adm.phone.replace(/\s+/g, '')}`}
                                className="inline-flex items-center gap-1 font-semibold text-[var(--cobalt)] hover:underline"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>{adm.phone}</span>
                              </a>
                              <span
                                className={`px-2 py-0.5 rounded-full font-semibold ${
                                  adm.telegramSent
                                    ? 'bg-emerald-500/15 text-[var(--mint)]'
                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                                }`}
                              >
                                {translate(
                                  lang,
                                  adm.telegramSent ? 'adm.admissions.tg.ok' : 'adm.admissions.tg.db'
                                )}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              aria-label={adm.name}
                              value={adm.status}
                              disabled={admissionBusyId === adm.id}
                              onChange={(e) =>
                                void handleAdmissionStatusChange(
                                  adm.id,
                                  e.target.value as AdmissionStatus
                                )
                              }
                              className="px-2.5 py-1.5 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold"
                            >
                              <option value="new">{translate(lang, 'adm.admissions.status.new')}</option>
                              <option value="contacted">{translate(lang, 'adm.admissions.status.contacted')}</option>
                              <option value="accepted">{translate(lang, 'adm.admissions.status.accepted')}</option>
                            </select>
                            <button
                              type="button"
                              disabled={admissionBusyId === adm.id}
                              onClick={() => void handleDeleteAdmission(adm.id)}
                              className="p-2 rounded-lg text-[var(--coral)] hover:bg-red-500/10 transition"
                              aria-label={translate(lang, 'adm.delete')}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        {adm.msg && (
                          <p className="text-sm text-[var(--muted)] bg-[var(--surface)] p-2.5 rounded-xl border border-[var(--line)]">
                            {adm.msg}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <>
                  {/* Stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)]">
                      <div className="text-2xl font-extrabold">{stats.total}</div>
                      <div className="text-xs text-[var(--muted)]">{translate(lang, 'adm.stat.total')}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)]">
                      <div className="text-2xl font-extrabold text-[var(--cobalt)]">
                        {stats.homerooms}/{ALL_CLASS_IDS.length}
                      </div>
                      <div className="text-xs text-[var(--muted)]">{translate(lang, 'adm.stat.homerooms')}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)]">
                      <div className="text-2xl font-extrabold text-[var(--mint)]">{stats.totalCerts}</div>
                      <div className="text-xs text-[var(--muted)]">{translate(lang, 'adm.stat.certs')}</div>
                    </div>
                    <div className="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)]">
                      <div className="text-2xl font-extrabold">{stats.persistedCount}</div>
                      <div className="text-xs text-[var(--muted)]">{translate(lang, 'adm.stat.persisted')}</div>
                    </div>
                  </div>

                  {/* Search & filters */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['all', 'adm.filter.all'],
                          ['withClass', 'adm.filter.class'],
                          ['withCert', 'adm.filter.cert'],
                          ['incomplete', 'adm.filter.empty'],
                        ] as const
                      ).map(([key, labelKey]) => (
                        <button
                          key={key}
                          type="button"
                          className="chipf"
                          aria-pressed={filter === key}
                          onClick={() => setFilter(key)}
                        >
                          {translate(lang, labelKey)}
                        </button>
                      ))}
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={translate(lang, 't.search.ph')}
                        className="w-full pl-9 pr-3.5 py-2 rounded-full border border-[var(--line)] bg-[var(--bg)] text-sm"
                      />
                    </div>
                  </div>

                  {/* Teachers list */}
                  <div className="space-y-2">
                    {filteredTeachers.map((t) => (
                      <div
                        key={t.id}
                        className="p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] flex flex-wrap items-center justify-between gap-3 hover:border-[var(--cobalt)] transition"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-11 h-11 rounded-xl bg-[var(--cobalt)] text-[var(--btn-fg)] font-bold grid place-items-center overflow-hidden shrink-0 relative">
                            <span>{t.ini}</span>
                            {t.img ? (
                              <img
                                src={t.img}
                                alt={t.name}
                                loading="lazy"
                                decoding="async"
                                className="absolute inset-0 w-full h-full object-cover object-top"
                                referrerPolicy="no-referrer"
                                onError={(ev) => {
                                  ev.currentTarget.style.display = 'none';
                                }}
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm sm:text-base truncate">
                              {t.name}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-[var(--muted)]">
                              <span>{resolveSubjectText(lang, t.subj)}</span>
                              {t.home && (
                                <span className="px-2 py-0.5 rounded-full bg-[var(--surface2)] text-[var(--cobalt)] font-semibold">
                                  {t.home}
                                </span>
                              )}
                              {t.classes && (
                                <span className="px-2 py-0.5 rounded-full border border-[var(--line)]">
                                  {t.classes}
                                </span>
                              )}
                              {t.certificates.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-[var(--mint)] font-semibold">
                                  {t.certificates.length} {translate(lang, 't.certificates').toLowerCase()}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn sm"
                          onClick={() => loadTeacherIntoEditor(t, false)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{translate(lang, 'adm.edit')}</span>
                        </button>
                      </div>
                    ))}
                    {filteredTeachers.length === 0 && (
                      <p className="py-10 text-center text-sm text-[var(--muted)]">
                        {translate(lang, 't.empty')}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
