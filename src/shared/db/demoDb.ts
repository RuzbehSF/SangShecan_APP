import type {
  DispatchedTruckSummary,
  MixDesignPaperSpec,
  PrePourChecklist,
  SampleBreakTest,
  SiteAssignment,
  SiteReport,
  SiteSample,
  TruckCheck,
} from '@/features/site-reports/types';
import type {
  WorkLetter,
  WorkTask,
} from '@/features/workspace/api/workspaceApi';

const DB_NAME = 'sangshecan_local_db';
const DB_VERSION = 1;

const STORES = {
  ASSIGNMENTS: 'assignments',
  TRUCK_CHECKS: 'truckChecks',
  SAMPLES: 'samples',
  REPORTS: 'reports',
  TASKS: 'tasks',
  LETTERS: 'letters',
} as const;

function getTehranTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      for (const storeName of Object.values(STORES)) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

  return dbPromise;
}

function getRecord<T>(db: IDBDatabase, storeName: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function getAllRecords<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

function putRecord<T>(db: IDBDatabase, storeName: string, record: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function deleteRecord(db: IDBDatabase, storeName: string, key: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export interface CreateLocalOrderInput {
  orderNumber?: string;
  customerName: string;
  customerPhone?: string;
  destinationTitle?: string;
  destinationAddress?: string;
  concreteGrade?: string;
  concreteType?: string;
  targetStrengthMpa?: number;
  maxAggregateSizeMm?: number;
  slumpMm?: number;
  volumeM3?: number;
  pumpType?: string;
  assignedDate?: string;
  productionStartTime?: string;
  scheduledTime?: string;
  mixDesignCode?: string;
  mixDesignPaper?: MixDesignPaperSpec | null;
  dispatchedTrucks?: DispatchedTruckSummary[];
  notes?: string;
}

export const demoDb = {
  async reset(): Promise<void> {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(Object.values(STORES), 'readwrite');
      for (const storeName of Object.values(STORES)) {
        tx.objectStore(storeName).clear();
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async createLocalOrder(input: CreateLocalOrderInput): Promise<SiteAssignment> {
    const db = await openDb();
    const now = Date.now();
    const orderId = `ord-${now}`;
    const assignmentId = `as-${now}`;
    const orderNumber =
      input.orderNumber?.trim() || `ORD-${String(now).slice(-5)}`;

    const assignment: SiteAssignment = {
      id: assignmentId,
      orderId,
      assignedUserId: 'local-site-expert',
      assignedUserName: 'کارشناس آزمایشگاه کارگاه',
      assignedDate: input.assignedDate || getTehranTodayIso(),
      scheduledTime: input.scheduledTime?.trim() || null,
      status: 'ASSIGNED',
      notes: input.notes?.trim() || null,
      createdAt: new Date().toISOString(),
      checklistPrePour: {
        factoryPrepConfirmed: false,
        accessClear: false,
        vibratorReady: false,
        safetyConfirmed: false,
        initialGroutDiscarded: false,
        vibrationBriefed: false,
        foremanSigned: false,
      },
      orderSummary: {
        id: orderId,
        orderNumber,
        title: input.destinationTitle?.trim() || input.customerName.trim(),
        customerName: input.customerName.trim(),
        customerPhone: input.customerPhone?.trim() || null,
        destinationTitle: input.destinationTitle?.trim() || null,
        destinationAddress: input.destinationAddress?.trim() || null,
        concreteGrade: input.concreteGrade?.trim() || null,
        concreteType: input.concreteType?.trim() || 'ORDINARY',
        targetStrengthMpa: input.targetStrengthMpa ?? null,
        maxAggregateSizeMm: input.maxAggregateSizeMm ?? null,
        slumpMm: input.slumpMm ?? null,
        volumeM3: input.volumeM3 ?? null,
        pumpType: input.pumpType || 'GROUND',
        productionStartTime: input.productionStartTime?.trim() || null,
        pourStartTime: input.scheduledTime?.trim() || null,
        mixDesignCode: input.mixDesignCode?.trim() || null,
        mixDesignPaper: input.mixDesignPaper ?? null,
      },
      dispatchedTrucks: input.dispatchedTrucks ?? [],
      stats: {
        truckChecksCount: 0,
        samplesCount: 0,
        reportsCount: 0,
      },
    };

    await putRecord(db, STORES.ASSIGNMENTS, assignment);
    return assignment;
  },

  async deleteAssignment(id: string): Promise<void> {
    const db = await openDb();
    await deleteRecord(db, STORES.ASSIGNMENTS, id);
  },

  async appendDispatchedTrucks(
    assignmentId: string,
    trucks: DispatchedTruckSummary[],
  ): Promise<SiteAssignment> {
    const db = await openDb();
    const current = await getRecord<SiteAssignment>(db, STORES.ASSIGNMENTS, assignmentId);
    if (!current) {
      throw new Error('سفارش یافت نشد');
    }
    const existing = current.dispatchedTrucks ?? [];
    const updated: SiteAssignment = {
      ...current,
      dispatchedTrucks: [...existing, ...trucks],
    };
    await putRecord(db, STORES.ASSIGNMENTS, updated);
    return updated;
  },

  async listAssignments(params?: {
    date?: string;
    range?: 'today' | 'upcoming' | 'all';
    orderId?: string;
  }): Promise<SiteAssignment[]> {
    const db = await openDb();
    const all = await getAllRecords<SiteAssignment>(db, STORES.ASSIGNMENTS);
    const today = getTehranTodayIso();

    let filtered = all;
    if (params?.orderId) {
      filtered = filtered.filter((a) => a.orderId === params.orderId);
    } else if (params?.date) {
      filtered = filtered.filter((a) => a.assignedDate === params.date);
    } else if (params?.range === 'today') {
      filtered = filtered.filter((a) => a.assignedDate === today);
    } else if (params?.range === 'upcoming') {
      filtered = filtered.filter((a) => a.assignedDate >= today);
    }

    return filtered.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async updateChecklist(
    assignmentId: string,
    checklist: Partial<PrePourChecklist>,
    status?: string,
  ): Promise<SiteAssignment> {
    const db = await openDb();
    const current = await getRecord<SiteAssignment>(db, STORES.ASSIGNMENTS, assignmentId);
    if (!current) {
      throw new Error('سفارش یافت نشد');
    }
    const updated: SiteAssignment = {
      ...current,
      checklistPrePour: { ...current.checklistPrePour, ...checklist } as PrePourChecklist,
      status:
        current.status === 'COMPLETED'
          ? 'COMPLETED'
          : ((status as SiteAssignment['status']) || current.status),
    };
    await putRecord(db, STORES.ASSIGNMENTS, updated);
    return updated;
  },

  async listTruckChecks(orderId?: string): Promise<TruckCheck[]> {
    const db = await openDb();
    const all = await getAllRecords<TruckCheck>(db, STORES.TRUCK_CHECKS);
    const rows = orderId ? all.filter((r) => r.orderId === orderId) : all;
    return rows.sort((a, b) => (b.checkedAt || '').localeCompare(a.checkedAt || ''));
  },

  async recordTruckCheck(payload: TruckCheck): Promise<TruckCheck> {
    const db = await openDb();
    const id = payload.id || payload.clientId || `tc-${Date.now()}`;
    const saved: TruckCheck = {
      ...payload,
      id,
      clientId: payload.clientId || id,
      checkedAt: payload.checkedAt || new Date().toISOString(),
      isOfflineUnsent: false,
    };
    await putRecord(db, STORES.TRUCK_CHECKS, saved);
    if (payload.siteAssignmentId) {
      const as = await getRecord<SiteAssignment>(db, STORES.ASSIGNMENTS, payload.siteAssignmentId);
      if (as) {
        const stats = as.stats ?? { truckChecksCount: 0, samplesCount: 0, reportsCount: 0 };
        await putRecord(db, STORES.ASSIGNMENTS, {
          ...as,
          status: as.status === 'ASSIGNED' ? 'IN_PROGRESS' : as.status,
          stats: { ...stats, truckChecksCount: (stats.truckChecksCount || 0) + 1 },
        });
      }
    }
    return saved;
  },

  async listSamples(orderId?: string): Promise<SiteSample[]> {
    const db = await openDb();
    const all = await getAllRecords<SiteSample>(db, STORES.SAMPLES);
    const rows = orderId ? all.filter((r) => r.orderId === orderId) : all;
    return rows.sort((a, b) => (b.sampledAt || '').localeCompare(a.sampledAt || ''));
  },

  async recordSample(payload: SiteSample): Promise<SiteSample> {
    const db = await openDb();
    const id = payload.id || payload.clientId || `smp-${Date.now()}`;
    const saved: SiteSample = {
      ...payload,
      id,
      clientId: payload.clientId || id,
      sampledAt: payload.sampledAt || new Date().toISOString(),
      isOfflineUnsent: false,
      breakTests: payload.breakTests ?? [],
    };
    await putRecord(db, STORES.SAMPLES, saved);
    if (payload.siteAssignmentId) {
      const as = await getRecord<SiteAssignment>(db, STORES.ASSIGNMENTS, payload.siteAssignmentId);
      if (as) {
        const stats = as.stats ?? { truckChecksCount: 0, samplesCount: 0, reportsCount: 0 };
        await putRecord(db, STORES.ASSIGNMENTS, {
          ...as,
          status: as.status === 'ASSIGNED' ? 'IN_PROGRESS' : as.status,
          stats: { ...stats, samplesCount: (stats.samplesCount || 0) + 1 },
        });
      }
    }
    return saved;
  },

  async addSampleBreakTest(
    sampleId: string,
    breakTest: Omit<SampleBreakTest, 'id' | 'testedAt'> & { testedAt?: string },
  ): Promise<SiteSample> {
    const db = await openDb();
    const sample = await getRecord<SiteSample>(db, STORES.SAMPLES, sampleId);
    if (!sample) {
      throw new Error('نمونه یافت نشد');
    }
    const entry: SampleBreakTest = {
      ...breakTest,
      id: `brk-${Date.now()}`,
      testedAt: breakTest.testedAt || new Date().toISOString(),
    };
    const nextBreakTests = [...(sample.breakTests ?? []), entry];
    const plannedAges = sample.plannedAgeDays ?? [3, 7, 28];
    const allPlannedDone = plannedAges.every((age) =>
      nextBreakTests.some((bt) => bt.ageDays === age),
    );
    const updated: SiteSample = {
      ...sample,
      custodyStatus: allPlannedDone || entry.ageDays >= 28 ? 'TESTED' : sample.custodyStatus ?? 'RECEIVED_AT_LAB',
      breakTests: nextBreakTests,
    };
    await putRecord(db, STORES.SAMPLES, updated);
    return updated;
  },

  async markSampleCollected(sampleId: string, collectedAt?: string): Promise<SiteSample> {
    const db = await openDb();
    const sample = await getRecord<SiteSample>(db, STORES.SAMPLES, sampleId);
    if (!sample) {
      throw new Error('نمونه یافت نشد');
    }
    const updated: SiteSample = {
      ...sample,
      custodyStatus: 'RECEIVED_AT_LAB',
      collectedAt: collectedAt || new Date().toISOString(),
    };
    await putRecord(db, STORES.SAMPLES, updated);
    return updated;
  },

  async listReports(orderId?: string): Promise<SiteReport[]> {
    const db = await openDb();
    const all = await getAllRecords<SiteReport>(db, STORES.REPORTS);
    const rows = orderId ? all.filter((r) => r.orderId === orderId) : all;
    return rows.sort((a, b) => (b.reportedAt || '').localeCompare(a.reportedAt || ''));
  },

  async recordReport(payload: SiteReport): Promise<SiteReport> {
    const db = await openDb();
    const id = payload.id || payload.clientId || `rep-${Date.now()}`;
    const saved: SiteReport = {
      ...payload,
      id,
      clientId: payload.clientId || id,
      reportedAt: payload.reportedAt || new Date().toISOString(),
      isOfflineUnsent: false,
    };
    await putRecord(db, STORES.REPORTS, saved);
    if (payload.siteAssignmentId) {
      const as = await getRecord<SiteAssignment>(db, STORES.ASSIGNMENTS, payload.siteAssignmentId);
      if (as) {
        const stats = as.stats ?? { truckChecksCount: 0, samplesCount: 0, reportsCount: 0 };
        await putRecord(db, STORES.ASSIGNMENTS, {
          ...as,
          status: 'COMPLETED',
          stats: { ...stats, reportsCount: (stats.reportsCount || 0) + 1 },
        });
      }
    }
    return saved;
  },

  async listMyTasks(): Promise<{ data: WorkTask[]; total: number }> {
    const db = await openDb();
    const all = await getAllRecords<WorkTask>(db, STORES.TASKS);
    return { data: all, total: all.length };
  },

  async taskAction(
    id: string,
    action: 'start' | 'submit' | 'approve' | 'reject' | 'cancel' | 'reopen',
    note?: string,
  ): Promise<WorkTask> {
    const db = await openDb();
    const task = await getRecord<WorkTask>(db, STORES.TASKS, id);
    if (!task) throw new Error('کار یافت نشد');
    const statusMap: Record<typeof action, WorkTask['status']> = {
      start: 'IN_PROGRESS',
      submit: 'SUBMITTED',
      approve: 'APPROVED',
      reject: 'REJECTED',
      cancel: 'CANCELLED',
      reopen: 'TODO',
    };
    const updated: WorkTask = {
      ...task,
      status: statusMap[action],
      submissionNote: action === 'submit' ? note ?? task.submissionNote : task.submissionNote,
      reviewNote: action === 'reject' || action === 'approve' ? note ?? task.reviewNote : task.reviewNote,
    };
    await putRecord(db, STORES.TASKS, updated);
    return updated;
  },

  async listLetters(): Promise<{ data: WorkLetter[]; total: number }> {
    const db = await openDb();
    const all = await getAllRecords<WorkLetter>(db, STORES.LETTERS);
    return { data: all, total: all.length };
  },
};
