# SangShecan Site Lab (ORBIT LAB) — Complete Technical Architecture & Data Model Design (F01–F08)

**Document Version:** 1.0 (Phase 1 Architecture & Design Only)  
**Target Codebase:** `A:\SmartBeton\SangShecan APP` (`sangshecan-site-lab` / `ORBIT LAB`)  
**Tech Stack:** React 19 (`^19.1.1`) + TypeScript (`~5.7.2`) + Vite (`^6.3.0`) + MUI v7 (`^7.3.2`) + Tauri v2 (`tauri 2.13.0`, `@tauri-apps/cli ^2.5.0`)  
**Date:** 2026-12-08

> **Scope Notice:** This document is a pure architecture, domain analysis, and implementation plan. Zero existing source files, configs, or dependencies were modified while producing it. Where server-side ORBIT contracts cannot be inspected inside this repository, they are explicitly marked **`UNKNOWN`** or **`REQUIRES VERIFICATION`**.

---

## 1. Executive Summary

The current `SangShecan APP` (`ORBIT LAB`) codebase is a standalone mobile extraction of the `Smart Beton ORBIT` Project Site Expert panel, wrapped in Tauri v2 for Android and backed by two persistence paths: live ORBIT REST endpoints (`/api/v1/site-reports/*` and `/api/v1/workspace/*`) when a server URL is configured, and an empty-start local IndexedDB store (`sangshecan_local_db` in `src/shared/db/demoDb.ts`) when running standalone without a server URL.

While the existing application already implements mobile-first RTL UI, pre-pour checklists, truck checks (including initial/final slump, temperature, admixtures, unauthorized water under Iranian Standard 6044, and truck rejection), field sampling, sample break tests, final reports, and watermarked camera/gallery capture, it **cannot yet execute the full chained F01–F08 Field QC Technician workflow** due to four structural gaps:

1. **Broken Delivery Traceability:** `SiteSample` links to `TruckCheck` only by `plateNumber: string` (`src/features/site-reports/types.ts:209`), not by an immutable `truckDeliveryId`. Repeat visits by the same mixer truck cannot be unambiguously traced.
2. **Missing F02/F03/F05/F06/F07 Domain Entities:** Delivery tickets, 5-stage truck timestamps, structured visual inspections, density/air/SCC tests, specimen-level Chain of Custody (F05), structured pour events (F06), and full NCR lifecycle management (F07) are absent or collapsed into free-text `notes`.
3. **Split Offline Storage (`localStorage` vs `IndexedDB`):** When connected to ORBIT, offline writes fall back to `localStorage` (`src/features/site-reports/utils/offline-queue.ts:3`), which has a ~5 MB WebView quota and stores Base64 photos inline (`src/features/site-reports/components/WatermarkCameraModal.tsx:82`). Standalone mode uses IndexedDB (`demoDb.ts`), but neither path supports unified conflict resolution, native attachment file storage, or audit trails.
4. **Hardcoded Acceptance Ranges & Stubbed RBAC:** `TruckCheckConsole.tsx:66` hardcodes slump bounds (`60..180 mm`) and `usePermissions.ts:1-6` returns `true` for all paths/permissions.

This document defines a normalized, UUID-based, offline-first relational model (**SQLite + native file storage** via Tauri v2 plugins) supporting **F01–F08**, strict traceability from **Project → Pour Session → Truck Delivery → Fresh Test → Sampling Event → Individual Specimen → Specimen Transfer → Strength Test → NCR / Event → Daily Report**, backward-compatible migration of existing records, and future extensibility for offline OCR, Excel extraction, and strength chart analysis.

---

## 2. Current Architecture Assessment

### 2.1 Audited Files & Current State

| Area | File Path & Lines | Current Status | Notes |
|---|---|---|---|
| **Build & Config** | `package.json:1-39`, `vite.config.ts:1-38`, `src-tauri/tauri.conf.json:1-37`, `src-tauri/Cargo.toml:1-21` | **Implemented** | Tauri v2 (`lib` crate `sangshecan_app_lib`), Android project initialized in `src-tauri/gen/android/`, release signing wired in `app/build.gradle.kts`. |
| **App Shell & Routing** | `src/App.tsx:1-175`, `src/components/AppShell.tsx:1-161`, `src/components/ErrorBoundary.tsx:1-58` | **Implemented** | `HashRouter` (`/`, `/site-reports`, `/workspace`, `/laboratory/sampling-roster`), fixed top header + `#app-scroll-container` + portal `#app-bottom-nav-slot`, `ErrorBoundary`, no forced login gate. |
| **Auth & Permissions** | `src/features/auth/AuthContext.tsx:1-144`, `src/features/rbac/hooks/usePermissions.ts:1-6` | **Partial / Stub** | JWT stored in `localStorage` (`jwt_access_token`); defaults to `DEFAULT_LOCAL_USER` (`local-site-expert`) offline/standalone. `usePermissions()` stubs `canViewPath` and `hasPermission` to always return `true`. |
| **HTTP Client** | `src/shared/api/client.ts:1-171` | **Implemented** | Dynamic `baseURL` from `localStorage` (`smartbeton_api_base_url`) or `VITE_API_BASE_URL`; preserves network errors for offline queue detection (`client.ts:119-121`); `isLocalDemoMode()` returns `!getApiBaseUrl()` (`client.ts:45-47`). |
| **Local Database** | `src/shared/db/demoDb.ts:1-345` | **Implemented (Local Mode)** | Empty-start IndexedDB (`sangshecan_local_db`, stores: `assignments`, `truckChecks`, `samples`, `reports`, `tasks`, `letters`). No cascading delete in `deleteAssignment` (`demoDb.ts:170-173`). |
| **Offline Queue** | `src/features/site-reports/utils/offline-queue.ts:1-94`, `src/features/site-reports/api/siteReportsApi.ts:1-341` | **Implemented (ORBIT Mode)** | `localStorage` queue (`smartbeton_site_reports_offline_outbox`) + cached assignments (`smartbeton_cached_site_assignments`). Dual-mode branching: `isLocalDemoMode()` uses `demoDb`; server mode uses `apiClient` + `offline-queue`. |
| **Domain Types** | `src/features/site-reports/types.ts:1-299` | **Partial** | Covers `PrePourChecklist`, `DispatchedTruckSummary`, `SiteOrderSummary`, `SiteAssignment`, `TruckCheck`, `SampleBreakTest`, `SiteSample`, `SiteReport`, `SiteOrderQcSummary`, `OfflineOutboxItem`. |
| **UI Views & Forms** | `SiteExpertPanelMobileView.tsx`, `CreateLocalOrderDialog.tsx`, `PrePourChecklistCard.tsx`, `TruckCheckConsole.tsx`, `SiteSamplingForm.tsx`, `SiteFinalReportForm.tsx`, `WatermarkCameraModal.tsx` | **Implemented / Partial** | Mobile 5-tab UI implemented. Camera/gallery capture (`WatermarkCameraModal.tsx:136-152`) compresses images to JPEG `0.75` (`maxDim = 1400`) as Base64 data URLs; runtime camera/gallery behavior on physical Android WebView is `NOT VERIFIED` in automated tests. |
| **Previous Audits** | `PROJECT_STATUS_REPORT.md`, `PHASE_0_IMPLEMENTATION_PLAN.md` | **Verified & Superseded in Part** | `CURRENT_PROJECT_STATUS.md` does **not** exist in the repo. Since `PROJECT_STATUS_REPORT.md` was written, the login gate was removed, `demoDb.ts` was switched to empty-start IndexedDB, `CreateLocalOrderDialog` and `SampleBreakTest` UI were added, `android:init` was executed, `AndroidManifest.xml` permissions (`CAMERA`, `READ_MEDIA_IMAGES`) were added, and branding was updated to `ORBIT LAB`. |

### 2.2 Existing Data Model, Identifiers & Relationships

- **Identifiers currently used:**
  - `SiteAssignment.id` (`string`), `SiteAssignment.orderId` (`string`) (`types.ts:60-61`). In local mode (`demoDb.ts:112-114`), IDs are timestamp strings (`ord-${Date.now()}`, `as-${Date.now()}`), which risk collision across devices or rapid batch creation.
  - `TruckCheck.id` / `clientId` (`types.ts:155-156`), `ticketId?: string | null` (`types.ts:159`, never populated by `TruckCheckConsole.tsx:84-113`), `plateNumber: string` (`types.ts:160`).
  - `SiteSample.id` / `clientId` (`types.ts:205-206`), `sampleCode: string` (`types.ts:210`, generated as `SMP-${Math.floor(1000 + Math.random() * 9000)}` in `SiteSamplingForm.tsx:42`), `plateNumber: string` (`types.ts:209`). **Missing `truckCheckId` foreign key.**
  - `SampleBreakTest.id` (`types.ts:194`), embedded inside `SiteSample.breakTests?: SampleBreakTest[]` (`types.ts:221`). `siteReportsApi.addSampleBreakTest` (`siteReportsApi.ts:281-286`) calls `demoDb.addSampleBreakTest` unconditionally and has **no** ORBIT backend API endpoint.
  - `SiteReport.id` / `clientId` (`types.ts:243-244`), linked by `orderId` and `siteAssignmentId` (`types.ts:245-246`).
