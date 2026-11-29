# mobile_app — Progress Log

Expo SDK 54 (`default@sdk-54`) React Native app that shares the existing
Node.js/Express + MongoDB JWT backend in `server/` with the Vite web client in
`client/`. **No Firebase.** `client/` is read-only reference.

## Discovered backend contract (source of truth)

Base URL: `https://industrial-ai-dig7.onrender.com/api/v1` (Render free tier — may cold start).

| Concern | Value |
| --- | --- |
| Auth middleware | `server/middlewares/auth.js` — already accepts `Authorization: Bearer <token>` (cookie checked first, Bearer fallback). |
| JWT payload | `{ id: <userId> }` signed with `config.jwt.secret`, `expiresIn: 30d` (`server/services/authService.js`). |
| Login/Register response | `{ success: true, data: { user, accessToken } }` — token field name is **`accessToken`**. |
| Current user | `GET /auth/me` → `{ success, data: <user> }`. Update: `PUT /auth/me`. |
| User fields (sanitized) | `_id, name, email, role, department, avatar, provider, isEmailVerified, createdAt, updatedAt` (`server/utils/filePaths.js#sanitizeUserForResponse`). |
| Documents | `GET /documents` → **`{ success, data: { data: Document[], pagination: { page, limit, total, pages } } }`** (nested — `BaseRepository.findAll` returns `{ data, pagination }`, then the controller wraps it again in `data`); `GET /documents/:id`; `DELETE /documents/:id`. |
| Upload document | `POST /documents/upload` — Multer field name **`file`** + text fields `title`, `description`. |
| Profile image | `POST /documents/profile-image` — Multer field **`image`**. |
| Analytics metrics | `GET /analytics/metrics` → `{ totalLogins, activeUsers, totalDocuments, uploadsToday, viewsThisWeek }`. |
| Analyze PDF | `POST /analytics/analyze-document` — Multer field **`document`** (PDF only) → `{ summary, pieChartData[], growthAndDegradationData[] }`. |
| AI chat | `POST /ai/chat` with `{ prompt, documentId }`. |
| Health | `GET /health`. |

Client theme tokens (`client/src/styles/globals.css`): primary `#1b4d8c`, primary-dark `#0f2d54`, accent `#f97316`, sidebar `#0f172a`, sidebar-hover `#1e293b`, sidebar-active `#1b4d8c`, background `#f1f5f9`, muted `#64748b`, border `#e2e8f0`, success `#22c55e`, warning `#eab308`, destructive `#ef4444`.

Left-sidebar navigation (`client/src/components/navigation/Sidebar.jsx`): Dashboard, Documents, Upload, AI Assistant, Analytics, Notifications, Users, Settings, Profile.

## Step checklist

- [x] **Step 0** — Create this `mobile_app/PROGRESS.md`.
- [x] **Step 1** — Expo SDK 54 deps + `.env`.
- [x] **Step 2** — Backend compatibility (Bearer ✓, CORS no-Origin, `lastLogin*`).
- [x] **Step 3** — `services/api.ts` + AuthContext.
- [x] **Step 4** — Drawer & screens + typecheck.

### Round 2 — Bug fixes & feature round (this request)

Constraints: do NOT touch `client/`; do NOT remove existing animations or `ServerWakeBanner`; stay **100% Expo Go compatible** (no `react-native-keyboard-controller`, no custom native dev build). Update this file after every numbered step.

- [x] **R2-Step 1** — Fix documents not displaying after upload.
- [x] **R2-Step 2** — Keyboard overlap fix + smooth Reanimated keyboard animation.
- [x] **R2-Step 3** — Profile image upload & avatar rendering.
- [x] **R2-Step 4** — Full dark mode support.
- [x] **R2-Step 5** — Verify (`tsc` + `expo lint`).

### Round 3 — Stability & UX fixes (this request)

Constraints: do NOT touch `client/`; do NOT remove existing features (Dark Mode, Reanimated keyboard spacer/animations, `ServerWakeBanner`, profile avatar upload, `useFocusEffect` refresh); stay **100% Expo Go compatible** (no native-only PDF viewers).

- [x] **R3-Issue 1** — Fix unhandled-rejection crash on validation errors (`server/validators/auth.js`).
- [x] **R3-Issue 2** — Make documents openable via `Linking.openURL(resolveAssetUrl(filePath))`.
- [x] **R3-Issue 3** — Compact 3-char document selector bubbles in `ai-chat.tsx`.
- [x] **R3-Issue 4** — AI `503` "high demand" retry + model fallback (server) + clean mobile messaging.

---

## Step 0 — Checkpointing bootstrap
**Status:** [x] Done

- Files created:
  - `mobile_app/PROGRESS.md` — this file (continuous handoff log).
- Backend facts recorded above.
- Next step: Step 1 (install deps in `mobile_app/`).

---

## Step 1 — Expo SDK 54 Dependencies & Environment
**Status:** [x] Done

- Command run: `npx expo install @react-navigation/drawer react-native-reanimated react-native-worklets react-native-gesture-handler expo-secure-store expo-document-picker expo-haptics`
  - Result: `6 SDK 54 native modules + 1 other package` installed. `added 4 packages, audited 928` (the rest were already pinned in `package.json`).
- Files created/modified:
  - `mobile_app/package.json` — added `@react-navigation/drawer@^7.14.5`, `expo-document-picker@~14.0.8`, `expo-secure-store@~15.0.8`. Already present & unchanged: `react-native-reanimated@~4.1.1`, `react-native-worklets@0.5.1`, `react-native-gesture-handler@~2.28.0`, `expo-haptics@~15.0.8`.
  - `mobile_app/app.json` — CLI auto-added the `"expo-secure-store"` config plugin to `plugins[]`. Left `expo-router` + `expo-splash-screen` intact.
  - `mobile_app/.env` — `EXPO_PUBLIC_API_URL=https://industrial-ai-dig7.onrender.com/api/v1` (create-only; no secrets).
- Isolation: `mobile_app/package.json` untouched by `client/` and `server/`; each keeps its own `node_modules`/lockfile.
- Package versions are SDK-54 resolved (all good for Reanimated 4 + worklets).
- Chrome plugin requirement: `react-native-reanimated/plugin` is **not** needed to be added manually — SDK 54's `babel-preset-expo` auto-includes it via `react-native-worklets`. No `babel.config.js` was required (none present in `mobile_app/`).
- Next step: Step 2 — verify/adjust `server/` for mobile (Bearer ✓ already, CORS no-Origin, `lastLogin*` schema fields).

---

## Step 2 — Minimal Backend Compatibility Check
**Status:** [x] Done

Findings + changes (all in `server/`, no `client/` touched, no Firebase):

1. **Bearer auth — already compliant, no change.** `server/middlewares/auth.js` reads `req.cookies.accessToken` first, then falls back to `Authorization: Bearer <token>`. Mobile sends the Bearer header.
2. **JWT in JSON body — already compliant.** `POST /auth/login` & `POST /auth/register` respond `{ success, data: { user, accessToken } }`. Mobile stores `data.accessToken` in SecureStore. Token field = `accessToken`; JWT payload = `{ id }`.
3. **CORS no-Origin — CHANGED.** `server/app.js` previously used `origin: allowedOrigins` (array), which yields no `Access-Control-Allow-Origin` header when the request has no `Origin` (native apps/curl). Replaced with an `origin` **function**: `if (!origin) return callback(null, true)` then `callback(null, allowedOrigins.includes(origin))`. Vercel + localhost rules preserved; disallowed browser origins still get no ACAO header (same as before).
4. **User schema — CHANGED.** Added to `server/models/User.js`:
   - `lastLoginAt: { type: Date, default: null }`
   - `lastLoginPlatform: { type: String, enum: ['web', 'mobile'], default: 'web' }`
5. **Login tracking — CHANGED.** New `authService.recordLogin(userId, platform)` (`server/services/authService.js`, also added to default export) normalizes `platform === 'mobile' ? 'mobile' : 'web'` and sets both fields via `UserRepository.updateById`. `authController.login` calls `await authService.recordLogin(user._id || user.id, req.headers['x-platform'] || 'web')` after a successful login. Mobile's API client sends `x-platform: mobile`; anything else defaults to `web`.
   - `sanitizeUserForResponse` strips secrets only; `lastLoginAt`/`lastLoginPlatform` are returned as-is to clients (additive, no breaking change).

