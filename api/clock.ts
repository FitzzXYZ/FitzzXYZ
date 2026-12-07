import fs from "node:fs";
import path from "node:path";
import type { VercelRequest, VercelResponse } from "@vercel/node";

/**
 * Grand Complication Haute Horlogerie — Sousou no Frieren x Ubel Celestial Astrolabe Clock SVG
 * Live URL: https://fitzzxyz.vercel.app/api/clock?tz=Asia/Jakarta
 */

interface ZonedParts {
  h: number;
  m: number;
  s: number;
  weekday: string;
  day: string;
  month: string;
  year: string;
}

function loadFontB64(name: string): string {
  try {
    const p = path.join(process.cwd(), "assets", "fonts", name);
    return fs.readFileSync(p).toString("base64");
  } catch {
    return "";
  }
}

function loadAssetText(relPath: string): string {
  try {
    return fs.readFileSync(path.join(process.cwd(), "assets", relPath), "utf8").trim();
  } catch {
    return "";
  }
}

const CINZEL_600 = loadFontB64("cinzel-600.woff");
const CINZEL_800 = loadFontB64("cinzel-800.woff");
const CORMORANT_600 = loadFontB64("cormorant-600.woff");
const CORMORANT_500I = loadFontB64("cormorant-italic-500.woff");
const CLOCK_BG_URI = loadAssetText("backgrounds/clock-glass-bg-b64.txt");

const FONT_FACE_CSS = [
  CINZEL_600 && `@font-face{font-family:'Cinzel';font-style:normal;font-weight:600;src:url("data:font/woff;base64,${CINZEL_600}") format("woff");}`,
  CINZEL_800 && `@font-face{font-family:'Cinzel';font-style:normal;font-weight:800;src:url("data:font/woff;base64,${CINZEL_800}") format("woff");}`,
  CORMORANT_600 && `@font-face{font-family:'Cormorant';font-style:normal;font-weight:600;src:url("data:font/woff;base64,${CORMORANT_600}") format("woff");}`,
  CORMORANT_500I && `@font-face{font-family:'CormorantItalic';font-style:italic;font-weight:500;src:url("data:font/woff;base64,${CORMORANT_500I}") format("woff");}`,
]
  .filter(Boolean)
  .join("\n      ");

function getZonedParts(timeZone: string): ZonedParts {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(now)) {
    map[p.type] = p.value;
  }
  return {
    h: parseInt(map.hour ?? "0", 10) % 24,
    m: parseInt(map.minute ?? "0", 10),
    s: parseInt(map.second ?? "0", 10),
    weekday: map.weekday ?? "Monday",
    day: map.day ?? "01",
    month: map.month ?? "January",
    year: map.year ?? "2026",
  };
}

function discreteDigitGroup(
  x: number,
  y: number,
  count: number,
  durSec: number,
  offsetSec: number,
  cssClass: string,
  fill: string
): string {
  const keyTimes = Array.from({ length: count }, (_, k) => (k / count).toFixed(6)).join(";");
  let out = "";
  for (let d = 0; d < count; d++) {
    const vals = Array.from({ length: count }, (_, k) => (k === d ? "1" : "0")).join(";");
    out += `<text x="${x}" y="${y}" text-anchor="middle" class="${cssClass}" fill="${fill}" opacity="0">${d}<animate attributeName="opacity" values="${vals}" keyTimes="${keyTimes}" calcMode="discrete" dur="${durSec}s" begin="-${offsetSec}s" repeatCount="indefinite"/></text>`;
  }
  return out;
}

function discreteHourGroup(
  x1: number,
  x2: number,
  y: number,
  elapsedDaySec: number,
  cssClass: string,
  fill: string
): string {
  const keyTimes = Array.from({ length: 24 }, (_, k) => (k / 24).toFixed(6)).join(";");
  let out = "";
  for (let hr = 0; hr < 24; hr++) {
    const vals = Array.from({ length: 24 }, (_, k) => (k === hr ? "1" : "0")).join(";");
    const d1 = Math.floor(hr / 10);
    const d2 = hr % 10;
    out += `<g opacity="0"><text x="${x1}" y="${y}" text-anchor="middle" class="${cssClass}" fill="${fill}">${d1}</text><text x="${x2}" y="${y}" text-anchor="middle" class="${cssClass}" fill="${fill}">${d2}</text><animate attributeName="opacity" values="${vals}" keyTimes="${keyTimes}" calcMode="discrete" dur="86400s" begin="-${elapsedDaySec}s" repeatCount="indefinite"/></g>`;
  }
  return out;
}

