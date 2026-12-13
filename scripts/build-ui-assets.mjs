// Generates high-resolution ornate card frames (1000x1400 PNG with transparent art window),
// element/type/class emblems (512x512 PNG), and PixiJS particle sprites (256x256 PNG).
// Run: node scripts/build-ui-assets.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT = path.resolve('public/assets');
await fs.mkdir(OUT, { recursive: true });

const ELEMENTS = {
  fire: { primary: '#EA580C', bright: '#FB923C', deep: '#7C2D12' },
  water: { primary: '#2563EB', bright: '#60A5FA', deep: '#1E3A8A' },
  grass: { primary: '#16A34A', bright: '#4ADE80', deep: '#14532D' },
  earth: { primary: '#A16207', bright: '#EAB308', deep: '#422006' },
  lightning: { primary: '#CA8A04', bright: '#FDE047', deep: '#713F12' },
  ice: { primary: '#0891B2', bright: '#22D3EE', deep: '#164E63' },
  wind: { primary: '#64748B', bright: '#CBD5E1', deep: '#1E293B' },
  light: { primary: '#D4A017', bright: '#FEF08A', deep: '#78350F' },
  dark: { primary: '#6D28D9', bright: '#C084FC', deep: '#3B0764' },
};

async function renderSvg(svg, outName, width, height) {
  await sharp(Buffer.from(svg))
    .resize(width, height)
    .png({ compressionLevel: 9, palette: false })
    .toFile(path.join(OUT, outName));
}