- **Existing API Request/Response Contracts (ORBIT Server Mode):**
  - `GET /site-reports/assignments`, `PATCH /site-reports/assignments/:id/checklist`
  - `GET/POST /site-reports/truck-checks`, `GET/POST /site-reports/samples`, `GET/POST /site-reports/reports`
  - `GET /site-reports/orders/:orderId/summary`
  - Exact server-side database schema, conflict semantics, and validation rules inside the ORBIT backend are **`UNKNOWN / REQUIRES VERIFICATION`** (outside this repository).
- **Existing Migration Mechanism:** None (`IndexedDB` `DB_VERSION = 1` in `demoDb.ts:14` creates object stores on first open without schema versioning/migration runners).

---

## 3. Current F01–F08 Implementation Mapping

| Form | Purpose | Current Code Mapping | Implemented | Partially Implemented | Missing / Not Implemented |
|---|---|---|---|---|---|
| **F01** | Project & Concrete Pour Session | `CreateLocalOrderDialog.tsx`, `PrePourChecklistCard.tsx`, `SiteAssignment`, `SiteOrderSummary`, `PrePourChecklist` (`types.ts:1-105`) | Customer/project name, order number, address, phone, grade, target slump, volume, pump type, scheduled time, 7-item pre-pour checklist (`PrePourChecklistCard.tsx:37-73`), mold count, plasticizer note, section type, pump line length, project rep, agreed slump | Project identity (no separate `projectId`), structural element is free-text `sectionType`, pre-pour items (`formsOiled`, `slumpConeClean` exist in `types.ts:18-19` but are not rendered in `PrePourChecklistCard.tsx`) | Separate `Project` vs `PourSession`, arrival/start/end actual timestamps, floor/level, `Dmax`, slump min/max tolerance, delivery method, mix design ID, supervising engineer, configurable Technician Equipment Checklist |
| **F02** | Truck Delivery & Ticket Control | `TruckCheckConsole.tsx:45-220`, `TruckCheck` (`types.ts:154-191`), `DispatchedTruckSummary` (`types.ts:22-32`) | License plate input + quick-pick chips from `dispatchedTrucks` | `ticketId` exists in `types.ts:159` and `ticketNumber`/`dispatchNumber` in `DispatchedTruckSummary` (`types.ts:30-31`), but **not** collected in `TruckCheckConsole.tsx` | Separate `TruckDelivery` entity, ticket number, plant ID, batch/production ID, mix design ID, grade/type, delivered m³, cement type, production date, **5 separate timestamps**, order-vs-ticket discrepancy logging |
| **F03** | Fresh Concrete QC | `TruckCheckConsole.tsx:66-490`, `TruckCheck` (`types.ts:161-190`) | `initialSlumpMm`, `finalSlumpMm`, `temperatureC`, additive code/amount/location (`TRUCK_DRUM`/`PUMP_HOPPER`), `waterAddedLiters`, `waterAddedBy`, `waterLocation`, Std 6044 client-supplied switch + witness sample checkbox, `operatorFaultNote`, photos | Slump/temp bounds are hardcoded (`60..180 mm` at `TruckCheckConsole.tsx:66`, helper text `10..32 °C` at line `228`); one `TruckCheck` record = one delivery + one test | Multiple tests per truck delivery, ambient temp & weather on F03, structured visual inspection (uniformity, segregation, bleeding, lumps, etc.), Density/Unit Weight, Air Content, dynamic SCC tests (Slump Flow, T500, V-Funnel, L-Box, J-Ring), authorized person/reason for water/admixture |
| **F04** | Concrete Sampling & Specimens | `SiteSamplingForm.tsx:33-577`, `SiteSample` (`types.ts:204-240`), `SampleBreakTest` (`types.ts:193-202`) | `sampleCode`, `plateNumber`, `cubeCount`, `ambientTempC`, `weatherCondition`, `locationName`, `withSupervisionLab`, `placedOnLevelSurface`, `protectedUnderNylon`, Std 6044 witness flag, supervision error report, photos, `SampleBreakTest` dialog (`SiteSamplingForm.tsx:498-575`) | Embedded `breakTests` only in `demoDb` (no ORBIT API); `cubeCount` stores count as integer rather than individual specimen records | `truckDeliveryId` FK, ticket & plant reference, sampling method, mix design ID, individual `Specimen` records (shape, dimensions, sequence, unique label), explicit **Standard vs Field curing** classification & transfer metadata, standalone `StrengthTest` entity |
| **F05** | Sample Transfer & Chain of Custody | `SiteFinalReportForm.tsx:41` (`emptyCylindersCount` only) | None | Returning empty mold count only | Dedicated `SpecimenTransfer` + `SpecimenTransferItem` manifest, departure/arrival times, sender/receiver, transport/protection conditions, partial deliveries, missing/damaged tracking, receipt confirmation |
| **F06** | Pouring Events & Site Log | Free-text `notes` in `TruckCheck`, `SiteSample`, `SiteFinalReportForm` | Free-text notes | Unstructured operator/supervision fault notes | Structured `PourEvent` timeline with event types, start/end/duration, open/resolved state, linked `truckDeliveryId`, responsible party, photos, actions taken |
| **F07** | Non-Conformance Report (NCR) | `TruckCheckConsole.tsx:58-59, 416-453` (`isRejected`, `rejectionReason`) | Binary truck rejection toggle + reason | Implicit rejection flag on `TruckCheck` and water alert (`isWaterAlert`) | Dedicated `NonConformanceReport` entity, NCR number, category, severity, notification log (who/when/method), disposition decision & authority guard, lifecycle (`OPEN` → `UNDER_REVIEW` → `ACTION_REQUIRED` → `RESOLVED` → `CLOSED`) |
| **F08** | Final Daily Pour Report | `SiteFinalReportForm.tsx:30-290`, `SiteReport` (`types.ts:242-276`) | Manual entry of `deliveredVolumeM3`, `additivesUsed`, `emptyCylindersCount`, `curingExplained`, error summaries, `reportText`, media | Manual totals (not auto-aggregated from F02–F07) | Auto-aggregation from F01–F07, incomplete-data warnings, digital signatures (technician, site rep, supervisor) with signer identity & timestamp, PDF/print export, report lifecycle & immutable post-signature amendments |

---

## 4. Complete F01–F08 Business Requirements

### F01 – Project and Concrete Pour Session
- **Separation of Concerns:** Split `SiteAssignment` into `Project` (reusable across multiple days/pours) and `PourSession` (one concrete placement operation linked to `projectId` and optional `orderId`).
- **Pre-Pour Checklist Preservation:** Keep all 7 active boolean keys (`factoryPrepConfirmed`, `accessClear`, `vibratorReady`, `safetyConfirmed`, `initialGroutDiscarded`, `vibrationBriefed`, `foremanSigned`) and prep fields (`preparedMoldCount`, `plasticizerTypeAmount`, `sectionType`, `pumpLineLengthMeters`, `projectRepName`, `requestedSlumpMm`) in `PrePourChecklist` (`types.ts:1-20`). Expose `formsOiled` and `slumpConeClean` (`types.ts:18-19`) and add **only justified items**: `pumpPrimingCheck` and `weatherSuitabilityChecked` (ambient thermal protection per ABA / Iranian Std 3205).
- **Technician Equipment Checklist:** Optional, project-configurable checklist (`slump_cone`, `tamping_rod`, `base_plate`, `thermometer`, `sample_molds`, `sampling_containers`, `labels_markers`, `measuring_tape`, plus optional `unit_weight_bucket`, `air_meter`, `scc_kit` when required by project specs).

### F02 – Truck Delivery and Ticket Control
- **Identity Rule:** Each trip receives an immutable UUID `id` (`truckDeliveryId`). `plateNumber` is a mutable/repeated attribute, **never** a primary or foreign key.
- **Five Separate Timestamps:** `plantLoadingAt`, `plantDepartureAt`, `siteArrivalAt`, `dischargeStartAt`, `dischargeEndAt` stored as independent ISO-8601 UTC timestamps (`string | null`).
- **Order Verification & Discrepancies:** Compare ticket specs (`concreteGrade`, `mixDesignId`, `targetSlumpMm`, `maxAggregateSizeMm`, `deliveredVolumeM3`) against `PourSession`; log mismatches in `discrepancies: DeliveryDiscrepancy[]` without silently mutating order or ticket data.