- **Does `server/` need to be pushed to Render? YES.** The mobile client targets `https://industrial-ai-dig7.onrender.com/api/v1` (Render free tier), so the CORS no-Origin handler and the `lastLoginAt`/`lastLoginPlatform` tracking only take effect after Render redeploys. Auth/documents/analytics already worked with Bearer, but push to realise Step 2 features.
- Verification: IDE diagnostics on all three edited files → **0 errors**.
- Next step: Step 3 — `mobile_app/services/api.ts` (Bearer + `x-platform: mobile` auto-attach, SecureStore token, >3s slow-request tracking) and the AuthContext.

---

## Step 3 — Centralized API & Auth Layer
**Status:** [x] Done

Files created (all under `mobile_app/`):
- `services/api.ts` — Single API client. Exports `API_URL` (from `EXPO_PUBLIC_API_URL`), `SLOW_REQUEST_MS = 3000`, `tokenStore` (SecureStore key `industrial_ai_token`), `subscribeToSlowRequests()`, `ApiError`, and typed endpoint groups. The internal `request<T>()` helper **auto-attaches `Authorization: Bearer <token>`** from SecureStore and always sends **`x-platform: mobile`**; for `auth: false` (login/register) no token is sent. JSON bodies set `Content-Type: application/json`; multipart bodies pass `FormData` and let `fetch` set the boundary. A `setTimeout(3000)` increments a global slow-counter → notifies subscribers (Render cold-start banner).
  - `authApi`: `login`/`register` → `POST /auth/login`|`/auth/register` (returns `{ token: data.accessToken, user: data.user }`), `me` → `GET /auth/me`, `updateProfile` → `PUT /auth/me`, `logout` → `POST /auth/logout`.
  - `documentsApi`: `list` `GET /documents`, `getById` `GET /documents/:id`, `upload` `POST /documents/upload` (FormData), `remove` `DELETE /documents/:id`.
  - `analyticsApi`: `metrics` `GET /analytics/metrics`, `analyzePdf` `POST /analytics/analyze-document` (FormData).
  - `aiApi`: `chat(prompt, documentId)` `POST /ai/chat` → `data.text`.
  - Types: `ApiUser`, `AuthResult`, `ApiDocument`, `AnalyticsMetrics`, `PieDatum`, `GrowthDatum`, `AnalysisResult`, `RegisterPayload`.
- `hooks/use-server-wake.ts` — `useServerWake()` subscribes to the slow-request bus, returns `boolean`.
- `components/ServerWakeBanner.tsx` — Orange "Waking up server…" banner (ActivityIndicator + cloud icon) shown when `useServerWake()` is true.
- `context/AuthContext.tsx` — `AuthProvider` + `useAuth()`. On launch `restoreSession()` reads the SecureStore token and validates it via `authApi.me()` (auto-login across restarts); on failure it clears SecureStore and falls back to auth screens. `signIn`/`signUp` persist token + set user and fire `Haptics.notificationAsync(Success)`. `signOut` calls `POST /auth/logout` (best-effort) then clears SecureStore. Exposes `{ user, token, loading, isAuthenticated, signIn, signUp, signOut, refreshUser }`.
- `components/ui/Screen.tsx` — Shared screen shell: `SafeAreaView` (edges left/right) + `ScrollView` with `<RefreshControl>` + `<ServerWakeBanner>` + optional title/subtitle header.
- `components/ui/primitives.tsx` — `Card`, `SectionTitle`, `PrimaryButton` (primary/ghost/danger, loading, icon), `TextField`, `StatCard`, `Badge`, `EmptyState`.
- `app/login.tsx` — Login in `KeyboardAvoidingView` + `ScrollView keyboardShouldPersistTaps="handled"`; email/password; error box; calls `signIn`; link to `/register`.
- `app/register.tsx` — Register (name/email/password/confirm) with min-6 + match validation; calls `signUp`; link to `/login`.

Files modified (`mobile_app/`):
- `app/_layout.tsx` — Rewrote. `unstable_settings = { anchor: '(drawer)' }`; app wrapped in `GestureHandlerRootView` + `AuthProvider`; while `loading` shows a spinner; then a `Stack` with `Stack.Protected guard={isAuthenticated}` → `(drawer)` and `Stack.Protected guard={!isAuthenticated}` → `login`/`register`. Imports `'react-native-reanimated'` first.
- `constants/theme.ts` — Added `AppPalette` mirroring the web tokens (primary `#1b4d8c`, primaryDark `#0f2d54`, sidebar `#0f172a`, sidebarHover `#1e293b`, sidebarActive `#1b4d8c`, accent `#f97316`, background `#f1f5f9`, etc.).
- `constants/navigation.ts` — `DRAWER_ITEMS` (9 items) mirroring the web sidebar.

Notes:
- **No `babel.config.js` needed**: SDK 54's `babel-preset-expo` auto-includes the Reanimated/worklets plugin.
- **Server push**: irrelevant to Step 3 (client-only), but Step 2's server changes still require a Render redeploy.
- Next step: Step 4 — drawer layout + screens.

---

## Step 4 — Hamburger Drawer & Screens
**Status:** [x] Done

Files created (all under `mobile_app/app/(drawer)/`):
- `_layout.tsx` — `expo-router/drawer` wrapped in `GestureHandlerRootView`. Custom `drawerContent` (`CustomDrawerContent`) uses `DrawerContentScrollView` + `usePathname()` active detection: brand header ("IAI / Industrial AI"), the 9 `DRAWER_ITEMS` sections, logged-in **user name + email** with avatar initial, and a **Logout** button that calls `signOut()` (clears SecureStore). Header is dark (`primaryDark`) with the default hamburger; `drawerStyle` uses the sidebar color; `Drawer.Screen` entries declared for all 9 routes.
- `index.tsx` (Dashboard) — `analyticsApi.metrics()` + `documentsApi.list()`; 4 `StatCard`s (Total Documents, Active Users, Uploads Today, Total Logins) + Recent Documents list; pull-to-refresh.
- `documents.tsx` — `documentsApi.list()`; upload CTA → `/upload`; per-card delete with `Alert` confirm (`documentsApi.remove`); pull-to-refresh.
- `upload.tsx` — `expo-document-picker` → `FormData` with Multer field **`file`** + `title` + `description` → `documentsApi.upload`; **`Haptics.NotificationFeedbackType.Success`** on success.
- `ai-chat.tsx` — Document chip selector (`documentsApi.list`) + chat thread + `KeyboardAvoidingView` input; `aiApi.chat(prompt, documentId)`; **haptics on AI response (analysis completion)**.
- `analytics.tsx` — `analyticsApi.metrics()` stat cards; PDF pick via `expo-document-picker` (`type: 'application/pdf'`) → `FormData` Multer field **`document`** → `analyticsApi.analyzePdf`; renders `summary`, pie breakdown (legend) and growth data as lightweight bar rows (no extra chart dep); **haptics on analysis completion**; pull-to-refresh.
- `notifications.tsx` — Static feed mirroring `client/src/pages/Notifications/Notifications.jsx` (no backend endpoint); pull-to-refresh.
- `users.tsx` — Static team list mirroring `client/src/pages/UserManagement/UserManagement.jsx` (no backend endpoint); pull-to-refresh.
- `settings.tsx` — Company name / email-notifications `Switch` / language / 2FA `Switch` / delete-account (mirrors web Settings); save haptic.
- `profile.tsx` — Avatar initial + name/email/role/department; `authApi.updateProfile` → `refreshUser()` on save; haptic.

Files deleted (default Expo template, only self-referenced):
- `app/(tabs)/{_layout,index,explore}.tsx`, `app/modal.tsx`, `components/{haptic-tab,hello-wave,parallax-scroll-view,themed-text,themed-view,external-link}.tsx`, `components/ui/{collapsible,icon-symbol,icon-symbol.ios}.tsx`, `hooks/{use-theme-color,use-color-scheme,use-color-scheme.web}.ts`.

Verification:
- `npx tsc --noEmit` → **exit 0 (no type errors)**.
- `npx expo lint` → **exit 0 (no lint errors)**.
- IDE diagnostics across the workspace → **0 errors**.

Handoff state: **All Steps 0–4 are complete.** Remaining action outside this repo: push the `server/` changes (Step 2) to Render so the live API reflects the CORS no-Origin handler and `lastLoginAt`/`lastLoginPlatform` tracking. The mobile app targets `https://industrial-ai-dig7.onrender.com/api/v1`.

---

## R2-Step 1 — Fix Documents Not Displaying After Upload
**Status:** [x] Done

**Root cause found:** `GET /api/v1/documents` returns a **doubly-nested** payload:
`{ success: true, data: { data: Document[], pagination: {...} } }`. Chain of evidence:
`server/controllers/documentController.js#getDocuments` → `res.json({ success, data: docs })`
where `server/services/documentService.js` → `DocumentRepository.findByUploader()` →
`server/repositories/BaseRepository.js#findAll` returns `{ data, pagination }`.
So `res.data` was an **object**, not an array → the list never rendered.

