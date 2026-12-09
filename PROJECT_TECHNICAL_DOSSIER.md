# Technical Dossier — ORBIT LAB (`SangShecan APP`)

> **Important Architectural Note:** Despite containing an Android Gradle/Kotlin shell under `src-tauri/gen/android/`, this is **not** a native Jetpack Compose / Room / Hilt Android app. It is a **Tauri v2 + Rust + React 19 + TypeScript + Material UI v7** hybrid mobile/desktop application whose Android UI runs inside `WryActivity` / `RustWebView`.

---

## 1. Project Overview & Target Domain

- **App Name:** `ORBIT LAB` (`src-tauri/tauri.conf.json`, `src-tauri/gen/android/app/src/main/res/values/strings.xml`, `index.html`)
- **Package / Identifier:**
  - Android `applicationId` & Tauri `identifier`: `ir.smartbeton.sangshecan.sitelab` (`src-tauri/gen/android/app/build.gradle.kts`, `src-tauri/tauri.conf.json`)
  - npm / Cargo package name: `sangshecan-site-lab` (`package.json`, `src-tauri/Cargo.toml`); Rust shared lib: `sangshecan_app_lib` (`libsangshecan_app_lib.so`)
- **Version:** `1.0.0` (`versionName=1.0.0`, `versionCode=1000000` in `src-tauri/gen/android/app/tauri.properties`)
- **Core Purpose:** Mobile field and factory-lab quality control (QC) workbench for ready-mix concrete site specialists (`PROJECT_SITE_EXPERT` / کارشناس آزمایشگاه کارگاه) tracking concrete orders from plant dispatch through site pouring, sampling, laboratory compressive breaks, digital sign-off, and A4/Excel reporting.
- **Covered Concrete Lab Workflows & Roles:**
  - **Currently active in UI:** Local order & dispatched-truck setup (`CreateLocalOrderDialog`), dispatch tool checklist & pre-pour checks (`DispatchEquipmentChecklistCard`, `PrePourChecklistCard`), fresh concrete truck QC & slump/temperature/water/admixture logging (`TruckCheckConsole`), site sampling (`SiteSamplingForm`), next-day specimen custody receipt & 3/7/28-day compressive break testing (`LabTestingConsole`), final site pour report (`SiteFinalReportForm`), touch digital signature capture (`SignaturePadModal`), watermarked photo capture (`WatermarkCameraModal`), A4 print/HTML & `.xlsx` reporting (`ReportExportCenter`), and basic workspace task/letter inbox (`WorkspacePage`).
  - **Not implemented in live UI:** Raw materials testing (sieve/gradation, sand equivalent, aggregate absorption/moisture), mix design calculation/proportioning, batching moisture correction, supervisor assignment management UI (API client methods exist without UI), standalone F05 sample transfer manifest form, F06 structured pouring event timeline, F07 dedicated NCR workflow, F08 post-signature amendment history, and automated multi-user RBAC enforcement.
- **Operating Model:**
  - **Dual Hybrid Mode (`isLocalDemoMode()`):**
    - When `smartbeton_api_base_url` (`localStorage`) and `VITE_API_BASE_URL` are both empty (default in `.env.example`), runs **strictly offline/local** against IndexedDB `sangshecan_local_db` (`demoDb`).
    - When an API base URL is configured, runs **hybrid REST + offline-queue** via Axios (`/api/v1`) backed by a `localStorage` outbox (`smartbeton_site_reports_offline_outbox`) and assignment cache (`smartbeton_cached_site_assignments`).
  - **Phase 1 Repository (`QcRepository`):** Local-first `SqliteQcRepository` / `IndexedDbQcRepository` traceability layer exists on disk, but is **not yet wired** to the UI or sync engine.
  - **User / Plant Scope:** Single active local user profile (`DEFAULT_LOCAL_USER` in `src/features/auth/AuthContext.tsx`) in standalone mobile mode; backend REST contract carries multi-expert/order assignment hooks, though supervisor assignment UI is not implemented.

---

## 2. Tech Stack & Build Configuration

- **Languages & Toolchain Versions:**
  - TypeScript `~5.7.2` (`strict: true`, `target: ES2022`, `moduleResolution: bundler`, `noUnusedLocals: false`) (`tsconfig.json`)
  - Rust Edition `2021` (local toolchain: `rustc 1.99.1`, `cargo 1.99.1`) (`src-tauri/Cargo.toml`)
  - Kotlin `2.2.10` (`JvmTarget.JVM_1_8`, Java compatibility `VERSION_1_8`; local `java -version`: `17.0.2` LTS) (`src-tauri/gen/android/build.gradle.kts`, `src-tauri/gen/android/app/build.gradle.kts`)
- **Android SDK & Gradle Setup:**
  - `minSdk = 24`, `targetSdk = 37`, `compileSdk = 37` (`src-tauri/gen/android/app/build.gradle.kts`)
  - Gradle Kotlin DSL (`*.gradle.kts`) + `settings.gradle` / `tauri.settings.gradle`; **No Gradle Version Catalog (`libs.versions.toml` not implemented)**.
  - AGP `9.3.1`, Gradle wrapper `9.9.2` (`src-tauri/gen/android/gradle/wrapper/gradle-wrapper.properties`), `android.builtInKotlin=false` & `android.newDsl=false` (`src-tauri/gen/android/gradle.properties`).
  - Modules: `:app` + auto-linked `:tauri-android` (`tauri-2.13.0/mobile/android` in `src-tauri/gen/android/tauri.settings.gradle`) + custom `buildSrc` `RustPlugin` creating `abi` product flavors (`universal`, `arm64` / `arm64-v8a`, `arm` / `armeabi-v7a`, `x86`, `x86_64`) (`src-tauri/gen/android/buildSrc/.../RustPlugin.kt`).
  - Bundler: Vite `^6.3.0` (`@vitejs/plugin-react ^4.4.0`), Tauri CLI `^2.5.0` (`package.json`, `vite.config.ts`).
