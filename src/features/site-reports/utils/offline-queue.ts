import { OfflineOutboxItem } from '../types';

const STORAGE_KEY = 'smartbeton_site_reports_offline_outbox';

export function getOfflineQueue(): OfflineOutboxItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOfflineQueue(items: OfflineOutboxItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent('smartbeton_offline_queue_changed', { detail: items.length }));
  } catch (err) {
    throw new Error(
      'حافظهٔ محلی مرورگر (آفلاین) پر شده است. لطفاً پس از اتصال اینترنت صف را ارسال کنید یا تعداد/حجم عکس‌ها را کاهش دهید.',
      { cause: err },
    );
  }
}

export function getPendingOutboxPayloads<T extends { orderId?: string | null; clientId?: string | null }>(
  type: OfflineOutboxItem['type'],
  orderId?: string,
): Array<T & { isOfflineUnsent: true }> {
  return getOfflineQueue()
    .filter((item) => item.type === type)
    .map((item) => ({ ...(item.payload as T), isOfflineUnsent: true as const }))
    .filter((payload) => !orderId || payload.orderId === orderId);
}

export function enqueueOfflineItem(
  type: OfflineOutboxItem['type'],
  endpoint: string,
  payload: Record<string, unknown>,
): OfflineOutboxItem {
  const clientId = `off_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const item: OfflineOutboxItem = {
    id: clientId,
    clientId,
    type,
    endpoint,
    payload: type === 'checklist' ? { ...payload } : { ...payload, clientId },
    createdAt: new Date().toISOString(),
    retryCount: 0,
    status: 'PENDING',
  };

  const current = getOfflineQueue();
  current.push(item);
  saveOfflineQueue(current);
  return item;
}

export function removeOfflineItem(clientId: string): void {
  const current = getOfflineQueue().filter((i) => i.clientId !== clientId);
  saveOfflineQueue(current);
}

export async function processOfflineQueue(
  sendRequestFn: (endpoint: string, data: Record<string, unknown>, type: OfflineOutboxItem['type']) => Promise<unknown>,
): Promise<{ synced: number; failed: number }> {
  if (typeof window === 'undefined' || !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }

  const items = getOfflineQueue();
  if (items.length === 0) return { synced: 0, failed: 0 };

  let synced = 0;
  let failed = 0;
  const remaining: OfflineOutboxItem[] = [];

  for (const item of items) {
    try {
      await sendRequestFn(item.endpoint, item.payload, item.type);
      synced++;
    } catch {
      item.retryCount += 1;
      item.status = 'FAILED';
      remaining.push(item);
      failed++;
    }
  }

  saveOfflineQueue(remaining);
  return { synced, failed };
}