Files changed (all under `mobile_app/`; `client/` untouched):

1. `services/api.ts`
   - Added recursive helper `extractDocumentArray(payload)` that finds the first document array in
     a bare array, `{ data: [...] }`, `{ data: { documents: [...] } }`, `{ documents: [...] }`, etc.
     (walks `data`, `documents`, `items`, `results`, `list`, `payload`, `result`).
   - `documentsApi.list()` now `request<unknown>('/documents')` → `extractDocumentArray(res) ?? []`
     and is typed to always return `ApiDocument[]`. `getById`/`upload`/`remove` unchanged (their
     single-object `res.data` shape is correct).
2. `app/(drawer)/documents.tsx` — `useEffect` → **`useFocusEffect`** (from `expo-router`) so returning
   to the screen after an upload immediately refetches & displays the new document (no manual pull-to-refresh).
3. `app/(drawer)/index.tsx` — same `useEffect` → **`useFocusEffect`** so "Recent Documents" refreshes on focus.
4. `app/(drawer)/ai-chat.tsx` — same `useEffect` → **`useFocusEffect`** so the document chip selector refreshes on focus.
5. `app/(drawer)/upload.tsx` — verified Multer FormData: field **`file`** with RN descriptor
   `{ uri, name, type: file.mimeType }` + `title` + `description`. Upload errors now `console.warn('[upload] failed:', ...)`
   and surface the backend validation message via `setError(message)`.

Note: `client/src/services/api/documents.js` returns `response.data.data` for the same reason — confirming the nested shape.
- Next: R2-Step 2 — keyboard overlap fix + Reanimated keyboard animation.

---

## R2-Step 2 — Keyboard Overlap Fix + Smooth Reanimated Keyboard Animation
**Status:** [x] Done

Fully Expo-Go compatible: only React Native `Keyboard` events + `react-native-reanimated`.
**No** `react-native-keyboard-controller`, no native rebuild.

Files changed (all under `mobile_app/`):

1. **`hooks/use-animated-keyboard-height.ts` (NEW)** — Reanimated keyboard utilities:
   - `useAnimatedKeyboardHeight(extraOffset)` → `{ height, paddingStyle, liftStyle }`. Subscribes to
     `keyboardWillShow`/`keyboardWillHide` (iOS) and `keyboardDidShow`/`keyboardDidHide` (Android) and
     drives a `useSharedValue` via `withTiming`/`Easing.out(Easing.ease)`; `paddingStyle`
     (`paddingBottom: height + extraOffset`) and `liftStyle` (`translateY: -height`) are `useAnimatedStyle`s.
   - `KeyboardScrollContext` + `useKeyboardScrollTarget()` + `useKeyboardAwareScroll()` — a small
     scroll-view helper that keeps the focused input above the keyboard on Android via
     `scrollResponderScrollNativeHandleToKeyboard` (re-scrolled on `keyboardDidShow`). No native module.
2. **`components/ui/Screen.tsx`** — Uses `Animated.ScrollView`; Android gets the animated keyboard
   `paddingStyle` (base 40) on the content, iOS uses `automaticallyAdjustKeyboardInsets`. Keeps
   `keyboardShouldPersistTaps="handled"`; wraps children in `KeyboardScrollContext.Provider`.
3. **`components/ui/primitives.tsx`** — `TextField` now forwards focus to the enclosing screen's
   `setFocusedInput(findNodeHandle(input))` (Android only) so the focused field auto-scrolls into view.
4. **`app/(drawer)/ai-chat.tsx`** — Removed `KeyboardAvoidingView`; the chat container is now an
   `Animated.View` with the smooth keyboard `paddingStyle` so the input bar + send button glide up
   directly above the keyboard.
5. **`app/login.tsx`** & **`app/register.tsx`** — Removed `KeyboardAvoidingView`; `Animated.ScrollView`
   with the animated `paddingStyle` (Android) + `automaticallyAdjustKeyboardInsets` (iOS) + the
   keyboard-scroll context, so every focused `TextField` stays visible.
6. **`app/(drawer)/upload.tsx`** — Covered automatically: it renders `TextField`s inside `<Screen />`,
   so the title, description area and Upload button lift above the keyboard and auto-scroll on focus.
   No screen-specific code needed.
7. **`app/(drawer)/analytics.tsx`** — Renders inside `<Screen />`; the analyze button is covered by the
   shared animated padding. (No `TextInput` on this screen, so there is no overlap to fix.)

Notes: `Animated.ScrollView`'s ref is typed via `ComponentRef<typeof Animated.ScrollView>`.
`npx tsc --noEmit` → exit 0.
- Next: R2-Step 3 — profile image upload & avatar rendering.

---

## R2-Step 3 — Profile Image Upload & Avatar Rendering
**Status:** [x] Done

Dependency: ran `npx expo install expo-image-picker` inside `mobile_app/` → **`expo-image-picker@~17.0.11`**
(SDK-54 matched). No `app.json` config plugin needed for **Expo Go** (Expo Go bundles the photo-library
permissions); a production/dev build would need the plugin with `NSPhotoLibraryUsageDescription`.

Files changed (all under `mobile_app/`):

1. **`services/api.ts`**
   - Added `resolveAssetUrl(path?)` — prefixes relative paths (e.g. `/uploads/...`) with the server origin
     (`API_URL` with `/api/v1` stripped) and returns full `http(s)://` URLs unchanged.
   - Added `UploadableFile` type and `documentsApi.uploadProfileImage(file)` → `POST /documents/profile-image`
     with `FormData` under the Multer field **`image`** (`{ uri, name, type }`); returns the updated `ApiUser`.
2. **`app/(drawer)/profile.tsx`** — Shows the real avatar `<Image source={{ uri: resolveAssetUrl(user.avatar) }}>`
   (falls back to the name initial when empty) with a camera `Pressable` badge. `pickAvatar()` requests media
   library permission, launches the gallery with `mediaTypes: ['images']`, `allowsEditing: true`,
   `aspect: [1, 1]`, `quality: 0.8`, uploads via `uploadProfileImage`, calls `refreshUser()` and fires a success
   haptic (`Haptics.NotificationFeedbackType.Success`). Shows a spinner while uploading.
3. **`app/(drawer)/_layout.tsx`** — The drawer footer avatar now renders the uploaded `<Image>` when
   `resolveAssetUrl(user.avatar)` exists, else the initial. Added `avatarImage` style + `overflow: 'hidden'`.

Notes: server stores `avatar` as `/uploads/<filename>` (`server/utils/filePaths.js#normalizeStoredUploadPath`)
and serves `/uploads` via `express.static` (`server/app.js`), so `resolveAssetUrl` builds the correct URL.
`npx tsc --noEmit` → exit 0.
- Next: R2-Step 4 — full dark mode support.

---

## R2-Step 4 — Full Dark Mode Support
**Status:** [x] Done

Persisted `'light' | 'dark'` mode + dynamic palettes consumed via `useTheme()` so switching
updates the entire app immediately. No new native deps (reuses `expo-secure-store`).

Files changed (all under `mobile_app/`; `client/` untouched):

1. **`constants/theme.ts`** — Added `Palette` interface, `LightPalette` (the existing web tokens)
   and `DarkPalette` (deep-slate: bg `#0b1220`, cards `#111827`/`#1e293b`, border `#334155`,
   text `#f8fafc`, muted `#94a3b8`, primary `#3b82f6`, accent `#f97316`). Removed the now-unused
   static `AppPalette` alias (no component imports it anymore) and the unused `Colors`/`Fonts`.
2. **`context/ThemeContext.tsx` (NEW)** — `ThemeProvider` + `useTheme()` exposing
   `{ mode, colors, isDark, loading, toggleTheme, setMode }`. Mode persists across restarts via
   SecureStore key `industrial_ai_theme` on native / `localStorage` on web (mirrors `tokenStore`);
   initial default follows the system color scheme.
3. **`app/_layout.tsx`** — Wrapped the tree in `<ThemeProvider>` (outside `AuthProvider`). The
   loading spinner + Stack `contentStyle` use `colors`, and `<StatusBar style={isDark ? 'light' : 'dark'} />`
   is now dynamic.
4. **`components/ui/Screen.tsx`**, **`components/ui/primitives.tsx`**, **`components/ServerWakeBanner.tsx`** —
   Migrated to `useTheme()`; every `StyleSheet.create` became a `createStyles(colors[, isDark])`
   factory memoized per component. The wake banner swaps to a dark-orange tone in dark mode.