- **UI Stack:**
  - React `^19.1.1` + Material UI v7 (`@mui/material ^7.3.2`, `@mui/system ^7.3.3`) + `@emotion/react ^11.14.0`, `@emotion/styled ^11.14.1`, `@emotion/cache ^11.14.0`.
  - **Not Jetpack Compose / not XML Views:** `src-tauri/gen/android/app/src/main/res/layout/activity_main.xml` is an unused template XML containing `"Hello World!"`; Android Material theme `Theme.Material3.DayNight.NoActionBar` hosts edge-to-edge `MainActivity : TauriActivity()` (`src-tauri/gen/android/app/src/main/java/ir/smartbeton/sangshecan/sitelab/MainActivity.kt`).
  - RTL: `@mui/stylis-plugin-rtl ^7.3.3` + `stylis 4.2.0` (`rtlCache` with `[prefixer, rtlPlugin]`) + `direction: 'rtl'`.
  - **Charting / PDF / Camera / Scanner libraries:** None (`Not implemented`). Reports use CSS `@media print` + `window.print()`, spreadsheets use a custom pure-TS OpenXML ZIP writer, camera uses HTML `<input type="file" capture="environment">` + HTML5 `<canvas>`, signature uses HTML5 `<canvas>` Pointer Events.
- **Architecture & State Management:**
  - Single-package feature-based React SPA + Tauri v2 Rust backend (`src-tauri/src/lib.rs`).
  - State: React Context (`AuthContext`, `TenantThemeContext`), SWR `^2.3.6` (`useMyWorkspaceTasks` only), component `useState`/`useRef`, imperative API/DB facade (`siteReportsApi` / `demoDb`), plus DOM portals (`#app-bottom-nav-slot`, `#orbit-print-root`).
- **DI, Concurrency & Navigation:**
  - DI: React Context Providers (`AuthProvider`, `TenantThemeProvider`, `ThemeProvider`, `LocalizationProvider`, `CacheProvider`). `SqliteQcRepository` accepts an optional `dbLoader` for test injection; `getQcRepository()` is a manual singleton factory (no Hilt/Koin/Dagger).
  - Concurrency: JS `async/await` Promises + `window` `CustomEvent`s (`auth:unauthorized`, `smartbeton_offline_queue_changed`); **no Coroutines, Flow, or RxJava**.
  - Navigation: `react-router-dom ^7.5.0` (`HashRouter`).
- **Persistence & Storage:**
  - Active runtime: IndexedDB (`sangshecan_local_db` in `src/shared/db/demoDb.ts`) + `localStorage` caches/outbox.
  - Phase 1 foundation (unwired): `@tauri-apps/plugin-sql ^2.7.0` + Rust `tauri-plugin-sql` v`2` (`sqlite` feature, DB `sqlite:sangshecan_qc.db`) and IndexedDB `sangshecan_qc_v2`. Android runtime DB/file permissions: `"core:default"`, `"sql:default"` (`src-tauri/capabilities/default.json`).
- **Networking & Auth:**
  - Axios `^1.12.2` REST client targeting `/api/v1` (Vite dev proxy -> `http://localhost:3001` or `localStorage.smartbeton_api_base_url`), Bearer JWT auth (`jwt_access_token`). No Firebase, Supabase, Ktor, GraphQL, or OAuth.
- **All Key Dependencies (Exact):**
  - **NPM (`package.json`):** `react ^19.1.1`, `react-dom ^19.1.1`, `react-router-dom ^7.5.0`, `@mui/material ^7.3.2`, `@mui/system ^7.3.3`, `@mui/x-date-pickers ^8.12.0`, `@mui/stylis-plugin-rtl ^7.3.3`, `stylis 4.2.0`, `@emotion/cache ^11.14.0`, `@emotion/react ^11.14.0`, `@emotion/styled ^11.14.1`, `date-fns-jalali ^4.0.0-0`, `dayjs ^1.11.18`, `@iconify/react ^6.0.2`, `@iconify-icons/ph ^2.0.0`, `@iconify-icons/solar ^1.2.3`, `minimal-shared ^1.1.0`, `sonner ^2.0.7`, `swr ^2.3.6`, `axios ^1.12.2`, `@tauri-apps/api ^2.5.0`, `@tauri-apps/plugin-sql ^2.7.0`; devDeps: `@tauri-apps/cli ^2.5.0`, `vitest ^5.1.2`, `vite ^6.3.0`, `@vitejs/plugin-react ^4.4.0`, `typescript ~5.7.2`.
  - **Rust (`src-tauri/Cargo.toml`):** `tauri 2`, `tauri-plugin-sql 2` (`sqlite`), `serde 1` (`derive`), `serde_json 1`, `tauri-build 2`.
  - **Android Gradle (`src-tauri/gen/android/app/build.gradle.kts`, `tauri.build.gradle.kts`):** `androidx.webkit:webkit:1.14.0`, `androidx.appcompat:appcompat:1.7.1`, `androidx.activity:activity-ktx:1.10.1`, `com.google.android.material:material:1.12.0`, `androidx.lifecycle:lifecycle-process:2.10.0`.
  - **Persian/Calendar:** `date-fns-jalali` + custom `PersianDateFnsJalaliAdapter` (`ShamsiDatePicker`, `ShamsiDateTimePicker`, `ShamsiTimePicker`).
  - **WorkManager / Alarms / Bluetooth / Hardware:** `Not implemented`.

