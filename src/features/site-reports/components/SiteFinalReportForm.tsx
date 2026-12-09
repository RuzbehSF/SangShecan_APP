'use client';

import React, { useState } from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import { toast } from 'sonner';
import { Iconify } from '@/components/ui/iconify';
import {
  DocumentOcrModal,
  mapSiteFinalReportToDraft,
  OcrQueueBanner,
  type DocumentOcrApplyPayload,
} from '@/features/document-ocr';
import { TenantInfoAlert } from '@/features/tenant-panel/components/TenantInfoAlert';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getApiErrorMessage } from '@/shared/api/parse-api-error';
import { sanitizePersianNumericInput, toPersianNumber } from '@/lib/utils/persian-utils';
import {
  getPrecisionPalette,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { DigitalSignatureRecord, SiteReport } from '../types';
import { SignaturePadModal } from './SignaturePadModal';
import { WatermarkCameraModal } from './WatermarkCameraModal';

interface Props {
  orderId: string;
  assignmentId?: string;
  onSaved: (report: SiteReport) => void | Promise<void>;
  recentReports?: SiteReport[];
}

interface AdditiveFormRow {
  code: string;
  name: string;
  amount: string;
  unit: string;
}

const createEmptyAdditiveRow = (): AdditiveFormRow => ({
  code: '',
  name: '',
  amount: '',
  unit: 'liter',
});

export function SiteFinalReportForm({
  orderId,
  assignmentId,
  onSaved,
  recentReports = [],
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [deliveredVolumeM3, setDeliveredVolumeM3] = useState<string>('');
  const [additives, setAdditives] = useState<AdditiveFormRow[]>([createEmptyAdditiveRow()]);
  const [emptyCylindersCount, setEmptyCylindersCount] = useState<number>(0);
  const [curingExplained, setCuringExplained] = useState(false);
  const [supervisionErrorsSummary, setSupervisionErrorsSummary] = useState('');
  const [personnelFaultsSummary, setPersonnelFaultsSummary] = useState('');
  const [reportText, setReportText] = useState('');
  const [mediaUrls, setMediaUrls] = useState<Array<{ url: string; type: 'photo' | 'video'; timestamp: string }>>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingReport, setPendingReport] = useState<SiteReport | null>(null);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrJobId, setOcrJobId] = useState<string | undefined>(undefined);

  const handleOcrApply = (result: DocumentOcrApplyPayload) => {
    if (result.validated.docType !== 'SITE_FINAL_REPORT') return;
    const draft = mapSiteFinalReportToDraft(result.validated, {
      orderId,
      siteAssignmentId: assignmentId,
    });
    if (draft.deliveredVolumeM3 > 0) {
      setDeliveredVolumeM3(String(draft.deliveredVolumeM3));
    }
    if (draft.emptyCylindersCount >= 0) {
      setEmptyCylindersCount(draft.emptyCylindersCount);
    }
    if (draft.additivesUsed.length > 0) {
      setAdditives(
        draft.additivesUsed.map((item) => ({
          code: item.code || '',
          name: item.name || '',
          amount: item.amount != null ? String(item.amount) : '',
          unit: item.unit || 'liter',
        })),
      );
    }
    if (draft.details?.curingExplained != null) {
      setCuringExplained(draft.details.curingExplained);
    }
    if (!supervisionErrorsSummary.trim() && draft.details?.supervisionErrorsSummary) {
      setSupervisionErrorsSummary(draft.details.supervisionErrorsSummary);
    }
    if (!personnelFaultsSummary.trim() && draft.details?.personnelFaultsSummary) {
      setPersonnelFaultsSummary(draft.details.personnelFaultsSummary);
    }
    if (!reportText.trim() && draft.reportText) {
      setReportText(draft.reportText);
    }
    toast.success('اطلاعات گزارش نهایی در فرم بارگذاری شد');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!deliveredVolumeM3 || Number(deliveredVolumeM3) <= 0 || !reportText.trim()) {
      setFormError('حجم کل بتن تحویل‌شده و متن گزارش نهایی الزامی هستند.');
      return;
    }

    const payload: SiteReport = {
      orderId,
      siteAssignmentId: assignmentId || null,
      deliveredVolumeM3: Number(deliveredVolumeM3),
      additivesUsed: additives
        .filter((row) => row.code.trim() || row.name.trim() || Number(row.amount) > 0)
        .map((row) => ({
          code: row.code.trim() || row.name.trim() || 'ADDITIVE',
          name: row.name.trim() || undefined,
          amount: Number(row.amount) || 0,
          unit: row.unit.trim() || 'liter',
        })),
      emptyCylindersCount: Number(emptyCylindersCount) || 0,
      reportText: reportText.trim(),
      mediaUrls,
      details: {
        curingExplained,
        supervisionErrorsSummary: supervisionErrorsSummary.trim() || null,
        personnelFaultsSummary: personnelFaultsSummary.trim() || null,
      },
    };
    setPendingReport(payload);
  };

  const handleConfirmSignedReport = async (signature: DigitalSignatureRecord) => {
    if (!pendingReport) return;
    setSaving(true);
    try {
      await onSaved({ ...pendingReport, signature });
      setPendingReport(null);
      setCompleted(true);
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'خطا در ثبت گزارش نهایی'));
      setPendingReport(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={3}>
      <OcrQueueBanner
        docTypes={['SITE_FINAL_REPORT']}
        orderId={orderId}
        onOpenJob={(job) => {
          setOcrJobId(job.id);
          setOcrOpen(true);
        }}
      />

      <Card
        component="form"
        onSubmit={handleSubmit}
        sx={{
          borderRadius: '12px',
          bgcolor: p.surface,
          border: `1px solid ${completed ? p.tones.success.border : p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <CardContent sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
            <Box>
              <Typography variant="h6" fontWeight={800} sx={{ color: p.textPrimary }}>
                گزارش نهایی بتن‌ریزی کارگاه
              </Typography>
              <Typography variant="caption" sx={{ color: p.textSecondary }}>
                ثبت متراژ تحویل‌شده، عمل‌آوری (کیورینگ)، تخلفات و اتمام مأموریت
              </Typography>
            </Box>
            <Stack direction="row" spacing={0.75} alignItems="center">
              <Button
                size="small"
                variant="outlined"
                onClick={() => {
                  setOcrJobId(undefined);
                  setOcrOpen(true);
                }}
                startIcon={<Iconify icon="ph:camera-plus" width={15} />}
                sx={{ ...precisionSecondaryButtonSx(p), minHeight: 32, px: 1.1, fontSize: 11.5 }}
              >
                اسکن برگه گزارش نهایی
              </Button>
              <PrecisionStatusPill label="پایان بتن‌ریزی" tone="brand" isDark={isDark} />
            </Stack>
          </Stack>

          {formError && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="error">{formError}</TenantInfoAlert>
            </Box>
          )}

          {completed && (
            <Box sx={{ mb: 2 }}>
              <TenantInfoAlert severity="success">
                گزارش نهایی با موفقیت ثبت شد و مأموریت نظارت کارگاه به پایان رسید.
              </TenantInfoAlert>
            </Box>
          )}

          <Stack spacing={2.5}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="کل حجم بتن تحویل‌شده (متر مکعب)"
                required
                fullWidth
                value={toPersianNumber(deliveredVolumeM3)}
                onChange={(e) => setDeliveredVolumeM3(sanitizePersianNumericInput(e.target.value))}
                placeholder="مثال: ۳۲"
                slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { style: { fontSize: 20, fontWeight: 800, minHeight: 54 } } }}
              />
              <TextField
                label="تعداد قالب‌های خالی عودت‌شده به کارخانه"
                fullWidth
                value={toPersianNumber(emptyCylindersCount)}
                onChange={(e) => {
                  const clean = sanitizePersianNumericInput(e.target.value, { allowDecimal: false });
                  setEmptyCylindersCount(Number(clean || 0));
                }}
                slotProps={{ htmlInput: { inputMode: 'numeric' }, input: { style: { fontSize: 20, fontWeight: 800, minHeight: 54 } } }}
              />
            </Stack>

            <Stack spacing={1.25}>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Typography variant="body2" fontWeight={700} sx={{ color: p.textPrimary }}>
                  افزودنی‌های مصرف‌شده در کارگاه (اختیاری)
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => setAdditives((prev) => [...prev, createEmptyAdditiveRow()])}
                  startIcon={<Iconify icon="ph:plus" width={14} />}
                  sx={{ ...precisionSecondaryButtonSx(p), minHeight: 32, px: 1.1, fontSize: 11.5 }}
                >
                  افزودن افزودنی
                </Button>
              </Stack>
              {additives.map((row, idx) => (
                <Stack
                  key={idx}
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.25}
                  alignItems={{ xs: 'stretch', sm: 'center' }}
                  sx={{
                    p: 1.25,
                    borderRadius: '10px',
                    border: `1px solid ${p.border}`,
                    bgcolor: p.surfaceSubtle,
                  }}
                >
                  <TextField
                    label="کد / نوع افزودنی"
                    fullWidth
                    value={row.code}
                    onChange={(e) =>
                      setAdditives((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, code: e.target.value } : item)),
                      )
                    }
                    placeholder="مثال: فوق‌روان‌کننده SP4"
                    slotProps={{ input: { style: { minHeight: 48 } } }}
                  />
                  <TextField
                    label="نام تجاری (اختیاری)"
                    fullWidth
                    value={row.name}
                    onChange={(e) =>
                      setAdditives((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)),
                      )
                    }
                    placeholder="اختیاری"
                    slotProps={{ input: { style: { minHeight: 48 } } }}
                  />
                  <TextField
                    label="مقدار مصرفی"
                    fullWidth
                    value={toPersianNumber(row.amount)}
                    onChange={(e) => {
                      const clean = sanitizePersianNumericInput(e.target.value);
                      setAdditives((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, amount: clean } : item)),
                      );
                    }}
                    placeholder="۰"
                    slotProps={{ htmlInput: { inputMode: 'decimal' }, input: { style: { minHeight: 48 } } }}
                  />
                  <TextField
                    label="واحد"
                    sx={{ minWidth: { sm: 100 } }}
                    value={row.unit}
                    onChange={(e) =>
                      setAdditives((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, unit: e.target.value } : item)),
                      )
                    }
                    placeholder="liter"
                    slotProps={{ input: { style: { minHeight: 48 } } }}
                  />
                  {additives.length > 1 && (
                    <IconButton
                      aria-label="حذف افزودنی"
                      color="error"
                      onClick={() => setAdditives((prev) => prev.filter((_, i) => i !== idx))}
                      sx={{ alignSelf: { xs: 'flex-end', sm: 'center' } }}
                    >
                      <Iconify icon="ph:trash" width={18} />
                    </IconButton>
                  )}
                </Stack>
              ))}
            </Stack>

            {/* بند ۱۰: آموزش عمل‌آوری با آب و نایلون */}
            <Box
              onClick={() => setCuringExplained((prev) => !prev)}
              sx={{
                p: 1.75,
                borderRadius: '10px',
                border: '1px solid',
                borderColor: curingExplained ? p.tones.success.border : p.border,
                bgcolor: curingExplained ? p.tones.success.bg : p.surfaceSubtle,
                cursor: 'pointer',
              }}
            >
              <FormControlLabel
                control={<Checkbox checked={curingExplained} />}
                label={
                  <Typography variant="body2" fontWeight={700} sx={{ color: p.textPrimary }}>
                    توضیحات عمل‌آوری بتن (کیورینگ با آب و پوشش نایلون) به پیمانکار و نمایندهٔ پروژه ارائه شد
                  </Typography>
                }
                sx={{ m: 0, width: '100%', pointerEvents: 'none' }}
              />
            </Box>

            {/* بند ۸ و ۱۲: جمع‌بندی خطاهای نظارت و عوامل اجرایی */}
            <TextField
              label="جمع‌بندی خطاهای نمونه‌گیری آزمایشگاه نظارت (در صورت مشاهده)"
              fullWidth
              value={supervisionErrorsSummary}
              onChange={(e) => setSupervisionErrorsSummary(e.target.value)}
              placeholder="در صورت گزارش به نمایندهٔ پروژه، خلاصه را اینجا ثبت کنید"
            />
            <TextField
              label="جمع‌بندی خطای فنی راننده تراک یا اپراتور پمپ (در صورت مشاهده)"
              fullWidth
              value={personnelFaultsSummary}
              onChange={(e) => setPersonnelFaultsSummary(e.target.value)}
              placeholder="مثال: اصرار راننده به آب‌گیری، خطای اپراتور پمپ..."
            />

            <TextField
              label="متن گزارش جامع کارشناس، حوادث، توقفات و تأیید ناظر"
              required
              fullWidth
              multiline
              rows={4}
              value={reportText}
              onChange={(e) => setReportText(e.target.value)}
              placeholder="گزارش کامل روند بتن‌ریزی، وضعیت اسلامپ، موارد ابلاغی و تأیید نمایندهٔ پروژه..."
            />

            <Button
              variant="outlined"
              color="primary"
              onClick={() => setCameraOpen(true)}
              startIcon={<Iconify icon="ph:camera-fill" />}
              sx={{ minHeight: 52, borderRadius: '999px', fontWeight: 700 }}
            >
              پیوست عکس نهایی یا برگهٔ امضاشدهٔ ناظر ({toPersianNumber(mediaUrls.length)})
            </Button>

            <Button
              type="submit"
              variant="contained"
              color="success"
              fullWidth
              disabled={saving}
              startIcon={<Iconify icon="ph:certificate" />}
              sx={{ ...precisionPrimaryButtonSx(p), minHeight: 48, fontSize: 15 }}
            >
              {saving ? 'در حال ثبت گزارش...' : 'ثبت گزارش نهایی و خاتمهٔ مأموریت کارگاه'}
            </Button>
          </Stack>
        </CardContent>

        <WatermarkCameraModal
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          projectInfo="گزارش نهایی کارگاه"
          onCapture={(dataUrl) =>
            setMediaUrls((prev) => [
              ...prev,
              { url: dataUrl, type: 'photo', timestamp: new Date().toISOString() },
            ])
          }
        />

        <SignaturePadModal
          open={Boolean(pendingReport)}
          title="امضای گزارش نهایی کارگاه"
          stageLabel="گزارش نهایی"
          saving={saving}
          onClose={() => setPendingReport(null)}
          onConfirm={handleConfirmSignedReport}
        />
      </Card>

      {recentReports.length > 0 && (
        <Card sx={{ borderRadius: '12px', bgcolor: p.surface, border: `1px solid ${p.border}`, boxShadow: p.cardShadow }}>
          <CardContent sx={{ p: 2.5 }}>
            <Typography variant="subtitle1" fontWeight={800} sx={{ mb: 1.5, color: p.textPrimary }}>
              گزارش‌های نهایی ثبت‌شده ({toPersianNumber(recentReports.length)})
            </Typography>
            <Stack spacing={1.25}>
              {recentReports.map((rep, idx) => (
                <Box
                  key={rep.id || rep.clientId || idx}
                  sx={{ p: 1.75, borderRadius: '10px', bgcolor: p.surfaceSubtle, border: `1px solid ${p.border}` }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                    <Typography variant="subtitle2" fontWeight={800}>
                      حجم تحویلی: {toPersianNumber(rep.deliveredVolumeM3)} مترمکعب
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {rep.reportedAt
                        ? new Date(rep.reportedAt).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
                        : 'اکنون'}
                    </Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary">
                    {rep.reportText}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>
      )}
      <DocumentOcrModal
        open={ocrOpen}
        docType="SITE_FINAL_REPORT"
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
