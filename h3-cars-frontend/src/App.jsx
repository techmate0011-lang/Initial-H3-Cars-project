import React, { useState, useEffect, useRef, useCallback, memo } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import axios from 'axios';
import {
  Trash2, Plus, ChevronRight, Zap, Pencil, Compass, Phone, Mail, MapPin,
  MessageCircle, Menu, X, Copy, Check, Car, Tag, Calendar, Gauge, ChevronLeft, Upload,
} from 'lucide-react';

// ---------------------------------------------------------------------------
// CONFIG
// ---------------------------------------------------------------------------
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
const WHATSAPP_NUMBER = '919043143903';
const PHONE_DISPLAY = '+91 90431 43903';
const EMAIL = 'h3cars.sales@gmail.com';
const INSTAGRAM_URL = 'https://www.instagram.com/_h3_cars?knvt=MTFsbzRzYW50ZDdwNg==';
const MAPS_URL = 'https://maps.app.goo.gl/vAL2BkwMuAdW1yLP7?g_st=ac';
const FALLBACK_IMG =
  'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?auto=format&fit=crop&q=80&w=800';

const waLink = (text) => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

// Email: Gmail compose in a new tab on desktop, the phone's mail app on mobile.
const MAIL_SUBJECT = 'Enquiry from the H3 Cars website';
const MAIL_BODY = 'Hi H3 Cars,\n\nI would like to know more about your cars and services.\n\nThanks';
const MAILTO_URL = `mailto:${EMAIL}?subject=${encodeURIComponent(MAIL_SUBJECT)}&body=${encodeURIComponent(MAIL_BODY)}`;
const GMAIL_URL = `https://mail.google.com/mail/?view=cm&fs=1&to=${EMAIL}&su=${encodeURIComponent(MAIL_SUBJECT)}&body=${encodeURIComponent(MAIL_BODY)}`;
const isMobileDevice = () =>
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const handleEmailClick = (e) => {
  if (isMobileDevice()) {
    e.preventDefault();
    window.location.href = MAILTO_URL;
  }
};

// 1200000 -> 12,00,000
const fmt = (n) => {
  const x = Number(String(n).replace(/,/g, ''));
  return Number.isFinite(x) ? x.toLocaleString('en-IN') : n;
};

const swapBrokenImage = (e) => {
  e.currentTarget.onerror = null; // stop a loop if the fallback fails too
  e.currentTarget.src = FALLBACK_IMG;
};

// Uploaded photos are stored on the backend as "/uploads/..."; external URLs and previews pass through
const API_ORIGIN = API_URL.replace(/\/api\/?$/, '');
const imgSrc = (src) => (/^(https?:|blob:|data:)/.test(src) ? src : `${API_ORIGIN}${src}`);
// Older listings only have a single `image`; newer ones have an `images` array
const getImages = (car) =>
  Array.isArray(car.images) && car.images.length ? car.images : car.image ? [car.image] : [];

// ---------------------------------------------------------------------------
// SMALL SHARED PIECES
// ---------------------------------------------------------------------------
const InstagramIcon = ({ size = 18, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
  </svg>
);

const CopyEmail = ({ className = '' }) => {
  const [copied, setCopied] = useState(false);
  const copy = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(EMAIL);
    } catch {
      const t = document.createElement('textarea');
      t.value = EMAIL;
      document.body.appendChild(t);
      t.select();
      try { document.execCommand('copy'); } catch { /* ignore */ }
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button type="button" onClick={copy} aria-label={copied ? 'Email copied' : 'Copy email address'}
      title={copied ? 'Copied' : 'Copy email'}
      className={`grid h-9 w-9 shrink-0 place-items-center text-zinc-400 transition-colors hover:text-brand ${className}`}>
      {copied ? <Check size={16} className="text-brand" /> : <Copy size={16} />}
    </button>
  );
};

const SectionHead = ({ title, sub }) => (
  <div className="mb-10 max-w-2xl md:mb-14">
    <div className="flex items-center gap-4">
      <span className="h-8 w-3 -skew-x-[24deg] bg-brand" aria-hidden="true" />
      <h2 className="font-racing text-3xl md:text-5xl">{title}</h2>
    </div>
    {sub && <p className="mt-3 pl-7 text-zinc-400 md:text-lg">{sub}</p>}
  </div>
);

const Wordmark = ({ className = '' }) => (
  <span className={`font-racing text-white ${className}`}>H3 CAR'S</span>
);

// The real H3 Car's logo (public/logo.png, transparent background)
const Logo = ({ className = '', alt = '' }) => (
  <img src="/logo.png" alt={alt} width="387" height="372" decoding="async" className={className} />
);

