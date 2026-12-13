# Changelog — Ninefold Legends

## High-Fidelity Playable Prototype (v0.2.0)

### What's New (in plain words)

- **Original Dark-Fantasy Art (49 assets, 4.0 MB total)**:
  - Illustrated all **10 hero cards** (*Dragon Knight Ekrim, Tidewarden, Thornback, Quarry Golem, Stormcaller, Frost Lynx, Gale Dancer, Dawn Sentinel, Night Herald, Mire Witch*) with moody painterly art, original classes, and character quotes.
  - Added **9 ornate element card frames** with transparent art windows, a **nine-point metallic card back**, a **45-degree stone-and-timber battle table**, **18 element/type/class emblems**, and **10 soft-edged particle sprites**.
  - All 35 other origin cards keep placeholder names and display moody elemental silhouettes so the entire 45-card pool feels cohesive.
- **2.5D Battle Table & Collectible 5:7 Cards**:
  - Cards now render in 4 strict 5:7 sizes (`mini`, `hand`, `battle`, `full`) with self-hosted **Cinzel** display typography and **Inter** body text.
  - Dragging or touching cards tilts them smoothly in CSS 3D (up to 12°), and hero cards shimmer with a rare holo shine.
  - Damaged cards show `current/max` HP, buffed cards show a glowing `+2` badge, and resting attackers dim visibly with a `TIRED` tag.
- **Animated Clash & PixiJS Elemental Particles**:
  - Clashes still run on the exact same Attack & Block math, now animated with slide-ins, strike lunges, impact shake, number-by-number HP countdowns, KO fracture cracks, and Guard/Endure auras.
  - Added a single shared **PixiJS** particle overlay with per-element effects scaled by matchup (`×1.5` big bright burst + shockwave, `×1` standard burst, `×0.5` small fizzle).
- **Card Detail View (Long-Press)**:
  - Hold any card (or tap cards in your Home deck) to inspect it full size with interactive tilt, ability text, lore quote, and its personal element matchup chart (Strong vs / Weak to).
- **Preloader & Device Settings**:
  - Added a branded loading screen that preloads essential first-match art with graceful fallbacks if any file is missing.
  - Added **Settings (⚙)** saved on the device: **Sound on/off**, **Vibration on/off**, **Clash speed** (*Normal / Fast / Step-by-step*), and **Reduced motion** (disables shake, particles, and 3D tilt, and syncs with the phone's OS setting).
- **Android (Capacitor) & Netlify Ready**:
  - Added the Capacitor Android project (`capacitor.config.ts` + `android/`), automated GitHub Actions debug APK builder (`.github/workflows/android-apk.yml`), plain-English phone install guide (`docs/ANDROID_INSTALL.md`), and `netlify.toml` for one-click web sharing.
- **Rules & Balance Protected**:
  - Zero changes to combat rules, numbers, AI, or turn flow. All 19 unit tests pass and the 10,000-match balance simulation stays tightly balanced across types (48.7%–51.2%), elements (49.4%–51.3%), classes (49.3%–50.7%), and attacker/blocker KOs (36.6% / 34.2%).

---

## Open Issues & Next Steps

1. **Remaining 35 card illustrations**: 10 hero cards have full custom art; the remaining 35 origins use elemental silhouettes and placeholder names until their art batch is commissioned.
2. **Studio audio files**: `playSound(name)` currently plays lightweight procedural Web Audio cues through a single central hook (`src/game/feedback.ts`) so final recorded SFX and music stems can drop straight in later.
3. **Android APK cloud build**: Because Java / Android SDK is not installed on the local build machine, the ready-to-install `app-debug.apk` is generated automatically via the GitHub Actions workflow on push to `main` (see `docs/ANDROID_INSTALL.md`).
4. **Physical budget-phone profiling**: Verified 60fps smoothness and 360px/390px layout in Chromium DevTools; physical budget Android thermal/touch testing across 3 phones is the next manual playtest step.
5. **Online multiplayer backend**: Still offline vs AI (never labelled as AI), with no accounts, matchmaking server, or shop yet — matching the V2 prototype scope.
