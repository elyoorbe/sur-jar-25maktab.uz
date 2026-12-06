import { memo, useEffect, useRef } from 'react';
import { Lang } from '../types/school';
import { translate } from '../data/translations';
import { Ico } from './SvgIcons';

const H1_WORDS: Record<Lang, { w: string[]; hl: number }> = {
  uz: { w: ['Bilim', '—', "yorug'", 'kelajak', 'sari', 'birinchi', 'qadam.'], hl: 2 },
  ru: { w: ['Знание', '—', 'первый', 'шаг', 'к', 'светлому', 'будущему.'], hl: 5 },
  en: { w: ['Knowledge', '—', 'the', 'first', 'step', 'toward', 'a', 'bright', 'future.'], hl: 7 },
};

export const HeroSection = memo(function HeroSection({
  lang,
  teacherCount,
  classCount,
  coordinatorCount,
  reduceMotion,
}: {
  lang: Lang;
  teacherCount: number;
  classCount: number;
  coordinatorCount: number;
  reduceMotion: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    const hero = heroRef.current;
    if (!cv || !hero) return;
    const cx = cv.getContext('2d', { alpha: true });
    if (!cx) return;

    let W = 0;
    let H = 0;
    let run = true;
    let inView = true;
    let rafId = 0;
    let lastDrawTs = 0;
    const isFinePointer = Boolean(
      window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches
    );
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const mouse = { x: -999, y: -999 };
    let pts: { x: number; y: number; vx: number; vy: number; r: number }[] = [];

    const size = () => {
      const r = cv.getBoundingClientRect();
      W = r.width;
      H = r.height;
      cv.width = Math.max(1, Math.round(W * dpr));
      cv.height = Math.max(1, Math.round(H * dpr));
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const maxPts = W < 768 ? 16 : 36;
      const n = Math.max(10, Math.round(Math.min(maxPts, (W * H) / 28000)));
      pts = [];
      for (let i = 0; i < n; i++) {
        pts.push({
          x: Math.random() * W,
          y: Math.random() * H,
          vx: (Math.random() - 0.5) * 0.35,
          vy: (Math.random() - 0.5) * 0.35,
          r: Math.random() * 1.6 + 0.8,
        });
      }
    };

    const drawFrame = (ts = 0) => {
      if (!run || !inView || document.hidden) {
        rafId = 0;
        return;
      }

      // Throttle to ~30fps on narrow/mobile screens to keep scrolling silky smooth
      const minDelta = W < 768 ? 32 : 16;
      if (ts && lastDrawTs && ts - lastDrawTs < minDelta) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      lastDrawTs = ts;

      cx.clearRect(0, 0, W, H);
      cx.fillStyle = 'rgba(190,205,255,.78)';
      cx.lineWidth = 1;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (!reduceMotion) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0 || p.x > W) p.vx *= -1;
          if (p.y < 0 || p.y > H) p.vy *= -1;
          if (isFinePointer && mouse.x > -900) {
            const dx = p.x - mouse.x;
            const dy = p.y - mouse.y;
            const d = dx * dx + dy * dy;
            if (d < 14000) {
              const f = ((14000 - d) / 14000) * 0.9;
              p.x += dx * f * 0.03;
              p.y += dy * f * 0.03;
            }
          }
        }
        cx.beginPath();
        cx.arc(p.x, p.y, p.r, 0, 6.283);
        cx.fill();

        for (let j = i + 1; j < pts.length; j++) {
          const q = pts[j];
          const ax = p.x - q.x;
          const ay = p.y - q.y;
          const dd = ax * ax + ay * ay;
          if (dd < 11000) {
            cx.strokeStyle = `rgba(150,175,255,${(0.26 * (1 - dd / 11000)).toFixed(3)})`;
            cx.beginPath();
            cx.moveTo(p.x, p.y);
            cx.lineTo(q.x, q.y);
            cx.stroke();
          }
        }

        if (isFinePointer && mouse.x > -900) {
          const mx = p.x - mouse.x;
          const my = p.y - mouse.y;
          const md = mx * mx + my * my;
          if (md < 20000) {
            cx.strokeStyle = `rgba(255,198,46,${(0.45 * (1 - md / 20000)).toFixed(3)})`;
            cx.beginPath();
            cx.moveTo(p.x, p.y);
            cx.lineTo(mouse.x, mouse.y);
            cx.stroke();
          }
        }
      }

      if (!reduceMotion && run && inView && !document.hidden) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (!rafId && run && inView && !document.hidden) {
        if (reduceMotion) {
          drawFrame(0);
        } else {
          rafId = requestAnimationFrame(drawFrame);
        }
      }
    };

    const onResize = () => {
      size();
      if (reduceMotion) drawFrame(0);
    };
    const onPointerMove = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    };
    const onPointerLeave = () => {
      mouse.x = -999;
      mouse.y = -999;
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        startLoop();
      }
    };

    size();
    startLoop();
    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (isFinePointer) {
      hero.addEventListener('pointermove', onPointerMove, { passive: true });
      hero.addEventListener('pointerleave', onPointerLeave);
    }

    let observer: IntersectionObserver | null = null;
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => {
        inView = Boolean(entries[0]?.isIntersecting);
        if (inView) {
          startLoop();
        } else if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      });
      observer.observe(hero);
    }

    return () => {
      run = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (isFinePointer) {
        hero.removeEventListener('pointermove', onPointerMove);
        hero.removeEventListener('pointerleave', onPointerLeave);
      }
      observer?.disconnect();
    };
  }, [reduceMotion]);

  const h1 = H1_WORDS[lang] || H1_WORDS.uz;

  return (
    <section className="hero" ref={heroRef}>
      <canvas ref={canvasRef} aria-hidden="true" />
      <div className="wrap">
        <div className="hero-grid">
          <div>
            <span className="pill">
              <b /> <span>{translate(lang, 'hero.pill')}</span>
            </span>
            <h1 aria-label={h1.w.join(' ')}>
              {h1.w.map((w, i) => (
                <span key={`${lang}-${i}`} className="w" style={{ '--i': i } as React.CSSProperties}>
                  <span className={i === h1.hl ? 'hl' : undefined}>{w}</span>
                  {i < h1.w.length - 1 ? '\u00A0' : ''}
                </span>
              ))}
            </h1>
            <p className="lead">{translate(lang, 'hero.lead')}</p>
            <div className="cta">
              <a className="btn sun" href="#admit">
                <span>{translate(lang, 'hero.cta')}</span>
                <Ico name="i-arrow" />
              </a>
            </div>
            <div className="quick">
              <a href="#teachers">
                <span>{translate(lang, 'nav.teachers')}</span> <b>{teacherCount}</b>
              </a>
              <a href="#classes">
                <span>{translate(lang, 'nav.classes')}</span> <b>{classCount}</b>
              </a>
              <a href="#coordinators">
                <span>{translate(lang, 'nav.coordinators')}</span> <b>{coordinatorCount}</b>
              </a>
            </div>
            <div className="hero-meta">
              <div>
                <b>1 200+</b>
                <span>{translate(lang, 'hero.meta.students')}</span>
              </div>
              <div>
                <b>1:14</b>
                <span>{translate(lang, 'hero.meta.ratio')}</span>
              </div>
              <div>
                <b>{translate(lang, 'hero.meta.45')}</b>
                <span>{translate(lang, 'hero.meta.lesson')}</span>
              </div>
            </div>
          </div>

          <div className="stage" aria-hidden="true">
            <div className="ring r1">
              <span className="chip c1" style={{ left: '100%', top: '50%' }}>
                {translate(lang, 'sub.mat')}
              </span>
              <span className="chip c2" style={{ left: '50%', top: '100%' }}>
                {translate(lang, 'sub.rob')}
              </span>
              <span className="chip c3" style={{ left: '0%', top: '50%' }}>
                {translate(lang, 'sub.eng')}
              </span>
              <span className="chip c4" style={{ left: '50%', top: '0%' }}>
                {translate(lang, 'sub.kim')}
              </span>
            </div>
            <div className="ring r2">
              <span className="chip c2" style={{ left: '85.4%', top: '85.4%' }}>
                {translate(lang, 'sub.shax')}
              </span>
              <span className="chip c1" style={{ left: '14.6%', top: '14.6%' }}>
                {translate(lang, 'sub.dast')}
              </span>
            </div>
            <div className="core">
              <span>25</span>
            </div>
            <div className="float">
              <b>98%</b>{' '}
              <span dangerouslySetInnerHTML={{ __html: translate(lang, 'hero.float') }} />
            </div>
            <svg className="badge" viewBox="0 0 120 120">
              <defs>
                <path id="circ" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
              </defs>
              <circle cx="60" cy="60" r="58" fill="none" stroke="rgba(180,200,255,.28)" />
              <text>
                <textPath href="#circ">{translate(lang, 'hero.badge')}</textPath>
              </text>
              <circle className="dot" cx="60" cy="60" r="6" />
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
});
