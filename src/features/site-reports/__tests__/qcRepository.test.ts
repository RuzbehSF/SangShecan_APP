import { describe, expect, it } from 'vitest';
import type { SiteAssignment, SiteSample, TruckCheck } from '../types';
import type { ProjectSpecificationSnapshot } from '../types/domain';
import {
  SqliteQcRepository,
  type SqlExecutor,
} from '../repositories/sqliteQcRepository';
import { migrateLegacyRecordsNonDestructive } from '../repositories/legacyMigration';
import { parseNumericInput } from '../validation/persianNumber';

/**
 * Lightweight persistent in-memory SQL driver simulating Tauri SQLite tables
 * across repository restarts to verify SQL statements, column mappings, and FKs.
 */
class InMemorySqliteDriver implements SqlExecutor {
  tables = {
    pour_sessions: new Map<string, Record<string, unknown>>(),
    truck_deliveries: new Map<string, Record<string, unknown>>(),
    sampling_events: new Map<string, Record<string, unknown>>(),
    legacy_migration_log: new Map<string, Record<string, unknown>>(),
  };

  async execute(query: string, bindValues: unknown[] = []) {
    const q = query.trim().replace(/\s+/g, ' ');
    if (q.startsWith('PRAGMA')) {
      return { rowsAffected: 0 };
    }
    if (q.startsWith('INSERT INTO pour_sessions')) {
      const cols = [
        'id', 'project_id', 'legacy_assignment_id', 'order_id', 'order_number',
        'pour_date', 'pour_date_jalali', 'scheduled_time', 'technician_arrival_at',
        'pouring_start_at', 'pouring_end_at', 'placement_location', 'structural_element',
        'floor_or_level', 'concrete_grade', 'concrete_type', 'mix_design_id',
        'target_slump_mm', 'slump_min_mm', 'slump_max_mm', 'max_aggregate_size_mm',
        'required_volume_m3', 'pump_type', 'pump_line_length_meters', 'delivery_method',
        'technician_user_id', 'spec_profile_id', 'spec_snapshot_json', 'workflow_status',
        'checklist_pre_pour_json', 'equipment_checklist_json', 'notes',
        'created_by_user_id', 'created_by_name', 'created_at',
        'updated_by_user_id', 'updated_by_name', 'updated_at',
        'sync_state', 'local_version', 'server_version', 'idempotency_key',
        'last_sync_attempt_at', 'synced_at', 'last_error',
      ];
      const row: Record<string, unknown> = {};
      cols.forEach((c, idx) => {
        row[c] = bindValues[idx] ?? null;
      });
      this.tables.pour_sessions.set(String(row.id), row);
      return { rowsAffected: 1 };
    }
    if (q.startsWith('INSERT INTO truck_deliveries')) {
      const cols = [
        'id', 'pour_session_id', 'order_id', 'legacy_truck_check_id', 'sequence_in_pour',
        'plate_number', 'truck_number', 'mixer_identifier', 'driver_name',
        'ticket_number', 'ticket_missing_reason', 'batch_plant_id', 'production_batch_id',
        'mix_design_id', 'concrete_grade', 'concrete_type', 'cement_type', 'production_date',
        'delivered_volume_m3', 'target_slump_mm',
        'plant_loading_at', 'plant_departure_at', 'site_arrival_at', 'discharge_start_at', 'discharge_end_at',
        'discrepancies_json', 'compliance_status', 'rejection_reason', 'notes',
        'created_by_user_id', 'created_by_name', 'created_at',
        'updated_by_user_id', 'updated_by_name', 'updated_at',
        'sync_state', 'local_version', 'server_version', 'idempotency_key',
        'last_sync_attempt_at', 'synced_at', 'last_error',
      ];
      const row: Record<string, unknown> = {};
      cols.forEach((c, idx) => {
        row[c] = bindValues[idx] ?? null;
      });
      if (!this.tables.pour_sessions.has(String(row.pour_session_id))) {
        throw new Error('FOREIGN KEY constraint failed: pour_session_id');
      }
      this.tables.truck_deliveries.set(String(row.id), row);
      return { rowsAffected: 1 };
    }
    if (q.startsWith('INSERT INTO sampling_events')) {
      const cols = [
        'id', 'project_id', 'pour_session_id', 'truck_delivery_id', 'order_id', 'legacy_sample_id',
        'sample_group_code', 'ticket_number_snapshot', 'batch_plant_id', 'mix_design_id',
        'concrete_grade_snapshot', 'sampled_at', 'sampling_location', 'structural_element',
        'sampling_method', 'technician_user_id', 'weather_condition', 'ambient_temp_c',
        'curing_type', 'initial_curing_location', 'placed_on_level_surface',
        'protected_under_nylon', 'with_supervision_lab', 'is_pre_addition_witness_sample',
        'supervision_lab_error_observed', 'supervision_lab_error_notified_rep',
        'supervision_lab_error_note', 'needs_manual_verification', 'verification_note',
        'attachment_ids_json', 'notes',
        'created_by_user_id', 'created_by_name', 'created_at',
        'updated_by_user_id', 'updated_by_name', 'updated_at',
        'sync_state', 'local_version', 'server_version', 'idempotency_key',
        'last_sync_attempt_at', 'synced_at', 'last_error',
      ];
      const row: Record<string, unknown> = {};
      cols.forEach((c, idx) => {
        row[c] = bindValues[idx] ?? null;
      });
      if (!this.tables.truck_deliveries.has(String(row.truck_delivery_id))) {
        throw new Error('FOREIGN KEY constraint failed: truck_delivery_id');
      }
      this.tables.sampling_events.set(String(row.id), row);
      return { rowsAffected: 1 };
    }
    if (q.startsWith('INSERT OR IGNORE INTO legacy_migration_log')) {
      const sourceKey = String(bindValues[0]);
      if (!this.tables.legacy_migration_log.has(sourceKey)) {
        this.tables.legacy_migration_log.set(sourceKey, {
          source_key: sourceKey,
          entity_type: bindValues[1],
          target_id: bindValues[2],
          needs_manual_verification: bindValues[3],
          note: bindValues[4],
          migrated_at: bindValues[5],
        });
      }
      return { rowsAffected: 1 };
    }
    throw new Error(`Unsupported SQL in test driver: ${q}`);
  }

