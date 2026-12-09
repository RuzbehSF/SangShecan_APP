import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import {
  DocumentOcrModal,
  mapBatchTicketToDispatchedTrucks,
  mapDispatchScheduleToOrderInputs,
  mapFreshConcreteToTruckChecks,
  mapLabBreakSheetToBreakTestDraft,
  mapLabDailyBreakLogToGroupedDrafts,
  mapOrderMixDesignToOrderDraft,
  mapPrePourDispatchChecklistToDraft,
  mapProjectBreakLedgerToImportPlan,
  mapSiteFinalReportToDraft,
  mapSiteSamplingLogToSampleDrafts,
  OcrQueueBanner,
  parseJalaliDateToIsoDate,
  type DocumentOcrApplyPayload,
  type IncomingOcrPayload,
  type OcrDocumentType,
} from '@/features/document-ocr';
import { TenantInfoAlert } from '@/features/tenant-panel/components/TenantInfoAlert';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { toEnglishNumber, toPersianNumber } from '@/lib/utils/persian-utils';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { getPrecisionPalette } from '@/shared/theme/precision-ui';
import { siteReportsApi } from '../api/siteReportsApi';
import type { DispatchedTruckSummary, PrePourChecklist, SiteAssignment, SiteSample } from '../types';
import { parseTargetStrengthMpa } from '../utils/qcCalculations';

interface Props {
  assignments: SiteAssignment[];
  selectedAssignment: SiteAssignment | null;
  samples: SiteSample[];
  onDataImported: () => Promise<void> | void;
  incomingOcr?: IncomingOcrPayload | null;
  onIncomingOcrConsumed?: (token: string) => void;
}

interface DocCardConfig {
  docType: OcrDocumentType;
  title: string;
  subtitle: string;
  icon: string;
  badge: string;
}

const ALL_10_DOC_TYPES: OcrDocumentType[] = [
  'DISPATCH_SCHEDULE',
  'PROJECT_BREAK_LEDGER',
  'ORDER_MIX_DESIGN',
  'LAB_DAILY_BREAK_LOG',
  'BATCH_TICKET_TRUCKS',
  'PRE_POUR_DISPATCH_CHECKLIST',
  'FRESH_CONCRETE_LOG',
  'SITE_SAMPLING_LOG',
  'LAB_BREAK_SHEET',
  'SITE_FINAL_REPORT',
];

const FACTORY_MULTI_PROJECT_CARDS: DocCardConfig[] = [
  {
    docType: 'DISPATCH_SCHEDULE',
    title: 'برنامه زمان‌بندی ارسال بتن',
    subtitle: 'ثبت خودکار همه سفارش‌های روزانه، متراژ و عیار کارخانه',
    icon: 'ph:calendar-blank-fill',
    badge: 'ورود گروهی سفارش',
  },
  {
    docType: 'PROJECT_BREAK_LEDGER',
    title: 'دفتر گزارش شکست پروژه‌ها',
    subtitle: 'ثبت نمونه‌ها و نتایج شکست ۷ و ۲۸ روزه از دفتر کارخانه',
    icon: 'ph:flask-fill',
    badge: 'دفتر چندپروژه‌ای',
  },
  {
    docType: 'ORDER_MIX_DESIGN',
    title: 'برگه سفارش و طرح اختلاط',
    subtitle: 'ایجاد یک سفارش جدید از روی برگه کاغذی طرح اختلاط',
    icon: 'ph:factory-fill',
    badge: 'طرح اختلاط',
  },
  {
    docType: 'LAB_DAILY_BREAK_LOG',
    title: 'دفتر روزانه شکست جک',
    subtitle: 'ثبت گروهی نتایج شکست روزانه روی نمونه‌های موجود',
    icon: 'ph:flask-fill',
    badge: 'آزمایشگاه',
  },
];