// ---------------------------------------------------------------------------
// DATA HOOK
// ---------------------------------------------------------------------------
const useCars = (enabled = true) => {
  const [data, setData] = useState({ rentalCars: [], secondHandCars: [] });
  const [status, setStatus] = useState('loading'); // loading | ready | error

  const load = useCallback(() => {
    return axios
      .get(`${API_URL}/data`)
      .then((res) => {
        setData({
          rentalCars: res.data.rentalCars || [],
          secondHandCars: res.data.secondHandCars || [],
        });
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }, []);

  useEffect(() => {
    if (enabled) load();
  }, [enabled, load]);

  const retry = () => { setStatus('loading'); load(); };
  return { data, status, reload: load, retry };
};

// ---------------------------------------------------------------------------
// SPEEDOMETER (live physics sim: launch, shift, redline, brake, repeat)
// Press and hold the gauge (mouse, touch, or Space/Enter) to floor it.
// ---------------------------------------------------------------------------
const VMAX = 260;
const GMAX = [62, 105, 148, 190, 228, 245]; // top speed per gear (km/h)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const polar = (r, deg) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [200 + r * Math.cos(a), 200 + r * Math.sin(a)];
};
const arcPath = (r, a0, a1) => {
  const [x0, y0] = polar(r, a0);
  const [x1, y1] = polar(r, a1);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
const vToDeg = (v) => -135 + (v / VMAX) * 270;

const TICKS = Array.from({ length: 27 }, (_, i) => {
  const v = i * 10;
  const deg = vToDeg(v);
  const major = v % 20 === 0;
  const [x1, y1] = polar(major ? 164 : 172, deg);
  const [x2, y2] = polar(186, deg);
  const [lx, ly] = polar(138, deg);
  return { v, major, x1, y1, x2, y2, lx, ly };
});

const LED_COLORS = [
  '#8cc63f', '#8cc63f', '#8cc63f', '#8cc63f',
  '#ffb020', '#ffb020', '#ffb020',
  '#ff2d2d', '#ff2d2d',
];

const Speedometer = memo(function Speedometer() {
  const rootRef = useRef(null);
  const shakeRef = useRef(null);
  const redRef = useRef(null);
  const pulseRef = useRef(null);
  const needleRef = useRef(null);
  const spdArcRef = useRef(null);
  const rpmArcRef = useRef(null);
  const spdTxtRef = useRef(null);
  const gearTxtRef = useRef(null);
  const rpmTxtRef = useRef(null);
  const ledRefs = useRef([]);
  const input = useRef({ held: false, last: -1e9 });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const s = {
      v: 0, rpm: 0.12, gear: 1, t: 0, auto: 0, cut: 0,
      last: performance.now(), shown: { spd: '', gear: '', rpm: '' },
    };

    const draw = (v, rpm, gear, neutral) => {
      const amp = v > 170 ? ((v - 170) / 90) * 1.8 : 0;
      const deg = vToDeg(v) + (amp ? Math.sin(s.t * 70) * amp * 0.25 : 0);
      needleRef.current.setAttribute('transform', `rotate(${deg.toFixed(2)} 200 200)`);
      spdArcRef.current.style.strokeDashoffset = (100 * (1 - v / VMAX)).toFixed(2);
      rpmArcRef.current.style.strokeDashoffset = (100 * (1 - rpm)).toFixed(2);

      const spd = String(Math.round(v));
      if (spd !== s.shown.spd) { spdTxtRef.current.textContent = spd; s.shown.spd = spd; }
      const g = neutral ? 'N' : String(gear);
      if (g !== s.shown.gear) { gearTxtRef.current.textContent = g; s.shown.gear = g; }
      const rp = `${(rpm * 9).toFixed(1)}k`;
      if (rp !== s.shown.rpm) { rpmTxtRef.current.textContent = rp; s.shown.rpm = rp; }

      const limiter = rpm > 0.96;
      const flashOn = Math.floor(s.t * 14) % 2 === 0;
      ledRefs.current.forEach((el, i) => {
        if (!el) return;
        const lit = rpm > 0.52 + i * 0.05;
        el.style.opacity = limiter ? (flashOn ? 1 : 0.2) : lit ? 1 : 0.12;
      });

      shakeRef.current.style.transform = amp
        ? `translate(${((Math.random() - 0.5) * amp).toFixed(2)}px, ${((Math.random() - 0.5) * amp).toFixed(2)}px)`
        : '';
      redRef.current.style.opacity = (clamp((v - 195) / 40, 0, 1) * (limiter && flashOn ? 1 : 0.65)).toFixed(2);
    };

    if (reduce) {
      draw(120, 0.12 + 0.88 * (120 / GMAX[3]), 4, false);
      return undefined;
    }

    const tick = (now) => {
      const dt = Math.min((now - s.last) / 1000, 0.05);
      s.last = now;
      s.t += dt;

      // --- driver: user holding the gauge, otherwise a scripted launch loop ---
      const manual = input.current.held || now - input.current.last < 3000;
      let throttle = 0;
      let brake = 0;
      if (manual) {
        s.auto = 0;
        throttle = input.current.held ? 1 : 0;
        brake = input.current.held ? 0 : 0.35;
      } else {
        s.auto += dt;
        const p = s.auto % 13;
        if (p < 1.2) throttle = 0.2;          // idle, rev blip
        else if (p < 9.2) throttle = 1;       // launch
        else if (p < 11.2) brake = 1;         // hard stop
        // else: coast
      }

      // --- physics ---
      const drive = throttle > 0.3 && s.cut <= 0 ? throttle : 0;
      let a = drive * 80 * (1 - s.v / 285) - (3 + 0.02 * s.v) - brake * 95;
      if (!drive && !brake) a -= 10;
      s.v = clamp(s.v + a * dt, 0, VMAX);
      if (s.cut > 0) s.cut -= dt;

      // --- gearbox ---
      let r = 0.12 + 0.88 * (s.v / GMAX[s.gear - 1]);
      let shifted = false;
      while (s.gear < 6 && r >= 0.97) {
        s.gear += 1;
        shifted = true;
        r = 0.12 + 0.88 * (s.v / GMAX[s.gear - 1]);
      }
      while (s.gear > 1 && r < 0.42) {
        s.gear -= 1;
        r = 0.12 + 0.88 * (s.v / GMAX[s.gear - 1]);
      }
      if (shifted) {
        s.cut = 0.12;
        if (pulseRef.current && pulseRef.current.animate) {
          pulseRef.current.animate(
            [{ opacity: 0.9, transform: 'scale(0.92)' }, { opacity: 0, transform: 'scale(1.18)' }],
            { duration: 520, easing: 'ease-out' },
          );
        }
      }
      if (s.v < 4) r = 0.12 + throttle * 0.5 * (0.85 + 0.15 * Math.sin(s.t * 45)); // revving on the spot
      s.rpm += (r - s.rpm) * Math.min(1, dt * (r < s.rpm ? 12 : 9));

      draw(s.v, s.rpm, s.gear, s.v < 3 && throttle < 0.3);
      raf = requestAnimationFrame(tick);
    };

    let raf = 0;
    let running = false;
    const start = () => {
      if (running) return;
      running = true;
      s.last = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    draw(0, 0.12, 1, true);
    const io = new IntersectionObserver(([entry]) => (entry.isIntersecting ? start() : stop()));
    io.observe(root);
    return () => { stop(); io.disconnect(); };
  }, []);

  const press = (e) => {
    input.current.held = true;
    input.current.last = performance.now();
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const release = () => {
    input.current.held = false;
    input.current.last = performance.now();
  };
  const keyDown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      input.current.held = true;
      input.current.last = performance.now();
    }
  };
  const keyUp = (e) => {
    if (e.key === ' ' || e.key === 'Enter') release();
  };

  return (
    <div className="flex flex-col items-center">
      <div
        ref={rootRef}
        role="button"
        tabIndex={0}
        aria-label="Speedometer demo. Press and hold to accelerate."
        onPointerDown={press}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={keyDown}
        onKeyUp={keyUp}
        onBlur={release}
        onContextMenu={(e) => e.preventDefault()}
        className="relative aspect-square w-[min(86vw,440px)] cursor-pointer touch-pan-y select-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-4 focus-visible:ring-offset-black"
      >
        <div className="pointer-events-none absolute -inset-10 rounded-full bg-brand/25 blur-3xl" />
        <div ref={redRef} className="pointer-events-none absolute -inset-10 rounded-full bg-redline/50 opacity-0 blur-3xl" />

        <div ref={shakeRef} className="absolute inset-0 will-change-transform">
          <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden="true">
            <defs>
              <radialGradient id="gFace" cx="50%" cy="50%" r="50%">
                <stop offset="0" stopColor="#111a0b" />
                <stop offset="0.75" stopColor="#080b06" />
                <stop offset="1" stopColor="#050505" />
              </radialGradient>
              <linearGradient id="gArc" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#8cc63f" />
                <stop offset="0.5" stopColor="#d4e83a" />
                <stop offset="0.78" stopColor="#ffb020" />
                <stop offset="1" stopColor="#ff2d2d" />
              </linearGradient>
              <filter id="gGlow" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="3" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* face + bezel */}
            <circle cx="200" cy="200" r="192" fill="url(#gFace)" stroke="#2a3320" strokeWidth="2" />
            <g className="spin-slow">
              <circle cx="200" cy="200" r="196" fill="none" stroke="#8cc63f" strokeOpacity="0.4" strokeWidth="2" strokeDasharray="2 9" />
            </g>
            <g className="spin-rev">
              <circle cx="200" cy="200" r="122" fill="none" stroke="#8cc63f" strokeOpacity="0.28" strokeWidth="1.5" strokeDasharray="26 10 4 10" />
            </g>
            <circle cx="200" cy="200" r="100" fill="none" stroke="#1b2216" strokeWidth="1" />

            {/* speed arc */}
            <path d={arcPath(154, -135, 135)} fill="none" stroke="#1a2114" strokeWidth="9" />
            <path ref={spdArcRef} d={arcPath(154, -135, 135)} pathLength="100" fill="none"
              stroke="url(#gArc)" strokeWidth="9" strokeDasharray="100" strokeDashoffset="100" filter="url(#gGlow)" />

            {/* rpm arc */}
            <path d={arcPath(108, -135, 135)} fill="none" stroke="#1a2114" strokeWidth="5" />
            <path ref={rpmArcRef} d={arcPath(108, -135, 135)} pathLength="100" fill="none"
              stroke="#c8ec8a" strokeWidth="5" strokeDasharray="100" strokeDashoffset="100" />

            {/* ticks + numbers */}
            {TICKS.map((t) => (
              <g key={t.v}>
                <line x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2}
                  stroke={t.v >= 210 ? '#ff2d2d' : t.major ? '#e9efe0' : '#4b5640'}
                  strokeWidth={t.major ? 2.5 : 1.5} />
                {t.major && (
                  <text x={t.lx} y={t.ly} textAnchor="middle" dominantBaseline="central" fontSize="12"
                    className="font-display" fontWeight="600" fill={t.v >= 220 ? '#ff5a5a' : '#cfd8c3'}>
                    {t.v}
                  </text>
                )}
              </g>
            ))}

            {/* shift lights */}
            {LED_COLORS.map((c, i) => (
              <rect key={i} ref={(el) => { ledRefs.current[i] = el; }}
                x={126 + i * 17} y="234" width="12" height="6" rx="1.5" fill={c} opacity="0.12" />
            ))}

            {/* digital readout */}
            <text ref={spdTxtRef} x="200" y="300" textAnchor="middle" fontSize="64"
              className="font-display" fontStyle="italic" fontWeight="700" fill="#fff">0</text>
            <text x="200" y="322" textAnchor="middle" fontSize="13" letterSpacing="5"
              className="font-display" fontWeight="600" fill="#8cc63f">KM/H</text>
            <text x="150" y="352" textAnchor="end" fontSize="11" letterSpacing="2"
              className="font-display" fontWeight="600" fill="#8f9984">GEAR</text>
            <text ref={gearTxtRef} x="158" y="353" fontSize="20"
              className="font-display" fontStyle="italic" fontWeight="700" fill="#fff">N</text>
            <text ref={rpmTxtRef} x="244" y="353" textAnchor="end" fontSize="20"
              className="font-display" fontStyle="italic" fontWeight="700" fill="#fff">1.1k</text>
            <text x="250" y="352" fontSize="11" letterSpacing="2"
              className="font-display" fontWeight="600" fill="#8f9984">RPM</text>

            {/* needle + hub */}
            <g ref={needleRef} transform="rotate(-135 200 200)" filter="url(#gGlow)">
              <polygon points="200,40 205,200 200,216 195,200" fill="#ff2d2d" />
              <line x1="200" y1="200" x2="200" y2="44" stroke="#ffb3b3" strokeWidth="0.8" />
            </g>
            <circle cx="200" cy="200" r="22" fill="#0a0d07" stroke="#8cc63f" strokeWidth="2" />
            <circle cx="200" cy="200" r="7" fill="#ff2d2d" />
          </svg>

          <div ref={pulseRef} className="pointer-events-none absolute inset-0 rounded-full border-2 border-brand opacity-0" />
        </div>
      </div>

      <p className="mt-6 flex items-center gap-2 text-sm text-zinc-400">
        <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" />
        Press and hold the gauge to floor it
      </p>
    </div>
  );
});

