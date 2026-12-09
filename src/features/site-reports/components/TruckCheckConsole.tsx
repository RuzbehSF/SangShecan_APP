'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Switch from '@mui/material/Switch';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import { toast } from 'sonner';
import { Iconify } from '@/components/ui/iconify';
import {
  mapFreshConcreteToTruckChecks,
  type IncomingOcrPayload,
} from '@/features/document-ocr';
import { TenantInfoAlert } from '@/features/tenant-panel/components/TenantInfoAlert';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getApiErrorMessage } from '@/shared/api/parse-api-error';
import { sanitizePersianNumericInput, toPersianNumber } from '@/lib/utils/persian-utils';
import {
  getPrecisionPalette,
  precisionBrandChipButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { DigitalSignatureRecord, DispatchedTruckSummary, SiteOrderSummary, TruckCheck } from '../types';
import { SignaturePadModal } from './SignaturePadModal';
import { WatermarkCameraModal } from './WatermarkCameraModal';

interface Props {
  orderId: string;
  assignmentId?: string;
  targetSlumpMm?: number | null;
  orderSummary?: SiteOrderSummary | null;
  suggestedSampleGroups?: number;
  suggestedMoldCount?: number;
  dispatchedTrucks?: DispatchedTruckSummary[];
  onSaved: (check: TruckCheck) => void | Promise<void>;
  onContinueToSampling?: (plateNumber: string) => void;
  recentChecks?: TruckCheck[];
  incomingOcr?: IncomingOcrPayload | null;
  onIncomingOcrConsumed?: (token: string) => void;
}

export function TruckCheckConsole({
  orderId,
  assignmentId,
  targetSlumpMm,
  orderSummary,
  suggestedSampleGroups = 1,
  suggestedMoldCount = 9,
  dispatchedTrucks = [],
  onSaved,
  onContinueToSampling,
  recentChecks = [],
  incomingOcr,
  onIncomingOcrConsumed,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [plateNumber, setPlateNumber] = useState('');
  const [selectedTruckId, setSelectedTruckId] = useState<string | null>(null);
  const [initialSlumpMm, setInitialSlumpMm] = useState<number>(targetSlumpMm ?? 100);
  const [finalSlumpMm, setFinalSlumpMm] = useState<number>(targetSlumpMm ?? 120);
  const [temperatureC, setTemperatureC] = useState<number>(24);
  const [ambientTempC, setAmbientTempC] = useState<number>(26);
  const [confirmedSampleGroups, setConfirmedSampleGroups] = useState<number>(suggestedSampleGroups);
  const [confirmedMoldCount, setConfirmedMoldCount] = useState<number>(suggestedMoldCount);
  const [lastSavedPlate, setLastSavedPlate] = useState<string | null>(null);
  const [additiveCode, setAdditiveCode] = useState('');
  const [additiveAmountLiters, setAdditiveAmountLiters] = useState<string>('');
  const [additiveLocation, setAdditiveLocation] = useState<'TRUCK_DRUM' | 'PUMP_HOPPER'>('TRUCK_DRUM');
  const [waterAddedLiters, setWaterAddedLiters] = useState<string>('0');
  const [waterLocation, setWaterLocation] = useState<'TRUCK_DRUM' | 'PUMP_HOPPER'>('TRUCK_DRUM');
  const [waterAddedBy, setWaterAddedBy] = useState<'TRUCK_DRIVER' | 'PUMP_OPERATOR' | 'CLIENT_ORDER'>('TRUCK_DRIVER');
  const [clientSuppliedAdditive, setClientSuppliedAdditive] = useState(false);
  const [witnessSampleTakenBeforeAddition, setWitnessSampleTakenBeforeAddition] = useState(false);
  const [operatorFaultNote, setOperatorFaultNote] = useState('');
  const [isRejected, setIsRejected] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingCheck, setPendingCheck] = useState<TruckCheck | null>(null);
  const [ocrQueue, setOcrQueue] = useState<Array<Omit<TruckCheck, 'id'>>>([]);
  const [ocrQueueIndex, setOcrQueueIndex] = useState(0);
  const consumedTokenRef = useRef<string | null>(null);

  const applyTruckDraftToForm = useCallback((draft: Omit<TruckCheck, 'id'>) => {
    setSelectedTruckId(null);
    setPlateNumber(draft.plateNumber);
    setInitialSlumpMm(draft.details?.initialSlumpMm ?? draft.slumpMm);
    setFinalSlumpMm(draft.details?.finalSlumpMm ?? draft.slumpMm);
    setTemperatureC(draft.temperatureC);
    if (draft.ambientTempC != null) {
      setAmbientTempC(draft.ambientTempC);
    }
    setWaterAddedLiters(String(draft.waterAddedLiters ?? 0));
    setAdditiveCode(draft.additiveCode ?? '');
    setAdditiveAmountLiters(draft.additiveAmountLiters != null ? String(draft.additiveAmountLiters) : '');
    setIsRejected(draft.isRejected);
    setRejectionReason(draft.rejectionReason ?? '');
  }, []);

  useEffect(() => {
    if (!incomingOcr || incomingOcr.validated.docType !== 'FRESH_CONCRETE_LOG') return;
    if (consumedTokenRef.current === incomingOcr.token) return;
    consumedTokenRef.current = incomingOcr.token;

    const mapped = mapFreshConcreteToTruckChecks(incomingOcr.validated, {
      orderId,
      siteAssignmentId: assignmentId,
    });
    if (mapped.length > 0) {
      applyTruckDraftToForm(mapped[0]);
      setOcrQueue(mapped.length > 1 ? mapped : []);
      setOcrQueueIndex(0);
      toast.success('اطلاعات کنترل بتن تازه در فرم بارگذاری شد');
    }
    onIncomingOcrConsumed?.(incomingOcr.token);
  }, [incomingOcr, orderId, assignmentId, applyTruckDraftToForm, onIncomingOcrConsumed]);

  const checkedTruckIds = useMemo(() => {
    const matched = new Set<string>();
    const unmatchedChecks: TruckCheck[] = [];

    recentChecks.forEach((tc) => {
      if (tc.ticketId && dispatchedTrucks.some((dt) => dt.id === tc.ticketId)) {
        matched.add(tc.ticketId);
      } else {
        unmatchedChecks.push(tc);
      }
    });

    unmatchedChecks.forEach((tc) => {
      const candidate = dispatchedTrucks.find(
        (dt) => dt.plateNumber === tc.plateNumber && !matched.has(dt.id),
      );
      if (candidate) matched.add(candidate.id);
    });

    return matched;
  }, [recentChecks, dispatchedTrucks]);

  const isSlumpOutOfRange = finalSlumpMm < 60 || finalSlumpMm > 180;
  const isWaterAlert = Number(waterAddedLiters) > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!plateNumber.trim()) {
      setFormError('لطفاً شماره پلاک یا کد تراک‌میکسر را وارد کنید.');
      return;
    }
    if (isRejected && !rejectionReason.trim()) {
      setFormError('هنگام مردود کردن تراک، ثبت علت مردودی الزامی است.');
      return;
    }

    const payload: TruckCheck = {
      orderId,
      siteAssignmentId: assignmentId || null,
      ticketId: selectedTruckId,
      plateNumber: plateNumber.trim(),
      slumpMm: Number(finalSlumpMm),
      temperatureC: Number(temperatureC),
      ambientTempC: Number(ambientTempC),
      concreteType: orderSummary?.concreteGrade || orderSummary?.concreteType || null,
      confirmedSampleGroups: Number(confirmedSampleGroups) || suggestedSampleGroups,
      confirmedMoldCount: Number(confirmedMoldCount) || suggestedMoldCount,
      additiveCode: additiveCode.trim() || null,
      additiveAmountLiters: additiveAmountLiters ? Number(additiveAmountLiters) : null,
      waterAddedLiters: Number(waterAddedLiters) || 0,
      isRejected,
      rejectionReason: isRejected ? rejectionReason.trim() : null,
      photos,
      notes: notes.trim() || null,
      details: {
        initialSlumpMm: Number(initialSlumpMm),
        finalSlumpMm: Number(finalSlumpMm),
        additiveLocation,
        ...(isWaterAlert
          ? {
              waterLocation,
              waterAddedBy,
            }
          : {}),
        clientSuppliedAdditive,
        witnessSampleTakenBeforeAddition: clientSuppliedAdditive
          ? witnessSampleTakenBeforeAddition
          : false,
        operatorFaultNote: operatorFaultNote.trim() || null,
      },
    };
    setPendingCheck(payload);
  };

  const handleConfirmSignedCheck = async (signature: DigitalSignatureRecord) => {
    if (!pendingCheck) return;
    setSaving(true);
    try {
      const payloadWithSig: TruckCheck = { ...pendingCheck, signature };
      await onSaved(payloadWithSig);
      setLastSavedPlate(payloadWithSig.plateNumber);
      setPendingCheck(null);

      setPlateNumber('');
      setSelectedTruckId(null);
      setInitialSlumpMm(targetSlumpMm ?? 100);
      setFinalSlumpMm(targetSlumpMm ?? 120);
      setTemperatureC(24);
      setAdditiveCode('');
      setAdditiveAmountLiters('');
      setAdditiveLocation('TRUCK_DRUM');
      setWaterAddedLiters('0');
      setWaterLocation('TRUCK_DRUM');
      setWaterAddedBy('TRUCK_DRIVER');
      setClientSuppliedAdditive(false);
      setWitnessSampleTakenBeforeAddition(false);
      setOperatorFaultNote('');
      setIsRejected(false);
      setRejectionReason('');
      setPhotos([]);
      setNotes('');
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'خطا در ثبت کنترل تراک'));
      setPendingCheck(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={3}>
      <Card
        component="form"
        onSubmit={handleSubmit}
        sx={{
          borderRadius: '12px',
          bgcolor: p.surface,
          border: `1px solid ${isRejected ? p.tones.danger.border : isWaterAlert || isSlumpOutOfRange ? p.tones.warning.border : p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
            <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
              کنترل تراک و بتن‌ریزی
            </Typography>
            <PrecisionStatusPill label="ثبت میدانی" tone="brand" isDark={isDark} dense />
          </Stack>

          {ocrQueue.length > 1 && (
            <Box
              sx={{
                mb: 2,
                px: 1.25,
                py: 0.9,
                borderRadius: '10px',
                bgcolor: p.tones.brand.bg,
                border: `1px solid ${p.tones.brand.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 0.75,
              }}
            >
              <Typography variant="caption" fontWeight={800} sx={{ color: p.tones.brand.fg }}>
                ردیف {toPersianNumber(ocrQueueIndex + 1)} از {toPersianNumber(ocrQueue.length)} بارگذاری شد — لطفاً بررسی و امضا کنید
              </Typography>
              <Stack direction="row" spacing={0.5} alignItems="center">
                <Button
                  size="small"
                  variant="outlined"
                  disabled={ocrQueueIndex === 0}
                  onClick={() => {
                    const prevIdx = ocrQueueIndex - 1;
                    setOcrQueueIndex(prevIdx);
                    applyTruckDraftToForm(ocrQueue[prevIdx]);
                  }}
                  sx={{ ...precisionSecondaryButtonSx(p), minHeight: 28, px: 1, fontSize: 12.5 }}
                >
                  قبلی
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={ocrQueueIndex >= ocrQueue.length - 1}
                  onClick={() => {
                    const nextIdx = ocrQueueIndex + 1;
                    setOcrQueueIndex(nextIdx);
                    applyTruckDraftToForm(ocrQueue[nextIdx]);
                  }}
                  sx={{ ...precisionSecondaryButtonSx(p), minHeight: 28, px: 1, fontSize: 12.5 }}
                >
                  بعدی
                </Button>
                <Button
                  size="small"
                  variant="text"
                  onClick={() => setOcrQueue([])}
                  sx={{ minWidth: 'auto', px: 0.75, fontSize: 12.5, color: p.textSecondary }}
                >
                  بستن
                </Button>
              </Stack>
            </Box>
          )}

          {formError && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="error">{formError}</TenantInfoAlert>
            </Box>
          )}

          {isWaterAlert && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="error" icon={<Iconify icon="ph:warning-fill" width={20} />}>
                افزودن آب کارگاهی ({toPersianNumber(waterAddedLiters)} لیتر) ثبت شد و هشدار فوری برای سرپرست کنترل کیفیت ارسال می‌شود.
              </TenantInfoAlert>
            </Box>
          )}

          {isSlumpOutOfRange && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="warning" icon={<Iconify icon="ph:alarm-fill" width={20} />}>
                اسلامپ نهایی ({toPersianNumber(finalSlumpMm ?? '')} میلی‌متر) خارج از بازهٔ استاندارد ۶۰ الی ۱۸۰ میلی‌متر است.
              </TenantInfoAlert>
            </Box>
          )}

          <Stack spacing={2.5}>
            {dispatchedTrucks.length > 0 && (
              <Box>
                <Typography variant="caption" sx={{ display: 'block', mb: 0.75, fontWeight: 700, color: p.textSecondary }}>
                  انتخاب سریع از تراک‌های اعزام‌شده به این سفارش:
                </Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  {dispatchedTrucks.map((truck) => {
                    const selected = selectedTruckId === truck.id;
                    const alreadyChecked = checkedTruckIds.has(truck.id);
                    return (
                      <ButtonBase
                        key={truck.id}
                        onClick={() => {
                          setSelectedTruckId(truck.id);
                          setPlateNumber(truck.plateNumber);
                        }}
                        sx={{
                          ...precisionBrandChipButtonSx(p, selected),
                          px: 1.25,
                          py: 0.55,
                          fontSize: 12.5,
                          gap: 0.5,
                          ...(alreadyChecked && !selected
                            ? {
                                borderColor: p.tones.success.border,
                                bgcolor: p.tones.success.bg,
                                color: p.tones.success.fg,
                              }
                            : {}),
                        }}
                      >
                        {alreadyChecked && (
                          <Iconify icon="ph:check-circle-fill" width={14} />
                        )}
                        <span>
                          {`${toPersianNumber(truck.plateNumber)}${truck.partIndex ? ` (پارت ${toPersianNumber(truck.partIndex)})` : ''}${truck.driverName ? ` · ${truck.driverName}` : ''}`}
                        </span>
                      </ButtonBase>
                    );
                  })}
                </Stack>
              </Box>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="شماره پلاک یا کد تراک‌میکسر"
                required
                fullWidth
                value={toPersianNumber(plateNumber)}
                onChange={(e) => {
                  setSelectedTruckId(null);
                  setPlateNumber(toPersianNumber(e.target.value));
                }}
                placeholder="مثال: ۱۲ ع ۳۴۵ ایران ۶۷"
                slotProps={{ input: { style: { fontSize: 18, fontWeight: 700, minHeight: 54 } } }}
              />
              <TextField
                label="نوع / رده بتن سفارش"
                fullWidth
                value={toPersianNumber(`${orderSummary?.concreteGrade || '—'}${orderSummary?.concreteType ? ` · ${orderSummary.concreteType}` : ''}`)}
                slotProps={{ input: { readOnly: true, style: { minHeight: 54, fontWeight: 700 } } }}
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <Stack spacing={0.75} sx={{ flex: 1 }}>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <IconButton
                    size="small"
                    aria-label="کاهش دمای هوا"
                    onClick={() => setAmbientTempC((v) => Number((v - 1).toFixed(1)))}
                    sx={{ border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle, borderRadius: '10px', width: 42, height: 48 }}
                  >
                    <Iconify icon="ph:minus" width={16} />
                  </IconButton>
                  <TextField
                    label="دمای هوای کارگاه (°C)"
                    required
                    fullWidth
                    value={toPersianNumber(ambientTempC)}
                    onChange={(e) => {
                      const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: true, allowNegative: true });
                      setAmbientTempC(clean === '' || clean === '-' ? 0 : Number(clean));
                    }}
                    slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { style: { fontSize: 18, fontWeight: 800, minHeight: 50 } } }}
                  />
                  <IconButton
                    size="small"
                    aria-label="افزایش دمای هوا"
                    onClick={() => setAmbientTempC((v) => Number((v + 1).toFixed(1)))}
                    sx={{ border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle, borderRadius: '10px', width: 42, height: 48 }}
                  >
                    <Iconify icon="ph:plus" width={16} />
                  </IconButton>
                </Stack>
              </Stack>

              <Stack spacing={0.75} sx={{ flex: 1 }}>
                <Stack direction="row" spacing={0.75} alignItems="flex-start">
                  <IconButton
                    size="small"
                    aria-label="کاهش دمای بتن"
                    onClick={() => setTemperatureC((v) => Number((v - 1).toFixed(1)))}
                    sx={{ border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle, borderRadius: '10px', width: 42, height: 48, mt: 0.25 }}
                  >
                    <Iconify icon="ph:minus" width={16} />
                  </IconButton>
                  <TextField
                    label="دمای بتن (°C)"
                    required
                    fullWidth
                    value={toPersianNumber(temperatureC)}
                    onChange={(e) => {
                      const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: true, allowNegative: true });
                      setTemperatureC(clean === '' || clean === '-' ? 0 : Number(clean));
                    }}
                    helperText="بازهٔ بهینه: ۱۰ تا ۳۲ درجه"
                    slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { style: { fontSize: 18, fontWeight: 800, minHeight: 50 } } }}
                  />
                  <IconButton
                    size="small"
                    aria-label="افزایش دمای بتن"
                    onClick={() => setTemperatureC((v) => Number((v + 1).toFixed(1)))}
                    sx={{ border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle, borderRadius: '10px', width: 42, height: 48, mt: 0.25 }}
                  >
                    <Iconify icon="ph:plus" width={16} />
                  </IconButton>
                </Stack>
              </Stack>
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="تعداد سری نمونه پیشنهادی"
                fullWidth
                value={toPersianNumber(confirmedSampleGroups)}
                onChange={(e) => {
                  const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: false });
                  setConfirmedSampleGroups(Math.max(1, Number(clean || 1)));
                }}
                helperText={`پیشنهاد سیستم: ${toPersianNumber(suggestedSampleGroups)} سری`}
                slotProps={{ htmlInput: { inputMode: 'numeric' }, input: { style: { fontWeight: 800, minHeight: 50 } } }}
              />
              <TextField
                label="کل تعداد قالب‌های این بتن‌ریزی"
                fullWidth
                value={toPersianNumber(confirmedMoldCount)}
                onChange={(e) => {
                  const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: false });
                  setConfirmedMoldCount(Math.max(1, Number(clean || 1)));
                }}
                helperText={`پیشنهاد سیستم: ${toPersianNumber(suggestedMoldCount)} قالب`}
                slotProps={{ htmlInput: { inputMode: 'numeric' }, input: { style: { fontWeight: 800, minHeight: 50 } } }}
              />
            </Stack>

            {/* بند ۳: اسلامپ ورودی و اسلامپ نهایی تحویلی به پمپ */}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <Stack spacing={0.75} sx={{ flex: 1 }}>
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <IconButton
                    size="small"
                    aria-label="کاهش اسلامپ اولیه"
                    onClick={() => setInitialSlumpMm((v) => Math.max(0, v - 10))}
                    sx={{ border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle, borderRadius: '10px', width: 42, height: 48 }}
                  >
                    <Iconify icon="ph:minus" width={16} />
                  </IconButton>
                  <TextField
                    label="اسلامپ اولیهٔ ورودی (mm)"
                    required
                    fullWidth
                    value={toPersianNumber(initialSlumpMm)}
                    onChange={(e) => {
                      const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: false });
                      setInitialSlumpMm(Number(clean || 0));
                    }}
                    slotProps={{ htmlInput: { inputMode: 'numeric' }, input: { style: { fontSize: 18, fontWeight: 800, minHeight: 50 } } }}
                  />
                  <IconButton
                    size="small"
                    aria-label="افزایش اسلامپ اولیه"
                    onClick={() => setInitialSlumpMm((v) => Math.min(300, v + 10))}
                    sx={{ border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle, borderRadius: '10px', width: 42, height: 48 }}
                  >
                    <Iconify icon="ph:plus" width={16} />
                  </IconButton>
                </Stack>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                  {[80, 100, 120, 140, 160].map((val) => (
                    <ButtonBase
                      key={`init-${val}`}
                      onClick={() => setInitialSlumpMm(val)}
                      sx={{ ...precisionBrandChipButtonSx(p, initialSlumpMm === val), px: 1, py: 0.3, fontSize: 12.5 }}
                    >
                      {toPersianNumber(val)}
                    </ButtonBase>
                  ))}
                </Stack>
              </Stack>

              <Stack spacing={0.75} sx={{ flex: 1 }}>
                <Stack direction="row" spacing={0.75} alignItems="flex-start">
                  <IconButton
                    size="small"
                    aria-label="کاهش اسلامپ نهایی"
                    onClick={() => setFinalSlumpMm((v) => Math.max(0, v - 10))}
                    sx={{ border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle, borderRadius: '10px', width: 42, height: 48, mt: 0.25 }}
                  >
                    <Iconify icon="ph:minus" width={16} />
                  </IconButton>
                  <TextField
                    label="اسلامپ نهایی تحویلی به پمپ (mm)"
                    required
                    fullWidth
                    value={toPersianNumber(finalSlumpMm)}
                    onChange={(e) => {
                      const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: false });
                      setFinalSlumpMm(Number(clean || 0));
                    }}
                    helperText={
                      targetSlumpMm != null
                        ? `اسلامپ هدف سفارش: ${toPersianNumber(targetSlumpMm)}mm | بازهٔ مجاز: ۶۰ الی ۱۸۰ میلی‌متر`
                        : 'بازهٔ مجاز: ۶۰ الی ۱۸۰ میلی‌متر'
                    }
                    slotProps={{
                      htmlInput: { inputMode: 'numeric' },
                      input: {
                        style: {
                          fontSize: 18,
                          fontWeight: 800,
                          color: isSlumpOutOfRange ? '#D32F2F' : undefined,
                          minHeight: 50,
                        },
                      },
                    }}
                  />
                  <IconButton
                    size="small"
                    aria-label="افزایش اسلامپ نهایی"
                    onClick={() => setFinalSlumpMm((v) => Math.min(300, v + 10))}
                    sx={{ border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle, borderRadius: '10px', width: 42, height: 48, mt: 0.25 }}
                  >
                    <Iconify icon="ph:plus" width={16} />
                  </IconButton>
                </Stack>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                  {[80, 100, 120, 140, 160].map((val) => (
                    <ButtonBase
                      key={`fin-${val}`}
                      onClick={() => setFinalSlumpMm(val)}
                      sx={{ ...precisionBrandChipButtonSx(p, finalSlumpMm === val), px: 1, py: 0.3, fontSize: 12.5 }}
                    >
                      {toPersianNumber(val)}
                    </ButtonBase>
                  ))}
                </Stack>
              </Stack>
            </Stack>

            {/* بند ۳ و ۶: افزودنی و محل مصرف (دیگ تراک / وان پمپ) */}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="افزودنی مصرفی برای تنظیم اسلامپ (اختیاری)"
                fullWidth
                value={additiveCode}
                onChange={(e) => setAdditiveCode(e.target.value)}
                placeholder="مثال: روان‌کننده SP4"
                slotProps={{ input: { style: { minHeight: 54 } } }}
              />
              <TextField
                label="مقدار افزودنی (لیتر)"
                fullWidth
                value={toPersianNumber(additiveAmountLiters)}
                onChange={(e) => setAdditiveAmountLiters(sanitizePersianNumericInput(e.target.value))}
                placeholder="۰"
                slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { style: { minHeight: 54 } } }}
              />
              <TextField
                select
                label="محل افزودن"
                fullWidth
                value={additiveLocation}
                onChange={(e) => setAdditiveLocation(e.target.value as 'TRUCK_DRUM' | 'PUMP_HOPPER')}
                slotProps={{ input: { style: { minHeight: 54 } } }}
              >
                <MenuItem value="TRUCK_DRUM">دیگ تراک‌میکسر</MenuItem>
                <MenuItem value="PUMP_HOPPER">وان پمپ (افت اسلامپ حین تخلیه)</MenuItem>
              </TextField>
            </Stack>

            {/* بند ۹: استاندارد ۶۰۴۴ هنگام تأمین افزودنی/آب توسط پروژه */}
            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: clientSuppliedAdditive ? p.tones.warning.border : p.border,
                bgcolor: clientSuppliedAdditive ? p.tones.warning.bg : p.surfaceSubtle,
              }}
            >
              <FormControlLabel
                control={
                  <Switch
                    checked={clientSuppliedAdditive}
                    onChange={(e) => setClientSuppliedAdditive(e.target.checked)}
                    color="warning"
                  />
                }
                label={
                  <Typography variant="body2" fontWeight={800} sx={{ color: p.textPrimary }}>
                    پروژه/خریدار رأساً آب یا افزودنی اضافه می‌کند (مشمول استاندارد ۶۰۴۴)
                  </Typography>
                }
              />
              {clientSuppliedAdditive && (
                <Box sx={{ mt: 1 }}>
                  <Box sx={{ mb: 1.25 }}>
                    <TenantInfoAlert severity="warning">
                      طبق استاندارد ۶۰۴۴، اگر خریدار ماده یا آب به بتن اضافه کند مسئولیت کیفیت با خریدار است؛ پیش از هرگونه افزودن، نمونهٔ شاهد از بتن کارخانه گرفته شود.
                    </TenantInfoAlert>
                  </Box>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={witnessSampleTakenBeforeAddition}
                        onChange={(e) => setWitnessSampleTakenBeforeAddition(e.target.checked)}
                      />
                    }
                    label={
                      <Typography variant="body2" fontWeight={700} sx={{ color: p.textPrimary }}>
                        نمونه‌گیری شاهد قبل از اضافه شدن آب/افزودنی خریدار انجام شد
                      </Typography>
                    }
                  />
                </Box>
              )}
            </Box>

            {/* بند ۱۱: کنترل و گزارش افزودن آب غیرمجاز */}
            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: isWaterAlert ? p.tones.danger.border : p.border,
                bgcolor: isWaterAlert ? p.tones.danger.bg : p.surfaceSubtle,
              }}
            >
              <TextField
                label="آب اضافه‌شده در کارگاه (لیتر)"
                fullWidth
                value={toPersianNumber(waterAddedLiters)}
                onChange={(e) => setWaterAddedLiters(sanitizePersianNumericInput(e.target.value))}
                helperText="در صورت افزودن آب توسط راننده، اپراتور پمپ یا اصرار کارفرما، مقدار را ثبت کنید تا به QC اعلام شود"
                slotProps={{
                  htmlInput: { inputMode: 'decimal' },
                  input: {
                    style: {
                      fontSize: 18,
                      fontWeight: 800,
                      color: isWaterAlert ? p.tones.danger.fg : undefined,
                      minHeight: 54,
                    },
                  },
                }}
              />
              {isWaterAlert && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mt: 1.5 }}>
                  <TextField
                    select
                    label="عامل اضافه‌کردن آب"
                    fullWidth
                    value={waterAddedBy}
                    onChange={(e) =>
                      setWaterAddedBy(e.target.value as 'TRUCK_DRIVER' | 'PUMP_OPERATOR' | 'CLIENT_ORDER')
                    }
                  >
                    <MenuItem value="TRUCK_DRIVER">رانندهٔ تراک‌میکسر</MenuItem>
                    <MenuItem value="PUMP_OPERATOR">اپراتور پمپ</MenuItem>
                    <MenuItem value="CLIENT_ORDER">درخواست کارفرما / پیمانکار</MenuItem>
                  </TextField>
                  <TextField
                    select
                    label="محل اضافه‌کردن آب"
                    fullWidth
                    value={waterLocation}
                    onChange={(e) => setWaterLocation(e.target.value as 'TRUCK_DRUM' | 'PUMP_HOPPER')}
                  >
                    <MenuItem value="TRUCK_DRUM">داخل دیگ تراک‌میکسر</MenuItem>
                    <MenuItem value="PUMP_HOPPER">داخل وان پمپ</MenuItem>
                  </TextField>
                </Stack>
              )}
            </Box>

            {/* بند ۱۲: ثبت خطای فنی راننده یا اپراتور پمپ */}
            <TextField
              label="گزارش خطای فنی راننده تراک یا اپراتور پمپ (در صورت مشاهده)"
              fullWidth
              value={operatorFaultNote}
              onChange={(e) => setOperatorFaultNote(e.target.value)}
              placeholder="مثال: عدم رعایت سرعت چرخش دیگ، تخلیهٔ ناگهانی، تمیز نکردن لوله..."
            />

            {/* مردودی تراک */}
            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: isRejected ? p.tones.danger.border : p.border,
                bgcolor: isRejected ? p.tones.danger.bg : p.surfaceSubtle,
              }}
            >
              <FormControlLabel
                control={
                  <Switch
                    checked={isRejected}
                    onChange={(e) => setIsRejected(e.target.checked)}
                    color="error"
                  />
                }
                label={
                  <Typography variant="body1" fontWeight={800} sx={{ color: isRejected ? p.tones.danger.fg : p.textPrimary }}>
                    تراک بتن مردود است (عدم اجازهٔ تخلیه)
                  </Typography>
                }
              />

              {isRejected && (
                <TextField
                  label="علت مردودی بتن"
                  required
                  fullWidth
                  multiline
                  rows={2}
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="مثال: گیرش بتن، اسلامپ نامناسب، تأخیر بیش از حد تراک..."
                  sx={{ mt: 2 }}
                />
              )}
            </Box>

            <Button
              variant="outlined"
              color="primary"
              onClick={() => setCameraOpen(true)}
              startIcon={<Iconify icon="ph:camera-fill" />}
              sx={{ minHeight: 52, borderRadius: '999px', fontWeight: 700 }}
            >
              عکس اسلامپ / بارنامه / تخلف ({toPersianNumber(photos.length)})
            </Button>

            <TextField
              label="توضیحات و مشاهدات کارشناسی (اختیاری)"
              fullWidth
              multiline
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="نکات مربوط به اسلامپ، پمپ یا عوامل اجرایی..."
            />

            <Button
              type="submit"
              variant="contained"
              color={isRejected ? 'error' : 'primary'}
              fullWidth
              disabled={saving}
              startIcon={<Iconify icon="ph:check-circle-fill" />}
              sx={{
                minHeight: 54,
                borderRadius: '999px',
                fontWeight: 800,
                fontSize: 15,
              }}
            >
              {saving ? 'در حال ثبت...' : isRejected ? 'ثبت مردودی تراک' : 'ثبت کنترل تراک و تأیید تخلیه'}
            </Button>

            {lastSavedPlate && onContinueToSampling && (
              <Button
                variant="outlined"
                fullWidth
                onClick={() => onContinueToSampling(lastSavedPlate)}
                startIcon={<Iconify icon="ph:cube-fill" width={18} />}
                sx={{ minHeight: 46, borderRadius: '999px', fontWeight: 800 }}
              >
                ادامه به نمونه‌گیری برای تراک {lastSavedPlate} ←
              </Button>
            )}
          </Stack>
        </CardContent>
      </Card>

      <WatermarkCameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        projectInfo={`تراک ${plateNumber || 'کارگاه'}`}
        onCapture={(dataUrl) => setPhotos((prev) => [...prev, dataUrl])}
      />

      <SignaturePadModal
        open={Boolean(pendingCheck)}
        title={`امضای کنترل تراک ${toPersianNumber(pendingCheck?.plateNumber || '')}`}
        stageLabel="کنترل تراک و بتن‌ریزی"
        saving={saving}
        onClose={() => setPendingCheck(null)}
        onConfirm={handleConfirmSignedCheck}
      />

      {recentChecks.length > 0 && (
        <Card sx={{ borderRadius: '12px', bgcolor: p.surface, border: `1px solid ${p.border}`, boxShadow: p.cardShadow }}>
          <CardContent sx={{ p: 2.5 }}>
            <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 2, color: p.textPrimary }}>
              سوابق تراک‌های بررسی‌شده ({toPersianNumber(recentChecks.length)})
            </Typography>

            <Stack spacing={1.5}>
              {recentChecks.map((tc, idx) => (
                <Box
                  key={tc.id || tc.clientId || idx}
                  sx={{
                    p: 1.75,
                    borderRadius: '10px',
                    border: `1px solid ${tc.isRejected ? p.tones.danger.border : p.border}`,
                    bgcolor: tc.isRejected ? p.tones.danger.bg : p.surfaceSubtle,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <Box>
                    <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                      <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
                        {toPersianNumber(tc.plateNumber)}
                      </Typography>
                      {tc.isOfflineUnsent && (
                        <PrecisionStatusPill label="ارسال نشده (آفلاین)" tone="warning" isDark={isDark} />
                      )}
                      {tc.isRejected && (
                        <PrecisionStatusPill label="مردود" tone="danger" isDark={isDark} />
                      )}
                      {tc.signature && (
                        <PrecisionStatusPill label="امضاشده" tone="success" isDark={isDark} dense />
                      )}
                      {tc.details?.clientSuppliedAdditive && (
                        <PrecisionStatusPill label="استاندارد ۶۰۴۴" tone="warning" isDark={isDark} hideDot />
                      )}
                    </Stack>
                    <Typography variant="caption" color="text.secondary">
                      اسلامپ نهایی: {toPersianNumber(tc.slumpMm)}mm | دما: {toPersianNumber(tc.temperatureC)}°C {tc.waterAddedLiters > 0 ? `| آب: ${toPersianNumber(tc.waterAddedLiters)}L` : ''}
                    </Typography>
                  </Box>
                  <Typography variant="caption" color="text.secondary">
                    {tc.checkedAt ? new Date(tc.checkedAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : 'اکنون'}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}
    </Stack>
  );
}