// 1. Ornate Card Frames (1000x1400) — transparent center art window (x:62..938, y:142..830)
for (const [el, c] of Object.entries(ELEMENTS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1400" viewBox="0 0 1000 1400">
    <defs>
      <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c.bright}"/>
        <stop offset="30%" stop-color="${c.primary}"/>
        <stop offset="70%" stop-color="${c.deep}"/>
        <stop offset="100%" stop-color="${c.bright}"/>
      </linearGradient>
      <linearGradient id="panel" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#13131b" stop-opacity="0.94"/>
        <stop offset="100%" stop-color="#09090e" stop-opacity="0.97"/>
      </linearGradient>
      <linearGradient id="headerPanel" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#0d0d14" stop-opacity="0.95"/>
        <stop offset="50%" stop-color="#171722" stop-opacity="0.93"/>
        <stop offset="100%" stop-color="#0d0d14" stop-opacity="0.95"/>
      </linearGradient>
      <radialGradient id="gem" cx="35%" cy="30%" r="70%">
        <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9"/>
        <stop offset="35%" stop-color="${c.bright}"/>
        <stop offset="100%" stop-color="${c.deep}"/>
      </radialGradient>
      <!-- Cutout mask: white = keep, black = transparent art window -->
      <mask id="windowCutout">
        <rect width="1000" height="1400" fill="white"/>
        <path d="M 88 148 L 912 148 L 940 176 L 940 818 L 912 846 L 88 846 L 60 818 L 60 176 Z" fill="black"/>
      </mask>
    </defs>

    <!-- Outer metallic frame body with center art window cut out -->
    <g mask="url(#windowCutout)">
      <rect x="0" y="0" width="1000" height="1400" rx="52" fill="#0b0b10"/>
      <rect x="10" y="10" width="980" height="1380" rx="46" fill="none" stroke="url(#metal)" stroke-width="20"/>
      <rect x="28" y="28" width="944" height="1344" rx="34" fill="#12121a" stroke="${c.deep}" stroke-width="4"/>

      <!-- Subtle metallic bevel highlights along sides -->
      <path d="M 38 140 L 58 165 L 58 830 L 38 855 Z" fill="url(#metal)" opacity="0.55"/>
      <path d="M 962 140 L 942 165 L 942 830 L 962 855 Z" fill="url(#metal)" opacity="0.55"/>

      <!-- Top plain dark header panel (Name & element badge) -->
      <path d="M 52 46 L 948 46 L 960 60 L 960 132 L 940 144 L 60 144 L 40 132 L 40 60 Z"
            fill="url(#headerPanel)" stroke="url(#metal)" stroke-width="5"/>

      <!-- Lower third plain dark panel (Type/Class bar, Ability box, Quote) -->
      <path d="M 48 854 L 952 854 L 962 872 L 962 1320 L 930 1354 L 70 1354 L 38 1320 L 38 872 Z"
            fill="url(#panel)" stroke="url(#metal)" stroke-width="5"/>

      <!-- Divider bar between Type/Class strip and Ability box -->
      <line x1="64" y1="932" x2="936" y2="932" stroke="url(#metal)" stroke-width="3" opacity="0.7"/>
      <line x1="120" y1="1240" x2="880" y2="1240" stroke="${c.primary}" stroke-width="2" opacity="0.4"/>
    </g>

    <!-- Ornate chamfered inner border around the transparent art window -->
    <path d="M 88 148 L 912 148 L 940 176 L 940 818 L 912 846 L 88 846 L 60 818 L 60 176 Z"
          fill="none" stroke="url(#metal)" stroke-width="10"/>
    <path d="M 94 156 L 906 156 L 932 182 L 932 812 L 906 838 L 94 838 L 68 812 L 68 182 Z"
          fill="none" stroke="#000000" stroke-opacity="0.7" stroke-width="4"/>

    <!-- Corner accent filigree & gems -->
    <polygon points="50,152 84,152 60,186" fill="${c.bright}" opacity="0.85"/>
    <polygon points="950,152 916,152 940,186" fill="${c.bright}" opacity="0.85"/>
    <polygon points="50,842 84,842 60,808" fill="${c.bright}" opacity="0.85"/>
    <polygon points="950,842 916,842 940,808" fill="${c.bright}" opacity="0.85"/>
    <circle cx="500" cy="850" r="14" fill="url(#gem)" stroke="#09090e" stroke-width="4"/>

    <!-- Bottom-left ATK corner medallion (plain dark interior) -->
    <path d="M 28 1196 L 164 1196 L 210 1244 L 210 1372 L 64 1372 Q 28 1372 28 1336 Z"
          fill="#0a0a10" stroke="url(#metal)" stroke-width="7"/>
    <path d="M 40 1208 L 158 1208 L 198 1250 L 198 1360 L 66 1360 Q 40 1360 40 1334 Z"
          fill="none" stroke="${c.bright}" stroke-opacity="0.35" stroke-width="2"/>

    <!-- Bottom-right HP corner medallion (plain dark interior) -->
    <path d="M 972 1196 L 836 1196 L 790 1244 L 790 1372 L 936 1372 Q 972 1372 972 1336 Z"
          fill="#0a0a10" stroke="url(#metal)" stroke-width="7"/>
    <path d="M 960 1208 L 842 1208 L 802 1250 L 802 1360 L 934 1360 Q 960 1360 960 1334 Z"
          fill="none" stroke="${c.bright}" stroke-opacity="0.35" stroke-width="2"/>
  </svg>`;
  await renderSvg(svg, `frame-${el}.png`, 1000, 1400);
}

// 2. Element Icons (512x512 transparent, flat-lit emblem style, crisp at 24px)
const ELEMENT_PATHS = {
  fire: `<path d="M256 44 C290 120 384 176 384 282 C384 378 328 456 256 456 C184 456 128 378 128 282 C128 228 158 182 186 146 C184 196 206 218 222 222 C202 154 226 92 256 44 Z" fill="url(#g)" stroke="#111" stroke-width="14" stroke-linejoin="round"/>
         <path d="M258 214 C284 260 322 294 322 346 C322 396 292 432 256 432 C220 432 190 396 190 346 C190 306 214 274 234 252 C236 278 248 288 258 214 Z" fill="#FFF3E0" opacity="0.9"/>`,
  water: `<path d="M256 48 C256 48 396 204 396 312 C396 394 334 456 256 456 C178 456 116 394 116 312 C116 204 256 48 256 48 Z" fill="url(#g)" stroke="#111" stroke-width="14" stroke-linejoin="round"/>
          <path d="M196 300 C186 352 214 396 254 406 C204 410 156 364 162 308 C166 268 192 224 214 192 C204 234 202 270 196 300 Z" fill="#DBEAFE" opacity="0.85"/>`,
  grass: `<path d="M412 88 C264 90 132 182 104 344 C100 368 106 396 116 414 C138 424 166 426 190 422 C352 394 426 252 412 88 Z" fill="url(#g)" stroke="#111" stroke-width="14" stroke-linejoin="round"/>
          <path d="M108 420 L356 156" stroke="#DCFCE7" stroke-width="20" stroke-linecap="round"/>
          <path d="M214 306 L176 232 M276 242 L248 180 M242 278 L314 300" stroke="#DCFCE7" stroke-width="14" stroke-linecap="round"/>`,
  earth: `<polygon points="256,64 434,394 342,438 170,438 78,394" fill="url(#g)" stroke="#111" stroke-width="14" stroke-linejoin="round"/>
          <polygon points="256,64 334,264 256,316 178,264" fill="#FDE68A" opacity="0.45"/>
          <path d="M256 64 L256 316 M256 316 L170 438 M256 316 L342 438" stroke="#291505" stroke-width="12" stroke-linejoin="round"/>`,
  lightning: `<polygon points="304,44 128,272 246,272 196,468 388,224 268,224" fill="url(#g)" stroke="#111" stroke-width="14" stroke-linejoin="round"/>
              <polygon points="286,94 172,250 258,250 232,374 344,244 252,244" fill="#FEF9C3" opacity="0.5"/>`,
  ice: `<g stroke="url(#g)" stroke-width="28" stroke-linecap="round" stroke-linejoin="round">
          <line x1="256" y1="54" x2="256" y2="458"/>
          <line x1="82" y1="154" x2="430" y2="358"/>
          <line x1="430" y1="154" x2="82" y2="358"/>
          <polyline points="208,104 256,152 304,104" fill="none"/>
          <polyline points="208,408 256,360 304,408" fill="none"/>
          <polyline points="118,226 176,208 148,148" fill="none"/>
          <polyline points="394,286 336,304 364,364" fill="none"/>
          <polyline points="364,148 336,208 394,226" fill="none"/>
          <polyline points="148,364 176,304 118,286" fill="none"/>
        </g>
        <polygon points="256,196 308,226 308,286 256,316 204,286 204,226" fill="#ECFEFF" stroke="#164E63" stroke-width="12"/>`,
  wind: `<g fill="none" stroke="url(#g)" stroke-width="32" stroke-linecap="round">
           <path d="M68 200 L316 200 C376 200 392 126 334 108 C294 96 266 124 274 156"/>
           <path d="M56 280 L382 280 C446 280 456 364 394 378 C354 386 326 356 338 326"/>
           <path d="M96 362 L252 362 C294 362 304 418 262 428"/>
         </g>`,
  light: `<polygon points="256,34 294,164 412,100 348,218 478,256 348,294 412,412 294,348 256,478 218,348 100,412 164,294 34,256 164,218 100,100 218,164" fill="url(#g)" stroke="#111" stroke-width="12" stroke-linejoin="round"/>
          <circle cx="256" cy="256" r="82" fill="#FEF9C3" stroke="#78350F" stroke-width="10"/>`,
  dark: `<path d="M342 84 C228 70 116 150 102 264 C88 378 170 460 284 448 C346 442 396 404 422 354 C362 384 282 368 242 308 C202 248 218 164 280 120 C300 106 320 94 342 84 Z" fill="url(#g)" stroke="#111" stroke-width="14" stroke-linejoin="round"/>
         <polygon points="354,154 372,198 416,214 372,230 354,274 336,230 292,214 336,198" fill="#E9D5FF"/>`,
};

for (const [el, pathData] of Object.entries(ELEMENT_PATHS)) {
  const c = ELEMENTS[el];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stop-color="${c.bright}"/>
        <stop offset="55%" stop-color="${c.primary}"/>
        <stop offset="100%" stop-color="${c.deep}"/>
      </linearGradient>
    </defs>
    ${pathData}
  </svg>`;
  await renderSvg(svg, `icon-el-${el}.png`, 512, 512);
}