// ---------------------------------------------------------------------------
// NAVBAR + CONTACT
// ---------------------------------------------------------------------------
const NAV_LINKS = [
  { href: '#rental', label: 'Rentals' },
  { href: '#secondhand', label: 'Buy cars' },
  { href: '#tourist', label: 'Tours' },
];

const ContactMenuList = () => {
  const row = 'flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-white/5';
  return (
    <div className="divide-y divide-line">
      <a href="tel:+919043143903" className={row}>
        <Phone size={18} className="shrink-0 text-brand" />
        <span className="text-sm">{PHONE_DISPLAY}</span>
      </a>
      <div className="flex items-center">
        <a href={GMAIL_URL} target="_blank" rel="noopener noreferrer" onClick={handleEmailClick}
          className={`${row} min-w-0 flex-1`}>
          <Mail size={18} className="shrink-0 text-brand" />
          <span className="truncate text-sm">{EMAIL}</span>
        </a>
        <CopyEmail className="mr-2" />
      </div>
      <a href={waLink('Hello H3 Cars! I would like to know more about your services.')}
        target="_blank" rel="noopener noreferrer" className={row}>
        <MessageCircle size={18} className="shrink-0 text-brand" />
        <span className="text-sm">Chat on WhatsApp</span>
      </a>
      <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={row}>
        <InstagramIcon size={18} className="shrink-0 text-brand" />
        <span className="text-sm">@_h3_cars</span>
      </a>
      <a href={MAPS_URL} target="_blank" rel="noopener noreferrer" className={row}>
        <MapPin size={18} className="shrink-0 text-brand" />
        <span className="text-sm">View on Google Maps</span>
      </a>
    </div>
  );
};

