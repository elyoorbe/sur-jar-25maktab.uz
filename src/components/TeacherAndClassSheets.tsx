import { useEffect, useState } from 'react';
import { Award, Download, ExternalLink, Pencil, WifiOff, X } from 'lucide-react';
import {
  CO_GRADIENTS,
  COORDINATORS,
  formatRoom,
  formatYears,
  getDaysFull,
  getDaysShort,
  GROUP_GRADIENTS,
  resolveLessonLabel,
  resolveSubjectText,
  STAFF_GRADIENTS,
  subjectHue,
  TIMES,
} from '../data/schoolData';
import { formatTr, translate } from '../data/translations';
import { ClassItem, Lang, TeacherRecord } from '../types/school';
import { normalizeSafeUrl } from '../utils/imageCompress';
import { downloadClassScheduleImage } from '../utils/scheduleDownload';
import { Ico } from './SvgIcons';

export type SheetState =
  | { type: 'teacher'; teacherId: string }
  | { type: 'class'; classId: string }
  | null;

function isSafeDisplayUrl(rawUrl: string): { href: string; isImage: boolean } | null {
  const val = normalizeSafeUrl(rawUrl);
  if (!val) return null;
  if (val.startsWith('data:image/')) {
    return { href: val, isImage: true };
  }
  try {
    const parsed = new URL(val, window.location.origin);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      const isImage = /\.(png|jpe?g|webp|avif|gif)(\?|$)/i.test(parsed.pathname);
      return { href: parsed.href, isImage };
    }
  } catch {
    return null;
  }
  return null;
}

