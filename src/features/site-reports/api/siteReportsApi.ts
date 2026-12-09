import { apiClient, isLocalDemoMode } from '@/shared/api/client';
import { demoDb, type CreateLocalOrderInput } from '@/shared/db/demoDb';
import {
  EligibleSiteOrder,
  PrePourChecklist,
  SampleBreakTest,
  SiteAssignment,
  SiteExpertPersonnel,
  SiteOrderQcSummary,
  SiteReport,
  SiteSample,
  TruckCheck,
} from '../types';
import {
  enqueueOfflineItem,
  getOfflineQueue,
  getPendingOutboxPayloads,
  processOfflineQueue,
} from '../utils/offline-queue';

const CACHED_ASSIGNMENTS_KEY = 'smartbeton_cached_site_assignments';

function patchCachedAssignment(
  assignmentId: string,
  updater: (current: SiteAssignment) => SiteAssignment,
): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = localStorage.getItem(CACHED_ASSIGNMENTS_KEY);
    if (!raw) return;
    const list = JSON.parse(raw) as SiteAssignment[];
    if (!Array.isArray(list)) return;
    const updated = list.map((item) => (item.id === assignmentId ? updater(item) : item));
    localStorage.setItem(CACHED_ASSIGNMENTS_KEY, JSON.stringify(updated));
  } catch {
    // ignore cache update error
  }
}

function mergePendingByClientId<T extends { clientId?: string | null }>(
  serverRows: T[],
  pendingRows: Array<T & { isOfflineUnsent: true }>,
): T[] {
  if (pendingRows.length === 0) return serverRows;
  const serverClientIds = new Set(serverRows.map((r) => r.clientId).filter(Boolean));
  const missingPending = pendingRows.filter((p) => !p.clientId || !serverClientIds.has(p.clientId));
  return [...missingPending.reverse(), ...serverRows];
}

function unwrap<T>(res: { data: { data?: T } | T }): T {
  const body = res.data as { data?: T } | T;
  if (body && typeof body === 'object' && 'data' in body && body.data !== undefined) {
    return body.data;
  }
  return body as T;
}

function shouldQueueOffline(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  if (typeof err === 'object' && err !== null && !('response' in err && (err as { response?: unknown }).response)) {
    return true;
  }
  return false;
}