const Navbar = () => {
  const [contactOpen, setContactOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    const onPointerDown = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setContactOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { setContactOpen(false); setMenuOpen(false); }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const linkCls = 'text-sm font-medium text-zinc-300 transition-colors hover:text-brand';

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-ink/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 md:h-20">
        <Link to="/" className="flex items-center gap-3" aria-label="H3 Cars home">
          <Logo className="h-12 w-auto md:h-16" />
          <Wordmark className="hidden text-2xl sm:block md:text-3xl" />
        </Link>

        {/* desktop */}
        <nav className="hidden items-center gap-8 md:flex" aria-label="Main">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} className={linkCls}>{l.label}</a>
          ))}
          <div className="relative" ref={dropdownRef}>
            <button type="button" onClick={() => setContactOpen((o) => !o)}
              aria-expanded={contactOpen} aria-haspopup="true"
              className="chamfer-sm flex items-center gap-2 bg-brand px-5 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-white">
              Contact <MessageCircle size={16} />
            </button>
            {contactOpen && (
              <div className="animate-fadeIn absolute right-0 mt-3 w-80 border border-line bg-panel shadow-[0_20px_60px_rgba(0,0,0,0.8)]">
                <div className="border-b border-line px-4 py-3 font-display text-sm font-semibold">
                  Talk to H3 Cars
                </div>
                <ContactMenuList />
              </div>
            )}
          </div>
        </nav>

        {/* mobile toggle */}
        <button type="button" onClick={() => setMenuOpen((o) => !o)}
          aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen}
          className="grid h-11 w-11 place-items-center border border-line md:hidden">
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {/* mobile panel */}
      {menuOpen && (
        <div className="animate-fadeIn max-h-[calc(100svh-4rem)] overflow-y-auto border-t border-line bg-ink/95 md:hidden">
          <nav className="flex flex-col" aria-label="Mobile">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setMenuOpen(false)}
                className="border-b border-line px-4 py-4 font-display text-lg font-semibold">
                {l.label}
              </a>
            ))}
          </nav>
          <p className="px-4 pb-1 pt-5 font-display text-sm font-semibold text-zinc-400">Contact us</p>
          <ContactMenuList />
        </div>
      )}
    </header>
  );
};

// ---------------------------------------------------------------------------
// CAR CARD
// ---------------------------------------------------------------------------
const CarGallery = ({ images, title, children }) => {
  const [i, setI] = useState(0);
  const touchX = useRef(null);
  const list = images.length ? images : [FALLBACK_IMG];
  const many = list.length > 1;
  const step = (d) => setI((n) => (n + d + list.length) % list.length);
  const arrow = 'absolute top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center bg-black/60 text-white transition-colors hover:bg-brand hover:text-black';

  return (
    <div
      className="relative aspect-[16/10] overflow-hidden bg-black"
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (!many || touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
      }}
    >
      <img key={list[i]} src={imgSrc(list[i])} alt={`${title}, photo ${i + 1} of ${list.length}`}
        loading="lazy" decoding="async" onError={swapBrokenImage}
        className="h-full w-full object-cover opacity-90 transition-transform duration-700 group-hover:scale-105" />
      {children}
      {many && (
        <>
          <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className={`${arrow} left-2`}>
            <ChevronLeft size={20} />
          </button>
          <button type="button" onClick={() => step(1)} aria-label="Next photo" className={`${arrow} right-2`}>
            <ChevronRight size={20} />
          </button>
          <span className="absolute right-3 top-3 z-10 bg-black/70 px-2 py-0.5 text-xs font-semibold" aria-hidden="true">
            {i + 1}/{list.length}
          </span>
        </>
      )}
    </div>
  );
};