---

## 3. Project & Package Structure

```text
├── index.html                           # RTL fa HTML shell, viewport-fit=cover, ORBIT favicon
├── package.json / tsconfig.json / vite.config.ts
├── public/
│   ├── ORBIT LOGO/                      # 9 SVG brand variants (favicon, dark/light/mono symbol+wordmark)
│   └── font/vazirmatn/                  # 5 local Vazirmatn WOFF2 weights (400..900) + OFL.txt
├── src/
│   ├── main.tsx                         # React 19 StrictMode root mount
│   ├── App.tsx                          # Emotion RTL cache, MUI v7 theme, LocalizationProvider, HashRouter, mobile swipe-down dialog dismiss
│   ├── global.css                       # @font-face Vazirmatn, hidden scrollbars, .page-enter, A4 @media print rules
│   ├── components/
│   │   ├── AppShell.tsx                 # Fixed top ORBIT LAB header, server settings modal, DB reset, fixed bottom nav slot
│   │   ├── ErrorBoundary.tsx            # React error fallback resetting hash route to #/
│   │   └── ui/
│   │       ├── auth/hooks.ts            # Re-exports useAuthContext
│   │       ├── iconify/                 # 616 bundled Phosphor SVG icons (offline icon-sets.ts) + Iconify component
│   │       ├── locales/                 # PersianDateFnsJalaliAdapter wrapping date-fns-jalali
│   │       └── shamsi-date-picker/      # Jalali date/datetime pickers + custom RTL 24h time picker
│   ├── features/
│   │   ├── auth/AuthContext.tsx         # JWT profile loader with offline/default local-user fallback
│   │   ├── rbac/hooks/usePermissions.ts # Permission hook stub (always returns true)
│   │   ├── tenant-panel/                # Dark/light theme context + alert/nav compatibility shims
│   │   ├── workspace/api/               # REST + demoDb facade for tasks & letters
│   │   ├── inbox-ui/                    # SWR task hook, task queue card, task item card, reject dialog
│   │   ├── orders/                      # 32-state order workflow labels, pump types, Persian date/number display formatters
│   │   └── site-reports/
│   │       ├── types.ts                 # Legacy/UI entities (SiteAssignment, TruckCheck, SiteSample, SiteReport, etc.)
│   │       ├── types/domain.ts          # Phase 1 domain model (PourSession, TruckDelivery, SamplingEvent, Specimen, StrengthTest*)
│   │       ├── api/siteReportsApi.ts    # Active API + demoDb + localStorage outbox adapter
│   │       ├── repositories/            # Phase 1 QcRepository, SqliteQcRepository, IndexedDbQcRepository, legacyMigration (unwired in UI)
│   │       ├── utils/                   # offline-queue.ts, qcCalculations.ts, pdfReportBuilder.ts, xlsxExporter.ts
│   │       ├── validation/              # persianNumber.ts (exact decimal parsing & UUID v4 generator)
│   │       ├── views/                   # SiteExpertPanelMobileView.tsx (main 4-tab mobile workbench)
│   │       ├── components/              # Workflow forms/dialogs (OrderDossier, Dispatch, PrePour, TruckCheck, Sampling, LabTesting, FinalReport, Export, Camera, Signature)
│   │       └── __tests__/               # 3 Vitest suites (14 tests total)
│   ├── pages/                           # LoginPage (unmounted), WorkspacePage, SamplingRosterPage
│   ├── lib/utils/persian-utils.ts       # Persian/Arabic/Latin digit conversion & decimal sanitizer
│   └── shared/
│       ├── api/                         # Axios client, ApiError class, error message translator
│       ├── db/demoDb.ts                 # IndexedDB 'sangshecan_local_db' local store + local order generator
│       ├── theme/precision-ui.ts        # Full Precision light/dark palette tokens, button styles, status tones
│       └── components/precision/        # PrecisionStatusPill
└── src-tauri/
    ├── Cargo.toml / tauri.conf.json / build.rs
    ├── capabilities/default.json        # Tauri ACL ('core:default', 'sql:default')
    ├── src/lib.rs & main.rs             # Embedded SQLite Migration v1 & Tauri plugin-sql bootstrap
    └── gen/android/                     # Tauri-generated Android Gradle (9.9.2 / AGP 9.3.1), AndroidManifest.xml, WryActivity wrapper, MainActivity.kt
```

---

## 4. Data Models & Database Schema

### A. SQLite Schema (`src-tauri/src/lib.rs`, DB: `sqlite:sangshecan_qc.db`) — *Currently UNWIRED to UI*
Migration `version: 1` (`create_phase1_traceability_tables`), enforces `PRAGMA foreign_keys = ON;`:

1. **`pour_sessions`**:
   - **PK:** `id TEXT NOT NULL` (UUID v4)
   - **Logical refs:** `project_id TEXT NOT NULL`, `legacy_assignment_id TEXT`, `order_id TEXT`, `order_number TEXT`, `mix_design_id TEXT`, `technician_user_id TEXT NOT NULL`, `spec_profile_id TEXT`
   - **Fields:** `pour_date` (`YYYY-MM-DD`), `pour_date_jalali`, `scheduled_time`, `technician_arrival_at`, `pouring_start_at`, `pouring_end_at`, `placement_location`, `structural_element`, `floor_or_level`, `concrete_grade`, `concrete_type`, numeric-as-text fields (`target_slump_mm`, `slump_min_mm`, `slump_max_mm`, `max_aggregate_size_mm`, `required_volume_m3`, `pump_line_length_meters`), `pump_type`, `delivery_method`, JSON blobs (`spec_snapshot_json`, `checklist_pre_pour_json`, `equipment_checklist_json`), `workflow_status`, `notes`.
   - **Audit/Sync (shared across all 3 core tables):** `created_by_user_id`, `created_by_name`, `created_at`, `updated_by_user_id`, `updated_by_name`, `updated_at`, `sync_state`, `local_version` (INTEGER DEFAULT 1), `server_version` (INTEGER), `idempotency_key` (`TEXT NOT NULL UNIQUE`), `last_sync_attempt_at`, `synced_at`, `last_error`.
2. **`truck_deliveries`**:
   - **PK:** `id TEXT NOT NULL`
   - **FK:** `pour_session_id TEXT NOT NULL REFERENCES pour_sessions(id) ON DELETE RESTRICT`
   - **Indexes:** `idx_truck_deliveries_pour(pour_session_id, sequence_in_pour)`, `idx_truck_deliveries_plate(pour_session_id, plate_number)`
   - **Fields:** `order_id`, `legacy_truck_check_id`, `sequence_in_pour INTEGER`, `plate_number`, `truck_number`, `mixer_identifier`, `driver_name`, `ticket_number`, `ticket_missing_reason`, `batch_plant_id`, `production_batch_id`, `mix_design_id`, `concrete_grade`, `concrete_type`, `cement_type`, `production_date`, `delivered_volume_m3`, `target_slump_mm`, 5 timestamps (`plant_loading_at`, `plant_departure_at`, `site_arrival_at`, `discharge_start_at`, `discharge_end_at`), `discrepancies_json`, `compliance_status`, `rejection_reason`, `notes` + 13 audit/sync columns.
3. **`sampling_events`**:
   - **PK:** `id TEXT NOT NULL`
   - **FKs:** `pour_session_id TEXT NOT NULL REFERENCES pour_sessions(id) ON DELETE RESTRICT`, `truck_delivery_id TEXT NOT NULL REFERENCES truck_deliveries(id) ON DELETE RESTRICT`
   - **Indexes:** `idx_sampling_events_pour(pour_session_id)`, `idx_sampling_events_delivery(truck_delivery_id)`
   - **Fields:** `project_id`, `order_id`, `legacy_sample_id`, `sample_group_code`, `ticket_number_snapshot`, `batch_plant_id`, `mix_design_id`, `concrete_grade_snapshot`, `sampled_at`, `sampling_location`, `structural_element`, `sampling_method`, `technician_user_id`, `weather_condition`, `ambient_temp_c`, `curing_type` (`STANDARD` / `FIELD`), `initial_curing_location`, integer booleans (`placed_on_level_surface`, `protected_under_nylon`, `with_supervision_lab`, `is_pre_addition_witness_sample`, `supervision_lab_error_observed`, `supervision_lab_error_notified_rep`, `needs_manual_verification`), `supervision_lab_error_note`, `verification_note`, `attachment_ids_json`, `notes` + 13 audit/sync columns.
4. **`legacy_migration_log`**:
   - **PK:** `source_key TEXT NOT NULL` (`assignment:{id}`, `truck_check:{id}`, `sample:{id}`)
   - **Fields:** `entity_type`, `target_id`, `needs_manual_verification INTEGER`, `note`, `migrated_at`.

### B. IndexedDB Schemas
1. **Active Runtime DB (`sangshecan_local_db`, `DB_VERSION = 1`, `src/shared/db/demoDb.ts`):**
   - Stores (all `keyPath: 'id'`, zero secondary indexes): `assignments` (`SiteAssignment`), `truckChecks` (`TruckCheck`), `samples` (`SiteSample`), `reports` (`SiteReport`), `tasks` (`WorkTask`), `letters` (`WorkLetter`).
2. **Phase 1 Repository Web Fallback (`sangshecan_qc_v2`, `IDB_VERSION = 1`, `src/features/site-reports/repositories/indexedDbQcRepository.ts`):**
   - Stores (zero secondary indexes): `pour_sessions` (`id`), `truck_deliveries` (`id`), `sampling_events` (`id`), `legacy_migration_log` (`sourceKey`).

