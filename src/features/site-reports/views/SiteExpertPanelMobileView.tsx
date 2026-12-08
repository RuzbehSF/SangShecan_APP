'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import IconButton from '@mui/material/IconButton';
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
import { displayDate, displayM3 } from '@/features/orders/utils/display';
import { pumpTypeLabel } from '@/features/orders/constants/pump-types';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import { isLocalDemoMode } from '@/shared/api/client';
import { notifyApiError } from '@/shared/api/parse-api-error';
import { siteReportsApi } from '../api/siteReportsApi';
import { PrePourChecklist, SampleBreakTest, SiteAssignment, SiteReport, SiteSample, TruckCheck } from '../types';
import { CreateLocalOrderDialog } from '../components/CreateLocalOrderDialog';
import { PrePourChecklistCard } from '../components/PrePourChecklistCard';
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

function buildMapsUrl(
  latitude?: number | null,
  longitude?: number | null,
  address?: string | null,
): string | null {
  if (
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude)
  ) {
    return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
  }
  const trimmed = address?.trim();
  if (trimmed) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
  }
  return null;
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
  return as.orderSummary?.orderNumber || as.order?.orderNumber || 'بتن‌ریزی';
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
  const [recentReports, setRecentReports] = useState<SiteReport[]>([]);
  const [savingChecklist, setSavingChecklist] = useState(false);
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [navSlotEl, setNavSlotEl] = useState<HTMLElement | null>(null);
  const localMode = isLocalDemoMode();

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

  const handleSaveChecklist = async () => {
    if (!selectedAssignment) return;
    setSavingChecklist(true);
    try {
      const allChecked =
        Boolean(checklist.factoryPrepConfirmed) &&
        checklist.accessClear &&
        checklist.vibratorReady &&
        Boolean(checklist.initialGroutDiscarded) &&
        Boolean(checklist.vibrationBriefed) &&
        checklist.safetyConfirmed &&
        checklist.foremanSigned;

      const nextStatus =
        selectedAssignment.status === 'COMPLETED'
          ? 'COMPLETED'
          : allChecked
            ? 'IN_PROGRESS'
            : 'ASSIGNED';

      const updated = await siteReportsApi.updateChecklist(
        selectedAssignment.id,
        checklist,
        nextStatus,
      );
      delete checklistDraftsRef.current[selectedAssignment.id];
      const merged = { ...selectedAssignment, ...updated, checklistPrePour: checklist };
      setSelectedAssignment(merged);
      setAssignments((prev) => prev.map((a) => (a.id === merged.id ? merged : a)));
      setUnsentCount(siteReportsApi.getQueueCount());
      toast.success(allChecked ? 'چک‌لیست پیش از بتن‌ریزی تأیید شد' : 'اطلاعات چک‌لیست ذخیره شد');
      if (allChecked) {
        switchTab(1);
      }
    } catch (err) {
      notifyApiError(err, 'خطا در ذخیره چک‌لیست');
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
    bumpSelectedOrderStat('samplesCount');
    setUnsentCount(siteReportsApi.getQueueCount());
    toast.success(saved.isOfflineUnsent ? 'نمونه در صف آفلاین ذخیره شد' : 'نمونه‌گیری با موفقیت ثبت شد');
  };

  const handleRecordBreakTest = async (
    sampleId: string,
    breakTest: Omit<SampleBreakTest, 'id' | 'testedAt'>,
  ) => {
    const updated = await siteReportsApi.addSampleBreakTest(sampleId, breakTest);
    setRecentSamples((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    toast.success('نتیجه آزمایش شکست بتن ثبت شد');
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

  const navItems = [
    { label: 'مأموریت‌های من', mobileLabel: 'مأموریت‌ها', icon: 'ph:calendar-blank-fill', count: assignments.length },
    { label: 'بتن‌ریزی', mobileLabel: 'بتن‌ریزی', icon: 'ph:drop-fill', count: 0 },
    { label: 'نمونه‌گیری', mobileLabel: 'نمونه‌گیری', icon: 'ph:cube-fill', count: 0 },
    { label: 'گزارش نهایی', mobileLabel: 'گزارش', icon: 'ph:file-text-fill', count: unsentCount },
    { label: 'کارتابل', mobileLabel: 'کارتابل', icon: 'ph:tray-fill', count: 0 },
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
      {/* Compact Action Header */}
      <Stack
        direction={{ xs: 'row', sm: 'row' }}
        alignItems="center"
        justifyContent="space-between"
        spacing={1}
        sx={{ pb: 1.5, mb: 1.75, borderBottom: `1px solid ${p.border}` }}
      >
        <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: p.tones.brand.dot, flexShrink: 0 }} />
            <Typography
              variant="h5"
              fontWeight={800}
              component="h1"
              sx={{ color: p.textPrimary, fontSize: '1.35rem' }}
            >
              پنل کارشناس سایت پروژه
            </Typography>
          </Stack>
        </Box>

        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          sx={{ width: { xs: '100%', sm: 'auto' }, justifyContent: { xs: 'space-between', sm: 'flex-end' } }}
        >
          <Button
            size="small"
            variant="contained"
            onClick={() => setCreateOrderOpen(true)}
            startIcon={<Iconify icon="ph:plus-circle-fill" width={18} />}
            sx={{ ...precisionPrimaryButtonSx(p), minHeight: 42, px: 2, flex: { xs: 1, sm: 'none' } }}
          >
            ثبت سفارش جدید
          </Button>

          {unsentCount > 0 && (
            <Button
              size="small"
              variant="contained"
              disabled={syncing || !isOnline}
              onClick={handleSync}
              startIcon={
                syncing ? (
                  <CircularProgress size={15} color="inherit" />
                ) : (
                  <Iconify icon="ph:cloud-arrow-up" width={17} />
                )
              }
              sx={{ ...precisionPrimaryButtonSx(p), minHeight: 42, px: 1.75 }}
            >
              ارسال صف ({toPersianNumber(unsentCount)})
            </Button>
          )}

          <Button
            size="small"
            variant="outlined"
            onClick={loadAssignments}
            startIcon={<Iconify icon="ph:arrows-clockwise" width={17} />}
            sx={{ ...precisionSecondaryButtonSx(p), minHeight: 42, px: 1.75 }}
          >
            به‌روزرسانی
          </Button>
        </Stack>
      </Stack>

      {/* Offline / Pending Queue Warning Banner (only shown when connected to server and offline/queued) */}
      {!localMode && (!isOnline || unsentCount > 0) && (
        <TenantInfoAlert
          severity={isOnline ? 'info' : 'warning'}
          sx={{
            mb: 2,
            borderRadius: '12px',
            alignItems: 'center',
            fontWeight: 700,
          }}
          action={
            unsentCount > 0 ? (
              <Button
                size="small"
                variant="contained"
                disabled={syncing || !isOnline}
                onClick={handleSync}
                startIcon={
                  syncing ? (
                    <CircularProgress size={15} color="inherit" />
                  ) : (
                    <Iconify icon="ph:cloud-arrow-up" width={17} />
                  )
                }
                sx={{ ...precisionPrimaryButtonSx(p), px: 2, whiteSpace: 'nowrap' }}
              >
                ارسال صف ({toPersianNumber(unsentCount)})
              </Button>
            ) : undefined
          }
        >
          {!isOnline
            ? 'ارتباط اینترنت برقرار نیست؛ گزارش‌ها و نمونه‌ها به‌صورت موقت روی دستگاه ذخیره می‌شوند.'
            : `${toPersianNumber(unsentCount)} مورد ذخیرهٔ آفلاین آمادهٔ همگام‌سازی است.`}
        </TenantInfoAlert>
      )}

      <Box sx={{ mb: 2 }}>
        <RoleActionQueueCard title="کارهای ارجاع‌شده به کارشناس کارگاه" hideWhenEmpty />
      </Box>

      {/* Connected 4-Cell Precision KPI Strip */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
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

      {/* Desktop Segmented Navigation Bar */}
      <Box
        role="tablist"
        aria-label="بخش‌های پنل کارشناس کارگاه"
        sx={{
          display: { xs: 'none', md: 'grid' },
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: 0.75,
          p: 0.6,
          mb: 2.5,
          borderRadius: '10px',
          border: `1px solid ${p.border}`,
          bgcolor: p.surfaceSubtle,
        }}
      >
        {navItems.map((item, idx) => {
          const active = activeTab === idx;
          return (
            <ButtonBase
              key={item.label}
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(idx)}
              sx={{
                ...precisionBrandChipButtonSx(p, active),
                minHeight: 40,
                gap: 0.75,
                whiteSpace: 'nowrap',
              }}
            >
              {item.count > 0 && idx === 3 ? (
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

      {/* Persistent Selected Assignment Context Bar for Active Pour / Sampling / Report Tabs */}
      {(activeTab === 1 || activeTab === 2 || activeTab === 3) && selectedAssignment && (
        <Paper
          elevation={0}
          sx={{
            position: 'sticky',
            top: 8,
            zIndex: 10,
            mb: 2,
            p: { xs: 1.25, sm: 2 },
            borderRadius: '14px',
            border: `1px solid ${p.tones.brand.border}`,
            bgcolor: p.surface,
            color: p.textPrimary,
            boxShadow: p.cardShadow,
          }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.25}
            alignItems={{ xs: 'stretch', sm: 'center' }}
            justifyContent="space-between"
          >
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                <PrecisionStatusPill
                  label={`سفارش ${resolveOrderNumber(selectedAssignment)}`}
                  tone="brand"
                  isDark={isDark}
                  hideDot
                />
                <Typography variant="body2" fontWeight={800} noWrap sx={{ color: p.textPrimary }}>
                  {resolveCustomerName(selectedAssignment)}
                </Typography>
                <PrecisionStatusPill
                  label={`${displayDate(selectedAssignment.assignedDate)}${selectedTime ? ` · ساعت ${toPersianNumber(selectedTime)}` : ''}`}
                  tone={selectedAssignment.assignedDate === todayIso ? 'success' : 'neutral'}
                  isDark={isDark}
                  hideDot
                />
                {selectedAssignment.orderSummary?.concreteGrade && (
                  <PrecisionStatusPill
                    label={`رده ${selectedAssignment.orderSummary.concreteGrade}`}
                    tone="neutral"
                    isDark={isDark}
                    hideDot
                  />
                )}
              </Stack>
              {selectedAddress && (
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: { xs: 'none', sm: 'block' }, mt: 0.4 }}>
                  {selectedAddress}
                </Typography>
              )}
            </Box>

            {assignments.length > 1 ? (
              <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 240 } }}>
                <Select
                  value={selectedAssignment.id}
                  onChange={(event) => {
                    const next = assignments.find((item) => item.id === event.target.value);
                    if (next) selectAssignment(next);
                  }}
                  sx={{ borderRadius: '999px', fontWeight: 700, minHeight: 40 }}
                >
                  {assignments.map((item) => {
                    const t = resolveScheduledTime(item);
                    return (
                      <MenuItem key={item.id} value={item.id}>
                        سفارش {resolveOrderNumber(item)} — {resolveCustomerName(item)}
                        {t ? ` (${toPersianNumber(t)})` : ''}
                      </MenuItem>
                    );
                  })}
                </Select>
              </FormControl>
            ) : (
              <Button
                size="small"
                variant="outlined"
                onClick={() => switchTab(0)}
                startIcon={<Iconify icon="ph:arrow-right" width={16} />}
                sx={{ ...precisionSecondaryButtonSx(p), minHeight: 36, px: 1.75, flexShrink: 0 }}
              >
                فهرست مأموریت‌ها
              </Button>
            )}
          </Stack>
        </Paper>
      )}

      {/* Main Tab Content */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Box key={activeTab} className="page-enter">
          {/* Tab 0: مأموریت‌های من */}
          {activeTab === 0 && (
            <Stack spacing={2}>
              {/* Unified Section Header & Range Filter Card */}
              <Card
                sx={{
                  p: { xs: 1.75, sm: 2.25 },
                  borderRadius: '12px',
                  bgcolor: p.surface,
                  border: `1px solid ${p.border}`,
                  boxShadow: p.cardShadow,
                }}
              >
                <Stack spacing={1.75}>
                  <Stack
                    direction={{ xs: 'column', md: 'row' }}
                    justifyContent="space-between"
                    alignItems={{ xs: 'flex-start', md: 'center' }}
                    spacing={1.5}
                  >
                    <Box>
                      <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
                        لیست سفارش‌ها
                      </Typography>
                    </Box>

                    {/* Date / Range Filter Pills */}
                    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                      {(
                        [
                          { key: 'upcoming', label: 'امروز' },
                          { key: 'today', label: 'فقط امروز' },
                          { key: 'all', label: 'همه سوابق' },
                          { key: 'date', label: 'انتخاب تاریخ' },
                        ] as const
                      ).map((item) => (
                        <ButtonBase
                          key={item.key}
                          onClick={() => setRange(item.key)}
                          sx={{ ...precisionBrandChipButtonSx(p, range === item.key), minHeight: 34, px: 1.5 }}
                        >
                          {item.label}
                        </ButtonBase>
                      ))}
                    </Stack>
                  </Stack>

                  {range === 'date' && (
                    <Box sx={{ maxWidth: { xs: '100%', sm: 240 } }}>
                      <ShamsiDatePicker
                        label="تاریخ مأموریت"
                        value={pickedDate}
                        onChange={(iso) => {
                          if (iso) setPickedDate(iso);
                        }}
                      />
                    </Box>
                  )}
                </Stack>
              </Card>

              {assignments.length === 0 ? (
                <Card
                  sx={{
                    p: { xs: 3, sm: 5 },
                    textAlign: 'center',
                    borderRadius: '24px',
                    border: '1px dashed',
                    borderColor: 'divider',
                    boxShadow: 'none',
                  }}
                >
                  <Box
                    sx={{
                      width: 68,
                      height: 68,
                      borderRadius: '50%',
                      mx: 'auto',
                      mb: 2,
                      bgcolor: p.tones.brand.bg,
                      color: p.tones.brand.fg,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Iconify icon="ph:calendar-dots-fill" width={36} />
                  </Box>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.5, color: p.textPrimary }}>
                    سفارشی ثبت نشده است
                  </Typography>
                  <Typography variant="body2" sx={{ maxWidth: 360, mx: 'auto', mb: 2, color: p.textSecondary }}>
                    یک سفارش جدید ثبت کنید تا عملیات بتن‌ریزی و نمونه‌گیری را شروع کنید.
                  </Typography>
                  <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap" useFlexGap>
                    <Button
                      variant="contained"
                      onClick={() => setCreateOrderOpen(true)}
                      startIcon={<Iconify icon="ph:plus-circle-fill" width={18} />}
                      sx={{ ...precisionPrimaryButtonSx(p), minHeight: 42, px: 2.5 }}
                    >
                      ثبت سفارش جدید
                    </Button>
                    {range !== 'all' && (
                      <Button
                        variant="outlined"
                        onClick={() => setRange('all')}
                        startIcon={<Iconify icon="ph:clock-counter-clockwise-fill" width={18} />}
                        sx={{ minHeight: 42, px: 2.5, borderRadius: '999px', fontWeight: 700 }}
                      >
                        مشاهده همه سوابق
                      </Button>
                    )}
                    <Button
                      variant="outlined"
                      onClick={loadAssignments}
                      startIcon={<Iconify icon="ph:arrows-clockwise" width={18} />}
                      sx={{ minHeight: 42, px: 2.5, borderRadius: '999px', fontWeight: 700 }}
                    >
                      به‌روزرسانی فهرست
                    </Button>
                    <Button
                      component={Link}
                      to={buildTenantHref(basePath, '/laboratory/sampling-roster')}
                      variant="outlined"
                      color="inherit"
                      startIcon={<Iconify icon="ph:test-tube-fill" width={18} />}
                      sx={{ minHeight: 42, px: 2.5, borderRadius: '999px', fontWeight: 700 }}
                    >
                      نمونه‌برداری‌های من
                    </Button>
                  </Stack>
                </Card>
              ) : (
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, 1fr)' },
                    gap: 2,
                  }}
                >
                {assignments.map((as) => {
                  const isSelected = selectedAssignment?.id === as.id;
                  const addr = resolveAddress(as);
                  const summary = as.orderSummary;
                  const timeStr = resolveScheduledTime(as);
                  const mapsHref = buildMapsUrl(
                    summary?.latitude ?? as.order?.latitude,
                    summary?.longitude ?? as.order?.longitude,
                    addr,
                  );
                  const contactPhone = summary?.customerPhone || as.order?.customer?.mobile || as.order?.customer?.phone;
                  const isTodayMission = as.assignedDate === todayIso;

                  return (
                    <Card
                      key={as.id}
                      onClick={() => selectAssignment(as)}
                      sx={{
                        borderRadius: '12px',
                        border: isSelected ? '2px solid' : '1px solid',
                        borderColor: isSelected ? p.tones.brand.fg : p.border,
                        bgcolor: isSelected ? p.tones.brand.bg : p.surface,
                        cursor: 'pointer',
                        p: { xs: 2, sm: 2.5 },
                        boxShadow: 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        transition: 'border-color 0.15s ease, background-color 0.15s ease',
                        '&:hover': {
                          borderColor: p.tones.brand.border,
                        },
                      }}
                    >
                      <Box>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1} sx={{ mb: 1.25 }}>
                        <Box>
                          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                            <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
                              سفارش <bdi dir="ltr">{resolveOrderNumber(as)}</bdi>
                            </Typography>
                            {isTodayMission && (
                              <PrecisionStatusPill isDark={isDark} dense hideDot tone="live" label="امروز" />
                            )}
                          </Stack>
                          <Typography variant="body2" fontWeight={700} sx={{ mt: 0.25, color: p.textSecondary }}>
                            کارفرما: {resolveCustomerName(as)}
                            {summary?.destinationTitle ? ` · ${summary.destinationTitle}` : ''}
                          </Typography>
                        </Box>
                        <Stack direction="row" spacing={0.5} alignItems="center">
                          <PrecisionStatusPill
                            isDark={isDark}
                            label={
                              as.status === 'COMPLETED'
                                ? 'تکمیل‌شده'
                                : as.status === 'IN_PROGRESS'
                                  ? 'در حال بتن‌ریزی'
                                  : as.status === 'CANCELLED'
                                    ? 'لغوشده'
                                    : 'منتظر شروع'
                            }
                            tone={
                              as.status === 'COMPLETED'
                                ? 'success'
                                : as.status === 'IN_PROGRESS'
                                  ? 'brand'
                                  : as.status === 'CANCELLED'
                                    ? 'danger'
                                    : 'neutral'
                            }
                          />
                          {localMode && (
                            <IconButton
                              size="small"
                              color="error"
                              aria-label="حذف سفارش"
                              onClick={async (e) => {
                                e.stopPropagation();
                                await siteReportsApi.deleteAssignment(as.id);
                                setAssignments((prev) => prev.filter((item) => item.id !== as.id));
                                if (selectedAssignment?.id === as.id) {
                                  setSelectedAssignment(null);
                                }
                                toast.success('سفارش حذف شد');
                              }}
                            >
                              <Iconify icon="ph:trash" width={17} />
                            </IconButton>
                          )}
                        </Stack>
                      </Stack>

                      {/* Date, Scheduled Time & Technical Specs */}
                      <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mb: 1.25 }}>
                        <PrecisionStatusPill
                          isDark={isDark}
                          dense
                          hideDot
                          tone="live"
                          label={`تاریخ: ${displayDate(as.assignedDate)}`}
                        />
                        <PrecisionStatusPill
                          isDark={isDark}
                          dense
                          hideDot
                          tone={timeStr ? 'warning' : 'neutral'}
                          label={timeStr ? `ساعت مقرر: ${toPersianNumber(timeStr)}` : 'ساعت مقرر ثبت نشده'}
                        />
                        {summary?.concreteGrade && (
                          <PrecisionStatusPill isDark={isDark} dense hideDot tone="neutral" label={`رده ${summary.concreteGrade}`} />
                        )}
                        {summary?.volumeM3 != null && summary.volumeM3 > 0 && (
                          <PrecisionStatusPill isDark={isDark} dense hideDot tone="neutral" label={displayM3(summary.volumeM3)} />
                        )}
                        {summary?.slumpMm != null && (
                          <PrecisionStatusPill
                            isDark={isDark}
                            dense
                            hideDot
                            tone="neutral"
                            label={`اسلامپ هدف: ${toPersianNumber(summary.slumpMm)} mm`}
                          />
                        )}
                        {summary?.pumpType && (
                          <PrecisionStatusPill isDark={isDark} dense hideDot tone="neutral" label={pumpTypeLabel(summary.pumpType)} />
                        )}
                      </Stack>

                      {addr && (
                        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1.25 }}>
                          <Iconify icon="ph:map-pin-fill" width={18} sx={{ color: p.textSecondary, flexShrink: 0 }} />
                          <Typography variant="body2" sx={{ color: p.textSecondary }}>
                            {addr}
                          </Typography>
                        </Stack>
                      )}

                      {as.notes && (
                        <TenantInfoAlert severity="info" sx={{ mb: 1.5, py: 0.75, fontSize: 12.5 }}>
                          دستورالعمل مسئول آزمایشگاه: {as.notes}
                        </TenantInfoAlert>
                      )}

                      {/* Progress summary chips */}
                      <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mb: 1.75 }}>
                        {(() => {
                          const c = as.checklistPrePour || DEFAULT_CHECKLIST;
                          const isPrePourComplete =
                            Boolean(c.factoryPrepConfirmed) &&
                            c.accessClear &&
                            c.vibratorReady &&
                            Boolean(c.initialGroutDiscarded) &&
                            Boolean(c.vibrationBriefed) &&
                            c.safetyConfirmed &&
                            c.foremanSigned;
                          const checksCnt = isSelected ? recentTruckChecks.length : (as.stats?.truckChecksCount ?? 0);
                          const samplesCnt = isSelected ? recentSamples.length : (as.stats?.samplesCount ?? 0);
                          const reportsCnt = isSelected ? recentReports.length : (as.stats?.reportsCount ?? 0);
                          return (
                            <>
                              <ButtonBase
                                onClick={(event) => {
                                  event.stopPropagation();
                                  selectAssignment(as);
                                  switchTab(1);
                                }}
                                sx={{
                                  ...precisionBrandChipButtonSx(p, isPrePourComplete),
                                  minHeight: 28,
                                  px: 1.25,
                                  gap: 0.5,
                                  ...(isPrePourComplete && {
                                    bgcolor: p.tones.success.bg,
                                    borderColor: p.tones.success.border,
                                    color: p.tones.success.fg,
                                  }),
                                }}
                              >
                                <Iconify icon={isPrePourComplete ? 'ph:check-circle-fill' : 'ph:clipboard-text-fill'} width={15} />
                                <span>پیش‌بتن‌ریزی</span>
                              </ButtonBase>
                              <ButtonBase
                                onClick={(event) => {
                                  event.stopPropagation();
                                  selectAssignment(as);
                                  switchTab(1);
                                }}
                                sx={{
                                  ...precisionBrandChipButtonSx(p, checksCnt > 0),
                                  minHeight: 28,
                                  px: 1.25,
                                  gap: 0.5,
                                }}
                              >
                                <Iconify icon="ph:truck-fill" width={15} />
                                <span>چک میکسر ({toPersianNumber(checksCnt)})</span>
                              </ButtonBase>
                              <ButtonBase
                                onClick={(event) => {
                                  event.stopPropagation();
                                  selectAssignment(as);
                                  switchTab(2);
                                }}
                                sx={{
                                  ...precisionBrandChipButtonSx(p, samplesCnt > 0),
                                  minHeight: 28,
                                  px: 1.25,
                                  gap: 0.5,
                                }}
                              >
                                <Iconify icon="ph:cube-fill" width={15} />
                                <span>نمونه‌گیری ({toPersianNumber(samplesCnt)})</span>
                              </ButtonBase>
                              <ButtonBase
                                onClick={(event) => {
                                  event.stopPropagation();
                                  selectAssignment(as);
                                  switchTab(3);
                                }}
                                sx={{
                                  ...precisionBrandChipButtonSx(p, reportsCnt > 0),
                                  minHeight: 28,
                                  px: 1.25,
                                  gap: 0.5,
                                  ...(reportsCnt > 0 && {
                                    bgcolor: p.tones.success.bg,
                                    borderColor: p.tones.success.border,
                                    color: p.tones.success.fg,
                                  }),
                                }}
                              >
                                <Iconify icon="ph:file-text-fill" width={15} />
                                <span>گزارش نهایی ({toPersianNumber(reportsCnt)})</span>
                              </ButtonBase>
                            </>
                          );
                        })()}
                      </Stack>
                      </Box>

                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                        <Button
                          variant={isSelected ? 'contained' : 'outlined'}
                          color="primary"
                          fullWidth
                          onClick={(e) => {
                            e.stopPropagation();
                            selectAssignment(as);
                            switchTab(1);
                          }}
                          sx={{ minHeight: 46, borderRadius: '14px', fontWeight: 700 }}
                        >
                          ورود به نظارت بتن‌ریزی
                        </Button>
                        {(mapsHref || contactPhone) && (
                          <Stack direction="row" spacing={1} sx={{ flexShrink: 0 }}>
                            {mapsHref && (
                              <Button
                                component="a"
                                href={mapsHref}
                                target="_blank"
                                rel="noopener"
                                variant="outlined"
                                fullWidth
                                onClick={(e) => e.stopPropagation()}
                                startIcon={<Iconify icon="ph:map-pin-fill" />}
                                sx={{ minHeight: 44, px: 2, borderRadius: '14px', fontWeight: 700, whiteSpace: 'nowrap' }}
                              >
                                مسیریابی
                              </Button>
                            )}
                            {contactPhone && (
                              <Button
                                component="a"
                                href={`tel:${contactPhone}`}
                                variant="outlined"
                                fullWidth
                                onClick={(e) => e.stopPropagation()}
                                startIcon={<Iconify icon="ph:phone-call-fill" />}
                                sx={{ minHeight: 44, px: 2, borderRadius: '14px', fontWeight: 700, whiteSpace: 'nowrap' }}
                              >
                                تماس با پروژه
                              </Button>
                            )}
                          </Stack>
                        )}
                      </Stack>
                    </Card>
                  );
                })}
                </Box>
              )}
            </Stack>
          )}

          {/* Tab 1: بتن‌ریزی جاری */}
          {activeTab === 1 && (
            <Stack spacing={2.5}>
              {selectedAssignment ? (
                <>
                  <PrePourChecklistCard
                    key={`pre-${selectedAssignment.id}`}
                    assignment={selectedAssignment}
                    checklist={checklist}
                    onChange={handleChecklistChange}
                    onSave={handleSaveChecklist}
                    saving={savingChecklist}
                  />

                  <TruckCheckConsole
                    key={`tc-${selectedAssignment.id}`}
                    orderId={selectedAssignment.orderId}
                    assignmentId={selectedAssignment.id}
                    targetSlumpMm={selectedAssignment.orderSummary?.slumpMm ?? selectedAssignment.order?.slumpMm}
                    dispatchedTrucks={selectedAssignment.dispatchedTrucks ?? []}
                    onSaved={handleSaveTruckCheck}
                    recentChecks={recentTruckChecks}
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
                    <Iconify icon="ph:drop-fill" width={30} />
                  </Box>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.5, color: p.textPrimary }}>
                    سفارشی انتخاب نشده
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 2, color: p.textSecondary }}>
                    ابتدا از بخش «مأموریت‌ها» یک سفارش انتخاب کنید.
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

          {/* Tab 2: نمونه‌گیری */}
          {activeTab === 2 && (
            <Stack spacing={2.5}>
              {selectedAssignment ? (
                <SiteSamplingForm
                  key={`smp-${selectedAssignment.id}`}
                  orderId={selectedAssignment.orderId}
                  assignmentId={selectedAssignment.id}
                  dispatchedTrucks={selectedAssignment.dispatchedTrucks ?? []}
                  onSaved={handleSaveSample}
                  onRecordBreakTest={handleRecordBreakTest}
                  recentSamples={recentSamples}
                />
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
                    <Iconify icon="ph:cube-fill" width={30} />
                  </Box>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 0.5, color: p.textPrimary }}>
                    سفارشی انتخاب نشده
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 2, color: p.textSecondary }}>
                    ابتدا از بخش «مأموریت‌ها» یک سفارش انتخاب کنید.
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

          {/* Tab 3: گزارش نهایی */}
          {activeTab === 3 && (
            <Stack spacing={2.5}>
              {selectedAssignment ? (
                <SiteFinalReportForm
                  key={`rep-${selectedAssignment.id}`}
                  orderId={selectedAssignment.orderId}
                  assignmentId={selectedAssignment.id}
                  recentReports={recentReports}
                  onSaved={handleSaveReport}
                />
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
                    ابتدا از بخش «مأموریت‌ها» یک سفارش انتخاب کنید.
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

          {/* Tab 4: کارتابل */}
          {activeTab === 4 && (
            <Stack spacing={2}>
              <Card sx={{ borderRadius: '16px', border: '1px solid', borderColor: p.border, bgcolor: p.surface, p: { xs: 2, sm: 3 }, boxShadow: p.cardShadow }}>
                <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 2 }}>
                  <Box
                    sx={{
                      width: 44,
                      height: 44,
                      borderRadius: '12px',
                      flexShrink: 0,
                      bgcolor: p.tones.brand.bg,
                      color: p.tones.brand.fg,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Iconify icon="ph:chat-circle-dots-fill" width={24} />
                  </Box>
                  <Box>
                    <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
                      کارتابل و مکاتبات
                    </Typography>
                    <Typography variant="caption" sx={{ color: p.textSecondary }}>
                      مشاهده کارهای ارجاع‌شده و نامه‌ها
                    </Typography>
                  </Box>
                </Stack>

                <Button
                  component={Link}
                  to={buildTenantHref(basePath, '/workspace')}
                  variant="contained"
                  fullWidth
                  startIcon={<Iconify icon="ph:envelope" width={18} />}
                  sx={{ ...precisionPrimaryButtonSx(p), minHeight: 46 }}
                >
                  باز کردن کارتابل
                </Button>
              </Card>
            </Stack>
          )}
        </Box>
      )}

      {/* Pinned Mobile Bottom Navigation (rendered outside scroll container via portal) */}
      {navSlotEl &&
        createPortal(
          <Box
            sx={{
              display: { xs: 'block', md: 'none' },
              px: 1.5,
              pt: 0.75,
              pb: 'calc(10px + env(safe-area-inset-bottom, 0px))',
              bgcolor: 'transparent',
            }}
          >
            <Paper
              data-nav-card="true"
              elevation={0}
              sx={{
                display: 'flex',
                borderRadius: '22px',
                border: `1px solid ${p.border}`,
                bgcolor: isDark ? 'rgba(20, 23, 28, 0.92)' : 'rgba(255, 255, 255, 0.94)',
                backdropFilter: 'blur(16px)',
                WebkitBackdropFilter: 'blur(16px)',
                boxShadow: '0 8px 28px rgba(15, 23, 42, 0.12)',
                p: 0.75,
                gap: 0.5,
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              {navItems.map((item, idx) => {
                const active = activeTab === idx;
                return (
                  <ButtonBase
                    key={item.mobileLabel}
                    onClick={() => switchTab(idx)}
                    sx={{
                      flex: 1,
                      minWidth: 0,
                      py: 0.85,
                      px: 0.5,
                      borderRadius: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 0.35,
                      bgcolor: active ? p.tones.brand.bg : 'transparent',
                      color: active ? p.tones.brand.fg : p.textSecondary,
                      border: active ? `1px solid ${p.tones.brand.border}` : '1px solid transparent',
                      transition: 'all 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
                        transform: active ? 'scale(1.12)' : 'scale(1)',
                      }}
                    >
                      {idx === 3 ? (
                        <Badge badgeContent={toPersianNumber(unsentCount)} invisible={unsentCount === 0} color="warning">
                          <Iconify icon={item.icon} width={22} />
                        </Badge>
                      ) : (
                        <Iconify icon={item.icon} width={22} />
                      )}
                    </Box>
                    <Typography
                      component="span"
                      noWrap
                      sx={{
                        fontSize: 10.5,
                        lineHeight: 1.1,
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
      />
    </Box>
  );
}
