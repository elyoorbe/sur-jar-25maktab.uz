import {
  formatRoom,
  getDaysFull,
  resolveLessonLabel,
  resolveSubjectText,
  SCHEDULE_DAY_KEYS,
  subjectHue,
  TIMES,
} from '../data/schoolData';
import { formatTr, translate } from '../data/translations';
import { ClassItem, Lang, TeacherRecord } from '../types/school';

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  if (!text) return [];
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (current) {
      lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    } else {
      let clipped = word;
      while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
        clipped = clipped.slice(0, -1);
      }
      lines.push(`${clipped}…`);
      current = '';
      if (lines.length === maxLines) break;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(last).width > maxWidth) {
      last = `${last.slice(0, -2)}…`;
    }
    lines[maxLines - 1] = last;
  }
  return lines;
}

export function renderScheduleToPngDataUrl(
  cls: ClassItem,
  homeTeacher: TeacherRecord | null,
  lang: Lang
): string {
  const times = cls.times && cls.times.length > 0 ? cls.times : TIMES.slice(0, cls.n);
  const rowsCount = Math.max(times.length, 5);
  const days = getDaysFull(lang, true);

  const scale = 2;
  const width = 1440;
  const headerH = 190;
  const colHeaderH = 54;
  const rowH = 88;
  const footerH = 74;
  const padX = 42;
  const tableTop = headerH + 26;
  const height = tableTop + colHeaderH + rowsCount * rowH + footerH;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas unavailable');
  }

  ctx.scale(scale, scale);

  // Page background
  ctx.fillStyle = '#F4F7FC';
  ctx.fillRect(0, 0, width, height);

  // Top navy school banner
  ctx.fillStyle = '#0A1730';
  ctx.fillRect(0, 0, width, headerH);

  // Subtle cobalt accent bar
  const grad = ctx.createLinearGradient(0, headerH - 6, width, headerH - 6);
  grad.addColorStop(0, '#2547F5');
  grad.addColorStop(0.6, '#FFC62E');
  grad.addColorStop(1, '#0E9F78');
  ctx.fillStyle = grad;
  ctx.fillRect(0, headerH - 6, width, 6);

  // Class badge box
  drawRoundedRect(ctx, padX, 34, 122, 114, 24);
  ctx.fillStyle = '#2547F5';
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 42px "Bricolage Grotesque", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cls.id, padX + 61, 91);

  // School & class heading
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FFC62E';
  ctx.font = '700 16px "Onest", "Segoe UI", sans-serif';
  ctx.fillText(
    `${translate(lang, 'brand.name').toUpperCase()}  •  ${translate(lang, 'sch.eyebrow').toUpperCase()}`,
    padX + 148,
    38
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 38px "Bricolage Grotesque", "Segoe UI", sans-serif';
  ctx.fillText(formatTr(lang, 'cls.title', { id: cls.id }), padX + 148, 66);

  const metaParts: string[] = [
    translate(lang, `sch.shift.${cls.shift || '1'}`),
    translate(lang, `lv.${cls.lv}`),
  ];
  if (cls.room) metaParts.push(formatRoom(lang, cls.room));
  if (homeTeacher) {
    metaParts.push(`${translate(lang, 't.hr')}: ${homeTeacher.name} (${resolveSubjectText(lang, homeTeacher.subj)})`);
  }

  ctx.fillStyle = '#B8C7E8';
  ctx.font = '500 17px "Onest", "Segoe UI", sans-serif';
  ctx.fillText(metaParts.join('   •   '), padX + 148, 120);

  // Right-side export date pill
  const dateLabel = new Date().toLocaleDateString(
    lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-US' : 'uz-UZ'
  );
  drawRoundedRect(ctx, width - padX - 180, 44, 180, 42, 21);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fill();
  ctx.fillStyle = '#EDF2FF';
  ctx.font = '600 14px "DM Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(dateLabel, width - padX - 90, 65);

  // Table card container
  const tableW = width - padX * 2;
  const tableH = colHeaderH + rowsCount * rowH;
  drawRoundedRect(ctx, padX, tableTop, tableW, tableH, 20);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#D8E0EE';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const timeColW = 148;
  const dayColW = (tableW - timeColW) / SCHEDULE_DAY_KEYS.length;

  // Table header row background
  ctx.save();
  drawRoundedRect(ctx, padX, tableTop, tableW, colHeaderH, 20);
  ctx.clip();
  ctx.fillStyle = '#EAF0FB';
  ctx.fillRect(padX, tableTop, tableW, colHeaderH);
  ctx.restore();

  // Header labels
  ctx.fillStyle = '#4C5B78';
  ctx.font = '700 14px "DM Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(translate(lang, 'sch.time').toUpperCase(), padX + timeColW / 2, tableTop + colHeaderH / 2);

  days.forEach((dayName, dIdx) => {
    const cx = padX + timeColW + dIdx * dayColW + dayColW / 2;
    ctx.fillStyle = '#0B1A33';
    ctx.font = '700 16px "Onest", "Segoe UI", sans-serif';
    ctx.fillText(dayName, cx, tableTop + colHeaderH / 2);
  });

  // Grid lines & lesson cells
  for (let r = 0; r < rowsCount; r++) {
    const y = tableTop + colHeaderH + r * rowH;
    const slotTime = times[r] || TIMES[r] || `${r + 1}`;

    // Horizontal divider
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + tableW, y);
    ctx.strokeStyle = '#E4EAF4';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Time cell
    ctx.fillStyle = '#2547F5';
    ctx.font = '800 16px "Onest", "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatTr(lang, 'sch.period', { n: r + 1 }), padX + timeColW / 2, y + rowH * 0.36);

    ctx.fillStyle = '#4C5B78';
    ctx.font = '500 14px "DM Mono", monospace';
    ctx.fillText(slotTime, padX + timeColW / 2, y + rowH * 0.68);

    // Day columns
    SCHEDULE_DAY_KEYS.forEach((_, dIdx) => {
      const x = padX + timeColW + dIdx * dayColW;
      // Vertical divider
      if (r === 0) {
        ctx.beginPath();
        ctx.moveTo(x, tableTop);
        ctx.lineTo(x, tableTop + tableH);
        ctx.strokeStyle = '#E4EAF4';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      const rawLesson = cls.sch[dIdx]?.[r] || '';
      const label = resolveLessonLabel(lang, rawLesson);
      if (label) {
        const hue = subjectHue(rawLesson);
        drawRoundedRect(ctx, x + 8, y + 10, dayColW - 16, rowH - 20, 12);
        ctx.fillStyle = `hsla(${hue}, 78%, 52%, 0.14)`;
        ctx.fill();
        ctx.strokeStyle = `hsla(${hue}, 75%, 45%, 0.28)`;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = '#0B1A33';
        ctx.font = '600 14.5px "Onest", "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const lines = fitLines(ctx, label, dayColW - 30, 2);
        if (lines.length === 1) {
          ctx.fillText(lines[0], x + dayColW / 2, y + rowH / 2);
        } else if (lines.length >= 2) {
          ctx.fillText(lines[0], x + dayColW / 2, y + rowH / 2 - 10);
          ctx.fillText(lines[1], x + dayColW / 2, y + rowH / 2 + 10);
        }
      } else {
        ctx.fillStyle = '#9BA8C2';
        ctx.font = '500 16px "Onest", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('—', x + dayColW / 2, y + rowH / 2);
      }
    });
  }

  // Footer note
  const footerY = tableTop + tableH + 28;
  ctx.fillStyle = '#4C5B78';
  ctx.font = '500 14px "Onest", "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const note = cls.scheduleNote || translate(lang, 'c.tt.note');
  ctx.fillText(note, padX, footerY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#2547F5';
  ctx.font = '700 14px "Onest", "Segoe UI", sans-serif';
  ctx.fillText(translate(lang, 'brand.name'), width - padX, footerY);

  return canvas.toDataURL('image/png');
}

function dataUrlToBlob(dataUrl: string): Blob {
  const parts = dataUrl.split(',');
  const mimeMatch = parts[0].match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const bin = atob(parts[1] || '');
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export interface DownloadScheduleResult {
  mode: 'apk' | 'share' | 'download' | 'preview';
  dataUrl: string;
  filename: string;
}

export async function downloadClassScheduleImage(
  cls: ClassItem,
  homeTeacher: TeacherRecord | null,
  lang: Lang
): Promise<DownloadScheduleResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error(translate(lang, 'sch.dl.offline'));
  }

  const dataUrl = renderScheduleToPngDataUrl(cls, homeTeacher, lang);
  const safeId = cls.id.replace(/[^a-zA-Z0-9_-]/g, '-');
  const filename = `${safeId}-jadval.png`;

  // 1. Inside Android APK WebView: hand off PNG bytes directly to native MediaStore/Downloads saver
  if (typeof window !== 'undefined' && window.Maktab25Bridge?.saveImage) {
    const saved = window.Maktab25Bridge.saveImage(filename, dataUrl);
    if (saved) {
      return { mode: 'apk', dataUrl, filename };
    }
  }

  const blob = dataUrlToBlob(dataUrl);

  // 2. iOS devices (iPhone/iPad): try native Share sheet with PNG file first, then inline preview for Save to Photos
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent.toLowerCase() : '';
  const touchMac =
    typeof navigator !== 'undefined' &&
    navigator.platform === 'MacIntel' &&
    navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || touchMac;

  if (isIOS) {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
      try {
        const file = new File([blob], filename, { type: 'image/png' });
        const canShareFiles =
          typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : true;
        if (canShareFiles) {
          await navigator.share({
            files: [file],
            title: formatTr(lang, 'cls.title', { id: cls.id }),
          });
          return { mode: 'share', dataUrl, filename };
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return { mode: 'share', dataUrl, filename };
        }
        // Fall through to inline PNG preview modal for long-press Save to Photos
      }
    }
    return { mode: 'preview', dataUrl, filename };
  }

  // 3. Standard browser download (Desktop Chrome/Safari/Firefox, Android Chrome)
  const blobUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  return { mode: 'download', dataUrl, filename };
}