const SINGLE_ORDER_ARCHIVE_CARDS: DocCardConfig[] = [
  {
    docType: 'BATCH_TICKET_TRUCKS',
    title: 'قبض باسکول / بارنامه تراک‌ها',
    subtitle: 'افزودن پلاک تراک‌ها، راننده و حجم به سفارش انتخاب‌شده',
    icon: 'ph:factory-fill',
    badge: 'تراک‌میکسر',
  },
  {
    docType: 'PRE_POUR_DISPATCH_CHECKLIST',
    title: 'چک‌لیست اعزام و پیش از بتن‌ریزی',
    subtitle: 'ثبت ابزار اعزام و تیک‌های آماده به کار کارگاه',
    icon: 'ph:check-circle-fill',
    badge: 'چک‌لیست',
  },
  {
    docType: 'FRESH_CONCRETE_LOG',
    title: 'برگه کنترل بتن تازه (اسلامپ و دما)',
    subtitle: 'ثبت ردیف‌های کنترل تراک‌ها، آب اضافه‌شده و اسلامپ',
    icon: 'ph:drop-fill',
    badge: 'کنترل کارگاه',
  },
  {
    docType: 'SITE_SAMPLING_LOG',
    title: 'برگه نمونه‌گیری کارگاه',
    subtitle: 'ثبت سری نمونه‌های مکعبی یا استوانه‌ای گرفته‌شده در پروژه',
    icon: 'ph:cube-fill',
    badge: 'نمونه‌گیری',
  },
  {
    docType: 'LAB_BREAK_SHEET',
    title: 'برگه شکست تک‌نمونه',
    subtitle: 'ثبت آزمایش مقاومت ۳، ۷ یا ۲۸ روزه یک نمونه',
    icon: 'ph:flask-fill',
    badge: 'تک‌نمونه',
  },
  {
    docType: 'SITE_FINAL_REPORT',
    title: 'برگه گزارش نهایی کارگاه',
    subtitle: 'ثبت متراژ تحویلی، افزودنی‌ها و جمع‌بندی نهایی سفارش',
    icon: 'ph:file-text-fill',
    badge: 'گزارش نهایی',
  },
];

function normalizeKey(value?: string | null): string {
  return toEnglishNumber((value ?? '').trim()).toLowerCase().replace(/\s+/g, ' ');
}