5. **`app/login.tsx`**, **`app/register.tsx`** — Same migration; error boxes use dark-friendly reds in dark mode.
6. **`app/(drawer)/_layout.tsx`** — Drawer/header styles come from `colors`; added a **Sun/Moon quick
   toggle** (`themeToggle` Pressable with haptic `selectionAsync`) in the drawer footer.
7. **`app/(drawer)/settings.tsx`** — Added an **Appearance → Dark Mode `Switch`** (haptic on toggle)
   bound to `isDark`/`toggleTheme`.
8. **`app/(drawer)/{index,documents,upload,ai-chat,analytics,notifications,users,profile}.tsx`** —
   All migrated to `useTheme()`; hardcoded greys/blues (`rgba(27,77,140,0.1)`, `#e2e8f0`, `#334155`, ...)
   replaced with palette tokens so they adapt to the active theme.

- Next: R2-Step 5 — run `tsc` + `expo lint`.

---

## R2-Step 5 — Verify
**Status:** [x] Done

- `npx tsc --noEmit` → **exit 0 (no type errors)**.
- `npx expo lint` → **exit 0 (no lint errors)**.
- **`npx expo start -c` is recommended**: `expo-image-picker` (R2-Step 3) is a newly added native
  module — restart the dev server with `-c` (clear Metro cache) so it is picked up in Expo Go.
  Dark mode itself needs no restart (JS-only change).

---

## R2-Step 6 — Fix Android Expo Go Reanimated useAnimatedStyle Object Freeze Crash
**Status:** [x] Done

**Root cause:** Passing a `useAnimatedStyle` result into `<Animated.ScrollView>`'s `contentContainerStyle` causes React Native / Reanimated view descriptor cleanup to attempt assigning `current = undefined` on a frozen style descriptor inside `react-native-reanimated/src/hook/useAnimatedStyle.ts`.

**Fix applied:**
1. **`hooks/use-animated-keyboard-height.ts`** — Added `keyboardSpacerStyle = useAnimatedStyle(() => ({ height: Platform.OS === 'android' ? height.value : 0 }))`. Preserved existing `paddingStyle` and `liftStyle`.
2. **`components/ui/Screen.tsx`** — Kept `<Animated.ScrollView>`'s `contentContainerStyle={styles.content}` completely static, and rendered a Reanimated `<Animated.View style={keyboardSpacerStyle} />` as the last child inside the `<Animated.ScrollView>`.
3. **`app/login.tsx`** & **`app/register.tsx`** — Kept `contentContainerStyle={styles.content}` static and rendered `<Animated.View style={keyboardSpacerStyle} />` as the last child inside `<Animated.ScrollView>`.
4. Audited `ai-chat.tsx`, `upload.tsx`, and `analytics.tsx` — confirmed full compliance with Reanimated rules without disabling any features.

Verification: `npx tsc --noEmit` inside `mobile_app/` passed with 0 errors.

---

## R3-Issue 1 — Unhandled Rejection on Validation Errors
**Status:** [x] Done

**Root cause:** `server/validators/auth.js#validate` is an `async` Express middleware that did
`throw new BadRequestError(...)` on invalid input. Express 4 does not catch rejected promises from
async middleware, so any bad login/register body surfaced as an `UNHANDLED REJECTION` (and could crash Node).

**Fix:**
1. **`server/validators/auth.js`** — Wrapped the whole middleware body in `try/catch`. On invalid input it now
   **returns immediately** with `res.status(400).json({ success: false, message: firstErrorMessage, errors })`
   (message = first express-validator message; `errors` = `[{ field: msg }]` array). Unexpected throw → `next(err)`.
   Removed the now-unused `BadRequestError` import.
2. **`mobile_app/app/login.tsx`** & **`mobile_app/app/register.tsx`** — Verified: both already submit
   `email.trim()` (trailing keyboard spaces are stripped before the request), so false invalid-email errors
   can no longer occur. No change needed.

---

## R3-Issue 2 — Documents Openable
**Status:** [x] Done

**Backend verified (no server change needed):**
- `server/models/Document.js` stores `filePath` (required string).
- `server/services/documentService.js#uploadDocument` persists `filePath: '/uploads/<file.filename>'`.
- `GET /api/v1/documents` returns these documents (nested envelope), so each doc carries `filePath`.
- `server/app.js` serves them statically: `app.use('/uploads', express.static(path.join(__dirname, config.uploadPath)))`.
- `mobile_app/services/api.ts` already types `filePath?: string` on `ApiDocument` and `resolveAssetUrl(path)`
  prefixes the server origin (`API_URL` minus `/api/v1`), so `resolveAssetUrl(doc.filePath)` is the correct URL.

**Mobile changes:**
1. **`mobile_app/app/(drawer)/documents.tsx`** — Card header is now tappable (`Pressable` → `openDocument`) plus a
   dedicated **"Open" icon button** (`open-outline`). `openDocument` resolves the URL via `resolveAssetUrl(doc.filePath)`
   and (a) `Alert`s if the URL is missing, (b) `Alert`s if `Linking.canOpenURL` is false, (c) `Linking.openURL(url)`
   inside a try/catch that `Alert`s on failure. Delete button preserved.
2. **`mobile_app/app/(drawer)/index.tsx`** — Each "Recent Documents" row is now a `Pressable` calling the same
   `openDocument` helper, with an `open-outline` affordance and a pressed state. Pull-to-refresh/`useFocusEffect` preserved.

---

## R3-Issue 3 — Compact 3-Character Document Selector Bubbles
**Status:** [x] Done

**`mobile_app/app/(drawer)/ai-chat.tsx`:**
- Replaced the horizontal `FlatList` with a horizontal `ScrollView` (`showsHorizontalScrollIndicator={false}`,
  `contentContainerStyle={styles.chipRow}` with `alignItems: 'center'`).
- Unselected bubbles are compact rounded pills showing **only** `(item.title || 'Doc').trim().slice(0, 3)`
  (fixed `height: 38`, `borderRadius: 19`, `minWidth: 44` → never distorts into stretched ovals).
- Tapping a bubble calls `selectDocument()` which runs `LayoutAnimation.configureNext(...)` and sets the active id;
  the active bubble **expands to the full title** (with a `document-text` icon) and is highlighted with the
  active theme color (`colors.primary`). Enabled `UIManager.setLayoutAnimationEnabledExperimental(true)` on Android.
- Dark Mode colors, Reanimated keyboard `paddingStyle`, `ServerWakeBanner` and `useFocusEffect` refresh all preserved.

---

## R3-Issue 4 — Resilient AI `503` "High Demand"
**Status:** [x] Done

Shared retry strategy (both providers): on HTTP **503/429** or messages containing "high demand"/"overloaded"/
"service unavailable"/"rate limit"/"temporarily unavailable", retry up to **2 times with backoff 1500ms → 3000ms**;
if the primary model still fails, **fall back to an alternate lighter model** on the same provider; final failures are
reported as a clean **HTTP 503** JSON (`{ success: false, message: 'AI service is currently busy. Please try again in a moment.' }`).

**Server:**
1. **`server/utils/errors.js`** — Added `ServiceUnavailableError` (status **503**); exported from `server/utils/index.js`.
2. **`server/controllers/aiController.js`** — Added `isRetryableAiError()`, `generateWithRetry(model, prompt)` and
   `generateContentWithFallback(prompt)` (primary `gemini-flash-latest` → fallback `gemini-1.5-flash`). `chatWithAI`
   now calls the fallback helper; its catch returns `res.status(503).json({ success:false, message:'AI service is currently busy. Please try again in a moment.' })` for transient errors, else `next(error)`. No more top-level single `model`.
