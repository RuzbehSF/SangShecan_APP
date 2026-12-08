import { describe, expect, it } from 'vitest';
import type { SiteAssignment, SiteSample, TruckCheck } from '../types';
import {
  calculateSuggestedSampling,
  calculateVolumeBalance,
  computeBreakSchedule,
  computeStrengthMpaFromLoad,
  DEFAULT_DISPATCH_TOOLS,
} from '../utils/qcCalculations';
import { exportStageToXlsx } from '../utils/xlsxExporter';

describe('Field-to-Lab QC Calculations & Export', () => {
  it('computes suggested sample groups and mold count from order volume', () => {
    expect(calculateSuggestedSampling(150)).toMatchObject({
      groups: 3,
      moldsPerGroup: 9,
      totalMolds: 27,
    });
    expect(calculateSuggestedSampling(35)).toMatchObject({
      groups: 1,
      moldsPerGroup: 9,
      totalMolds: 9,
    });
    expect(DEFAULT_DISPATCH_TOOLS.length).toBeGreaterThanOrEqual(15);
  });

  it('reconciles dispatched truck volumes against total order volume', () => {
    const balanced = calculateVolumeBalance(24, [
      { id: '1', plateNumber: '۲۱ ع ۴۵۶', plannedVolumeM3: 8 },
      { id: '2', plateNumber: '۴۴ ب ۷۸۲', plannedVolumeM3: 8 },
      { id: '3', plateNumber: '۲۱ ع ۴۵۶', plannedVolumeM3: 8 },
    ]);
    expect(balanced.trucksSumM3).toBe(24);
    expect(balanced.isBalanced).toBe(true);

    const mismatch = calculateVolumeBalance(30, [
      { id: '1', plateNumber: '۲۱ ع ۴۵۶', plannedVolumeM3: 8 },
    ]);
    expect(mismatch.isBalanced).toBe(false);
    expect(mismatch.diffM3).toBe(-22);
  });

  it('computes compressive strength MPa accurately for Cube (15x15) and Cylinder (15x30)', () => {
    expect(computeStrengthMpaFromLoad(675, 'CUBE')).toBe(30);
    expect(computeStrengthMpaFromLoad(530.14, 'CYLINDER')).toBeCloseTo(30, 1);
  });

  it('tracks 3, 7, and 28 day break schedules cleanly', () => {
    const sampledAt = '2026-12-01T08:00:00Z';
    const schedule = computeBreakSchedule(
      sampledAt,
      [{ id: 'b1', ageDays: 3, compressiveStrengthMpa: 18.5, testedAt: '2026-12-04T09:00:00Z' }],
      [3, 7, 28],
      new Date('2026-12-08T10:00:00Z'),
    );
    expect(schedule[0].status).toBe('DONE');
    expect(schedule[1].status).toBe('DUE_TODAY');
    expect(schedule[2].status).toBe('UPCOMING');
  });

  it('exports a valid multi-sheet RTL .xlsx ZIP package with Persian UTF-8 bytes', () => {
    const assignment: SiteAssignment = {
      id: 'as-export-1',
      orderId: 'ord-export-1',
      assignedUserId: 'tech-1',
      assignedDate: '2026-12-08',
      scheduledTime: '08:00',
      status: 'IN_PROGRESS',
      checklistPrePour: {
        accessClear: true,
        vibratorReady: true,
        safetyConfirmed: true,
        foremanSigned: true,
        equipmentChecked: { molds: true, marker: true },
      },
      createdAt: '2026-12-08T06:00:00Z',
      orderSummary: {
        id: 'ord-export-1',
        orderNumber: 'ORD-1405-150',
        customerName: 'ساختمان مسکونی آفتاب',
        concreteGrade: 'C30',
        slumpMm: 100,
        volumeM3: 24,
        productionStartTime: '07:30',
        mixDesignCode: 'MD-C30-19',
      },
      dispatchedTrucks: [
        { id: 't1', plateNumber: '۲۱ ع ۴۵۶', driverName: 'حسین کریمی', plannedVolumeM3: 8 },
        { id: 't2', plateNumber: '۴۴ ب ۷۸۲', driverName: 'رضا محمدی', plannedVolumeM3: 16 },
      ],
    };

    const truckChecks: TruckCheck[] = [
      {
        id: 'tc-1',
        orderId: 'ord-export-1',
        plateNumber: '۲۱ ع ۴۵۶',
        slumpMm: 105,
        temperatureC: 24,
        ambientTempC: 21,
        waterAddedLiters: 0,
        isRejected: false,
        photos: [],
      },
    ];

    const samples: SiteSample[] = [
      {
        id: 'smp-1',
        orderId: 'ord-export-1',
        plateNumber: '۲۱ ع ۴۵۶',
        sampleCode: 'SMP-1001',
        cubeCount: 9,
        specimenShape: 'CUBE',
        custodyStatus: 'RECEIVED_AT_LAB',
        photos: [],
        sampledAt: '2026-12-08T08:30:00Z',
        breakTests: [
          {
            id: 'bt-1',
            ageDays: 3,
            breakingLoadKn: 450,
            compressiveStrengthMpa: 20,
            passed: true,
            testedAt: '2026-12-11T09:00:00Z',
          },
        ],
      },
    ];

    const bytes = exportStageToXlsx({
      stage: 'full',
      assignment,
      truckChecks,
      samples,
      reports: [],
    });

    // Verify PKZip local file header signature (PK\x03\x04)
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('rightToLeft="1"');
    expect(decoded).toContain('ساختمان مسکونی آفتاب');
    expect(decoded).toContain('SMP-1001');
  });
});
