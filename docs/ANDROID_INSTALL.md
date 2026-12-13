# Installing Ninefold Legends on Android Phones

This guide is written in plain steps so you can test the game on **3 Android phones** (including a budget phone) without needing to write code.

---

## Option A — Get the Ready-to-Install APK from GitHub (Easiest)

Every time `main` is updated on GitHub, a debug APK is built automatically:

1. Open the repository on GitHub: **https://github.com/salsazakaria/ninefold-draft-1**
2. Click the **Actions** tab at the top.
3. Click the latest green **Build Android Debug APK** run.
4. Scroll to **Artifacts** at the bottom and download **`ninefold-legends-debug-apk`**.
5. Unzip the downloaded file to get **`app-debug.apk`**.

---

## Option B — Build the APK Locally (If Android Studio is Installed)

```bash
npm install
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

The APK will be saved at `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## Installing on Your 3 Test Phones

Repeat these steps on each phone (start with your **budget Android phone** first so we catch any slow spots early):

1. **Send the APK to the phone**: Copy `app-debug.apk` over USB, Google Drive, or WhatsApp/Telegram to the phone's **Downloads** folder.
2. **Allow installation**:
   - Open the phone's **Files** app and tap **`app-debug.apk`**.
   - If Android asks *"For your security, your phone isn't allowed to install unknown apps from this source"*, tap **Settings** → turn on **Allow from this source** → tap **Back**.
3. **Install**: Tap **Install**, then **Open** (if Google Play Protect shows a warning because this is a private debug build, tap **More details** → **Install anyway**).

---

## What to Check on the Budget Phone First

1. **Startup & Loading**: Does the loading bar finish smoothly within a few seconds?
2. **Readability (360 px width)**: With 5 cards in hand and 5 played cards, are ATK, HP, clocks, and clash math still crisp and easy to read?
3. **Smoothness during a Clash**: Watch for stutter during lunges, HP countdowns, and strong-hit elemental particles.
4. **Card Detail & Settings**:
   - Hold any card to open the full-size view and drag across it to check the 3D tilt and rare holo shine.
   - Open **Settings (⚙)** and test **Fast** / **Step-by-step** clash speed and **Reduced motion** (turns off particles, shake, and tilt for extra battery savings on older phones).
5. **Note any slowdown**: Write down the phone model and the exact moment it felt slow so we can optimize that screen first.

---

## Sharing on Any Phone via Web (Netlify)

This repo includes `netlify.toml`, so you can publish every `main` update as a live web link:

1. Go to [app.netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project**.
2. Choose **GitHub** and select **`salsazakaria/ninefold-draft-1`**.
3. Netlify reads `netlify.toml` automatically (`npm run build`, publish `dist`). Click **Deploy site**.
4. Open the Netlify URL on any phone (Android or iPhone) — no install required.
