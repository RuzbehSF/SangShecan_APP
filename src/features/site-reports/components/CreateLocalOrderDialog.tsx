import React, { useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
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
import { PUMP_TYPE_OPTIONS } from '@/features/orders/constants/pump-types';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import {
  sanitizePersianNumericInput,
  toEnglishNumber,
  toPersianNumber,
} from '@/lib/utils/persian-utils';
import { getPrecisionPalette, precisionPrimaryButtonSx, precisionSecondaryButtonSx } from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import {
  mapBatchTicketToDispatchedTrucks,
  mapOrderMixDesignToOrderDraft,
  type IncomingOcrPayload,
} from '@/features/document-ocr';
import { siteReportsApi } from '../api/siteReportsApi';
import type { DispatchedTruckSummary, SiteAssignment } from '../types';
import { calculateVolumeBalance, parseTargetStrengthMpa } from '../utils/qcCalculations';

const CONCRETE_GRADES = ['C20', 'C25', 'C30', 'C35', 'C40', 'C45', 'C50'];
const CONCRETE_TYPES = [
  { value: 'ORDINARY', label: 'معمولی' },
  { value: 'SCC', label: 'خودتراکم (SCC)' },
  { value: 'HIGH_STRENGTH', label: 'پرمقاومت' },
];

interface TruckDraft {
  plateNumber: string;
  driverName: string;
  plannedVolumeM3: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (assignment: SiteAssignment) => void;
  incomingOcr?: IncomingOcrPayload | null;
  onIncomingOcrConsumed?: (token: string) => void;
}

export function CreateLocalOrderDialog({
  open,
  onClose,
  onCreated,
  incomingOcr,
  onIncomingOcrConsumed,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [concreteGrade, setConcreteGrade] = useState('C30');
  const [concreteType, setConcreteType] = useState('ORDINARY');
  const [slumpMm, setSlumpMm] = useState('100');
  const [volumeM3, setVolumeM3] = useState('150');
  const [maxAggregateSizeMm, setMaxAggregateSizeMm] = useState('19');
  const [pumpType, setPumpType] = useState('GROUND');
  const [productionStartTime, setProductionStartTime] = useState('07:30');
  const [scheduledTime, setScheduledTime] = useState('08:00');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [mixDesignCode, setMixDesignCode] = useState('');
  const [cementKgM3, setCementKgM3] = useState('');
  const [waterCementRatio, setWaterCementRatio] = useState('');
  const [mixPaperNote, setMixPaperNote] = useState('');
  const [trucks, setTrucks] = useState<TruckDraft[]>([
    { plateNumber: '', driverName: '', plannedVolumeM3: '8' },
  ]);
  const [saving, setSaving] = useState(false);
  const consumedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open || !incomingOcr) return;
    if (consumedTokenRef.current === incomingOcr.token) return;

    if (incomingOcr.validated.docType === 'ORDER_MIX_DESIGN') {
      consumedTokenRef.current = incomingOcr.token;
      const draft = mapOrderMixDesignToOrderDraft(incomingOcr.validated);
      if (draft.customerName) setCustomerName(draft.customerName);
      if (draft.projectName || draft.destinationTitle) {
        setDestinationAddress(draft.projectName || draft.destinationTitle || '');
      }
      if (draft.concreteGrade && CONCRETE_GRADES.includes(draft.concreteGrade.toUpperCase())) {
        setConcreteGrade(draft.concreteGrade.toUpperCase());
      }
      if (draft.slumpMm != null) setSlumpMm(String(draft.slumpMm));
      if (draft.volumeM3 != null) setVolumeM3(String(draft.volumeM3));
      if (draft.maxAggregateSizeMm != null) setMaxAggregateSizeMm(String(draft.maxAggregateSizeMm));
      if (draft.mixDesignCode) setMixDesignCode(draft.mixDesignCode);
      if (draft.mixDesignPaper?.cementKgM3 != null) {
        setCementKgM3(String(draft.mixDesignPaper.cementKgM3));
      }
      if (draft.mixDesignPaper?.waterCementRatio) {
        setWaterCementRatio(draft.mixDesignPaper.waterCementRatio);
      }
      if (
        draft.mixDesignCode ||
        draft.mixDesignPaper?.cementKgM3 != null ||
        draft.mixDesignPaper?.waterCementRatio
      ) {
        setShowAdvanced(true);
      }
      toast.success('اطلاعات سفارش و طرح اختلاط در فرم بارگذاری شد');
      onIncomingOcrConsumed?.(incomingOcr.token);
      return;
    }

    if (incomingOcr.validated.docType === 'BATCH_TICKET_TRUCKS') {
      consumedTokenRef.current = incomingOcr.token;
      const mappedTrucks = mapBatchTicketToDispatchedTrucks(incomingOcr.validated);
      const nextRows: TruckDraft[] = mappedTrucks.map((t) => ({
        plateNumber: t.plateNumber,
        driverName: t.driverName ?? '',
        plannedVolumeM3: t.plannedVolumeM3 != null ? String(t.plannedVolumeM3) : '8',
      }));
      if (nextRows.length > 0) {
        setTrucks((prev) => {
          const nonEmpty = prev.filter((r) => r.plateNumber.trim().length > 0);
          return nonEmpty.length > 0 ? [...nonEmpty, ...nextRows] : nextRows;
        });
        setShowAdvanced(true);
        toast.success(`${toPersianNumber(nextRows.length)} تراک از قبض بچینگ به فرم اضافه شد`);
      }
      onIncomingOcrConsumed?.(incomingOcr.token);
    }
  }, [open, incomingOcr, onIncomingOcrConsumed]);

  const parsedTrucks: DispatchedTruckSummary[] = useMemo(
    () =>
      trucks
        .filter((t) => t.plateNumber.trim().length > 0)
        .map((t, idx) => ({
          id: `trk-local-${Date.now()}-${idx + 1}`,
          plateNumber: toPersianNumber(t.plateNumber.trim()),
          driverName: t.driverName.trim() || null,
          plannedVolumeM3: Number(t.plannedVolumeM3) > 0 ? Number(t.plannedVolumeM3) : null,
          partIndex: idx + 1,
        })),
    [trucks],
  );

  const volumeBalance = useMemo(
    () => calculateVolumeBalance(Number(volumeM3) || 0, parsedTrucks),
    [volumeM3, parsedTrucks],
  );

  const resetForm = () => {
    setCustomerName('');
    setCustomerPhone('');
    setOrderNumber('');
    setDestinationAddress('');
    setConcreteGrade('C30');
    setConcreteType('ORDINARY');
    setSlumpMm('100');
    setVolumeM3('150');
    setMaxAggregateSizeMm('19');
    setPumpType('GROUND');
    setProductionStartTime('07:30');
    setScheduledTime('08:00');
    setMixDesignCode('');
    setCementKgM3('');
    setWaterCementRatio('');
    setMixPaperNote('');
    setTrucks([{ plateNumber: '', driverName: '', plannedVolumeM3: '8' }]);
    setShowAdvanced(false);
  };

  const fillDemoPreset = () => {
    setCustomerName('ساختمان مسکونی آفتاب — شرکت ساختمانی X');
    setCustomerPhone('09121112233');
    setOrderNumber('ORD-1405-150');
    setDestinationAddress('تهران، منطقه ۲، بلوار دریا');
    setConcreteGrade('C30');
    setConcreteType('ORDINARY');
    setSlumpMm('100');
    setVolumeM3('24');
    setMaxAggregateSizeMm('19');
    setPumpType('GROUND');
    setProductionStartTime('07:30');
    setScheduledTime('08:00');
    setMixDesignCode('MD-C30-19-A');
    setCementKgM3('360');
    setWaterCementRatio('0.45');
    setMixPaperNote('فوق‌روان‌کننده کربوکسیلات ۱٪ وزن سیمان');
    setTrucks([
      { plateNumber: '۲۱ ع ۴۵۶ ایران ۱۱', driverName: 'حسین کریمی', plannedVolumeM3: '8' },
      { plateNumber: '۴۴ ب ۷۸۲ ایران ۱۱', driverName: 'رضا محمدی', plannedVolumeM3: '8' },
      { plateNumber: '۲۱ ع ۴۵۶ ایران ۱۱', driverName: 'حسین کریمی', plannedVolumeM3: '8' },
    ]);
    setShowAdvanced(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      toast.error('نام کارفرما یا پروژه الزامی است');
      return;
    }

    setSaving(true);
    try {
      const targetStrengthMpa = parseTargetStrengthMpa(concreteGrade) ?? undefined;
      const created = await siteReportsApi.createLocalOrder({
        orderNumber: toEnglishNumber(orderNumber.trim()) || undefined,
        customerName: customerName.trim(),
        customerPhone: toEnglishNumber(customerPhone.trim()) || undefined,
        destinationAddress: destinationAddress.trim() || undefined,
        concreteGrade,
        concreteType,
        targetStrengthMpa,
        maxAggregateSizeMm: Number(maxAggregateSizeMm) > 0 ? Number(maxAggregateSizeMm) : undefined,
        slumpMm: Number(slumpMm) > 0 ? Number(slumpMm) : undefined,
        volumeM3: Number(volumeM3) > 0 ? Number(volumeM3) : undefined,
        pumpType,
        productionStartTime: toEnglishNumber(productionStartTime.trim()) || undefined,
        scheduledTime: toEnglishNumber(scheduledTime.trim()) || undefined,
        mixDesignCode: mixDesignCode.trim() || undefined,
        mixDesignPaper:
          mixDesignCode.trim() || cementKgM3.trim() || waterCementRatio.trim() || mixPaperNote.trim()
            ? {
                code: mixDesignCode.trim() || null,
                cementKgM3: Number(cementKgM3) > 0 ? Number(cementKgM3) : null,
                waterCementRatio: waterCementRatio.trim() || null,
                additiveName: mixPaperNote.trim() || null,
              }
            : null,
        dispatchedTrucks: parsedTrucks,
      });
      toast.success('سفارش جدید ثبت شد');
      resetForm();
      onCreated(created);
      onClose();
    } catch {
      toast.error('خطا در ثبت سفارش');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" dir="rtl" scroll="paper">
      {/* Mobile drag pill */}
      <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
        <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
      </Box>

      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, pb: 1 }}>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Iconify icon="ph:plus-circle-fill" width={20} sx={{ color: p.tones.brand.fg }} />
          <span>سفارش جدید</span>
        </Stack>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Button
            size="small"
            variant="outlined"
            onClick={fillDemoPreset}
            sx={{ ...precisionSecondaryButtonSx(p), minHeight: 30, px: 1.25, fontSize: 12.5 }}
          >
            نمونه آماده
          </Button>
          <IconButton size="small" onClick={onClose} aria-label="بستن">
            <Iconify icon="ph:x" width={18} />
          </IconButton>
        </Stack>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor: p.border }}>
        <Stack component="form" id="create-local-order-form" onSubmit={handleSubmit} spacing={1.5} sx={{ pt: 0.5 }}>
          <TextField
            size="small"
            label="نام پروژه / کارفرما *"
            placeholder="مثلاً: ساختمان مسکونی آفتاب"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            fullWidth
            required
          />

          <Stack direction="row" spacing={1}>
            <TextField
              size="small"
              select
              label="رده بتن"
              value={concreteGrade}
              onChange={(e) => setConcreteGrade(e.target.value)}
              fullWidth
            >
              {CONCRETE_GRADES.map((g) => (
                <MenuItem key={g} value={g}>{toPersianNumber(g)}</MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              label="حجم (م.م)"
              value={toPersianNumber(volumeM3)}
              onChange={(e) => setVolumeM3(sanitizePersianNumericInput(e.target.value))}
              fullWidth
              inputProps={{ inputMode: 'decimal' }}
            />
            <TextField
              size="small"
              label="اسلامپ (mm)"
              value={toPersianNumber(slumpMm)}
              onChange={(e) => setSlumpMm(sanitizePersianNumericInput(e.target.value, { allowDecimal: false }))}
              fullWidth
              inputProps={{ inputMode: 'numeric' }}
            />
          </Stack>

          <Stack direction="row" spacing={1}>
            <TextField
              size="small"
              label="تولید کارخانه"
              value={toPersianNumber(productionStartTime)}
              onChange={(e) => setProductionStartTime(toEnglishNumber(e.target.value))}
              fullWidth
              inputProps={{ inputMode: 'numeric' }}
            />
            <TextField
              size="small"
              label="ساعت بتن‌ریزی"
              value={toPersianNumber(scheduledTime)}
              onChange={(e) => setScheduledTime(toEnglishNumber(e.target.value))}
              fullWidth
              inputProps={{ inputMode: 'numeric' }}
            />
          </Stack>

          <TextField
            size="small"
            label="آدرس پروژه"
            value={destinationAddress}
            onChange={(e) => setDestinationAddress(e.target.value)}
            fullWidth
          />

          {/* Collapsible Advanced: Mix design & Trucks */}
          <Button
            size="small"
            variant="outlined"
            onClick={() => setShowAdvanced((prev) => !prev)}
            endIcon={<Iconify icon={showAdvanced ? 'ph:caret-up' : 'ph:caret-down'} width={15} />}
            sx={{ ...precisionSecondaryButtonSx(p), justifyContent: 'space-between', px: 1.5, minHeight: 36 }}
          >
            <span>
              جزئیات بیشتر (طرح اختلاط و {toPersianNumber(parsedTrucks.length)} تراک)
            </span>
          </Button>

          <Collapse in={showAdvanced}>
            <Stack spacing={1.25} sx={{ pt: 0.5 }}>
              <Stack direction="row" spacing={1}>
                <TextField
                  size="small"
                  label="شماره سفارش"
                  placeholder="خودکار"
                  value={toPersianNumber(orderNumber)}
                  onChange={(e) => setOrderNumber(toEnglishNumber(e.target.value))}
                  fullWidth
                />
                <TextField
                  size="small"
                  label="تلفن کارگاه"
                  value={toPersianNumber(customerPhone)}
                  onChange={(e) => setCustomerPhone(toEnglishNumber(e.target.value))}
                  fullWidth
                  inputProps={{ inputMode: 'tel' }}
                />
              </Stack>

              <Stack direction="row" spacing={1}>
                <TextField size="small" select label="نوع بتن" value={concreteType} onChange={(e) => setConcreteType(e.target.value)} fullWidth>
                  {CONCRETE_TYPES.map((t) => (
                    <MenuItem key={t.value} value={t.value}>{t.label}</MenuItem>
                  ))}
                </TextField>
                <TextField size="small" select label="روش تخلیه" value={pumpType} onChange={(e) => setPumpType(e.target.value)} fullWidth>
                  {PUMP_TYPE_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                  ))}
                </TextField>
              </Stack>

              <Stack direction="row" spacing={1}>
                <TextField
                  size="small"
                  label="کد طرح اختلاط"
                  value={toPersianNumber(mixDesignCode)}
                  onChange={(e) => setMixDesignCode(toEnglishNumber(e.target.value))}
                  fullWidth
                />
                <TextField
                  size="small"
                  label="عیار سیمان"
                  value={toPersianNumber(cementKgM3)}
                  onChange={(e) => setCementKgM3(sanitizePersianNumericInput(e.target.value))}
                  fullWidth
                  inputProps={{ inputMode: 'numeric' }}
                />
                <TextField
                  size="small"
                  label="نسبت W/C"
                  value={toPersianNumber(waterCementRatio)}
                  onChange={(e) => setWaterCementRatio(sanitizePersianNumericInput(e.target.value))}
                  fullWidth
                  inputProps={{ inputMode: 'decimal' }}
                />
              </Stack>

              <Stack direction="row" spacing={1}>
                <TextField
                  size="small"
                  label="حداکثر سنگدانه (mm)"
                  value={toPersianNumber(maxAggregateSizeMm)}
                  onChange={(e) => setMaxAggregateSizeMm(sanitizePersianNumericInput(e.target.value, { allowDecimal: false }))}
                  sx={{ width: 135 }}
                  inputProps={{ inputMode: 'numeric' }}
                />
                <TextField
                  size="small"
                  label="یادداشت کاغذ طرح"
                  value={mixPaperNote}
                  onChange={(e) => setMixPaperNote(e.target.value)}
                  fullWidth
                />
              </Stack>

              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="caption" fontWeight={800}>
                  تراک‌میکسرها ({toPersianNumber(parsedTrucks.length)})
                </Typography>
                <PrecisionStatusPill
                  label={toPersianNumber(volumeBalance.label)}
                  tone={volumeBalance.isBalanced ? 'success' : parsedTrucks.length > 0 ? 'warning' : 'neutral'}
                  isDark={isDark}
                  dense
                />
              </Stack>

              {trucks.map((trk, idx) => (
                <Stack key={idx} direction="row" spacing={0.75} alignItems="center">
                  <TextField
                    size="small"
                    label="پلاک"
                    value={toPersianNumber(trk.plateNumber)}
                    onChange={(e) => {
                      const next = [...trucks];
                      next[idx] = { ...next[idx], plateNumber: toPersianNumber(e.target.value) };
                      setTrucks(next);
                    }}
                    sx={{ flex: 1.3 }}
                  />
                  <TextField
                    size="small"
                    label="راننده"
                    value={trk.driverName}
                    onChange={(e) => {
                      const next = [...trucks];
                      next[idx] = { ...next[idx], driverName: e.target.value };
                      setTrucks(next);
                    }}
                    sx={{ flex: 1 }}
                  />
                  <TextField
                    size="small"
                    label="حجم"
                    value={toPersianNumber(trk.plannedVolumeM3)}
                    onChange={(e) => {
                      const next = [...trucks];
                      next[idx] = { ...next[idx], plannedVolumeM3: sanitizePersianNumericInput(e.target.value) };
                      setTrucks(next);
                    }}
                    inputProps={{ inputMode: 'decimal' }}
                    sx={{ width: 68 }}
                  />
                  {trucks.length > 1 && (
                    <IconButton
                      size="small"
                      color="error"
                      onClick={() => setTrucks((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Iconify icon="ph:minus" width={15} />
                    </IconButton>
                  )}
                </Stack>
              ))}

              <Button
                size="small"
                variant="outlined"
                onClick={() => setTrucks((prev) => [...prev, { plateNumber: '', driverName: '', plannedVolumeM3: '8' }])}
                startIcon={<Iconify icon="ph:plus" width={15} />}
                sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start', minHeight: 32 }}
              >
                افزودن تراک
              </Button>
            </Stack>
          </Collapse>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ gap: 1 }}>
        <Button onClick={onClose} disabled={saving} sx={precisionSecondaryButtonSx(p)}>
          انصراف
        </Button>
        <Button
          type="submit"
          form="create-local-order-form"
          variant="contained"
          disabled={saving}
          sx={{ ...precisionPrimaryButtonSx(p), flex: 1, minHeight: 42 }}
        >
          {saving ? 'در حال ثبت...' : 'ثبت سفارش'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