### C. Key TypeScript Models, Enums & Units
- **Active UI Types (`src/features/site-reports/types.ts`):**
  - `DigitalSignatureRecord`: `{ signerName, dataUrl (PNG), signedAt, stageLabel? }`
  - `SiteAssignment`: `id`, `orderId`, `orderScheduleId?`, `assignedUserId`, `assignedDate`, `scheduledTime?`, `status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'`, `checklistPrePour: PrePourChecklist`, `orderSummary?: SiteOrderSummary`, `dispatchedTrucks?: DispatchedTruckSummary[]`
  - `TruckCheck`: `id?`, `clientId?`, `siteAssignmentId?`, `orderId`, `plateNumber`, `slumpMm` (`mm`), `temperatureC` (`°C`), `ambientTempC?` (`°C`), `initialSlumpMm?`, `finalSlumpMm?`, `additiveCode?`, `additiveAmountLiters?` (`L`), `waterAddedLiters` (`L`), `isRejected`, `rejectionReason?`, `photos: string[]` (JPEG data URLs), `confirmedSampleGroups?`, `confirmedMoldCount?`, `signature?`, `details?: Record<string, unknown>` (`concreteType`, `additiveLocation`, `clientSuppliedAdditive`, `witnessSampleTakenBeforeAddition`, `waterAddedBy`, `waterLocation`, `operatorFaultNote`)
  - `SiteSample`: `id?`, `clientId?`, `siteAssignmentId?`, `orderId`, `plateNumber`, `sampleCode`, `cubeCount`, `specimenShape?: 'CUBE' | 'CYLINDER'`, `dimensionsMm?: string`, `plannedAgeDays?: number[]`, `custodyStatus?: 'AT_SITE' | 'RECEIVED_AT_LAB' | 'TESTED'`, `collectedAt?`, `ambientTempC?`, `locationName?`, `weatherCondition?`, `photos: string[]`, `signature?`, `breakTests?: SampleBreakTest[]`, `details?`
  - `SampleBreakTest`: `id`, `ageDays`, `breakingLoadKn?` (`kN`), `compressiveStrengthMpa` (`MPa`), `specimenWeightKg?` (`kg`), `passed?`, `testedAt`, `operatorName?`, `machineCode?`, `specimens?: Array<{ index, weightKg?, loadKn?, strengthMpa }>`, `signature?`
  - `SiteReport`: `id?`, `clientId?`, `siteAssignmentId?`, `orderId`, `deliveredVolumeM3` (`m³`), `additivesUsed: Array<{ code, name?, amount, unit }>`, `emptyCylindersCount`, `reportText`, `mediaUrls: Array<{ url, type, timestamp }>`, `signature?`, `details?`
  - `OfflineOutboxItem`: `id`, `clientId`, `type: 'truck-check' | 'sample' | 'report' | 'checklist'`, `endpoint`, `payload`, `createdAt`, `retryCount`, `status: 'PENDING' | 'SYNCING' | 'FAILED'`
- **Phase 1 Domain Types (`src/features/site-reports/types/domain.ts`):** `SyncState` (`LOCAL_DRAFT | PENDING_SYNC | SYNCING | SYNCED | SYNC_FAILED | CONFLICT`), `NumericInputValue` (`{ rawValue, normalizedValue, unit, precision?, isVerified }`), `ProjectSpecificationSnapshot` (`unitSystem: 'SI'`), `StructuralElementType` (`FOUNDATION | COLUMN | BEAM | SLAB | SHEAR_WALL | OTHER`), `PourSession`, `TruckDelivery`, `SamplingEvent`, plus **tableless** TypeScript-only interfaces `Specimen`, `StrengthTestSession`, `StrengthTestResult`, `StrengthTestSummary`.
- **Dates/Times Storage:** Calendar filter dates stored as Gregorian ISO `YYYY-MM-DD` evaluated in `Asia/Tehran`; event timestamps stored as UTC ISO-8601 (`toISOString()`); schedule slots as `"HH:mm"`; UI renders Jalali via `fa-IR-u-ca-persian` / `date-fns-jalali`.
- **Backup / Import / Export:** Full JSON/SQLite backup and import are **Not implemented**. Per-order exports exist as `.xlsx` (`xlsxExporter.ts`) and A4 print/HTML (`pdfReportBuilder.ts`). Settings has a destructive IndexedDB clear (`demoDb.reset()` — does not wipe `localStorage`, `sangshecan_qc_v2`, or SQLite).

---

## 5. Complete Feature Inventory & Screen Map

### Navigation Architecture (`src/App.tsx`, `src/components/AppShell.tsx`, `src/features/site-reports/views/SiteExpertPanelMobileView.tsx`)
- **Router (`HashRouter`):**
  - `/login` -> `<Navigate to="/" replace />` (`LoginPage` is orphaned)
  - `/` & `/site-reports` -> `<ProtectedRoute><SiteExpertPanelMobileView /></ProtectedRoute>`
  - `/workspace` -> `<ProtectedRoute><WorkspacePage /></ProtectedRoute>`
  - `/laboratory/sampling-roster` -> `<ProtectedRoute><SamplingRosterPage /></ProtectedRoute>`
  - `*` -> `<Navigate to="/" replace />`
  - (`ProtectedRoute` only checks `auth.loading` and wraps with `AppShell`; no auth guard.)
- **Global Chrome (`AppShell`):** Fixed top bar (`ORBIT LAB` SVG + role subtitle + links/buttons for `/workspace`, Server Settings modal, Dark/Light toggle; **no Drawer**, **no logout**, **no navigation link to `/laboratory/sampling-roster`**) + fixed bottom slot (`#app-bottom-nav-slot`).
- **Main Mobile Dock / Desktop Tabs (`SiteExpertPanelMobileView`):** `0: سفارش‌ها` -> `1: کارگاه` (with 3-step sub-stepper: ابزار و اعزام -> ثبت بتن‌ریزی -> نمونه‌گیری) -> `2: آزمایشگاه` (sub-tabs: تحویل از پروژه / شکست ۳-۷-۲۸ روزه / روند رشد) -> `3: گزارش` (`SiteFinalReportForm` + `ReportExportCenter`).
- **Swipe Navigation:** Dialog drag-down-to-dismiss (`> 90px` on `xs`, `CANVAS` excluded) in `App.tsx`; horizontal RTL swipe across steps/tabs (`>= 65px` & `>= 1.6x |dy|`) in `SiteExpertPanelMobileView` and lab sub-tabs in `LabTestingConsole`.

### Screen / Component Status Matrix

