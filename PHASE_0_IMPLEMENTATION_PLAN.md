# Phase 0 Implementation Plan — Offline Document Processing & Android Readiness

**Project:** `sangshecan-site-lab` (`A:\SmartBeton\SangShecan APP`)  
**Stack:** React 19 + TypeScript ~5.7.2 + Vite 6 + MUI v7 (RTL) + Tauri v2 (`tauri` 2.13.0 / `@tauri-apps/cli` ^2.5.0)  
**Target Goal:** Prepare the existing Tauri v2 project for Android builds and future offline document-scanning, OCR (PaddleOCR Android SDK), table/chart extraction, and `.xlsx` export—without modifying or breaking existing SmartBeton ORBIT field laboratory workflows.

---

## 0. Current Protection & Git Baseline

- **Git Status (Verified):** The repository is already initialized on branch `main`, tracking `origin/main` (`https://github.com/RuzbehSF/SangShecan_APP.git`), with a clean working tree (`nothing to commit, working tree clean`).
- **Safe Branching Rule for Phase 1+:** Before any code changes in Phase 1, create a dedicated feature branch so `main` remains a clean baseline:
  ```powershell
  git checkout -b feat/phase-1-android-ocr-foundation
  ```
- **Existing Workflows Preserved:** All ORBIT field laboratory routes (`/`, `/site-reports`, `/workspace`, `/laboratory/sampling-roster`, `/login`) in `src/App.tsx`, `src/features/site-reports/`, `src/features/auth/AuthContext.tsx`, and `src/shared/api/client.ts` remain untouched in Phase 0.

---

## 1. Exact Android Environment Requirements & Current Inspection

Inspected on `2026-12-08`:

| Requirement | Current State | Status | Action Needed |
|---|---|---|---|
| **Java JDK** | `JAVA_HOME=C:\Program Files\Android\Android Studio\jbr` (`java 17.0.2 LTS`) | Ready | None |
| **Android SDK (`ANDROID_HOME`)** | `C:\Users\ruzis\AppData\Local\Android\Sdk` | Ready | None |
| **Android SDK Platforms** | `android-35`, `android-36`, `android-37.0` installed | Ready | None |
| **Android Build-Tools** | `35.0.0`, `36.0.0` installed | Ready | None |
| **Android NDK (`NDK_HOME`)** | NDKs `27.0.12077973`, `27.1.12297006`, `28.2.13676358`, `30.0.16248370` exist on disk, **but `NDK_HOME` env var is unset** | **Missing Env Var** | Set `NDK_HOME` to `C:\Users\ruzis\AppData\Local\Android\Sdk\ndk\27.1.12297006` (or `28.2.13676358`) |
| **Gradle** | Not on global `PATH` | OK (Tauri generates Gradle Wrapper `gradlew` during `android init`) | None globally; ensure internet access on first `android build` to download Gradle wrapper dependencies |
| **Rust Android Targets** | `aarch64-linux-android`, `armv7-linux-androideabi`, `i686-linux-android`, `x86_64-linux-android` installed | Ready | None |
| **Tauri Config (`src-tauri/`)** | `src-tauri/Cargo.toml` has `crate-type = ["staticlib", "cdylib", "rlib"]`; `src-tauri/src/lib.rs` has `#[cfg_attr(mobile, tauri::mobile_entry_point)]`; `src-tauri/tauri.conf.json` has `identifier: "ir.smartbeton.sangshecan.sitelab"` | Ready for init | Run `android:init` once `NDK_HOME` is set |
| **Generated Android Project** | `src-tauri/gen/android/` does not exist yet | **Pending Init** | Run `npm run android:init` |

---

## 2. Required Commands for Android Initialization

1. **Set `NDK_HOME` persistently (PowerShell):**
   ```powershell
   [System.Environment]::SetEnvironmentVariable(
     "NDK_HOME",
     "C:\Users\ruzis\AppData\Local\Android\Sdk\ndk\27.1.12297006",
     "User"
   )
   ```
   *(Restart terminal/IDE after setting so `NDK_HOME` is picked up; verify with `echo $env:NDK_HOME`.)*

2. **Initialize Tauri v2 Android project:**
   ```powershell
   npm run android:init
   ```
   *(Generates `src-tauri/gen/android/` with Gradle wrapper, `AndroidManifest.xml`, and `app/build.gradle.kts`.)*

3. **Verify Android Debug Build / Emulator or Device Run:**
   ```powershell
   npm run android:dev
   ```

4. **Verify Android Release APK Build (unsigned/signed):**
   ```powershell
   npm run tauri -- android build --apk --target aarch64
   ```

