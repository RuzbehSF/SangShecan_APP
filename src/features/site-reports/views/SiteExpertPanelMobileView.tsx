'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Badge from '@mui/material/Badge';
import Paper from '@mui/material/Paper';
import CircularProgress from '@mui/material/CircularProgress';
import FormControl from '@mui/material/FormControl';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import { ShamsiDatePicker } from '@/components/ui/shamsi-date-picker';
import { RoleActionQueueCard } from '@/features/inbox-ui';
import { TenantInfoAlert } from '@/features/tenant-panel/components/TenantInfoAlert';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { useTenantBasePath } from '@/features/tenant-panel/hooks/use-tenant-base-path';
import { buildTenantHref } from '@/features/tenant-panel/tenant-nav';
import {
  getPrecisionPalette,
  precisionBrandChipButtonSx,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { displayDate } from '@/features/orders/utils/display';
import { toEnglishNumber, toPersianNumber } from '@/lib/utils/persian-utils';
import { isLocalDemoMode } from '@/shared/api/client';
import { notifyApiError } from '@/shared/api/parse-api-error';
import {
  ALL_OCR_DOC_TYPES,
  CategorySelectDialog,
  DocumentOcrModal,
  OCR_CATEGORY_BY_TYPE,
  OcrQueueBanner,
  startOcrQueueAutoSync,
  type DocumentOcrApplyPayload,
  type IncomingOcrPayload,
  type OcrDocumentType,
} from '@/features/document-ocr';
import { siteReportsApi } from '../api/siteReportsApi';
import { generateUuid } from '../validation/persianNumber';
import { PrePourChecklist, SampleBreakTest, SiteAssignment, SiteReport, SiteSample, TruckCheck } from '../types';
import { calculateSuggestedSampling, computeBreakSchedule, isSampleAwaitingPickup } from '../utils/qcCalculations';
import { CreateLocalOrderDialog } from '../components/CreateLocalOrderDialog';
import { DispatchEquipmentChecklistCard } from '../components/DispatchEquipmentChecklistCard';
import { LabTestingConsole } from '../components/LabTestingConsole';
import { OrderDossierCard } from '../components/OrderDossierCard';
import { PaperArchiveOcrHub } from '../components/PaperArchiveOcrHub';
import { ReportExportCenter } from '../components/ReportExportCenter';
import { TruckCheckConsole } from '../components/TruckCheckConsole';
import { SiteSamplingForm } from '../components/SiteSamplingForm';
import { SiteFinalReportForm } from '../components/SiteFinalReportForm';

type MissionRange = 'upcoming' | 'today' | 'all' | 'date';

const DEFAULT_CHECKLIST: PrePourChecklist = {
  factoryPrepConfirmed: false,
  accessClear: false,
  vibratorReady: false,
  initialGroutDiscarded: false,
  vibrationBriefed: false,
  safetyConfirmed: false,
  foremanSigned: false,
};

function getTehranTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function resolveAddress(as: SiteAssignment): string | null {
  return (
    as.orderSummary?.destinationAddress ||
    as.order?.destinationAddress ||
    as.order?.deliveryAddress ||
    null
  );
}

function resolveCustomerName(as: SiteAssignment): string {
  return (
    as.orderSummary?.customerName ||
    as.order?.customer?.displayName ||
    as.order?.customer?.name ||
    as.order?.customer?.title ||
    'مشتری پروژه'
  );
}

function resolveOrderNumber(as: SiteAssignment): string {
  return toPersianNumber(as.orderSummary?.orderNumber || as.order?.orderNumber || 'بتن‌ریزی');
}

function resolveScheduledTime(as: SiteAssignment): string | null {
  return as.scheduledTime || as.orderSummary?.customerCoordinatedTimeSlot || null;
}

export function SiteExpertPanelMobileView() {
  const basePath = useTenantBasePath();
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [activeTab, setActiveTab] = useState<number>(0);
  const [range, setRange] = useState<MissionRange>('upcoming');
  const [pickedDate, setPickedDate] = useState<string>(getTehranTodayIso());
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [unsentCount, setUnsentCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const [assignments, setAssignments] = useState<SiteAssignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<SiteAssignment | null>(null);
  const [checklist, setChecklist] = useState<PrePourChecklist>(DEFAULT_CHECKLIST);
  const checklistDraftsRef = useRef<Record<string, PrePourChecklist>>({});

  const [recentTruckChecks, setRecentTruckChecks] = useState<TruckCheck[]>([]);
  const [recentSamples, setRecentSamples] = useState<SiteSample[]>([]);
  const [allSamples, setAllSamples] = useState<SiteSample[]>([]);
  const [recentReports, setRecentReports] = useState<SiteReport[]>([]);
  const [siteStep, setSiteStep] = useState<0 | 1 | 2 | 3>(0);
  const [reportSection, setReportSection] = useState<'app' | 'ocr'>('app');
  const [samplingInitialPlate, setSamplingInitialPlate] = useState<string>('');
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [hubOcrOpen, setHubOcrOpen] = useState(false);
  const [hubOcrDocType, setHubOcrDocType] = useState<OcrDocumentType>('ORDER_MIX_DESIGN');
  const [hubOcrJobId, setHubOcrJobId] = useState<string | undefined>(undefined);
  const [incomingOcr, setIncomingOcr] = useState<IncomingOcrPayload | null>(null);
  const [navSlotEl, setNavSlotEl] = useState<HTMLElement | null>(null);
  const localMode = isLocalDemoMode();

  const consumeIncomingOcr = useCallback((token: string) => {
    setIncomingOcr((prev) => (prev?.token === token ? null : prev));
  }, []);

  const handleHubOcrApply = (result: DocumentOcrApplyPayload) => {
    const meta = OCR_CATEGORY_BY_TYPE[result.docType];
    const payload: IncomingOcrPayload = {
      token: generateUuid(),
      docType: result.docType,
      validated: result.validated,
    };
    setIncomingOcr(payload);

    if (result.docType === 'ORDER_MIX_DESIGN' || result.docType === 'BATCH_TICKET_TRUCKS') {
      setCreateOrderOpen(true);
      switchTab(0);
      return;
    }

    if (result.docType === 'DISPATCH_SCHEDULE' || result.docType === 'PROJECT_BREAK_LEDGER') {
      setReportSection('ocr');
      switchTab(3);
      return;
    }

    if (meta.targetTabIndex === 1 && meta.targetSiteStep !== undefined) {
      setSiteStep(meta.targetSiteStep);
    }
    switchTab(meta.targetTabIndex);
  };

  useEffect(() => {
    setNavSlotEl(document.getElementById('app-bottom-nav-slot'));
  }, []);

  const switchTab = (nextTab: number) => {
    setActiveTab(nextTab);
    if (typeof document !== 'undefined') {
      document.getElementById('app-scroll-container')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const todayIso = getTehranTodayIso();

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    try {
      const params =
        range === 'date'
          ? { date: pickedDate }
          : { range };
      const data = await siteReportsApi.listAssignments(params);
      setAssignments(data);
      setSelectedAssignment((prev) => {
        if (prev) {
          const updatedSame = data.find((item) => item.id === prev.id);
          if (updatedSame) {
            setChecklist(
              checklistDraftsRef.current[updatedSame.id] ?? {
                ...DEFAULT_CHECKLIST,
                ...(updatedSame.checklistPrePour || {}),
              },
            );
            return updatedSame;
          }
        }
        const first = data[0] ?? null;
        if (first) {
          setChecklist(
            checklistDraftsRef.current[first.id] ?? {
              ...DEFAULT_CHECKLIST,
              ...(first.checklistPrePour || {}),
            },
          );
        } else {
          setChecklist(DEFAULT_CHECKLIST);
        }
        return first;
      });
    } catch (err) {
      notifyApiError(err, 'خطا در دریافت لیست مأموریت‌ها');
      setAssignments([]);
    } finally {
      setLoading(false);
    }
  }, [range, pickedDate]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  const loadAllSamples = useCallback(async () => {
    const list = await siteReportsApi.listSamples().catch(() => [] as SiteSample[]);
    setAllSamples(list);
  }, []);

  const loadOrderRecords = useCallback(async (orderId?: string) => {
    if (!orderId) {
      setRecentTruckChecks([]);
      setRecentSamples([]);
      setRecentReports([]);
      return;
    }
    const [checks, samples, reports] = await Promise.all([
      siteReportsApi.listTruckChecks(orderId).catch(() => [] as TruckCheck[]),
      siteReportsApi.listSamples(orderId).catch(() => [] as SiteSample[]),
      siteReportsApi.listReports(orderId).catch(() => [] as SiteReport[]),
    ]);
    setRecentTruckChecks(checks);
    setRecentSamples(samples);
    setRecentReports(reports);
  }, []);

  useEffect(() => {
    void loadAllSamples();
  }, [loadAllSamples]);

  const handleSync = useCallback(async () => {
    if (!navigator.onLine || syncing) return;
    setSyncing(true);
    try {
      const res = await siteReportsApi.syncQueue();
      setUnsentCount(siteReportsApi.getQueueCount());
      if (res.synced > 0) {
        toast.success(`${toPersianNumber(res.synced)} مورد ذخیرهٔ آفلاین ارسال شد`);
        void loadAssignments();
        if (selectedAssignment?.orderId) {
          void loadOrderRecords(selectedAssignment.orderId);
        }
      }
      if (res.failed > 0) {
        toast.error(`${toPersianNumber(res.failed)} مورد در ارسال صف ناموفق بود؛ بعداً دوباره تلاش کنید`);
      }
    } finally {
      setSyncing(false);
    }
  }, [syncing, loadAssignments, loadOrderRecords, selectedAssignment?.orderId]);

  // Monitor network status and offline queue
  useEffect(() => {
    const stopOcrSync = startOcrQueueAutoSync();
    const handleOnline = () => {
      setIsOnline(true);
      void handleSync();
    };
    const handleOffline = () => setIsOnline(false);

    const updateQueue = () => {
      setUnsentCount(siteReportsApi.getQueueCount());
    };

    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      updateQueue();
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      window.addEventListener('smartbeton_offline_queue_changed', updateQueue);
    }

    return () => {
      stopOcrSync();
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
        window.removeEventListener('smartbeton_offline_queue_changed', updateQueue);
      }
    };
  }, [handleSync]);

  // Load existing truck checks, samples, and reports when selected assignment changes
  useEffect(() => {
    void loadOrderRecords(selectedAssignment?.orderId);
  }, [selectedAssignment?.orderId, loadOrderRecords]);

  const selectAssignment = (item: SiteAssignment) => {
    setSelectedAssignment(item);
    setChecklist(
      checklistDraftsRef.current[item.id] ?? {
        ...DEFAULT_CHECKLIST,
        ...(item.checklistPrePour || {}),
      },
    );
  };

  const handleChecklistChange = (nextChecklist: PrePourChecklist) => {
    setChecklist(nextChecklist);
    if (selectedAssignment) {
      checklistDraftsRef.current[selectedAssignment.id] = nextChecklist;
    }
  };

  const bumpSelectedOrderStat = (key: 'truckChecksCount' | 'samplesCount' | 'reportsCount') => {
    if (!selectedAssignment) return;
    const targetOrderId = selectedAssignment.orderId;
    const incrementStats = (item: SiteAssignment): SiteAssignment => {
      if (item.orderId !== targetOrderId) return item;
      const baseStats = item.stats ?? { truckChecksCount: 0, samplesCount: 0, reportsCount: 0 };
      return {
        ...item,
        stats: {
          ...baseStats,
          [key]: (baseStats[key] ?? 0) + 1,
        },
      };
    };
    setAssignments((prev) => prev.map(incrementStats));
    setSelectedAssignment((prev) => (prev ? incrementStats(prev) : prev));
  };

  const handleSaveChecklist = async (overrideChecklist?: PrePourChecklist): Promise<boolean> => {
    if (!selectedAssignment) return false;
    const activeChecklist = overrideChecklist ?? checklist;
    if (overrideChecklist) {
      setChecklist(activeChecklist);
    }
    setSavingChecklist(true);
    try {
      const allChecked =
        Boolean(activeChecklist.factoryPrepConfirmed) &&
        activeChecklist.accessClear &&
        activeChecklist.vibratorReady &&
        Boolean(activeChecklist.initialGroutDiscarded) &&
        Boolean(activeChecklist.vibrationBriefed) &&
        activeChecklist.safetyConfirmed &&
        activeChecklist.foremanSigned;

      const nextStatus =
        selectedAssignment.status === 'COMPLETED'
          ? 'COMPLETED'
          : allChecked
            ? 'IN_PROGRESS'
            : 'ASSIGNED';

      const updated = await siteReportsApi.updateChecklist(
        selectedAssignment.id,
        activeChecklist,
        nextStatus,
      );
      delete checklistDraftsRef.current[selectedAssignment.id];
      const merged = { ...selectedAssignment, ...updated, checklistPrePour: activeChecklist };
      setSelectedAssignment(merged);
      setAssignments((prev) => prev.map((a) => (a.id === merged.id ? merged : a)));
      setUnsentCount(siteReportsApi.getQueueCount());
      toast.success(allChecked ? 'چک‌لیست پیش از بتن‌ریزی تأیید شد' : 'اطلاعات چک‌لیست ذخیره شد');
      if (allChecked) {
        switchTab(1);
      }
      return true;
    } catch (err) {
      notifyApiError(err, 'خطا در ذخیره چک‌لیست');
      return false;
    } finally {
      setSavingChecklist(false);
    }
  };

  const handleSaveTruckCheck = async (tc: TruckCheck) => {
    const saved = await siteReportsApi.recordTruckCheck(tc);
    setRecentTruckChecks((prev) => [saved, ...prev]);
    bumpSelectedOrderStat('truckChecksCount');
    setUnsentCount(siteReportsApi.getQueueCount());
    toast.success(saved.isOfflineUnsent ? 'در صف آفلاین ذخیره شد' : 'کنترل تراک با موفقیت ثبت شد');
  };

  const handleSaveSample = async (s: SiteSample) => {
    const saved = await siteReportsApi.recordSample(s);
    setRecentSamples((prev) => [saved, ...prev]);
    setAllSamples((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)]);
    bumpSelectedOrderStat('samplesCount');
    setUnsentCount(siteReportsApi.getQueueCount());
    toast.success(saved.isOfflineUnsent ? 'نمونه در صف آفلاین ذخیره شد' : 'نمونه‌گیری با موفقیت ثبت شد');
  };

  const handleMarkSampleCollected = async (sampleId: string) => {
    const updated = await siteReportsApi.markSampleCollected(sampleId);
    setAllSamples((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setRecentSamples((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleDeleteAssignment = async (assignmentId: string) => {
    try {
      await siteReportsApi.deleteAssignment(assignmentId);
      setAssignments((prev) => prev.filter((item) => item.id !== assignmentId));
      if (selectedAssignment?.id === assignmentId) {
        setSelectedAssignment(null);
      }
      toast.success('سفارش حذف شد');
    } catch (err) {
      notifyApiError(err, 'خطا در حذف سفارش');
    }
  };

  const handleRecordBreakTest = async (
    sampleId: string,
    breakTest: Omit<SampleBreakTest, 'id' | 'testedAt'>,
  ) => {
    const updated = await siteReportsApi.addSampleBreakTest(sampleId, breakTest);
    setRecentSamples((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    setAllSamples((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleSaveReport = async (r: SiteReport) => {
    const saved = await siteReportsApi.recordReport(r);
    setRecentReports((prev) => [saved, ...prev]);
    if (selectedAssignment) {
      const baseStats = selectedAssignment.stats ?? { truckChecksCount: 0, samplesCount: 0, reportsCount: 0 };
      const completedAssignment: SiteAssignment = {
        ...selectedAssignment,
        status: 'COMPLETED',
        stats: {
          ...baseStats,
          reportsCount: (baseStats.reportsCount ?? 0) + 1,
        },
      };
      setSelectedAssignment(completedAssignment);
      setAssignments((prev) =>
        prev.map((a) => (a.id === completedAssignment.id ? completedAssignment : a)),
      );
    }
    setUnsentCount(siteReportsApi.getQueueCount());
    toast.success(saved.isOfflineUnsent ? 'گزارش در صف آفلاین ذخیره شد' : 'گزارش نهایی کارگاه ثبت شد');
  };

  const selectedAddress = selectedAssignment ? resolveAddress(selectedAssignment) : null;
  const selectedTime = selectedAssignment ? resolveScheduledTime(selectedAssignment) : null;

  const todayMissionsCount = assignments.filter((a) => a.assignedDate === todayIso).length;
  const inProgressCount = assignments.filter((a) => a.status === 'IN_PROGRESS').length;
  const completedCount = assignments.filter((a) => a.status === 'COMPLETED').length;
  const totalFieldOpsCount = assignments.reduce(
    (sum, a) => sum + (a.stats?.truckChecksCount ?? 0) + (a.stats?.samplesCount ?? 0),
    0,
  );

  const labBadgeCount = useMemo(() => {
    const pickupCount = allSamples.filter((s) => isSampleAwaitingPickup(s)).length;
    const dueBreakCount = allSamples.reduce((sum, s) => {
      const sch = computeBreakSchedule(s.sampledAt, s.breakTests, s.plannedAgeDays ?? [3, 7, 28]);
      return sum + sch.filter((item) => item.status === 'DUE_TODAY' || item.status === 'OVERDUE').length;
    }, 0);
    return pickupCount + dueBreakCount;
  }, [allSamples]);

  const nextSequentialSampleCode = useMemo(() => {
    let maxNum = 1000;
    let bestPrefix = 'SMP-';
    let bestPad = 4;
    for (const s of allSamples) {
      const eng = toEnglishNumber((s.sampleCode || '').trim());
      const match = eng.match(/^(.*?)(\d+)$/);
      if (match) {
        const num = Number(match[2]);
        if (Number.isFinite(num) && num >= maxNum) {
          maxNum = num;
          bestPrefix = match[1];
          bestPad = match[2].length;
        }
      }
    }
    return `${bestPrefix}${String(maxNum + 1).padStart(bestPad, '0')}`;
  }, [allSamples]);

  const takenMoldsForOrder = useMemo(
    () => recentSamples.reduce((sum, s) => sum + (Number(s.cubeCount) || 0), 0),
    [recentSamples],
  );

  const dispatchedTrucksSum = useMemo(
    () =>
      (selectedAssignment?.dispatchedTrucks ?? []).reduce(
        (sum, t) => sum + (Number(t.plannedVolumeM3) || 0),
        0,
      ),
    [selectedAssignment?.dispatchedTrucks],
  );

  const navItems = [
    { label: 'سفارش‌ها', mobileLabel: 'سفارش‌ها', icon: 'ph:calendar-blank-fill', count: assignments.length },
    { label: 'عملیات کارگاه', mobileLabel: 'کارگاه', icon: 'ph:drop-fill', count: 0 },
    { label: 'آزمایشگاه و شکست', mobileLabel: 'آزمایشگاه', icon: 'ph:flask-fill', count: labBadgeCount },
    { label: 'گزارش و خروجی', mobileLabel: 'گزارش', icon: 'ph:file-text-fill', count: unsentCount },
  ];

  const kpiCards: Array<{
    label: string;
    value: number;
    sub: string;
    icon: string;
    tag: string;
    tone: 'brand' | 'live' | 'success' | 'warning' | 'neutral';
  }> = [
    {
      label: 'مأموریت‌های امروز',
      value: todayMissionsCount,
      sub: `${toPersianNumber(assignments.length)} مورد در فهرست`,
      icon: 'ph:calendar-check',
      tag: todayMissionsCount > 0 ? 'امروز' : 'خالی',
      tone: todayMissionsCount > 0 ? 'brand' : 'neutral',
    },
    {
      label: 'در حال بتن‌ریزی',
      value: inProgressCount,
      sub: inProgressCount > 0 ? 'نیازمند پایش کارگاهی' : 'مورد فعالی نیست',
      icon: 'ph:drop',
      tag: inProgressCount > 0 ? 'فعال' : 'آرام',
      tone: inProgressCount > 0 ? 'live' : 'neutral',
    },
    {
      label: 'مأموریت‌های تکمیل‌شده',
      value: completedCount,
      sub: 'گزارش نهایی ثبت‌شده',
      icon: 'ph:seal-check',
      tag: 'تکمیل',
      tone: completedCount > 0 ? 'success' : 'neutral',
    },
    {
      label: 'ثبت‌های میدانی',
      value: totalFieldOpsCount,
      sub: unsentCount > 0 ? `${toPersianNumber(unsentCount)} مورد در صف آفلاین` : 'چک میکسر و نمونه‌گیری',
      icon: 'ph:clipboard-text',
      tag: unsentCount > 0 ? 'صف آفلاین' : 'همگام',
      tone: unsentCount > 0 ? 'warning' : 'success',
    },
  ];

  return (
    <Box
      dir="rtl"
      sx={{
        width: '100%',
        maxWidth: 1180,
        mx: 'auto',
        textAlign: 'start',
        px: { xs: 1.5, sm: 2.5, md: 3 },
        pt: { xs: 1.5, sm: 2, md: 2.5 },
        pb: { xs: 2.5, md: 4 },
      }}
    >
      {/* Primary Action Strip (Smart Scan accessible from every tab) */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{ mb: 1.25 }}
      >
        <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
          <Typography variant="h6" fontWeight={800} component="h1" sx={{ color: p.textPrimary }}>
            سفارش‌ها و اعزام
          </Typography>
        </Box>

        <Stack
          direction="row"
          spacing={0.85}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
          sx={{ width: { xs: '100%', sm: 'auto' }, justifyContent: { xs: 'space-between', sm: 'flex-end' } }}
        >
          {activeTab === 0 && (
            <Button
              size="small"
              variant="contained"
              onClick={() => setCreateOrderOpen(true)}
              startIcon={<Iconify icon="ph:plus-circle-fill" width={17} />}
              sx={{ ...precisionPrimaryButtonSx(p), minHeight: 38, px: 1.75, flex: { xs: 1, sm: 'none' } }}
            >
              ثبت سفارش جدید
            </Button>
          )}

          <Button
            size="small"
            variant={activeTab === 0 ? 'outlined' : 'contained'}
            onClick={() => setCategoryPickerOpen(true)}
            startIcon={<Iconify icon="ph:camera-plus" width={17} />}
            sx={{
              ...(activeTab === 0 ? precisionSecondaryButtonSx(p) : precisionPrimaryButtonSx(p)),
              minHeight: 38,
              px: 1.5,
              flex: activeTab === 0 ? 'none' : { xs: 1, sm: 'none' },
            }}
          >
            اسکن هوشمند برگه
          </Button>

          {unsentCount > 0 && (
            <Button
              size="small"
              variant="contained"
              disabled={syncing || !isOnline}
              onClick={handleSync}
              startIcon={
                syncing ? (
                  <CircularProgress size={14} color="inherit" />
                ) : (
                  <Iconify icon="ph:cloud-arrow-up" width={16} />
                )
              }
              sx={{ ...precisionPrimaryButtonSx(p), minHeight: 38, px: 1.5 }}
            >
              ارسال ({toPersianNumber(unsentCount)})
            </Button>
          )}

          {activeTab === 0 && (
            <Button
              size="small"
              variant="outlined"
              onClick={loadAssignments}
              startIcon={<Iconify icon="ph:arrows-clockwise" width={16} />}
              sx={{ ...precisionSecondaryButtonSx(p), minHeight: 38, px: 1.4 }}
            >
              به‌روزرسانی
            </Button>
          )}
        </Stack>
      </Stack>

      <Box sx={{ mb: 1.25 }}>
        <OcrQueueBanner
          docTypes={ALL_OCR_DOC_TYPES}
          onOpenJob={(job) => {
            setHubOcrDocType(job.docType);
            setHubOcrJobId(job.id);
            setHubOcrOpen(true);
          }}
        />
      </Box>

      {/* Offline / Pending Queue Warning Banner (only shown when connected to server and offline/queued) */}
      {!localMode && (!isOnline || unsentCount > 0) && (
        <TenantInfoAlert
          severity={isOnline ? 'info' : 'warning'}
          sx={{
            mb: 1.5,
            borderRadius: '12px',
            alignItems: 'center',
            fontWeight: 700,
          }}
        >
          {!isOnline
            ? 'حالت آفلاین فعال است؛ اطلاعات در دستگاه ذخیره می‌شوند.'
            : `${toPersianNumber(unsentCount)} مورد در صف ارسال است.`}
        </TenantInfoAlert>
      )}

      <RoleActionQueueCard title="ارجاعات کارتابل" hideWhenEmpty />

      {/* Connected 4-Cell Precision KPI Strip (Desktop) */}
      <Box
        sx={{
          display: { xs: 'none', md: 'grid' },
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          borderRadius: '12px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
          overflow: 'hidden',
          mb: 2.5,
          textAlign: 'start',
        }}
      >
        {kpiCards.map((kpi, idx) => (
          <Box
            key={kpi.label}
            sx={{
              p: { xs: 1.25, sm: 2 },
              borderBottom: { xs: idx < 2 ? `1px solid ${p.border}` : 'none', md: 'none' },
              borderInlineEnd: {
                xs: idx % 2 === 0 ? `1px solid ${p.border}` : 'none',
                md: idx < 3 ? `1px solid ${p.border}` : 'none',
              },
            }}
          >
            <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.5} sx={{ mb: 0.5 }}>
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                <Iconify icon={kpi.icon} width={15} sx={{ color: p.textSecondary, flexShrink: 0 }} />
                <Typography variant="caption" noWrap sx={{ color: p.textSecondary, fontWeight: 600 }}>
                  {kpi.label}
                </Typography>
              </Stack>
              <Box sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>
                <PrecisionStatusPill label={kpi.tag} tone={kpi.tone} isDark={isDark} hideDot />
              </Box>
            </Stack>
            <Typography
              variant="h5"
              fontWeight={800}
              sx={{ color: p.textPrimary, fontVariantNumeric: 'tabular-nums', fontSize: { xs: '1.25rem', sm: '1.5rem' } }}
            >
              {toPersianNumber(kpi.value)}
            </Typography>
            <Typography variant="caption" noWrap sx={{ color: p.textMuted, display: { xs: 'none', sm: 'block' }, mt: 0.25 }}>
              {kpi.sub}
            </Typography>
          </Box>
        ))}
      </Box>

      {/* Desktop Segmented Navigation Bar (Flat Inverted Contrast + Sliding Cobalt Pill) */}
      <Box
        role="tablist"
        aria-label="بخش‌های پنل کارشناس کارگاه"
        sx={{
          display: { xs: 'none', md: 'block' },
          p: '6px',
          mb: 2.25,
          borderRadius: '18px',
          bgcolor: p.inverseBg,
          border: `1px solid ${isDark ? 'rgba(17, 19, 21, 0.12)' : 'rgba(255, 255, 255, 0.10)'}`,
          boxShadow: 'none',
        }}
      >
        <Box sx={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
          {/* Flat sliding ORBIT Cobalt indicator pill */}
          <Box
            aria-hidden="true"
            style={{ insetInlineStart: `${activeTab * 25}%` }}
            sx={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              width: '25%',
              borderRadius: '12px',
              bgcolor: '#3B5BDB',
              boxShadow: 'none',
              transition: 'inset-inline-start 260ms cubic-bezier(0.34, 1.3, 0.64, 1)',
              pointerEvents: 'none',
            }}
          />
          {navItems.map((item, idx) => {
            const active = activeTab === idx;
            return (
              <ButtonBase
                key={item.label}
                role="tab"
                aria-selected={active}
                onClick={() => switchTab(idx)}
                sx={{
                  position: 'relative',
                  zIndex: 1,
                  minHeight: 42,
                  borderRadius: '12px',
                  gap: 0.75,
                  whiteSpace: 'nowrap',
                  fontWeight: active ? 900 : 600,
                  fontSize: 13,
                  color: active ? '#FFFFFF' : isDark ? '#525866' : 'rgba(243, 244, 246, 0.65)',
                  transition: 'color 200ms ease',
                }}
              >
                {item.count > 0 && (idx === 2 || idx === 3) ? (
                  <Badge badgeContent={toPersianNumber(item.count)} color="warning">
                    <Iconify icon={item.icon} width={18} />
                  </Badge>
                ) : (
                  <Iconify icon={item.icon} width={18} />
                )}
                <span>{item.label}</span>
              </ButtonBase>
            );
          })}
        </Box>
      </Box>

      {/* Slim Selected Assignment Context Bar for Site Ops & Reports Tabs */}
      {(activeTab === 1 || activeTab === 3) && selectedAssignment && (
        <Paper
          elevation={0}
          sx={{
            mb: 1.25,
            px: 1.25,
            py: 0.9,
            borderRadius: '12px',
            border: `1px solid ${p.tones.brand.border}`,
            bgcolor: p.surface,
            color: p.textPrimary,
          }}
        >
          <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
            {assignments.length > 1 ? (
              <FormControl size="small" sx={{ flex: 1, minWidth: 0 }}>
                <Select
                  value={selectedAssignment.id}
                  onChange={(event) => {
                    const next = assignments.find((item) => item.id === event.target.value);
                    if (next) selectAssignment(next);
                  }}
                  sx={{ borderRadius: '10px', fontWeight: 800, fontSize: 13, minHeight: 36 }}
                >
                  {assignments.map((item) => (
                    <MenuItem key={item.id} value={item.id}>
                      {resolveOrderNumber(item)} — {resolveCustomerName(item)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            ) : (
              <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                <PrecisionStatusPill label={resolveOrderNumber(selectedAssignment)} tone="brand" isDark={isDark} hideDot dense />
                <Typography variant="caption" fontWeight={800} noWrap sx={{ color: p.textPrimary }}>
                  {resolveCustomerName(selectedAssignment)}
                </Typography>
              </Stack>
            )}

            <Button
              size="small"
              variant="outlined"
              onClick={() => switchTab(0)}
              sx={{ ...precisionSecondaryButtonSx(p), minHeight: 32, px: 1.25, fontSize: 12.5, flexShrink: 0 }}
            >
              تغییر سفارش
            </Button>
          </Stack>
        </Paper>
      )}

      {/* Main Tab Content */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Box
          key={activeTab}
          className="page-enter"
        >
          {/* Tab 0: سفارش‌ها */}
          {activeTab === 0 && (
            <Stack spacing={1.25}>
              {/* Compact inline filter row */}
              <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
                <Stack direction="row" spacing={0.6} alignItems="center">
                  {(
                    [
                      { key: 'upcoming', label: 'امروز و بعد' },
                      { key: 'today', label: 'امروز' },
                      { key: 'all', label: 'همه' },
                      { key: 'date', label: 'تاریخ' },
                    ] as const
                  ).map((item) => (
                    <ButtonBase
                      key={item.key}
                      onClick={() => setRange(item.key)}
                      sx={{ ...precisionBrandChipButtonSx(p, range === item.key), minHeight: 32, px: 1.25, fontSize: 12.5 }}
                    >
                      {item.label}
                    </ButtonBase>
                  ))}
                </Stack>

                <Typography variant="caption" fontWeight={700} sx={{ color: p.textSecondary }}>
                  {toPersianNumber(assignments.length)} سفارش
                </Typography>
              </Stack>

              {range === 'date' && (
                <Box sx={{ maxWidth: { xs: '100%', sm: 240 } }}>
                  <ShamsiDatePicker
                    label="تاریخ"
                    value={pickedDate}
                    onChange={(iso) => {
                      if (iso) setPickedDate(iso);
                    }}
                  />
                </Box>
              )}

              {assignments.length === 0 ? (
                <Card
                  sx={{
                    p: { xs: 3, sm: 4 },
                    textAlign: 'center',
                    borderRadius: '16px',
                    border: '1px dashed',
                    borderColor: p.border,
                    bgcolor: p.surface,
                    boxShadow: 'none',
                  }}
                >
                  <Box
                    sx={{
                      width: 60,
                      height: 60,
                      borderRadius: '16px',
                      mx: 'auto',
                      mb: 1.5,
                      bgcolor: p.tones.brand.bg,
                      color: p.tones.brand.fg,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Iconify icon="ph:calendar-dots-fill" width={30} />
                  </Box>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.5, color: p.textPrimary }}>
                    سفارشی ثبت نشده است
                  </Typography>
                  <Typography variant="body2" sx={{ maxWidth: 340, mx: 'auto', mb: 2, color: p.textSecondary }}>
                    از دکمه «ثبت سفارش جدید» در بالا برای شروع استفاده کنید.
                  </Typography>
                  <Button
                    component={Link}
                    to={buildTenantHref(basePath, '/laboratory/sampling-roster')}
                    variant="outlined"
                    color="inherit"
                    startIcon={<Iconify icon="ph:test-tube-fill" width={17} />}
                    sx={{ ...precisionSecondaryButtonSx(p), minHeight: 40, px: 2, borderRadius: '12px' }}
                  >
                    نمونه‌برداری‌های من
                  </Button>
                </Card>
              ) : (
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' },
                    gap: 2,
                  }}
                >
                  {assignments.map((as) => (
                    <OrderDossierCard
                      key={as.id}
                      assignment={as}
                      isSelected={selectedAssignment?.id === as.id}
                      todayIso={todayIso}
                      localMode={localMode}
                      onEnterWorkflow={(target) => {
                        selectAssignment(target);
                        setSiteStep(0);
                        switchTab(1);
                      }}
                      onDelete={localMode ? (id) => void handleDeleteAssignment(id) : undefined}
                    />
                  ))}
                </Box>
              )}
            </Stack>
          )}

          {/* Tab 1: عملیات کارگاه (گام ۱ ابزار ← گام ۲ بتن‌ریزی ← گام ۳ نمونه‌گیری ← گام ۴ پایان کار) */}
          {activeTab === 1 && (
            <Stack spacing={1.5}>
              {selectedAssignment ? (
                <>
                  {/* Live Target & Progress Micro-Strip */}
                  {(() => {
                    const targetGrade =
                      selectedAssignment.orderSummary?.concreteGrade ||
                      selectedAssignment.order?.concreteGrade ||
                      '—';
                    const targetSlump =
                      selectedAssignment.orderSummary?.slumpMm ??
                      selectedAssignment.order?.slumpMm;
                    const plannedMolds =
                      checklist.plannedMoldCount ??
                      calculateSuggestedSampling(selectedAssignment.orderSummary?.volumeM3).totalMolds;
                    const plannedTruckCount = selectedAssignment.dispatchedTrucks?.length ?? 0;

                    return (
                      <Box
                        sx={{
                          px: 1.35,
                          py: 0.85,
                          borderRadius: '12px',
                          bgcolor: p.surfaceSubtle,
                          border: `1px solid ${p.border}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: 1,
                        }}
                      >
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="caption" fontWeight={800} sx={{ color: p.tones.brand.fg }}>
                            رده {toPersianNumber(targetGrade)}
                          </Typography>
                          {targetSlump != null && (
                            <Typography variant="caption" fontWeight={700} sx={{ color: p.textSecondary }}>
                              · اسلامپ هدف {toPersianNumber(targetSlump)}mm
                            </Typography>
                          )}
                        </Stack>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Typography variant="caption" fontWeight={700} sx={{ color: p.textSecondary }}>
                            تراک: {toPersianNumber(recentTruckChecks.length)}
                            {plannedTruckCount > 0 ? `/${toPersianNumber(plannedTruckCount)}` : ''}
                          </Typography>
                          <Typography variant="caption" fontWeight={700} sx={{ color: p.textSecondary }}>
                            · قالب: {toPersianNumber(takenMoldsForOrder)}/{toPersianNumber(plannedMolds)}
                          </Typography>
                        </Stack>
                      </Box>
                    );
                  })()}

                  {/* 4-Step Horizontal Workflow Stepper */}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                      gap: 0.5,
                      p: 0.65,
                      borderRadius: '14px',
                      bgcolor: p.surface,
                      border: `1px solid ${p.border}`,
                      boxShadow: p.cardShadow,
                    }}
                  >
                    {[
                      {
                        step: 0 as const,
                        label: '۱. ابزار',
                        icon: 'ph:list-checks-fill',
                        done: Boolean(checklist.signature || checklist.departedAt),
                      },
                      {
                        step: 1 as const,
                        label: '۲. بتن‌ریزی',
                        icon: 'ph:drop-fill',
                        done: recentTruckChecks.length > 0,
                      },
                      {
                        step: 2 as const,
                        label: '۳. نمونه‌گیری',
                        icon: 'ph:cube-fill',
                        done: recentSamples.length > 0,
                      },
                      {
                        step: 3 as const,
                        label: '۴. پایان کار',
                        icon: 'ph:certificate',
                        done: recentReports.length > 0,
                      },
                    ].map((sItem) => {
                      const active = siteStep === sItem.step;
                      return (
                        <ButtonBase
                          key={sItem.step}
                          onClick={() => setSiteStep(sItem.step)}
                          sx={{
                            ...precisionBrandChipButtonSx(p, active),
                            minHeight: 38,
                            gap: 0.45,
                            fontSize: 12.5,
                            px: 0.5,
                          }}
                        >
                          <Iconify
                            icon={sItem.done && !active ? 'ph:check-circle-fill' : sItem.icon}
                            width={15}
                            sx={sItem.done && !active ? { color: p.tones.success.fg } : undefined}
                          />
                          <Typography component="span" variant="inherit" noWrap>{sItem.label}</Typography>
                        </ButtonBase>
                      );
                    })}
                  </Box>

                  {siteStep === 0 && (
                    <DispatchEquipmentChecklistCard
                      key={`disp-${selectedAssignment.id}`}
                      assignment={selectedAssignment}
                      checklist={checklist}
                      onChange={handleChecklistChange}
                      onSaveAndContinue={async (nextChecklist) => {
                        const saved = await handleSaveChecklist(nextChecklist);
                        if (saved) {
                          setSiteStep(1);
                        }
                      }}
                      saving={savingChecklist}
                      incomingOcr={incomingOcr}
                      onIncomingOcrConsumed={consumeIncomingOcr}
                    />
                  )}

                  {siteStep === 1 && (
                    <TruckCheckConsole
                      key={`tc-${selectedAssignment.id}`}
                      orderId={selectedAssignment.orderId}
                      assignmentId={selectedAssignment.id}
                      targetSlumpMm={selectedAssignment.orderSummary?.slumpMm ?? selectedAssignment.order?.slumpMm}
                      orderSummary={selectedAssignment.orderSummary}
                      suggestedSampleGroups={
                        checklist.plannedSampleGroups ??
                        calculateSuggestedSampling(selectedAssignment.orderSummary?.volumeM3).groups
                      }
                      suggestedMoldCount={
                        checklist.plannedMoldCount ??
                        calculateSuggestedSampling(selectedAssignment.orderSummary?.volumeM3).totalMolds
                      }
                      dispatchedTrucks={selectedAssignment.dispatchedTrucks ?? []}
                      onSaved={handleSaveTruckCheck}
                      onContinueToSampling={(plate) => {
                        setSamplingInitialPlate(plate);
                        setSiteStep(2);
                      }}
                      recentChecks={recentTruckChecks}
                      incomingOcr={incomingOcr}
                      onIncomingOcrConsumed={consumeIncomingOcr}
                    />
                  )}

                  {siteStep === 2 && (
                    <SiteSamplingForm
                      key={`smp-${selectedAssignment.id}-${samplingInitialPlate}`}
                      orderId={selectedAssignment.orderId}
                      assignmentId={selectedAssignment.id}
                      initialPlateNumber={samplingInitialPlate}
                      initialAmbientTempC={recentTruckChecks[0]?.ambientTempC ?? null}
                      initialLocationName={
                        checklist.sectionType ||
                        selectedAssignment.orderSummary?.destinationTitle ||
                        null
                      }
                      suggestedNextSampleCode={nextSequentialSampleCode}
                      suggestedMoldCount={
                        checklist.plannedMoldCount ??
                        calculateSuggestedSampling(selectedAssignment.orderSummary?.volumeM3).totalMolds
                      }
                      concreteGrade={selectedAssignment.orderSummary?.concreteGrade ?? selectedAssignment.order?.concreteGrade}
                      dispatchedTrucks={selectedAssignment.dispatchedTrucks ?? []}
                      onSaved={handleSaveSample}
                      recentSamples={recentSamples}
                      incomingOcr={incomingOcr}
                      onIncomingOcrConsumed={consumeIncomingOcr}
                    />
                  )}

                  {siteStep === 3 && (
                    <SiteFinalReportForm
                      key={`rep-${selectedAssignment.id}`}
                      orderId={selectedAssignment.orderId}
                      assignmentId={selectedAssignment.id}
                      defaultDeliveredVolumeM3={
                        selectedAssignment.orderSummary?.volumeM3 ??
                        (dispatchedTrucksSum > 0 ? dispatchedTrucksSum : null)
                      }
                      defaultEmptyCylindersCount={Math.max(
                        0,
                        (checklist.plannedMoldCount ??
                          calculateSuggestedSampling(selectedAssignment.orderSummary?.volumeM3).totalMolds) -
                          takenMoldsForOrder,
                      )}
                      recentReports={recentReports}
                      onSaved={handleSaveReport}
                      onOpenExport={() => {
                        setReportSection('app');
                        switchTab(3);
                      }}
                      incomingOcr={incomingOcr}
                      onIncomingOcrConsumed={consumeIncomingOcr}
                    />
                  )}
                </>
              ) : (
                <Card
                  sx={{
                    p: { xs: 3, sm: 4 },
                    textAlign: 'center',
                    borderRadius: '12px',
                    border: '1px dashed',
                    borderColor: p.border,
                    bgcolor: p.surface,
                    boxShadow: 'none',
                  }}
                >
                  <Box
                    sx={{
                      width: 60,
                      height: 60,
                      borderRadius: '50%',
                      mx: 'auto',
                      mb: 1.5,
                      bgcolor: p.tones.brand.bg,
                      color: p.tones.brand.fg,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Iconify icon="ph:drop-fill" width={30} />
                  </Box>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.5, color: p.textPrimary }}>
                    سفارشی انتخاب نشده
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 2, color: p.textSecondary }}>
                    ابتدا از بخش «سفارش‌ها» یک سفارش انتخاب کنید.
                  </Typography>
                  <Button
                    variant="contained"
                    onClick={() => switchTab(0)}
                    startIcon={<Iconify icon="ph:calendar-blank-fill" width={18} />}
                    sx={{ ...precisionPrimaryButtonSx(p), minHeight: 42, px: 3 }}
                  >
                    انتخاب سفارش
                  </Button>
                </Card>
              )}
            </Stack>
          )}

          {/* Tab 2: آزمایشگاه و شکست */}
          {activeTab === 2 && (
            <LabTestingConsole
              samples={allSamples}
              assignments={assignments}
              onMarkCollected={handleMarkSampleCollected}
              onRecordBreakTest={handleRecordBreakTest}
              onRefresh={() => void loadAllSamples()}
              incomingOcr={incomingOcr}
              onIncomingOcrConsumed={consumeIncomingOcr}
            />
          )}

          {/* Tab 3: گزارش‌ها و ورود سوابق کاغذی (OCR) */}
          {activeTab === 3 && (
            <Stack spacing={2.25}>
              <Paper
                elevation={0}
                sx={{
                  p: 0.6,
                  borderRadius: '14px',
                  bgcolor: p.surface,
                  border: `1px solid ${p.border}`,
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 0.6,
                }}
              >
                {[
                  { key: 'app' as const, label: 'گزارش‌های اپلیکیشن', icon: 'ph:file-text-fill' },
                  { key: 'ocr' as const, label: 'ورود سوابق کاغذی (OCR)', icon: 'ph:camera-plus' },
                ].map((sec) => {
                  const active = reportSection === sec.key;
                  return (
                    <ButtonBase
                      key={sec.key}
                      onClick={() => setReportSection(sec.key)}
                      sx={{
                        py: 1,
                        px: 1.25,
                        borderRadius: '10px',
                        bgcolor: active ? p.tones.brand.bg : 'transparent',
                        color: active ? p.tones.brand.fg : p.textSecondary,
                        border: `1px solid ${active ? p.tones.brand.border : 'transparent'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.75,
                        transition: 'all 150ms ease',
                      }}
                    >
                      <Iconify icon={sec.icon} width={17} />
                      <Typography variant="body2" fontWeight={active ? 800 : 600} noWrap>
                        {sec.label}
                      </Typography>
                    </ButtonBase>
                  );
                })}
              </Paper>

              {reportSection === 'ocr' ? (
                <PaperArchiveOcrHub
                  assignments={assignments}
                  selectedAssignment={selectedAssignment}
                  samples={allSamples}
                  onDataImported={async () => {
                    await Promise.all([loadAssignments(), loadAllSamples()]);
                    if (selectedAssignment) {
                      await loadOrderRecords(selectedAssignment.orderId);
                    }
                  }}
                  incomingOcr={incomingOcr}
                  onIncomingOcrConsumed={consumeIncomingOcr}
                />
              ) : selectedAssignment ? (
                <>
                  {recentReports.length === 0 && (
                    <TenantInfoAlert severity="info">
                      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'stretch', sm: 'center' }} justifyContent="space-between" spacing={1}>
                        <span>گزارش پایان کار این سفارش هنوز ثبت نشده است.</span>
                        <Button
                          size="small"
                          variant="contained"
                          onClick={() => {
                            setSiteStep(3);
                            switchTab(1);
                          }}
                          startIcon={<Iconify icon="ph:certificate" width={16} />}
                          sx={{ ...precisionPrimaryButtonSx(p), minHeight: 34, px: 1.5, fontSize: 12.5, flexShrink: 0 }}
                        >
                          تکمیل گزارش پایان بتن‌ریزی
                        </Button>
                      </Stack>
                    </TenantInfoAlert>
                  )}
                  <ReportExportCenter
                    assignment={selectedAssignment}
                    truckChecks={recentTruckChecks}
                    samples={recentSamples}
                    reports={recentReports}
                  />
                </>
              ) : (
                <Card
                  sx={{
                    p: { xs: 3, sm: 4 },
                    textAlign: 'center',
                    borderRadius: '12px',
                    border: '1px dashed',
                    borderColor: p.border,
                    bgcolor: p.surface,
                    boxShadow: 'none',
                  }}
                >
                  <Box
                    sx={{
                      width: 60,
                      height: 60,
                      borderRadius: '50%',
                      mx: 'auto',
                      mb: 1.5,
                      bgcolor: p.tones.brand.bg,
                      color: p.tones.brand.fg,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Iconify icon="ph:file-text-fill" width={30} />
                  </Box>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.5, color: p.textPrimary }}>
                    سفارشی انتخاب نشده
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 2, color: p.textSecondary }}>
                    ابتدا از بخش «سفارش‌ها» یک سفارش انتخاب کنید یا از تب «ورود سوابق کاغذی (OCR)» برگه‌های قدیمی را وارد نمایید.
                  </Typography>
                  <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap" useFlexGap>
                    <Button
                      variant="contained"
                      onClick={() => switchTab(0)}
                      startIcon={<Iconify icon="ph:calendar-blank-fill" width={18} />}
                      sx={{ ...precisionPrimaryButtonSx(p), minHeight: 42, px: 3 }}
                    >
                      انتخاب سفارش
                    </Button>
                    <Button
                      variant="outlined"
                      onClick={() => setReportSection('ocr')}
                      startIcon={<Iconify icon="ph:camera-plus" width={18} />}
                      sx={{ ...precisionSecondaryButtonSx(p), minHeight: 42, px: 2.5 }}
                    >
                      ورود سوابق کاغذی (OCR)
                    </Button>
                  </Stack>
                </Card>
              )}
            </Stack>
          )}
        </Box>
      )}

      {/* Pinned Mobile Floating Orbital Dock (Inverted Contrast: #111315 in Light, #F5F5F5 in Dark, Unified #3B5BDB Active Beam) */}
      {navSlotEl &&
        createPortal(
          <Box
            sx={{
              display: { xs: 'block', md: 'none' },
              px: 1.5,
              pt: 0.5,
              pb: 'calc(10px + env(safe-area-inset-bottom, 0px))',
              bgcolor: 'transparent',
            }}
          >
            <Paper
              data-nav-card="true"
              elevation={0}
              sx={{
                borderRadius: '20px',
                bgcolor: isDark ? '#F5F5F5' : '#111315',
                border: `1px solid ${isDark ? 'rgba(17, 19, 21, 0.12)' : 'rgba(255, 255, 255, 0.10)'}`,
                boxShadow: 'none',
                p: '5px',
              }}
            >
              <Box
                sx={{
                  position: 'relative',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  alignItems: 'center',
                }}
              >
                {/* Flat sliding ORBIT Cobalt pill */}
                <Box
                  aria-hidden="true"
                  style={{ insetInlineStart: `${activeTab * 25}%` }}
                  sx={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    width: '25%',
                    borderRadius: '15px',
                    bgcolor: '#3B5BDB',
                    boxShadow: 'none',
                    transition: 'inset-inline-start 260ms cubic-bezier(0.34, 1.3, 0.64, 1)',
                    pointerEvents: 'none',
                  }}
                />

                {navItems.map((item, idx) => {
                  const active = activeTab === idx;
                  const inactiveColor = isDark ? '#525866' : 'rgba(243, 244, 246, 0.68)';
                  return (
                    <ButtonBase
                      key={item.mobileLabel}
                      onClick={() => switchTab(idx)}
                      sx={{
                        position: 'relative',
                        zIndex: 1,
                        minWidth: 0,
                        py: 0.9,
                        px: 0.5,
                        borderRadius: '19px',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 0.35,
                        color: active ? '#FFFFFF' : inactiveColor,
                        transition: 'color 200ms ease, transform 140ms ease',
                        '&:active': {
                          transform: 'scale(0.93)',
                        },
                      }}
                    >
                      <Box
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          transition: 'transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                          transform: active ? 'translateY(-1px) scale(1.1)' : 'scale(1)',
                        }}
                      >
                        {(idx === 2 || idx === 3) && item.count > 0 ? (
                          <Badge badgeContent={toPersianNumber(item.count)} color="warning">
                            <Iconify icon={item.icon} width={21} />
                          </Badge>
                        ) : (
                          <Iconify icon={item.icon} width={21} />
                        )}
                      </Box>
                      <Typography
                        component="span"
                        noWrap
                        sx={{
                          fontSize: 12,
                          lineHeight: 1.15,
                          fontWeight: active ? 900 : 600,
                          color: 'inherit',
                          maxWidth: '100%',
                        }}
                      >
                        {item.mobileLabel}
                      </Typography>
                    </ButtonBase>
                  );
                })}
              </Box>
            </Paper>
          </Box>,
          navSlotEl,
        )}

      <CreateLocalOrderDialog
        open={createOrderOpen}
        onClose={() => setCreateOrderOpen(false)}
        onCreated={(created) => {
          setAssignments((prev) => [created, ...prev]);
          selectAssignment(created);
        }}
        incomingOcr={incomingOcr}
        onIncomingOcrConsumed={consumeIncomingOcr}
      />

      <CategorySelectDialog
        open={categoryPickerOpen}
        hasActiveOrder={Boolean(selectedAssignment)}
        onClose={() => setCategoryPickerOpen(false)}
        onSelectCategory={(docType) => {
          setHubOcrDocType(docType);
          setHubOcrJobId(undefined);
          setHubOcrOpen(true);
        }}
      />

      <DocumentOcrModal
        open={hubOcrOpen}
        docType={hubOcrDocType}
        orderId={selectedAssignment?.orderId}
        siteAssignmentId={selectedAssignment?.id}
        initialJobId={hubOcrJobId}
        onClose={() => {
          setHubOcrOpen(false);
          setHubOcrJobId(undefined);
        }}
        onApply={handleHubOcrApply}
      />
    </Box>
  );
}
