import React, { useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import { displayDate } from '@/features/orders/utils/display';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { sanitizePersianNumericInput, toEnglishNumber, toPersianNumber } from '@/lib/utils/persian-utils';
import {
  getPrecisionPalette,
  precisionBrandChipButtonSx,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import {
  mapLabBreakSheetToBreakTestDraft,
  mapLabDailyBreakLogToGroupedDrafts,
  type IncomingOcrPayload,
  type LabDailyBreakGroupDraft,
} from '@/features/document-ocr';
import type { DigitalSignatureRecord, SampleBreakTest, SiteAssignment, SiteSample } from '../types';
import { SignaturePadModal } from './SignaturePadModal';
import {
  computeBreakSchedule,
  computeStrengthMpaFromLoad,
  isSampleAwaitingPickup,
  parseTargetStrengthMpa,
} from '../utils/qcCalculations';

interface SpecimenRowDraft {
  weightKg: string;
  loadKn: string;
  strengthMpa: string;
}

interface Props {
  samples: SiteSample[];
  assignments: SiteAssignment[];
  onMarkCollected: (sampleId: string) => Promise<void>;
  onRecordBreakTest: (
    sampleId: string,
    breakTest: Omit<SampleBreakTest, 'id' | 'testedAt'>,
  ) => Promise<void>;
  onRefresh: () => void;
  incomingOcr?: IncomingOcrPayload | null;
  onIncomingOcrConsumed?: (token: string) => void;
}

type LabSubTab = 'pickup' | 'breaks' | 'archive';

export function LabTestingConsole({
  samples,
  assignments,
  onMarkCollected,
  onRecordBreakTest,
  onRefresh,
  incomingOcr,
  onIncomingOcrConsumed,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [subTab, setSubTab] = useState<LabSubTab>('pickup');
  const [collectingId, setCollectingId] = useState<string | null>(null);
  const [batchCollecting, setBatchCollecting] = useState(false);

  // Break dialog state
  const [breakSample, setBreakSample] = useState<SiteSample | null>(null);
  const [breakAgeDays, setBreakAgeDays] = useState<number>(3);
  const [operatorName, setOperatorName] = useState('اپراتور آزمایشگاه');
  const [machineCode, setMachineCode] = useState('JACK-01');
  const [specimens, setSpecimens] = useState<SpecimenRowDraft[]>([
    { weightKg: '', loadKn: '', strengthMpa: '' },
    { weightKg: '', loadKn: '', strengthMpa: '' },
    { weightKg: '', loadKn: '', strengthMpa: '' },
  ]);
  const [notes, setNotes] = useState('');
  const [savingBreak, setSavingBreak] = useState(false);
  const [pendingBreakPayload, setPendingBreakPayload] = useState<{
    sampleId: string;
    payload: Omit<SampleBreakTest, 'id' | 'testedAt'>;
  } | null>(null);
  const [dailyBatchItems, setDailyBatchItems] = useState<
    Array<{ group: LabDailyBreakGroupDraft; targetSampleId: string }>
  >([]);
  const consumedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!incomingOcr) return;
    if (consumedTokenRef.current === incomingOcr.token) return;

    const normalizeCode = (code: string) => toEnglishNumber(code.trim()).toUpperCase();

    if (incomingOcr.validated.docType === 'LAB_DAILY_BREAK_LOG') {
      consumedTokenRef.current = incomingOcr.token;
      const grouped = mapLabDailyBreakLogToGroupedDrafts(incomingOcr.validated);
      if (grouped.length > 0) {
        const mapped = grouped.map((group) => {
          const norm = normalizeCode(group.sampleCode);
          const match = samples.find((s) => normalizeCode(s.sampleCode) === norm);
          return { group, targetSampleId: match?.id ?? '' };
        });
        setDailyBatchItems(mapped);
        setSubTab('breaks');
        toast.success(`${toPersianNumber(mapped.length)} سری شکست از دفتر روزانه آماده ثبت شد`);
      }
      onIncomingOcrConsumed?.(incomingOcr.token);
      return;
    }

    if (incomingOcr.validated.docType === 'LAB_BREAK_SHEET') {
      consumedTokenRef.current = incomingOcr.token;
      const draft = mapLabBreakSheetToBreakTestDraft(incomingOcr.validated);
      const norm = draft.sampleCode ? normalizeCode(draft.sampleCode) : '';
      const matched = norm ? samples.find((s) => normalizeCode(s.sampleCode) === norm) : undefined;

      if (matched) {
        setSubTab('breaks');
        setBreakSample(matched);
        setBreakAgeDays(draft.ageDays);
        if (draft.operatorName) setOperatorName(draft.operatorName);
        if (draft.machineCode) setMachineCode(draft.machineCode);
        if (draft.specimens && draft.specimens.length > 0) {
          setSpecimens(
            draft.specimens.map((sp) => ({
              weightKg: sp.weightKg != null ? String(sp.weightKg) : '',
              loadKn: sp.loadKn != null ? String(sp.loadKn) : '',
              strengthMpa: sp.strengthMpa > 0 ? String(sp.strengthMpa) : '',
            })),
          );
        }
        setNotes('');
        toast.success(`نتایج برگه شکست برای نمونه ${toPersianNumber(matched.sampleCode)} بارگذاری شد`);
      } else {
        setSubTab('breaks');
        setDailyBatchItems([
          {
            group: {
              sampleCode: draft.sampleCode || 'نمونه نامشخص',
              ageDays: draft.ageDays,
              specimenShape: draft.specimenShape,
              operatorName: draft.operatorName ?? null,
              machineCode: draft.machineCode ?? null,
              testDateJalali: draft.testDateJalali ?? null,
              specimens: draft.specimens ?? [],
              meanStrengthMpa: draft.compressiveStrengthMpa,
              meanLoadKn: draft.breakingLoadKn ?? null,
              meanWeightKg: draft.specimenWeightKg ?? null,
            },
            targetSampleId: '',
          },
        ]);
        toast.info('کد نمونه به‌صورت خودکار یافت نشد؛ نمونه مقصد را انتخاب کنید.');
      }
      onIncomingOcrConsumed?.(incomingOcr.token);
    }
  }, [incomingOcr, samples, onIncomingOcrConsumed]);

  const assignmentByOrderId = useMemo(() => {
    const map = new Map<string, SiteAssignment>();
    assignments.forEach((a) => {
      if (!map.has(a.orderId)) map.set(a.orderId, a);
    });
    return map;
  }, [assignments]);

  const awaitingPickup = useMemo(
    () => samples.filter((s) => isSampleAwaitingPickup(s)),
    [samples],
  );

  const dueCount = useMemo(() => {
    let count = 0;
    samples.forEach((s) => {
      const schedule = computeBreakSchedule(s.sampledAt, s.breakTests, s.plannedAgeDays ?? [3, 7, 28]);
      count += schedule.filter((item) => item.status === 'DUE_TODAY' || item.status === 'OVERDUE').length;
    });
    return count;
  }, [samples]);

  const openBreakDialog = (sample: SiteSample, ageDays: number) => {
    setBreakSample(sample);
    setBreakAgeDays(ageDays);
    setSpecimens([
      { weightKg: '', loadKn: '', strengthMpa: '' },
      { weightKg: '', loadKn: '', strengthMpa: '' },
      { weightKg: '', loadKn: '', strengthMpa: '' },
    ]);
    setNotes('');
  };

  const activeShape: 'CUBE' | 'CYLINDER' =
    breakSample?.specimenShape === 'CYLINDER' ? 'CYLINDER' : 'CUBE';

  const activeTargetMpa = useMemo(() => {
    if (!breakSample) return null;
    const as = assignmentByOrderId.get(breakSample.orderId);
    return parseTargetStrengthMpa(
      as?.orderSummary?.concreteGrade ?? as?.order?.concreteGrade,
      as?.orderSummary?.targetStrengthMpa,
    );
  }, [breakSample, assignmentByOrderId]);

  const parsedStrengths = useMemo(
    () =>
      specimens
        .map((sp) => Number(sp.strengthMpa))
        .filter((v) => Number.isFinite(v) && v > 0),
    [specimens],
  );

  const meanStrengthMpa = useMemo(() => {
    if (parsedStrengths.length === 0) return 0;
    const sum = parsedStrengths.reduce((a, b) => a + b, 0);
    return Number((sum / parsedStrengths.length).toFixed(2));
  }, [parsedStrengths]);

  const handleLoadChange = (idx: number, loadVal: string) => {
    const loadNum = Number(loadVal);
    const autoMpa = loadNum > 0 ? String(computeStrengthMpaFromLoad(loadNum, activeShape)) : '';
    setSpecimens((prev) =>
      prev.map((row, i) =>
        i === idx ? { ...row, loadKn: loadVal, strengthMpa: autoMpa || row.strengthMpa } : row,
      ),
    );
  };

  const handleSaveBreak = async () => {
    if (!breakSample?.id) return;
    if (parsedStrengths.length === 0) {
      toast.error('حداقل مقاومت فشاری یک آزمونه را وارد کنید');
      return;
    }

    const validLoads = specimens
      .map((sp) => Number(sp.loadKn))
      .filter((v) => Number.isFinite(v) && v > 0);
    const meanLoad =
      validLoads.length > 0
        ? Number((validLoads.reduce((a, b) => a + b, 0) / validLoads.length).toFixed(2))
        : null;

    const passed =
      activeTargetMpa != null
        ? breakAgeDays >= 28
          ? meanStrengthMpa >= activeTargetMpa
          : meanStrengthMpa >= activeTargetMpa * (breakAgeDays === 3 ? 0.4 : 0.65)
        : true;

    setPendingBreakPayload({
      sampleId: breakSample.id,
      payload: {
        ageDays: breakAgeDays,
        breakingLoadKn: meanLoad,
        compressiveStrengthMpa: meanStrengthMpa,
        passed,
        operatorName: operatorName.trim() || null,
        machineCode: machineCode.trim() || null,
        specimens: specimens
          .map((sp, i) => ({
            index: i + 1,
            weightKg: Number(sp.weightKg) > 0 ? Number(sp.weightKg) : null,
            loadKn: Number(sp.loadKn) > 0 ? Number(sp.loadKn) : null,
            strengthMpa: Number(sp.strengthMpa) || 0,
          }))
          .filter((sp) => sp.strengthMpa > 0),
        notes: notes.trim() || null,
      },
    });
  };

  const handleConfirmSignedBreak = async (signature: DigitalSignatureRecord) => {
    if (!pendingBreakPayload) return;
    setSavingBreak(true);
    try {
      await onRecordBreakTest(pendingBreakPayload.sampleId, {
        ...pendingBreakPayload.payload,
        signature,
      });
      toast.success(`نتیجه آزمایش ${toPersianNumber(pendingBreakPayload.payload.ageDays)} روزه با امضا ثبت شد`);
      setPendingBreakPayload(null);
      setBreakSample(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ثبت نتیجه آزمایش');
      setPendingBreakPayload(null);
    } finally {
      setSavingBreak(false);
    }
  };

  return (
    <Stack spacing={2}>
      {/* Sub-navigation Strip */}
      <Card
        sx={{
          p: 1.5,
          borderRadius: '16px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1.25 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Iconify icon="ph:flask-fill" width={20} sx={{ color: p.tones.brand.fg }} />
            <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
              آزمایشگاه کارخانه و شکست نمونه‌ها
            </Typography>
          </Stack>
          <Button
            size="small"
            variant="outlined"
            onClick={onRefresh}
            startIcon={<Iconify icon="ph:arrows-clockwise" width={15} />}
            sx={precisionSecondaryButtonSx(p)}
          >
            به‌روزرسانی
          </Button>
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 0.75 }}>
          {[
            {
              key: 'pickup' as const,
              label: `تحویل از پروژه (${toPersianNumber(awaitingPickup.length)})`,
            },
            {
              key: 'breaks' as const,
              label: `شکست ۳/۷/۲۸ روزه${dueCount > 0 ? ` (${toPersianNumber(dueCount)})` : ''}`,
            },
            {
              key: 'archive' as const,
              label: `روند رشد (${toPersianNumber(samples.length)})`,
            },
          ].map((tab) => (
            <ButtonBase
              key={tab.key}
              onClick={() => setSubTab(tab.key)}
              sx={{
                ...precisionBrandChipButtonSx(p, subTab === tab.key),
                minHeight: 38,
                fontSize: 12.5,
                px: 1,
                textAlign: 'center',
              }}
            >
              {tab.label}
            </ButtonBase>
          ))}
        </Box>
      </Card>

      {/* Sub-tab 1: Next-day pickup from project site */}
      {subTab === 'pickup' && (
        awaitingPickup.length === 0 ? (
          <Card sx={{ p: 3, textAlign: 'center', borderRadius: '14px', bgcolor: p.surface, border: `1px solid ${p.border}` }}>
            <Typography variant="body2" sx={{ color: p.textSecondary }}>
              همه نمونه‌ها به آزمایشگاه تحویل داده شده‌اند یا هنوز نمونه‌ای در محل پروژه ثبت نشده است.
            </Typography>
          </Card>
        ) : (
          <Stack spacing={1.25}>
            {awaitingPickup.length > 1 && (
              <Button
                variant="contained"
                fullWidth
                disabled={batchCollecting}
                onClick={async () => {
                  const targets = awaitingPickup.filter((s): s is SiteSample & { id: string } => Boolean(s.id));
                  if (targets.length === 0) return;
                  setBatchCollecting(true);
                  let done = 0;
                  try {
                    for (const smp of targets) {
                      await onMarkCollected(smp.id);
                      done += 1;
                    }
                    toast.success(`${toPersianNumber(done)} نمونه یکجا وارد حوضچه آزمایشگاه شد`);
                  } finally {
                    setBatchCollecting(false);
                  }
                }}
                startIcon={
                  batchCollecting ? (
                    <CircularProgress size={16} color="inherit" />
                  ) : (
                    <Iconify icon="ph:check-circle-fill" width={18} />
                  )
                }
                sx={{ ...precisionPrimaryButtonSx(p), minHeight: 44 }}
              >
                {batchCollecting
                  ? 'در حال تحویل گروهی...'
                  : `تحویل یکجای همه نمونه‌ها (${toPersianNumber(awaitingPickup.length)} مورد)`}
              </Button>
            )}
            {awaitingPickup.map((smp) => {
              const as = assignmentByOrderId.get(smp.orderId);
              const sampleId = smp.id || smp.clientId || smp.sampleCode;
              const isBusy = collectingId === sampleId;
              return (
                <Card
                  key={sampleId}
                  sx={{
                    p: 1.75,
                    borderRadius: '14px',
                    bgcolor: p.surface,
                    border: `1px solid ${p.tones.warning.border}`,
                    boxShadow: p.cardShadow,
                  }}
                >
                  <Stack spacing={1.25}>
                    <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={0.75}>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <PrecisionStatusPill label={toPersianNumber(smp.sampleCode)} tone="brand" isDark={isDark} hideDot dense />
                        <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
                          {as?.orderSummary?.customerName || smp.orderSummary?.customerName || `سفارش ${toPersianNumber(smp.orderId)}`}
                        </Typography>
                      </Stack>
                      <PrecisionStatusPill label="مانده در پروژه (تحویل فردا)" tone="warning" isDark={isDark} dense />
                    </Stack>

                    <Typography variant="caption" sx={{ color: p.textSecondary }}>
                      {`پلاک: ${toPersianNumber(smp.plateNumber)} · ${smp.specimenShape === 'CYLINDER' ? 'استوانه‌ای' : 'مکعبی'} (${toPersianNumber(smp.cubeCount)} قالب) · تاریخ قالب‌گیری: ${displayDate(smp.sampledAt)}`}
                    </Typography>

                    <Button
                      variant="contained"
                      fullWidth
                      disabled={isBusy || !smp.id}
                      onClick={async () => {
                        if (!smp.id) return;
                        setCollectingId(smp.id);
                        try {
                          await onMarkCollected(smp.id);
                          toast.success(`نمونه ${smp.sampleCode} وارد حوضچه آزمایشگاه شد`);
                        } finally {
                          setCollectingId(null);
                        }
                      }}
                      startIcon={<Iconify icon="ph:check-circle-fill" width={18} />}
                      sx={{ ...precisionPrimaryButtonSx(p), minHeight: 44 }}
                    >
                      {isBusy ? 'در حال ثبت...' : 'تحویل گرفته شد و وارد آزمایشگاه شد'}
                    </Button>
                  </Stack>
                </Card>
              );
            })}
          </Stack>
        )
      )}

      {/* Sub-tab 2: 3, 7, 28 day Compression Breaks */}
      {subTab === 'breaks' && (
        <Stack spacing={1.25}>
          {dailyBatchItems.length > 0 && (
            <Card
              sx={{
                p: 1.5,
                borderRadius: '14px',
                bgcolor: p.tones.brand.bg,
                border: `1px solid ${p.tones.brand.border}`,
                boxShadow: 'none',
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                <Typography variant="caption" fontWeight={800} sx={{ color: p.tones.brand.fg }}>
                  دسته شکست استخراج‌شده ({toPersianNumber(dailyBatchItems.length)} سری)
                </Typography>
                <Button size="small" variant="text" onClick={() => setDailyBatchItems([])} sx={{ fontSize: 12 }}>
                  بستن
                </Button>
              </Stack>
              <Stack spacing={0.85}>
                {dailyBatchItems.map((item, idx) => {
                  const matchedSample = samples.find((s) => s.id === item.targetSampleId);
                  return (
                    <Box
                      key={`${item.group.sampleCode}-${item.group.ageDays}-${idx}`}
                      sx={{
                        p: 1,
                        borderRadius: '10px',
                        bgcolor: p.surface,
                        border: `1px solid ${matchedSample ? p.tones.success.border : p.tones.warning.border}`,
                        display: 'flex',
                        flexDirection: { xs: 'column', sm: 'row' },
                        alignItems: { xs: 'stretch', sm: 'center' },
                        justifyContent: 'space-between',
                        gap: 1,
                      }}
                    >
                      <Box>
                        <Typography variant="caption" fontWeight={800} sx={{ color: p.textPrimary, display: 'block' }}>
                          {toPersianNumber(item.group.sampleCode)} · {toPersianNumber(item.group.ageDays)} روزه · میانگین {toPersianNumber(item.group.meanStrengthMpa)} MPa
                        </Typography>
                        <Typography variant="caption" sx={{ color: p.textMuted, fontSize: 12 }}>
                          {toPersianNumber(item.group.specimens.length)} آزمونه · {matchedSample ? 'تطبیق خودکار با نمونه ✓' : 'نیازمند انتخاب نمونه مقصد'}
                        </Typography>
                      </Box>
                      <Stack direction="row" spacing={0.75} alignItems="center">
                        <TextField
                          select
                          size="small"
                          label="نمونه مقصد"
                          value={item.targetSampleId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDailyBatchItems((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, targetSampleId: val } : row)),
                            );
                          }}
                          sx={{ minWidth: 150 }}
                        >
                          {samples.map((s) => (
                            <MenuItem key={s.id || s.sampleCode} value={s.id || ''}>
                              {toPersianNumber(s.sampleCode)} ({toPersianNumber(s.plateNumber)})
                            </MenuItem>
                          ))}
                        </TextField>
                        <Button
                          size="small"
                          variant="contained"
                          disabled={!matchedSample}
                          onClick={() => {
                            if (!matchedSample) return;
                            setBreakSample(matchedSample);
                            setBreakAgeDays(item.group.ageDays);
                            if (item.group.operatorName) setOperatorName(item.group.operatorName);
                            if (item.group.machineCode) setMachineCode(item.group.machineCode);
                            setSpecimens(
                              item.group.specimens.map((sp) => ({
                                weightKg: sp.weightKg != null ? String(sp.weightKg) : '',
                                loadKn: sp.loadKn != null ? String(sp.loadKn) : '',
                                strengthMpa: sp.strengthMpa > 0 ? String(sp.strengthMpa) : '',
                              })),
                            );
                            setNotes('');
                          }}
                          sx={{ ...precisionPrimaryButtonSx(p), minHeight: 34, px: 1.25, fontSize: 12.5 }}
                        >
                          باز کردن و امضای شکست
                        </Button>
                      </Stack>
                    </Box>
                  );
                })}
              </Stack>
            </Card>
          )}

          {samples.length === 0 ? (
            <Card sx={{ p: 3, textAlign: 'center', borderRadius: '14px', bgcolor: p.surface, border: `1px solid ${p.border}` }}>
              <Typography variant="body2" sx={{ color: p.textSecondary }}>
                هنوز نمونه‌ای برای آزمایش مقاومت فشاری ثبت نشده است.
              </Typography>
            </Card>
          ) : (
            <Stack spacing={1.25}>
              {samples.map((smp) => {
                const as = assignmentByOrderId.get(smp.orderId);
                const schedule = computeBreakSchedule(smp.sampledAt, smp.breakTests, smp.plannedAgeDays ?? [3, 7, 28]);
                const grade = as?.orderSummary?.concreteGrade || as?.order?.concreteGrade || '—';

                return (
                  <Card
                    key={smp.id || smp.sampleCode}
                    sx={{
                      p: 1.75,
                      borderRadius: '14px',
                      bgcolor: p.surface,
                      border: `1px solid ${p.border}`,
                      boxShadow: p.cardShadow,
                    }}
                  >
                    <Stack spacing={1.25}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={0.75}>
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <PrecisionStatusPill label={toPersianNumber(smp.sampleCode)} tone="brand" isDark={isDark} hideDot dense />
                          <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
                            {as?.orderSummary?.customerName || `سفارش ${toPersianNumber(smp.orderId)}`} ({toPersianNumber(grade)})
                          </Typography>
                        </Stack>
                        <PrecisionStatusPill
                          label={smp.specimenShape === 'CYLINDER' ? 'استوانه‌ای' : 'مکعبی'}
                          tone="neutral"
                          isDark={isDark}
                          hideDot
                          dense
                        />
                      </Stack>

                      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 0.75 }}>
                        {schedule.map((item) => {
                          const done = item.status === 'DONE';
                          const overdue = item.status === 'OVERDUE' || item.status === 'DUE_TODAY';
                          return (
                            <ButtonBase
                              key={item.ageDays}
                              disabled={done || !smp.id}
                              onClick={() => openBreakDialog(smp, item.ageDays)}
                              sx={{
                                p: 1,
                                borderRadius: '12px',
                                border: `1.5px solid ${
                                  done
                                    ? p.tones.success.border
                                    : overdue
                                      ? p.tones.warning.border
                                      : p.border
                                }`,
                                bgcolor: done
                                  ? p.tones.success.bg
                                  : overdue
                                    ? p.tones.warning.bg
                                    : p.surfaceSubtle,
                                flexDirection: 'column',
                                alignItems: 'center',
                                gap: 0.25,
                              }}
                            >
                              <Typography variant="caption" fontWeight={800} sx={{ color: p.textPrimary }}>
                                {toPersianNumber(item.ageDays)} روزه
                              </Typography>
                              {done && item.recordedTest ? (
                                <Typography variant="body2" fontWeight={900} sx={{ color: p.tones.success.fg }}>
                                  {toPersianNumber(item.recordedTest.compressiveStrengthMpa)} MPa
                                </Typography>
                              ) : (
                                <Typography
                                  variant="caption"
                                  sx={{
                                    fontSize: 12,
                                    fontWeight: 700,
                                    color: overdue ? p.tones.warning.fg : p.textSecondary,
                                  }}
                                >
                                  {item.status === 'DUE_TODAY'
                                    ? 'نوبت امروز (ثبت)'
                                    : item.status === 'OVERDUE'
                                      ? `معوق (${toPersianNumber(Math.abs(item.daysUntilDue))} روز)`
                                      : `${toPersianNumber(item.daysUntilDue)} روز مانده`}
                                </Typography>
                              )}
                            </ButtonBase>
                          );
                        })}
                      </Box>
                    </Stack>
                  </Card>
                );
              })}
            </Stack>
          )}
        </Stack>
      )}

      {/* Sub-tab 3: Archive & Strength Growth */}
      {subTab === 'archive' && (
        <Card sx={{ p: 2, borderRadius: '14px', bgcolor: p.surface, border: `1px solid ${p.border}`, boxShadow: p.cardShadow }}>
          {samples.length === 0 ? (
            <Typography variant="body2" textAlign="center" sx={{ color: p.textSecondary, py: 2 }}>
              سابقه‌ای برای نمایش وجود ندارد.
            </Typography>
          ) : (
            <Stack spacing={1}>
              {samples.map((smp) => {
                const as = assignmentByOrderId.get(smp.orderId);
                const grade = as?.orderSummary?.concreteGrade || as?.order?.concreteGrade || null;
                const targetMpa = parseTargetStrengthMpa(grade, as?.orderSummary?.targetStrengthMpa);
                const customerName =
                  as?.orderSummary?.customerName || smp.orderSummary?.customerName || `سفارش ${toPersianNumber(smp.orderId)}`;
                const t3 = smp.breakTests?.find((b) => b.ageDays === 3);
                const t7 = smp.breakTests?.find((b) => b.ageDays === 7);
                const t28 = smp.breakTests?.find((b) => b.ageDays === 28);
                const latestTest = t28 ?? t7 ?? t3 ?? null;
                return (
                  <Box
                    key={smp.id || smp.sampleCode}
                    sx={{
                      p: 1.35,
                      borderRadius: '12px',
                      border: `1px solid ${
                        latestTest
                          ? latestTest.passed === false
                            ? p.tones.danger.border
                            : p.tones.success.border
                          : p.border
                      }`,
                      bgcolor: p.surfaceSubtle,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 1,
                    }}
                  >
                    <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                      <Box sx={{ minWidth: 0 }}>
                        <Stack direction="row" spacing={0.6} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="body2" fontWeight={800} sx={{ color: p.textPrimary }}>
                            {toPersianNumber(smp.sampleCode)}
                          </Typography>
                          {grade && (
                            <PrecisionStatusPill
                              label={`${toPersianNumber(grade)}${targetMpa ? ` (${toPersianNumber(targetMpa)} MPa)` : ''}`}
                              tone="brand"
                              isDark={isDark}
                              hideDot
                              dense
                            />
                          )}
                        </Stack>
                        <Typography variant="caption" noWrap sx={{ color: p.textMuted, display: 'block', mt: 0.25 }}>
                          {customerName} · {toPersianNumber(smp.plateNumber)}
                        </Typography>
                      </Box>

                      {latestTest && (
                        <PrecisionStatusPill
                          label={latestTest.passed === false ? 'مردود' : 'قبول'}
                          tone={latestTest.passed === false ? 'danger' : 'success'}
                          isDark={isDark}
                          dense
                        />
                      )}
                    </Stack>

                    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 0.75 }}>
                      {[
                        { label: '۳ روزه', test: t3 },
                        { label: '۷ روزه', test: t7 },
                        { label: '۲۸ روزه', test: t28 },
                      ].map((col) => (
                        <Box
                          key={col.label}
                          sx={{
                            py: 0.6,
                            px: 0.5,
                            borderRadius: '8px',
                            bgcolor: p.surface,
                            border: `1px solid ${p.border}`,
                            textAlign: 'center',
                          }}
                        >
                          <Typography variant="caption" sx={{ color: p.textMuted, fontSize: 12, display: 'block' }}>
                            {col.label}
                          </Typography>
                          <Typography
                            variant="body2"
                            fontWeight={800}
                            sx={{
                              color: col.test
                                ? col.test.passed === false
                                  ? p.tones.danger.fg
                                  : p.tones.success.fg
                                : p.textMuted,
                            }}
                          >
                            {col.test ? `${toPersianNumber(col.test.compressiveStrengthMpa)}` : '—'}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                );
              })}
            </Stack>
          )}
        </Card>
      )}

      {/* Multi-Specimen Strength Break Dialog */}
      <Dialog open={Boolean(breakSample)} onClose={() => setBreakSample(null)} fullWidth maxWidth="sm" dir="rtl" scroll="paper">
        <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
          <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
        </Box>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <span>ثبت شکست {toPersianNumber(breakAgeDays)} روزه — {toPersianNumber(breakSample?.sampleCode || '')}</span>
          <IconButton size="small" onClick={() => setBreakSample(null)} aria-label="بستن">
            <Iconify icon="ph:x" width={18} />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ borderColor: p.border }}>
          <Stack spacing={1.5} sx={{ pt: 0.5 }}>
            <Stack direction="row" spacing={1}>
              <TextField
                size="small"
                label="اپراتور آزمایشگاه"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                fullWidth
              />
              <TextField
                size="small"
                label="کد دستگاه جک"
                value={toPersianNumber(machineCode)}
                onChange={(e) => setMachineCode(toEnglishNumber(e.target.value))}
                fullWidth
              />
            </Stack>

            <Typography variant="caption" fontWeight={700} sx={{ color: p.textSecondary }}>
              آزمونه‌ها ({activeShape === 'CYLINDER' ? 'استوانه‌ای ۱۵×۳۰ cm' : 'مکعبی ۱۵×۱۵ cm'}) — با ورود نیرو (kN)، مقاومت خودکار محاسبه می‌شود:
            </Typography>

            <Stack spacing={0.85}>
              {specimens.map((sp, idx) => (
                <Stack key={idx} direction="row" spacing={0.75} alignItems="center">
                  <Typography variant="caption" fontWeight={800} sx={{ width: 22 }}>
                    #{toPersianNumber(idx + 1)}
                  </Typography>
                  <TextField
                    size="small"
                    label="وزن (kg)"
                    value={toPersianNumber(sp.weightKg)}
                    onChange={(e) =>
                      setSpecimens((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, weightKg: sanitizePersianNumericInput(e.target.value) } : row,
                        ),
                      )
                    }
                    inputProps={{ inputMode: 'decimal' }}
                    sx={{ flex: 1 }}
                  />
                  <TextField
                    size="small"
                    label="نیرو (kN)"
                    value={toPersianNumber(sp.loadKn)}
                    onChange={(e) => handleLoadChange(idx, sanitizePersianNumericInput(e.target.value))}
                    inputProps={{ inputMode: 'decimal' }}
                    sx={{ flex: 1 }}
                  />
                  <TextField
                    size="small"
                    label="مقاومت (MPa)"
                    value={toPersianNumber(sp.strengthMpa)}
                    onChange={(e) =>
                      setSpecimens((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, strengthMpa: sanitizePersianNumericInput(e.target.value) } : row,
                        ),
                      )
                    }
                    inputProps={{ inputMode: 'decimal' }}
                    sx={{ flex: 1 }}
                  />
                  {specimens.length > 1 && (
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => setSpecimens((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Iconify icon="ph:minus" width={15} />
                    </IconButton>
                  )}
                </Stack>
              ))}
              <Button
                size="small"
                variant="outlined"
                onClick={() => setSpecimens((prev) => [...prev, { weightKg: '', loadKn: '', strengthMpa: '' }])}
                startIcon={<Iconify icon="ph:plus" width={15} />}
                sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start', minHeight: 32 }}
              >
                افزودن آزمونه
              </Button>
            </Stack>

            {/* Live Group Summary */}
            <Box
              sx={{
                p: 1.25,
                borderRadius: '12px',
                bgcolor: p.tones.brand.bg,
                border: `1px solid ${p.tones.brand.border}`,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <Box>
                <Typography variant="caption" sx={{ color: p.textSecondary, display: 'block' }}>
                  میانگین گروه ({toPersianNumber(parsedStrengths.length)} آزمونه)
                </Typography>
                <Typography variant="h6" fontWeight={900} sx={{ color: p.tones.brand.fg }}>
                  {meanStrengthMpa > 0 ? `${toPersianNumber(meanStrengthMpa)} MPa` : '—'}
                </Typography>
              </Box>
              {activeTargetMpa && (
                <PrecisionStatusPill
                  label={`هدف ۲۸ روزه: ${toPersianNumber(activeTargetMpa)} MPa`}
                  tone="neutral"
                  isDark={isDark}
                  hideDot
                />
              )}
            </Box>

            <TextField
              size="small"
              label="توضیحات"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              fullWidth
              multiline
              rows={2}
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ gap: 1 }}>
          <Button onClick={() => setBreakSample(null)} disabled={savingBreak} sx={precisionSecondaryButtonSx(p)}>
            انصراف
          </Button>
          <Button
            variant="contained"
            onClick={handleSaveBreak}
            disabled={savingBreak}
            sx={{ ...precisionPrimaryButtonSx(p), flex: 1, minHeight: 42 }}
          >
            {savingBreak ? 'در حال ثبت...' : 'ثبت نتیجه شکست'}
          </Button>
        </DialogActions>
      </Dialog>
      <SignaturePadModal
        open={Boolean(pendingBreakPayload)}
        title={`امضای نتیجه شکست ${toPersianNumber(pendingBreakPayload?.payload.ageDays ?? breakAgeDays)} روزه`}
        stageLabel={`شکست ${toPersianNumber(pendingBreakPayload?.payload.ageDays ?? breakAgeDays)} روزه`}
        defaultSignerName={operatorName}
        saving={savingBreak}
        onClose={() => setPendingBreakPayload(null)}
        onConfirm={handleConfirmSignedBreak}
      />
    </Stack>
  );
}
