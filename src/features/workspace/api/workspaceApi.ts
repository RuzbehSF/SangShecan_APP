import { apiClient, isLocalDemoMode } from '@/shared/api/client';
import { demoDb } from '@/shared/db/demoDb';
import { ApiResponse } from '@/shared/api/types';

export type WorkTaskStatus = 'TODO' | 'IN_PROGRESS' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'OVERDUE';
export type WorkTaskPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

type Person = { id: string; firstName?: string; lastName?: string; email?: string };

export type WorkTask = {
  id: string;
  title: string;
  description?: string | null;
  assignedToId: string;
  assignedToRoleCode?: string | null;
  assignedTo?: Person | null;
  createdById: string;
  createdBy?: Person | null;
  status: WorkTaskStatus;
  priority: WorkTaskPriority;
  dueAt?: string | null;
  submittedAt?: string | null;
  submissionNote?: string | null;
  reviewedAt?: string | null;
  reviewNote?: string | null;
  linkRoute?: string | null;
  createdAt: string;
};

export type WorkLetterKind = 'WORK_REPORT' | 'PERFORMANCE_REPORT' | 'MEMO' | 'REQUEST' | 'OTHER' | 'INQUIRY';

export type WorkLetter = {
  id: string;
  letterNumber: string;
  subject: string;
  body: string;
  kind: WorkLetterKind;
  fromId: string;
  from?: Person | null;
  recipients: Array<{ userId: string; readAt: string | null; archivedAt: string | null }>;
  orderReference?: string | null;
  createdAt: string;
};

const B = '/workspace';

export const workspaceApi = {
  summary: async () => {
    const res = await apiClient.get<ApiResponse<{ openTasks: number; unreadLetters: number }>>(`${B}/summary`);
    return res.data.data;
  },

  listMyTasks: async (params?: { status?: string; source?: string; page?: number; limit?: number }) => {
    if (isLocalDemoMode()) return demoDb.listMyTasks();
    const res = await apiClient.get<ApiResponse<{ data: WorkTask[]; total: number }>>(`${B}/tasks/mine`, { params });
    return res.data.data;
  },
  listTasks: async (params?: { box?: string; status?: string }) => {
    const res = await apiClient.get<ApiResponse<{ data: WorkTask[]; total: number }>>(`${B}/tasks`, { params });
    return res.data.data;
  },
  createTask: async (dto: {
    title: string;
    description?: string;
    assignedToId: string;
    assignedToRoleCode?: string;
    priority?: WorkTaskPriority;
    dueAt?: string;
    linkRoute?: string;
  }) => {
    const res = await apiClient.post<ApiResponse<WorkTask>>(`${B}/tasks`, dto);
    return res.data.data;
  },
  taskAction: async (id: string, action: 'start' | 'submit' | 'approve' | 'reject' | 'cancel' | 'reopen', note?: string) => {
    if (isLocalDemoMode()) return demoDb.taskAction(id, action, note);
    const res = await apiClient.post<ApiResponse<WorkTask>>(`${B}/tasks/${id}/${action}`, { note });
    return res.data.data;
  },

  listLetters: async (params?: { box?: 'inbox' | 'sent'; kind?: string }) => {
    if (isLocalDemoMode()) return demoDb.listLetters();
    const res = await apiClient.get<ApiResponse<{ data: WorkLetter[]; total: number }>>(`${B}/letters`, { params });
    return res.data.data;
  },
  getLetter: async (id: string) => {
    const res = await apiClient.get<ApiResponse<WorkLetter>>(`${B}/letters/${id}`);
    return res.data.data;
  },
  createLetter: async (dto: {
    subject: string;
    body: string;
    kind?: WorkLetterKind;
    recipientIds: string[];
    orderReference?: string;
  }) => {
    const res = await apiClient.post<ApiResponse<WorkLetter>>(`${B}/letters`, dto);
    return res.data.data;
  },
  markRead: async (id: string) => {
    const res = await apiClient.post<ApiResponse<WorkLetter>>(`${B}/letters/${id}/read`, {});
    return res.data.data;
  },
};