const EnquiryCard = ({ car, kind }) => {
  const isRental = kind === 'rental';
  const title = `${car.brand} ${car.model}`;
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState('');

  const submit = (e) => {
    e.preventDefault();
    const label = isRental ? 'rental car' : 'second-hand car';
    const priceText = isRental ? `₹${fmt(car.price)}/day` : `₹${fmt(car.price)}`;
    const text = `Hi H3 Cars, my name is ${name.trim()}. I am interested in the ${label}: ${title} (${car.year}, ${priceText}). Please contact me.`;
    window.open(waLink(text), '_blank', 'noopener,noreferrer');
    setIsOpen(false);
    setName('');
  };

  return (
    <article className={`group chamfer p-px transition-colors duration-300 ${isOpen ? 'bg-brand' : 'bg-line hover:bg-brand/60'}`}>
      <div className="chamfer flex h-full flex-col bg-panel">
        <CarGallery images={getImages(car)} title={title}>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-panel to-transparent" />
          <span className="chamfer-sm pointer-events-none absolute bottom-3 left-3 bg-brand px-3 py-1 font-display text-lg font-bold italic text-black">
            ₹{fmt(car.price)}{isRental && <small className="ml-0.5 text-xs font-semibold">/day</small>}
          </span>
        </CarGallery>

        <div className="flex flex-1 flex-col p-5">
          <h3 className="font-racing text-2xl leading-tight">{title}</h3>
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-zinc-400">
            <li className="flex items-center gap-1.5"><Calendar size={14} className="text-brand" />{car.year}</li>
            <li className="flex items-center gap-1.5"><MapPin size={14} className="text-brand" />{car.location}</li>
            {!isRental && car.km && (
              <li className="flex items-center gap-1.5"><Gauge size={14} className="text-brand" />{fmt(car.km)} km</li>
            )}
          </ul>

          <div className="mt-auto pt-5">
            {!isOpen ? (
              <button type="button" onClick={() => setIsOpen(true)}
                className="chamfer-sm flex w-full items-center justify-center gap-2 bg-white/10 py-3 font-semibold transition-colors hover:bg-brand hover:text-black">
                Enquire now <ChevronRight size={16} />
              </button>
            ) : (
              <form onSubmit={submit} className="animate-fadeIn flex flex-col gap-3">
                <label className="flex items-center gap-2 text-sm font-semibold">
                  <Zap size={16} className="text-brand" /> Your name
                </label>
                <input type="text" required value={name} onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your name" autoFocus
                  className="w-full border border-line bg-black p-3 outline-none transition-colors focus:border-brand" />
                <div className="flex gap-2">
                  <button type="submit"
                    className="chamfer-sm flex-1 bg-brand px-4 py-3 font-semibold text-black transition-colors hover:bg-white">
                    Send on WhatsApp
                  </button>
                  <button type="button" onClick={() => setIsOpen(false)}
                    className="chamfer-sm bg-white/10 px-4 py-3 text-zinc-300 transition-colors hover:text-white">
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};

const CarSection = ({ id, title, sub, cars, kind, status, retry, tone = '' }) => (
  <section id={id} className={tone}>
    <div className="mx-auto max-w-7xl px-4 py-16 md:py-24">
      <SectionHead title={title} sub={sub} />

      {status === 'loading' && (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="chamfer h-[26rem] animate-pulse bg-panel" />
          ))}
        </div>
      )}

      {status === 'error' && (
        <div className="chamfer max-w-xl border border-line bg-panel p-6">
          <p className="font-display text-lg font-semibold">Cars could not be loaded</p>
          <p className="mt-1 text-zinc-400">Check your internet connection and try again.</p>
          <button type="button" onClick={retry}
            className="chamfer-sm mt-4 bg-brand px-5 py-2.5 font-semibold text-black hover:bg-white">
            Try again
          </button>
        </div>
      )}

      {status === 'ready' && cars.length === 0 && (
        <div className="chamfer max-w-xl border border-line bg-panel p-6">
          <p className="font-display text-lg font-semibold">No cars listed here right now</p>
          <p className="mt-1 text-zinc-400">Tell us what you need and we will help you find it.</p>
          <a href={waLink('Hi H3 Cars, I am looking for a car. Can you help?')} target="_blank" rel="noopener noreferrer"
            className="chamfer-sm mt-4 inline-block bg-brand px-5 py-2.5 font-semibold text-black hover:bg-white">
            Message us on WhatsApp
          </a>
        </div>
      )}

      {status === 'ready' && cars.length > 0 && (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {cars.map((car) => <EnquiryCard key={car.id} car={car} kind={kind} />)}
        </div>
      )}
    </div>
  </section>
);

// ---------------------------------------------------------------------------
// HOME
// ---------------------------------------------------------------------------
const SERVICES = [
  { href: '#rental', icon: Car, title: 'Rent a car', text: 'Pick a car and pay by the day.' },
  { href: '#secondhand', icon: Tag, title: 'Buy a second-hand car', text: 'Browse cars currently for sale.' },
  { href: '#tourist', icon: Compass, title: 'Plan a tour', text: 'Vehicle, driver and route for your trip.' },
];

const ContactTile = ({ icon: Icon, label, value, extra, ...linkProps }) => (
  <div className="chamfer bg-line p-px transition-colors hover:bg-brand/70">
    <div className="chamfer flex items-stretch bg-panel">
      <a {...linkProps} className="flex min-w-0 flex-1 items-center gap-4 p-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center bg-brand/10 text-brand">
          <Icon size={22} />
        </span>
        <span className="min-w-0">
          <span className="block text-sm text-zinc-400">{label}</span>
          <span className="block truncate font-display text-lg font-semibold">{value}</span>
        </span>
      </a>
      {extra}
    </div>
  </div>
);