### F03 – Fresh Concrete Quality Control
- **Preserving Existing Slump Meaning:** In `TruckCheckConsole.tsx:235-266` and `types.ts:182-183`, `initialSlumpMm` records incoming slump upon arrival (pre-adjustment) and `finalSlumpMm` (`TruckCheck.slumpMm`) records final slump delivered to the pump (post-adjustment). Both are preserved as distinct `FreshConcreteTest` rows tagged with `measurementStage: 'ARRIVAL' | 'POST_ADJUSTMENT' | 'DURING_DISCHARGE'` so pre-adjustment readings are never overwritten.
- **Multi-Test Support:** `TruckDelivery (1) → FreshConcreteTest (0..N)` covering Slump, Temperature, Visual Inspection (`NORMAL | ABNORMAL | NOT_INSPECTED` across uniformity, segregation, bleeding, cement lumps, aggregate distribution, unusual appearance), Density/Unit Weight, Air Content, and dynamic SCC tests (Slump Flow, T500, V-Funnel, L-Box, J-Ring—rendered only when `PourSession.concreteType === 'SCC'` or enabled in project spec).
- **Water / Admixture Adjustment (`SiteAdjustmentRecord`):** Preserves `waterAddedLiters`, `waterAddedBy`, `waterLocation`, `additiveCode`, `additiveAmountLiters`, `additiveLocation`, `clientSuppliedAdditive`, `witnessSampleTakenBeforeAddition`, and adds `addedAt`, `authorizedBy`, `reason`, `ticketNumber`, and `procedureFollowed`.

### F04 – Concrete Sampling and Specimen Creation
- **Hierarchy:** `TruckDelivery (1) → SamplingEvent (0..N) → Specimen (1..N) → StrengthTest (0..N)`.
- **Individual Specimen Tracking:** Creating a 6-cube sample emits 6 `Specimen` records (`sequenceNumber: 1..6`, unique `specimenCode` e.g. `SMP-1405-402-01..06`, `shape`, `dimensionsMm`, `plannedAgeDays`, `curingType: 'STANDARD' | 'FIELD'`).
- **Strength Results Consolidation:** Consolidate embedded `SiteSample.breakTests` (`types.ts:221`) into a single `StrengthTest` entity referencing `specimenId` (with `samplingEventId` retained for legacy group-migrated rows only).

### F05 – Sample Transfer and Chain of Custody
- Dedicated `SpecimenTransfer` + `SpecimenTransferItem` manifest supporting partial/multi-trip transfers, departure/arrival timestamps, sender/receiver, transport/packaging/environmental conditions, photo evidence, and per-specimen receipt confirmation (`RECEIVED_INTACT | RECEIVED_DAMAGED | MISSING`).

### F06 – Concrete Pouring Events and Site Activity Log
- Structured `PourEvent` records supporting `POUR_INTERRUPTION`, `PUMP_MALFUNCTION`, `PUMP_LINE_BLOCKAGE`, `DISCHARGE_PROBLEM`, `SEGREGATION`, `UNEXPECTED_BLEEDING`, `WEATHER_CHANGE`, `TRUCK_ARRIVAL_DELAY`, `DISCHARGE_DELAY`, `UNAUTHORIZED_WATER`, `SITE_EQUIPMENT_PROBLEM`, `OTHER`, with `OPEN | RESOLVED` status, `startAt`, `endAt`, `durationMinutes`, `responsibleParty`, `actionTaken`, and `attachmentIds`.

### F07 – Non-Conformance Report (NCR)
- Preserves truck rejection (`TruckCheckConsole.tsx:416-453`) by auto-linking rejection to an NCR record.
- Tracks category, severity, description, evidence photos, notification log (`notifiedPersonName`, `notifiedAt`, `notificationMethod`), disposition (`TEMPORARY_STOP`, `FURTHER_TESTING`, `APPROVED_ADJUSTMENT`, `REJECTION_RECOMMENDED`, `REJECTED_DELIVERY`, `ACCEPTED_WITH_CONCESSION`, `OTHER`), authority guard, and lifecycle (`OPEN | UNDER_REVIEW | ACTION_REQUIRED | RESOLVED | CLOSED`).
- Absence of an NCR **never** implies compliance (`TruckDelivery.complianceStatus` starts as `PENDING_INSPECTION`).

### F08 – Final Daily Pour Report
- Auto-aggregates F01–F07 totals, ticket lists, fresh test summaries, specimen counts, transfer status, open NCRs, and completeness warnings without re-entry or fabricated totals.
- Supports technician, site representative, and supervisor signatures with timestamps, PDF/print export, sharing, and immutable signed versions (`SIGNED` → post-signature `AMENDED` copy linked via `amendedFromReportId`).

---

## 5. Proposed Entity List

1. `Project`
2. `ProjectSpecification` (with `ParameterLimit` items)
3. `PourSession`
4. `TruckDelivery`
5. `FreshConcreteTest`
6. `SiteAdjustmentRecord`
7. `SamplingEvent`
8. `Specimen`
9. `SpecimenTransfer`
10. `SpecimenTransferItem`
11. `StrengthTest`
12. `PourEvent`
13. `NonConformanceReport`
14. `DailyPourReport`
15. `MediaAttachment`
16. `AuditEvent`
17. `SyncQueueItem`

---

## 6. Proposed TypeScript Interfaces

> Zero `any` types are used. Business workflow status is strictly separated from `SyncMetadata`.