export function PaperArchiveOcrHub({
  assignments,
  selectedAssignment,
  samples,
  onDataImported,
  incomingOcr,
  onIncomingOcrConsumed,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const consumedTokenRef = useRef<string | null>(null);

  const [targetAssignmentId, setTargetAssignmentId] = useState<string>(
    selectedAssignment?.id ?? assignments[0]?.id ?? '',
  );
  const [ocrOpen, setOcrOpen] = useState(false);
  const [activeDocType, setActiveDocType] = useState<OcrDocumentType>('DISPATCH_SCHEDULE');
  const [ocrJobId, setOcrJobId] = useState<string | undefined>(undefined);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (selectedAssignment?.id) {
      setTargetAssignmentId(selectedAssignment.id);
    } else if (!targetAssignmentId && assignments[0]?.id) {
      setTargetAssignmentId(assignments[0].id);
    }
  }, [selectedAssignment?.id, assignments, targetAssignmentId]);

  const targetAssignment = useMemo(
    () => assignments.find((a) => a.id === targetAssignmentId) ?? null,
    [assignments, targetAssignmentId],
  );

  const openScanner = (docType: OcrDocumentType, jobId?: string) => {
    setActiveDocType(docType);
    setOcrJobId(jobId);
    setOcrOpen(true);
  };

  const handleApply = useCallback(async (result: DocumentOcrApplyPayload) => {
    setImporting(true);
    try {
      const { validated } = result;

      if (validated.docType === 'DISPATCH_SCHEDULE') {
        const orderInputs = mapDispatchScheduleToOrderInputs(validated);
        for (const input of orderInputs) {
          await siteReportsApi.createLocalOrder(input);
        }
        await onDataImported();
        toast.success(`${toPersianNumber(orderInputs.length)} سفارش از برنامه ارسال بتن ثبت شد`);
        return;
      }

      if (validated.docType === 'PROJECT_BREAK_LEDGER') {
        const plan = mapProjectBreakLedgerToImportPlan(validated);
        const assignmentPool = [...assignments];
        const samplePool = [...samples];
        let createdOrders = 0;
        let createdSamples = 0;
        let recordedBreaks = 0;

        for (const item of plan) {
          const normSampleCode = normalizeKey(item.sampleNumber);
          let matchedSample = samplePool.find(
            (s) => normalizeKey(s.sampleCode) === normSampleCode,
          );

          if (!matchedSample) {
            const targetCustomer = normalizeKey(item.orderInput.customerName);
            const targetDate = item.orderInput.assignedDate;
            let matchedOrder = assignmentPool.find((as) => {
              const cust = normalizeKey(
                as.orderSummary?.customerName || as.order?.customer?.name,
              );
              const dateMatches = !targetDate || as.assignedDate === targetDate;
              return cust === targetCustomer && dateMatches;
            });

            if (!matchedOrder) {
              matchedOrder = await siteReportsApi.createLocalOrder(item.orderInput);
              assignmentPool.push(matchedOrder);
              createdOrders += 1;
            }

            matchedSample = await siteReportsApi.recordSample({
              ...item.sampleDraft,
              orderId: matchedOrder.orderId,
              siteAssignmentId: matchedOrder.id,
            });
            samplePool.push(matchedSample);
            createdSamples += 1;
          }

          if (matchedSample.id) {
            const sampleId = matchedSample.id;
            const existingAges = new Set(
              (matchedSample.breakTests ?? []).map((bt) => bt.ageDays),
            );
            for (const bt of item.breakTests) {
              if (!existingAges.has(bt.ageDays)) {
                matchedSample = await siteReportsApi.addSampleBreakTest(sampleId, bt);
                existingAges.add(bt.ageDays);
                recordedBreaks += 1;
              }
            }
          }
        }

        await onDataImported();
        toast.success(
          `از دفتر شکست: ${toPersianNumber(createdOrders)} سفارش، ${toPersianNumber(createdSamples)} نمونه و ${toPersianNumber(recordedBreaks)} نتیجه شکست ثبت شد`,
        );
        return;
      }

      if (validated.docType === 'ORDER_MIX_DESIGN') {
        const draft = mapOrderMixDesignToOrderDraft(validated);
        const assignedDate = parseJalaliDateToIsoDate(draft.scheduledDateJalali) ?? undefined;
        await siteReportsApi.createLocalOrder({
          customerName: draft.customerName || 'مشتری نامشخص',
          destinationTitle: draft.projectName || draft.destinationTitle || undefined,
          destinationAddress: draft.projectName || undefined,
          concreteGrade: draft.concreteGrade || undefined,
          targetStrengthMpa:
            draft.targetStrengthMpa ??
            parseTargetStrengthMpa(draft.concreteGrade) ??
            undefined,
          volumeM3: draft.volumeM3 ?? undefined,
          slumpMm: draft.slumpMm ?? undefined,
          maxAggregateSizeMm: draft.maxAggregateSizeMm ?? undefined,
          mixDesignCode: draft.mixDesignCode || undefined,
          mixDesignPaper: draft.mixDesignPaper ?? null,
          assignedDate,
        });
        await onDataImported();
        toast.success('سفارش جدید از روی برگه طرح اختلاط ثبت شد');
        return;
      }

      if (validated.docType === 'LAB_DAILY_BREAK_LOG') {
        const groups = mapLabDailyBreakLogToGroupedDrafts(validated);
        let recorded = 0;
        let unmatched = 0;

        for (const grp of groups) {
          const normCode = normalizeKey(grp.sampleCode);
          let matched = samples.find((s) => normalizeKey(s.sampleCode) === normCode);

          if (!matched && targetAssignment) {
            matched = await siteReportsApi.recordSample({
              orderId: targetAssignment.orderId,
              siteAssignmentId: targetAssignment.id,
              sampleCode: grp.sampleCode || `SMP-${Date.now()}`,
              plateNumber: 'ثبت دفتری',
              specimenShape: grp.specimenShape,
              dimensionsMm: grp.specimenShape === 'CYLINDER' ? '150x300' : '150x150x150',
              cubeCount: Math.max(3, grp.specimens.length),
              plannedAgeDays: [3, 7, 28],
              custodyStatus: 'RECEIVED_AT_LAB',
              photos: [],
            });
          }

          if (!matched?.id) {
            unmatched += 1;
            continue;
          }

          await siteReportsApi.addSampleBreakTest(matched.id, {
            ageDays: grp.ageDays,
            breakingLoadKn: grp.meanLoadKn,
            compressiveStrengthMpa: grp.meanStrengthMpa,
            specimenWeightKg: grp.meanWeightKg,
            passed: true,
            operatorName: grp.operatorName,
            machineCode: grp.machineCode,
            specimens: grp.specimens,
          });
          recorded += 1;
        }

        await onDataImported();
        toast.success(
          unmatched > 0
            ? `${toPersianNumber(recorded)} آزمایش شکست ثبت شد (${toPersianNumber(unmatched)} کد نمونه بدون سفارش مقصد یافت نشد)`
            : `${toPersianNumber(recorded)} آزمایش شکست از دفتر روزانه ثبت شد`,
        );
        return;
      }

      if (!targetAssignment) {
        toast.error('برای ثبت این برگه ابتدا یک سفارش مقصد را انتخاب کنید.');
        return;
      }

      if (validated.docType === 'BATCH_TICKET_TRUCKS') {
        const drafts = mapBatchTicketToDispatchedTrucks(validated);
        const existingCount = targetAssignment.dispatchedTrucks?.length ?? 0;
        const trucks: DispatchedTruckSummary[] = drafts.map((d, idx) => ({
          id: `trk-ocr-${Date.now()}-${idx + 1}`,
          plateNumber: d.plateNumber,
          driverName: d.driverName ?? null,
          plannedVolumeM3: d.plannedVolumeM3 ?? null,
          ticketNumber: d.ticketNumber ?? null,
          partIndex: existingCount + idx + 1,
        }));
        await siteReportsApi.appendDispatchedTrucks(targetAssignment.id, trucks);
        await onDataImported();
        toast.success(`${toPersianNumber(trucks.length)} تراک از قبض باسکول به سفارش اضافه شد`);
        return;
      }

      if (validated.docType === 'PRE_POUR_DISPATCH_CHECKLIST') {
        const draft = mapPrePourDispatchChecklistToDraft(validated);
        const baseChecklist: PrePourChecklist = targetAssignment.checklistPrePour ?? {
          factoryPrepConfirmed: false,
          accessClear: false,
          vibratorReady: false,
          safetyConfirmed: false,
          initialGroutDiscarded: false,
          vibrationBriefed: false,
          foremanSigned: false,
        };
        const merged: PrePourChecklist = {
          ...baseChecklist,
          ...draft,
          equipmentChecked: {
            ...(baseChecklist.equipmentChecked ?? {}),
            ...(draft.equipmentChecked ?? {}),
          },
        };
        await siteReportsApi.updateChecklist(targetAssignment.id, merged, targetAssignment.status);
        await onDataImported();
        toast.success('چک‌لیست اعزام و پیش از بتن‌ریزی در پرونده سفارش ذخیره شد');
        return;
      }

      if (validated.docType === 'FRESH_CONCRETE_LOG') {
        const checks = mapFreshConcreteToTruckChecks(validated, {
          orderId: targetAssignment.orderId,
          siteAssignmentId: targetAssignment.id,
        });
        for (const tc of checks) {
          await siteReportsApi.recordTruckCheck(tc);
        }
        await onDataImported();
        toast.success(`${toPersianNumber(checks.length)} ردیف کنترل بتن تازه ثبت شد`);
        return;
      }

      if (validated.docType === 'SITE_SAMPLING_LOG') {
        const drafts = mapSiteSamplingLogToSampleDrafts(validated, {
          orderId: targetAssignment.orderId,
          siteAssignmentId: targetAssignment.id,
        });
        for (const smp of drafts) {
          await siteReportsApi.recordSample(smp);
        }
        await onDataImported();
        toast.success(`${toPersianNumber(drafts.length)} سری نمونه‌گیری کارگاه ثبت شد`);
        return;
      }

      if (validated.docType === 'LAB_BREAK_SHEET') {
        const draft = mapLabBreakSheetToBreakTestDraft(validated);
        const normCode = normalizeKey(draft.sampleCode);
        let matched = samples.find(
          (s) => s.orderId === targetAssignment.orderId && normalizeKey(s.sampleCode) === normCode,
        );
        if (!matched) {
          matched = await siteReportsApi.recordSample({
            orderId: targetAssignment.orderId,
            siteAssignmentId: targetAssignment.id,
            sampleCode: draft.sampleCode || `SMP-${Date.now()}`,
            plateNumber: 'ثبت برگه شکست',
            specimenShape: draft.specimenShape,
            dimensionsMm: draft.specimenShape === 'CYLINDER' ? '150x300' : '150x150x150',
            cubeCount: Math.max(3, draft.specimens?.length ?? 3),
            plannedAgeDays: [3, 7, 28],
            custodyStatus: 'RECEIVED_AT_LAB',
            photos: [],
          });
        }
        if (matched.id) {
          await siteReportsApi.addSampleBreakTest(matched.id, {
            ageDays: draft.ageDays,
            breakingLoadKn: draft.breakingLoadKn,
            compressiveStrengthMpa: draft.compressiveStrengthMpa,
            specimenWeightKg: draft.specimenWeightKg,
            passed: true,
            operatorName: draft.operatorName,
            machineCode: draft.machineCode,
            specimens: draft.specimens,
          });
        }
        await onDataImported();
        toast.success('نتیجه برگه شکست در آزمایشگاه ثبت شد');
        return;
      }

      if (validated.docType === 'SITE_FINAL_REPORT') {
        const report = mapSiteFinalReportToDraft(validated, {
          orderId: targetAssignment.orderId,
          siteAssignmentId: targetAssignment.id,
        });
        await siteReportsApi.recordReport(report);
        await onDataImported();
        toast.success('گزارش نهایی کارگاه از برگه اسکن‌شده ثبت شد');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در انتقال اطلاعات اسکن‌شده');
    } finally {
      setImporting(false);
    }
  }, [assignments, samples, targetAssignment, onDataImported]);

  useEffect(() => {
    if (!incomingOcr) return;
    if (
      incomingOcr.validated.docType !== 'DISPATCH_SCHEDULE' &&
      incomingOcr.validated.docType !== 'PROJECT_BREAK_LEDGER'
    ) {
      return;
    }
    if (consumedTokenRef.current === incomingOcr.token) return;
    consumedTokenRef.current = incomingOcr.token;

    void handleApply({
      docType: incomingOcr.docType,
      validated: incomingOcr.validated,
      sourceImageDataUrl: '',
    }).finally(() => {
      onIncomingOcrConsumed?.(incomingOcr.token);
    });
  }, [incomingOcr, handleApply, onIncomingOcrConsumed]);

  const renderCard = (card: DocCardConfig, disabled = false) => (
    <ButtonBase
      key={card.docType}
      disabled={disabled || importing}
      onClick={() => openScanner(card.docType)}
      sx={{
        p: 1.35,
        borderRadius: '14px',
        border: `1px solid ${p.border}`,
        bgcolor: p.surfaceSubtle,
        textAlign: 'start',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch',
        justifyContent: 'space-between',
        gap: 1,
        opacity: disabled ? 0.55 : 1,
        transition: 'border-color 150ms ease, transform 120ms ease',
        '&:active': { transform: disabled ? 'none' : 'scale(0.98)' },
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
        <Box
          sx={{
            width: 34,
            height: 34,
            borderRadius: '10px',
            bgcolor: p.tones.brand.bg,
            color: p.tones.brand.fg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <Iconify icon={card.icon} width={18} />
        </Box>
        <PrecisionStatusPill label={card.badge} tone="brand" isDark={isDark} dense />
      </Stack>

      <Box>
        <Typography variant="body2" fontWeight={800} sx={{ color: p.textPrimary, mb: 0.25 }}>
          {card.title}
        </Typography>
        <Typography variant="caption" sx={{ color: p.textSecondary, display: 'block', lineHeight: 1.45 }}>
          {card.subtitle}
        </Typography>
      </Box>

      <Stack direction="row" alignItems="center" justifyContent="flex-end" spacing={0.5} sx={{ color: p.tones.brand.fg }}>
        <Iconify icon="ph:camera-plus" width={15} />
        <Typography variant="caption" fontWeight={800}>
          اسکن و استخراج
        </Typography>
      </Stack>
    </ButtonBase>
  );

  return (
    <Stack spacing={2.25}>
      <OcrQueueBanner
        docTypes={ALL_10_DOC_TYPES}
        onOpenJob={(job) => openScanner(job.docType, job.id)}
      />

      {/* Section 1: Multi-project & Factory-wide sheets */}
      <Card
        sx={{
          p: { xs: 1.75, sm: 2.25 },
          borderRadius: '16px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <Stack spacing={1.5}>
          <Box>
            <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
              برگه‌های کل کارخانه و دفاتر چندپروژه‌ای
            </Typography>
            <Typography variant="caption" sx={{ color: p.textSecondary }}>
              برای ورود سوابق کاغذی قدیمی یا برنامه ارسال روزانه، بدون نیاز به انتخاب سفارش قبلی اسکن کنید
            </Typography>
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
              gap: 1.1,
            }}
          >
            {FACTORY_MULTI_PROJECT_CARDS.map((card) => renderCard(card))}
          </Box>
        </Stack>
      </Card>

      {/* Section 2: Single-Order Paper Archive */}
      <Card
        sx={{
          p: { xs: 1.75, sm: 2.25 },
          borderRadius: '16px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <Stack spacing={1.5}>
          <Box>
            <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
              سوابق کاغذی یک سفارش مشخص
            </Typography>
            <Typography variant="caption" sx={{ color: p.textSecondary }}>
              سفارش مقصد را انتخاب کنید و برگه‌های کاغذی همان پروژه را مستقیم وارد پرونده آن نمایید
            </Typography>
          </Box>

          <TextField
            select
            size="small"
            fullWidth
            label="انتخاب سفارش مقصد"
            value={targetAssignmentId}
            onChange={(e) => setTargetAssignmentId(e.target.value)}
            disabled={assignments.length === 0}
          >
            {assignments.map((as) => {
              const title =
                as.orderSummary?.customerName ||
                as.order?.customer?.displayName ||
                as.order?.customer?.name ||
                'مشتری پروژه';
              const num = toPersianNumber(as.orderSummary?.orderNumber || as.order?.orderNumber || as.orderId);
              return (
                <MenuItem key={as.id} value={as.id}>
                  {`${num} — ${title}`}
                </MenuItem>
              );
            })}
          </TextField>

          {!targetAssignment && (
            <TenantInfoAlert severity="warning">
              هنوز سفارشی ثبت نشده است. ابتدا یک «برنامه زمان‌بندی ارسال بتن» یا «برگه طرح اختلاط» را از بخش بالا اسکن کنید یا از تب سفارش‌ها بسازید.
            </TenantInfoAlert>
          )}

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
              gap: 1.1,
            }}
          >
            {SINGLE_ORDER_ARCHIVE_CARDS.map((card) => renderCard(card, !targetAssignment))}
          </Box>
        </Stack>
      </Card>

      <DocumentOcrModal
        open={ocrOpen}
        docType={activeDocType}
        allowedDocTypes={ALL_10_DOC_TYPES}
        orderId={targetAssignment?.orderId}
        siteAssignmentId={targetAssignment?.id}
        initialJobId={ocrJobId}
        onClose={() => {
          setOcrOpen(false);
          setOcrJobId(undefined);
        }}
        onApply={(payload) => void handleApply(payload)}
      />
    </Stack>
  );
}