| Route / Component | Inputs & User Controls | Outputs & Actions | Current Status |
|---|---|---|---|
| `/` `SiteExpertPanelMobileView` | Range filter (`upcoming/today/all/date`), `ShamsiDatePicker`, active order selector, 4 main tabs, 3 site steps | Lists assignments, auto-syncs `offline-queue` on `'online'` event, coordinates all QC forms | **Partially implemented** *(see §8 checklist signature & step bugs)* |
| Tab 0: `OrderDossierCard` + `CreateLocalOrderDialog` | Order card tap -> full details modal; Create modal: customer, grade (`C20..C50`), volume, slump, times, mix design paper specs, truck list, "نمونه آماده" preset | Opens detail dialog, Google Maps URL, `tel:` dialer, deletes local order; `CreateLocalOrderDialog` writes to `demoDb` | **Partially implemented** *(`CreateLocalOrderDialog` is local `demoDb`-only; `maxAggregateSizeMm` bound to `mixPaperNote`)* |
| Tab 1 / Step 0: `DispatchEquipmentChecklistCard` + `PrePourChecklistCard` | Mold +/-3 stepper, 15 dispatch tools + toggle all, collapsible 7-item pre-pour checklist + plasticizer/rep fields | Opens `SignaturePadModal` -> `siteReportsApi.updateChecklist` -> step 1 | **Partially implemented** *(signature lost in stale closure on save; PrePour save button bypasses signature)* |
| Tab 1 / Step 1: `TruckCheckConsole` | Quick-select truck chips, plate, ambient/concrete temp, mold count, initial/final slump, admixtures, 6044 client-additive & water-addition flags, reject switch, `WatermarkCameraModal` | Opens `SignaturePadModal` -> `siteReportsApi.recordTruckCheck` (API + outbox or `demoDb`); history list | **Fully working** *(within local/outbox scope)* |
| Tab 1 / Step 2: `SiteSamplingForm` | Cube/cylinder shape, truck chip, sample code (`SMP-XXXX`), plate, mold count, location, weather, 3 custody checkboxes, 6044 pre-addition & supervision-error flags, photos | Opens `SignaturePadModal` -> `siteReportsApi.recordSample`; includes legacy inline break modal (no signature/auto-MPa) | **Fully working** *(duplicate break modal is legacy UI)* |
| Tab 2: `LabTestingConsole` | Sub-tabs `pickup`/`breaks`/`archive`; pickup confirm button; break modal: operator, jack code, dynamic specimen weight/load (`kN`) -> live `MPa` + notes | Custody transition (`AT_SITE` -> `RECEIVED_AT_LAB`) and 3/7/28-day signed break results (`demoDb.addSampleBreakTest`) | **Partially implemented** *(hardcoded to `demoDb` only; no REST API backend sync)* |
| Tab 3: `SiteFinalReportForm` + `ReportExportCenter` | Delivered volume (`m³`), empty cylinders, additive amount/code, curing checkbox, errors/faults, report text, photos; stage selector (`full/dispatch/pour/sampling/strength`), preview dialog | Opens `SignaturePadModal` -> `siteReportsApi.recordReport`; exports multi-sheet `.xlsx`, `.html`, or triggers `window.print()` A4 | **Fully working** *(Note: `window.print()` relies on WebView support)* |
| Utility Modals: `SignaturePadModal` / `WatermarkCameraModal` | Canvas pointer swipe signature + signer name; Camera (`capture="environment"`) / Gallery file inputs | Returns `DigitalSignatureRecord` PNG `dataUrl`; JPEG `dataUrl` (`maxDim=1400`, q `0.75`) stamped with text/time | **Fully working** *(`WatermarkCameraModal` claims "مکان" but uses no Geolocation API)* |
| `/workspace` (`WorkspacePage` + `inbox-ui`) | Tabs (`tasks` / `letters`), task action buttons (`start/submit/approve/reject`), reject note modal | SWR task polling (45s); task mutations via `workspaceApi` | **Partially implemented** *(no letter compose/read-mark UI, no `demoDb` task/letter seeder)* |
| `/laboratory/sampling-roster` (`SamplingRosterPage`) | Refresh button, Back button | Read-only sample roster via `listSamples` | **Partially implemented** *(no link in main navbar; only linked in Tab 0 empty-state)* |
| `/login` (`LoginPage`) | Email, password, server URL, dev-bypass button | Signs into `POST /auth/login` | **Orphaned / Unused** *(router redirects `/login` to `/`)* |
| `src/features/rbac/hooks/usePermissions.ts` | `canViewPath`, `hasPermission` | Always returns `true` | **Stub** |

---

## 6. Engineering Domain Logic, Standards & Formulas

### Implemented Formulas & Rules (`qcCalculations.ts`, `LabTestingConsole.tsx`, `TruckCheckConsole.tsx`, `persianNumber.ts`)
- **Recommended Sampling Frequency (`calculateSuggestedSampling`):**
  $$\text{groups} = \max\left(1, \left\lceil \frac{V_{\text{order}}}{50} \right\rceil\right), \quad \text{totalMolds} = \text{groups} \times 9$$
  (`moldsPerGroup` defaults to `9` = 3 specimens × 3 break ages `[3, 7, 28]`; fallback `groups = 1` when $V \le 0$.)
- **Truck Volume Balance (`calculateVolumeBalance`):**
  - $\text{diffM3} = \text{round}_2\left(\sum V_{\text{truck}} - V_{\text{order}}\right)$
  - Balanced when `orderVol > 0 && hasTruckVolumes && Math.abs(diffM3) < 0.05` ($\pm 0.05\text{ m}^3$ tolerance).
