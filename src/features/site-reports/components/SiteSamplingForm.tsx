'use client';

import React, { useState } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import { toast } from 'sonner';
import { Iconify } from '@/components/ui/iconify';
import {
  DocumentOcrModal,
  mapSiteSamplingLogToSampleDrafts,
  OcrQueueBanner,
  type DocumentOcrApplyPayload,
} from '@/features/document-ocr';
import { TenantInfoAlert } from '@/features/tenant-panel/components/TenantInfoAlert';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getApiErrorMessage } from '@/shared/api/parse-api-error';
import { sanitizePersianNumericInput, toEnglishNumber, toPersianNumber } from '@/lib/utils/persian-utils';
import {
  getPrecisionPalette,
  precisionBrandChipButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { DigitalSignatureRecord, DispatchedTruckSummary, SampleBreakTest, SiteSample } from '../types';
import { SignaturePadModal } from './SignaturePadModal';
import { WatermarkCameraModal } from './WatermarkCameraModal';

interface Props {
  orderId: string;
  assignmentId?: string;
  initialPlateNumber?: string;
  suggestedMoldCount?: number;
  concreteGrade?: string | null;
  dispatchedTrucks?: DispatchedTruckSummary[];
  onSaved: (sample: SiteSample) => void | Promise<void>;
  onRecordBreakTest?: (
    sampleId: string,
    breakTest: Omit<SampleBreakTest, 'id' | 'testedAt'>,
  ) => void | Promise<void>;
  recentSamples?: SiteSample[];
}

export function SiteSamplingForm({
  orderId,
  assignmentId,
  initialPlateNumber = '',
  suggestedMoldCount = 9,
  concreteGrade,
  dispatchedTrucks = [],
  onSaved,
  onRecordBreakTest,
  recentSamples = [],
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [sampleCode, setSampleCode] = useState(`SMP-${Math.floor(1000 + Math.random() * 9000)}`);
  const [plateNumber, setPlateNumber] = useState(initialPlateNumber);
  const [specimenShape, setSpecimenShape] = useState<'CUBE' | 'CYLINDER'>('CUBE');
  const [cubeCount, setCubeCount] = useState<number>(suggestedMoldCount > 0 ? Math.min(suggestedMoldCount, 9) : 9);
  const [ambientTempC, setAmbientTempC] = useState<number>(26);
  const [weatherCondition, setWeatherCondition] = useState('آفتابی و معتدل');
  const [locationName, setLocationName] = useState('');
  const [withSupervisionLab, setWithSupervisionLab] = useState(true);
  const [placedOnLevelSurface, setPlacedOnLevelSurface] = useState(true);
  const [protectedUnderNylon, setProtectedUnderNylon] = useState(true);
  const [isPreAdditionWitnessSample, setIsPreAdditionWitnessSample] = useState(false);
  const [supervisionLabErrorObserved, setSupervisionLabErrorObserved] = useState(false);
  const [supervisionLabErrorNotifiedRep, setSupervisionLabErrorNotifiedRep] = useState(false);
  const [supervisionLabErrorNote, setSupervisionLabErrorNote] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [submittedCode, setSubmittedCode] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [breakTarget, setBreakTarget] = useState<SiteSample | null>(null);
  const [breakAgeDays, setBreakAgeDays] = useState<number>(28);
  const [breakLoadKn, setBreakLoadKn] = useState<string>('');
  const [breakStrengthMpa, setBreakStrengthMpa] = useState<string>('');
  const [breakPassed, setBreakPassed] = useState<boolean>(true);
  const [breakNotes, setBreakNotes] = useState<string>('');
  const [savingBreak, setSavingBreak] = useState<boolean>(false);
  const [pendingSample, setPendingSample] = useState<SiteSample | null>(null);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrJobId, setOcrJobId] = useState<string | undefined>(undefined);
  const [ocrQueue, setOcrQueue] = useState<Array<Omit<SiteSample, 'id'>>>([]);
  const [ocrQueueIndex, setOcrQueueIndex] = useState(0);

  const applySampleDraftToForm = (draft: Omit<SiteSample, 'id'>) => {
    if (draft.sampleCode) setSampleCode(draft.sampleCode);
    if (draft.plateNumber) setPlateNumber(draft.plateNumber);
    if (draft.specimenShape) setSpecimenShape(draft.specimenShape);
    if (draft.cubeCount > 0) setCubeCount(draft.cubeCount);
    if (draft.ambientTempC != null) setAmbientTempC(draft.ambientTempC);
    if (draft.weatherCondition) setWeatherCondition(draft.weatherCondition);
    if (draft.locationName) setLocationName(draft.locationName);
    if (draft.details) {
      if (draft.details.placedOnLevelSurface != null) {
        setPlacedOnLevelSurface(draft.details.placedOnLevelSurface);
      }
      if (draft.details.protectedUnderNylon != null) {
        setProtectedUnderNylon(draft.details.protectedUnderNylon);
      }
      if (draft.details.withSupervisionLab != null) {
        setWithSupervisionLab(draft.details.withSupervisionLab);
      }
      if (draft.details.isPreAdditionWitnessSample != null) {
        setIsPreAdditionWitnessSample(draft.details.isPreAdditionWitnessSample);
      }
      if (draft.details.supervisionLabErrorObserved != null) {
        setSupervisionLabErrorObserved(draft.details.supervisionLabErrorObserved);
      }
      setSupervisionLabErrorNote(draft.details.supervisionLabErrorNote ?? '');
    }
    setNotes(draft.notes ?? '');
  };

  const handleOcrApply = (result: DocumentOcrApplyPayload) => {
    if (result.validated.docType !== 'SITE_SAMPLING_LOG') return;
    const mapped = mapSiteSamplingLogToSampleDrafts(result.validated, {
      orderId,
      siteAssignmentId: assignmentId,
    });
    if (mapped.length === 0) return;
    applySampleDraftToForm(mapped[0]);
    if (mapped.length > 1) {
      setOcrQueue(mapped);
      setOcrQueueIndex(0);
    } else {
      setOcrQueue([]);
      setOcrQueueIndex(0);
    }
    toast.success('اطلاعات نمونه‌گیری در فرم بارگذاری شد');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!plateNumber.trim() || !sampleCode.trim()) {
      setFormError('شماره پلاک تراک و کد نمونه الزامی هستند.');
      return;
    }
    if (!Number.isFinite(cubeCount) || cubeCount < 1) {
      setFormError('تعداد قالب‌های تهیه‌شده باید حداقل ۱ عدد باشد.');
      return;
    }
    if (supervisionLabErrorObserved && !supervisionLabErrorNote.trim()) {
      setFormError('در صورت مشاهدهٔ خطای آزمایشگاه نظارت، شرح خطا را بنویسید.');
      return;
    }

    const payload: SiteSample = {
      orderId,
      siteAssignmentId: assignmentId || null,
      sampleCode: sampleCode.trim(),
      plateNumber: plateNumber.trim(),
      cubeCount: Number(cubeCount),
      specimenShape,
      dimensionsMm: specimenShape === 'CYLINDER' ? '150x300' : '150x150x150',
      plannedAgeDays: [3, 7, 28],
      custodyStatus: 'AT_SITE',
      ambientTempC: Number(ambientTempC),
      weatherCondition: weatherCondition.trim() || null,
      locationName: locationName.trim() || null,
      photos,
      notes: notes.trim() || null,
      details: {
        withSupervisionLab,
        placedOnLevelSurface,
        protectedUnderNylon,
        isPreAdditionWitnessSample,
        supervisionLabErrorObserved,
        supervisionLabErrorNotifiedRep: supervisionLabErrorObserved
          ? supervisionLabErrorNotifiedRep
          : false,
        supervisionLabErrorNote: supervisionLabErrorObserved
          ? supervisionLabErrorNote.trim()
          : null,
      },
    };
    setPendingSample(payload);
  };

  const handleConfirmSignedSample = async (signature: DigitalSignatureRecord) => {
    if (!pendingSample) return;
    setSaving(true);
    try {
      const payloadWithSig: SiteSample = { ...pendingSample, signature };
      await onSaved(payloadWithSig);
      setSubmittedCode(payloadWithSig.sampleCode);
      setPendingSample(null);

      setSampleCode(`SMP-${Math.floor(1000 + Math.random() * 9000)}`);
      setIsPreAdditionWitnessSample(false);
      setSupervisionLabErrorObserved(false);
      setSupervisionLabErrorNotifiedRep(false);
      setSupervisionLabErrorNote('');
      setPhotos([]);
      setNotes('');
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'خطا در ثبت نمونه‌گیری'));
      setPendingSample(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={3}>
      <OcrQueueBanner
        docTypes={['SITE_SAMPLING_LOG']}
        orderId={orderId}
        onOpenJob={(job) => {
          setOcrJobId(job.id);
          setOcrOpen(true);
        }}
      />

      {ocrQueue.length > 1 && (
        <Box
          sx={{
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
                applySampleDraftToForm(ocrQueue[prevIdx]);
              }}
              sx={{ ...precisionSecondaryButtonSx(p), minHeight: 28, px: 1, fontSize: 11 }}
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
                applySampleDraftToForm(ocrQueue[nextIdx]);
              }}
              sx={{ ...precisionSecondaryButtonSx(p), minHeight: 28, px: 1, fontSize: 11 }}
            >
              بعدی
            </Button>
            <Button
              size="small"
              variant="text"
              onClick={() => setOcrQueue([])}
              sx={{ minWidth: 'auto', px: 0.75, fontSize: 11, color: p.textSecondary }}
            >
              بستن
            </Button>
          </Stack>
        </Box>
      )}

      <Card
        component="form"
        onSubmit={handleSubmit}
        sx={{
          borderRadius: '12px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
            <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
              نمونه‌گیری کارگاه
            </Typography>
            <Stack direction="row" spacing={0.75} alignItems="center">
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setOcrJobId(undefined);
                  setOcrOpen(true);
                }}
                startIcon={<Iconify icon="ph:camera-plus" width={15} />}
                sx={{ ...precisionSecondaryButtonSx(p), minHeight: 30, px: 1.1, fontSize: 11.5 }}
              >
                اسکن برگه نمونه‌گیری
              </Button>
              <PrecisionStatusPill label="تحویل به آزمایشگاه" tone="live" isDark={isDark} dense />
            </Stack>
          </Stack>

          {formError && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="error">{formError}</TenantInfoAlert>
            </Box>
          )}

          {submittedCode && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="success">
                نمونه {submittedCode} ثبت شد ({specimenShape === 'CYLINDER' ? 'استوانه‌ای ۱۵×۳۰' : 'مکعبی ۱۵×۱۵'}) و برای جمع‌آوری فردا و آزمایش‌های ۳، ۷ و ۲۸ روزه در تب «آزمایشگاه و شکست» زمان‌بندی شد.
              </TenantInfoAlert>
            </Box>
          )}

          <Stack spacing={2.5}>
            {/* انتخاب نوع قالب: مکعبی (پیش‌فرض) یا استوانه‌ای */}
            <Box>
              <Typography variant="caption" sx={{ display: 'block', mb: 0.75, fontWeight: 800, color: p.textSecondary }}>
                نوع قالب نمونه‌گیری {concreteGrade ? `(رده ${toPersianNumber(concreteGrade)})` : ''}:
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1 }}>
                {(
                  [
                    {
                      value: 'CUBE' as const,
                      title: 'قالب مکعبی',
                      sub: '۱۵×۱۵×۱۵ cm · پیش‌فرض استاندارد',
                      icon: 'ph:cube-fill',
                    },
                    {
                      value: 'CYLINDER' as const,
                      title: 'قالب استوانه‌ای',
                      sub: '۱۵×۳۰ cm · آزمایش خاص',
                      icon: 'ph:test-tube-fill',
                    },
                  ] as const
                ).map((opt) => {
                  const active = specimenShape === opt.value;
                  return (
                    <ButtonBase
                      key={opt.value}
                      onClick={() => setSpecimenShape(opt.value)}
                      sx={{
                        p: 1.25,
                        borderRadius: '14px',
                        border: `1.5px solid ${active ? p.tones.brand.fg : p.border}`,
                        bgcolor: active ? p.tones.brand.bg : p.surfaceSubtle,
                        textAlign: 'start',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                        gap: 1,
                      }}
                    >
                      <Iconify
                        icon={opt.icon}
                        width={22}
                        sx={{ color: active ? p.tones.brand.fg : p.textSecondary, flexShrink: 0 }}
                      />
                      <Box sx={{ minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={800} sx={{ color: p.textPrimary }}>
                          {opt.title}
                        </Typography>
                        <Typography variant="caption" sx={{ color: p.textSecondary, display: 'block', fontSize: 10.5 }}>
                          {opt.sub}
                        </Typography>
                      </Box>
                    </ButtonBase>
                  );
                })}
              </Box>
            </Box>
            {dispatchedTrucks.length > 0 && (
              <Box>
                <Typography variant="caption" sx={{ display: 'block', mb: 0.75, fontWeight: 700, color: p.textSecondary }}>
                  انتخاب سریع پلاک از تراک‌های اعزام‌شده:
                </Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  {dispatchedTrucks.map((truck) => {
                    const selected = plateNumber.trim() === truck.plateNumber;
                    return (
                      <ButtonBase
                        key={truck.id}
                        onClick={() => setPlateNumber(truck.plateNumber)}
                        sx={{ ...precisionBrandChipButtonSx(p, selected), px: 1.25, py: 0.5, fontSize: 12 }}
                      >
                        {`${toPersianNumber(truck.plateNumber)}${truck.partIndex ? ` (پارت ${toPersianNumber(truck.partIndex)})` : ''}`}
                      </ButtonBase>
                    );
                  })}
                </Stack>
              </Box>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="کد یکتای نمونه"
                required
                fullWidth
                value={toPersianNumber(sampleCode)}
                onChange={(e) => setSampleCode(toEnglishNumber(e.target.value))}
                slotProps={{ input: { style: { fontSize: 18, fontWeight: 800, minHeight: 54 } } }}
              />
              <TextField
                label="شماره پلاک یا کد تراک‌میکسر"
                required
                fullWidth
                value={toPersianNumber(plateNumber)}
                onChange={(e) => setPlateNumber(toPersianNumber(e.target.value))}
                placeholder="مثال: ۱۲ ع ۳۴۵ ایران ۶۷"
                slotProps={{ input: { style: { fontSize: 18, fontWeight: 700, minHeight: 54 } } }}
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="تعداد قالب‌های تهیه‌شده"
                required
                fullWidth
                value={toPersianNumber(cubeCount)}
                onChange={(e) => {
                  const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: false });
                  setCubeCount(clean === '' ? 0 : Number(clean));
                }}
                helperText="حداقل ۳ قالب (برای شکست‌های ۳، ۷ و ۲۸ روزه)"
                slotProps={{
                  htmlInput: { inputMode: 'numeric' },
                  input: { style: { fontSize: 20, fontWeight: 800, minHeight: 54 } },
                }}
              />
              <TextField
                label="دمای هوای محیط (°C)"
                fullWidth
                value={toPersianNumber(ambientTempC)}
                onChange={(e) => {
                  const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: true, allowNegative: true });
                  setAmbientTempC(Number(clean || 0));
                }}
                slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { style: { minHeight: 54 } } }}
              />
            </Stack>

            <TextField
              label="موقعیت بتن‌ریزی در سازه"
              fullWidth
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="مثال: فونداسیون محور A-C / سقف پنجم"
              slotProps={{ input: { style: { minHeight: 54 } } }}
            />

            <TextField
              label="شرایط جوی و دمای محیط"
              fullWidth
              value={weatherCondition}
              onChange={(e) => setWeatherCondition(e.target.value)}
              placeholder="مثال: آفتابی، باد ملایم"
              slotProps={{ input: { style: { minHeight: 54 } } }}
            />

            {/* بند ۷: شرایط استاندارد نگهداری قالب‌ها */}
            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: p.tones.live.border,
                bgcolor: p.tones.live.bg,
              }}
            >
              <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1, color: p.textPrimary }}>
                شرایط استاندارد نمونه‌گیری و نگهداری قالب‌ها
              </Typography>
              <Stack>
                <FormControlLabel
                  control={<Checkbox checked={withSupervisionLab} onChange={(e) => setWithSupervisionLab(e.target.checked)} />}
                  label={<Typography variant="body2" fontWeight={600} sx={{ color: p.textPrimary }}>نمونه‌گیری هم‌زمان با آزمایشگاه نظارت پروژه انجام شد</Typography>}
                />
                <FormControlLabel
                  control={<Checkbox checked={placedOnLevelSurface} onChange={(e) => setPlacedOnLevelSurface(e.target.checked)} />}
                  label={<Typography variant="body2" fontWeight={600} sx={{ color: p.textPrimary }}>قالب‌ها در مکان کاملاً تراز و دور از تردد و لرزش قرار گرفتند</Typography>}
                />
                <FormControlLabel
                  control={<Checkbox checked={protectedUnderNylon} onChange={(e) => setProtectedUnderNylon(e.target.checked)} />}
                  label={<Typography variant="body2" fontWeight={600} sx={{ color: p.textPrimary }}>قالب‌ها زیر نایلون و به دور از نور مستقیم خورشید، باد و بارش پوشانده شدند</Typography>}
                />
              </Stack>
            </Box>

            {/* بند ۹: نمونه شاهد استاندارد ۶۰۴۴ */}
            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: isPreAdditionWitnessSample ? p.tones.warning.border : p.border,
                bgcolor: isPreAdditionWitnessSample ? p.tones.warning.bg : p.surfaceSubtle,
              }}
            >
              <FormControlLabel
                control={
                  <Switch
                    checked={isPreAdditionWitnessSample}
                    onChange={(e) => setIsPreAdditionWitnessSample(e.target.checked)}
                    color="warning"
                  />
                }
                label={
                  <Typography variant="body2" fontWeight={800} sx={{ color: p.textPrimary }}>
                    نمونهٔ شاهد پیش از افزودن آب/افزودنیِ تأمین‌شده توسط پروژه (استاندارد ۶۰۴۴)
                  </Typography>
                }
              />
            </Box>

            {/* بند ۸: ثبت خطای نمونه‌گیری آزمایشگاه نظارت */}
            <Box
              sx={{
                p: 2,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: supervisionLabErrorObserved ? p.tones.danger.border : p.border,
                bgcolor: supervisionLabErrorObserved ? p.tones.danger.bg : p.surfaceSubtle,
              }}
            >
              <FormControlLabel
                control={
                  <Switch
                    checked={supervisionLabErrorObserved}
                    onChange={(e) => setSupervisionLabErrorObserved(e.target.checked)}
                    color="error"
                  />
                }
                label={
                  <Typography variant="body2" fontWeight={800} sx={{ color: p.textPrimary }}>
                    خطای نمونه‌گیری توسط نمونه‌گیر آزمایشگاه نظارت مشاهده شد
                  </Typography>
                }
              />
              {supervisionLabErrorObserved && (
                <Stack spacing={1.25} sx={{ mt: 1.5 }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={supervisionLabErrorNotifiedRep}
                        onChange={(e) => setSupervisionLabErrorNotifiedRep(e.target.checked)}
                      />
                    }
                    label={
                      <Typography variant="body2" fontWeight={700}>
                        مورد خطا بلافاصله به نمایندهٔ پروژه اطلاع داده شد
                      </Typography>
                    }
                  />
                  <TextField
                    label="شرح خطای نمونه‌گیر آزمایشگاه نظارت"
                    required
                    fullWidth
                    multiline
                    rows={2}
                    value={supervisionLabErrorNote}
                    onChange={(e) => setSupervisionLabErrorNote(e.target.value)}
                    placeholder="مثال: عدم میله‌زدن استاندارد، پر نکردن لایه‌ای قالب یا نگهداری در آفتاب..."
                  />
                </Stack>
              )}
            </Box>

            <Button
              variant="outlined"
              color="primary"
              onClick={() => setCameraOpen(true)}
              startIcon={<Iconify icon="ph:camera-fill" />}
              sx={{ minHeight: 52, borderRadius: '999px', fontWeight: 700 }}
            >
              عکس نمونه و محل نگهداری قالب‌ها ({toPersianNumber(photos.length)})
            </Button>

            <TextField
              label="توضیحات و مشاهدات نمونه‌گیری (اختیاری)"
              fullWidth
              multiline
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />

            <Button
              type="submit"
              variant="contained"
              color="primary"
              fullWidth
              disabled={saving}
              startIcon={<Iconify icon="ph:check-circle-fill" />}
              sx={{ minHeight: 54, borderRadius: '999px', fontWeight: 800, fontSize: 16 }}
            >
              {saving ? 'در حال ثبت...' : 'ثبت نمونه و صدور وظایف آزمایشگاه'}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <WatermarkCameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        projectInfo={`نمونه ${sampleCode}`}
        onCapture={(dataUrl) => setPhotos((prev) => [...prev, dataUrl])}
      />

      <SignaturePadModal
        open={Boolean(pendingSample)}
        title={`امضای نمونه‌گیری ${toPersianNumber(pendingSample?.sampleCode || '')}`}
        stageLabel="نمونه‌گیری کارگاه"
        saving={saving}
        onClose={() => setPendingSample(null)}
        onConfirm={handleConfirmSignedSample}
      />

      {recentSamples.length > 0 && (
        <Card sx={{ borderRadius: '12px', bgcolor: p.surface, border: `1px solid ${p.border}`, boxShadow: p.cardShadow }}>
          <CardContent sx={{ p: 2.5 }}>
            <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 2, color: p.textPrimary }}>
              سوابق نمونه‌گیری‌های ثبت‌شده ({toPersianNumber(recentSamples.length)})
            </Typography>

            <Stack spacing={1.5}>
              {recentSamples.map((s, idx) => (
                <Box
                  key={s.id || s.clientId || idx}
                  sx={{
                    p: 1.75,
                    borderRadius: '10px',
                    bgcolor: p.surfaceSubtle,
                    border: `1px solid ${p.border}`,
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-start" gap={1}>
                    <Box>
                      <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
                        <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
                          {toPersianNumber(s.sampleCode)}
                        </Typography>
                        {s.isOfflineUnsent && (
                          <PrecisionStatusPill label="ارسال نشده (آفلاین)" tone="warning" isDark={isDark} />
                        )}
                        {s.details?.isPreAdditionWitnessSample && (
                          <PrecisionStatusPill label="شاهد ۶۰۴۴" tone="warning" isDark={isDark} hideDot />
                        )}
                        {s.details?.supervisionLabErrorObserved && (
                          <PrecisionStatusPill label="خطای نظارت" tone="danger" isDark={isDark} />
                        )}
                        {s.signature && (
                          <PrecisionStatusPill label="امضاشده" tone="success" isDark={isDark} dense />
                        )}
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        تراک: {toPersianNumber(s.plateNumber)} | {toPersianNumber(s.cubeCount)} قالب | مکان: {s.locationName || '-'}
                      </Typography>
                    </Box>
                    <Typography variant="caption" color="text.secondary">
                      {s.sampledAt ? new Date(s.sampledAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : 'اکنون'}
                    </Typography>
                  </Stack>

                  {(s.breakTests?.length ?? 0) > 0 && (
                    <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap sx={{ mt: 1.25 }}>
                      {s.breakTests!.map((bt) => (
                        <PrecisionStatusPill
                          key={bt.id}
                          label={`شکست ${toPersianNumber(bt.ageDays)} روزه: ${toPersianNumber(bt.compressiveStrengthMpa)} MPa`}
                          tone={bt.passed === false ? 'danger' : 'success'}
                          isDark={isDark}
                          dense
                        />
                      ))}
                    </Stack>
                  )}

                  {onRecordBreakTest && s.id && (
                    <Box sx={{ mt: 1.25 }}>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<Iconify icon="ph:hammer-fill" width={16} />}
                        onClick={() => {
                          setBreakTarget(s);
                          setBreakAgeDays(28);
                          setBreakLoadKn('');
                          setBreakStrengthMpa('');
                          setBreakPassed(true);
                          setBreakNotes('');
                        }}
                        sx={{ borderRadius: '999px', fontWeight: 700 }}
                      >
                        ثبت نتیجه شکست بتن
                      </Button>
                    </Box>
                  )}
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}

      <Dialog open={Boolean(breakTarget)} onClose={() => setBreakTarget(null)} fullWidth maxWidth="xs" dir="rtl" scroll="paper">
        <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
          <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
        </Box>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>ثبت نتیجه شکست {toPersianNumber(breakTarget?.sampleCode || '')}</span>
          <IconButton size="small" onClick={() => setBreakTarget(null)} aria-label="بستن">
            <Iconify icon="ph:x" width={18} />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ borderColor: p.border }}>
          <Stack spacing={1.5} sx={{ pt: 0.5 }}>
            <TextField
              size="small"
              select
              label="سن نمونه (روز)"
              value={breakAgeDays}
              onChange={(e) => setBreakAgeDays(Number(e.target.value))}
              fullWidth
            >
              {[3, 7, 14, 28, 42, 90].map((d) => (
                <MenuItem key={d} value={d}>
                  {toPersianNumber(d)} روزه
                </MenuItem>
              ))}
            </TextField>
            <TextField
              size="small"
              label="مقاومت فشاری (MPa) *"
              value={toPersianNumber(breakStrengthMpa)}
              onChange={(e) => setBreakStrengthMpa(sanitizePersianNumericInput(e.target.value))}
              fullWidth
              inputProps={{ inputMode: 'decimal' }}
            />
            <TextField
              size="small"
              label="نیروی گسیختگی (kN)"
              value={toPersianNumber(breakLoadKn)}
              onChange={(e) => setBreakLoadKn(sanitizePersianNumericInput(e.target.value))}
              fullWidth
              inputProps={{ inputMode: 'decimal' }}
            />
            <FormControlLabel
              control={<Switch checked={breakPassed} onChange={(e) => setBreakPassed(e.target.checked)} color="success" />}
              label="نتیجه مطابق رده مقاومتی طرح (قبول)"
            />
            <TextField
              size="small"
              label="توضیحات آزمایش شکست"
              value={breakNotes}
              onChange={(e) => setBreakNotes(e.target.value)}
              multiline
              rows={2}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ gap: 1 }}>
          <Button onClick={() => setBreakTarget(null)} disabled={savingBreak}>
            انصراف
          </Button>
          <Button
            variant="contained"
            disabled={savingBreak || !breakStrengthMpa || Number(breakStrengthMpa) <= 0}
            onClick={async () => {
              if (!breakTarget?.id || !onRecordBreakTest) return;
              setSavingBreak(true);
              try {
                await onRecordBreakTest(breakTarget.id, {
                  ageDays: breakAgeDays,
                  compressiveStrengthMpa: Number(breakStrengthMpa),
                  breakingLoadKn: breakLoadKn ? Number(breakLoadKn) : null,
                  passed: breakPassed,
                  notes: breakNotes.trim() || null,
                });
                setBreakTarget(null);
              } finally {
                setSavingBreak(false);
              }
            }}
          >
            {savingBreak ? 'در حال ثبت...' : 'ثبت نتیجه شکست'}
          </Button>
        </DialogActions>
      </Dialog>
      <DocumentOcrModal
        open={ocrOpen}
        docType="SITE_SAMPLING_LOG"
        orderId={orderId}
        siteAssignmentId={assignmentId}
        initialJobId={ocrJobId}
        onClose={() => {
          setOcrOpen(false);
          setOcrJobId(undefined);
        }}
        onApply={handleOcrApply}
      />
    </Stack>
  );
}