3. **`server/services/analyticsService.js`** — Same `isRetryableAiError()` + `createCompletionWithRetry()` wrapping
   `groq.chat.completions.create` (primary `config.groq.model` → fallback `llama-3.1-8b-instant`).
   `analyzeDocument`'s catch now throws `ServiceUnavailableError('AI service is currently busy. Please try again in a moment.')`
   for transient errors (→ `errorHandler` emits 503 via the route's `next(err)`).

**Mobile:**
4. **`mobile_app/app/(drawer)/ai-chat.tsx`** — On `ApiError` 503, the assistant bubble shows the clean busy message and
   **the typed prompt is restored** to the input so the user can retry without retyping.
5. **`mobile_app/app/(drawer)/analytics.tsx`** — On `ApiError` 503, the error box shows the clean busy message; the
   selected PDF is retained so the user can retry.

---

## R3 Verification
**Status:** [x] Done

- `npx tsc --noEmit` in `mobile_app/` → **exit 0 (0 errors)**.
- IDE diagnostics on every modified backend file (`server/validators/auth.js`, `server/controllers/aiController.js`,
  `server/services/analyticsService.js`, `server/utils/errors.js`, `server/utils/index.js`) → **0 errors**.
- IDE diagnostics on modified mobile files (`app/(drawer)/{ai-chat,documents,index,analytics}.tsx`) → **0 errors**.

**Exact files modified in Round 3:**
- `server/validators/auth.js`
- `server/utils/errors.js`
- `server/utils/index.js`
- `server/controllers/aiController.js`
- `server/services/analyticsService.js`
- `mobile_app/app/(drawer)/documents.tsx`
- `mobile_app/app/(drawer)/index.tsx`
- `mobile_app/app/(drawer)/ai-chat.tsx`
- `mobile_app/app/(drawer)/analytics.tsx`
- `mobile_app/PROGRESS.md`

**(verified, unchanged):** `mobile_app/services/api.ts` already exposes `filePath` on `ApiDocument` + `resolveAssetUrl`;
`mobile_app/app/login.tsx` + `app/register.tsx` already `.trim()` the email. `client/` untouched.

**Deploy note:** Round 3 backend fixes (validator 400 handling, AI retry/fallback + 503 responses) require a
redeploy of `server/` to Render to take effect on the live API.

---

## Round 4 — Multi-Tenant Company Auth (Part 1: Backend ONLY)

Scope: backend only, inside `server/` (plus this file). `client/` and all other `mobile_app/` code untouched.
Must NOT break the `gemini-3.5-flash-lite` retry/fallback, static `/uploads` serving, or existing error handling.

- [x] **R4-Step 1** — DB models + live RBAC middleware. Checkpoint here.
- [x] **R4-Step 2** — Auth/Company/Rate-limit/Permissions/Notifications/Users APIs.

---

## R4-Step 1 — Database Models & Live RBAC Middleware
**Status:** [x] Done

Files created (`server/`):
- **`server/models/Company.js`** (NEW, collection `companies`) — `name` (String, required, unique, trim),
  `normalizedName` (String, unique, lowercase, index) derived via a `pre('validate')` hook from `name` when
  absent, `inviteCode` (String, required, unique, uppercase), `createdBy` (ObjectId ref `User`), timestamps.
- **`server/repositories/CompanyRepository.js`** (NEW) — `findByInviteCode(code)` (trim + uppercase) and
  `findByNormalizedName(name)` (trim + lowercase), extending `BaseRepository`. Registered in `repositories/index.js`.

Files modified (`server/`):
1. **`server/models/User.js`** — added `company` (`ObjectId` ref `Company`, default `null`, index),
   `role` enum changed to `['CEO','CFO','MANAGER','EMPLOYEE']` (default `'EMPLOYEE'`),
   `approvalStatus` enum `['APPROVED','PENDING','REJECTED','KICKED','NONE']` (default `'NONE'`),
   `statusMessage` / `statusUpdatedBy` (String, default `''`), and `joinAttemptHistory`
   (`[{ company: ObjectId ref Company, attemptedAt: Date }]`). Dropped the now-unused `USER_ROLES` import.
2. **`server/models/Document.js`** — added `company` (`ObjectId` ref `Company`, required, index).
3. **`server/utils/filePaths.js#sanitizeUserForResponse`** — now strips `joinAttemptHistory` (and still never
   exposes `password`/tokens) and normalizes `company` into a minimal `{ _id, name? , inviteCode? }` shape:
   `inviteCode` is **only** included when `approvalStatus === 'APPROVED'`. `role`, `approvalStatus`,
   `statusMessage`, `statusUpdatedBy` flow through as-is.
4. **`server/middlewares/auth.js`** — `protect` still loads the **freshest** `User` from MongoDB by
   `decoded.id` on every request (so kicks/role changes apply immediately, never trusting stale JWT claims)
   and normalizes a missing `company` to `null`. Added and exported:
   - `requireApproved` → `403 { success:false, code: req.user.approvalStatus, message: req.user.statusMessage || 'Account is not approved for company access.' }` unless `approvalStatus === 'APPROVED'` **and** `company` is set.
   - `requireRoles(...allowedRoles)` → `403 { success:false, message }` when `!allowedRoles.includes(req.user.role)` (runs after `requireApproved`).
5. **`server/utils/errors.js` + `server/utils/index.js`** — added `TooManyRequestsError` (HTTP `429`, carries a
   `code`, e.g. `JOIN_LIMIT_EXCEEDED`).
6. **`server/middlewares/index.js`** — re-exports `requireApproved` and `requireRoles`.

Verification: `node --check` on all 10 created/modified files → **all OK (exit 0)**.
Legacy `authorize` / `isAdmin` / `isManagerOrAdmin` helpers left in place (unused by any route; no runtime impact).
No changes to `server/app.js`, `/uploads` static serving, or the AI retry/fallback paths.

---

## R4-Step 2 — Auth, Company, Rate-limit, Permissions, Notifications & Users APIs
**Status:** [x] Done

New files (`server/`):
- **Services:** `services/companyService.js`, `services/userService.js`, `services/notificationService.js`
  (registered in `services/index.js`).
- **Controllers:** `controllers/companyController.js`, `controllers/notificationController.js`,
  `controllers/userController.js` (registered in `controllers/index.js`).
- **Routes:** `routes/companies.js`, `routes/notifications.js`, `routes/users.js` (mounted in `routes/index.js`).

Key behaviours:
1. **Anti-spam join limit (`companyService`)** — `countRecentJoinAttempts(user, companyId)` counts
   `joinAttemptHistory` entries for that company in the trailing 24h. `assertJoinRateLimit` throws
   `TooManyRequestsError('…', 'JOIN_LIMIT_EXCEEDED')` at **>= 3**. Every join **appends** to the history and
   cancellation **never** deletes it.
2. **Register modes (`authService.register` + `validators/auth.js`)** — `mode:'create'` + `companyName` creates a
   `Company` (unique `IAI-XXXXXX` code; `409` on duplicate name) and a `CEO`/`APPROVED` user (sets
   `company.createdBy`); `mode:'join'` + `inviteCode` finds the company (`404` "Invalid company invite code") and
   creates an `EMPLOYEE`/`PENDING` user with the first `joinAttemptHistory` entry. No mode → a company-less
   `EMPLOYEE`/`NONE` user (backward-compatible legacy signup). Token field stays `accessToken`; JWT stays `{ id }`.
3. **Company switch/create routes** — authenticated for ANY status; `cancel-request`, `join-by-code`, `create`
   (see contract below).
4. **Company isolation + feature permissions** — every `/documents`, `/ai`, `/analytics` query is scoped to
   `req.user.company`; route-level guards applied (see contract).
5. **Notifications + Users/Role-caps/Kick** — see contract below.

Modified files (`server/`): `services/authService.js` (register modes; `getCurrentUser`/`updateProfile` now
populate `company`), `repositories/UserRepository.js` (`findByEmail` populates `company`; new `findByIdWithCompany`),
`services/documentService.js` (upload stores `company`; list/get/delete scoped by `companyId`),
`repositories/DocumentRepository.js` (`findByCompany`), `controllers/documentController.js`,
`services/analyticsService.js` (`getMetrics(companyId)` — users/documents/logins all scoped via `$lookup`),
`controllers/analyticsController.js`, `controllers/aiController.js` (`Document.findOne({ _id, company })`),
`routes/documents.js`, `routes/ai.js`, `routes/analytics.js`, `validators/auth.js`.

Not broken: `gemini-3.5-flash-lite` retry/fallback (`generateContentWithFallback`) and the Groq
`createCompletionWithRetry` fallback are untouched; `/uploads` static serving and the shared `errorHandler` are
untouched. The legacy `authorize`/`isAdmin`/`isManagerOrAdmin` helpers remain (unused by any route).

Verification:
- `node --check` on all 24 created/modified `server/` files → **OK (0 failures)**.
- Runtime import smoke test: `import('./app.js')` → **APP IMPORT OK** (whole module graph resolves; no
  syntax/import errors).
- Recursive router dump of `routes/index.js` confirms all new routes are mounted, and `app.js` mounts
  `apiRouter` at **`/api/v1`** → `/api/v1/companies`, `/api/v1/notifications`, `/api/v1/users` are live.

---

## PART 1 BACKEND API CONTRACT (for Part 2 mobile UI)

Base: `/api/v1` · Auth: `Authorization: Bearer <accessToken>` (+ `x-platform: mobile`).
**All success responses are wrapped as `{ success: true, data: <payload> }`** (payload shapes below).
All errors are `{ success: false, message, ... }` (guards add a `code`, see below).

### User object (sanitized — returned by auth/company/notification/user endpoints)
```jsonc
{
  "_id": "…", "name": "…", "email": "…", "role": "CEO|CFO|MANAGER|EMPLOYEE",
  "approvalStatus": "APPROVED|PENDING|REJECTED|KICKED|NONE",
  "statusMessage": "…", "statusUpdatedBy": "CFO (Jane Doe)",   // "" when unset
  "company": { "_id": "…", "name": "…", "inviteCode": "IAI-7KQ2M9" }, // inviteCode ONLY when approvalStatus === "APPROVED"
          // or { "_id": "…" } when company exists but is not populated, or null
  "avatar": "/uploads/x.png", "department": null, "provider": "local",
  "isEmailVerified": false, "createdAt": "…", "updatedAt": "…"
}
```
Never exposed: `password`, `joinAttemptHistory`, tokens.

### Guards (middleware behaviour)
- `requireApproved` → **403** `{ success:false, code: <approvalStatus>, message: statusMessage || 'Account is not approved for company access.' }`
  unless `approvalStatus === 'APPROVED'` **and** `company` is set.
- `requireRoles(...roles)` → **403** `{ success:false, message }` when the live role is not allowed.
- Roles/status are re-read from MongoDB on **every** request (kicks & role changes take effect instantly).

### AUTH
| Method & path | Body | Data payload |
| --- | --- | --- |
| `POST /auth/register` | `{ name, email, password, mode?: 'create'\|'join', companyName?, inviteCode? }` | `{ user, accessToken }` |
| `POST /auth/login` | `{ email, password }` | `{ user, accessToken }` |
| `GET /auth/me` | — | `user` (works for **every** approvalStatus) |
| `PUT /auth/me` | `{ name?, email?, department? }` | `user` |
| `POST /auth/logout` | — | `{ message }` (works for **every** approvalStatus) |

Register errors: `409` email exists / company name exists · `404` `'Invalid company invite code'` · `400` validation.

### COMPANIES (authenticated; for `PENDING`/`REJECTED`/`KICKED`/`NONE` users; `protect` only, no approval required)
| Method & path | Body | Data payload | Errors |
| --- | --- | --- | --- |
| `POST /companies/cancel-request` | — | `user` (`company:null`, `approvalStatus:'NONE'`, `statusMessage/statusUpdatedBy:''`; history kept) | — |
| `POST /companies/join-by-code` | `{ inviteCode }` | `user` (`company` set, `role:'EMPLOYEE'`, `approvalStatus:'PENDING'`) | `404` invalid code · `429` `{ success:false, code:'JOIN_LIMIT_EXCEEDED', message:'Maximum 3 join requests per company in 24 hours reached. Please try again tomorrow.' }` |
| `POST /companies/create` | `{ companyName }` | `user` (`role:'CEO'`, `approvalStatus:'APPROVED'`, `company`) | `409` duplicate name |

### DOCUMENTS (all scoped to `req.user.company`)
| Method & path | Guard | Notes |
| --- | --- | --- |
| `GET /documents` | `requireApproved` | `{ data: Document[], pagination:{page,limit,total,pages} }` (still doubly-nested: `data.data`) |
| `GET /documents/:id` | `requireApproved` | document |
| `POST /documents/upload` | `requireRoles('CEO','CFO','MANAGER')` | Multer field **`file`** + `title`,`description` |
| `DELETE /documents/:id` | `requireRoles('CEO','CFO','MANAGER')` | `{ message, data }` |
| `POST /documents/profile-image` | auth only | Multer field **`image`** → `user` |

### AI & ANALYTICS (scoped to `req.user.company`)
| Method & path | Guard | Data payload |
| --- | --- | --- |
| `POST /ai/chat` | `requireApproved` | `{ text }` (document must belong to the caller's company, else `404`) |
| `GET /analytics/metrics` | `requireApproved` | `{ totalLogins, activeUsers, totalDocuments, uploadsToday, viewsThisWeek }` (company-scoped) |
| `POST /analytics/analyze-document` | `requireRoles('CEO','CFO')` | `{ summary, pieChartData[], growthAndDegradationData[] }` (Multer field **`document`**, PDF) |

### NOTIFICATIONS
| Method & path | Guard | Data payload |
| --- | --- | --- |
| `GET /notifications` | `requireApproved` | **CEO/CFO/MANAGER:** `{ pendingRequests: [{ _id, name, email, avatar, createdAt }], items: [] }` (same-company `PENDING` users) · **EMPLOYEE:** `{ pendingRequests: [], items: [] }` |
| `PATCH /notifications/requests/:userId` | `requireRoles('CEO','CFO','MANAGER')` | Body `{ action:'approve'\|'reject', message? }` → `user`. `approve` ⇒ `APPROVED`+`EMPLOYEE`+`statusMessage:''`; `reject` ⇒ `REJECTED`+`statusMessage:(message\|\|'Your join request was declined.').trim()`+`statusUpdatedBy:'<role> (<name>)'`. `404` if target not same-company `PENDING` |

### USERS
| Method & path | Guard | Data payload / errors |
| --- | --- | --- |
| `GET /users` | `requireApproved` | `{ company: { _id, name, inviteCode }, users: [user…] }` — only `APPROVED` members, sorted CEO→CFO→MANAGER→EMPLOYEE |
| `PATCH /users/:userId/role` | `requireRoles('CEO','CFO')` | Body `{ role:'CFO'\|'MANAGER'\|'EMPLOYEE' }` → `user`. Target must be same-company, `APPROVED`, not self, not CEO. CFO may only assign MANAGER/EMPLOYEE and cannot touch a CEO/CFO. Caps: **1 CFO** (`409`), **2 MANAGERs** (`409`). A second CEO is never assignable. |
| `POST /users/:userId/kick` | `requireRoles('CEO','CFO')` | Body `{ message }` (trimmed, min 3 → else `400`) → `user` (`approvalStatus:'KICKED'`, `role:'EMPLOYEE'`, `statusMessage:message`, `statusUpdatedBy:'<role> (<name>)'`, `company` kept). CEO may kick CFO/MANAGER/EMPLOYEE; CFO may only kick MANAGER/EMPLOYEE (`403` on CEO) |

### Invite code
Format `IAI-XXXXXX`; alphabet excludes `0/O/1/I` (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`). Unique per company.
`GET /companies` list endpoint intentionally **not** created (companies are private; joined by code only).

**Deploy note:** the whole Round 4 backend must be redeployed to Render for the mobile app to use it.

---

## Round 4 — PART 2 (Mobile UI)

### R4-P2-Step 1 — API Layer, Invite-Code Signup & Non-Approved Gate — [x] Done

**`services/api.ts`**
- `ApiUser` extended: `role: ApiRole`, `approvalStatus: ApiApprovalStatus`, `company?: { _id, name?, inviteCode? } | null`, `statusMessage?`, `statusUpdatedBy?` (new exported `ApiRole`/`ApiApprovalStatus`/`ApiCompanySummary` types).
- `HttpMethod` now includes `PATCH`.
- New endpoint groups (exact backend paths/shapes):
  - `companiesApi.cancelRequest()`, `companiesApi.joinByCode(inviteCode)`, `companiesApi.createCompany(companyName)` → each returns the updated `ApiUser`.
  - `notificationsApi.list()` → `{ pendingRequests: PendingRequest[]; items: unknown[] }`; `notificationsApi.handleRequest(userId, 'approve'|'reject', message?)` → `ApiUser`.
  - `usersApi.list()` → `{ company: { _id, name, inviteCode? } | null; users: ApiUser[] }`; `usersApi.updateRole(userId, role)`, `usersApi.kick(userId, message)` → `ApiUser`.
- `RegisterPayload` extended with `mode?: 'create'|'join'`, `companyName?`, `inviteCode?`.

**`constants/roles.ts`** (new) — shared role helpers: `ROLE_ORDER`, `ROLE_META` (label + color), `roleLabel`/`roleColor`, `canUploadDocuments`, `canViewAnalytics`, `canManageUsers`, `assignableRoles(actor,target)`, `canKickRole(actor,target)` — all mirroring the backend guards.

**`app/register.tsx`** — added a 2-tab toggle (**Join with Code** default / **Create Company**); Join shows an auto-uppercased invite-code field (`IAI-XXXXXX`) + helper text, Create shows a company-name field + helper text. Reanimated keyboard spacer, theme colors and `.trim()` on email preserved; submits `mode:'join'` or `mode:'create'` payloads.

**`app/_layout.tsx`** — root guard now computes `isApproved = isAuthenticated && user?.approvalStatus === 'APPROVED'`; `(drawer)` is only mounted when approved, a new `pending-approval` screen is mounted for any other authenticated state, and `login`/`register` for unauthenticated users.

**`app/pending-approval.tsx`** (new) — theme-aware gate rendering all four non-approved states with a Logout button at the bottom: **PENDING** (Check Status + Cancel & Try Another Company), **REJECTED** (statusMessage/statusUpdatedBy + Try Another Company), **KICKED** (prominent red warning card with the exact kick message + Join Another Company), and **NONE** (inline Join-with-Code / Create-Company forms that surface the `429` 3×/day rate-limit error distinctly). REJECTED/KICKED buttons call `cancelRequest()` → `refreshUser()` to return the user to the NONE forms.

Modified/added files: `services/api.ts`, `constants/roles.ts` (new), `app/register.tsx`, `app/_layout.tsx`, `app/pending-approval.tsx` (new).

### R4-P2-Step 2 — Role-Gated Navigation, Live Notifications & Users Management — [x] Done

**`app/(drawer)/_layout.tsx`** — custom drawer header now shows the user's **company name** + a color-coded role `Badge` (`roleLabel`/`roleColor`), plus a tap-to-share **invite-code pill** (visible to approved members with a code) using RN `Share.share` + `Haptics.selectionAsync()`. Menu is role-gated to mirror backend enforcement: **Upload** hidden for `EMPLOYEE` (`canUploadDocuments` → CEO/CFO/MANAGER), **Analytics** hidden for `EMPLOYEE`/`MANAGER` (`canViewAnalytics` → CEO/CFO). Dashboard, Documents, AI Assistant, Notifications, Users, Settings, Profile remain visible to all approved roles.

**`components/ui/primitives.tsx`** — added a reusable `RestrictedAccess` card (lock icon + title + message) for direct-navigation guards.

**`app/(drawer)/documents.tsx`** — Upload CTA and per-row Delete buttons are hidden when `user.role === 'EMPLOYEE'` (`canUploadDocuments`); `useFocusEffect` auto-refresh preserved.

**`app/(drawer)/upload.tsx`** — early-returns a theme-aware `RestrictedAccess` card ("Only CEOs, CFOs and Managers can upload documents.") for unauthorized roles (placed after all hooks).

**`app/(drawer)/analytics.tsx`** — early-returns a theme-aware `RestrictedAccess` card ("Only CEOs and CFOs can view analytics.") for unauthorized roles.

**`app/(drawer)/notifications.tsx`** — replaced static mock with `notificationsApi.list()` fetched via `useFocusEffect` + pull-to-refresh. CEO/CFO/MANAGER (`canReviewJoinRequests`) see **Pending Join Requests** cards (avatar via `resolveAssetUrl` with initial fallback, name, email, requested date) with **Approve** (haptic `Success`) and **Reject** (transparent `Modal` for an optional reason) → `notificationsApi.handleRequest()`, optimistically removed on success. `EMPLOYEE` sees a clean empty state with zero approval controls.

**`app/(drawer)/users.tsx`** — replaced `MEMBERS` mock with `usersApi.list()` via `useFocusEffect` + pull-to-refresh. Top summary card: Company Name, tap-to-share **Invite Code** pill, and live slot counters `CEO n/1 • CFO n/1 • Managers n/2`. Member cards show avatar (`resolveAssetUrl`), name (with `(You)`), email, and a color-coded role `Badge`. Role-gated controls via `assignableRoles`/`canKickRole`: **CEO** (any card except self) → **Change Role** modal (CFO/MANAGER/EMPLOYEE, surfaces `409` cap errors) + **Kick** modal (required reason ≥3 chars); **CFO** (only MANAGER/EMPLOYEE, never CEO/self) → **Change Role** (MANAGER/EMPLOYEE) + **Kick**; **MANAGER**/**EMPLOYEE** strictly read-only. Roster reloads after each action.

**Verification:** `npx tsc --noEmit` and `npx expo lint` both pass (exit code 0) inside `mobile_app/`.

Modified/added files: `app/(drawer)/_layout.tsx`, `app/(drawer)/documents.tsx`, `app/(drawer)/upload.tsx`, `app/(drawer)/analytics.tsx`, `app/(drawer)/notifications.tsx`, `app/(drawer)/users.tsx`, `components/ui/primitives.tsx`.


---

### R4-P2-Step 3 — Targeted UX & Notification Fixes — [x] Done

1. **Notch Overlap Fix (`mobile_app/app/pending-approval.tsx`)** — Wrapped the `<Screen>` inside `SafeAreaView` (`edges={['top', 'bottom']}`) from `react-native-safe-area-context` so the company invite-code/create forms and status cards stay clear of the status bar/notch and home indicator.
2. **Removed Company Name from Settings (`mobile_app/app/(drawer)/settings.tsx` + `server/services/authService.js`)** — Removed the editable Company Name field from `settings.tsx` (company name is shown in the Drawer menu). Hardened `authService.updateProfile` to whitelist only `['name', 'email', 'department']` so `company` (and role/approval fields) can never be overwritten via `PUT /auth/me`.
3. **12-Hour Document Upload Notifications + 2-Second Top Hover Bar (`server/services/notificationService.js`, `mobile_app/services/api.ts`, `mobile_app/components/ui/TopToastBanner.tsx`, `mobile_app/app/(drawer)/notifications.tsx`, `mobile_app/app/(drawer)/_layout.tsx`, `mobile_app/app/(drawer)/upload.tsx`)**:
   - `GET /api/v1/notifications` now queries `Document` records for `user.company` created in the last 12 hours (`createdAt >= Date.now() - 12h`), sorted newest first with `uploader` name populated, and returns them in `items` for all approved roles (`CEO`, `CFO`, `MANAGER`, `EMPLOYEE`).
   - `notifications.tsx` renders the `Recent Document Uploads` feed (title, document title, uploader, relative time) for all approved roles while preserving the `Pending Join Requests` section above it for reviewer roles.
   - Added `TopToastBanner.tsx` (`TopToastProvider` + `useTopToast`) positioned below `useSafeAreaInsets().top` using Reanimated `withTiming` slide-down/slide-up animations and an exact `2000ms` hover duration. Triggered immediately after upload in `upload.tsx` and via `DocumentNotificationWatcher` polling `notificationsApi.list()` inside `(drawer)/_layout.tsx`.

**Verification:** `npx tsc --noEmit` in `mobile_app/` → exit 0; `node --check` on `server/services/authService.js` and `server/services/notificationService.js` → exit 0; `users.tsx`, `/api/v1/users`, and `client/` untouched.

---

### R4-P2-Step 4 — Login Not Reaching Local Server (Diag & Fix) — [x] Done

**Exact root cause:** `mobile_app/.env` had `EXPO_PUBLIC_API_URL=http://10.94.149.196:5000/api/v1`, a **stale LAN IP** from a previous network. This machine's active **Wi-Fi** IPv4 is now **`10.140.118.196`** (`Get-NetIPAddress` → `InterfaceAlias = Wi-Fi`, DHCP). Because `EXPO_PUBLIC_*` values are **inlined into the JS bundle at Metro bundle time**, the running app kept POSTing `/auth/login` to the dead `10.94.149.196` address — so nothing ever hit the local Express server (`no request logged`) and the button just spun (`no error shown`, since RN `fetch` has no default timeout and a different-subnet address blackholes instead of refusing).

**Evidence (server side is healthy — not the cause):**
- `Get-NetTCPConnection -LocalPort 5000` → LISTEN on `::` (all interfaces); `GET http://127.0.0.1:5000/api/v1/health` → `200 {"success":true,...}`; `GET http://10.140.118.196:5000/api/v1/health` (LAN) → `200`.
- `GET http://10.94.149.196:5000/api/v1/health` (the old `.env` target) → **connection timed out** (dead address) → confirms the request never reaches this laptop.
- `POST /auth/login` invalid → `401` JSON; register (`201`) + login (`200`, `hasToken=true`, `role=EMPLOYEE`, `approvalStatus=NONE`) round-trip succeeded → Express logs and responds correctly, no hang.
- `node --check server/services/authService.js` and `notificationService.js` → exit 0 (the batch's backend edits are clean; no server file changed in this step).

**Also audited (no change needed / hardened):**
- `services/api.ts#request` — confirmed it **always executes `fetch`** (no early return / short-circuit before the network call); `authApi.login` (with `auth:false`) is reached from `login.tsx#onSubmit → AuthContext.signIn`, and every failure path rejects with `ApiError` which `login.tsx` renders in its error box (errors are not swallowed).
- `components/ui/TopToastBanner.tsx` — `TopToastProvider` is mounted **only inside `app/(drawer)/_layout.tsx`**, so it is **not** rendered on the login screen and could not block the Login tap. Hardened anyway: outer wrapper is now `pointerEvents="box-none"` and the floating overlay keeps `pointerEvents="none"`, so the toast can never intercept touches. Its `useAnimatedStyle` is attached to a Reanimated `<Animated.View>` only (never on a `ScrollView` `contentContainerStyle`).
- `DocumentNotificationWatcher` (`app/(drawer)/_layout.tsx`) — confirmed it polls **only when `user.approvalStatus === 'APPROVED'`**, clears its `setInterval` + `AppState` listener on unmount (with a `cancelled` guard) and never blocks navigation/auth transitions.

**Fix:** updated `mobile_app/.env` → `EXPO_PUBLIC_API_URL=http://10.140.118.196:5000/api/v1` (matches the current Wi-Fi IPv4) and hardened the toast wrapper. Changed files: `mobile_app/.env`, `mobile_app/components/ui/TopToastBanner.tsx`.
**Verification:** `npx tsc --noEmit` → exit 0; `npx expo lint` → exit 0 (logs confirm `env: export EXPO_PUBLIC_API_URL`).
**Action required:** restart Metro with a cleared cache so the new `.env` value is re-inlined → `npx expo start -c`.

---

### R4-P2-Step 5 — Company-Scoped Daily Login Counter + Dashboard Timer — [x] Done

Replaced the old (all-time, cross-company) login metric with a **company-scoped daily counter** that starts at 0 for every new company and resets lazily at **00:01:00 IST**. No `node-cron` / in-memory `setInterval` on the server — the reset is applied on the next read/write, so it survives Render free-tier sleeps.

**`server/utils/dailyWindow.js` (new)** — `getDailyLoginWindowKey(now)` shifts `now` to Asia/Kolkata (UTC+5:30), subtracts 1 minute (so the day rolls at exactly 00:01 IST) and returns `YYYY-MM-DD`; `getNextResetTimestamp(now)` returns the ISO instant of the upcoming 00:01 IST boundary.

**`server/models/Company.js`** — added `dailyLoginCount: { type: Number, default: 0 }` and `dailyLoginWindowKey: { type: String, default: '' }`.

**`server/services/authService.js` (`login`)** — only when the user has a `company` **and** `approvalStatus === 'APPROVED'`: if `company.dailyLoginWindowKey !== currentKey` set `dailyLoginCount = 1` + new key, else increment by 1. The old global counter is no longer incremented anywhere.

**`server/services/analyticsService.js` (`getMetrics`)** — dropped the `ActivityLog` all-time aggregate; now loads `Company.findById` and, if `dailyLoginWindowKey !== currentKey`, persists the lazy reset `{ dailyLoginCount: 0, dailyLoginWindowKey: currentKey }`. Returns `dailyLogins`, keeps every legacy key, and adds `nextResetAt` (`totalLogins` now mirrors the company daily count for Dashboard compatibility).

**`mobile_app/services/api.ts`** — `AnalyticsMetrics` gained optional `dailyLogins?: number` and `nextResetAt?: string`.

**`mobile_app/app/(drawer)/index.tsx`** — the login card is now "Daily Logins" showing `metrics.dailyLogins`, with a compact `Resets in Xh YYm ZZs` countdown driven by a 1s `useEffect` interval (cleared on unmount). When the countdown hits `00:00:00` it fires a fresh `load()` for the new window.

**Exact `GET /api/v1/analytics/metrics` response shape** (captured from a live run — fresh company, then after 2 logins):

```json
{
  "success": true,
  "data": {
    "totalLogins": 0,       // mirrors dailyLogins (kept for the Dashboard)
    "dailyLogins": 0,       // company-scoped; 0 for a brand-new company
    "activeUsers": 1,
    "totalDocuments": 0,
    "uploadsToday": 0,
    "viewsThisWeek": 0,
    "nextResetAt": "2026-11-26T18:31:00.000Z"   // = 2026-11-27T00:01:00+05:30 (00:01 IST)
  }
}
```

After two company logins the same call returned `"totalLogins": 2, "dailyLogins": 2` (same `nextResetAt`).

**Verification:** `node --check` on `dailyWindow.js`, `Company.js`, `authService.js`, `analyticsService.js` → all exit 0; `npx tsc --noEmit` in `mobile_app/` → exit 0. Live round-trip against the local server confirmed the counter increments only for approved company members and resets lazily. `client/`, `users.tsx`, `notifications.tsx`, `settings.tsx`, and all RBAC/invite-code/kick logic untouched.

Changed files: `server/utils/dailyWindow.js` (new), `server/models/Company.js`, `server/services/authService.js`, `server/services/analyticsService.js`, `mobile_app/services/api.ts`, `mobile_app/app/(drawer)/index.tsx`.

---

## Round 5 — Delete Account & CEO-only Delete Company

Adds self-service account deletion (any approvalStatus) and CEO-only permanent
company deletion across `server/`, `mobile_app/` and `client/`. No RBAC/invite-code/
daily-login-reset/Dark Mode/Reanimated keyboard spacer/TopToastBanner/AI-chat logic
was touched; no new native libraries (Expo Go / EAS compatible).

### Backend (`server/`)
- **`utils/filePaths.js`** — new `deleteLocalUploadFile(storedPath, uploadsDir)`; best-effort
  `unlink` that never throws (ignores ENOENT/permission errors). Added `fs` import.
- **`DELETE /api/v1/auth/account`** (`services/authService.js#deleteAccount`,
  `controllers/authController.js#deleteAccount`, `routes/auth.js`) — `protect` only (any
  approvalStatus). If `role === 'CEO' && approvalStatus === 'APPROVED' && company` →
  `400 "As CEO, please use Delete Company in Settings to delete your company first."`.
  Otherwise removes the local avatar file, `UserRepository.deleteById`, clears auth cookies and
  returns `200 { success: true, message: 'Account deleted permanently.' }`.
- **`DELETE /api/v1/companies/current`** (`services/companyService.js#deleteCompany`,
  `controllers/companyController.js#deleteCompany`, `routes/companies.js` with
  `requireApproved + requireRoles('CEO')`) — body `{ confirmName, deleteAccounts }`.
  `CompanyRepository.findById(req.user.company)`; `400` on name mismatch. Unlinks every
  `Document` file, then `Document.deleteMany`. Then:
  - `deleteAccounts === true` → unlink member avatars, `User.deleteMany({ company })`, delete
    `Company` → `200 { success: true, deletedAccounts: true }` (cookies cleared).
  - `deleteAccounts === false` → `User.updateMany` others → `{ company: null, role:'EMPLOYEE',
    approvalStatus:'KICKED', statusMessage: 'The company "<name>" was deleted by the CEO.',
    statusUpdatedBy: 'CEO (<name>)' }`; CEO → `{ company: null, role:'EMPLOYEE',
    approvalStatus:'NONE', statusMessage:'', statusUpdatedBy:'' }`; delete `Company` →
    `200 { success: true, deletedAccounts: false, data: { user: <sanitized CEO> } }`.

### Mobile (`mobile_app/`)
- **`services/api.ts`** — `authApi.deleteAccount()` (DELETE `/auth/account`);
  `companiesApi.deleteCompany(confirmName, deleteAccounts)` → `{ deletedAccounts, user? }`.
- **`app/(drawer)/settings.tsx`** — Delete Account button opens a theme-aware `Modal`; for a CEO
  it explains to use Delete Company instead. Non-CEO confirm → `authApi.deleteAccount()` →
  `signOut()` (root `Stack.Protected` guard redirects to `/login`). New CEO-only **Danger Zone**
  card adds a Delete Company modal with a company-name `TextInput` (Confirm disabled until it
  matches) + an unticked-by-default checkbox "Also permanently delete all company accounts
  (including mine)" with helper text → on success `signOut()` (true) or `refreshUser()` → NONE
  gate (false).

### Web (`client/`)
- **`services/api/auth.js`** — `deleteAccount()`; **`services/api/companies.js`** —
  `deleteCompany(confirmName, deleteAccounts)` (axios `delete` with `{ data }`).
- **`pages/Settings/Settings.jsx`** — matching Delete Account modal (with CEO blocking text) and
  CEO-only Danger Zone + Delete Company modal with the same checkbox/helper text; success →
  `logout()` + `navigate('/login')` (true) or `refreshUser()` (false).

### Verification
- `node --check` on all 7 modified `server/` files → exit 0.
- `npx tsc --noEmit` in `mobile_app/` → exit 0 (0 errors).
- `npm run build` in `client/` → exit 0 (`✓ built`).
- **Deploy note:** the new backend endpoints require a Render redeploy to take effect live.