- **Target Strength Extraction (`parseTargetStrengthMpa`):** Extracts numeric prefix via `/(\d+(?:\.\d+)?)/` from `concreteGrade` (e.g., `C30` -> `30 MPa`) unless explicit `targetStrengthMpa > 0`.
- **Compressive Strength (`computeStrengthMpaFromLoad`):**
  - `CUBE` ($150 \times 150\text{ mm}$): $A = 22500\text{ mm}^2$
  - `CYLINDER` ($150 \times 300\text{ mm}$): $A = \pi \times 75^2 \approx 17671.46\text{ mm}^2$
  - $$f_c\ (\text{MPa}) = \text{round}_2\left(\frac{F_{\text{kN}} \times 1000}{A_{\text{mm}^2}}\right)$$
- **Group Mean & Strength Acceptance (`LabTestingConsole.tsx`):**
  - $\bar{f}_c = \text{round}_2(\frac{1}{n}\sum f_{c,i})$ (multi-specimen arithmetic mean)
  - Acceptance vs `activeTargetMpa` ($f_{\text{target}}$):
    - $\text{age} \ge 28$: pass if $\bar{f}_c \ge 1.00 \times f_{\text{target}}$
    - $\text{age} = 3$: pass if $\bar{f}_c \ge 0.40 \times f_{\text{target}}$ (40%)
    - Other $\text{age} < 28$ (e.g., $7$ days): pass if $\bar{f}_c \ge 0.65 \times f_{\text{target}}$ (65%)
- **Break Schedule Status (`computeBreakSchedule`):** Computes `dueDate = sampledAt + ageDays * 86_400_000` normalized to `Asia/Tehran` midnight -> `'DONE' | 'OVERDUE' | 'DUE_TODAY' | 'UPCOMING'`.
- **Site Check Tolerances (`TruckCheckConsole.tsx`):**
  - Slump warning if `finalSlumpMm < 60 || finalSlumpMm > 180` (`mm`).
  - Concrete temperature helper note displays `10..32 °C` (no validation block).
  - Water added warning triggers when `waterAddedLiters > 0`.
- **Exact Numeric String Validation (`parseNumericInput`):** Converts Persian/Arabic digits and separators (`٫`, `،`, `,` -> `.`), rejects multi-separators / thousands separators (`1,250.50`) / `NaN`, normalizes `-0` / `-0.00`, and stores string decimals (`NumericInputValue.normalizedValue`) without float rounding drift.
- **Encoded Standards:**
  - `ISIRI 6044` (client-added water/additive consent switches & pre-addition witness sample requirement).
  - `ISIRI 3201-1` (`COMPOSITE_3201_1` enum in `domain.ts`; `'ABA / ISIRI 3201-1'` edition `'1402'` in test fixtures).

### Explicitly NOT Implemented Formulas
- Aggregate moisture & absorption water correction ($w/c$ batching compensation).
- Sieve analysis, fineness modulus (FM), sand equivalent (SE).
- Mix design batch calculation (cement/water/aggregate absolute volume).
- Cube-to-cylinder conversion factor (e.g., `0.80` / `0.85`).
- Statistical QC (ACI 318 moving average of 3 tests, standard deviation, CV, within-test specimen range rejection).
- Transit duration / drum revolution / slump-loss rate calculations.

---

## 7. Localization, UX & Platform Features

- **Language & RTL:** Single-language Persian (`fa`) UI (`lang="fa" dir="rtl"`, Emotion `rtlCache` with `@mui/stylis-plugin-rtl` + `stylis`, MUI `faIR` locale, Sonner `dir="rtl"`). Mixed technical labels use English units (`MPa`, `kN`, `mm`, `m³`, `°C`, `W/C`, `ORBIT LAB`).
- **Typography & Digits:** Bundled `Vazirmatn` WOFF2 (`400, 500, 700, 800, 900`). UI inputs/labels display Persian digits (`۰–۹`) via `toPersianNumber` and sanitize Persian/Arabic-Indic numerals back to ASCII via `toEnglishNumber` / `sanitizePersianNumericInput`.
- **Calendar System:** Hybrid split — UI displays Shamsi/Jalali (`date-fns-jalali` via `PersianDateFnsJalaliAdapter` in pickers; `fa-IR-u-ca-persian` in `displayDate`/`displayDateTime`), while storage/API parameters use Gregorian `YYYY-MM-DD` (anchored to `Asia/Tehran` or local noon) and UTC ISO timestamps.
- **Units:** SI throughout (`mm`, `m`, `m³`, `°C`, `L`, `kg`, `kg/m³`, `kN`, `MPa`), plus legacy money helper in `ریال`.
- **Background Work & Notifications:** **Not implemented** (no Android `WorkManager`, `AlarmManager`, local push notifications for 3/7/28-day specimen due alerts, or Tauri notification plugin).
- **Android Manifest Permissions (`src-tauri/gen/android/app/src/main/AndroidManifest.xml`):**
  - Permissions: `INTERNET`, `ACCESS_NETWORK_STATE`, `CAMERA`, `READ_MEDIA_IMAGES`, `READ_EXTERNAL_STORAGE` (`maxSdkVersion="32"`).
  - Optional features (`required="false"`): `android.hardware.camera`, `android.software.leanback`.
  - Cleartext HTTP disabled in `release` (`usesCleartextTraffic="false"`), enabled in `debug` (`"true"`).
  - `FileProvider` configured (`@xml/file_paths` exposing `external-path` & `cache-path`).
