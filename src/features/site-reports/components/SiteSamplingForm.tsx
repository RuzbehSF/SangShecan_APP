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
import MenuItem from '@mui/material/MenuItem';
import { Iconify } from '@/components/ui/iconify';
import { TenantInfoAlert } from '@/features/tenant-panel/components/TenantInfoAlert';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getApiErrorMessage } from '@/shared/api/parse-api-error';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import { getPrecisionPalette, precisionBrandChipButtonSx } from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { DispatchedTruckSummary, SampleBreakTest, SiteSample } from '../types';
import { WatermarkCameraModal } from './WatermarkCameraModal';

interface Props {
  orderId: string;
  assignmentId?: string;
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
  dispatchedTrucks = [],
  onSaved,
  onRecordBreakTest,
  recentSamples = [],
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [sampleCode, setSampleCode] = useState(`SMP-${Math.floor(1000 + Math.random() * 9000)}`);
  const [plateNumber, setPlateNumber] = useState('');
  const [cubeCount, setCubeCount] = useState<number>(3);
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

    setSaving(true);
    try {
      const payload: SiteSample = {
        orderId,
        siteAssignmentId: assignmentId || null,
        sampleCode: sampleCode.trim(),
        plateNumber: plateNumber.trim(),
        cubeCount: Number(cubeCount),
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

      await onSaved(payload);
      setSubmittedCode(sampleCode);

      setSampleCode(`SMP-${Math.floor(1000 + Math.random() * 9000)}`);
      setIsPreAdditionWitnessSample(false);
      setSupervisionLabErrorObserved(false);
      setSupervisionLabErrorNotifiedRep(false);
      setSupervisionLabErrorNote('');
      setPhotos([]);
      setNotes('');
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'خطا در ثبت نمونه‌گیری'));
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
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
            <Box>
              <Typography variant="h6" fontWeight={800} sx={{ color: p.textPrimary }}>
                نمونه‌گیری کارگاهی بتن (قالب‌گیری)
              </Typography>
              <Typography variant="caption" sx={{ color: p.textSecondary }}>
                ثبت نمونه همراه شرایط نگهداری استاندارد و صدور خودکار تسک‌های آزمایشگاه
              </Typography>
            </Box>
            <PrecisionStatusPill label="آزمایشگاه" tone="live" isDark={isDark} />
          </Stack>

          {formError && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="error">{formError}</TenantInfoAlert>
            </Box>
          )}

          {submittedCode && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="success">
                نمونه {submittedCode} ثبت شد و وظایف باز کردن قالب (۱۶ ساعت) و شکست ۷ و ۲۸ روزه برای آزمایشگاه ایجاد گردید.
              </TenantInfoAlert>
            </Box>
          )}

          <Stack spacing={2.5}>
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
                        {`${truck.plateNumber}${truck.partIndex ? ` (پارت ${toPersianNumber(truck.partIndex)})` : ''}`}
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
                value={sampleCode}
                onChange={(e) => setSampleCode(e.target.value)}
                slotProps={{ input: { style: { fontSize: 18, fontWeight: 800, minHeight: 54 } } }}
              />
              <TextField
                label="شماره پلاک یا کد تراک‌میکسر"
                required
                fullWidth
                value={plateNumber}
                onChange={(e) => setPlateNumber(e.target.value)}
                placeholder="مثال: ۱۲ ع ۳۴۵ ایران ۶۷"
                slotProps={{ input: { style: { fontSize: 18, fontWeight: 700, minHeight: 54 } } }}
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="تعداد قالب‌های تهیه‌شده"
                type="number"
                required
                fullWidth
                value={cubeCount}
                onChange={(e) => setCubeCount(e.target.value === '' ? 0 : Number(e.target.value))}
                helperText="حداقل ۳ قالب (برای شکست‌های ۷ و ۲۸ روزه)"
                slotProps={{
                  htmlInput: { min: 1, max: 12 },
                  input: { style: { fontSize: 20, fontWeight: 800, minHeight: 54 } },
                }}
              />
              <TextField
                label="دمای هوای محیط (°C)"
                type="number"
                fullWidth
                value={ambientTempC}
                onChange={(e) => setAmbientTempC(Number(e.target.value))}
                slotProps={{ input: { style: { minHeight: 54 } } }}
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
                          {s.sampleCode}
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
                      </Stack>
                      <Typography variant="caption" color="text.secondary">
                        تراک: {s.plateNumber} | {toPersianNumber(s.cubeCount)} قالب | مکان: {s.locationName || '-'}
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
        <DialogTitle sx={{ fontWeight: 800 }}>
          ثبت نتیجه شکست نمونه {breakTarget?.sampleCode}
        </DialogTitle>
        <DialogContent>
          <Stack spacing={1.75} sx={{ mt: 1 }}>
            <TextField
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
              label="مقاومت فشاری (MPa) *"
              type="number"
              value={breakStrengthMpa}
              onChange={(e) => setBreakStrengthMpa(e.target.value)}
              fullWidth
              inputProps={{ dir: 'ltr', step: '0.1', min: 0 }}
            />
            <TextField
              label="نیروی گسیختگی (kN)"
              type="number"
              value={breakLoadKn}
              onChange={(e) => setBreakLoadKn(e.target.value)}
              fullWidth
              inputProps={{ dir: 'ltr', step: '0.1', min: 0 }}
            />
            <FormControlLabel
              control={<Switch checked={breakPassed} onChange={(e) => setBreakPassed(e.target.checked)} color="success" />}
              label="نتیجه مطابق رده مقاومتی طرح (قبول)"
            />
            <TextField
              label="توضیحات آزمایش شکست"
              value={breakNotes}
              onChange={(e) => setBreakNotes(e.target.value)}
              multiline
              rows={2}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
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
            ثبت نتیجه شکست
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