export function TeacherAndClassSheets({
  lang,
  sheet,
  teachers,
  classes,
  isAdmin,
  editableTeacherId = null,
  canEditSchedule = false,
  onClose,
  onOpenTeacher,
  onOpenClass,
  onFocusCoordinator,
  onEditTeacher,
  onEditSchedule,
  onToast,
}: {
  lang: Lang;
  sheet: SheetState;
  teachers: TeacherRecord[];
  classes: ClassItem[];
  isAdmin: boolean;
  editableTeacherId?: string | null;
  canEditSchedule?: boolean;
  onClose: () => void;
  onOpenTeacher: (teacherId: string) => void;
  onOpenClass: (classId: string) => void;
  onFocusCoordinator: (coIndex: number) => void;
  onEditTeacher: (teacher: TeacherRecord) => void;
  onEditSchedule?: (classId: string) => void;
  onToast?: (msg: string) => void;
}) {
  const [brokenCertIds, setBrokenCertIds] = useState<Record<string, boolean>>({});
  const [downloadingSchedule, setDownloadingSchedule] = useState(false);
  const [previewImage, setPreviewImage] = useState<{ dataUrl: string; filename: string } | null>(
    null
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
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
  useEffect(() => {
    if (sheet) {
      document.body.classList.add('lock');
    } else {
      document.body.classList.remove('lock');
    }
    return () => {
      document.body.classList.remove('lock');
    };
  }, [sheet]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sheet) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sheet, onClose]);

  const teacher =
    sheet?.type === 'teacher'
      ? teachers.find((t) => t.id === sheet.teacherId) || null
      : null;

  const cls =
    sheet?.type === 'class'
      ? classes.find((c) => c.id === sheet.classId) || null
      : null;

  const teacherIndex = teacher ? teachers.findIndex((t) => t.id === teacher.id) : 0;
  const teacherGradient = teacher
    ? GROUP_GRADIENTS[teacher.grp] || STAFF_GRADIENTS[Math.max(0, teacherIndex) % STAFF_GRADIENTS.length]
    : STAFF_GRADIENTS[0];

  const taughtClassesList = teacher?.classes
    ? teacher.classes
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    : [];

  const classHomeTeacher =
    cls?.homeTeacherId ? teachers.find((t) => t.id === cls.homeTeacherId) || null : null;
  const classCoordinator = cls ? COORDINATORS[cls.lv] : null;

  return (
    <>
      <div
        className={`scrim ${sheet ? 'on' : ''}`}
        onClick={onClose}
        aria-hidden={!sheet}
      />
      <aside
        className={`sheet ${sheet ? 'on' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={translate(lang, 'sheet.aria')}
        aria-hidden={!sheet}
      >
        <button
          className="sheet-x icon-btn"
          type="button"
          aria-label={translate(lang, 'sx.aria')}
          onClick={onClose}
        >
          <Ico name="i-x" />
        </button>

        {teacher && (
          <div className="sbody">
            <div className="s-top t-profile-head">
              <div
                className="avatar s-av"
                style={{ '--g': teacherGradient } as React.CSSProperties}
              >
                {teacher.img ? (
                  <img
                    className="ph"
                    src={teacher.img}
                    alt={teacher.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : null}
                {teacher.ini}
              </div>
              <div>
                <span className="tag">{translate(lang, 't.profile')}</span>
                <h3>{teacher.name}</h3>
                <p className="muted">{resolveSubjectText(lang, teacher.subj)}</p>
              </div>
            </div>

            {(isAdmin || (editableTeacherId && teacher.id === editableTeacherId)) && (
              <div>
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => onEditTeacher(teacher)}
                >
                  <Pencil className="w-4 h-4" />
                  <span>{translate(lang, 'adm.edit.full')}</span>
                </button>
              </div>
            )}

            <section className="t-profile-section">
              <h4 className="s-h">{translate(lang, 't.info')}</h4>
              <dl className="t-info">
                <div>
                  <dt>{translate(lang, 't.fullname')}</dt>
                  <dd>{teacher.name}</dd>
                </div>
                <div>
                  <dt>{translate(lang, 't.subject')}</dt>
                  <dd>
                    {teacher.subj === 'sub.teacher' || !teacher.subj ? (
                      <span className="t-missing">{translate(lang, 't.missing')}</span>
                    ) : (
                      resolveSubjectText(lang, teacher.subj)
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{translate(lang, 't.education')}</dt>
                  <dd>
                    {teacher.education ? (
                      teacher.education
                    ) : (
                      <span className="t-missing">{translate(lang, 't.missing')}</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{translate(lang, 't.experience')}</dt>
                  <dd>
                    {teacher.exp != null ? (
                      formatYears(lang, teacher.exp)
                    ) : (
                      <span className="t-missing">{translate(lang, 't.missing')}</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>{translate(lang, 't.category')}</dt>
                  <dd>
                    {teacher.cat ? (
                      translate(lang, `cat.${teacher.cat}`)
                    ) : (
                      <span className="t-missing">{translate(lang, 't.missing')}</span>
                    )}
                  </dd>
                </div>
                {teacher.room && (
                  <div>
                    <dt>{translate(lang, 't.stat.room')}</dt>
                    <dd>{formatRoom(lang, teacher.room)}</dd>
                  </div>
                )}
              </dl>
            </section>

            <section className="t-profile-section">
              <h4 className="s-h">{translate(lang, 't.about')}</h4>
              <p className={`t-about ${teacher.about ? '' : 't-missing'}`}>
                {teacher.about || translate(lang, 't.about.empty')}
              </p>
            </section>

            {teacher.q && (
              <blockquote className="s-quote">
                «{teacher.q.startsWith('q') ? translate(lang, teacher.q) : teacher.q}»
              </blockquote>
            )}

            {teacher.home && (
              <>
                <h4 className="s-h">{translate(lang, 't.hr')}</h4>
                <div className="pills">
                  <button
                    className="pillb"
                    type="button"
                    onClick={() => onOpenClass(teacher.home)}
                  >
                    {formatTr(lang, 't.thiscls', { h: teacher.home })}
                  </button>
                </div>
              </>
            )}

            {taughtClassesList.length > 0 && (
              <>
                <h4 className="s-h">{translate(lang, 't.sec.teaches')}</h4>
                <div className="pills">
                  {taughtClassesList.map((c) => (
                    <button
                      key={c}
                      className="pillb"
                      type="button"
                      onClick={() => onOpenClass(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </>
            )}

            {teacher.room && (
              <>
                <h4 className="s-h">{translate(lang, 't.sec.meet')}</h4>
                <p>
                  <b>{getDaysFull(lang)[Math.max(0, teacherIndex) % 5]}</b>, 14:00–15:30,{' '}
                  {formatRoom(lang, teacher.room)}
                </p>
              </>
            )}

            <section className="t-profile-section">
              <h4 className="s-h">
                {translate(lang, 't.certificates')} ({teacher.certificates.length})
              </h4>
              {teacher.certificates.length > 0 ? (
                <div className="t-certificates">
                  {teacher.certificates.map((cert) => {
                    const safeUrl = isSafeDisplayUrl(cert.url || '');
                    const title = cert.title || translate(lang, 't.certificate');
                    const showImage = Boolean(safeUrl?.isImage && !brokenCertIds[cert.id]);
                    return (
                      <article key={cert.id} className="t-certificate">
                        {showImage && safeUrl && (
                          <img
                            src={safeUrl.href}
                            alt={title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenCertIds((prev) => ({ ...prev, [cert.id]: true }))
                            }
                          />
                        )}
                        <div className="flex items-start gap-2">
                          <Award className="w-4 h-4 mt-0.5 text-[var(--cobalt)] shrink-0" />
                          <h5>{title}</h5>
                        </div>
                        {cert.issuer && <p>{cert.issuer}</p>}
                        {cert.date && <p>{cert.date}</p>}
                        {safeUrl && !safeUrl.href.startsWith('data:') ? (
                          <a
                            href={safeUrl.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-sm"
                          >
                            <span>{translate(lang, 't.certificate.open')}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : !safeUrl ? (
                          <p>{translate(lang, 't.certificate.file.empty')}</p>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="t-cert-empty">{translate(lang, 't.certificates.empty')}</p>
              )}
            </section>
          </div>
        )}

        {cls && (
          <div className="sbody">
            {(() => {
              const pct = Math.round((cls.st / cls.cap) * 100);
              const colr =
                cls.lv === 0 ? 'var(--mint)' : cls.lv === 1 ? 'var(--cobalt)' : 'var(--coral)';
              const homeGrad = classHomeTeacher
                ? GROUP_GRADIENTS[classHomeTeacher.grp] || STAFF_GRADIENTS[0]
                : STAFF_GRADIENTS[0];

              return (
                <>
                  <div className="s-top" style={{ '--c': colr } as React.CSSProperties}>
                    <div className="bigcls">
                      {cls.g}-{cls.L}
                    </div>
                    <div>
                      <span className="tag">{translate(lang, cls.prof)}</span>
                      <h3>{formatTr(lang, 'cls.title', { id: cls.id })}</h3>
                      <p className="muted">{translate(lang, `lv.${cls.lv}`)}</p>
                    </div>
                  </div>

                  <div className="s-stats">
                    <div>
                      <b>
                        {cls.st}/{cls.cap}
                      </b>
                      <small>{translate(lang, 'c.stat.students')}</small>
                    </div>
                    <div>
                      <b>{cls.room ? formatRoom(lang, cls.room) : '—'}</b>
                      <small>{translate(lang, 't.stat.room')}</small>
                    </div>
                    <div>
                      <b>{cls.n * 5}</b>
                      <small>{translate(lang, 'c.stat.lessons')}</small>
                    </div>
                  </div>

                  <div style={{ '--c': colr } as React.CSSProperties}>
                    <div className="capbar" style={{ '--w': `${pct}%` } as React.CSSProperties}>
                      <i />
                    </div>
                    <p className="muted" style={{ marginTop: '6px', fontSize: '.85rem' }}>
                      {formatTr(lang, 'c.fill', { n: pct })}
                    </p>
                  </div>

                  {classHomeTeacher && (
                    <>
                      <h4 className="s-h">{translate(lang, 't.hr')}</h4>
                      <button
                        className="person"
                        type="button"
                        onClick={() => onOpenTeacher(classHomeTeacher.id)}
                      >
                        <span
                          className="avatar mini"
                          style={{ '--g': homeGrad } as React.CSSProperties}
                        >
                          {classHomeTeacher.img ? (
                            <img
                              className="ph"
                              src={classHomeTeacher.img}
                              alt={classHomeTeacher.name}
                              referrerPolicy="no-referrer"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : null}
                          {classHomeTeacher.ini}
                        </span>
                        <span>
                          <b>{classHomeTeacher.name}</b>
                          <small>{resolveSubjectText(lang, classHomeTeacher.subj)}</small>
                        </span>
                      </button>
                    </>
                  )}

                  {classCoordinator && (
                    <>
                      <h4 className="s-h">{translate(lang, 'c.co')}</h4>
                      <button
                        className="person"
                        type="button"
                        onClick={() => onFocusCoordinator(cls.lv)}
                      >
                        <span
                          className="avatar mini"
                          style={{ '--g': CO_GRADIENTS[cls.lv] } as React.CSSProperties}
                        >
                          {classCoordinator.ini}
                        </span>
                        <span>
                          <b>{classCoordinator.name}</b>
                          <small>{translate(lang, classCoordinator.role)}</small>
                        </span>
                      </button>
                    </>
                  )}

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="s-h" style={{ margin: 0 }}>{translate(lang, 'c.tt')}</h4>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="btn sm"
                        disabled={downloadingSchedule}
                        onClick={() => {
                          if (!isOnline) {
                            onToast?.(translate(lang, 'sch.dl.offline'));
                            return;
                          }
                          setDownloadingSchedule(true);
                          downloadClassScheduleImage(cls, classHomeTeacher, lang)
                            .then((result) => {
                              if (result.mode === 'preview') {
                                setPreviewImage({
                                  dataUrl: result.dataUrl,
                                  filename: result.filename,
                                });
                              } else {
                                onToast?.(
                                  translate(
                                    lang,
                                    result.mode === 'apk' ? 'sch.dl.done.apk' : 'sch.dl.done'
                                  )
                                );
                              }
                            })
                            .catch((err) => {
                              onToast?.(
                                err instanceof Error
                                  ? err.message
                                  : translate(lang, 'sch.dl.offline')
                              );
                            })
                            .finally(() => setDownloadingSchedule(false));
                        }}
                      >
                        {isOnline ? (
                          <Download className="w-3.5 h-3.5" />
                        ) : (
                          <WifiOff className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {downloadingSchedule
                            ? translate(lang, 'sch.dl.saving')
                            : translate(lang, 'sch.dl.short')}
                        </span>
                      </button>
                      {(isAdmin || canEditSchedule) && onEditSchedule && (
                        <button
                          type="button"
                          className="adm-trigger"
                          onClick={() => onEditSchedule(cls.id)}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>{translate(lang, 'sch.edit')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="ttw">
                    <table className="tt">
                      <tbody>
                        <tr>
                          <th />
                          {getDaysShort(lang, true).map((d) => (
                            <th key={d}>{d}</th>
                          ))}
                        </tr>
                        {Array.from({ length: cls.n }, (_, i) => {
                          const slotTime = cls.times?.[i] || TIMES[i] || `${i + 1}`;
                          return (
                            <tr key={`${i}-${slotTime}`}>
                              <th>{slotTime}</th>
                              {[0, 1, 2, 3, 4, 5].map((d) => {
                                const s = cls.sch[d]?.[i] || '';
                                const label = resolveLessonLabel(lang, s);
                                return (
                                  <td key={d}>
                                    {label ? (
                                      <span style={{ '--h': subjectHue(s) } as React.CSSProperties}>
                                        {label}
                                      </span>
                                    ) : (
                                      <em className="sch-empty-dash">—</em>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <p className="muted" style={{ fontSize: '.82rem' }}>
                    {cls.scheduleNote || translate(lang, 'c.tt.note')}
                  </p>
                </>
              );
            })()}
          </div>
        )}
      </aside>

      {previewImage && (
        <div
          className="fixed inset-0 z-[140] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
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
    </>
  );
}