- **Hardware / File Integrations:**
  - Camera (`capture="environment"`) + file gallery -> JPEG watermarked canvas (`data:image/jpeg;base64,...`). No GPS (`Geolocation` not called).
  - Digital signature -> PNG canvas (`data:image/png;base64,...`).
  - Excel `.xlsx` generation (uncompressed Store ZIP + IEEE 802.3 CRC-32 + `SUM`/`AVERAGE` Excel formulas) downloaded via `<a download>` `Blob` URL.
  - Print/PDF -> React Portal `#orbit-print-root` + `window.print()` (`@page { size: A4 portrait; margin: 12mm; }`) + `.html` download fallback.
  - External intents: `tel:` links and Google Maps URLs (`<a target="_blank">`). No Bluetooth/barcode/QR scanner/native Kotlin print or share plugins.

---

## 8. Current State, Gaps & Technical Debt

- **Production-Ready Components:** Pure calculation utilities (`qcCalculations.ts`), exact decimal parser (`persianNumber.ts`), custom OOXML `.xlsx` & printable A4 HTML generators (`xlsxExporter.ts`, `pdfReportBuilder.ts`), Jalali date/time pickers, offline Phosphor icon bundle (616 icons), Phase 1 SQLite schema + `SqliteQcRepository` + `migrateLegacyRecordsNonDestructive`, Precision UI design tokens.
- **Critical Functional / Sync Bugs Observed:**
  1. **Dispatch Digital Signature Lost on Save (`DispatchEquipmentChecklistCard.tsx` & `SiteExpertPanelMobileView.tsx`):** `onChange({ ..., signature })` runs right before `await onSaveAndContinue()`; `handleSaveChecklist` reads the stale `checklist` closure lacking `signature`/`departedAt`, persists without signature, and clears the draft ref. Also `handleSaveChecklist` catches errors without rethrowing, causing `setSiteStep(1)` to advance even after failure.
  2. **Lab Breaks & Custody Unusable with Backend Server (`siteReportsApi.ts`):** `createLocalOrder`, `addSampleBreakTest`, and `markSampleCollected` are hardcoded to `demoDb` (IndexedDB) even when `!isLocalDemoMode()`, while `listAssignments` / `listSamples` fetch from HTTP in server mode — breaking persistence and throwing `"نمونه یافت نشد"`.
  3. **Phase 1 SQLite Repository Completely Unwired:** `src-tauri/src/lib.rs` initializes `sangshecan_qc.db`, but `getQcRepository()` is never imported outside unit tests; the live app relies on `demoDb` (`sangshecan_local_db`) + `localStorage`.
  4. **Miswired Input (`CreateLocalOrderDialog.tsx`):** Field labeled for max aggregate size (`mm`) / mix paper note is bound to `mixPaperNote`, leaving `maxAggregateSizeMm` (`'19'`) uneditable.
  5. **Login Unreachable (`App.tsx`):** `/login` redirects to `/`, and `ProtectedRoute` has no auth check, making `LoginPage` (`signIn`) unreachable in production builds.
  6. **`isLocalDemoMode()` vs Vite Proxy Conflict:** `isLocalDemoMode()` returns `!getApiBaseUrl()` (`true` whenever URL is empty), bypassing `/api/v1` proxy even in dev when `VITE_API_BASE_URL` is unset.
  7. **Offline Queue Overwrites `clientId` & Never Retries Smartly (`offline-queue.ts`):** Overwrites entity `clientId` (`tc_` -> `off_`), retries permanent `4xx` errors indefinitely on every `'online'` event, and risks `localStorage` 5 MB `QuotaExceededError` from base64 photos/signatures.
  8. **Schema & Repo Gaps:**
     - `Specimen`, `StrengthTestSession`, `StrengthTestResult`, `StrengthTestSummary` exist in `domain.ts` but have no SQLite tables or repository methods.
     - `conflict_payload_json` exists in `domain.ts` and `IndexedDbQcRepository`, but is missing from SQLite tables in `src-tauri/src/lib.rs`.
     - `SqliteQcRepository.createTruckDelivery` computes `sequence_in_pour` outside a transaction without a `UNIQUE` index on `(pour_session_id, sequence_in_pour)`.
     - `demoDb` generates IDs with `Date.now()`, risking same-millisecond collisions.
- **Stubs & Hardcoded Demo Values:** `usePermissions.ts` (`() => true`), `tenant-nav.ts` / `use-tenant-base-path.ts`, `DEFAULT_LOCAL_USER`, and hardcoded form defaults (`LabTestingConsole` `JACK-01`, `TruckCheckConsole` slump/temp presets). No `TODO`/`FIXME` comments exist in `src/`.
- **Test Coverage (`npm test` / Vitest: 3 files, 14/14 passing; `npm run build` clean):**
  - `phase1Audit.test.ts` (6 tests): **Real SQLite (`node:sqlite` `DatabaseSync` running exact Rust SQL)** verifying FK enforcement, rollback, restart persistence, crash-recovery idempotent migration, exact decimal parsing, UUID v4 fallback (`vi.stubGlobal`), and runtime selector.
  - `qcRepository.test.ts` (3 tests): In-memory `InMemorySqliteDriver` mock verifying multi-visit same-plate tracking and migration.
  - `qcWorkflowAndExport.test.ts` (5 tests): Unit tests for formulas, break schedules, and binary `.xlsx` ZIP output.
  - **Missing Tests:** Zero React component / UI / swipe / Canvas tests; zero E2E tests; zero Android Kotlin unit or Espresso instrumentation tests (`src/test` and `src/androidTest` directories do not exist); real `@tauri-apps/plugin-sql` Android runtime behavior unverified on device.
