import React, { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import {
  getPrecisionPalette,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import {
  notifyOcrQueueChanged,
  OCR_QUEUE_CHANGED_EVENT,
  processOcrQueueOnce,
} from '../ocrQueueWorker';
import { getDocumentFileStore } from '../storage/documentFileStore';
import { getOcrQueueRepository } from '../storage/ocrQueueRepository';
import type { OcrDocumentType, OcrScanJob } from '../types';

interface Props {
  docTypes: OcrDocumentType[];
  orderId?: string;
  onOpenJob: (job: OcrScanJob) => void;
}

const DOC_LABELS: Record<OcrDocumentType, string> = {
  ORDER_MIX_DESIGN: 'طرح اختلاط / سفارش',
  BATCH_TICKET_TRUCKS: 'قبض باسکول / تراک',
  FRESH_CONCRETE_LOG: 'برگه کنترل بتن',
  LAB_BREAK_SHEET: 'برگه شکست جک',
  PRE_POUR_DISPATCH_CHECKLIST: 'چک‌لیست اعزام و پیش از بتن‌ریزی',
  SITE_SAMPLING_LOG: 'برگه نمونه‌گیری کارگاه',
  LAB_DAILY_BREAK_LOG: 'دفتر روزانه شکست جک',
  SITE_FINAL_REPORT: 'برگه گزارش نهایی کارگاه',
  DISPATCH_SCHEDULE: 'برنامه زمان‌بندی ارسال بتن',
  PROJECT_BREAK_LEDGER: 'دفتر شکست مقاومت فشاری پروژه‌ها',
};

export function OcrQueueBanner({ docTypes, orderId, onOpenJob }: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  const [jobs, setJobs] = useState<OcrScanJob[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);

  const docTypesKey = docTypes.join(',');

  const loadJobs = useCallback(async () => {
    try {
      const repo = getOcrQueueRepository();
      const rows = await repo.list({
        statuses: ['QUEUED', 'PROCESSING', 'NEEDS_REVIEW', 'FAILED'],
        docTypes,
        orderId,
      });
      setJobs(rows);
    } catch {
      // Ignore transient load error if storage unavailable
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docTypesKey, orderId]);

  useEffect(() => {
    void loadJobs();
    const handler = () => {
      void loadJobs();
    };
    window.addEventListener(OCR_QUEUE_CHANGED_EVENT, handler);
    return () => {
      window.removeEventListener(OCR_QUEUE_CHANGED_EVENT, handler);
    };
  }, [loadJobs]);

  if (jobs.length === 0) {
    return null;
  }

  const readyCount = jobs.filter((j) => j.status === 'NEEDS_REVIEW').length;
  const queuedCount = jobs.filter((j) => j.status === 'QUEUED' || j.status === 'PROCESSING').length;
  const failedCount = jobs.filter((j) => j.status === 'FAILED').length;

  const handleProcessQueue = async () => {
    setBusy(true);
    try {
      const res = await processOcrQueueOnce();
      if (res.succeeded > 0) {
        toast.success(`${toPersianNumber(res.succeeded)} برگه آماده بازبینی شد`);
      } else if (res.deferred > 0) {
        toast.warning('اتصال سرور برقرار نیست؛ برگه‌ها در صف باقی ماندند');
      }
    } finally {
      setBusy(false);
      await loadJobs();
    }
  };

  const handleManualRetry = async (job: OcrScanJob) => {
    setBusy(true);
    try {
      const repo = getOcrQueueRepository();
      await repo.resetForManualRetry(job.id);
      notifyOcrQueueChanged();
      await processOcrQueueOnce();
    } finally {
      setBusy(false);
      await loadJobs();
    }
  };

  const handleDeleteJob = async (job: OcrScanJob) => {
    const repo = getOcrQueueRepository();
    const fileStore = getDocumentFileStore();
    await fileStore.remove(job.filePath).catch(() => {});
    await repo.deleteJob(job.id);
    notifyOcrQueueChanged();
    toast.success('برگه از صف حذف شد');
  };

  return (
    <Box
      dir="rtl"
      sx={{
        p: 1.25,
        borderRadius: '12px',
        bgcolor: p.surfaceSubtle,
        border: `1px solid ${failedCount > 0 ? p.tones.danger.border : readyCount > 0 ? p.tones.success.border : p.tones.brand.border}`,
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={0.75}>
        <Stack direction="row" spacing={0.5} alignItems="center" flexWrap="wrap" useFlexGap>
          <Iconify icon="ph:sparkle-fill" width={16} sx={{ color: p.tones.brand.fg }} />
          <Typography variant="caption" fontWeight={800} sx={{ color: p.textPrimary }}>
            صف استخراج هوشمند:
          </Typography>
          {readyCount > 0 && (
            <PrecisionStatusPill
              label={`آماده بازبینی (${toPersianNumber(readyCount)})`}
              tone="success"
              isDark={isDark}
              dense
            />
          )}
          {queuedCount > 0 && (
            <PrecisionStatusPill
              label={`در صف ارسال (${toPersianNumber(queuedCount)})`}
              tone="warning"
              isDark={isDark}
              dense
            />
          )}
          {failedCount > 0 && (
            <PrecisionStatusPill
              label={`خطا (${toPersianNumber(failedCount)})`}
              tone="danger"
              isDark={isDark}
              dense
            />
          )}
        </Stack>

        <Stack direction="row" spacing={0.5} alignItems="center">
          {queuedCount > 0 && (
            <Button
              size="small"
              variant="outlined"
              disabled={busy}
              onClick={() => void handleProcessQueue()}
              sx={{ ...precisionSecondaryButtonSx(p), minHeight: 28, px: 1, fontSize: 12.5 }}
            >
              پردازش صف
            </Button>
          )}
          <Button
            size="small"
            variant="text"
            onClick={() => setExpanded((prev) => !prev)}
            endIcon={<Iconify icon={expanded ? 'ph:caret-up' : 'ph:caret-down'} width={14} />}
            sx={{ minHeight: 28, px: 0.75, fontSize: 12.5, fontWeight: 700, color: p.tones.brand.fg }}
          >
            {expanded ? 'بستن لیست' : 'مشاهده'}
          </Button>
        </Stack>
      </Stack>

      <Collapse in={expanded}>
        <Stack spacing={0.75} sx={{ mt: 1, pt: 1, borderTop: `1px solid ${p.border}` }}>
          {jobs.map((job) => (
            <Box
              key={job.id}
              sx={{
                p: 0.9,
                borderRadius: '10px',
                bgcolor: p.surface,
                border: `1px solid ${p.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                flexWrap: 'wrap',
              }}
            >
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="caption" fontWeight={800} sx={{ color: p.textPrimary, display: 'block' }}>
                  {DOC_LABELS[job.docType]}
                </Typography>
                <Typography variant="caption" sx={{ color: p.textMuted, fontSize: 12 }}>
                  {job.status === 'NEEDS_REVIEW'
                    ? 'استخراج انجام شد — منتظر تأیید انسانی'
                    : job.status === 'FAILED'
                      ? job.errorMessage || 'خطا در پردازش تصویر'
                      : job.status === 'PROCESSING'
                        ? 'در حال ارسال به سرویس OCR...'
                        : job.errorMessage || 'ذخیره در صف آفلاین'}
                </Typography>
              </Box>

              <Stack direction="row" spacing={0.5} alignItems="center">
                {job.status === 'NEEDS_REVIEW' && (
                  <Button
                    size="small"
                    variant="contained"
                    onClick={() => onOpenJob(job)}
                    sx={{ ...precisionPrimaryButtonSx(p), minHeight: 28, px: 1.1, fontSize: 12.5 }}
                  >
                    بازبینی و ثبت
                  </Button>
                )}
                {job.status === 'FAILED' && (
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={busy}
                    onClick={() => void handleManualRetry(job)}
                    sx={{ ...precisionSecondaryButtonSx(p), minHeight: 28, px: 1, fontSize: 12.5 }}
                  >
                    تلاش مجدد
                  </Button>
                )}
                <IconButton
                  size="small"
                  color="error"
                  onClick={() => void handleDeleteJob(job)}
                  aria-label="حذف از صف"
                >
                  <Iconify icon="ph:trash" width={15} />
                </IconButton>
              </Stack>
            </Box>
          ))}
        </Stack>
      </Collapse>
    </Box>
  );
}