```typescript
export type SyncState =
  | 'LOCAL_DRAFT'
  | 'PENDING_SYNC'
  | 'SYNCING'
  | 'SYNCED'
  | 'SYNC_FAILED'
  | 'CONFLICT';

export interface SyncMetadata {
  syncState: SyncState;
  localVersion: number;
  serverVersion: number | null;
  idempotencyKey: string; // UUID generated once at local creation
  lastSyncAttemptAt: string | null;
  syncedAt: string | null;
  lastError: string | null;
  conflictPayloadJson?: string | null;
}

export interface AuditFields {
  createdByUserId: string;
  createdByName: string;
  createdAt: string; // ISO-8601 UTC
  updatedByUserId: string;
  updatedByName: string;
  updatedAt: string;
}

export interface NumericInputValue {
  rawValue: string;         // Preserves exact raw entry e.g. "۳۵٫۶" or "35.6"
  normalizedValue: string;  // Exact canonical decimal string e.g. "35.6" (never float-rounded)
  unit: string;             // e.g. "MPa", "mm", "°C", "m³", "kN", "%"
  precision?: number;       // Decimal places e.g. 1
  isVerified: boolean;
}

export interface ProjectSpecificationSnapshot {
  specId: string;
  specVersion: number;
  applicableStandard: string;       // e.g. "ABA / ISIRI 3201-1"
  standardEdition: string;          // e.g. "1402"
  contractualSpecRef?: string | null;
  targetSlumpMm?: string | null;    // Exact decimal/numeric string
  minSlumpMm?: string | null;
  maxSlumpMm?: string | null;
  minTempC?: string | null;
  maxTempC?: string | null;
  targetStrength28dMpa?: string | null;
  unitSystem: 'SI';
  effectiveDate: string;
  approvalSource: string;
}

export interface Project extends AuditFields, SyncMetadata {
  id: string;
  externalProjectCode?: string | null; // Optional external/ORBIT reference
  name: string;
  clientName: string;
  address?: string | null;             // Optional if site GPS/landmark only
  contactPerson?: string | null;
  contactPhone?: string | null;
  projectRepName?: string | null;
  supervisingEngineerName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  defaultSpecProfileId?: string | null;
}

export type StructuralElementType =
  | 'FOUNDATION'
  | 'COLUMN'
  | 'BEAM'
  | 'SLAB'
  | 'SHEAR_WALL'
  | 'OTHER';

export interface EquipmentChecklistItem {
  key: string;
  label: string;
  required: boolean;
  checked: boolean;
  notes?: string | null;
}

export interface PourSession extends AuditFields, SyncMetadata {
  id: string;
  projectId: string;
  legacyAssignmentId?: string | null;
  orderId?: string | null;             // Optional for standalone offline pours
  orderNumber?: string | null;
  pourDate: string;                    // YYYY-MM-DD (Gregorian canonical)
  pourDateJalali?: string | null;
  scheduledTime?: string | null;
  technicianArrivalAt?: string | null;
  pouringStartAt?: string | null;
  pouringEndAt?: string | null;
  placementLocation: string;
  structuralElement: StructuralElementType;
  floorOrLevel?: string | null;
  concreteGrade: string;
  concreteType: 'ORDINARY' | 'SCC' | 'HIGH_STRENGTH' | 'OTHER';
  mixDesignId?: string | null;
  targetSlumpMm?: number | null;       // Optional if non-slump concrete (e.g., SCC)
  slumpMinMm?: number | null;
  slumpMaxMm?: number | null;
  maxAggregateSizeMm?: number | null;
  requiredVolumeM3?: number | null;
  pumpType?: 'GROUND' | 'AERIAL' | 'NONE' | 'OTHER' | null;
  pumpLineLengthMeters?: number | null;
  deliveryMethod?: 'PUMP' | 'CHUTE' | 'CRANE_BUCKET' | 'OTHER' | null;
  technicianUserId: string;
  specProfileId?: string | null;
  specSnapshot: ProjectSpecificationSnapshot; // Frozen immutable copy for this pour session
  workflowStatus: 'PLANNED' | 'PRE_POUR_READY' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  checklistPrePour: Record<string, boolean | number | string | undefined>;
  equipmentChecklist: EquipmentChecklistItem[];
  notes?: string | null;
}

export interface DeliveryDiscrepancy {
  field: string;
  expectedValue: string;
  actualTicketValue: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  acknowledged: boolean;
}

export interface TruckDelivery extends AuditFields, SyncMetadata {
  id: string;
  pourSessionId: string;
  orderId?: string | null;
  legacyTruckCheckId?: string | null;
  sequenceInPour: number;
  plateNumber: string;                 // Display attribute ONLY, never PK/FK
  truckNumber?: string | null;
  mixerIdentifier?: string | null;
  driverName?: string | null;
  ticketNumber?: string | null;        // Optional ONLY for legacy migrated rows
  ticketMissingReason?: string | null;
  batchPlantId?: string | null;
  productionBatchId?: string | null;
  mixDesignId?: string | null;
  concreteGrade?: string | null;
  concreteType?: string | null;
  cementType?: string | null;
  productionDate?: string | null;
  deliveredVolumeM3?: number | null;
  targetSlumpMm?: number | null;
  plantLoadingAt?: string | null;
  plantDepartureAt?: string | null;
  siteArrivalAt?: string | null;
  dischargeStartAt?: string | null;
  dischargeEndAt?: string | null;
  discrepancies: DeliveryDiscrepancy[];
  complianceStatus:
    | 'PENDING_INSPECTION'
    | 'COMPLIANT'
    | 'NON_CONFORMING'
    | 'CONDITIONAL_CONCESSION'
    | 'REJECTED';
  rejectionReason?: string | null;
  notes?: string | null;
}

export type FreshTestType =
  | 'SLUMP'
  | 'TEMPERATURE'
  | 'VISUAL_INSPECTION'
  | 'DENSITY'
  | 'AIR_CONTENT'
  | 'SCC_SLUMP_FLOW'
  | 'SCC_T500'
  | 'SCC_V_FUNNEL'
  | 'SCC_L_BOX'
  | 'SCC_J_RING';

export type VisualCheckStatus = 'NORMAL' | 'ABNORMAL' | 'NOT_INSPECTED';

export interface VisualInspectionPayload {
  uniformity: VisualCheckStatus;
  segregation: VisualCheckStatus;
  bleeding: VisualCheckStatus;
  cementLumps: VisualCheckStatus;
  aggregateDistribution: VisualCheckStatus;
  unusualAppearance: VisualCheckStatus;
  dischargeObservation?: string | null;
}

export interface FreshConcreteTest extends AuditFields, SyncMetadata {
  id: string;
  pourSessionId: string;
  truckDeliveryId: string;
  testType: FreshTestType;
  measurementStage: 'ARRIVAL' | 'POST_ADJUSTMENT' | 'DURING_DISCHARGE';
  testReferenceCode?: string | null;
  testedAt: string;
  technicianUserId: string;
  specLimitId?: string | null;
  targetValue?: number | null;
  minAllowed?: number | null;
  maxAllowed?: number | null;
  measured?: NumericInputValue | null; // Null when testType === 'VISUAL_INSPECTION'
  ambientTempC?: number | null;
  weatherCondition?: string | null;
  emptyContainerWeightKg?: number | null;
  containerVolumeLiters?: number | null;
  filledContainerWeightKg?: number | null;
  airTestMethod?: 'PRESSURE' | 'VOLUMETRIC' | 'OTHER' | null;
  equipmentId?: string | null;
  visualInspection?: VisualInspectionPayload | null;
  resultStatus: 'PASS' | 'FAIL' | 'WARNING' | 'RECORDED_NO_LIMIT';
  attachmentIds: string[];
  notes?: string | null;
}

export interface SiteAdjustmentRecord extends AuditFields, SyncMetadata {
  id: string;
  pourSessionId: string;
  truckDeliveryId: string;
  ticketNumberSnapshot?: string | null;
  waterAddedLiters: number;
  waterAddedBy?: 'TRUCK_DRIVER' | 'PUMP_OPERATOR' | 'CLIENT_ORDER' | null;
  waterLocation?: 'TRUCK_DRUM' | 'PUMP_HOPPER' | null;
  additiveCode?: string | null;
  additiveName?: string | null;
  additiveAmountLiters?: number | null;
  additiveLocation?: 'TRUCK_DRUM' | 'PUMP_HOPPER' | null;
  clientSuppliedMaterial: boolean;
  witnessSampleTakenBeforeAddition: boolean;
  addedAt: string;
  authorizedBy?: string | null;
  reason?: string | null;
  procedureFollowed: boolean;
  notes?: string | null;
}

export interface SamplingEvent extends AuditFields, SyncMetadata {
  id: string;
  projectId: string;
  pourSessionId: string;
  truckDeliveryId: string;
  orderId?: string | null;
  legacySampleId?: string | null;
  sampleGroupCode: string;
  ticketNumberSnapshot?: string | null;
  batchPlantId?: string | null;
  mixDesignId?: string | null;
  concreteGradeSnapshot?: string | null;
  sampledAt: string;
  samplingLocation?: string | null;
  structuralElement?: StructuralElementType | null;
  samplingMethod?: 'COMPOSITE_3201_1' | 'GRAB' | 'OTHER' | null;
  technicianUserId: string;
  weatherCondition?: string | null;
  ambientTempC?: number | null;
  curingType: 'STANDARD' | 'FIELD';
  initialCuringLocation?: string | null;
  placedOnLevelSurface: boolean;
  protectedUnderNylon: boolean;
  withSupervisionLab: boolean;
  isPreAdditionWitnessSample: boolean;
  supervisionLabErrorObserved: boolean;
  supervisionLabErrorNotifiedRep: boolean;
  supervisionLabErrorNote?: string | null;
  attachmentIds: string[];
  notes?: string | null;
}

export interface Specimen extends AuditFields, SyncMetadata {
  id: string;
  samplingEventId: string;
  pourSessionId: string;
  truckDeliveryId: string;
  sequenceNumber: number;
  specimenCode: string;                // e.g. "SMP-1405-402-01"
  shape: 'CUBE' | 'CYLINDER' | 'OTHER';
  dimensionsMm: string;                // e.g. "150x150x150"
  plannedAgeDays: number;
  curingType: 'STANDARD' | 'FIELD';
  initialCuringConditions?: string | null;
  custodyStatus:
    | 'AT_SITE'
    | 'IN_TRANSIT'
    | 'RECEIVED_AT_LAB'
    | 'TESTING_IN_PROGRESS'
    | 'TESTED'
    | 'DAMAGED'
    | 'LOST';
  notes?: string | null;
}

export interface SpecimenTransfer extends AuditFields, SyncMetadata {
  id: string;
  projectId: string;
  pourSessionId: string;
  transferCode: string;
  transferDate: string;
  departureAt: string;
  arrivalAt?: string | null;           // Null until lab arrival
  senderName: string;
  receiverName?: string | null;
  vehicleIdentifier?: string | null;
  transportConditions?: string | null;
  packagingProtection?: string | null;
  environmentalConditions?: string | null;
  abnormalEventsNote?: string | null;
  receivedByUserId?: string | null;
  receivedAt?: string | null;
  receivedCount?: number | null;
  missingCount?: number | null;
  damagedCount?: number | null;
  receiptStatus: 'DISPATCHED' | 'PARTIAL_RECEIVED' | 'RECEIVED' | 'DISCREPANCY';
  receiverNotes?: string | null;
  attachmentIds: string[];
}

export interface SpecimenTransferItem {
  id: string;
  transferId: string;
  specimenId: string;
  samplingEventId: string;
  quantity: number;
  dispatchCondition: 'INTACT' | 'MINOR_CHIP' | 'CRACKED' | 'UNKNOWN';
  labelCondition: 'CLEAR' | 'PARTIAL' | 'MISSING';
  visibleDamageNote?: string | null;
  receiptItemStatus: 'PENDING' | 'RECEIVED_INTACT' | 'RECEIVED_DAMAGED' | 'MISSING';
}

export interface StrengthTestSession extends AuditFields, SyncMetadata {
  id: string;
  samplingEventId: string;
  pourSessionId: string;
  ageDays: number;
  testedAt: string;
  operatorUserId: string;
  operatorName: string;
  testingMachineId?: string | null;
  notes?: string | null;
}

export interface StrengthTestResult extends AuditFields, SyncMetadata {
  id: string;
  testSessionId: string;
  specimenId: string;
  samplingEventId: string;
  pourSessionId: string;
  ageDays: number;
  testedAt: string;
  specimenWeightKg?: NumericInputValue | null;
  breakingLoadKn?: NumericInputValue | null;
  compressiveStrengthMpa: NumericInputValue;
  failureMode?: string | null;
  isLegacyGroupResult?: boolean;
  notes?: string | null;
}

export interface StrengthTestSummary {
  id: string;
  testSessionId: string;
  samplingEventId: string;
  ageDays: number;
  specimenCount: number;
  meanStrengthMpa: NumericInputValue;
  minStrengthMpa: NumericInputValue;
  maxStrengthMpa: NumericInputValue;
  targetStrengthMpa?: string | null;
  evaluationStatus: 'PASS' | 'FAIL' | 'INCOMPLETE' | 'RECORDED_NO_LIMIT';
  computedAt: string;
}

export type PourEventType =
  | 'POUR_INTERRUPTION'
  | 'PUMP_MALFUNCTION'
  | 'PUMP_LINE_BLOCKAGE'
  | 'DISCHARGE_PROBLEM'
  | 'SEGREGATION'
  | 'UNEXPECTED_BLEEDING'
  | 'WEATHER_CHANGE'
  | 'TRUCK_ARRIVAL_DELAY'
  | 'DISCHARGE_DELAY'
  | 'UNAUTHORIZED_WATER'
  | 'SITE_EQUIPMENT_PROBLEM'
  | 'OTHER';

export interface PourEvent extends AuditFields, SyncMetadata {
  id: string;
  pourSessionId: string;
  truckDeliveryId?: string | null;
  eventType: PourEventType;
  status: 'OPEN' | 'RESOLVED';
  startAt: string;
  endAt?: string | null;               // Null while event remains OPEN
  durationMinutes?: number | null;
  description: string;
  responsibleParty?: string | null;
  actionTaken?: string | null;
  reportedByUserId: string;
  reportedAt: string;
  attachmentIds: string[];
}

export type NcrCategory =
  | 'SLUMP_OUT_OF_RANGE'
  | 'TEMP_OUT_OF_RANGE'
  | 'INCORRECT_GRADE'
  | 'INCORRECT_MIX_DESIGN'
  | 'INCORRECT_DELIVERY_INFO'
  | 'SEGREGATION'
  | 'EXCESSIVE_BLEEDING'
  | 'UNAUTHORIZED_WATER'
  | 'SPECIMEN_DAMAGED_OR_MISSING'
  | 'OTHER';

export type NcrDispositionAction =
  | 'TEMPORARY_STOP'
  | 'FURTHER_TESTING'
  | 'APPROVED_ADJUSTMENT'
  | 'REJECTION_RECOMMENDED'
  | 'REJECTED_DELIVERY'
  | 'ACCEPTED_WITH_CONCESSION'
  | 'OTHER';

export interface NonConformanceReport extends AuditFields, SyncMetadata {
  id: string;
  ncrNumber: string;
  projectId: string;
  pourSessionId: string;
  truckDeliveryId?: string | null;
  freshTestId?: string | null;
  samplingEventId?: string | null;
  specimenId?: string | null;
  category: NcrCategory;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  description: string;
  reportedByUserId: string;
  reportedAt: string;
  notifiedPersonName?: string | null;
  notifiedAt?: string | null;
  notificationMethod?: 'PHONE' | 'IN_APP' | 'IN_PERSON' | 'OTHER' | null;
  reportedSummary?: string | null;
  dispositionAction?: NcrDispositionAction | null;
  decisionMakerUserId?: string | null;
  decisionMakerName?: string | null;
  decisionAt?: string | null;
  decisionReason?: string | null;
  correctiveAction?: string | null;
  lifecycleStatus: 'OPEN' | 'UNDER_REVIEW' | 'ACTION_REQUIRED' | 'RESOLVED' | 'CLOSED';
  attachmentIds: string[];
}

export interface DailyReportSignature {
  role: 'TECHNICIAN' | 'SITE_REPRESENTATIVE' | 'LAB_SUPERVISOR';
  signerName: string;
  signerUserId?: string | null;
  signedAt: string;
  signatureImageAttachmentId?: string | null;
}

export interface DailyReportAggregationSummary {
  totalTruckVisits: number;
  totalDeliveredVolumeM3: number;
  completedTruckInspections: number;
  totalFreshTests: number;
  totalSamplingEvents: number;
  totalSpecimens: number;
  acceptedDeliveries: number;
  rejectedDeliveries: number;
  pendingDeliveries: number;
  openNcrCount: number;
  outstandingSpecimenTransfers: number;
  deliveryTicketNumbers: string[];
  completenessWarnings: string[];
}

export interface DailyPourReport extends AuditFields, SyncMetadata {
  id: string;
  projectId: string;
  pourSessionId: string;
  reportVersion: number;
  amendedFromReportId?: string | null;
  amendmentReason?: string | null;
  lifecycleStatus:
    | 'DRAFT'
    | 'IN_PROGRESS'
    | 'READY_FOR_REVIEW'
    | 'SIGNED'
    | 'SUBMITTED'
    | 'AMENDED';
  summarySnapshot: DailyReportAggregationSummary;
  emptyCylindersReturnedCount: number;
  curingExplained: boolean;
  narrativeText: string;
  signatures: DailyReportSignature[];
  attachmentIds: string[];
  exportedPdfPath?: string | null;
}

export interface AuditEvent {
  id: string;
  entityType: string;
  entityId: string;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'SIGN' | 'AMEND' | 'DISPOSITION' | 'SYNC_CONFLICT';
  actorUserId: string;
  actorName: string;
  actorRole: string;
  occurredAt: string;
  previousValueJson?: string | null;
  newValueJson?: string | null;
  reason?: string | null;
  approvedByUserId?: string | null;
}
```