  async select<T>(query: string, bindValues: unknown[] = []): Promise<T> {
    const q = query.trim().replace(/\s+/g, ' ');
    if (q.includes('FROM pour_sessions WHERE id = $1')) {
      const found = this.tables.pour_sessions.get(String(bindValues[0]));
      return (found ? [found] : []) as T;
    }
    if (q.includes('FROM pour_sessions ORDER BY')) {
      return Array.from(this.tables.pour_sessions.values()) as T;
    }
    if (q.includes('FROM truck_deliveries WHERE id = $1')) {
      const found = this.tables.truck_deliveries.get(String(bindValues[0]));
      return (found ? [found] : []) as T;
    }
    if (q.includes('FROM truck_deliveries WHERE pour_session_id = $1')) {
      return Array.from(this.tables.truck_deliveries.values()).filter(
        (r) => r.pour_session_id === bindValues[0],
      ) as T;
    }
    if (q.includes('FROM sampling_events WHERE id = $1')) {
      const found = this.tables.sampling_events.get(String(bindValues[0]));
      return (found ? [found] : []) as T;
    }
    if (q.includes('FROM sampling_events WHERE pour_session_id = $1')) {
      return Array.from(this.tables.sampling_events.values()).filter(
        (r) => r.pour_session_id === bindValues[0],
      ) as T;
    }
    if (q.includes('FROM sampling_events WHERE truck_delivery_id = $1')) {
      return Array.from(this.tables.sampling_events.values()).filter(
        (r) => r.truck_delivery_id === bindValues[0],
      ) as T;
    }
    if (q.includes('FROM legacy_migration_log WHERE source_key = $1')) {
      const found = this.tables.legacy_migration_log.get(String(bindValues[0]));
      return (found ? [found] : []) as T;
    }
    throw new Error(`Unsupported SELECT in test driver: ${q}`);
  }
}

const ACTOR = { userId: 'tech-1', userName: 'مهندس رضایی' };

const SPEC_SNAPSHOT: ProjectSpecificationSnapshot = {
  specId: 'spec-aftab-v1',
  specVersion: 1,
  applicableStandard: 'ABA / ISIRI 3201-1',
  standardEdition: '1402',
  contractualSpecRef: 'AFTAB-C30-01',
  targetSlumpMm: '100',
  minSlumpMm: '80',
  maxSlumpMm: '120',
  targetStrength28dMpa: '30.0',
  unitSystem: 'SI',
  effectiveDate: '2026-12-08',
  approvalSource: 'سرپرست کنترل کیفی کارخانه',
};