const Home = () => {
  const { data, status, retry } = useCars();
  const [tourName, setTourName] = useState('');
  const [tourPlace, setTourPlace] = useState('');

  const handleTourEnquiry = (e) => {
    e.preventDefault();
    const where = tourPlace.trim() ? ` to ${tourPlace.trim()}` : '';
    const text = `Hi H3 Cars, my name is ${tourName.trim()}. I am interested in a custom tour${where}. Please share more details.`;
    window.open(waLink(text), '_blank', 'noopener,noreferrer');
    setTourName('');
    setTourPlace('');
  };

  return (
    <div className="bg-ink">
      {/* HERO */}
      <section className="relative isolate flex min-h-[calc(100svh-4rem)] items-center overflow-hidden py-12 md:min-h-[calc(100svh-5rem)] md:py-20">
        {/* Audi photo, tinted in the brand green */}
        <div className="absolute inset-0 -z-10 bg-black" aria-hidden="true">
          <img src="/audi-bg.png" alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }}
            className="h-full w-full object-cover object-[62%_center] contrast-125 grayscale brightness-125" />
          <div className="absolute inset-0 bg-brand mix-blend-multiply" />
          <div className="absolute inset-0 bg-[radial-gradient(55%_65%_at_72%_52%,rgba(140,198,63,0.5),transparent_70%)] mix-blend-screen" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/10" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-transparent to-ink/60" />
        </div>

        <div className="mx-auto grid w-full max-w-7xl items-center gap-12 px-4 lg:grid-cols-[1.1fr_1fr]">
          <div className="text-center lg:text-left">
            <h1 className="font-racing rise text-[clamp(3rem,13vw,8rem)] leading-[0.9]" style={{ '--d': '0.05s' }}>
              H3 CAR'S
            </h1>
            <p className="tagline rise mt-5 text-[clamp(0.7rem,2.6vw,1.3rem)] text-zinc-300" style={{ '--d': '0.2s' }}>
              A better way to go
            </p>
            <span className="rise mx-auto mt-6 block h-1.5 w-40 -skew-x-[24deg] bg-brand lg:mx-0" style={{ '--d': '0.3s' }} aria-hidden="true" />
            <p className="rise mx-auto mt-6 max-w-md text-lg text-zinc-300 lg:mx-0" style={{ '--d': '0.4s' }}>
              Rent a car by the day, buy a second-hand car, or plan a custom tour with a driver.
            </p>
            <div className="rise mt-8 flex flex-wrap justify-center gap-3 lg:justify-start" style={{ '--d': '0.5s' }}>
              <a href="#rental"
                className="chamfer-sm bg-brand px-7 py-3.5 font-display font-semibold text-black transition-colors hover:bg-white">
                Browse rentals
              </a>
              <a href="#secondhand"
                className="chamfer-sm bg-white/10 px-7 py-3.5 font-display font-semibold transition-colors hover:bg-white hover:text-black">
                Buy a car
              </a>
            </div>
          </div>

          <div className="rise flex justify-center lg:justify-end" style={{ '--d': '0.35s' }}>
            <Speedometer />
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section className="border-y border-line bg-panel">
        <div className="mx-auto grid max-w-7xl divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
          {SERVICES.map(({ href, icon: Icon, title, text }) => (
            <a key={href} href={href} className="flex items-center gap-4 px-6 py-6 transition-colors hover:bg-white/5">
              <span className="grid h-12 w-12 shrink-0 place-items-center bg-brand/10 text-brand"><Icon size={24} /></span>
              <span>
                <span className="block font-display text-lg font-semibold">{title}</span>
                <span className="block text-sm text-zinc-400">{text}</span>
              </span>
            </a>
          ))}
        </div>
      </section>

      <CarSection id="rental" title="Car rentals" sub="Choose a car, send us your name on WhatsApp, and we will confirm the details."
        cars={data.rentalCars} kind="rental" status={status} retry={retry} />

      <CarSection id="secondhand" title="Second-hand cars" sub="Cars currently for sale. Ask about any of them."
        cars={data.secondHandCars} kind="secondhand" status={status} retry={retry} tone="bg-panel" />

      {/* TOURS */}
      <section id="tourist" className="mx-auto max-w-7xl px-4 py-16 md:py-24">
        <SectionHead title="Tourist packages" sub="Custom trips built around where you want to go." />
        <div className="chamfer chamfer-lg bg-line p-px">
          <div className="chamfer chamfer-lg grid gap-10 bg-[linear-gradient(135deg,#0f1709_0%,#0b0e08_55%)] p-8 md:p-12 lg:grid-cols-[1.2fr_1fr]">
            <div>
              <div className="flex items-center gap-3">
                <Compass size={30} className="text-brand" />
                <h3 className="font-racing text-2xl md:text-3xl">Custom travel and tours</h3>
              </div>
              <p className="mt-5 max-w-xl text-lg leading-relaxed text-zinc-300">
                Whether it is a weekend getaway, a family trip or a corporate tour, we provide the vehicle, the
                driver and the itinerary planning so you can sit back and enjoy the ride.
              </p>
              <ul className="mt-6 space-y-3 text-zinc-200">
                {['Customizable routes', 'Experienced drivers', 'Flexible pricing'].map((t) => (
                  <li key={t} className="flex items-center gap-3">
                    <Check size={18} className="text-brand" /> {t}
                  </li>
                ))}
              </ul>
            </div>

            <form onSubmit={handleTourEnquiry} className="flex flex-col gap-4 self-center border border-line bg-black/50 p-6">
              <h4 className="font-display text-xl font-semibold">Plan your trip</h4>
              <input type="text" required value={tourName} onChange={(e) => setTourName(e.target.value)}
                placeholder="Your name" aria-label="Your name"
                className="w-full border border-line bg-black p-3 outline-none transition-colors focus:border-brand" />
              <input type="text" value={tourPlace} onChange={(e) => setTourPlace(e.target.value)}
                placeholder="Where do you want to go? (optional)" aria-label="Destination"
                className="w-full border border-line bg-black p-3 outline-none transition-colors focus:border-brand" />
              <button type="submit"
                className="chamfer-sm bg-brand px-8 py-3.5 font-display font-semibold text-black transition-colors hover:bg-white">
                Enquire about tours
              </button>
            </form>
          </div>
        </div>
      </section>

      {/* CONTACT */}
      <section id="contact" className="border-t border-line bg-panel">
        <div className="mx-auto max-w-7xl px-4 py-16 md:py-24">
          <SectionHead title="Contact us" sub="Call, message or visit. Use whichever is easiest for you." />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <ContactTile icon={Phone} label="Call us" value={PHONE_DISPLAY} href="tel:+919043143903" />
            <ContactTile icon={Mail} label="Email (opens Gmail)" value={EMAIL} href={GMAIL_URL}
              target="_blank" rel="noopener noreferrer" onClick={handleEmailClick}
              extra={<CopyEmail className="mr-3 self-center" />} />
            <ContactTile icon={MessageCircle} label="WhatsApp" value="Chat with us"
              href={waLink('Hello H3 Cars! I would like to know more about your services.')}
              target="_blank" rel="noopener noreferrer" />
            <ContactTile icon={InstagramIcon} label="Instagram" value="@_h3_cars" href={INSTAGRAM_URL}
              target="_blank" rel="noopener noreferrer" />
            <ContactTile icon={MapPin} label="Find us" value="View on Google Maps" href={MAPS_URL}
              target="_blank" rel="noopener noreferrer" />
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-black px-4 py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-center md:flex-row md:text-left">
          <div>
            <Wordmark className="text-2xl" />
            <p className="tagline mt-1 text-[0.65rem] text-zinc-500">A better way to go</p>
          </div>
          <p className="text-sm text-zinc-500">
            &copy; {new Date().getFullYear()} H3 Cars. All rights reserved. {PHONE_DISPLAY}
          </p>
          <Link to="/admin" className="text-xs text-zinc-700 transition-colors hover:text-zinc-400">Admin portal</Link>
        </div>
      </footer>
    </div>
  );
};

// ---------------------------------------------------------------------------
// ADMIN
// ---------------------------------------------------------------------------
const inputCls =
  'w-full rounded-md border border-line bg-black p-3 text-white outline-none transition-colors focus:border-brand';

const MAX_PHOTOS = 10;
const MAX_MB = 5;
const ALLOWED_TYPES = /^image\/(jpeg|png|webp|gif)$/;