// 3. Type Icons (512x512 transparent, flat-lit metallic emblem)
const TYPE_PATHS = {
  // Crossed axes
  berserker: `<g stroke="#111" stroke-width="14" stroke-linejoin="round" stroke-linecap="round">
    <line x1="116" y1="396" x2="386" y2="126" stroke="#d4d4d8" stroke-width="28"/>
    <line x1="396" y1="396" x2="126" y2="126" stroke="#d4d4d8" stroke-width="28"/>
    <path d="M294 96 C362 72 426 112 436 184 C394 176 352 194 332 222 L272 162 C292 140 300 116 294 96 Z" fill="url(#m)"/>
    <path d="M218 96 C150 72 86 112 76 184 C118 176 160 194 180 222 L240 162 C220 140 212 116 218 96 Z" fill="url(#m)"/>
  </g>`,
  // Spear
  vanguard: `<g stroke="#111" stroke-width="14" stroke-linejoin="round" stroke-linecap="round">
    <line x1="92" y1="420" x2="328" y2="184" stroke="#d4d4d8" stroke-width="28"/>
    <polygon points="432,80 356,246 312,200 266,156" fill="url(#m)"/>
    <path d="M254 196 L316 258" stroke="#f59e0b" stroke-width="22"/>
  </g>`,
  // Rising flame of power
  support: `<g stroke="#111" stroke-width="14" stroke-linejoin="round">
    <path d="M256 54 L318 174 L286 174 L356 296 L300 296 L342 442 L256 378 L170 442 L212 296 L156 296 L226 174 L194 174 Z" fill="url(#m)"/>
    <circle cx="256" cy="242" r="46" fill="#fef3c7"/>
  </g>`,
  // Round shield
  guardian: `<g stroke="#111" stroke-width="14">
    <circle cx="256" cy="256" r="186" fill="url(#m)"/>
    <circle cx="256" cy="256" r="134" fill="#1e293b" stroke="#f8fafc" stroke-width="12"/>
    <circle cx="256" cy="256" r="48" fill="url(#m)"/>
    <line x1="256" y1="70" x2="256" y2="122" stroke="#f8fafc" stroke-width="14"/>
    <line x1="256" y1="390" x2="256" y2="442" stroke="#f8fafc" stroke-width="14"/>
    <line x1="70" y1="256" x2="122" y2="256" stroke="#f8fafc" stroke-width="14"/>
    <line x1="390" y1="256" x2="442" y2="256" stroke="#f8fafc" stroke-width="14"/>
  </g>`,
  // Stone fist
  colossus: `<g stroke="#111" stroke-width="14" stroke-linejoin="round">
    <polygon points="120,176 176,120 236,120 296,120 364,136 408,196 392,318 338,396 174,396 112,316" fill="url(#m)"/>
    <line x1="184" y1="126" x2="184" y2="232" stroke="#111" stroke-width="14"/>
    <line x1="252" y1="124" x2="252" y2="236" stroke="#111" stroke-width="14"/>
    <line x1="322" y1="134" x2="316" y2="238" stroke="#111" stroke-width="14"/>
    <path d="M128 242 L264 242 L264 294 L154 294" fill="none" stroke="#111" stroke-width="14"/>
  </g>`,
};