> **Why optional fields exist:** Optional fields (`? | null`) represent (a) conditionally applicable tests (`SCC` vs ordinary concrete, `endAt` on an `OPEN` event), (b) progressive lifecycle fields (`arrivalAt` before lab receipt, `decisionAt` on an open NCR), or (c) legacy migrated records where historical metadata (`ticketNumber`, `mixDesignId`) did not exist and must never be fabricated.

---

## 7. Primary Keys and Foreign Keys

| Entity | Primary Key | Foreign Keys | Cardinality |
|---|---|---|---|
| `Project` | `id` (UUID v4) | `defaultSpecProfileId?` → `ProjectSpecification.id` | `1 : N` `PourSession` |
| `ProjectSpecification` | `id` (UUID v4) | `projectId?` → `Project.id` | `1 : N` `PourSession` |
| `PourSession` | `id` (UUID v4) | `projectId` → `Project.id`, `specProfileId?` → `ProjectSpecification.id`, `orderId?` (external) | `1 : N` `TruckDelivery`, `PourEvent`, `NonConformanceReport`, `DailyPourReport` |
| `TruckDelivery` | `id` (UUID v4) | `pourSessionId` → `PourSession.id`, `orderId?` | `1 : N` `FreshConcreteTest`, `SiteAdjustmentRecord`, `SamplingEvent` |
| `FreshConcreteTest` | `id` (UUID v4) | `truckDeliveryId` → `TruckDelivery.id`, `pourSessionId` → `PourSession.id`, `specLimitId?` | `N : 1` `TruckDelivery` |
| `SiteAdjustmentRecord` | `id` (UUID v4) | `truckDeliveryId` → `TruckDelivery.id`, `pourSessionId` → `PourSession.id` | `N : 1` `TruckDelivery` |
| `SamplingEvent` | `id` (UUID v4) | `projectId` → `Project.id`, `pourSessionId` → `PourSession.id`, `truckDeliveryId` → `TruckDelivery.id` | `1 : N` `Specimen` |
| `Specimen` | `id` (UUID v4) | `samplingEventId` → `SamplingEvent.id`, `pourSessionId` → `PourSession.id`, `truckDeliveryId` → `TruckDelivery.id` | `1 : N` `StrengthTest`, `SpecimenTransferItem` |
| `SpecimenTransfer` | `id` (UUID v4) | `projectId` → `Project.id`, `pourSessionId` → `PourSession.id` | `1 : N` `SpecimenTransferItem` |
| `SpecimenTransferItem` | `id` (UUID v4) | `transferId` → `SpecimenTransfer.id`, `specimenId` → `Specimen.id`, `samplingEventId` → `SamplingEvent.id` | `N : 1` `SpecimenTransfer` & `Specimen` |
| `StrengthTest` | `id` (UUID v4) | `specimenId` → `Specimen.id`, `samplingEventId` → `SamplingEvent.id`, `pourSessionId` → `PourSession.id` | `N : 1` `Specimen` |
| `PourEvent` | `id` (UUID v4) | `pourSessionId` → `PourSession.id`, `truckDeliveryId?` → `TruckDelivery.id` | `N : 1` `PourSession` |
| `NonConformanceReport` | `id` (UUID v4) | `projectId` → `Project.id`, `pourSessionId` → `PourSession.id`, `truckDeliveryId?`, `freshTestId?`, `samplingEventId?`, `specimenId?` | `N : 1` `PourSession` |
| `DailyPourReport` | `id` (UUID v4) | `projectId` → `Project.id`, `pourSessionId` → `PourSession.id`, `amendedFromReportId?` → `DailyPourReport.id` | `1..N : 1` `PourSession` |
| `MediaAttachment` | `id` (UUID v4) | `entityType`, `entityId` | `N : 1` parent entity |
| `AuditEvent` | `id` (UUID v4) | `entityType`, `entityId` | `N : 1` parent entity |
| `SyncQueueItem` | `id` (UUID v4) | `entityType`, `entityId`, `dependsOnItemId?` → `SyncQueueItem.id` | Dependency-ordered outbox |