const Admin = () => {
  const [token, setToken] = useState(() => localStorage.getItem('adminToken') || '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const { data, reload } = useCars(!!token);

  const initialFormState = {
    id: null, type: 'rental', brand: '', model: '', year: '', location: '', price: '', km: '',
  };
  const [form, setForm] = useState(initialFormState);

  // photos: { key, url } for ones already saved, { key, file, preview } for ones picked from this device
  const [photos, setPhotos] = useState([]);
  const [photoError, setPhotoError] = useState('');
  const [dragging, setDragging] = useState(false);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  useEffect(
    () => () => photosRef.current.forEach((p) => p.preview && URL.revokeObjectURL(p.preview)),
    [],
  );

  const authHeaders = { headers: { Authorization: `Bearer ${token}` } };
  const revokeAll = (list) => list.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));

  const resetForm = () => {
    revokeAll(photos);
    setPhotos([]);
    setPhotoError('');
    setForm(initialFormState);
  };

  const logout = (msg = '') => {
    localStorage.removeItem('adminToken');
    setToken('');
    setError(msg);
  };

  // 401 = token missing, invalid or expired
  const handleApiError = (err) => {
    if (err?.response?.status === 401) logout('Your session expired. Please log in again.');
    else setNotice(err?.response?.data?.error || 'Request failed. Make sure the backend is running.');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await axios.post(`${API_URL}/admin/login`, { username, password });
      localStorage.setItem('adminToken', res.data.token);
      setToken(res.data.token);
      setPassword('');
    } catch (err) {
      setError(err.response ? 'Invalid username or password.' : 'Cannot reach the server. Is the backend running?');
    }
  };

  // ----- photos -----
  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (!incoming.length) return;
    const problems = [];
    const valid = [];
    incoming.forEach((f) => {
      if (!ALLOWED_TYPES.test(f.type)) problems.push(`${f.name} is not a JPG, PNG, WEBP or GIF image.`);
      else if (f.size > MAX_MB * 1024 * 1024) problems.push(`${f.name} is larger than ${MAX_MB} MB.`);
      else valid.push(f);
    });
    const room = Math.max(MAX_PHOTOS - photos.length, 0);
    if (valid.length > room) problems.push(`You can add up to ${MAX_PHOTOS} photos per car.`);
    const accepted = valid.slice(0, room).map((file) => ({
      key: `new-${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`,
      file,
      preview: URL.createObjectURL(file),
    }));
    setPhotos((list) => [...list, ...accepted]);
    setPhotoError(problems.join(' '));
  };

  const removePhoto = (key) =>
    setPhotos((list) => {
      const gone = list.find((p) => p.key === key);
      if (gone?.preview) URL.revokeObjectURL(gone.preview);
      return list.filter((p) => p.key !== key);
    });

  const makeCover = (key) =>
    setPhotos((list) => {
      const p = list.find((x) => x.key === key);
      return p ? [p, ...list.filter((x) => x.key !== key)] : list;
    });

  // ----- save / edit / delete -----
  const handleSaveCar = async (e) => {
    e.preventDefault();
    setNotice('');
    if (photos.length === 0) {
      setPhotoError('Add at least one photo.');
      return;
    }
    setSaving(true);
    try {
      // 1. upload the photos picked from this device
      const toUpload = photos.filter((p) => p.file);
      let uploaded = [];
      if (toUpload.length) {
        const fd = new FormData();
        toUpload.forEach((p) => fd.append('images', p.file));
        const res = await axios.post(`${API_URL}/admin/upload`, fd, authHeaders);
        uploaded = res.data.urls;
      }
      // 2. keep the on-screen order (first photo = cover)
      let next = 0;
      const images = photos.map((p) => (p.file ? uploaded[next++] : p.url));

      const base = {
        brand: form.brand.trim(), model: form.model.trim(), year: form.year,
        location: form.location.trim(), price: Number(form.price), images,
      };
      const carData = form.type === 'rental' ? base : { ...base, km: form.km };

      if (form.id) {
        await axios.put(`${API_URL}/admin/cars/${form.type}/${form.id}`, carData, authHeaders);
      } else {
        await axios.post(`${API_URL}/admin/cars`, { type: form.type, car: carData }, authHeaders);
      }
      reload();
      resetForm();
    } catch (err) {
      handleApiError(err);
    } finally {
      setSaving(false);
    }
  };

  const handleEditClick = (car, type) => {
    revokeAll(photos);
    const { image, images, ...rest } = car;
    setForm({ ...initialFormState, ...rest, type, id: car.id });
    setPhotos(getImages(car).map((url, i) => ({ key: `old-${i}-${url}`, url })));
    setPhotoError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (type, id) => {
    if (!window.confirm('Delete this item?')) return;
    setNotice('');
    try {
      await axios.delete(`${API_URL}/admin/cars/${type}/${id}`, authHeaders);
      reload();
    } catch (err) {
      handleApiError(err);
    }
  };

  if (!token) {
    return (
      <div className="grid min-h-screen place-items-center bg-ink px-4">
        <form onSubmit={handleLogin} className="w-full max-w-sm border border-line bg-panel p-8">
          <Wordmark className="block text-center text-3xl" />
          <h2 className="mb-6 mt-2 text-center font-display text-lg text-zinc-400">Admin portal</h2>
          {error && <p role="alert" className="mb-4 text-center text-sm text-redline">{error}</p>}
          <input type="text" placeholder="Username" aria-label="Username" autoComplete="username" value={username}
            onChange={(e) => setUsername(e.target.value)} className={`${inputCls} mb-4`} />
          <input type="password" placeholder="Password" aria-label="Password" autoComplete="current-password" value={password}
            onChange={(e) => setPassword(e.target.value)} className={`${inputCls} mb-6`} />
          <button type="submit"
            className="chamfer-sm w-full bg-brand py-3 font-display font-semibold text-black transition-colors hover:bg-white">
            Open dashboard
          </button>
          <Link to="/" className="mt-4 block text-center text-sm text-zinc-500 hover:text-white">Back to website</Link>
        </form>
      </div>
    );
  }

  const renderRow = (car, type) => {
    const pics = getImages(car);
    return (
      <div key={car.id} className="flex items-center gap-3 border border-line bg-panel p-3">
        {pics[0] ? (
          <img src={imgSrc(pics[0])} alt="" onError={swapBrokenImage} className="h-14 w-20 shrink-0 object-cover" />
        ) : (
          <div className="h-14 w-20 shrink-0 bg-black" />
        )}
        <div className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{car.brand} {car.model}</span>
          <span className="block truncate text-sm text-zinc-500">
            ₹{fmt(car.price)}{type === 'rental' ? '/day' : ''} • {car.location} • {pics.length} {pics.length === 1 ? 'photo' : 'photos'}
          </span>
        </div>
        <div className="flex shrink-0 gap-1">
          <button type="button" onClick={() => handleEditClick(car, type)} aria-label={`Edit ${car.brand} ${car.model}`}
            className="p-2 text-sky-400/80 hover:text-sky-300"><Pencil size={20} /></button>
          <button type="button" onClick={() => handleDelete(type, car.id)} aria-label={`Delete ${car.brand} ${car.model}`}
            className="p-2 text-red-500/80 hover:text-red-400"><Trash2 size={20} /></button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-ink p-4 text-white md:p-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex items-center justify-between">
          <h1 className="font-racing text-2xl md:text-3xl">Admin dashboard</h1>
          <button type="button" onClick={() => logout()}
            className="rounded-md border border-red-500/50 px-4 py-2 text-sm font-bold text-red-500 transition-all hover:bg-red-500 hover:text-white">
            Log out
          </button>
        </div>

        {notice && (
          <p role="alert" className="mb-6 border border-redline/50 bg-redline/10 px-4 py-3 text-sm text-red-300">{notice}</p>
        )}

        <div className="mb-10 border border-line bg-panel p-5 md:p-6">
          <h2 className="mb-4 flex items-center gap-2 font-display text-xl font-semibold">
            {form.id ? <Pencil size={20} /> : <Plus size={20} />}
            {form.id ? 'Edit listing' : 'Add new listing'}
          </h2>
          <form onSubmit={handleSaveCar} className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}
              className={inputCls} disabled={form.id !== null} aria-label="Listing type">
              <option value="rental">Rental car</option>
              <option value="secondhand">Second-hand car</option>
            </select>
            <input type="text" placeholder="Brand (e.g. Toyota)" required value={form.brand}
              onChange={(e) => setForm({ ...form, brand: e.target.value })} className={inputCls} />
            <input type="text" placeholder="Model (e.g. Corolla)" required value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })} className={inputCls} />
            <input type="number" placeholder="Year (e.g. 2022)" required value={form.year}
              onChange={(e) => setForm({ ...form, year: e.target.value })} className={inputCls} />
            <input type="text" placeholder="Location" required value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })} className={inputCls} />
            <input type="number" placeholder={form.type === 'rental' ? 'Price per day (₹)' : 'Price (₹)'} required value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })} className={inputCls} />
            {form.type === 'secondhand' && (
              <input type="text" placeholder="KM driven" required value={form.km}
                onChange={(e) => setForm({ ...form, km: e.target.value })} className={inputCls} />
            )}

            {/* PHOTOS */}
            <div className="md:col-span-2 lg:col-span-4">
              <label
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
                className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed px-4 py-8 text-center transition-colors focus-within:border-brand ${dragging ? 'border-brand bg-brand/10' : 'border-line hover:border-brand/60'}`}
              >
                <input type="file" multiple accept="image/jpeg,image/png,image/webp,image/gif" className="sr-only"
                  onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
                <Upload size={28} className="text-brand" />
                <span className="font-display font-semibold">Choose photos from this device</span>
                <span className="text-sm text-zinc-400">
                  or drag and drop. JPG, PNG, WEBP or GIF, up to {MAX_MB} MB each, {MAX_PHOTOS} photos max.
                </span>
              </label>
              {photoError && <p role="alert" className="mt-2 text-sm text-redline">{photoError}</p>}

              {photos.length > 0 && (
                <>
                  <p className="mb-2 mt-4 text-sm text-zinc-400">
                    {photos.length} {photos.length === 1 ? 'photo' : 'photos'}. The first photo is the cover shown on the website.
                  </p>
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                    {photos.map((p, idx) => (
                      <li key={p.key} className="relative aspect-square overflow-hidden border border-line bg-black">
                        <img src={p.file ? p.preview : imgSrc(p.url)} alt={`Photo ${idx + 1}`}
                          onError={swapBrokenImage} className="h-full w-full object-cover" />
                        {idx === 0 && (
                          <span className="absolute left-0 top-0 bg-brand px-2 py-0.5 text-xs font-bold text-black">Cover</span>
                        )}
                        <button type="button" onClick={() => removePhoto(p.key)} aria-label={`Remove photo ${idx + 1}`}
                          className="absolute right-1 top-1 grid h-7 w-7 place-items-center bg-black/80 text-white hover:bg-redline">
                          <X size={16} />
                        </button>
                        {idx !== 0 && (
                          <button type="button" onClick={() => makeCover(p.key)}
                            className="absolute inset-x-0 bottom-0 bg-black/80 py-1 text-xs font-semibold hover:bg-brand hover:text-black">
                            Make cover
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <button type="submit" disabled={saving}
              className="chamfer-sm bg-brand py-3 font-display font-semibold text-black transition-colors hover:bg-white disabled:opacity-60 lg:col-span-2">
              {saving ? 'Saving…' : form.id ? 'Update listing' : 'Add listing'}
            </button>
            {form.id && (
              <button type="button" onClick={resetForm}
                className="chamfer-sm bg-white/10 py-3 font-display font-semibold transition-colors hover:bg-white/20 lg:col-span-2">
                Cancel edit
              </button>
            )}
          </form>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div>
            <h2 className="mb-4 font-display text-xl font-semibold text-zinc-300">Current rentals</h2>
            <div className="space-y-3">
              {data.rentalCars.map((car) => renderRow(car, 'rental'))}
              {data.rentalCars.length === 0 && <p className="text-sm text-zinc-500">No rental cars yet.</p>}
            </div>
          </div>
          <div>
            <h2 className="mb-4 font-display text-xl font-semibold text-zinc-300">Current second-hand</h2>
            <div className="space-y-3">
              {data.secondHandCars.map((car) => renderRow(car, 'secondhand'))}
              {data.secondHandCars.length === 0 && <p className="text-sm text-zinc-500">No second-hand cars yet.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// FLOATING WHATSAPP + APP
// ---------------------------------------------------------------------------
function WhatsAppButton() {
  const { pathname } = useLocation();
  if (pathname.startsWith('/admin')) return null;
  return (
    <a
      href={waLink('Hello H3 Cars! I would like to know more about your services.')}
      target="_blank" rel="noopener noreferrer" aria-label="Chat on WhatsApp"
      className="fixed bottom-5 right-5 z-40 grid h-14 w-14 place-items-center rounded-full bg-[#25D366] text-white shadow-[0_0_24px_rgba(37,211,102,0.45)] transition-transform hover:scale-110"
    >
      <span className="ping-soft absolute inset-0 rounded-full bg-[#25D366]" aria-hidden="true" />
      <MessageCircle size={28} className="relative" />
    </a>
  );
}

export default function App() {
  return (
    <Router>
      <WhatsAppButton />
      <Routes>
        <Route path="/" element={<><Navbar /><Home /></>} />
        <Route path="/admin" element={<Admin />} />
      </Routes>
    </Router>
  );
}