---

## 3. Proposed Kotlin OCR Plugin Architecture (Tauri v2 Mobile Plugin)

Reference: [Tauri v2 Mobile Plugin Development](https://v2.tauri.app/develop/plugins/develop-mobile/) and [PaddleOCR `deploy/ppocr-android`](https://github.com/PaddlePaddle/PaddleOCR/tree/main/deploy/ppocr-android).

### Structure
Create a local Tauri v2 plugin workspace crate (e.g., `src-tauri/plugins/tauri-plugin-ppocr/`):
- `Cargo.toml` + `src/lib.rs` + `src/mobile.rs` + `src/desktop.rs` (desktop returns an explicit unsupported stub or test mock so `cargo check` / `tauri:dev` on Windows keeps compiling).
- `android/build.gradle.kts` — includes `ppocr-sdk` (or ONNX Runtime Android `com.microsoft.onnxruntime:onnxruntime-android`) and bundles ONNX models in `android/src/main/assets/models/`.
- `android/src/main/java/ir/smartbeton/ppocr/PpocrPlugin.kt`:
  - Annotated with `@TauriPlugin`, extends `app.tauri.plugin.Plugin(activity)`.
  - Exposes `@Command fun recognizeDocument(invoke: Invoke)` and `@Command fun getModelStatus(invoke: Invoke)`.
  - Uses `@InvokeArg` class `RecognizeArgs { var imagePath: String = ""; var language: String = "fa_en"; var preprocess: Boolean = true }`.

### Efficient Image Passing (Avoiding Base64 IPC Bottlenecks)
- **Do NOT pass Base64 image strings** over the WebView ↔ Kotlin bridge (large 12MP camera photos cause OOM and serialization lag).
- **Recommended pattern:**
  1. Write or copy the captured/cropped image to the app's private cache/files directory (e.g., `appCacheDir/scan_tmp_<id>.jpg`).
  2. Pass the **local file path** (or `content://` URI resolved via `ContentResolver` in Kotlin) to `recognizeDocument`.
  3. Kotlin decodes with `BitmapFactory.Options` (`inSampleSize` / target max dimension e.g. 2048px), runs optional OpenCV/Bitmap preprocessing, runs PaddleOCR detection + recognition on a background coroutine (`Dispatchers.Default`), recycles intermediate `Bitmap`s, and returns compact JSON (`JSObject`) with text blocks, 4-point/rect bounding boxes, and confidence scores.

---

## 4. Persian OCR Model Compatibility Assessment

- **PP-OCRv6 Status:** Do **not** assume PP-OCRv6 supports Persian out-of-the-box; PP-OCRv6 Android demos default to Chinese/English and lack a verified Persian mobile recognition pack.
- **PP-OCRv5 Arabic Recognition Model (`arabic_PP-OCRv5_mobile_rec`):**
  - **Verified Compatibility:** PaddleOCR provides `arabic_PP-OCRv5_mobile_rec` specifically for Arabic-script languages, explicitly covering **Persian (`fa`)**, Arabic, Urdu, etc., as well as **Latin digits (`0-9`)** and common punctuation.
  - **Paired Detection Model:** `PP-OCRv5_mobile_det` (exported to ONNX via Paddle2ONNX).
  - **Required Adaptations for Concrete Lab Reports:**
    1. **Dictionary Verification (`_dict.txt`):** Verify that Persian-specific characters (`پ`, `چ`, `ژ`, `گ`, `ک`, `ی`), Persian/Arabic-Indic digits (`۰-۹`, `٠-٩`), and decimal separators (`.`, `٫`, `/`) are mapped correctly in the bundled dictionary file.
    2. **RTL & Mixed-Script Post-Processing:** Concrete lab reports mix RTL Persian labels (e.g., `مقاومت فشاری ۲۸ روزه`) with LTR numbers/units (`MPa`, `34.5`, `C25`). Kotlin post-processing must preserve logical reading order (using `java.text.Bidi` or coordinate-based line grouping) and normalize digits cleanly on the TypeScript side (`toEnglishNumber` in `src/lib/utils/persian-utils.ts`).
    3. **Memory Footprint:** Mobile ONNX models (`det` + `rec`) are typically ~10–20 MB total on disk and ~80–150 MB RAM during inference on 2048px images, which is safe for mid-range Android devices (3–4 GB+ RAM) when `Bitmap`s are downsampled and recycled immediately.

---

## 5. Proposed TypeScript Interfaces (`src/features/document-extraction/types.ts`)

```typescript
export type DocumentKind = 'TABLE' | 'LAB_REPORT' | 'CHART';

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
  polygon?: Array<[number, number]>; // 4-point quad from PP-OCR det
}

export interface OcrToken {
  id: string;
  text: string;
  normalizedText: string; // Persian/Arabic digits -> Latin when numeric
  confidence: number;     // 0.0 - 1.0
  box: BoundingBox;
  isNumeric: boolean;
}

export interface OcrResult {
  imageWidth: number;
  imageHeight: number;
  durationMs: number;
  tokens: OcrToken[];
}

export interface ExtractedCell {
  row: number;
  col: number;
  rowSpan?: number;
  colSpan?: number;
  rawText: string;
  value: string | number;
  confidence: number;
  isEdited?: boolean;
  isNumeric: boolean;
  unit?: string;
}

export interface ExtractedTable {
  id: string;
  title: string;
  headers: string[];
  rows: ExtractedCell[][];
  sourceImagePath: string;
  createdAt: string;
}

export interface ChartSeriesPoint {
  x: number | string;
  y: number;
  label?: string;
}

export interface ExtractedChart {
  id: string;
  chartType: 'LINE' | 'BAR' | 'SCATTER';
  xAxisLabel?: string;
  yAxisLabel?: string;
  series: Array<{ name: string; points: ChartSeriesPoint[] }>;
}

export interface ExtractionSession {
  id: string;
  kind: DocumentKind;
  originalImagePath: string;
  processedImagePath?: string;
  ocrResult?: OcrResult;
  table?: ExtractedTable;
  chart?: ExtractedChart;
  exportedXlsxPath?: string;
  createdAt: string;
  updatedAt: string;
}
```

---

## 6. Storage & Export Architecture (Android Scoped Storage & Content URIs)

Reference: [Tauri v2 File System](https://v2.tauri.app/plugin/file-system/), [Tauri v2 SQL](https://v2.tauri.app/plugin/sql/), and `tauri-plugin-android-fs`.

- **Why `localStorage` is Insufficient:** Current ORBIT offline queue (`src/features/site-reports/utils/offline-queue.ts`) uses `localStorage` (~5 MB WebView limit), which cannot store high-res lab images or extraction history.
- **Proposed Storage Split:**
  1. **App Private Files (`@tauri-apps/plugin-fs` → `BaseDirectory.AppData` / `BaseDirectory.AppCache`):**
     - `AppCache/scans/`: Temporary cropped/preprocessed images passed by path to Kotlin OCR.
     - `AppData/scans/`: Saved original images for history.
     - No `READ_EXTERNAL_STORAGE` / `WRITE_EXTERNAL_STORAGE` legacy permissions needed for app-private directories on Android 10+.
  2. **Gallery / Document Picker (`content://` URIs via `tauri-plugin-android-fs`):**
     - Android file/gallery pickers return `content://` URIs, which Rust `std::fs` and `@tauri-apps/plugin-fs` cannot open directly.
     - Use `tauri-plugin-android-fs` to read the `content://` stream via Android `ContentResolver` and copy it to `AppCache/scans/` before OCR.
  3. **Extraction History (`@tauri-apps/plugin-sql`):**
     - Store `ExtractionSession` metadata, JSON tables, and export records in `sqlite:sangshecan_docs.db` inside app-private storage.
  4. **Camera Access:**
     - Prefer a native camera intent / Tauri mobile camera plugin or `android_fs` capture over `<input type="file" capture="environment">` (`WatermarkCameraModal.tsx` line 137) to avoid WebView `onShowFileChooser` quirks and receive reliable file/content URIs.

---

## 7. Excel Export & Android Sharing Approach

- **Library:** `exceljs` (pure JS/TS, works completely offline in WebView, supports RTL worksheets via `worksheet.views = [{ rightToLeft: true }]`, explicit numeric cell types for concrete strength decimals like `34.5`, column headers, and cell styling).
- **Save & Share Flow on Android:**
  1. Generate `Uint8Array` buffer from `exceljs` (`workbook.xlsx.writeBuffer()`).
  2. Write `.xlsx` to `AppData/exports/<filename>.xlsx` (or let user pick a Downloads folder via `tauri-plugin-android-fs` SAF picker).
  3. Trigger Android native share sheet (`Intent.ACTION_SEND` with `FileProvider` `content://` URI and MIME `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`) so the lab specialist can share via WhatsApp/Eitaa/Telegram/Email or open in Excel/WPS.

---

## 8. File Creation and Modification Plan (For Future Phases)

> **Note:** Zero files are created or modified in `src/` or `src-tauri/` during Phase 0.

### New Module Structure (`src/features/document-extraction/`)
- `src/features/document-extraction/types.ts` — Shared interfaces (`OcrResult`, `ExtractedTable`, `ExtractedChart`, `ExtractionSession`).
- `src/features/document-extraction/components/ImageCaptureStep.tsx` — Camera / gallery input + image preview.
- `src/features/document-extraction/components/ImagePreprocessStep.tsx` — Crop, rotate, perspective/contrast adjustment.
- `src/features/document-extraction/services/ocrService.ts` — TypeScript wrapper calling Tauri `ppocr` plugin.
- `src/features/document-extraction/utils/tableParser.ts` — Coordinate clustering (rows/columns), line detection integration, and numeric normalization (`persian-utils.ts`).
- `src/features/document-extraction/utils/chartParser.ts` — Future chart axis/scale/series extraction.
- `src/features/document-extraction/components/EditableTablePreview.tsx` — Editable grid with low-confidence cell highlighting.
- `src/features/document-extraction/services/excelExportService.ts` — `exceljs` RTL `.xlsx` generator + Android save/share.
- `src/features/document-extraction/views/DocumentExtractionView.tsx` — Main offline workflow view.

### Native & Config Changes (Future Phases)
- `src-tauri/plugins/tauri-plugin-ppocr/` — Custom Tauri v2 Kotlin + Rust plugin for PaddleOCR ONNX.
- `src-tauri/Cargo.toml` & `src-tauri/src/lib.rs` — Register `tauri-plugin-ppocr`, `tauri-plugin-fs`, `tauri-plugin-sql`, `tauri-plugin-android-fs`.
- `src-tauri/capabilities/default.json` — Grant permissions for `fs`, `sql`, and `ppocr`.
- `src/App.tsx` & `src/components/AppShell.tsx` — Add standalone offline route `/scanner` accessible **without** requiring ORBIT login.

---

## 9. Risks & Unresolved Technical Questions

1. **Persian Digit & Decimal Accuracy:** `arabic_PP-OCRv5_mobile_rec` may confuse similar glyphs (`۰`/`۵`, `.`/`٫`, `۴`/`۶`) on low-contrast dot-matrix printouts or monitor photos with moiré patterns. Requires a curated test dataset of real concrete lab reports and confidence-based highlighting in the editable table.
2. **Mixed RTL/LTR Table Cells:** Rows containing both Persian text and English codes (`C25`, `MPa`, `SMP-104`) need careful coordinate sorting rather than naive string reversal.
3. **APK Size:** Bundling `PP-OCRv5_mobile_det`, `arabic_PP-OCRv5_mobile_rec`, and `onnxruntime-android` native `.so` libraries will increase APK size by ~25–45 MB (mitigable with `--split-per-abi` or targeting `aarch64` only).
4. **Camera Permissions in Tauri Android:** `WatermarkCameraModal.tsx` uses HTML `<input type="file" capture="environment">`; its behavior in Tauri v2 Android WebView is `NOT VERIFIED` and may require explicit `CAMERA` permission + `FileProvider` configuration in `src-tauri/gen/android/`.
5. **Chart Extraction Scope:** Arbitrary 3D/photographed charts with perspective distortion are significantly harder than tables; Phase 1 should focus strictly on tables, deferring charts to a dedicated later phase.

---

## 10. Ordered Implementation Steps (Post-Phase 0)

1. **Step 0 (Pre-Phase 1 Gate):** Set `NDK_HOME`, create feature branch, run `npm run android:init`, and verify `npm run android:dev` boots on an Android device/emulator.
2. **Step 1 (Storage & Offline Entry):** Add standalone `/scanner` route accessible without ORBIT login, plus `@tauri-apps/plugin-fs`, `@tauri-apps/plugin-sql`, and `tauri-plugin-android-fs`.
3. **Step 2 (Image Capture & Preprocessing):** Build `ImageCaptureStep` + `ImagePreprocessStep` (crop/rotate/deskew) writing to `AppCache/scans/`.
4. **Step 3 (Kotlin PP-OCR Plugin):** Implement `tauri-plugin-ppocr` with `PP-OCRv5_mobile_det` + `arabic_PP-OCRv5_mobile_rec` ONNX models and test on sample Persian/English concrete lab images.
5. **Step 4 (Table Parser & Editable Grid):** Implement coordinate-based `tableParser.ts` + `EditableTablePreview.tsx` with low-confidence warnings.
6. **Step 5 (Excel Export & Share):** Implement `excelExportService.ts` using `exceljs` (RTL, numeric cells) + Android `FileProvider` share intent.
7. **Step 6 (Chart Extraction — Later Phase):** Add `chartParser.ts` for line/bar/scatter chart digitization.
