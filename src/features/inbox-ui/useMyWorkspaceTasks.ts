'use client';

import { useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import { toast } from 'sonner';

import { useAuthContext } from '@/components/ui/auth/hooks';
import { notifyApiError } from '@/shared/api/parse-api-error';
import { workspaceApi, WorkTask, WorkTaskPriority } from '@/features/workspace/api/workspaceApi';

export const MY_TASKS_SWR_KEY = '/workspace/tasks/mine';

const PRIORITY_RANK: Record<WorkTaskPriority, number> = {
  URGENT: 4,
  HIGH: 3,
  NORMAL: 2,
  LOW: 1,
};

export function isWorkTaskOverdue(task: WorkTask): boolean {
  if (task.status === 'OVERDUE') return true;
  if (!task.dueAt) return false;
  if (task.status === 'APPROVED' || task.status === 'REJECTED' || task.status === 'CANCELLED') {
    return false;
  }
  return new Date(task.dueAt).getTime() < Date.now();
}

export function isWorkTaskActionable(task: WorkTask, currentUserId?: string): boolean {
  if (
    task.status === 'TODO' ||
    task.status === 'IN_PROGRESS' ||
    task.status === 'REJECTED' ||
    task.status === 'OVERDUE'
  ) {
    return true;
  }
  return task.status === 'SUBMITTED' && Boolean(currentUserId) && task.createdById === currentUserId;
}

function sortTasksForQueue(tasks: WorkTask[]): WorkTask[] {
  return [...tasks].sort((a, b) => {
    const overdueDiff = Number(isWorkTaskOverdue(b)) - Number(isWorkTaskOverdue(a));
    if (overdueDiff !== 0) return overdueDiff;
    const priorityDiff = (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
    if (priorityDiff !== 0) return priorityDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });
}

/** Shared SWR hook for the logged-in user's assigned/role/department cartable tasks. */
export function useMyWorkspaceTasks(enabled = true) {
  const { user } = useAuthContext();
  const currentUserId = user?.id;
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, error, isLoading, mutate } = useSWR(
    enabled && user ? MY_TASKS_SWR_KEY : null,
    () => workspaceApi.listMyTasks(),
    {
      refreshInterval: 45000,
      revalidateOnFocus: true,
    },
  );

  const allTasks = useMemo(() => sortTasksForQueue(data?.data || []), [data?.data]);
  const openTasks = useMemo(
    () => allTasks.filter((t) => isWorkTaskActionable(t, currentUserId)),
    [allTasks, currentUserId],
  );
  const overdueCount = useMemo(
    () => openTasks.filter((t) => isWorkTaskOverdue(t)).length,
    [openTasks],
  );

  const runAction = useCallback(
    async (
      task: WorkTask,
      action: 'start' | 'submit' | 'approve' | 'reject' | 'cancel' | 'reopen',
      note?: string,
    ) => {
      setBusyId(task.id);
      try {
        await workspaceApi.taskAction(task.id, action, note);
        toast.success('وضعیت کار به‌روزرسانی شد');
        await mutate();
        return true;
      } catch (err) {
        notifyApiError(err, 'خطا در به‌روزرسانی وضعیت کار');
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [mutate],
  );

  return {
    currentUserId,
    allTasks,
    openTasks,
    overdueCount,
    isLoading,
    error,
    busyId,
    mutate,
    runAction,
  };
}