export const siteReportsApi = {
  // Supervisor management endpoints
  listExperts: async (): Promise<SiteExpertPersonnel[]> => {
    const res = await apiClient.get('/site-reports/experts');
    const data = unwrap<SiteExpertPersonnel[]>(res);
    return Array.isArray(data) ? data : [];
  },

  listEligibleOrders: async (params?: {
    date?: string;
    search?: string;
    assignmentFilter?: 'all' | 'assigned' | 'unassigned';
  }): Promise<EligibleSiteOrder[]> => {
    const res = await apiClient.get('/site-reports/assignments/eligible-orders', { params });
    const data = unwrap<EligibleSiteOrder[]>(res);
    return Array.isArray(data) ? data : [];
  },

  createAssignment: async (dto: {
    orderId: string;
    orderScheduleId?: string;
    assignedUserId: string;
    assignedDate: string;
    scheduledTime?: string;
    notes?: string;
  }): Promise<SiteAssignment> => {
    const res = await apiClient.post('/site-reports/assignments', dto);
    return unwrap<SiteAssignment>(res);
  },

  updateAssignment: async (
    id: string,
    dto: {
      assignedUserId?: string;
      assignedDate?: string;
      scheduledTime?: string | null;
      status?: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
      notes?: string | null;
    },
  ): Promise<SiteAssignment> => {
    const res = await apiClient.patch(`/site-reports/assignments/${id}`, dto);
    return unwrap<SiteAssignment>(res);
  },

  createLocalOrder: async (dto: CreateLocalOrderInput): Promise<SiteAssignment> => {
    return demoDb.createLocalOrder(dto);
  },

  appendDispatchedTrucks: async (
    assignmentId: string,
    trucks: SiteAssignment['dispatchedTrucks'],
  ): Promise<SiteAssignment> => {
    return demoDb.appendDispatchedTrucks(assignmentId, trucks ?? []);
  },

  deleteAssignment: async (id: string): Promise<{ deleted: boolean; id: string }> => {
    if (isLocalDemoMode()) {
      await demoDb.deleteAssignment(id);
      return { deleted: true, id };
    }
    const res = await apiClient.delete(`/site-reports/assignments/${id}`);
    return unwrap<{ deleted: boolean; id: string }>(res);
  },

  autoDistribute: async (date: string): Promise<{ distributedCount: number }> => {
    const res = await apiClient.post('/site-reports/assignments/auto-distribute', { date });
    return unwrap<{ distributedCount: number }>(res);
  },

  getOrderSummary: async (orderId: string): Promise<SiteOrderQcSummary> => {
    const res = await apiClient.get(`/site-reports/orders/${orderId}/summary`);
    return unwrap<SiteOrderQcSummary>(res);
  },

  // Assignments
  listAssignments: async (params?: {
    date?: string;
    range?: 'today' | 'upcoming' | 'all';
    orderId?: string;
    assignedUserId?: string;
    status?: string;
  }): Promise<SiteAssignment[]> => {
    if (isLocalDemoMode()) {
      return demoDb.listAssignments(params);
    }
    try {
      const res = await apiClient.get('/site-reports/assignments', { params });
      const data = unwrap<SiteAssignment[]>(res);
      if (Array.isArray(data)) {
        if (!params?.orderId && (!params?.range || params.range === 'today' || params.range === 'upcoming')) {
          try {
            localStorage.setItem(CACHED_ASSIGNMENTS_KEY, JSON.stringify(data));
          } catch {}
        }
        return data;
      }
      return [];
    } catch (err) {
      if (shouldQueueOffline(err) && typeof window !== 'undefined') {
        const cached = localStorage.getItem(CACHED_ASSIGNMENTS_KEY);
        if (cached) return JSON.parse(cached);
      }
      throw err;
    }
  },

  getTodayAssignments: async (date?: string): Promise<SiteAssignment[]> => {
    try {
      return await siteReportsApi.listAssignments({ date, range: date ? undefined : 'today' });
    } catch {
      if (typeof window !== 'undefined') {
        const cached = localStorage.getItem(CACHED_ASSIGNMENTS_KEY);
        if (cached) return JSON.parse(cached);
      }
      return [];
    }
  },

  updateChecklist: async (
    assignmentId: string,
    checklist: Partial<PrePourChecklist>,
    status?: string,
  ): Promise<SiteAssignment> => {
    if (isLocalDemoMode()) {
      return demoDb.updateChecklist(assignmentId, checklist, status);
    }
    try {
      const res = await apiClient.patch(`/site-reports/assignments/${assignmentId}/checklist`, {
        checklist,
        status,
      });
      return unwrap<SiteAssignment>(res);
    } catch (err) {
      if (!shouldQueueOffline(err)) throw err;
      enqueueOfflineItem('checklist', `/site-reports/assignments/${assignmentId}/checklist`, {
        checklist,
        status,
      });
      patchCachedAssignment(assignmentId, (current) => ({
        ...current,
        checklistPrePour: { ...current.checklistPrePour, ...checklist } as PrePourChecklist,
        status:
          current.status === 'COMPLETED'
            ? 'COMPLETED'
            : ((status as SiteAssignment['status']) || 'IN_PROGRESS'),
      }));
      return {
        id: assignmentId,
        checklistPrePour: checklist as PrePourChecklist,
        status: (status as SiteAssignment['status']) || 'IN_PROGRESS',
      } as SiteAssignment;
    }
  },

  // Truck checks
  recordTruckCheck: async (payload: TruckCheck): Promise<TruckCheck> => {
    if (isLocalDemoMode()) {
      return demoDb.recordTruckCheck(payload);
    }
    const clientId = payload.clientId || `tc_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const fullPayload = { ...payload, clientId };

    try {
      const res = await apiClient.post('/site-reports/truck-checks', fullPayload);
      return unwrap<TruckCheck>(res);
    } catch (err) {
      if (!shouldQueueOffline(err)) throw err;
      enqueueOfflineItem('truck-check', '/site-reports/truck-checks', fullPayload as Record<string, unknown>);
      return { ...fullPayload, isOfflineUnsent: true };
    }
  },

  listTruckChecks: async (orderId?: string): Promise<TruckCheck[]> => {
    if (isLocalDemoMode()) {
      return demoDb.listTruckChecks(orderId);
    }
    const pending = getPendingOutboxPayloads<TruckCheck>('truck-check', orderId);
    try {
      const res = await apiClient.get('/site-reports/truck-checks', {
        params: orderId ? { orderId } : undefined,
      });
      const data = unwrap<TruckCheck[]>(res);
      return mergePendingByClientId(Array.isArray(data) ? data : [], pending);
    } catch {
      return pending.reverse();
    }
  },

  // Samples
  recordSample: async (payload: SiteSample): Promise<SiteSample> => {
    if (isLocalDemoMode()) {
      return demoDb.recordSample(payload);
    }
    const clientId = payload.clientId || `samp_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const fullPayload = { ...payload, clientId };

    try {
      const res = await apiClient.post('/site-reports/samples', fullPayload);
      return unwrap<SiteSample>(res);
    } catch (err) {
      if (!shouldQueueOffline(err)) throw err;
      enqueueOfflineItem('sample', '/site-reports/samples', fullPayload as Record<string, unknown>);
      return { ...fullPayload, isOfflineUnsent: true };
    }
  },

  listSamples: async (orderId?: string): Promise<SiteSample[]> => {
    if (isLocalDemoMode()) {
      return demoDb.listSamples(orderId);
    }
    const pending = getPendingOutboxPayloads<SiteSample>('sample', orderId);
    try {
      const res = await apiClient.get('/site-reports/samples', {
        params: orderId ? { orderId } : undefined,
      });
      const data = unwrap<SiteSample[]>(res);
      return mergePendingByClientId(Array.isArray(data) ? data : [], pending);
    } catch {
      return pending.reverse();
    }
  },

  addSampleBreakTest: async (
    sampleId: string,
    breakTest: Omit<SampleBreakTest, 'id' | 'testedAt'> & { testedAt?: string },
  ): Promise<SiteSample> => {
    return demoDb.addSampleBreakTest(sampleId, breakTest);
  },

  markSampleCollected: async (sampleId: string, collectedAt?: string): Promise<SiteSample> => {
    return demoDb.markSampleCollected(sampleId, collectedAt);
  },

  // Reports
  recordReport: async (payload: SiteReport): Promise<SiteReport> => {
    if (isLocalDemoMode()) {
      return demoDb.recordReport(payload);
    }
    const clientId = payload.clientId || `rep_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const fullPayload = { ...payload, clientId };

    try {
      const res = await apiClient.post('/site-reports/reports', fullPayload);
      return unwrap<SiteReport>(res);
    } catch (err) {
      if (!shouldQueueOffline(err)) throw err;
      enqueueOfflineItem('report', '/site-reports/reports', fullPayload as Record<string, unknown>);
      if (payload.siteAssignmentId) {
        patchCachedAssignment(payload.siteAssignmentId, (current) => ({
          ...current,
          status: 'COMPLETED',
        }));
      }
      return { ...fullPayload, isOfflineUnsent: true };
    }
  },

  listReports: async (orderId?: string): Promise<SiteReport[]> => {
    if (isLocalDemoMode()) {
      return demoDb.listReports(orderId);
    }
    const pending = getPendingOutboxPayloads<SiteReport>('report', orderId);
    try {
      const res = await apiClient.get('/site-reports/reports', {
        params: orderId ? { orderId } : undefined,
      });
      const data = unwrap<SiteReport[]>(res);
      return mergePendingByClientId(Array.isArray(data) ? data : [], pending);
    } catch {
      return pending.reverse();
    }
  },

  // Offline sync
  syncQueue: async () => {
    return processOfflineQueue(async (endpoint, data, type) => {
      if (type === 'checklist') {
        return apiClient.patch(endpoint, data);
      }
      return apiClient.post(endpoint, data);
    });
  },

  getQueueCount: (): number => {
    return getOfflineQueue().length;
  },
};
