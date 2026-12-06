import { useEffect, useState } from 'react';
import { Check, Clock, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  ALL_CLASS_IDS,
  buildDefaultScheduleForClass,
  DEFAULT_TIMES_SHIFT_1,
  DEFAULT_TIMES_SHIFT_2,
  getDaysFull,
  getDaysShort,
  resolveLessonLabel,
  SCHEDULE_DAY_KEYS,
} from '../data/schoolData';
import { formatTr, translate } from '../data/translations';
import {
  deleteScheduleFromFirestore,
  saveScheduleToFirestore,
} from '../services/schedulesService';
import { ClassScheduleRecord, Lang, ScheduleDayKey } from '../types/school';

const LESSON_PRESET_KEYS = [
  'sub.mat',
  'sub.alg',
  'sub.ona',
  'sub.eng',
  'sub.fiz',
  'sub.kim',
  'sub.bio',
  'sub.tar',
  'sub.geo',
  'sub.inf',
  'sub.dast',
  'sub.rob',
  'sub.huq',
  'sub.bosh',
  'sub.oqish',
  'sub.olam',
  'sub.tas',
  'sub.mus',
  'sub.jis',
  'sub.shax',
] as const;

export function ScheduleEditorModal({
  lang,
  open,
  initialClassId,
  schedules,
  uid,
  onClose,
  onToast,
}: {
  lang: Lang;
  open: boolean;
  initialClassId: string;
  schedules: Map<string, ClassScheduleRecord>;
  uid: string;
  onClose: () => void;
  onToast: (msg: string) => void;
}) {
  const [selectedClassId, setSelectedClassId] = useState(initialClassId || '1-A');
  const [draft, setDraft] = useState<ClassScheduleRecord>(() =>
    buildDefaultScheduleForClass(initialClassId || '1-A')
  );
  const [activeDayIdx, setActiveDayIdx] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedClassId(initialClassId || '1-A');
    }
  }, [open, initialClassId]);

  useEffect(() => {
    const existing = schedules.get(selectedClassId);
    const base = existing || buildDefaultScheduleForClass(selectedClassId);
    setDraft({
      ...base,
      times: [...base.times],
      days: {
        du: [...base.days.du],
        se: [...base.days.se],
        ch: [...base.days.ch],
        pa: [...base.days.pa],
        ju: [...base.days.ju],
        sh: [...base.days.sh],
      },
    });
    setErrorMsg(null);
  }, [selectedClassId, schedules, open]);

  if (!open) return null;

  const daysFull = getDaysFull(lang, true);
  const daysShort = getDaysShort(lang, true);
  const activeDayKey: ScheduleDayKey = SCHEDULE_DAY_KEYS[activeDayIdx] || 'du';

  const handleShiftChange = (shift: '1' | '2') => {
    const template = shift === '2' ? DEFAULT_TIMES_SHIFT_2 : DEFAULT_TIMES_SHIFT_1;
    setDraft((prev) => ({
      ...prev,
      shift,
      times: prev.times.map((_, idx) => template[idx] || prev.times[idx] || `${13 + idx}:00`),
    }));
  };

  const handleAddPeriod = () => {
    if (draft.times.length >= 8) return;
    const nextIdx = draft.times.length;
    const template = draft.shift === '2' ? DEFAULT_TIMES_SHIFT_2 : DEFAULT_TIMES_SHIFT_1;
    const nextTime = template[nextIdx] || (draft.shift === '2' ? '18:55' : '14:50');
    setDraft((prev) => {
      const nextDays = { ...prev.days };
      SCHEDULE_DAY_KEYS.forEach((k) => {
        nextDays[k] = [...nextDays[k], ''];
      });
      return {
        ...prev,
        times: [...prev.times, nextTime],
        days: nextDays,
      };
    });
  };

  const handleRemovePeriod = () => {
    if (draft.times.length <= 1) return;
    setDraft((prev) => {
      const nextLen = prev.times.length - 1;
      const nextDays = { ...prev.days };
      SCHEDULE_DAY_KEYS.forEach((k) => {
        nextDays[k] = nextDays[k].slice(0, nextLen);
      });
      return {
        ...prev,
        times: prev.times.slice(0, nextLen),
        days: nextDays,
      };
    });
  };

  const handleLessonChange = (dayKey: ScheduleDayKey, periodIdx: number, val: string) => {
    setDraft((prev) => {
      const row = [...prev.days[dayKey]];
      row[periodIdx] = val;
      return {
        ...prev,
        days: {
          ...prev.days,
          [dayKey]: row,
        },
      };
    });
  };

  const handleTimeChange = (periodIdx: number, val: string) => {
    setDraft((prev) => {
      const nextTimes = [...prev.times];
      nextTimes[periodIdx] = val;
      return { ...prev, times: nextTimes };
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await saveScheduleToFirestore(draft, uid);
      onToast(translate(lang, 'sch.ed.saved'));
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await deleteScheduleFromFirestore(selectedClassId);
      setDraft(buildDefaultScheduleForClass(selectedClassId));
      onToast(translate(lang, 'sch.ed.reset.done'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tiklashda xatolik yuz berdi');
    } finally {
      setSaving(false);
    }
  };

  const isCustomPersisted = schedules.has(selectedClassId);

  return (
    <div
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={translate(lang, 'sch.ed.title')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[var(--line)]">
          <div>
            <h3 className="text-lg font-bold">{translate(lang, 'sch.ed.title')}</h3>
            <p className="text-xs text-[var(--muted)]">{selectedClassId}</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label={translate(lang, 'sx.aria')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {errorMsg && (
            <div className="p-3.5 rounded-2xl border border-[var(--coral)] bg-red-500/10 text-sm text-[var(--coral)]">
              {errorMsg}
            </div>
          )}

          {/* Class & Shift selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="grid gap-1.5">
              <span className="text-xs font-semibold text-[var(--muted)]">
                {translate(lang, 'sch.ed.class')}
              </span>
              <select
                value={selectedClassId}
                onChange={(e) => setSelectedClassId(e.target.value)}
                className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-semibold"
              >
                {ALL_CLASS_IDS.map((cid) => (
                  <option key={cid} value={cid}>
                    {formatTr(lang, 'cls.title', { id: cid })}
                    {schedules.has(cid) ? ` ✓` : ''}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-1.5">
              <span className="text-xs font-semibold text-[var(--muted)]">
                {translate(lang, 'sch.ed.shift')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['1', '2'] as const).map((sh) => (
                  <button
                    key={sh}
                    type="button"
                    onClick={() => handleShiftChange(sh)}
                    className={`rounded-xl border px-3 py-2.5 text-sm font-semibold transition ${
                      draft.shift === sh
                        ? 'border-[var(--cobalt)] bg-[var(--cobalt)] text-[var(--btn-fg)]'
                        : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)]'
                    }`}
                  >
                    {translate(lang, `sch.shift.${sh}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Day selector tabs */}
          <div className="flex flex-wrap gap-1.5">
            {SCHEDULE_DAY_KEYS.map((dayKey, idx) => (
              <button
                key={dayKey}
                type="button"
                onClick={() => setActiveDayIdx(idx)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold border transition ${
                  activeDayIdx === idx
                    ? 'bg-[var(--ink)] text-[var(--bg)] border-[var(--ink)]'
                    : 'bg-[var(--bg)] text-[var(--muted)] border-[var(--line)] hover:border-[var(--cobalt)]'
                }`}
              >
                <span className="sm:hidden">{daysShort[idx]}</span>
                <span className="hidden sm:inline">{daysFull[idx]}</span>
              </button>
            ))}
          </div>

          {/* Periods editor for active day */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm font-bold flex items-center gap-2">
                <Clock className="w-4 h-4 text-[var(--cobalt)]" />
                <span>{daysFull[activeDayIdx]}</span>
              </span>
              <div className="flex items-center gap-2">
                {draft.times.length < 8 && (
                  <button
                    type="button"
                    onClick={handleAddPeriod}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--cobalt)]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{translate(lang, 'sch.ed.addrow')}</span>
                  </button>
                )}
                {draft.times.length > 1 && (
                  <button
                    type="button"
                    onClick={handleRemovePeriod}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--line)] bg-[var(--bg)] px-3 py-1.5 text-xs font-semibold text-[var(--coral)] hover:border-[var(--coral)]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{translate(lang, 'sch.ed.remrow')}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {draft.times.map((timeVal, pIdx) => {
                const rawVal = draft.days[activeDayKey][pIdx] || '';
                const resolvedDisplay = resolveLessonLabel(lang, rawVal);
                return (
                  <div
                    key={pIdx}
                    className="grid grid-cols-1 sm:grid-cols-[96px_1fr_170px] gap-2 items-center p-3 rounded-2xl bg-[var(--surface2)] border border-[var(--line)]"
                  >
                    <div className="flex items-center gap-2 sm:block">
                      <span className="text-[11px] font-mono uppercase text-[var(--muted)] block">
                        {formatTr(lang, 'sch.period', { n: pIdx + 1 })}
                      </span>
                      <input
                        type="text"
                        value={timeVal}
                        maxLength={20}
                        onChange={(e) => handleTimeChange(pIdx, e.target.value)}
                        aria-label={translate(lang, 'sch.ed.times')}
                        className="w-24 sm:w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-mono font-semibold"
                      />
                    </div>

                    <input
                      type="text"
                      value={resolvedDisplay && rawVal.startsWith('sub.') ? resolvedDisplay : resolvedDisplay || rawVal}
                      maxLength={80}
                      placeholder={translate(lang, 'sch.ed.subject.ph')}
                      onChange={(e) => handleLessonChange(activeDayKey, pIdx, e.target.value)}
                      className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm font-medium"
                    />

                    <select
                      value=""
                      aria-label={translate(lang, 'sch.ed.preset')}
                      onChange={(e) => {
                        const chosen = e.target.value;
                        if (chosen === '__clear__') {
                          handleLessonChange(activeDayKey, pIdx, '');
                        } else if (chosen) {
                          handleLessonChange(activeDayKey, pIdx, chosen);
                        }
                      }}
                      className="w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 text-xs font-medium text-[var(--muted)]"
                    >
                      <option value="">{translate(lang, 'sch.ed.preset')}</option>
                      {LESSON_PRESET_KEYS.map((key) => (
                        <option key={key} value={key}>
                          {translate(lang, key)}
                        </option>
                      ))}
                      <option value="__clear__">— {translate(lang, 'sch.empty.slot')}</option>
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Note */}
          <label className="grid gap-1.5">
            <span className="text-xs font-semibold text-[var(--muted)]">
              {translate(lang, 'sch.ed.note')}
            </span>
            <input
              type="text"
              maxLength={300}
              value={draft.note}
              onChange={(e) => setDraft((prev) => ({ ...prev, note: e.target.value }))}
              placeholder={translate(lang, 'sch.ed.note.ph')}
              className="w-full rounded-xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 text-sm"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-t border-[var(--line)] bg-[var(--surface2)]">
          <div>
            {isCustomPersisted && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleReset()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--muted)] hover:text-[var(--coral)]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{translate(lang, 'sch.ed.reset')}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="btn ghost sm"
              style={{ color: 'var(--ink)' }}
            >
              <span>{translate(lang, 'adm.cancel')}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="btn sm"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? translate(lang, 'adm.saving') : translate(lang, 'adm.save')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
