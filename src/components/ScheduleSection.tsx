import { memo, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock, Download, Pencil, WifiOff, X } from 'lucide-react';
import {
  formatRoom,
  getDaysFull,
  getDaysShort,
  resolveLessonLabel,
  resolveSubjectText,
  SCHEDULE_DAY_KEYS,
  subjectHue,
} from '../data/schoolData';
import { formatTr, translate } from '../data/translations';
import { ClassItem, Lang, TeacherRecord } from '../types/school';
import { downloadClassScheduleImage } from '../utils/scheduleDownload';

export const ScheduleSection = memo(function ScheduleSection({
  lang,
  classes,
  teachers,
  isAdmin,
  canEditSchedule = false,
  onEditSchedule,
  onOpenTeacher,
  onToast,
}: {
  lang: Lang;
  classes: ClassItem[];
  teachers: TeacherRecord[];
  isAdmin: boolean;
  canEditSchedule?: boolean;
  onEditSchedule: (classId: string) => void;
  onOpenTeacher: (teacherId: string) => void;
  onToast?: (msg: string) => void;
}) {
  const canEdit = isAdmin || canEditSchedule;
  const [stageFilter, setStageFilter] = useState<'all' | '0' | '1' | '2'>('all');
  const [selectedClassId, setSelectedClassId] = useState<string>('5-A');
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => {
    const day = new Date().getDay();
    // Map Sun(0)->0, Mon(1)->0 ... Sat(6)->5
    return day === 0 ? 0 : Math.min(5, day - 1);
  });
  const [viewMode, setViewMode] = useState<'auto' | 'day' | 'week'>('auto');
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [downloading, setDownloading] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ dataUrl: string; filename: string } | null>(
    null
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const visibleClasses = useMemo(() => {
    if (stageFilter === 'all') return classes;
    return classes.filter((c) => String(c.lv) === stageFilter);
  }, [classes, stageFilter]);

  const activeClass = useMemo(() => {
    return (
      visibleClasses.find((c) => c.id === selectedClassId) ||
      visibleClasses[0] ||
      classes[0]
    );
  }, [visibleClasses, classes, selectedClassId]);

  const homeTeacher = useMemo(() => {
    if (!activeClass?.homeTeacherId) return null;
    return teachers.find((t) => t.id === activeClass.homeTeacherId) || null;
  }, [activeClass, teachers]);

  const daysShort = getDaysShort(lang, true);
  const daysFull = getDaysFull(lang, true);
  const times = activeClass?.times || [];

  const handleStageChange = (lvl: 'all' | '0' | '1' | '2') => {
    setStageFilter(lvl);
    const nextList = lvl === 'all' ? classes : classes.filter((c) => String(c.lv) === lvl);
    if (nextList.length > 0 && !nextList.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(nextList[0].id);
    }
  };

  const handleDownloadImage = async () => {
    if (!activeClass) return;
    if (!isOnline) {
      onToast?.(translate(lang, 'sch.dl.offline'));
      return;
    }
    setDownloading(true);
    try {
      const result = await downloadClassScheduleImage(activeClass, homeTeacher, lang);
      if (result.mode === 'preview') {
        setPreviewImage({ dataUrl: result.dataUrl, filename: result.filename });
      } else if (result.mode === 'apk') {
        onToast?.(translate(lang, 'sch.dl.done.apk'));
      } else {
        onToast?.(translate(lang, 'sch.dl.done'));
      }
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : translate(lang, 'sch.dl.offline'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className="sec schedule-sec" id="schedule">
      <div className="wrap">
        <div className="head">
          <div>
            <span className="eyebrow">{translate(lang, 'sch.eyebrow')}</span>
            <h2>{translate(lang, 'sch.h2')}</h2>
          </div>
          <div className="flex flex-col items-start gap-3">
            <p className="sub">{translate(lang, 'sch.sub')}</p>
            <div className="flex flex-wrap items-center gap-2">
              {activeClass && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => void handleDownloadImage()}
                  disabled={downloading}
                  title={translate(lang, isOnline ? 'sch.dl.onlineHint' : 'sch.dl.offline')}
                >
                  {isOnline ? (
                    <Download className="w-4 h-4 shrink-0" />
                  ) : (
                    <WifiOff className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {downloading
                      ? translate(lang, 'sch.dl.saving')
                      : translate(lang, 'sch.dl.btn')}
                  </span>
                </button>
              )}
              {canEdit && activeClass && (
                <button
                  type="button"
                  className="adm-trigger"
                  onClick={() => onEditSchedule(activeClass.id)}
                >
                  <Pencil className="w-4 h-4" />
                  <span>{translate(lang, 'sch.edit')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Grade level filter + view switcher */}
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
                type="button"
                className="chipf"
                aria-pressed={stageFilter === lvl}
                onClick={() => handleStageChange(lvl)}
              >
                {translate(lang, key)}
              </button>
            ))}
          </div>

          <div className="sch-view-toggle" role="group" aria-label={translate(lang, 'sch.eyebrow')}>
            <button
              type="button"
              aria-pressed={viewMode === 'day'}
              onClick={() => setViewMode('day')}
            >
              {translate(lang, 'sch.view.day')}
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'week' || viewMode === 'auto'}
              onClick={() => setViewMode('week')}
            >
              {translate(lang, 'sch.view.week')}
            </button>
          </div>
        </div>

        {/* Class selection bar */}
        <div className="sch-class-pills" role="tablist" aria-label={translate(lang, 'nav.classes')}>
          {visibleClasses.map((c) => {
            const isSelected = activeClass?.id === c.id;
            return (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedClassId(c.id)}
                className={`sch-cls-pill ${isSelected ? 'active' : ''}`}
              >
                <span>{c.id}</span>
                {c.hasCustomSchedule && <i className="sch-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>

        {activeClass && (
          <div className="card sch-board">
            {/* Active class summary strip */}
            <div className="sch-board-head">
              <div className="flex items-center gap-3 flex-wrap min-w-0 flex-1">
                <span className="sch-cls-badge">{activeClass.id}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-bold">
                      {formatTr(lang, 'cls.title', { id: activeClass.id })}
                    </h3>
                    <span className="tag">
                      {translate(lang, `sch.shift.${activeClass.shift || '1'}`)}
                    </span>
                    {activeClass.hasCustomSchedule && (
                      <span className="sch-updated-pill">
                        {translate(lang, 'sch.custom.badge')}
                      </span>
                    )}
                  </div>
                  <div className="text-sm text-[var(--muted)] flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                    {activeClass.room && <span>{formatRoom(lang, activeClass.room)}</span>}
                    {homeTeacher && (
                      <button
                        type="button"
                        onClick={() => onOpenTeacher(homeTeacher.id)}
                        className="underline decoration-dotted underline-offset-4 hover:text-[var(--cobalt)] text-left break-words"
                      >
                        {translate(lang, 't.hr')}: {homeTeacher.name} ({resolveSubjectText(lang, homeTeacher.subj)})
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleDownloadImage()}
                  disabled={downloading}
                  className="btn sm"
                >
                  {isOnline ? (
                    <Download className="w-3.5 h-3.5" />
                  ) : (
                    <WifiOff className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {downloading
                      ? translate(lang, 'sch.dl.saving')
                      : translate(lang, 'sch.dl.short')}
                  </span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEditSchedule(activeClass.id)}
                    className="btn ghost sm"
                    style={{ color: 'var(--ink)' }}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>{translate(lang, 'adm.edit')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Day tabs for mobile or Day view */}
            <div className={`sch-day-mode ${viewMode === 'week' ? 'hidden-force' : viewMode === 'day' ? 'show-always' : ''}`}>
              <div className="sch-day-tabs" role="tablist">
                {SCHEDULE_DAY_KEYS.map((key, idx) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={selectedDayIdx === idx}
                    onClick={() => setSelectedDayIdx(idx)}
                    className={`sch-day-tab ${selectedDayIdx === idx ? 'active' : ''}`}
                  >
                    {daysShort[idx]}
                  </button>
                ))}
              </div>

              <div className="sch-day-list">
                <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--muted)] mb-2">
                  <CalendarDays className="w-3.5 h-3.5 text-[var(--cobalt)]" />
                  <span>{daysFull[selectedDayIdx]}</span>
                </div>
                {times.map((t, i) => {
                  const rawLesson = activeClass.sch[selectedDayIdx]?.[i] || '';
                  const label = resolveLessonLabel(lang, rawLesson);
                  return (
                    <div key={`${i}-${t}`} className="sch-lesson-row">
                      <div className="sch-lesson-time">
                        <small>{formatTr(lang, 'sch.period', { n: i + 1 })}</small>
                        <b>
                          <Clock className="w-3 h-3 inline mr-1 opacity-70" />
                          {t}
                        </b>
                      </div>
                      <div className="sch-lesson-name">
                        {label ? (
                          <span
                            className="sch-pill"
                            style={{ '--h': subjectHue(rawLesson) } as React.CSSProperties}
                          >
                            {label}
                          </span>
                        ) : (
                          <span className="text-sm text-[var(--muted)]">
                            {translate(lang, 'sch.empty.slot')}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Weekly table for desktop or explicit Week view */}
            <div className={`sch-week-mode ${viewMode === 'day' ? 'hidden-force' : viewMode === 'week' ? 'show-always' : ''}`}>
              <div className="ttw">
                <table className="tt sch-table">
                  <thead>
                    <tr>
                      <th>{translate(lang, 'sch.time')}</th>
                      {daysFull.map((dayName, dIdx) => (
                        <th key={dayName}>
                          <span className="hidden lg:inline">{dayName}</span>
                          <span className="lg:hidden">{daysShort[dIdx]}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {times.map((t, i) => (
                      <tr key={`${i}-${t}`}>
                        <th>
                          <div className="sch-t-num">{i + 1}</div>
                          <div>{t}</div>
                        </th>
                        {SCHEDULE_DAY_KEYS.map((_, dIdx) => {
                          const rawLesson = activeClass.sch[dIdx]?.[i] || '';
                          const label = resolveLessonLabel(lang, rawLesson);
                          return (
                            <td key={dIdx}>
                              {label ? (
                                <span style={{ '--h': subjectHue(rawLesson) } as React.CSSProperties}>
                                  {label}
                                </span>
                              ) : (
                                <em className="sch-empty-dash">—</em>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {activeClass.scheduleNote ? (
              <p className="sch-note-box">{activeClass.scheduleNote}</p>
            ) : (
              <p className="muted text-xs mt-3">{translate(lang, 'c.tt.note')}</p>
            )}
          </div>
        )}
      </div>

      {previewImage && (
        <div
          className="fixed inset-0 z-[136] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={translate(lang, 'sch.dl.preview.title')}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewImage(null);
          }}
        >
          <div className="w-full max-w-2xl rounded-3xl bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] p-4 sm:p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold">{translate(lang, 'sch.dl.preview.title')}</h3>
                <p className="text-xs text-[var(--muted)]">{translate(lang, 'sch.dl.ios.hint')}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPreviewImage(null)}
                aria-label={translate(lang, 'sx.aria')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-2xl overflow-hidden border border-[var(--line)] bg-[var(--surface2)] max-h-[65vh] overflow-y-auto">
              <img
                src={previewImage.dataUrl}
                alt={previewImage.filename}
                className="w-full h-auto block"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <a
                href={previewImage.dataUrl}
                download={previewImage.filename}
                className="btn sm"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>{translate(lang, 'sch.dl.save')}</span>
              </a>
              <button
                type="button"
                className="btn ghost sm"
                style={{ color: 'var(--ink)' }}
                onClick={() => setPreviewImage(null)}
              >
                <span>{translate(lang, 'sx.aria')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
});