describe('Phase 1 Traceability Foundation', () => {
  it('parses Persian, Arabic-Indic, and Latin decimals to exact string without float rounding', () => {
    const persian = parseNumericInput('۳۵٫۶۰', { unit: 'MPa', isVerified: true });
    expect(persian.rawValue).toBe('۳۵٫۶۰');
    expect(persian.normalizedValue).toBe('35.60');
    expect(persian.precision).toBe(2);
    expect(persian.isVerified).toBe(true);

    const arabic = parseNumericInput('٠٣٦٫٥', { unit: 'MPa' });
    expect(arabic.normalizedValue).toBe('36.5');

    expect(() => parseNumericInput('35.6.1', { unit: 'MPa' })).toThrow();
    expect(() => parseNumericInput('   ', { unit: 'MPa' })).toThrow();
  });

  it('supports multiple visits by the same license plate and preserves exact sampling traceability across restarts', async () => {
    const driver = new InMemorySqliteDriver();
    const repo1 = new SqliteQcRepository(async () => driver);
    await repo1.init();

    const pour = await repo1.createPourSession({
      projectId: 'proj-aftab',
      orderId: 'ord-100',
      orderNumber: 'ORD-100',
      pourDate: '2026-12-08',
      placementLocation: 'سقف طبقه سوم - ساختمان آفتاب',
      structuralElement: 'SLAB',
      concreteGrade: 'C30',
      targetSlumpMm: '100',
      technicianUserId: 'tech-1',
      specSnapshot: SPEC_SNAPSHOT,
      actor: ACTOR,
    });

    // Truck plate 21 visits the same project 3 times
    const visit1 = await repo1.createTruckDelivery({
      pourSessionId: pour.id,
      plateNumber: '۲۱ ع ۳۴۵ ایران ۱۱',
      ticketNumber: '5214',
      deliveredVolumeM3: '6',
      plantLoadingAt: '2026-12-08T08:00:00Z',
      siteArrivalAt: '2026-12-08T08:40:00Z',
      actor: ACTOR,
    });
    const visit2 = await repo1.createTruckDelivery({
      pourSessionId: pour.id,
      plateNumber: '۲۱ ع ۳۴۵ ایران ۱۱',
      ticketNumber: '5229',
      deliveredVolumeM3: '6.5',
      plantLoadingAt: '2026-12-08T10:15:00Z',
      siteArrivalAt: '2026-12-08T10:55:00Z',
      actor: ACTOR,
    });
    const visit3 = await repo1.createTruckDelivery({
      pourSessionId: pour.id,
      plateNumber: '۲۱ ع ۳۴۵ ایران ۱۱',
      ticketNumber: '5245',
      deliveredVolumeM3: '6',
      plantLoadingAt: '2026-12-08T12:30:00Z',
      siteArrivalAt: '2026-12-08T13:10:00Z',
      actor: ACTOR,
    });

    expect(new Set([visit1.id, visit2.id, visit3.id]).size).toBe(3);
    expect(visit2.sequenceInPour).toBe(2);

    // Sampling specifically from visit 2
    const sampling = await repo1.createSamplingEvent({
      projectId: pour.projectId,
      pourSessionId: pour.id,
      truckDeliveryId: visit2.id,
      sampleGroupCode: 'SMP-001',
      curingType: 'STANDARD',
      technicianUserId: 'tech-1',
      actor: ACTOR,
    });

    // Simulate app restart with a fresh repository instance reading the persisted database
    await repo1.close();
    const repo2 = new SqliteQcRepository(async () => driver);
    await repo2.init();

    const chain = await repo2.getSamplingTraceability(sampling.id);
    expect(chain).not.toBeNull();
    expect(chain!.samplingEvent.sampleGroupCode).toBe('SMP-001');
    expect(chain!.truckDelivery.id).toBe(visit2.id);
    expect(chain!.truckDelivery.ticketNumber).toBe('5229');
    expect(chain!.truckDelivery.sequenceInPour).toBe(2);
    expect(chain!.pourSession.id).toBe(pour.id);
    expect(chain!.pourSession.specSnapshot.specVersion).toBe(1);
    expect(chain!.pourSession.specSnapshot.targetSlumpMm).toBe('100');

    // Confirm visit 1 and visit 3 have 0 sampling events
    expect(await repo2.listSamplingEventsByDelivery(visit1.id)).toHaveLength(0);
    expect(await repo2.listSamplingEventsByDelivery(visit2.id)).toHaveLength(1);
    expect(await repo2.listSamplingEventsByDelivery(visit3.id)).toHaveLength(0);
  });

  it('migrates legacy records idempotently without deleting source records or fabricating tickets', async () => {
    const driver = new InMemorySqliteDriver();
    const repo = new SqliteQcRepository(async () => driver);

    const legacyAssignments: SiteAssignment[] = [
      {
        id: 'legacy-as-1',
        orderId: 'legacy-ord-1',
        assignedUserId: 'tech-1',
        assignedDate: '2026-12-07',
        status: 'IN_PROGRESS',
        checklistPrePour: {
          accessClear: true,
          vibratorReady: true,
          safetyConfirmed: true,
          foremanSigned: true,
        },
        createdAt: '2026-12-07T07:00:00Z',
        orderSummary: {
          id: 'legacy-ord-1',
          orderNumber: 'ORD-99',
          customerName: 'شرکت پارس',
          destinationAddress: 'تهران',
          concreteGrade: 'C25',
          slumpMm: 120,
          volumeM3: 30,
        },
      },
    ];

    const legacyTruckChecks: TruckCheck[] = [
      {
        id: 'legacy-tc-1',
        orderId: 'legacy-ord-1',
        siteAssignmentId: 'legacy-as-1',
        plateNumber: '۲۱ ع ۱۱۱ ایران ۱۱',
        slumpMm: 120,
        temperatureC: 24,
        waterAddedLiters: 0,
        isRejected: false,
        photos: [],
        checkedAt: '2026-12-07T08:00:00Z',
      },
      {
        id: 'legacy-tc-2',
        orderId: 'legacy-ord-1',
        siteAssignmentId: 'legacy-as-1',
        plateNumber: '۲۱ ع ۱۱۱ ایران ۱۱',
        slumpMm: 115,
        temperatureC: 25,
        waterAddedLiters: 0,
        isRejected: false,
        photos: [],
        checkedAt: '2026-12-07T10:00:00Z',
      },
    ];

    const legacySamples: SiteSample[] = [
      {
        id: 'legacy-smp-1',
        orderId: 'legacy-ord-1',
        siteAssignmentId: 'legacy-as-1',
        plateNumber: '۲۱ ع ۱۱۱ ایران ۱۱',
        sampleCode: 'SMP-OLD-1',
        cubeCount: 3,
        photos: [],
        sampledAt: '2026-12-07T10:15:00Z',
      },
    ];

    const firstRun = await migrateLegacyRecordsNonDestructive(repo, {
      assignments: legacyAssignments,
      truckChecks: legacyTruckChecks,
      samples: legacySamples,
    });

    expect(firstRun.migratedPourSessions).toBe(1);
    // 2 legacy TruckChecks + 1 explicit unresolved ambiguous placeholder (never guesses truck #1)
    expect(firstRun.migratedTruckDeliveries).toBe(3);
    expect(firstRun.migratedSamplingEvents).toBe(1);
    // 2 trucks had no ticket + 1 sample was ambiguous across 2 trucks with same plate
    expect(firstRun.itemsNeedingManualVerification).toBe(3);

    const pours = await repo.listPourSessions();
    const deliveries = await repo.listTruckDeliveriesByPour(pours[0].id);
    expect(deliveries).toHaveLength(3);
    expect(deliveries[0].ticketNumber).toBeNull();
    expect(deliveries[0].ticketMissingReason).toBe('LEGACY_MIGRATION_NO_TICKET');
    expect(deliveries[2].ticketMissingReason).toBe('LEGACY_MIGRATION_AMBIGUOUS_PLATE_MATCH');

    const samples = await repo.listSamplingEventsByPour(pours[0].id);
    expect(samples[0].needsManualVerification).toBe(true);
    expect(samples[0].truckDeliveryId).toBe(deliveries[2].id);
    expect(samples[0].ticketNumberSnapshot).toBeNull();
    expect(await repo.listSamplingEventsByDelivery(deliveries[0].id)).toHaveLength(0);
    expect(await repo.listSamplingEventsByDelivery(deliveries[1].id)).toHaveLength(0);

    // Re-running migration must be strictly idempotent
    const secondRun = await migrateLegacyRecordsNonDestructive(repo, {
      assignments: legacyAssignments,
      truckChecks: legacyTruckChecks,
      samples: legacySamples,
    });
    expect(secondRun.migratedPourSessions).toBe(0);
    expect(secondRun.migratedTruckDeliveries).toBe(0);
    expect(secondRun.migratedSamplingEvents).toBe(0);
    expect(secondRun.skippedAlreadyMigrated).toBe(4);
  });
});