export function buildClockSvg(tz = "Asia/Jakarta"): string {
  let parts: ZonedParts;
  let safeTz = tz;
  try {
    parts = getZonedParts(tz);
  } catch {
    safeTz = "Asia/Jakarta";
    parts = getZonedParts(safeTz);
  }

  const { h, m, s, weekday, day, month, year } = parts;
  const elapsedDay = h * 3600 + m * 60 + s;
  const elapsedHour = m * 60 + s;
  const elapsed10Min = (m % 10) * 60 + s;

  const secDeg = s * 6;
  const minDeg = m * 6 + s * 0.1;
  const hourDeg = (h % 12) * 30 + m * 0.5 + s * (0.5 / 60);

  const isDay = h >= 6 && h < 18;
  let phase = "Nocturnal Reelseiden Study";
  let phaseCol = "#C4B5FD";
  if (h >= 5 && h < 11) {
    phase = "Verdant Dawn Watch";
    phaseCol = "#4ADE80";
  } else if (h >= 11 && h < 15) {
    phase = "High Sun Meridian";
    phaseCol = "#C6FF34";
  } else if (h >= 15 && h < 19) {
    phase = "Astral Violet Dusk";
    phaseCol = "#A855F7";
  }

  const cx = 112;
  const cy = 94;
  let dialTicks = "";
  for (let i = 0; i < 60; i++) {
    const a = (i * 6 - 90) * (Math.PI / 180);
    const isCard = i % 15 === 0;
    const isHour = i % 5 === 0;
    const r1 = isCard ? 54.0 : isHour ? 56.5 : 60.0;
    const r2 = 63.5;
    const x1 = (cx + Math.cos(a) * r1).toFixed(1);
    const y1 = (cy + Math.sin(a) * r1).toFixed(1);
    const x2 = (cx + Math.cos(a) * r2).toFixed(1);
    const y2 = (cy + Math.sin(a) * r2).toFixed(1);
    const col = isCard ? "#C6FF34" : isHour ? "#34D399" : "#9D6BFF";
    const op = isCard ? "1" : isHour ? "0.90" : "0.42";
    const sw = isCard ? "2.3" : isHour ? "1.4" : "0.75";
    dialTicks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-opacity="${op}" stroke-width="${sw}" stroke-linecap="round"/>`;
  }

  const romans = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  let romanSvg = "";
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 - 90) * (Math.PI / 180);
    const rx = (cx + Math.cos(a) * 46.2).toFixed(1);
    const ry = (cy + Math.sin(a) * 46.2 + 3.1).toFixed(1);
    const cls = i % 3 === 0 ? "roman-card" : "roman-minor";
    romanSvg += `<text x="${rx}" y="${ry}" text-anchor="middle" class="${cls}">${romans[i]}</text>`;
  }

  const hoursSvg = discreteHourGroup(257, 283, 98, elapsedDay, "clock-digit", "#F4F2EA");
  const minTensSvg = discreteDigitGroup(324, 98, 6, 3600, elapsedHour, "clock-digit", "#F4F2EA");
  const minOnesSvg = discreteDigitGroup(350, 98, 10, 600, elapsed10Min, "clock-digit", "#F4F2EA");
  const secTensSvg = discreteDigitGroup(391, 98, 6, 60, s, "clock-digit-sec", "#C6FF34");
  const secOnesSvg = discreteDigitGroup(417, 98, 10, 10, s % 10, "clock-digit-sec", "#C6FF34");

  const t = elapsedDay / 86400;
  const orbX = (876 + 280 * t).toFixed(1);
  const orbY = (126 - 172 * t * (1 - t)).toFixed(1);
  const dayPctInt = Math.round(t * 100);
  const tzShort =
    safeTz === "Asia/Jakarta"
      ? "WIB"
      : (safeTz.split("/").pop() ?? "UTC").toUpperCase().slice(0, 6);
  const tzSub = safeTz === "Asia/Jakarta" ? "UTC +7" : safeTz;

  const celestialOrb = isDay
    ? `<circle cx="${orbX}" cy="${orbY}" r="12" fill="${phaseCol}" fill-opacity="0.30"><animate attributeName="r" values="8;16;8" dur="3.4s" repeatCount="indefinite"/><animate attributeName="fill-opacity" values="0.38;0.05;0.38" dur="3.4s" repeatCount="indefinite"/></circle><circle cx="${orbX}" cy="${orbY}" r="5.5" fill="#F4F2EA" stroke="${phaseCol}" stroke-width="1.8"/>`
    : `<circle cx="${orbX}" cy="${orbY}" r="12" fill="#A855F7" fill-opacity="0.32"><animate attributeName="r" values="8;16;8" dur="3.8s" repeatCount="indefinite"/><animate attributeName="fill-opacity" values="0.38;0.05;0.38" dur="3.8s" repeatCount="indefinite"/></circle><circle cx="${orbX}" cy="${orbY}" r="5.6" fill="#C4B5FD"/><circle cx="${(parseFloat(orbX) + 2.4).toFixed(1)}" cy="${(parseFloat(orbY) - 1.4).toFixed(1)}" r="4.5" fill="#070512"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 188" width="100%" height="100%">
  <defs>
    <filter id="clk_blur" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="24"/>
    </filter>
    <linearGradient id="clk_bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#04040A"/>
      <stop offset="48%" stop-color="#090716"/>
      <stop offset="100%" stop-color="#120B26"/>
    </linearGradient>
    <radialGradient id="clk_orb1" cx="14%" cy="22%" r="46%">
      <stop offset="0%" stop-color="#7F3AED" stop-opacity="0.46"/>
      <stop offset="100%" stop-color="#7F3AED" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="clk_orb2" cx="46%" cy="56%" r="44%">
      <stop offset="0%" stop-color="#22C55E" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="#22C55E" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="clk_orb3" cx="88%" cy="32%" r="42%">
      <stop offset="0%" stop-color="#A855F7" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#A855F7" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="clk_pane_glass" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.115"/>
      <stop offset="32%" stop-color="#C4B5FD" stop-opacity="0.055"/>
      <stop offset="68%" stop-color="#090717" stop-opacity="0.44"/>
      <stop offset="100%" stop-color="#34D399" stop-opacity="0.065"/>
    </linearGradient>
    <linearGradient id="clk_well_glass" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#140D2A" stop-opacity="0.54"/>
      <stop offset="55%" stop-color="#070512" stop-opacity="0.62"/>
      <stop offset="100%" stop-color="#0E1C1A" stop-opacity="0.52"/>
    </linearGradient>
    <linearGradient id="clk_frost" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.075"/>
      <stop offset="42%" stop-color="#C4B5FD" stop-opacity="0.025"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0.04"/>
    </linearGradient>
    <linearGradient id="clk_border" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.62"/>
      <stop offset="32%" stop-color="#9D6BFF" stop-opacity="0.58"/>
      <stop offset="68%" stop-color="#34D399" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0.42"/>
    </linearGradient>
    <linearGradient id="clk_glint" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="22%" stop-color="#FFFFFF" stop-opacity="0.72"/>
      <stop offset="56%" stop-color="#C4B5FD" stop-opacity="0.42"/>
      <stop offset="82%" stop-color="#C6FF34" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="#EAD292" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="pane_bevel" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
      <stop offset="18%" stop-color="#FFFFFF" stop-opacity="0.64"/>
      <stop offset="62%" stop-color="#C4B5FD" stop-opacity="0.32"/>
      <stop offset="100%" stop-color="#34D399" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="dial_grad" cx="46%" cy="38%" r="60%">
      <stop offset="0%" stop-color="#1E1338"/>
      <stop offset="58%" stop-color="#0B0918"/>
      <stop offset="100%" stop-color="#04040A"/>
    </radialGradient>
    <linearGradient id="cell_bg" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.12"/>
      <stop offset="48%" stop-color="#0D091D" stop-opacity="0.58"/>
      <stop offset="100%" stop-color="#1A2C27" stop-opacity="0.48"/>
    </linearGradient>
    <linearGradient id="arc_fill" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#7F3AED" stop-opacity="0.38"/>
      <stop offset="55%" stop-color="#34D399" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#04050A" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="arc_prog" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#C6FF34"/>
      <stop offset="50%" stop-color="#34D399"/>
      <stop offset="100%" stop-color="#A855F7"/>
    </linearGradient>
    <linearGradient id="clk_sheen" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#DDD6FE" stop-opacity="0"/>
      <stop offset="48%" stop-color="#FFFFFF" stop-opacity="0.26"/>
      <stop offset="100%" stop-color="#C6FF34" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="clk_clip"><rect x="0" y="0" width="1200" height="188" rx="14"/></clipPath>
    <clipPath id="clk_p1"><rect x="18" y="14" width="188" height="160" rx="13"/></clipPath>
    <clipPath id="clk_p2"><rect x="216" y="14" width="342" height="160" rx="13"/></clipPath>
    <clipPath id="clk_p3"><rect x="570" y="14" width="612" height="160" rx="13"/></clipPath>
    <clipPath id="dial_clip"><circle cx="112" cy="94" r="64"/></clipPath>
    <clipPath id="arc_trav_clip"><rect x="876" y="30" width="${(280 * t).toFixed(1)}" height="104"/></clipPath>
    <style>
      ${FONT_FACE_CSS}
      .cinzel { font-family: 'Cinzel', Georgia, serif; font-weight: 600; }
      .serif { font-family: 'Cormorant', Georgia, serif; font-weight: 600; }
      .folio { font-family: 'CormorantItalic', Georgia, serif; font-style: italic; font-weight: 500; }
      .roman-card { font-family: 'Cinzel', Georgia, serif; font-size: 9.2px; font-weight: 800; fill: #C6FF34; }
      .roman-minor { font-family: 'Cinzel', Georgia, serif; font-size: 7.4px; font-weight: 600; fill: #C4B5FD; }
      .clock-digit { font-family: 'Cinzel', Georgia, serif; font-size: 31px; font-weight: 800; font-variant-numeric: tabular-nums; }
      .clock-digit-sec { font-family: 'Cinzel', Georgia, serif; font-size: 31px; font-weight: 800; font-variant-numeric: tabular-nums; }
      .unit-lbl { font-family: 'Cinzel', Georgia, serif; font-size: 7.4px; font-weight: 600; letter-spacing: 1.4px; fill: #C4B5FD; }
      @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
    </style>
  </defs>

  <g clip-path="url(#clk_clip)">
    <rect x="0" y="0" width="1200" height="188" fill="url(#clk_bg)"/>
    ${CLOCK_BG_URI ? `<image href="${CLOCK_BG_URI}" x="0" y="0" width="1200" height="188" preserveAspectRatio="xMidYMid slice" opacity="0.88"/>` : ""}
    <!-- Blurred Luminous Übel Aurora Blooms Showing Through Frosted Glass -->
    <g filter="url(#clk_blur)">
      <ellipse cx="148" cy="64" rx="140" ry="62" fill="#7F3AED" fill-opacity="0.48"/>
      <ellipse cx="430" cy="142" rx="170" ry="56" fill="#22C55E" fill-opacity="0.26"/>
      <ellipse cx="760" cy="48" rx="185" ry="62" fill="#9D6BFF" fill-opacity="0.34"/>
      <ellipse cx="1070" cy="128" rx="150" ry="58" fill="#C6FF34" fill-opacity="0.16"/>
    </g>
    <rect x="0" y="0" width="1200" height="188" fill="url(#clk_orb1)"/>
    <rect x="0" y="0" width="1200" height="188" fill="url(#clk_orb2)"/>
    <rect x="0" y="0" width="1200" height="188" fill="url(#clk_orb3)"/>
    <!-- Crisp Diagonal Prism Refraction Shards Behind Panes -->
    <polygon points="0,0 282,0 168,188 0,188" fill="#7F3AED" fill-opacity="0.10"/>
    <polygon points="480,0 680,0 520,188 340,188" fill="#34D399" fill-opacity="0.06"/>
    <polygon points="948,0 1200,0 1200,188 1036,188" fill="#C6FF34" fill-opacity="0.055"/>
    <rect x="0" y="0" width="1200" height="188" fill="url(#clk_frost)"/>
    <line x1="18" y1="1.1" x2="920" y2="1.1" stroke="url(#clk_glint)" stroke-width="1.5"/>

    <!-- Rising Übel Emerald & Violet Mana Motes Behind Glass -->
    <circle cx="198" cy="176" r="1.7" fill="#C6FF34" opacity="0"><animate attributeName="cy" values="176;20" dur="6.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.88;0" dur="6.8s" repeatCount="indefinite"/></circle>
    <circle cx="384" cy="174" r="1.5" fill="#A855F7" opacity="0"><animate attributeName="cy" values="174;24" dur="7.2s" begin="1.4s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.78;0" dur="7.2s" begin="1.4s" repeatCount="indefinite"/></circle>
    <circle cx="564" cy="178" r="1.9" fill="#34D399" opacity="0"><animate attributeName="cy" values="178;18" dur="7.8s" begin="2.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.82;0" dur="7.8s" begin="2.2s" repeatCount="indefinite"/></circle>
    <circle cx="712" cy="172" r="1.6" fill="#C6FF34" opacity="0"><animate attributeName="cy" values="172;20" dur="6.4s" begin="0.8s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.80;0" dur="6.4s" begin="0.8s" repeatCount="indefinite"/></circle>
    <circle cx="852" cy="174" r="1.6" fill="#C4B5FD" opacity="0"><animate attributeName="cy" values="174;22" dur="7.0s" begin="3.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.82;0" dur="7.0s" begin="3.6s" repeatCount="indefinite"/></circle>
    <circle cx="1172" cy="172" r="1.5" fill="#C6FF34" opacity="0"><animate attributeName="cy" values="172;24" dur="7.4s" begin="1.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="0;0.78;0" dur="7.4s" begin="1.1s" repeatCount="indefinite"/></circle>

    <!-- Floating Frosted Crystal Pane I: Übel Sapphire Astrolabe Watch -->
    <rect x="18" y="16" width="188" height="160" rx="13" fill="#020108" fill-opacity="0.46"/>
    <g clip-path="url(#clk_p1)">
      <rect x="18" y="14" width="188" height="160" fill="url(#clk_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="-120" y="10" width="90" height="170" fill="url(#clk_sheen)" opacity="0.55"><animate attributeName="x" values="-120;290;290" keyTimes="0;0.34;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="8.4s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="18" y="14" width="188" height="160" rx="13" fill="none" stroke="url(#clk_border)" stroke-width="1.1"/>
    <rect x="19" y="15" width="186" height="158" rx="12" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="0.7"/>
    <line x1="34" y1="14.9" x2="180" y2="14.9" stroke="url(#pane_bevel)" stroke-width="1.4"/>
    <rect x="24" y="14.2" width="38" height="1.6" rx="0.8" fill="#C6FF34" opacity="0.85"><animate attributeName="x" values="24;160;24" dur="5.8s" repeatCount="indefinite"/></rect>

    <!-- Floating Frosted Crystal Pane II: Digital Readout & Live Sync -->
    <rect x="216" y="16" width="342" height="160" rx="13" fill="#020108" fill-opacity="0.46"/>
    <g clip-path="url(#clk_p2)">
      <rect x="216" y="14" width="342" height="160" fill="url(#clk_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="110" y="10" width="120" height="170" fill="url(#clk_sheen)" opacity="0.58"><animate attributeName="x" values="110;660;660" keyTimes="0;0.36;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="9.2s" begin="1.5s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="216" y="14" width="342" height="160" rx="13" fill="none" stroke="url(#clk_border)" stroke-width="1.1"/>
    <rect x="217" y="15" width="340" height="158" rx="12" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="0.7"/>
    <line x1="232" y1="14.9" x2="500" y2="14.9" stroke="url(#pane_bevel)" stroke-width="1.4"/>
    <rect x="228" y="14.2" width="60" height="1.6" rx="0.8" fill="#FFFFFF" opacity="0.75"><animate attributeName="x" values="228;490;228" dur="6.4s" begin="0.8s" repeatCount="indefinite"/></rect>

    <!-- Floating Frosted Crystal Pane III: Sympathy Chronicle & Astral Meridian -->
    <rect x="570" y="16" width="612" height="160" rx="13" fill="#020108" fill-opacity="0.46"/>
    <g clip-path="url(#clk_p3)">
      <rect x="570" y="14" width="612" height="160" fill="url(#clk_pane_glass)"/>
      <g transform="skewX(-22)"><rect x="460" y="10" width="150" height="170" fill="url(#clk_sheen)" opacity="0.52"><animate attributeName="x" values="460;1320;1320" keyTimes="0;0.38;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="10.4s" begin="3.0s" repeatCount="indefinite"/></rect></g>
    </g>
    <rect x="570" y="14" width="612" height="160" rx="13" fill="none" stroke="url(#clk_border)" stroke-width="1.1"/>
    <rect x="571" y="15" width="610" height="158" rx="12" fill="none" stroke="#FFFFFF" stroke-opacity="0.14" stroke-width="0.7"/>
    <line x1="588" y1="14.9" x2="1080" y2="14.9" stroke="url(#pane_bevel)" stroke-width="1.4"/>
    <rect x="584" y="14.2" width="84" height="1.6" rx="0.8" fill="#C4B5FD" opacity="0.80"><animate attributeName="x" values="584;1090;584" dur="7.2s" begin="1.8s" repeatCount="indefinite"/></rect>
    <circle cx="112" cy="94" r="96" fill="none" stroke="#7F3AED" stroke-opacity="0.18" stroke-width="1"/>
    <g>
      <circle cx="112" cy="94" r="73" fill="none" stroke="#C6FF34" stroke-opacity="0.45" stroke-width="1" stroke-dasharray="3 6"/>
      <polygon points="112,18 115,21 112,24 109,21" fill="#C6FF34"/>
      <polygon points="112,164 115,167 112,170 109,167" fill="#34D399"/>
      <animateTransform attributeName="transform" type="rotate" from="0 112 94" to="360 112 94" dur="42s" repeatCount="indefinite"/>
    </g>
    <circle cx="112" cy="94" r="68" fill="#05040D" stroke="#9D6BFF" stroke-opacity="0.82" stroke-width="1.6"/>
    <circle cx="112" cy="94" r="64.5" fill="url(#dial_grad)" stroke="#34D399" stroke-opacity="0.46" stroke-width="0.9"/>
    <circle cx="112" cy="94" r="53.5" fill="none" stroke="#C4B5FD" stroke-opacity="0.24" stroke-width="0.6"/>

    <g stroke="#9D6BFF" stroke-opacity="0.28" fill="none">
      <circle cx="112" cy="94" r="35" stroke-width="0.7" stroke-dasharray="8 4"/>
      <polygon points="112,63 116,90 143,94 116,98 112,125 108,98 81,94 108,90" stroke-width="0.6"/>
      <animateTransform attributeName="transform" type="rotate" from="360 112 94" to="0 112 94" dur="120s" repeatCount="indefinite"/>
    </g>

    <circle cx="112" cy="114" r="9.5" fill="#06050F" stroke="#7F3AED" stroke-opacity="0.62" stroke-width="0.8"/>
    <g stroke="#C6FF34" stroke-opacity="0.78" stroke-width="0.8" fill="none">
      <line x1="104" y1="114" x2="120" y2="114"/>
      <line x1="112" y1="106" x2="112" y2="122"/>
      <circle cx="112" cy="114" r="5.5" stroke-dasharray="3 2"/>
      <animateTransform attributeName="transform" type="rotate" from="0 112 114" to="360 112 114" dur="12s" repeatCount="indefinite"/>
    </g>
    <circle cx="112" cy="114" r="1.6" fill="#C6FF34"/>

    ${dialTicks}
    ${romanSvg}

    <g>
      <polygon points="112,59 115.8,92 112,102 108.2,92" fill="#F4F2EA" stroke="#9D6BFF" stroke-width="0.6"/>
      <line x1="112" y1="65" x2="112" y2="90" stroke="#9D6BFF" stroke-width="0.7"/>
      <animateTransform attributeName="transform" type="rotate" from="${hourDeg.toFixed(2)} 112 94" to="${(hourDeg + 360).toFixed(2)} 112 94" dur="43200s" repeatCount="indefinite"/>
    </g>
    <g>
      <polygon points="112,41 114.6,92 112,104 109.4,92" fill="#34D399" stroke="#06050F" stroke-width="0.4"/>
      <line x1="112" y1="48" x2="112" y2="90" stroke="#C6FF34" stroke-opacity="0.85" stroke-width="0.7"/>
      <animateTransform attributeName="transform" type="rotate" from="${minDeg.toFixed(2)} 112 94" to="${(minDeg + 360).toFixed(2)} 112 94" dur="3600s" repeatCount="indefinite"/>
    </g>
    <g>
      <line x1="112" y1="113" x2="112" y2="37" stroke="#C6FF34" stroke-width="1.2" stroke-linecap="round"/>
      <circle cx="112" cy="108" r="2.6" fill="#06050F" stroke="#9D6BFF" stroke-width="1.1"/>
      <animateTransform attributeName="transform" type="rotate" from="${secDeg.toFixed(2)} 112 94" to="${(secDeg + 360).toFixed(2)} 112 94" dur="60s" repeatCount="indefinite"/>
    </g>
    <circle cx="112" cy="94" r="4.6" fill="#9D6BFF"/>
    <circle cx="112" cy="94" r="2.2" fill="#C6FF34"/>
    <!-- Sapphire Watch-Crystal Specular Lens Glare + Animated Sheen Sweep -->
    <path d="M 62 76 A 54 54 0 0 1 154 62 Q 112 78 62 76 Z" fill="#F2FBF6" fill-opacity="0.12"/>
    <path d="M 70 54 A 58 58 0 0 1 146 48" fill="none" stroke="#F2FBF6" stroke-opacity="0.34" stroke-width="1.2" stroke-linecap="round"/>
    <g clip-path="url(#dial_clip)">
      <g transform="skewX(-24)">
        <rect x="-20" y="24" width="46" height="140" fill="url(#clk_sheen)">
          <animate attributeName="x" values="-20;240;240" keyTimes="0;0.34;1" keySplines="0.4 0 0.2 1;0 0 1 1" calcMode="spline" dur="11s" repeatCount="indefinite"/>
        </rect>
      </g>
    </g>

    <circle cx="232" cy="36" r="3.4" fill="#C6FF34">
      <animate attributeName="opacity" values="0.35;1;0.35" dur="1.4s" repeatCount="indefinite"/>
    </circle>
    <circle cx="232" cy="36" r="3.4" fill="none" stroke="#C6FF34" stroke-width="1">
      <animate attributeName="r" values="3.4;10;3.4" dur="1.8s" repeatCount="indefinite"/>
      <animate attributeName="stroke-opacity" values="0.75;0;0.75" dur="1.8s" repeatCount="indefinite"/>
    </circle>
    <text x="244" y="40" class="cinzel" font-size="10.4" fill="#C4B5FD" letter-spacing="1.1">ÜBEL HOROLOGIUM · ${safeTz.toUpperCase()}</text>
    <!-- Live Resonance Mini Equalizer inside Pane II -->
    <g fill="#34D399" opacity="0.88">
      <rect x="506" y="34" width="2.8" height="8" rx="1.4"><animate attributeName="height" values="4;12;5;10;4" dur="0.9s" repeatCount="indefinite"/><animate attributeName="y" values="38;30;37;32;38" dur="0.9s" repeatCount="indefinite"/></rect>
      <rect x="512" y="32" width="2.8" height="10" rx="1.4" fill="#C6FF34"><animate attributeName="height" values="10;4;13;6;10" dur="1.1s" repeatCount="indefinite"/><animate attributeName="y" values="32;38;29;36;32" dur="1.1s" repeatCount="indefinite"/></rect>
      <rect x="518" y="35" width="2.8" height="7" rx="1.4" fill="#9D6BFF"><animate attributeName="height" values="5;12;4;11;5" dur="0.8s" repeatCount="indefinite"/><animate attributeName="y" values="37;30;38;31;37" dur="0.8s" repeatCount="indefinite"/></rect>
      <rect x="524" y="33" width="2.8" height="9" rx="1.4" fill="#C6FF34"><animate attributeName="height" values="9;3;11;7;9" dur="1.0s" repeatCount="indefinite"/><animate attributeName="y" values="33;39;31;35;33" dur="1.0s" repeatCount="indefinite"/></rect>
      <rect x="530" y="34" width="2.8" height="8" rx="1.4"><animate attributeName="height" values="4;11;6;12;4" dur="1.2s" repeatCount="indefinite"/><animate attributeName="y" values="38;31;36;30;38" dur="1.2s" repeatCount="indefinite"/></rect>
    </g>

    <rect x="232" y="54" width="310" height="74" rx="11" fill="url(#clk_well_glass)" stroke="#C4B5FD" stroke-opacity="0.28" stroke-width="0.9"/>
    <line x1="246" y1="54.8" x2="480" y2="54.8" stroke="#FFFFFF" stroke-opacity="0.38" stroke-width="1"/>

    <rect x="242" y="62" width="56" height="46" rx="7" fill="url(#cell_bg)" stroke="#9D6BFF" stroke-opacity="0.42" stroke-width="0.9"/>
    <line x1="248" y1="62.7" x2="292" y2="62.7" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="0.8"/>
    <line x1="270" y1="66" x2="270" y2="104" stroke="#7F3AED" stroke-opacity="0.18" stroke-width="0.8"/>
    ${hoursSvg}
    <text x="270" y="121" text-anchor="middle" class="unit-lbl">HOURS</text>

    <g fill="#C4B5FD">
      <polygon points="303.5,76 306.1,79 303.5,82 300.9,79"/>
      <polygon points="303.5,90 306.1,93 303.5,96 300.9,93"/>
      <animate attributeName="opacity" values="1;0.25;1" dur="1s" repeatCount="indefinite"/>
    </g>

    <rect x="309" y="62" width="56" height="46" rx="7" fill="url(#cell_bg)" stroke="#9D6BFF" stroke-opacity="0.42" stroke-width="0.9"/>
    <line x1="315" y1="62.7" x2="359" y2="62.7" stroke="#FFFFFF" stroke-opacity="0.34" stroke-width="0.8"/>
    <line x1="337" y1="66" x2="337" y2="104" stroke="#7F3AED" stroke-opacity="0.18" stroke-width="0.8"/>
    ${minTensSvg}
    ${minOnesSvg}
    <text x="337" y="121" text-anchor="middle" class="unit-lbl">MINUTES</text>

    <g fill="#C6FF34">
      <polygon points="370.5,76 373.1,79 370.5,82 367.9,79"/>
      <polygon points="370.5,90 373.1,93 370.5,96 367.9,93"/>
      <animate attributeName="opacity" values="1;0.25;1" dur="1s" repeatCount="indefinite"/>
    </g>

    <rect x="376" y="62" width="56" height="46" rx="7" fill="url(#cell_bg)" stroke="#C6FF34" stroke-opacity="0.52" stroke-width="1">
      <animate attributeName="stroke-opacity" values="0.36;0.96;0.36" dur="1s" repeatCount="indefinite"/>
    </rect>
    <line x1="382" y1="62.7" x2="426" y2="62.7" stroke="#FFFFFF" stroke-opacity="0.38" stroke-width="0.8"/>
    <line x1="404" y1="66" x2="404" y2="104" stroke="#C6FF34" stroke-opacity="0.18" stroke-width="0.8"/>
    ${secTensSvg}
    ${secOnesSvg}
    <text x="404" y="121" text-anchor="middle" class="unit-lbl" fill="#C6FF34">SECONDS</text>

    <line x1="444" y1="64" x2="444" y2="118" stroke="#9D6BFF" stroke-opacity="0.34" stroke-width="1"/>
    <text x="493" y="82" text-anchor="middle" class="cinzel" font-size="13.5" fill="#EAD292" letter-spacing="1.4">${tzShort}</text>
    <text x="493" y="101" text-anchor="middle" class="folio" font-size="14.5" fill="#C6FF34">${tzSub}</text>
    <text x="493" y="121" text-anchor="middle" class="unit-lbl" fill="#34D399">LIVE SYNC</text>

    <text x="232" y="156" class="folio" font-size="15.0" fill="#F4F2EA">${weekday}, ${day} ${month} ${year} · <tspan fill="${phaseCol}">${phase}</tspan></text>

    <text x="590" y="40" class="cinzel" font-size="11.2" fill="#C4B5FD" letter-spacing="1.3">ÜBEL’S SYMPATHY CHRONICLE</text>
    <text x="590" y="78" class="cinzel" font-size="19.5" fill="#F4F2EA">29 Years Post-Himmel</text>
    <line x1="590" y1="93" x2="836" y2="93" stroke="#9D6BFF" stroke-opacity="0.34" stroke-width="1"/>
    <text x="590" y="120" class="folio" font-size="14.5" fill="#C4B5FD">First-Class</text>
    <text x="836" y="120" text-anchor="end" class="serif" font-size="16" fill="#C6FF34">Übel · Äußerst</text>
    <text x="590" y="150" class="folio" font-size="14.5" fill="#C4B5FD">Arcana</text>
    <text x="836" y="150" text-anchor="end" class="serif" font-size="15.5" fill="#34D399">Reelseiden · Sorganeil</text>

    <line x1="860" y1="28" x2="860" y2="160" stroke="#9D6BFF" stroke-opacity="0.34" stroke-width="1"/>

    <text x="876" y="42" class="cinzel" font-size="11.2" fill="#C6FF34" letter-spacing="1.3">ASTRAL MERIDIAN</text>
    <text x="1156" y="42" text-anchor="end" class="folio" font-size="14.5" fill="#EAD292">${dayPctInt}% of cycle</text>

    <circle cx="912" cy="64" r="1.2" fill="#F4F2EA" opacity="0.6"><animate attributeName="opacity" values="0.25;0.9;0.25" dur="3.6s" repeatCount="indefinite"/></circle>
    <circle cx="968" cy="52" r="1.4" fill="#C6FF34" opacity="0.6"><animate attributeName="opacity" values="0.3;0.95;0.3" dur="4.4s" begin="1.1s" repeatCount="indefinite"/></circle>
    <circle cx="1064" cy="54" r="1.3" fill="#A855F7" opacity="0.65"><animate attributeName="opacity" values="0.25;0.9;0.25" dur="3.9s" begin="2.0s" repeatCount="indefinite"/></circle>
    <circle cx="1118" cy="68" r="1.3" fill="#34D399" opacity="0.6"><animate attributeName="opacity" values="0.25;0.9;0.25" dur="4.1s" begin="0.6s" repeatCount="indefinite"/></circle>

    <path d="M 876 126 Q 1016 40 1156 126 Z" fill="url(#arc_fill)"/>
    <path d="M 876 126 Q 1016 40 1156 126" fill="none" stroke="#9D6BFF" stroke-opacity="0.46" stroke-width="1.4" stroke-dasharray="4 4"/>
    <path d="M 876 126 Q 1016 40 1156 126" fill="none" stroke="url(#arc_prog)" stroke-width="2.4" clip-path="url(#arc_trav_clip)"/>
    <path d="M 876 126 Q 1016 40 1156 126" fill="none" stroke="#F4F2EA" stroke-opacity="0.82" stroke-width="2.0" stroke-dasharray="38 280" stroke-linecap="round">
      <animate attributeName="stroke-dashoffset" from="318" to="0" dur="3.4s" repeatCount="indefinite"/>
    </path>

    <line x1="${orbX}" y1="${orbY}" x2="${orbX}" y2="126" stroke="${phaseCol}" stroke-opacity="0.58" stroke-width="1" stroke-dasharray="2 2"/>

    <line x1="876" y1="126" x2="1156" y2="126" stroke="#9D6BFF" stroke-opacity="0.42" stroke-width="1"/>
    <line x1="876" y1="122" x2="876" y2="130" stroke="#C4B5FD" stroke-width="1"/>
    <line x1="946" y1="122" x2="946" y2="130" stroke="#34D399" stroke-width="1.1"/>
    <line x1="1016" y1="121" x2="1016" y2="131" stroke="#C6FF34" stroke-width="1.3"/>
    <line x1="1086" y1="122" x2="1086" y2="130" stroke="#A855F7" stroke-width="1.1"/>
    <line x1="1156" y1="122" x2="1156" y2="130" stroke="#C4B5FD" stroke-width="1"/>
    ${celestialOrb}
    <text x="876" y="150" class="folio" font-size="13" fill="#C4B5FD">00:00</text>
    <text x="946" y="150" text-anchor="middle" class="folio" font-size="13" fill="#34D399">Dawn</text>
    <text x="1016" y="150" text-anchor="middle" class="folio" font-size="13" fill="#C6FF34">Noon</text>
    <text x="1086" y="150" text-anchor="middle" class="folio" font-size="13" fill="#A855F7">Dusk</text>
    <text x="1156" y="150" text-anchor="end" class="folio" font-size="13" fill="#C4B5FD">24:00</text>
  </g>
  <rect x="0.6" y="0.6" width="1198.8" height="186.8" rx="13.4" fill="none" stroke="url(#clk_border)" stroke-width="1.2"/>
</svg>`;
}

export default function handler(req: VercelRequest, res: VercelResponse): VercelResponse {
  const rawTz = req.query?.tz;
  const tz = typeof rawTz === "string" && rawTz.length <= 64 ? rawTz : "Asia/Jakarta";
  res.setHeader("Content-Type", "image/svg+xml; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate, max-age=0, s-maxage=0");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
  return res.status(200).send(buildClockSvg(tz));
}