---

## 8. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    Project ||--o{ PourSession : "has"
    Project ||--o{ NonConformanceReport : "tracks"
    ProjectSpecification ||--o{ PourSession : "governs"
    PourSession ||--o{ TruckDelivery : "receives"
    PourSession ||--o{ PourEvent : "logs"
    PourSession ||--o{ NonConformanceReport : "raises"
    PourSession ||--o{ DailyPourReport : "summarized_by"
    PourSession ||--o{ SpecimenTransfer : "dispatches"
    TruckDelivery ||--o{ FreshConcreteTest : "tested_by"
    TruckDelivery ||--o{ SiteAdjustmentRecord : "adjusted_by"
    TruckDelivery ||--o{ SamplingEvent : "sampled_in"
    TruckDelivery ||--o{ PourEvent : "referenced_in"
    TruckDelivery ||--o{ NonConformanceReport : "flagged_in"
    SamplingEvent ||--|{ Specimen : "produces"
    Specimen ||--o{ StrengthTest : "tested_for"
    SpecimenTransfer ||--|{ SpecimenTransferItem : "contains"
    Specimen ||--o{ SpecimenTransferItem : "tracked_by"
    SamplingEvent ||--o{ SpecimenTransferItem : "grouped_in"
    FreshConcreteTest ||--o{ NonConformanceReport : "triggers"
    SamplingEvent ||--o{ NonConformanceReport : "triggers"
    Specimen ||--o{ NonConformanceReport : "triggers"
```

---

## 9. Traceability Workflow

Every downstream quality record resolves backward deterministically:
1. `StrengthTest.specimenId` → `Specimen` (`specimenCode`, dimensions, shape, `STANDARD | FIELD` curing)
2. `Specimen.samplingEventId` → `SamplingEvent` (`sampleGroupCode`, technician, initial curing conditions, Std 6044 witness status)
3. `Specimen` ← `SpecimenTransferItem.specimenId` → `SpecimenTransfer` (departure/arrival timestamps, sender/receiver, transit damage)
4. `SamplingEvent.truckDeliveryId` → `TruckDelivery` (`ticketNumber`, `plateNumber`, `batchPlantId`, `productionBatchId`, 5 timestamps)
5. `TruckDelivery.id` ← `FreshConcreteTest.truckDeliveryId` & `SiteAdjustmentRecord.truckDeliveryId` (pre-adjustment arrival slump vs post-adjustment slump, temperature, water/admixtures)
6. `TruckDelivery.pourSessionId` → `PourSession` (concrete grade, mix design, structural element, pre-pour checklist)
7. `PourSession.projectId` → `Project` (client, site address, supervising engineer)
8. Every entity → `AuditEvent` (`actorUserId`, `occurredAt`, diffs) & `MediaAttachment` (local file path + remote URL).

---

## 10. Offline-First Architecture

1. **Local-First Commit:** UI forms write to the local database transactionally **before** showing confirmation toast or resetting form inputs (`crypto.randomUUID()` generated offline on device).
2. **File-Based Media Storage:** `WatermarkCameraModal` outputs JPEG bytes written via `@tauri-apps/plugin-fs` to `AppData/media/<uuid>.jpg` (with thumbnail if needed). Only `MediaAttachment` metadata (`localPath`, `sha256`, `mimeType`, `capturedAt`) is saved in SQLite—eliminating `localStorage` quota exhaustion (`offline-queue.ts:21-24`).
3. **Referential Integrity Offline:** All foreign keys reference local UUIDs generated on device; offline restarts preserve 100% of relationships between unsynchronized `PourSession`, `TruckDelivery`, `FreshConcreteTest`, `SamplingEvent`, `Specimen`, `SpecimenTransfer`, `PourEvent`, and `NonConformanceReport` records.
4. **Separated Statuses:** Workflow state (`workflowStatus`, `lifecycleStatus`, `complianceStatus`) is independent of `syncState` (`LOCAL_DRAFT | PENDING_SYNC | SYNCING | SYNCED | SYNC_FAILED | CONFLICT`).

---

## 11. Synchronization and Conflict Resolution

1. **Dependency-Ordered Sync Queue (`sync_queue`):** Parent records (`Project` → `PourSession` → `TruckDelivery` → `FreshConcreteTest` / `SamplingEvent` → `Specimen` → `SpecimenTransfer` / `StrengthTest` / `PourEvent` / `NonConformanceReport` → `DailyPourReport`) enqueue with `dependsOnItemId` so transfers never sync before their `SamplingEvent` and `Specimen` rows.
2. **Idempotency & Recovery:** Each mutation carries `idempotencyKey` (UUID v4) and `localVersion`. On app restart, any `SYNCING` rows left behind by a crash are reset to `PENDING_SYNC` and retried with exponential backoff.
3. **Attachment Sync:** Pending `MediaAttachment` files upload before (or alongside) their owning domain record; failed image uploads do not lose form data.
4. **Conflict Handling (Never Silent Overwrite):**
   - **Concurrent Edit (`serverVersion` mismatch):** Record enters `syncState = 'CONFLICT'` with `conflictPayloadJson` saved for user/supervisor resolution (Keep Local / Accept Remote / Field Merge).
   - **Signed Report Post-Sync Edit:** Server rejects mutation on `SIGNED` reports; client guides user to create an `AMENDED` report version.
   - **Duplicate Ticket Entry:** Client warns when `(pourSessionId, ticketNumber)` already exists; allows intentional override only with explicit confirmation and `AuditEvent` log.
   - **Multi-Device Same PourSession:** Child records (`TruckDelivery`, `FreshConcreteTest`, `SamplingEvent`, `PourEvent`) are append-only by UUID, minimizing merge conflicts.

---

## 12. SQLite / Local Storage Recommendation

| Criterion | `localStorage` (`offline-queue.ts`) | `IndexedDB` (`demoDb.ts`) | **SQLite (`@tauri-apps/plugin-sql`) + `@tauri-apps/plugin-fs`** |
|---|---|---|---|
| **Tauri v2 & Android** | WebView only | WebView only | Official Tauri v2 mobile plugins (`sqlite` + `fs`) |
| **Data Durability** | ~5 MB limit; cleared with WebView storage | ~100s MB; vulnerable to WebView cache reset | Native `AppData` file (`sangshecan_qc.db`), survives WebView cache clears |
| **Relational Integrity & F08 Queries** | None | Manual JS filtering | Native `FOREIGN KEY`, indexed queries, SQL `SUM/COUNT` aggregations |
| **Media Storage** | Base64 bloat | Base64 bloat | Native `.jpg` files in `AppData/media/`, DB holds path |
| **Migrations** | None | Manual | Versioned SQL migrations (`001_initial.sql`, ...) |
| **ORBIT & Browser Compatibility** | Direct | Direct | Repository interface switches cleanly: SQLite on Tauri Android/Desktop, IndexedDB fallback during `npm run dev` browser testing |

**Recommendation:** Adopt **SQLite (`@tauri-apps/plugin-sql`) + `@tauri-apps/plugin-fs`** behind a `QcRepository` abstraction so Tauri Android builds get durable relational storage while `vite` browser preview continues working via IndexedDB.

---

## 13. Data Validation Rules

- **Mandatory Relationship Checks:** Block saving `TruckDelivery` without `pourSessionId`; block `SamplingEvent` without `truckDeliveryId`; block `SpecimenTransferItem` with missing `specimenId` or `quantity <= 0`.
- **Ticket & Specimen Integrity:** Require `ticketNumber` on new F02 deliveries (unless explicitly marked missing with `ticketMissingReason`); auto-generate unique `specimenCode` per specimen and reject duplicate `specimenCode` within the same `SamplingEvent`.
- **Timestamp Consistency:** Validate chronological order where both timestamps are supplied (`plantDepartureAt >= plantLoadingAt`, `siteArrivalAt >= plantDepartureAt`, `dischargeStartAt >= siteArrivalAt`, `dischargeEndAt >= dischargeStartAt`, `transfer.arrivalAt >= transfer.departureAt`).
- **Transfer & Curing State Guards:** Prevent transferring a specimen whose `custodyStatus` is already `RECEIVED_AT_LAB` or `TESTED` unless an explicit return transition is logged; prevent mixing `STANDARD` and `FIELD` curing flags without explicit selection.
- **Incomplete Daily Report Warnings:** Block finalizing (`SIGNED`) if `pouringEndAt` is missing or `deliveredVolumeM3 === 0` without acknowledgment; display explicit `completenessWarnings` for uninspected deliveries, pending transfers, and open NCRs.

---

## 14. Persian and English Data Handling

- **Digit Normalization (`src/lib/utils/persian-utils.ts:12-48`):** Normalize Persian (`۰-۹`), Arabic-Indic (`٠-٩`), and Persian decimal (`٫` → `.`) into `NumericInputValue.normalizedValue` while preserving exact `rawInput`. Reject invalid multi-decimal or non-numeric strings instead of silently truncating.
- **Mixed Bi-Directional Strings:** Never reverse mixed strings algorithmically; wrap codes (`MIX-C30`, `ORD-1405-1042`, `34.5 MPa`) in `<bdi dir="ltr">` in React components.
- **Units & Precision:** Store explicit `unit` (`MPa`, `kN`, `mm`, `°C`, `m³`, `%`, `kg/m³`) on every `NumericInputValue`; enforce decimal precision (e.g., `0.1 MPa` for strength, `1 mm` for slump, `0.5 °C` for temperature).
- **Dates & Timestamps:** Store canonical ISO-8601 UTC timestamps and Gregorian `YYYY-MM-DD` `pourDate`; render Jalali dates via `Intl.DateTimeFormat('fa-IR-u-ca-persian')` (`src/features/orders/utils/display.ts:18-27`) and `ShamsiDatePicker`.

---

## 15. Standards and Configurable Requirements

Replace hardcoded limits (`TruckCheckConsole.tsx:66, 228`) with configurable `ProjectSpecification` and `ParameterLimit` records:
- `applicableStandard` (e.g., `ISIRI 3201-1`, `ISIRI 3203-2`, `ISIRI 11268`, `ISIRI 3205`, `ABA`), `standardEdition`, `projectSpecReference`.
- `parameter`: `'SLUMP' | 'CONCRETE_TEMP' | 'AMBIENT_TEMP' | 'DENSITY' | 'AIR_CONTENT' | 'STRENGTH_7D' | 'STRENGTH_28D' | 'DMAX' | 'SCC_SLUMP_FLOW' | 'SCC_T500' | 'SCC_V_FUNNEL' | 'SCC_L_BOX' | 'SCC_J_RING'`.
- `targetValue`, `minAllowed`, `maxAllowed`, `unit`, `effectiveDate`, `approvalSource`.
- **Separation Principle:** Measured values live on `FreshConcreteTest` / `StrengthTest`; limits live on `ParameterLimit`; acceptance status (`PASS | FAIL | WARNING | RECORDED_NO_LIMIT`) is computed transparently without claiming regulatory compliance merely because a form was saved.

---

## 16. Audit Trail and User Permissions

- **Audit Trail (`AuditEvent`):** Immutable log recording `createdByUserId`, `createdAt`, `updatedByUserId`, `updatedAt`, `previousValueJson`, `newValueJson`, `reason`, and `approvedByUserId` for strength results, truck rejections, NCR dispositions, specimen transfers, report signatures, and post-signature amendments.
- **Permissions (`src/features/rbac/hooks/usePermissions.ts`):** Replace the current `() => true` stub with granular capability checks synced from ORBIT user claims (cached locally for offline verification):
  - **Field QC Technician:** Create/edit drafts F01–F06 & F08; record F03/F04; dispatch F05; open F07 NCR & temporary discharge stop; sign technician slot on F08. **Cannot** approve NCR concessions, close NCRs unilaterally, or silently overwrite signed reports.
  - **Lab Expert (Central):** Confirm F05 lab receipt; enter `StrengthTest` results.
  - **Lab Supervisor / Technical Manager:** Approve NCR concessions/closures, edit/approve strength test corrections with reason, approve signed report amendments, sign supervisor slot on F08.

---

## 17. Mobile UX and Navigation Flow

Keep the existing 5-tab floating pill architecture in `SiteExpertPanelMobileView.tsx:1464-1538` and streamline data flow to eliminate duplicate entry:
1. **Tab 1 — مأموریت‌ها (`PourSession`):** Select or create pour session; view project specs (`Dmax`, slump limits, concrete grade).
2. **Tab 2 — بتن‌ریزی و تراک (F01 + F02 + F03 + F06):**
   - Collapsible F01 Pre-Pour & Equipment Checklist.
   - `+ ثبت ورود تراک (F02)` with ticket number + 5 one-tap "Now" timestamp buttons + automatic discrepancy badges.
   - Expandable F03 tests directly inside each truck card (`+ آزمایش اسلامپ/دما/ظاهری`, optional Density/Air/SCC) + quick `ثبت رویداد (F06)` / `ثبت عدم انطباق (F07)`.
3. **Tab 3 — نمونه‌گیری و تحویل (F04 + F05):**
   - Select from already-recorded `TruckDelivery` cards → **auto-fills** Project, PourSession, `truckDeliveryId`, Ticket #, Mix Design, and Concrete Grade.
   - Auto-creates `Specimen` rows with Standard vs Field curing switch.
   - Inline **"تحویل به آزمایشگاه (F05)"** action allowing multi-select of `AT_SITE` specimens for partial or full batch transfer, plus strength result entry/view.
4. **Tab 4 — گزارش نهایی (F08):** Live auto-aggregated summary, warnings for missing items, touch signatures, PDF/Print/Share, and Amendment flow once signed.
5. **Tab 5 — کارتابل و عدم انطباق (Workspace + F07):** Open NCRs, pending transfers, and workspace messages.

---

## 18. Backward Compatibility and Migration Plan

- **Orders / Assignments (`SiteAssignment` → `Project` + `PourSession`):** Map `SiteAssignment.id` → `PourSession.legacyAssignmentId`; deduplicate `Project` by `orderId` or `(customerName, destinationAddress)`; preserve `orderSummary` and `checklistPrePour`.
- **Legacy `TruckCheck` without `ticketId` (`types.ts:154-191`):**
  - Create one `TruckDelivery` (`id = uuid()`, `legacyTruckCheckId = TruckCheck.id`, `plateNumber` preserved, `ticketNumber = null`, `ticketMissingReason = 'LEGACY_MIGRATION_NO_TICKET'`, `complianceStatus = isRejected ? 'REJECTED' : 'PENDING_INSPECTION'`). **Never invent a fake ticket number.**
  - Create `FreshConcreteTest` rows: `ARRIVAL` Slump (if `details.initialSlumpMm` present), `POST_ADJUSTMENT` Slump (`slumpMm`), and `TEMPERATURE` (`temperatureC`).
  - If `waterAddedLiters > 0` or `additiveCode` present, create a `SiteAdjustmentRecord`.
- **Legacy `SiteSample` & `breakTests[]` (`types.ts:193-240`):**
  - Link `SamplingEvent.truckDeliveryId` only if a single unambiguous migrated `TruckDelivery` matches `(orderId, plateNumber)`; otherwise link to an explicit `UNMATCHED_LEGACY_DELIVERY` placeholder flagged for manual verification.
  - Generate `cubeCount` `Specimen` rows (`dimensionsMm = 'UNKNOWN'`). Map `breakTests[]` to `StrengthTest` with `isLegacyGroupResult = true` attached to Specimen #1 (since legacy records did not identify which cube was crushed).
- **Legacy `SiteReport` (`types.ts:242-276`):** Migrate to `DailyPourReport` (`lifecycleStatus = 'SUBMITTED'`, `reportVersion = 1`) preserving `deliveredVolumeM3`, `reportText`, and `details`.
- **Legacy Base64 Photos & `OfflineOutboxItem` (`types.ts:290-299`):** Convert Base64 strings to `.jpg` files in `AppData/media/` via `@tauri-apps/plugin-fs`, and migrate `localStorage` outbox items into SQLite `sync_queue` before clearing legacy keys.

---

## 19. Proposed Folder and File Structure

```text
src/features/site-reports/
├── types/
│   ├── index.ts              # Public exports (legacy + F01-F08)
│   └── domain.ts             # PourSession, TruckDelivery, FreshConcreteTest, Specimen, NCR, etc.
├── models/
│   ├── aggregators.ts        # F08 live summary & completeness checks
│   ├── discrepancy.ts        # F02 ticket vs F01 order comparison
│   └── legacyMappers.ts      # SiteAssignment/TruckCheck/SiteSample -> new domain mappers
├── repositories/
│   ├── qcRepository.ts       # Unified interface
│   ├── sqliteRepository.ts   # Tauri SQLite implementation
│   ├── indexedDbRepository.ts# Browser dev fallback
│   └── migrations/           # 001_initial.sql, 002_legacy_migration.ts
├── services/
│   ├── syncEngine.ts         # Dependency-ordered upload + conflict detection
│   ├── mediaStorageService.ts# @tauri-apps/plugin-fs JPEG persistence
│   ├── auditService.ts       # Append-only AuditEvent writer
│   └── pdfExportService.ts   # F08 PDF/Print & Android share
├── validation/
│   ├── persianNumber.ts      # NumericInputValue parser preserving rawInput
│   └── formSchemas.ts        # F01-F08 consistency & authority validators
├── api/
│   └── siteReportsApi.ts     # ORBIT REST adapter + repository bridge
├── components/               # PrePourChecklistCard, EquipmentChecklistCard, VisualInspectionChips, SignaturePad
├── forms/                    # TruckDeliveryForm, FreshTestForm, SpecimenTransferForm, PourEventForm, NcrForm
├── views/                    # SiteExpertPanelMobileView.tsx, NcrListView.tsx
└── utils/                    # offline-queue.ts (legacy bridge)
```

---

## 20. Proposed API Contracts

1. **`POST /api/v1/site-reports/sync/batch`** — Accepts ordered `{ idempotencyKey, entityType, entityId, localVersion, payload }[]`; returns per-item `{ entityId, status: 'APPLIED' | 'CONFLICT' | 'REJECTED', serverVersion, serverSnapshot?, error? }`.
2. **`POST /api/v1/site-reports/attachments`** — Multipart file upload returning `{ attachmentId, remoteUrl, sha256 }`.
3. **Domain Resource Endpoints:** `/api/v1/site-reports/pour-sessions`, `/truck-deliveries`, `/fresh-tests`, `/sampling-events`, `/specimens`, `/specimen-transfers`, `/strength-tests`, `/pour-events`, `/ncrs`, `/daily-reports`. *(Compatibility with current ORBIT NestJS backend: `REQUIRES VERIFICATION`.)*

---

## 21. Test Strategy

- **Unit Tests:** Repeat visits by plate `21` creating distinct `TruckDelivery` IDs; unique ticket enforcement per pour; multi-test per delivery; 6-specimen creation per sampling event; multi-age `StrengthTest` on one specimen; partial transfer (`3` + `3`) & damaged/missing receipt states; Persian/Arabic/Latin decimal parsing (`۳۴٫۵`); F08 completeness warnings; NCR lifecycle & permission guards.
- **Integration Tests:** Offline F01–F07 creation → simulated app restart → verify all foreign keys intact; duplicate `idempotencyKey` sync requests; `serverVersion` conflict detection; immutable `SIGNED` report rejection & `AMENDED` creation; legacy `demoDb` + `OfflineOutboxItem` migration without ticket fabrication.
- **E2E / Android Device Tests:** Airplane Mode full pour simulation on physical Android device (`aarch64`), camera + gallery URI handling, PDF generation + Android `FileProvider` share sheet.

---

## 22. Acceptance Criteria

1. **Scenario 1 (Multiple Truck Visits):** Mixer truck plate `21` visits the same project 3 times → 3 distinct `TruckDelivery` UUIDs are saved with independent tickets, volumes, 5 timestamps, and test results without overwriting each other.
2. **Scenario 2 (Sampling Traceability):** Sampling event from visit #2 links directly to visit #2's `truckDeliveryId` and auto-populates `ticketNumber`, `mixDesignId`, and `concreteGrade`—never linking by `plateNumber` alone.
3. **Scenario 3 (Multiple Specimens):** One 6-cube sampling event creates 6 distinct `Specimen` records with unique `id` and `specimenCode` (`-01`..`-06`).
4. **Scenario 4 (Specimen Transfer):** Transferring 3 specimens in the morning and 3 in the afternoon produces 2 separate `SpecimenTransfer` records and preserves full partial custody history.
5. **Scenario 5 (Strength Testing):** Recording a 7-day and later 28-day result on one `Specimen` stores 2 independent `StrengthTest` rows with their own dates, equipment, and operators.
6. **Scenario 6 (Offline Operation):** Creating deliveries, tests, and samples with zero internet persists all records and relationships in SQLite across app restarts.
7. **Scenario 7 (Non-Conformance):** Out-of-range slump triggers an NCR linked to the exact `truckDeliveryId` and `freshTestId`, recording notification and authority-checked disposition.
8. **Scenario 8 (Daily Report):** Final report aggregates totals, ticket numbers, tests, specimens, and open items directly from F01–F07 records without manual re-entry or inventing missing totals.

---

## 23. Technical Risks

1. **ORBIT Server Schema Divergence (`HIGH`):** ORBIT backend currently uses flat `TruckCheck`/`SiteSample`/`SiteReport` DTOs (`REQUIRES VERIFICATION`). Mitigated by a backend sync adapter and batch endpoint.
2. **Android `content://` & Scoped Storage (`MEDIUM`):** Gallery picks return `content://` URIs that require `tauri-plugin-android-fs` stream copying into `AppData/media/` before SQLite linking.
3. **Multi-Device Concurrent Session Edits (`MEDIUM`):** Mitigated by UUID-keyed append-only child records and explicit conflict UI on `PourSession` updates.
4. **Locale / Decimal Corruption (`HIGH`):** Mitigated by `NumericInputValue` (`rawInput` + `normalizedValue`) and canonical ISO-8601 UTC storage.

---

## 24. Ordered Implementation Roadmap

1. **Phase 1 — Traceability Foundation:** Add `@tauri-apps/plugin-sql`, `@tauri-apps/plugin-fs`, `tauri-plugin-android-fs`; implement `QcRepository` (SQLite + IndexedDB browser fallback), UUID v4 generation, `NumericInputValue`, `AuditEvent`, `SyncMetadata`, and legacy migration (`demoDb` + `OfflineOutboxItem` + Base64 photos).
   - *Files to create:* `types/domain.ts`, `repositories/qcRepository.ts`, `repositories/sqliteRepository.ts`, `repositories/migrations/*`, `services/mediaStorageService.ts`, `validation/persianNumber.ts`.
   - *Files to modify:* `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/capabilities/default.json`, `siteReportsApi.ts`, `demoDb.ts`.
   - *Risks/Testing:* Legacy rows without `ticketNumber` or `truckDeliveryId`; unit-test migration and restart persistence.
2. **Phase 2 — F01, F02 & F03 Completion:** Add `Project`/`PourSession` split, `ProjectSpecification` limits, `EquipmentChecklist`, `TruckDelivery` (ticket + 5 timestamps + discrepancy detector), multi-test `FreshConcreteTest` (Visual, Density, Air, dynamic SCC), and `SiteAdjustmentRecord`.
   - *Files to create:* `forms/TruckDeliveryForm.tsx`, `forms/FreshTestForm.tsx`, `components/EquipmentChecklistCard.tsx`, `components/VisualInspectionChips.tsx`, `models/discrepancy.ts`.
   - *Files to modify:* `CreateLocalOrderDialog.tsx`, `PrePourChecklistCard.tsx`, `TruckCheckConsole.tsx`, `SiteExpertPanelMobileView.tsx`.
3. **Phase 3 — F04 & F05 (Specimens & Chain of Custody):** Individual `Specimen` generation, Standard vs Field curing, truck-delivery auto-fill during sampling, `SpecimenTransfer` manifest + partial receipt confirmation, standalone `StrengthTest`.
   - *Files to create:* `forms/SpecimenTransferForm.tsx`, `components/SpecimenListCard.tsx`, `components/StrengthTestDialog.tsx`.
   - *Files to modify:* `SiteSamplingForm.tsx`, `SamplingRosterPage.tsx`.
4. **Phase 4 — F06 & F07 (Events & NCR):** Structured `PourEvent` timeline (`OPEN`/`RESOLVED`), dedicated `NonConformanceReport` workflow, notification log, RBAC authority guards (`usePermissions.ts`).
   - *Files to create:* `forms/PourEventForm.tsx`, `forms/NcrForm.tsx`, `views/NcrListView.tsx`.
   - *Files to modify:* `TruckCheckConsole.tsx`, `SiteExpertPanelMobileView.tsx`, `usePermissions.ts`.
5. **Phase 5 — F08 (Daily Report, Signatures & PDF):** Live aggregation engine, completeness warnings, touch signature pads, PDF/print & Android share, immutable `SIGNED`/`AMENDED` versions.
   - *Files to create:* `models/reportAggregator.ts`, `components/SignaturePadModal.tsx`, `services/pdfExportService.ts`.
   - *Files to modify:* `SiteFinalReportForm.tsx`, `SiteExpertPanelMobileView.tsx`.
6. **Phase 6 — Hardening, Sync & Automated Tests:** Dependency-ordered `syncEngine.ts`, conflict resolution UI, `AuditEvent` viewer, Vitest unit/integration suite, physical Android E2E testing.
   - *Files to create:* `services/syncEngine.ts`, `components/SyncConflictModal.tsx`, `src/features/site-reports/__tests__/*.test.ts`.
   - *Files to modify:* `siteReportsApi.ts`, `AppShell.tsx`.
