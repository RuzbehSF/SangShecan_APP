import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SiteAssignment, SiteSample, TruckCheck } from '../types';
import type { ProjectSpecificationSnapshot } from '../types/domain';
import { IndexedDbQcRepository } from '../repositories/indexedDbQcRepository';
import { isTauriRuntime, SqliteQcRepository, type SqlExecutor } from '../repositories';
import { migrateLegacyRecordsNonDestructive } from '../repositories/legacyMigration';
import { generateUuid, parseNumericInput } from '../validation/persianNumber';

/**
 * Extracts the exact SQL string from src-tauri/src/lib.rs Migration v1
 * so real SQLite tests run the exact production schema & constraints.
 */
function extractMigrationV1SqlFromRust(): string {
  const rustLibPath = path.resolve(process.cwd(), 'src-tauri/src/lib.rs');
  const content = fs.readFileSync(rustLibPath, 'utf8');
  const match = content.match(/sql:\s*r#"([\s\S]*?)"#,/);
  if (!match) {
    throw new Error('Could not locate migration v1 raw SQL string in src-tauri/src/lib.rs');
  }
  return match[1];
}

/**
 * Real SQLite (`node:sqlite` / libsqlite3) executor backed by a real disk `.db` file.
 * Translates sqlx-style `$1, $2` placeholders to SQLite positional `?1, ?2` placeholders.
 */
class RealNodeSqliteExecutor implements SqlExecutor {
  readonly db: DatabaseSync;

  constructor(readonly dbFilePath: string) {
    this.db = new DatabaseSync(dbFilePath);
  }

  private rewritePlaceholders(query: string): string {
    return query.replace(/\$(\d+)/g, '?$1');
  }

  private normalizeBind(values: unknown[]): SQLInputValue[] {
    return values.map((v) => {
      if (v === undefined || v === null) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint') return v;
      if (v instanceof Uint8Array) return v;
      return String(v);
    });
  }

  runMigrations(sql: string): void {
    this.db.exec(sql);
  }

  async execute(query: string, bindValues: unknown[] = []) {
    const trimmed = query.trim();
    if (/^PRAGMA\s+/i.test(trimmed) && bindValues.length === 0) {
      this.db.exec(trimmed);
      return { rowsAffected: 0 };
    }
    const stmt = this.db.prepare(this.rewritePlaceholders(query));
    const res = stmt.run(...this.normalizeBind(bindValues));
    return {
      rowsAffected: Number(res.changes ?? 0),
      lastInsertId: typeof res.lastInsertRowid === 'number' ? res.lastInsertRowid : Number(res.lastInsertRowid ?? 0),
    };
  }

  async select<T>(query: string, bindValues: unknown[] = []): Promise<T> {
    const stmt = this.db.prepare(this.rewritePlaceholders(query));
    const rows = stmt.all(...this.normalizeBind(bindValues));
    return rows as unknown as T;
  }

  async close(): Promise<boolean> {
    if (this.db.isOpen) {
      this.db.close();
    }
    return true;
  }
}

const actor = { userId: 'qc-tech-audit', userName: 'کارشناس تست عملیاتی' };

const sampleSpecSnapshot: ProjectSpecificationSnapshot = {
  specId: 'SPEC-AFTAB-2026',
  specVersion: 3,
  applicableStandard: 'ABA / ISIRI 3201-1',
  standardEdition: '1402',
  contractualSpecRef: 'CNT-1405-C30-V3',
  targetSlumpMm: '100',
  minSlumpMm: '80',
  maxSlumpMm: '120',
  minTempC: '10',
  maxTempC: '32',
  targetStrength28dMpa: '30',
  unitSystem: 'SI',
  effectiveDate: '2026-12-08',
  approvalSource: 'CONSULTANT_SUPERVISION',
};

const tempFilesToCleanup: string[] = [];

afterEach(() => {
  while (tempFilesToCleanup.length > 0) {
    const filePath = tempFilesToCleanup.pop()!;
    for (const suffix of ['', '-wal', '-shm']) {
      try {
        if (fs.existsSync(filePath + suffix)) {
          fs.unlinkSync(filePath + suffix);
        }
      } catch {
        // Ignore locked Windows handle noise if any
      }
    }
  }
  vi.unstubAllGlobals();
});

function createTempDbPath(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}-`));
  const dbPath = path.join(dir, 'sangshecan_qc.db');
  tempFilesToCleanup.push(dbPath);
  return dbPath;
}

describe('Phase 1.1 Audit — Real SQLite on-disk validation (Node C libsqlite3)', () => {
  it('runs exact Migration v1, enforces PRAGMA foreign_keys, tracks 3 repeat plates, rolls back failed tx, persists across reopen, and re-runs migration idempotently', async () => {
    const dbPath = createTempDbPath('sqlite-real');
    const migrationSql = extractMigrationV1SqlFromRust();

    // 1. Open first real SQLite instance & run Migration v1
    const exec1 = new RealNodeSqliteExecutor(dbPath);
    exec1.runMigrations(migrationSql);
    const repo1 = new SqliteQcRepository(async () => exec1);
    await repo1.init();

    // Verify PRAGMA foreign_keys = ON actually took effect on this real SQLite connection
    expect(await repo1.isForeignKeysEnabled()).toBe(true);

    // 2. Create PourSession with pinned ProjectSpecificationSnapshot
    const pour = await repo1.createPourSession({
      projectId: 'proj-aftab-1',
      orderId: 'ord-501',
      orderNumber: 'ORD-1405-501',
      pourDate: '2026-12-08',
      pourDateJalali: '1405/09/17',
      placementLocation: 'زون B - ستون‌های طبقه ۳',
      structuralElement: 'COLUMN',
      concreteGrade: 'C30',
      targetSlumpMm: '100',
      slumpMinMm: '80',
      slumpMaxMm: '120',
      maxAggregateSizeMm: '19',
      requiredVolumeM3: '150',
      technicianUserId: actor.userId,
      specSnapshot: sampleSpecSnapshot,
      actor,
    });

    // 3 & 4. Register 3 TruckDeliveries with IDENTICAL plate number and independent IDs
    const sharedPlate = '21ع456-77';
    const d1 = await repo1.createTruckDelivery({
      pourSessionId: pour.id,
      plateNumber: sharedPlate,
      ticketNumber: 'TKT-1001',
      deliveredVolumeM3: '8.0',
      actor,
    });
    const d2 = await repo1.createTruckDelivery({
      pourSessionId: pour.id,
      plateNumber: sharedPlate,
      ticketNumber: 'TKT-1002',
      deliveredVolumeM3: '8.5',
      actor,
    });
    const d3 = await repo1.createTruckDelivery({
      pourSessionId: pour.id,
      plateNumber: sharedPlate,
      ticketNumber: 'TKT-1003',
      deliveredVolumeM3: '7.5',
      actor,
    });

    expect(new Set([d1.id, d2.id, d3.id]).size).toBe(3);
    expect([d1.sequenceInPour, d2.sequenceInPour, d3.sequenceInPour]).toEqual([1, 2, 3]);

    // 5. Register SamplingEvent strictly on Visit #2 (Scenario B)
    const smp = await repo1.createSamplingEvent({
      projectId: pour.projectId,
      pourSessionId: pour.id,
      truckDeliveryId: d2.id,
      sampleGroupCode: 'SMP-002',
      technicianUserId: actor.userId,
      actor,
    });

    // 6. Verify DB-level Foreign Key constraint rejects orphan rows directly in SQLite
    await expect(
      exec1.execute(
        `INSERT INTO truck_deliveries (
          id, pour_session_id, sequence_in_pour, plate_number, compliance_status,
          created_by_user_id, created_by_name, created_at,
          updated_by_user_id, updated_by_name, updated_at,
          sync_state, local_version, idempotency_key
        ) VALUES ($1, $2, 1, '11الف111', 'PENDING_INSPECTION', 'u', 'u', '2026-12-08', 'u', 'u', '2026-12-08', 'LOCAL_DRAFT', 1, 'fk-test-1')`,
        ['orphan-delivery', 'non-existent-pour'],
      ),
    ).rejects.toThrow(/FOREIGN KEY/i);

    await expect(
      exec1.execute(
        `INSERT INTO sampling_events (
          id, project_id, pour_session_id, truck_delivery_id, sample_group_code,
          sampled_at, technician_user_id, curing_type,
          created_by_user_id, created_by_name, created_at,
          updated_by_user_id, updated_by_name, updated_at,
          sync_state, local_version, idempotency_key
        ) VALUES ($1, 'p1', $2, $3, 'SMP-BAD', '2026-12-08', 'u', 'STANDARD', 'u', 'u', '2026-12-08', 'u', 'u', '2026-12-08', 'LOCAL_DRAFT', 1, 'fk-test-2')`,
        ['orphan-sample', pour.id, 'non-existent-delivery'],
      ),
    ).rejects.toThrow(/FOREIGN KEY/i);

    // 7. Verify transaction rollback guarantees zero partial writes when a constraint fails mid-tx
    exec1.db.exec('BEGIN IMMEDIATE;');
    try {
      await exec1.execute(
        `INSERT INTO truck_deliveries (
          id, pour_session_id, sequence_in_pour, plate_number, compliance_status,
          created_by_user_id, created_by_name, created_at,
          updated_by_user_id, updated_by_name, updated_at,
          sync_state, local_version, idempotency_key
        ) VALUES ($1, $2, 4, $3, 'PENDING_INSPECTION', 'u', 'u', '2026-12-08', 'u', 'u', '2026-12-08', 'LOCAL_DRAFT', 1, 'tx-good-1')`,
        ['tx-partial-delivery', pour.id, sharedPlate],
      );
      // Force FK violation inside transaction
      await exec1.execute(
        `INSERT INTO sampling_events (
          id, project_id, pour_session_id, truck_delivery_id, sample_group_code,
          sampled_at, technician_user_id, curing_type,
          created_by_user_id, created_by_name, created_at,
          updated_by_user_id, updated_by_name, updated_at,
          sync_state, local_version, idempotency_key
        ) VALUES ($1, 'p1', $2, 'missing-delivery-id', 'SMP-ROLLBACK', '2026-12-08', 'u', 'STANDARD', 'u', 'u', '2026-12-08', 'u', 'u', '2026-12-08', 'LOCAL_DRAFT', 1, 'tx-bad-2')`,
        ['tx-partial-sample', pour.id],
      );
      exec1.db.exec('COMMIT;');
    } catch {
      exec1.db.exec('ROLLBACK;');
    }

    // Confirm rolled-back partial delivery does NOT exist
    expect(await repo1.getTruckDeliveryById('tx-partial-delivery')).toBeNull();
    expect(await repo1.listTruckDeliveriesByPour(pour.id)).toHaveLength(3);

    // 8. Close SQLite connection cleanly (simulate app termination)
    await repo1.close();

    // 9. Reopen disk DB, re-run Migration v1, and verify persistence + full traceability chain (Scenario C & D)
    const exec2 = new RealNodeSqliteExecutor(dbPath);
    exec2.runMigrations(migrationSql);
    const repo2 = new SqliteQcRepository(async () => exec2);
    await repo2.init();

    const loadedPours = await repo2.listPourSessions();
    expect(loadedPours).toHaveLength(1);
    expect(loadedPours[0].specSnapshot).toEqual(sampleSpecSnapshot);

    const chain = await repo2.getSamplingTraceability(smp.id);
    expect(chain).not.toBeNull();
    expect(chain?.samplingEvent.id).toBe(smp.id);
    expect(chain?.truckDelivery.id).toBe(d2.id);
    expect(chain?.truckDelivery.ticketNumber).toBe('TKT-1002');
    expect(chain?.pourSession.id).toBe(pour.id);
    expect(chain?.pourSession.specSnapshot.specVersion).toBe(3);

    expect(await repo2.listSamplingEventsByDelivery(d1.id)).toHaveLength(0);
    expect(await repo2.listSamplingEventsByDelivery(d2.id)).toHaveLength(1);
    expect(await repo2.listSamplingEventsByDelivery(d3.id)).toHaveLength(0);

    await repo2.close();
  });

  it('surfaces SQLite init retryability and throws explicitly on corrupt spec_snapshot_json', async () => {
    const dbPath = createTempDbPath('sqlite-errors');
    const exec = new RealNodeSqliteExecutor(dbPath);
    exec.runMigrations(extractMigrationV1SqlFromRust());

    let attempts = 0;
    const repo = new SqliteQcRepository(async () => {
      attempts += 1;
      if (attempts === 1) {
        throw new Error('transient disk lock');
      }
      return exec;
    });

    await expect(repo.init()).rejects.toThrow('transient disk lock');
    // Second init() must recover rather than caching the failed initPromise
    await expect(repo.init()).resolves.toBeUndefined();

    // Insert row with corrupt JSON in spec_snapshot_json
    await exec.execute(
      `INSERT INTO pour_sessions (
        id, project_id, pour_date, placement_location, structural_element,
        concrete_grade, concrete_type, technician_user_id, spec_snapshot_json,
        workflow_status, checklist_pre_pour_json, equipment_checklist_json,
        created_by_user_id, created_by_name, created_at,
        updated_by_user_id, updated_by_name, updated_at,
        sync_state, local_version, idempotency_key
      ) VALUES ('corrupt-pour', 'p1', '2026-12-08', 'loc', 'COLUMN', 'C30', 'ORDINARY', 'u1', '{bad json', 'PLANNED', '{}', '[]', 'u1', 'u1', '2026-12-08', 'u1', 'u1', '2026-12-08', 'LOCAL_DRAFT', 1, 'corrupt-k')`,
    );

    await expect(repo.getPourSessionById('corrupt-pour')).rejects.toThrow(/spec_snapshot_json/i);
    await repo.close();
  });
});

describe('Phase 1.1 Audit — Legacy Migration interruption recovery & non-guessing', () => {
  it('recovers cleanly from mid-migration interruption without duplicates, heals migration log, and avoids guessing ambiguous samples across restarts', async () => {
    const dbPath = createTempDbPath('sqlite-migration');
    const exec = new RealNodeSqliteExecutor(dbPath);
    exec.runMigrations(extractMigrationV1SqlFromRust());
    const repo = new SqliteQcRepository(async () => exec);

    const assignments: SiteAssignment[] = [
      {
        id: 'legacy-as-crash',
        orderId: 'ord-crash-1',
        assignedUserId: 'tech-1',
        assignedDate: '2026-12-07',
        status: 'IN_PROGRESS',
        checklistPrePour: { accessClear: true, vibratorReady: true, safetyConfirmed: true, foremanSigned: true },
        createdAt: '2026-12-07T07:00:00Z',
        orderSummary: {
          id: 'ord-crash-1',
          orderNumber: 'ORD-77',
          customerName: 'پروژه شهید همت',
          destinationAddress: 'تهران',
          concreteGrade: 'C30',
          slumpMm: 100,
          volumeM3: 40,
        },
      },
    ];

    const truckChecks: TruckCheck[] = [
      {
        id: 'tc-1',
        orderId: 'ord-crash-1',
        siteAssignmentId: 'legacy-as-crash',
        plateNumber: '21ع456',
        ticketId: 'TKT-A1',
        slumpMm: 100,
        temperatureC: 23,
        waterAddedLiters: 0,
        isRejected: false,
        photos: [],
        checkedAt: '2026-12-07T08:00:00Z',
      },
      {
        id: 'tc-2',
        orderId: 'ord-crash-1',
        siteAssignmentId: 'legacy-as-crash',
        plateNumber: '21ع456',
        // Missing ticketNumber on purpose (Scenario 4)
        slumpMm: 105,
        temperatureC: 24,
        waterAddedLiters: 0,
        isRejected: false,
        photos: [],
        checkedAt: '2026-12-07T09:00:00Z',
      },
    ];

    const samples: SiteSample[] = [
      {
        id: 'smp-ambig-1',
        orderId: 'ord-crash-1',
        siteAssignmentId: 'legacy-as-crash',
        plateNumber: '21ع456',
        sampleCode: 'SMP-OLD-AMBIG',
        cubeCount: 3,
        photos: [],
        sampledAt: '2026-12-07T09:15:00Z',
      },
    ];

    // Simulate interruption right after first recordLegacyMigrationEntry fails
    const baseRecordLog = repo.recordLegacyMigrationEntry.bind(repo);
    let logCalls = 0;
    const spyLog = vi.spyOn(repo, 'recordLegacyMigrationEntry').mockImplementation(async (entry) => {
      logCalls += 1;
      if (logCalls === 2) {
        throw new Error('simulated power loss before truckCheck log commit');
      }
      return baseRecordLog(entry);
    });

    await expect(
      migrateLegacyRecordsNonDestructive(repo, { assignments, truckChecks, samples }),
    ).rejects.toThrow(/simulated power loss/i);

    spyLog.mockRestore();

    // Now simulate app restart on the same real SQLite file
    await repo.close();
    const execReopen = new RealNodeSqliteExecutor(dbPath);
    const repoReopen = new SqliteQcRepository(async () => execReopen);

    const recoveryReport = await migrateLegacyRecordsNonDestructive(repoReopen, {
      assignments,
      truckChecks,
      samples,
    });

    // Assignment (logged) + tc-1 (inserted pre-crash and recovered in log) must NOT duplicate!
    const allPours = await repoReopen.listPourSessions();
    expect(allPours).toHaveLength(1);
    expect(allPours[0].idempotencyKey).toBe('legacy-assignment:legacy-as-crash');

    const deliveries = await repoReopen.listTruckDeliveriesByPour(allPours[0].id);
    // tc-1 + tc-2 + 1 explicit unresolved placeholder for smp-ambig-1
    expect(deliveries).toHaveLength(3);
    expect(deliveries.filter((d) => d.legacyTruckCheckId === 'tc-1')).toHaveLength(1);
    expect(deliveries.filter((d) => d.legacyTruckCheckId === 'tc-2')).toHaveLength(1);

    const tc2 = deliveries.find((d) => d.legacyTruckCheckId === 'tc-2')!;
    expect(tc2.ticketNumber).toBeNull();
    expect(tc2.ticketMissingReason).toBe('LEGACY_MIGRATION_NO_TICKET');

    // Verify ambiguous sample was NOT falsely attached to tc-1 or tc-2
    expect(await repoReopen.listSamplingEventsByDelivery(deliveries.find((d) => d.legacyTruckCheckId === 'tc-1')!.id)).toHaveLength(0);
    expect(await repoReopen.listSamplingEventsByDelivery(tc2.id)).toHaveLength(0);

    const migratedSamples = await repoReopen.listSamplingEventsByPour(allPours[0].id);
    expect(migratedSamples).toHaveLength(1);
    expect(migratedSamples[0].needsManualVerification).toBe(true);
    expect(migratedSamples[0].ticketNumberSnapshot).toBeNull();
    expect(recoveryReport.skippedAlreadyMigrated).toBeGreaterThanOrEqual(2);

    // Scenario 7: Re-run again after reopen with no changes -> completely idempotent
    const secondRun = await migrateLegacyRecordsNonDestructive(repoReopen, {
      assignments,
      truckChecks,
      samples,
    });
    expect(secondRun.migratedPourSessions).toBe(0);
    expect(secondRun.migratedTruckDeliveries).toBe(0);
    expect(secondRun.migratedSamplingEvents).toBe(0);
    expect(secondRun.skippedAlreadyMigrated).toBe(4);

    // Legacy source snapshots remain untouched
    expect(assignments[0].id).toBe('legacy-as-crash');
    expect(truckChecks[1].ticketId).toBeUndefined();

    await repoReopen.close();
  });
});

describe('Phase 1.1 Audit — Numeric precision, UUID & Runtime isolation', () => {
  it('validates all Persian/Arabic/Latin numeric edge cases without IEEE-754 drift', () => {
    // Persian digits + Persian decimal
    expect(parseNumericInput('۳۵٫۶۰', { unit: 'MPa' })).toMatchObject({
      rawValue: '۳۵٫۶۰',
      normalizedValue: '35.60',
      precision: 2,
      unit: 'MPa',
    });

    // Arabic-Indic digits + Arabic comma
    expect(parseNumericInput('٢٤،٥٠', { unit: '°C' })).toMatchObject({
      normalizedValue: '24.50',
      precision: 2,
    });

    // Exact decimal preservation against IEEE-754 float drift
    expect(
      parseNumericInput('0.10000000000000000555', { unit: 'mm' }).normalizedValue,
    ).toBe('0.10000000000000000555');

    // Negative numbers & zero normalization
    expect(parseNumericInput('-۱۲٫۵', { unit: '°C', allowNegative: true }).normalizedValue).toBe('-12.5');
    expect(parseNumericInput('−۱۲٫۵', { unit: '°C', allowNegative: true }).normalizedValue).toBe('-12.5');
    expect(parseNumericInput('-۰٫۰۰', { unit: '°C', allowNegative: true }).normalizedValue).toBe('0.00');
    expect(() => parseNumericInput('-12.5', { unit: 'mm', allowNegative: false })).toThrow();

    // Empty / invalid / multi-separator rejections
    expect(() => parseNumericInput('   ', { unit: 'mm' })).toThrow();
    expect(() => parseNumericInput('12/5', { unit: 'mm' })).toThrow();
    expect(() => parseNumericInput('12.3.4', { unit: 'mm' })).toThrow();
    expect(() => parseNumericInput('۱۲٫۳،۴', { unit: 'mm' })).toThrow();
    expect(() => parseNumericInput('1,250.50', { unit: 'mm' })).toThrow();
    expect(() => parseNumericInput(Number.NaN, { unit: 'mm' })).toThrow();
  });

  it('generates valid unique UUID v4 across crypto.randomUUID and fallback modes', () => {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const id = generateUuid();
      expect(id).toMatch(uuidRegex);
      seen.add(id);
    }
    expect(seen.size).toBe(200);

    // Fallback when randomUUID is absent (e.g. older Android WebView contexts)
    vi.stubGlobal('crypto', {
      getRandomValues: (arr: Uint8Array) => {
        for (let i = 0; i < arr.length; i++) arr[i] = (i * 17 + 5) & 0xff;
        return arr;
      },
    });
    expect(generateUuid()).toMatch(uuidRegex);
  });

  it('keeps runtime detection strictly separated between Tauri SQLite and Web IndexedDB without silent fallback', () => {
    // Non-browser / Web without Tauri globals
    expect(isTauriRuntime()).toBe(false);

    // Simulate Tauri WebView runtime
    vi.stubGlobal('window', { __TAURI_INTERNALS__: {} });
    expect(isTauriRuntime()).toBe(true);

    // Explicitly verify IndexedDbQcRepository refuses if indexedDB is unavailable rather than mutating globals
    const idbRepo = new IndexedDbQcRepository('audit-missing-idb');
    return expect(idbRepo.init()).rejects.toThrow(/IndexedDB/i);
  });
});