for (const [type, pathData] of Object.entries(TYPE_PATHS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="m" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#f8fafc"/>
        <stop offset="45%" stop-color="#cbd5e1"/>
        <stop offset="100%" stop-color="#64748b"/>
      </linearGradient>
    </defs>
    ${pathData}
  </svg>`;
  await renderSvg(svg, `icon-type-${type}.png`, 512, 512);
}

// 4. Class Crests (512x512 transparent, gilded bronze emblem)
const CLASS_PATHS = {
  // Crowned helm / crest
  human: `<g stroke="#111" stroke-width="14" stroke-linejoin="round">
    <path d="M110 340 L132 146 L202 222 L256 108 L310 222 L380 146 L402 340 Z" fill="url(#gold)"/>
    <rect x="116" y="348" width="280" height="52" rx="14" fill="url(#gold)"/>
  </g>`,
  // Winged crescent / arcane star
  mythic: `<g stroke="#111" stroke-width="14" stroke-linejoin="round">
    <path d="M256 82 L292 214 L424 198 L322 282 L374 410 L256 332 L138 410 L190 282 L88 198 L220 214 Z" fill="url(#gold)"/>
    <circle cx="256" cy="256" r="44" fill="#1e1b4b" stroke="#fde68a" stroke-width="10"/>
  </g>`,
  // Three ferocious claw slashes
  beast: `<g stroke="#111" stroke-width="12" stroke-linejoin="round">
    <path d="M118 92 C164 174 176 280 144 416 C206 324 226 214 192 92 Z" fill="url(#gold)"/>
    <path d="M224 64 C272 164 282 286 248 446 C312 338 334 214 298 64 Z" fill="url(#gold)"/>
    <path d="M330 106 C366 184 374 282 346 402 C400 318 414 220 388 106 Z" fill="url(#gold)"/>
  </g>`,
  // Interlocking geometric rune/gear core
  construct: `<g stroke="#111" stroke-width="14" stroke-linejoin="round">
    <polygon points="256,64 422,160 422,352 256,448 90,352 90,160" fill="url(#gold)"/>
    <polygon points="256,136 360,196 360,316 256,376 152,316 152,196" fill="#18181b"/>
    <polygon points="256,192 312,256 256,320 200,256" fill="url(#gold)"/>
  </g>`,
};

for (const [cls, pathData] of Object.entries(CLASS_PATHS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    <defs>
      <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="50%" stop-color="#eab308"/>
        <stop offset="100%" stop-color="#854d0e"/>
      </linearGradient>
    </defs>
    ${pathData}
  </svg>`;
  await renderSvg(svg, `icon-class-${cls}.png`, 512, 512);
}

// 5. Particle Sprites (256x256 transparent soft-edged PNGs for PixiJS)
const FX_SVGS = {
  spark: `<defs><radialGradient id="s"><stop offset="0%" stop-color="#fff"/><stop offset="40%" stop-color="#fff" stop-opacity="0.85"/><stop offset="100%" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
          <circle cx="128" cy="128" r="110" fill="url(#s)"/>
          <polygon points="128,12 146,110 244,128 146,146 128,244 110,146 12,128 110,110" fill="#ffffff"/>`,
  ember: `<defs><radialGradient id="e"><stop offset="0%" stop-color="#fff7ed"/><stop offset="35%" stop-color="#fb923c"/><stop offset="70%" stop-color="#ea580c" stop-opacity="0.6"/><stop offset="100%" stop-color="#ea580c" stop-opacity="0"/></radialGradient></defs>
          <ellipse cx="128" cy="128" rx="74" ry="104" fill="url(#e)"/>`,
  droplet: `<defs><radialGradient id="d" cx="42%" cy="38%"><stop offset="0%" stop-color="#eff6ff"/><stop offset="45%" stop-color="#60a5fa"/><stop offset="85%" stop-color="#2563eb" stop-opacity="0.8"/><stop offset="100%" stop-color="#2563eb" stop-opacity="0"/></radialGradient></defs>
            <path d="M128 24 C128 24 202 114 202 162 C202 204 169 234 128 234 C87 234 54 204 54 162 C54 114 128 24 128 24 Z" fill="url(#d)"/>`,
  leaf: `<defs><linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#86efac"/><stop offset="60%" stop-color="#16a34a"/><stop offset="100%" stop-color="#14532d"/></linearGradient></defs>
         <path d="M214 42 C120 44 48 112 42 214 C144 208 212 136 214 42 Z" fill="url(#l)"/>
         <line x1="54" y1="202" x2="188" y2="68" stroke="#dcfce7" stroke-width="8" stroke-linecap="round" opacity="0.7"/>`,
  pebble: `<defs><radialGradient id="p" cx="35%" cy="30%"><stop offset="0%" stop-color="#fde68a"/><stop offset="45%" stop-color="#a16207"/><stop offset="100%" stop-color="#422006"/></radialGradient></defs>
           <polygon points="122,36 206,78 218,166 154,222 66,196 40,114" fill="url(#p)"/>`,
  bolt: `<defs><filter id="b"><feGaussianBlur stdDeviation="8"/></filter></defs>
         <polygon points="154,18 68,140 124,140 94,238 194,114 136,114" fill="#fde047" filter="url(#b)"/>
         <polygon points="154,18 68,140 124,140 94,238 194,114 136,114" fill="#ffffff"/>`,
  shard: `<defs><linearGradient id="sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ecfeff"/><stop offset="50%" stop-color="#22d3ee"/><stop offset="100%" stop-color="#0891b2" stop-opacity="0.7"/></linearGradient></defs>
          <polygon points="128,16 178,128 128,240 78,128" fill="url(#sh)"/>`,
  gust: `<defs><linearGradient id="gu" x1="0" y1="0.5" x2="1" y2="0.5"><stop offset="0%" stop-color="#e2e8f0" stop-opacity="0"/><stop offset="50%" stop-color="#f8fafc" stop-opacity="0.9"/><stop offset="100%" stop-color="#94a3b8" stop-opacity="0"/></linearGradient></defs>
         <path d="M18 148 Q128 62 238 128 Q144 138 18 148 Z" fill="url(#gu)"/>`,
  glow: `<defs><radialGradient id="gl"><stop offset="0%" stop-color="#ffffff"/><stop offset="30%" stop-color="#fef08a" stop-opacity="0.85"/><stop offset="65%" stop-color="#d4a017" stop-opacity="0.35"/><stop offset="100%" stop-color="#d4a017" stop-opacity="0"/></radialGradient></defs>
         <circle cx="128" cy="128" r="120" fill="url(#gl)"/>`,
  smoke: `<defs><radialGradient id="sm"><stop offset="0%" stop-color="#a855f7" stop-opacity="0.85"/><stop offset="45%" stop-color="#6d28d9" stop-opacity="0.55"/><stop offset="80%" stop-color="#1e1b4b" stop-opacity="0.2"/><stop offset="100%" stop-color="#09090b" stop-opacity="0"/></radialGradient></defs>
          <circle cx="128" cy="128" r="112" fill="url(#sm)"/>
          <circle cx="94" cy="108" r="68" fill="url(#sm)"/>
          <circle cx="162" cy="144" r="64" fill="url(#sm)"/>`,
};

for (const [fx, body] of Object.entries(FX_SVGS)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">${body}</svg>`;
  await renderSvg(svg, `fx-${fx}.png`, 256, 256);
}

console.log('Generated 9 frames, 9 element icons, 5 type icons, 4 class crests, and 10 FX sprites into public/assets/.');
