import React, { useEffect, useMemo, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Checkbox from '@mui/material/Checkbox';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useTheme } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import { generateUuid } from '@/features/site-reports/validation/persianNumber';
import { TenantInfoAlert } from '@/features/tenant-panel/components/TenantInfoAlert';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import { isLocalDemoMode } from '@/shared/api/client';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import {
  getPrecisionPalette,
  precisionBrandChipButtonSx,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { blobToDataUrl, preprocessDocumentImage, type PreprocessedDocumentImage } from '../imagePreprocessor';
import {
  isNativeDocumentScannerAvailable,
  NativeScanError,
  scanDocumentWithNativeScanner,
} from '../nativeDocumentScanner';
import { classifyOcrHttpError, extractDocumentWithOcr, OcrClientError } from '../ocrApiClient';
import { notifyOcrQueueChanged } from '../ocrQueueWorker';
import {
  addExtractionRow,
  applyReviewGuards,
  removeExtractionRow,
  toggleFieldVerified,
  updateOcrFieldValue,
  verifyAllWarnings,
  type OcrFieldPath,
} from '../reviewState';
import { getDocumentFileStore } from '../storage/documentFileStore';
import { getOcrQueueRepository } from '../storage/ocrQueueRepository';
import type {
  OcrDocumentType,
  OcrExtractedField,
  OcrScanJob,
  ValidatedOcrExtraction,
} from '../types';
import { countPendingReviewIssues } from '../validator';
import { DocumentImageViewport } from './DocumentImageViewport';

export interface DocumentOcrApplyPayload {
  docType: OcrDocumentType;
  validated: ValidatedOcrExtraction;
  sourceImageDataUrl: string;
}

interface Props {
  open: boolean;
  docType: OcrDocumentType;
  allowedDocTypes?: OcrDocumentType[];
  orderId?: string;
  siteAssignmentId?: string;
  initialJobId?: string;
  onQueued?: (job: OcrScanJob) => void;
  onClose: () => void;
  onApply: (result: DocumentOcrApplyPayload) => void;
}

type ModalStage = 'capture' | 'processing' | 'review';

const DOC_TYPE_LABELS: Record<OcrDocumentType, string> = {
  ORDER_MIX_DESIGN: 'برگه سفارش و طرح اختلاط',
  BATCH_TICKET_TRUCKS: 'قبض باسکول / بارنامه تراک',
  FRESH_CONCRETE_LOG: 'برگه کنترل بتن تازه',
  LAB_BREAK_SHEET: 'برگه شکست آزمایشگاه',
  PRE_POUR_DISPATCH_CHECKLIST: 'چک‌لیست اعزام و پیش از بتن‌ریزی',
  SITE_SAMPLING_LOG: 'برگه نمونه‌گیری کارگاه',
  LAB_DAILY_BREAK_LOG: 'دفتر روزانه شکست جک',
  SITE_FINAL_REPORT: 'برگه گزارش نهایی کارگاه',
  DISPATCH_SCHEDULE: 'برنامه زمان‌بندی ارسال بتن',
  PROJECT_BREAK_LEDGER: 'دفتر شکست مقاومت فشاری پروژه‌ها',
};

function buildMockPreviewSvgDataUrl(docType: OcrDocumentType): string {
  const title = DOC_TYPE_LABELS[docType];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="460" viewBox="0 0 800 460">
    <rect width="800" height="460" fill="#F8FAFC"/>
    <rect x="24" y="24" width="752" height="412" rx="14" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="2"/>
    <rect x="24" y="24" width="752" height="64" rx="14" fill="#1E3A8A"/>
    <text x="744" y="64" font-family="Tahoma, sans-serif" font-size="22" font-weight="bold" fill="#FFFFFF" text-anchor="end">ORBIT LAB — نمونه آزمایشی OCR</text>
    <text x="744" y="132" font-family="Tahoma, sans-serif" font-size="20" font-weight="bold" fill="#0F172A" text-anchor="end">${title}</text>
    <line x1="56" y1="160" x2="744" y2="160" stroke="#E2E8F0" stroke-width="2"/>
    <line x1="56" y1="220" x2="744" y2="220" stroke="#E2E8F0" stroke-width="1.5"/>
    <line x1="56" y1="280" x2="744" y2="280" stroke="#E2E8F0" stroke-width="1.5"/>
    <line x1="56" y1="340" x2="744" y2="340" stroke="#E2E8F0" stroke-width="1.5"/>
    <text x="744" y="202" font-family="Tahoma, sans-serif" font-size="15" fill="#334155" text-anchor="end">داده نمونه برای تست بررسی انسانی، هشدارهای مهندسی و انتقال به فرم</text>
    <text x="744" y="262" font-family="Tahoma, sans-serif" font-size="14" fill="#64748B" text-anchor="end">تاریخ شمسی: ۱۴۰۵/۰۹/۱۸ | پلاک نمونه: ۲۱ ع ۴۵۶-۷۷</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface ReviewFieldInputProps {
  label: string;
  field: OcrExtractedField<string | number>;
  onChangeValue: (val: string) => void;
  onToggleVerified: (verified: boolean) => void;
  numeric?: boolean;
  selectOptions?: Array<{ value: string; label: string }>;
}

function ReviewFieldInput({
  label,
  field,
  onChangeValue,
  onToggleVerified,
  numeric = false,
  selectOptions,
}: ReviewFieldInputProps) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  const hasError = field.warnings.some((w) => w.severity === 'error');
  const hasWarning = field.warnings.some((w) => w.severity === 'warning');
  const isLowConf = field.confidence === 'low';
  const isFlagged = hasError || hasWarning || isLowConf;

  const borderColor = field.isVerified
    ? p.tones.success.border
    : hasError
      ? p.tones.danger.border
      : isFlagged
        ? p.tones.warning.border
        : p.border;

  const displayValue =
    field.value === null
      ? ''
      : numeric
        ? toPersianNumber(String(field.value))
        : String(field.value);

  return (
    <Box
      sx={{
        p: 1,
        borderRadius: '10px',
        border: `1.5px solid ${borderColor}`,
        bgcolor: p.surface,
      }}
    >
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.75} sx={{ mb: 0.75 }}>
        <Typography variant="caption" fontWeight={700} sx={{ color: p.textPrimary }}>
          {label}
        </Typography>
        <Stack direction="row" spacing={0.5} alignItems="center">
          {field.isVerified ? (
            <PrecisionStatusPill label="تأییدشده" tone="success" isDark={isDark} dense />
          ) : hasError ? (
            <PrecisionStatusPill label="خطا" tone="danger" isDark={isDark} dense />
          ) : isFlagged ? (
            <PrecisionStatusPill
              label={isLowConf ? 'اطمینان پایین' : 'هشدار'}
              tone="warning"
              isDark={isDark}
              dense
            />
          ) : null}
        </Stack>
      </Stack>

      <TextField
        size="small"
        fullWidth
        select={Boolean(selectOptions)}
        value={displayValue}
        onChange={(e) => onChangeValue(e.target.value)}
        inputProps={numeric ? { inputMode: 'decimal' } : undefined}
      >
        {selectOptions?.map((opt) => (
          <MenuItem key={opt.value} value={opt.value}>
            {opt.label}
          </MenuItem>
        ))}
      </TextField>

      {(isFlagged || field.rawText) && (
        <Stack spacing={0.4} sx={{ mt: 0.65 }}>
          {field.rawText && (isFlagged || field.rawText !== String(field.value ?? '')) && (
            <Typography variant="caption" sx={{ color: p.textMuted, fontSize: 10.5 }}>
              متن خام خوانده‌شده: «{toPersianNumber(field.rawText)}»
            </Typography>
          )}
          {field.warnings.map((w, idx) => (
            <Typography
              key={`${w.code}-${idx}`}
              variant="caption"
              sx={{
                fontSize: 11,
                fontWeight: 600,
                color: w.severity === 'error' ? p.tones.danger.fg : p.tones.warning.fg,
              }}
            >
              • {w.messageFa}
            </Typography>
          ))}
          {isFlagged && (
            <FormControlLabel
              sx={{ m: 0, pt: 0.25 }}
              control={
                <Checkbox
                  size="small"
                  checked={field.isVerified}
                  onChange={(e) => onToggleVerified(e.target.checked)}
                />
              }
              label={
                <Typography variant="caption" fontWeight={700} sx={{ color: p.textPrimary }}>
                  تأیید فیلد
                </Typography>
              }
            />
          )}
        </Stack>
      )}
    </Box>
  );
}

interface ReviewBooleanInputProps {
  label: string;
  field: OcrExtractedField<boolean>;
  onChangeValue: (val: boolean) => void;
  onToggleVerified: (verified: boolean) => void;
}

function ReviewBooleanInput({
  label,
  field,
  onChangeValue,
  onToggleVerified,
}: ReviewBooleanInputProps) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const isFlagged = field.warnings.length > 0 || field.confidence === 'low' || field.value === null;
  const borderColor = field.isVerified
    ? p.tones.success.border
    : isFlagged
      ? p.tones.warning.border
      : p.border;

  return (
    <Box sx={{ p: 0.9, borderRadius: '10px', border: `1.5px solid ${borderColor}`, bgcolor: p.surface }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.5}>
        <FormControlLabel
          sx={{ m: 0 }}
          control={
            <Checkbox
              size="small"
              indeterminate={field.value === null}
              checked={field.value === true}
              onChange={(e) => onChangeValue(e.target.checked)}
            />
          }
          label={<Typography variant="caption" fontWeight={700}>{label}</Typography>}
        />
        {field.isVerified ? (
          <PrecisionStatusPill label="تأییدشده" tone="success" isDark={isDark} dense />
        ) : isFlagged ? (
          <PrecisionStatusPill label="نیازمند بررسی" tone="warning" isDark={isDark} dense />
        ) : null}
      </Stack>
      {field.warnings.map((w, idx) => (
        <Typography key={idx} variant="caption" sx={{ display: 'block', fontSize: 10.5, color: p.tones.warning.fg }}>
          • {w.messageFa}
        </Typography>
      ))}
      {isFlagged && (
        <FormControlLabel
          sx={{ m: 0 }}
          control={
            <Checkbox
              size="small"
              checked={field.isVerified}
              onChange={(e) => onToggleVerified(e.target.checked)}
            />
          }
          label={<Typography variant="caption" fontWeight={700}>تأیید فیلد</Typography>}
        />
      )}
    </Box>
  );
}

export function DocumentOcrModal({
  open,
  docType,
  allowedDocTypes,
  orderId,
  siteAssignmentId,
  initialJobId,
  onQueued,
  onClose,
  onApply,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));

  const availableDocTypes = useMemo(
    () => (allowedDocTypes && allowedDocTypes.length > 0 ? allowedDocTypes : [docType]),
    [allowedDocTypes, docType],
  );

  const [activeDocType, setActiveDocType] = useState<OcrDocumentType>(docType);
  const [stage, setStage] = useState<ModalStage>('capture');
  const [imageDataUrl, setImageDataUrl] = useState<string>('');
  const [extraction, setExtraction] = useState<ValidatedOcrExtraction | null>(null);
  const [ocrError, setOcrError] = useState<OcrClientError | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [lastPreprocessed, setLastPreprocessed] = useState<PreprocessedDocumentImage | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [savingToQueue, setSavingToQueue] = useState(false);
  const [nativeScanning, setNativeScanning] = useState(false);

  const nativeScannerAvailable = useMemo(
    () => (open ? isNativeDocumentScannerAvailable() : false),
    [open],
  );

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const queueInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!open) {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      return;
    }

    setActiveDocType(docType);
    setOcrError(null);
    setLastFile(null);
    setLastPreprocessed(null);

    if (initialJobId) {
      setActiveJobId(initialJobId);
      setStage('processing');
      void (async () => {
        try {
          const repo = getOcrQueueRepository();
          const fileStore = getDocumentFileStore();
          const job = await repo.getById(initialJobId);
          if (!job || !job.validatedExtraction) {
            throw new Error('اطلاعات استخراج‌شده این برگه در صف یافت نشد.');
          }
          setActiveDocType(job.docType);
          const blob = await fileStore.load(job.filePath);
          const preview = blob ? await blobToDataUrl(blob) : buildMockPreviewSvgDataUrl(job.docType);
          setImageDataUrl(preview);
          setExtraction(applyReviewGuards(job.validatedExtraction));
          setStage('review');
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'خطا در بازیابی برگه از صف');
          setStage('capture');
        }
      })();
      return;
    }

    setActiveJobId(null);
    setStage('capture');
    setImageDataUrl('');
    setExtraction(null);
  }, [open, docType, initialJobId]);

  const reviewSummary = useMemo(
    () => (extraction ? countPendingReviewIssues(extraction) : null),
    [extraction],
  );

  const runExtraction = async (file: File, useMock: boolean) => {
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setStage('processing');
    setOcrError(null);

    try {
      if (useMock) {
        const previewUrl = buildMockPreviewSvgDataUrl(activeDocType);
        setImageDataUrl(previewUrl);
        const result = await extractDocumentWithOcr({
          docType: activeDocType,
          image: file,
          mode: 'mock',
          mockDelayMs: 180,
          signal: controller.signal,
        });
        setExtraction(applyReviewGuards(result.validated));
        setStage('review');
        return;
      }

      const preprocessed = await preprocessDocumentImage(file);
      setLastPreprocessed(preprocessed);
      const previewUrl = await blobToDataUrl(preprocessed.blob);
      setImageDataUrl(previewUrl);

      const result = await extractDocumentWithOcr({
        docType: activeDocType,
        image: file,
        preprocessed,
        signal: controller.signal,
      });
      setExtraction(applyReviewGuards(result.validated));
      setStage('review');
    } catch (err) {
      const classified = classifyOcrHttpError(err);
      if (classified.code === 'CANCELLED') {
        setStage('capture');
        return;
      }
      setOcrError(classified);
    }
  };

  const enqueueToOfflineStorage = async (file: File, existingPreprocessed?: PreprocessedDocumentImage | null) => {
    setSavingToQueue(true);
    try {
      const prepared = existingPreprocessed ?? (await preprocessDocumentImage(file));
      const jobId = generateUuid();
      const fileStore = getDocumentFileStore();
      const repo = getOcrQueueRepository();
      const saved = await fileStore.save(jobId, prepared.blob);
      const job = await repo.enqueue({
        id: jobId,
        docType: activeDocType,
        filePath: saved.filePath,
        fileSizeBytes: saved.sizeBytes,
        orderId: orderId ?? null,
        siteAssignmentId: siteAssignmentId ?? null,
      });
      notifyOcrQueueChanged();
      toast.success('تصویر در صف آفلاین ذخیره شد و با اتصال اینترنت پردازش می‌شود');
      onQueued?.(job);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در ذخیره تصویر در صف آفلاین');
    } finally {
      setSavingToQueue(false);
    }
  };

  const handleQueueFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void enqueueToOfflineStorage(file);
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLastFile(file);
    void runExtraction(file, false);
  };

  const handleRunMock = () => {
    const dummy = new File(['mock'], 'mock-sheet.jpg', { type: 'image/jpeg' });
    setLastFile(dummy);
    void runExtraction(dummy, true);
  };

  const handleNativeScan = async () => {
    setNativeScanning(true);
    try {
      const scanRes = await scanDocumentWithNativeScanner();
      setLastFile(scanRes.file);
      await runExtraction(scanRes.file, false);
    } catch (err) {
      if (err instanceof NativeScanError && err.code === 'CANCELLED') {
        return;
      }
      toast.error(
        err instanceof NativeScanError
          ? err.messageFa
          : 'خطا در اسکنر هوشمند؛ لطفاً از دوربین یا گالری عادی استفاده کنید.',
      );
    } finally {
      setNativeScanning(false);
    }
  };

  const handleFieldEdit = (path: OcrFieldPath, value: string | boolean) => {
    setExtraction((prev) => (prev ? updateOcrFieldValue(prev, path, value) : prev));
  };

  const handleToggleVerified = (path: OcrFieldPath, verified: boolean) => {
    setExtraction((prev) => (prev ? toggleFieldVerified(prev, path, verified) : prev));
  };

  const handleConfirmApply = async () => {
    if (!extraction || !reviewSummary?.canApply) return;
    if (activeJobId) {
      try {
        await getOcrQueueRepository().markApplied(activeJobId);
        notifyOcrQueueChanged();
      } catch {
        // Non-blocking: form still applies verified extraction
      }
    }
    onApply({
      docType: extraction.docType,
      validated: extraction,
      sourceImageDataUrl: imageDataUrl,
    });
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen={isMobile}
      fullWidth
      maxWidth="lg"
      dir="rtl"
      scroll="paper"
    >
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Stack direction="row" spacing={0.75} alignItems="center">
          <Iconify icon="ph:sparkle-fill" width={20} sx={{ color: p.tones.brand.fg }} />
          <span>اسکن هوشمند و بررسی انسانی</span>
        </Stack>
        <IconButton size="small" onClick={onClose} aria-label="بستن">
          <Iconify icon="ph:x" width={18} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor: p.border, bgcolor: p.canvas }}>
        {/* Capture Stage */}
        {stage === 'capture' && (
          <Stack spacing={2} sx={{ maxWidth: 560, mx: 'auto', py: 1 }}>
            {availableDocTypes.length > 1 && (
              <Box>
                <Typography variant="caption" fontWeight={700} sx={{ color: p.textSecondary, display: 'block', mb: 0.75 }}>
                  نوع برگه را انتخاب کنید:
                </Typography>
                <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                  {availableDocTypes.map((dt) => (
                    <ButtonBase
                      key={dt}
                      onClick={() => setActiveDocType(dt)}
                      sx={{
                        ...precisionBrandChipButtonSx(p, activeDocType === dt),
                        px: 1.5,
                        py: 0.75,
                        fontSize: 12,
                      }}
                    >
                      {DOC_TYPE_LABELS[dt]}
                    </ButtonBase>
                  ))}
                </Stack>
              </Box>
            )}

            <Box
              sx={{
                p: 2.5,
                borderRadius: '16px',
                border: `1.5px dashed ${p.borderStrong}`,
                bgcolor: p.surface,
                textAlign: 'center',
              }}
            >
              <Iconify icon="ph:camera-plus" width={40} sx={{ color: p.tones.brand.fg, mb: 1 }} />
              <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary, mb: 0.5 }}>
                {DOC_TYPE_LABELS[activeDocType]}
              </Typography>
              <Typography variant="caption" sx={{ color: p.textSecondary, display: 'block', mb: 2 }}>
                تصویر برگه را با دوربین بگیرید یا از گالری انتخاب کنید. تمام اعداد پیش از ثبت توسط شما بازبینی می‌شوند.
              </Typography>

              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={handleFileSelected}
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleFileSelected}
              />
              <input
                ref={queueInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={handleQueueFileSelected}
              />

              {nativeScannerAvailable && (
                <Button
                  variant="contained"
                  fullWidth
                  disabled={nativeScanning}
                  onClick={() => void handleNativeScan()}
                  startIcon={<Iconify icon="ph:sparkle-fill" width={18} />}
                  sx={{ ...precisionPrimaryButtonSx(p), minHeight: 46, mb: 1.25 }}
                >
                  {nativeScanning
                    ? 'در حال باز کردن اسکنر هوشمند...'
                    : 'اسکن هوشمند برگه (تشخیص خودکار لبه)'}
                </Button>
              )}

              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Button
                  variant={nativeScannerAvailable ? 'outlined' : 'contained'}
                  fullWidth
                  onClick={() => cameraInputRef.current?.click()}
                  startIcon={<Iconify icon="ph:camera-fill" width={18} />}
                  sx={{
                    ...(nativeScannerAvailable ? precisionSecondaryButtonSx(p) : precisionPrimaryButtonSx(p)),
                    minHeight: 44,
                  }}
                >
                  عکس‌برداری با دوربین
                </Button>
                <Button
                  variant="outlined"
                  fullWidth
                  onClick={() => galleryInputRef.current?.click()}
                  startIcon={<Iconify icon="ph:images-fill" width={18} />}
                  sx={{ ...precisionSecondaryButtonSx(p), minHeight: 44 }}
                >
                  انتخاب از گالری
                </Button>
              </Stack>

              <Button
                variant="outlined"
                fullWidth
                disabled={savingToQueue}
                onClick={() => queueInputRef.current?.click()}
                startIcon={<Iconify icon="ph:archive-box" width={16} />}
                sx={{ ...precisionSecondaryButtonSx(p), mt: 1.25, minHeight: 40 }}
              >
                {savingToQueue ? 'در حال ذخیره...' : 'ذخیره در صف آفلاین (بدون انتظار)'}
              </Button>

              {isLocalDemoMode() && (
                <Button
                  variant="outlined"
                  fullWidth
                  onClick={handleRunMock}
                  startIcon={<Iconify icon="ph:sparkle" width={16} />}
                  sx={{ ...precisionSecondaryButtonSx(p), mt: 1.25, minHeight: 40 }}
                >
                  تست با برگه نمونه (Mock)
                </Button>
              )}
            </Box>
          </Stack>
        )}

        {/* Processing Stage */}
        {stage === 'processing' && (
          <Stack spacing={2} alignItems="center" justifyContent="center" sx={{ py: 5, maxWidth: 480, mx: 'auto' }}>
            {ocrError ? (
              <Stack spacing={1.5} sx={{ width: '100%' }}>
                <TenantInfoAlert severity="error">{ocrError.messageFa}</TenantInfoAlert>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  {ocrError.code === 'NETWORK_OFFLINE' && lastFile && (
                    <Button
                      variant="contained"
                      fullWidth
                      disabled={savingToQueue}
                      onClick={() => void enqueueToOfflineStorage(lastFile, lastPreprocessed)}
                      startIcon={<Iconify icon="ph:archive-box" width={16} />}
                      sx={precisionPrimaryButtonSx(p)}
                    >
                      {savingToQueue ? 'در حال ذخیره...' : 'ذخیره در صف آفلاین'}
                    </Button>
                  )}
                  {ocrError.retryable && lastFile && (
                    <Button
                      variant={ocrError.code === 'NETWORK_OFFLINE' ? 'outlined' : 'contained'}
                      fullWidth
                      onClick={() => void runExtraction(lastFile, false)}
                      sx={ocrError.code === 'NETWORK_OFFLINE' ? precisionSecondaryButtonSx(p) : precisionPrimaryButtonSx(p)}
                    >
                      تلاش مجدد
                    </Button>
                  )}
                  <Button
                    variant="outlined"
                    fullWidth
                    onClick={() => {
                      setOcrError(null);
                      setStage('capture');
                    }}
                    sx={precisionSecondaryButtonSx(p)}
                  >
                    انتخاب تصویر دیگر
                  </Button>
                </Stack>
              </Stack>
            ) : (
              <>
                <CircularProgress size={42} />
                <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
                  در حال پردازش تصویر «{DOC_TYPE_LABELS[activeDocType]}»...
                </Typography>
                <Typography variant="caption" sx={{ color: p.textSecondary }}>
                  تنظیم ابعاد، استخراج ساختاریافته و بررسی مهندسی مقادیر
                </Typography>
                <Button
                  variant="outlined"
                  onClick={() => {
                    abortControllerRef.current?.abort();
                    setStage('capture');
                  }}
                  sx={precisionSecondaryButtonSx(p)}
                >
                  لغو پردازش
                </Button>
              </>
            )}
          </Stack>
        )}

        {/* Split-View Human Review Stage */}
        {stage === 'review' && extraction && (
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.05fr) minmax(0, 1.15fr)' },
              gap: 2,
              alignItems: 'start',
            }}
          >
            {/* Image Viewer (Top on mobile, Right in RTL desktop) */}
            <Box sx={{ position: { md: 'sticky' }, top: { md: 0 } }}>
              <DocumentImageViewport imageDataUrl={imageDataUrl} />
            </Box>

            {/* Editable Fields */}
            <Stack spacing={1.25}>
              {extraction.docType === 'ORDER_MIX_DESIGN' && (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                  <ReviewFieldInput
                    label="نام کارفرما"
                    field={extraction.customerName}
                    onChangeValue={(v) => handleFieldEdit('customerName', v)}
                    onToggleVerified={(ok) => handleToggleVerified('customerName', ok)}
                  />
                  <ReviewFieldInput
                    label="نام پروژه"
                    field={extraction.projectName}
                    onChangeValue={(v) => handleFieldEdit('projectName', v)}
                    onToggleVerified={(ok) => handleToggleVerified('projectName', ok)}
                  />
                  <ReviewFieldInput
                    label="رده بتن"
                    field={extraction.concreteGrade}
                    onChangeValue={(v) => handleFieldEdit('concreteGrade', v)}
                    onToggleVerified={(ok) => handleToggleVerified('concreteGrade', ok)}
                  />
                  <ReviewFieldInput
                    label="مقاومت هدف (MPa)"
                    field={extraction.targetStrengthMpa}
                    numeric
                    onChangeValue={(v) => handleFieldEdit('targetStrengthMpa', v)}
                    onToggleVerified={(ok) => handleToggleVerified('targetStrengthMpa', ok)}
                  />
                  <ReviewFieldInput
                    label="حجم سفارش (m³)"
                    field={extraction.requiredVolumeM3}
                    numeric
                    onChangeValue={(v) => handleFieldEdit('requiredVolumeM3', v)}
                    onToggleVerified={(ok) => handleToggleVerified('requiredVolumeM3', ok)}
                  />
                  <ReviewFieldInput
                    label="اسلامپ هدف (mm)"
                    field={extraction.targetSlumpMm}
                    numeric
                    onChangeValue={(v) => handleFieldEdit('targetSlumpMm', v)}
                    onToggleVerified={(ok) => handleToggleVerified('targetSlumpMm', ok)}
                  />
                  <ReviewFieldInput
                    label="حداکثر سنگدانه (mm)"
                    field={extraction.maxAggregateSizeMm}
                    numeric
                    onChangeValue={(v) => handleFieldEdit('maxAggregateSizeMm', v)}
                    onToggleVerified={(ok) => handleToggleVerified('maxAggregateSizeMm', ok)}
                  />
                  <ReviewFieldInput
                    label="عیار سیمان (kg/m³)"
                    field={extraction.cementContentKgM3}
                    numeric
                    onChangeValue={(v) => handleFieldEdit('cementContentKgM3', v)}
                    onToggleVerified={(ok) => handleToggleVerified('cementContentKgM3', ok)}
                  />
                  <ReviewFieldInput
                    label="نسبت آب به سیمان (W/C)"
                    field={extraction.waterCementRatio}
                    numeric
                    onChangeValue={(v) => handleFieldEdit('waterCementRatio', v)}
                    onToggleVerified={(ok) => handleToggleVerified('waterCementRatio', ok)}
                  />
                  <ReviewFieldInput
                    label="کد طرح اختلاط"
                    field={extraction.mixCode}
                    onChangeValue={(v) => handleFieldEdit('mixCode', v)}
                    onToggleVerified={(ok) => handleToggleVerified('mixCode', ok)}
                  />
                  <ReviewFieldInput
                    label="تاریخ شمسی"
                    field={extraction.scheduledDateJalali}
                    onChangeValue={(v) => handleFieldEdit('scheduledDateJalali', v)}
                    onToggleVerified={(ok) => handleToggleVerified('scheduledDateJalali', ok)}
                  />
                </Box>
              )}

              {extraction.docType === 'BATCH_TICKET_TRUCKS' && (
                <Stack spacing={1.25}>
                  {extraction.rows.map((row, idx) => (
                    <Box
                      key={idx}
                      sx={{ p: 1.25, borderRadius: '12px', border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                        <Typography variant="caption" fontWeight={800}>
                          بارنامه #{toPersianNumber(idx + 1)}
                        </Typography>
                        {extraction.rows.length > 1 && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setExtraction((prev) => (prev ? removeExtractionRow(prev, idx) : prev))}
                          >
                            <Iconify icon="ph:trash" width={15} />
                          </IconButton>
                        )}
                      </Stack>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                        <ReviewFieldInput
                          label="شماره بارنامه"
                          field={row.ticketNumber}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'ticketNumber' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'ticketNumber' }, ok)}
                        />
                        <ReviewFieldInput
                          label="پلاک تراک"
                          field={row.plateNumber}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'plateNumber' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'plateNumber' }, ok)}
                        />
                        <ReviewFieldInput
                          label="نام راننده"
                          field={row.driverName}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'driverName' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'driverName' }, ok)}
                        />
                        <ReviewFieldInput
                          label="حجم (m³)"
                          field={row.deliveredVolumeM3}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'deliveredVolumeM3' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'deliveredVolumeM3' }, ok)}
                        />
                        <ReviewFieldInput
                          label="رده بتن"
                          field={row.concreteGrade}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'concreteGrade' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'concreteGrade' }, ok)}
                        />
                        <ReviewFieldInput
                          label="ساعت خروج"
                          field={row.departureTime}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'departureTime' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'departureTime' }, ok)}
                        />
                      </Box>
                    </Box>
                  ))}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setExtraction((prev) => (prev ? addExtractionRow(prev) : prev))}
                    startIcon={<Iconify icon="ph:plus" width={15} />}
                    sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start' }}
                  >
                    افزودن ردیف بارنامه
                  </Button>
                </Stack>
              )}

              {extraction.docType === 'FRESH_CONCRETE_LOG' && (
                <Stack spacing={1.25}>
                  {extraction.rows.map((row, idx) => (
                    <Box
                      key={idx}
                      sx={{ p: 1.25, borderRadius: '12px', border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                        <Typography variant="caption" fontWeight={800}>
                          تراک #{toPersianNumber(idx + 1)}
                        </Typography>
                        {extraction.rows.length > 1 && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setExtraction((prev) => (prev ? removeExtractionRow(prev, idx) : prev))}
                          >
                            <Iconify icon="ph:trash" width={15} />
                          </IconButton>
                        )}
                      </Stack>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                        <ReviewFieldInput
                          label="پلاک تراک"
                          field={row.plateNumber}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'plateNumber' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'plateNumber' }, ok)}
                        />
                        <ReviewFieldInput
                          label="اسلامپ اولیه (mm)"
                          field={row.initialSlumpMm}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'initialSlumpMm' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'initialSlumpMm' }, ok)}
                        />
                        <ReviewFieldInput
                          label="اسلامپ نهایی (mm)"
                          field={row.finalSlumpMm}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'finalSlumpMm' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'finalSlumpMm' }, ok)}
                        />
                        <ReviewFieldInput
                          label="دمای بتن (°C)"
                          field={row.concreteTempC}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'concreteTempC' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'concreteTempC' }, ok)}
                        />
                        <ReviewFieldInput
                          label="دمای محیط (°C)"
                          field={row.ambientTempC}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'ambientTempC' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'ambientTempC' }, ok)}
                        />
                        <ReviewFieldInput
                          label="آب اضافه‌شده (لیتر)"
                          field={row.waterAddedLiters}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'waterAddedLiters' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'waterAddedLiters' }, ok)}
                        />
                        <ReviewFieldInput
                          label="کد افزودنی"
                          field={row.additiveCode}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'additiveCode' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'additiveCode' }, ok)}
                        />
                        <ReviewFieldInput
                          label="مقدار افزودنی (لیتر)"
                          field={row.additiveAmountLiters}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'additiveAmountLiters' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'additiveAmountLiters' }, ok)}
                        />
                      </Box>
                      <FormControlLabel
                        sx={{ mt: 0.75 }}
                        control={
                          <Switch
                            size="small"
                            color="error"
                            checked={Boolean(row.isRejected.value)}
                            onChange={(e) => handleFieldEdit({ rowIndex: idx, field: 'isRejected' }, e.target.checked)}
                          />
                        }
                        label={<Typography variant="caption" fontWeight={700}>رد محموله</Typography>}
                      />
                      {row.isRejected.value && (
                        <Box sx={{ mt: 0.5 }}>
                          <ReviewFieldInput
                            label="علت رد"
                            field={row.rejectionReason}
                            onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'rejectionReason' }, v)}
                            onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'rejectionReason' }, ok)}
                          />
                        </Box>
                      )}
                    </Box>
                  ))}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setExtraction((prev) => (prev ? addExtractionRow(prev) : prev))}
                    startIcon={<Iconify icon="ph:plus" width={15} />}
                    sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start' }}
                  >
                    افزودن ردیف تراک
                  </Button>
                </Stack>
              )}

              {extraction.docType === 'LAB_BREAK_SHEET' && (
                <Stack spacing={1.25}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                    <ReviewFieldInput
                      label="کد نمونه"
                      field={extraction.sampleCode}
                      onChangeValue={(v) => handleFieldEdit('sampleCode', v)}
                      onToggleVerified={(ok) => handleToggleVerified('sampleCode', ok)}
                    />
                    <ReviewFieldInput
                      label="شکل قالب"
                      field={extraction.specimenShape}
                      selectOptions={[
                        { value: 'CUBE', label: 'مکعبی (۱۵×۱۵ cm)' },
                        { value: 'CYLINDER', label: 'استوانه‌ای (۱۵×۳۰ cm)' },
                      ]}
                      onChangeValue={(v) => handleFieldEdit('specimenShape', v)}
                      onToggleVerified={(ok) => handleToggleVerified('specimenShape', ok)}
                    />
                    <ReviewFieldInput
                      label="سن شکست (روز)"
                      field={extraction.ageDays}
                      numeric
                      onChangeValue={(v) => handleFieldEdit('ageDays', v)}
                      onToggleVerified={(ok) => handleToggleVerified('ageDays', ok)}
                    />
                    <ReviewFieldInput
                      label="کد دستگاه جک"
                      field={extraction.machineCode}
                      onChangeValue={(v) => handleFieldEdit('machineCode', v)}
                      onToggleVerified={(ok) => handleToggleVerified('machineCode', ok)}
                    />
                    <ReviewFieldInput
                      label="نام اپراتور"
                      field={extraction.operatorName}
                      onChangeValue={(v) => handleFieldEdit('operatorName', v)}
                      onToggleVerified={(ok) => handleToggleVerified('operatorName', ok)}
                    />
                  </Box>

                  {extraction.specimens.map((sp, idx) => (
                    <Box
                      key={sp.index}
                      sx={{ p: 1.25, borderRadius: '12px', border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                        <Typography variant="caption" fontWeight={800}>
                          آزمونه #{toPersianNumber(sp.index)}
                        </Typography>
                        {extraction.specimens.length > 1 && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setExtraction((prev) => (prev ? removeExtractionRow(prev, idx) : prev))}
                          >
                            <Iconify icon="ph:trash" width={15} />
                          </IconButton>
                        )}
                      </Stack>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
                        <ReviewFieldInput
                          label="وزن (kg)"
                          field={sp.weightKg}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'weightKg' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'weightKg' }, ok)}
                        />
                        <ReviewFieldInput
                          label="نیروی شکست (kN)"
                          field={sp.breakingLoadKn}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'breakingLoadKn' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'breakingLoadKn' }, ok)}
                        />
                        <ReviewFieldInput
                          label="مقاومت (MPa)"
                          field={sp.reportedStrengthMpa}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'reportedStrengthMpa' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'reportedStrengthMpa' }, ok)}
                        />
                      </Box>
                    </Box>
                  ))}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setExtraction((prev) => (prev ? addExtractionRow(prev) : prev))}
                    startIcon={<Iconify icon="ph:plus" width={15} />}
                    sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start' }}
                  >
                    افزودن آزمونه
                  </Button>
                </Stack>
              )}

              {extraction.docType === 'PRE_POUR_DISPATCH_CHECKLIST' && (
                <Stack spacing={1.25}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                    <ReviewFieldInput
                      label="تعداد قالب اعزامی"
                      field={extraction.plannedMoldCount}
                      numeric
                      onChangeValue={(v) => handleFieldEdit('plannedMoldCount', v)}
                      onToggleVerified={(ok) => handleToggleVerified('plannedMoldCount', ok)}
                    />
                    <ReviewFieldInput
                      label="نام نماینده پروژه"
                      field={extraction.projectRepName}
                      onChangeValue={(v) => handleFieldEdit('projectRepName', v)}
                      onToggleVerified={(ok) => handleToggleVerified('projectRepName', ok)}
                    />
                    <ReviewFieldInput
                      label="نوع مقطع سازه"
                      field={extraction.sectionType}
                      onChangeValue={(v) => handleFieldEdit('sectionType', v)}
                      onToggleVerified={(ok) => handleToggleVerified('sectionType', ok)}
                    />
                    <ReviewFieldInput
                      label="طول خط پمپ (m)"
                      field={extraction.pumpLineLengthMeters}
                      numeric
                      onChangeValue={(v) => handleFieldEdit('pumpLineLengthMeters', v)}
                      onToggleVerified={(ok) => handleToggleVerified('pumpLineLengthMeters', ok)}
                    />
                    <ReviewFieldInput
                      label="اسلامپ درخواستی (mm)"
                      field={extraction.requestedSlumpMm}
                      numeric
                      onChangeValue={(v) => handleFieldEdit('requestedSlumpMm', v)}
                      onToggleVerified={(ok) => handleToggleVerified('requestedSlumpMm', ok)}
                    />
                    <ReviewFieldInput
                      label="نوع و مقدار روان‌کننده"
                      field={extraction.plasticizerTypeAmount}
                      onChangeValue={(v) => handleFieldEdit('plasticizerTypeAmount', v)}
                      onToggleVerified={(ok) => handleToggleVerified('plasticizerTypeAmount', ok)}
                    />
                  </Box>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 0.75 }}>
                    <ReviewBooleanInput
                      label="آماده‌سازی کارخانه"
                      field={extraction.factoryPrepConfirmed}
                      onChangeValue={(v) => handleFieldEdit('factoryPrepConfirmed', v)}
                      onToggleVerified={(ok) => handleToggleVerified('factoryPrepConfirmed', ok)}
                    />
                    <ReviewBooleanInput
                      label="مسیر تردد باز"
                      field={extraction.accessClear}
                      onChangeValue={(v) => handleFieldEdit('accessClear', v)}
                      onToggleVerified={(ok) => handleToggleVerified('accessClear', ok)}
                    />
                    <ReviewBooleanInput
                      label="آماده‌بودن ویبراتور"
                      field={extraction.vibratorReady}
                      onChangeValue={(v) => handleFieldEdit('vibratorReady', v)}
                      onToggleVerified={(ok) => handleToggleVerified('vibratorReady', ok)}
                    />
                    <ReviewBooleanInput
                      label="ایمنی کارگاه"
                      field={extraction.safetyConfirmed}
                      onChangeValue={(v) => handleFieldEdit('safetyConfirmed', v)}
                      onToggleVerified={(ok) => handleToggleVerified('safetyConfirmed', ok)}
                    />
                    <ReviewBooleanInput
                      label="دورریزی شیره اولیه"
                      field={extraction.initialGroutDiscarded}
                      onChangeValue={(v) => handleFieldEdit('initialGroutDiscarded', v)}
                      onToggleVerified={(ok) => handleToggleVerified('initialGroutDiscarded', ok)}
                    />
                    <ReviewBooleanInput
                      label="تذکر ویبراسیون"
                      field={extraction.vibrationBriefed}
                      onChangeValue={(v) => handleFieldEdit('vibrationBriefed', v)}
                      onToggleVerified={(ok) => handleToggleVerified('vibrationBriefed', ok)}
                    />
                    <ReviewBooleanInput
                      label="امضای سرپرست کارگاه"
                      field={extraction.foremanSigned}
                      onChangeValue={(v) => handleFieldEdit('foremanSigned', v)}
                      onToggleVerified={(ok) => handleToggleVerified('foremanSigned', ok)}
                    />
                  </Box>
                </Stack>
              )}

              {extraction.docType === 'SITE_SAMPLING_LOG' && (
                <Stack spacing={1.25}>
                  {extraction.rows.map((row, idx) => (
                    <Box
                      key={idx}
                      sx={{ p: 1.25, borderRadius: '12px', border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                        <Typography variant="caption" fontWeight={800}>
                          سری نمونه #{toPersianNumber(idx + 1)}
                        </Typography>
                        {extraction.rows.length > 1 && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setExtraction((prev) => (prev ? removeExtractionRow(prev, idx) : prev))}
                          >
                            <Iconify icon="ph:trash" width={15} />
                          </IconButton>
                        )}
                      </Stack>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                        <ReviewFieldInput
                          label="کد نمونه"
                          field={row.sampleCode}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'sampleCode' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'sampleCode' }, ok)}
                        />
                        <ReviewFieldInput
                          label="پلاک تراک"
                          field={row.plateNumber}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'plateNumber' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'plateNumber' }, ok)}
                        />
                        <ReviewFieldInput
                          label="شکل قالب"
                          field={row.specimenShape}
                          selectOptions={[
                            { value: 'CUBE', label: 'مکعبی (۱۵×۱۵ cm)' },
                            { value: 'CYLINDER', label: 'استوانه‌ای (۱۵×۳۰ cm)' },
                          ]}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'specimenShape' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'specimenShape' }, ok)}
                        />
                        <ReviewFieldInput
                          label="تعداد قالب"
                          field={row.cubeCount}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'cubeCount' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'cubeCount' }, ok)}
                        />
                        <ReviewFieldInput
                          label="محل / عضو سازه‌ای"
                          field={row.locationName}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'locationName' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'locationName' }, ok)}
                        />
                        <ReviewFieldInput
                          label="دمای هوا (°C)"
                          field={row.ambientTempC}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'ambientTempC' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'ambientTempC' }, ok)}
                        />
                        <ReviewFieldInput
                          label="شرح خطای نظارت (در صورت وجود)"
                          field={row.supervisionLabErrorNote}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'supervisionLabErrorNote' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'supervisionLabErrorNote' }, ok)}
                        />
                      </Box>
                    </Box>
                  ))}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setExtraction((prev) => (prev ? addExtractionRow(prev) : prev))}
                    startIcon={<Iconify icon="ph:plus" width={15} />}
                    sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start' }}
                  >
                    افزودن ردیف نمونه
                  </Button>
                </Stack>
              )}

              {extraction.docType === 'LAB_DAILY_BREAK_LOG' && (
                <Stack spacing={1.25}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
                    <ReviewFieldInput
                      label="تاریخ شمسی"
                      field={extraction.testDateJalali}
                      onChangeValue={(v) => handleFieldEdit('testDateJalali', v)}
                      onToggleVerified={(ok) => handleToggleVerified('testDateJalali', ok)}
                    />
                    <ReviewFieldInput
                      label="اپراتور آزمایشگاه"
                      field={extraction.operatorName}
                      onChangeValue={(v) => handleFieldEdit('operatorName', v)}
                      onToggleVerified={(ok) => handleToggleVerified('operatorName', ok)}
                    />
                    <ReviewFieldInput
                      label="کد دستگاه جک"
                      field={extraction.machineCode}
                      onChangeValue={(v) => handleFieldEdit('machineCode', v)}
                      onToggleVerified={(ok) => handleToggleVerified('machineCode', ok)}
                    />
                  </Box>
                  {extraction.rows.map((row, idx) => (
                    <Box
                      key={idx}
                      sx={{ p: 1.25, borderRadius: '12px', border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                        <Typography variant="caption" fontWeight={800}>
                          ردیف شکست #{toPersianNumber(idx + 1)}
                        </Typography>
                        {extraction.rows.length > 1 && (
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => setExtraction((prev) => (prev ? removeExtractionRow(prev, idx) : prev))}
                          >
                            <Iconify icon="ph:trash" width={15} />
                          </IconButton>
                        )}
                      </Stack>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
                        <ReviewFieldInput
                          label="کد نمونه"
                          field={row.sampleCode}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'sampleCode' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'sampleCode' }, ok)}
                        />
                        <ReviewFieldInput
                          label="شکل قالب"
                          field={row.specimenShape}
                          selectOptions={[
                            { value: 'CUBE', label: 'مکعبی' },
                            { value: 'CYLINDER', label: 'استوانه‌ای' },
                          ]}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'specimenShape' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'specimenShape' }, ok)}
                        />
                        <ReviewFieldInput
                          label="سن (روز)"
                          field={row.ageDays}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'ageDays' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'ageDays' }, ok)}
                        />
                        <ReviewFieldInput
                          label="وزن (kg)"
                          field={row.weightKg}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'weightKg' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'weightKg' }, ok)}
                        />
                        <ReviewFieldInput
                          label="نیرو (kN)"
                          field={row.breakingLoadKn}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'breakingLoadKn' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'breakingLoadKn' }, ok)}
                        />
                        <ReviewFieldInput
                          label="مقاومت (MPa)"
                          field={row.reportedStrengthMpa}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'reportedStrengthMpa' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'reportedStrengthMpa' }, ok)}
                        />
                      </Box>
                    </Box>
                  ))}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setExtraction((prev) => (prev ? addExtractionRow(prev) : prev))}
                    startIcon={<Iconify icon="ph:plus" width={15} />}
                    sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start' }}
                  >
                    افزودن ردیف شکست
                  </Button>
                </Stack>
              )}

              {extraction.docType === 'SITE_FINAL_REPORT' && (
                <Stack spacing={1.25}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                    <ReviewFieldInput
                      label="حجم کل تحویل‌شده (m³)"
                      field={extraction.deliveredVolumeM3}
                      numeric
                      onChangeValue={(v) => handleFieldEdit('deliveredVolumeM3', v)}
                      onToggleVerified={(ok) => handleToggleVerified('deliveredVolumeM3', ok)}
                    />
                    <ReviewFieldInput
                      label="تعداد قالب خالی عودت‌شده"
                      field={extraction.emptyCylindersCount}
                      numeric
                      onChangeValue={(v) => handleFieldEdit('emptyCylindersCount', v)}
                      onToggleVerified={(ok) => handleToggleVerified('emptyCylindersCount', ok)}
                    />
                    <ReviewFieldInput
                      label="خلاصه خطاهای نظارت"
                      field={extraction.supervisionErrorsSummary}
                      onChangeValue={(v) => handleFieldEdit('supervisionErrorsSummary', v)}
                      onToggleVerified={(ok) => handleToggleVerified('supervisionErrorsSummary', ok)}
                    />
                    <ReviewFieldInput
                      label="خلاصه قصور پرسنل"
                      field={extraction.personnelFaultsSummary}
                      onChangeValue={(v) => handleFieldEdit('personnelFaultsSummary', v)}
                      onToggleVerified={(ok) => handleToggleVerified('personnelFaultsSummary', ok)}
                    />
                  </Box>
                  <ReviewBooleanInput
                    label="توضیحات عمل‌آوری (کیورینگ) ارائه شد"
                    field={extraction.curingExplained}
                    onChangeValue={(v) => handleFieldEdit('curingExplained', v)}
                    onToggleVerified={(ok) => handleToggleVerified('curingExplained', ok)}
                  />
                  <ReviewFieldInput
                    label="متن گزارش نهایی"
                    field={extraction.reportText}
                    onChangeValue={(v) => handleFieldEdit('reportText', v)}
                    onToggleVerified={(ok) => handleToggleVerified('reportText', ok)}
                  />
                  {extraction.additivesUsed.map((add, idx) => (
                    <Box key={idx} sx={{ p: 1, borderRadius: '10px', border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                        <Typography variant="caption" fontWeight={800}>
                          افزودنی #{toPersianNumber(idx + 1)}
                        </Typography>
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => setExtraction((prev) => (prev ? removeExtractionRow(prev, idx) : prev))}
                        >
                          <Iconify icon="ph:trash" width={15} />
                        </IconButton>
                      </Stack>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
                        <ReviewFieldInput
                          label="کد افزودنی"
                          field={add.code}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'code' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'code' }, ok)}
                        />
                        <ReviewFieldInput
                          label="نام"
                          field={add.name}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'name' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'name' }, ok)}
                        />
                        <ReviewFieldInput
                          label="مقدار"
                          field={add.amount}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'amount' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'amount' }, ok)}
                        />
                      </Box>
                    </Box>
                  ))}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setExtraction((prev) => (prev ? addExtractionRow(prev) : prev))}
                    startIcon={<Iconify icon="ph:plus" width={15} />}
                    sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start' }}
                  >
                    افزودن افزودنی
                  </Button>
                </Stack>
              )}

              {extraction.docType === 'DISPATCH_SCHEDULE' && (
                <Stack spacing={1.25}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
                    <ReviewFieldInput
                      label="تاریخ برنامه (شمسی)"
                      field={extraction.scheduleDateJalali}
                      onChangeValue={(v) => handleFieldEdit('scheduleDateJalali', v)}
                      onToggleVerified={(ok) => handleToggleVerified('scheduleDateJalali', ok)}
                    />
                    <ReviewFieldInput
                      label="شیفت / بار"
                      field={extraction.shiftLabel}
                      onChangeValue={(v) => handleFieldEdit('shiftLabel', v)}
                      onToggleVerified={(ok) => handleToggleVerified('shiftLabel', ok)}
                    />
                    <ReviewFieldInput
                      label="متراژ کل (m³)"
                      field={extraction.totalVolumeM3}
                      numeric
                      onChangeValue={(v) => handleFieldEdit('totalVolumeM3', v)}
                      onToggleVerified={(ok) => handleToggleVerified('totalVolumeM3', ok)}
                    />
                  </Box>
                  {extraction.rows.map((row, idx) => (
                    <Box key={idx} sx={{ p: 1, borderRadius: '10px', border: `1px solid ${p.border}`, bgcolor: p.surfaceSubtle }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.75 }}>
                        <Typography variant="caption" fontWeight={800}>
                          سفارش ردیف #{toPersianNumber(row.rowNumber || idx + 1)}
                        </Typography>
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => setExtraction((prev) => (prev ? removeExtractionRow(prev, idx) : prev))}
                        >
                          <Iconify icon="ph:trash" width={15} />
                        </IconButton>
                      </Stack>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                        <ReviewFieldInput
                          label="مشتری و کد"
                          field={row.customerNameAndCode}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'customerNameAndCode' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'customerNameAndCode' }, ok)}
                        />
                        <ReviewFieldInput
                          label="آدرس پروژه"
                          field={row.address}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'address' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'address' }, ok)}
                        />
                        <ReviewFieldInput
                          label="متراژ (m³)"
                          field={row.volumeM3}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'volumeM3' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'volumeM3' }, ok)}
                        />
                        <ReviewFieldInput
                          label="عیار بتن (kg/m³)"
                          field={row.cementContentKgM3}
                          numeric
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'cementContentKgM3' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'cementContentKgM3' }, ok)}
                        />
                        <ReviewFieldInput
                          label="رده مقاومتی"
                          field={row.concreteGrade}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'concreteGrade' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'concreteGrade' }, ok)}
                        />
                        <ReviewFieldInput
                          label="نحوه تخلیه (پمپ)"
                          field={row.dischargeMethod}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'dischargeMethod' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'dischargeMethod' }, ok)}
                        />
                        <ReviewFieldInput
                          label="مرحله بتن‌ریزی"
                          field={row.pourStage}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'pourStage' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'pourStage' }, ok)}
                        />
                        <ReviewFieldInput
                          label="ساعت"
                          field={row.scheduledTime}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'scheduledTime' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'scheduledTime' }, ok)}
                        />
                        <ReviewFieldInput
                          label="بازاریاب"
                          field={row.salesperson}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'salesperson' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'salesperson' }, ok)}
                        />
                        <ReviewFieldInput
                          label="توضیحات"
                          field={row.notes}
                          onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'notes' }, v)}
                          onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'notes' }, ok)}
                        />
                      </Box>
                    </Box>
                  ))}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setExtraction((prev) => (prev ? addExtractionRow(prev) : prev))}
                    startIcon={<Iconify icon="ph:plus" width={15} />}
                    sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start' }}
                  >
                    افزودن ردیف سفارش
                  </Button>
                </Stack>
              )}

              {extraction.docType === 'PROJECT_BREAK_LEDGER' && (
                <Stack spacing={1.25}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
                    <ReviewFieldInput
                      label="شماره صفحه"
                      field={extraction.pageNumber}
                      onChangeValue={(v) => handleFieldEdit('pageNumber', v)}
                      onToggleVerified={(ok) => handleToggleVerified('pageNumber', ok)}
                    />
                    <ReviewFieldInput
                      label="سال شمسی پیش‌فرض"
                      field={extraction.defaultYearJalali}
                      numeric
                      onChangeValue={(v) => handleFieldEdit('defaultYearJalali', v)}
                      onToggleVerified={(ok) => handleToggleVerified('defaultYearJalali', ok)}
                    />
                    <ReviewFieldInput
                      label="شکل قالب"
                      field={extraction.specimenShape}
                      selectOptions={[
                        { value: 'CUBE', label: 'مکعبی (۱۵×۱۵×۱۵)' },
                        { value: 'CYLINDER', label: 'استوانه‌ای (۱۵×۳۰)' },
                      ]}
                      onChangeValue={(v) => handleFieldEdit('specimenShape', v)}
                      onToggleVerified={(ok) => handleToggleVerified('specimenShape', ok)}
                    />
                  </Box>
                  {extraction.rows.map((row, idx) => {
                    const isCancelled = row.isCancelledRow.value === true;
                    return (
                      <Box
                        key={idx}
                        sx={{
                          p: 1,
                          borderRadius: '10px',
                          border: `1px solid ${p.border}`,
                          bgcolor: p.surfaceSubtle,
                          opacity: isCancelled ? 0.72 : 1,
                        }}
                      >
                        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 0.75 }}>
                          <Typography variant="caption" fontWeight={800}>
                            نمونه #{toPersianNumber(row.sampleNumber.value || idx + 1)}
                          </Typography>
                          <Stack direction="row" alignItems="center" spacing={0.5}>
                            <FormControlLabel
                              sx={{ m: 0 }}
                              control={
                                <Switch
                                  size="small"
                                  checked={isCancelled}
                                  onChange={(e) =>
                                    handleFieldEdit({ rowIndex: idx, field: 'isCancelledRow' }, e.target.checked)
                                  }
                                />
                              }
                              label={<Typography variant="caption">ردیف خط‌خورده / خالی</Typography>}
                            />
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => setExtraction((prev) => (prev ? removeExtractionRow(prev, idx) : prev))}
                            >
                              <Iconify icon="ph:trash" width={15} />
                            </IconButton>
                          </Stack>
                        </Stack>

                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 1 }}>
                          <ReviewFieldInput
                            label="شماره نمونه"
                            field={row.sampleNumber}
                            onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'sampleNumber' }, v)}
                            onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'sampleNumber' }, ok)}
                          />
                          {!isCancelled && (
                            <>
                              <ReviewFieldInput
                                label="تاریخ نمونه‌گیری"
                                field={row.samplingDateJalali}
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'samplingDateJalali' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'samplingDateJalali' }, ok)}
                              />
                              <ReviewFieldInput
                                label="کارشناس نمونه‌گیری"
                                field={row.technicianName}
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'technicianName' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'technicianName' }, ok)}
                              />
                              <ReviewFieldInput
                                label="نام مشتری / کد پروژه"
                                field={row.customerNameOrCode}
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'customerNameOrCode' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'customerNameOrCode' }, ok)}
                              />
                              <ReviewFieldInput
                                label="آدرس پروژه"
                                field={row.projectAddress}
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'projectAddress' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'projectAddress' }, ok)}
                              />
                              <ReviewFieldInput
                                label="رده مقاومتی"
                                field={row.concreteGrade}
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'concreteGrade' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'concreteGrade' }, ok)}
                              />
                              <ReviewFieldInput
                                label="عیار سیمان (kg/m³)"
                                field={row.cementContentKgM3}
                                numeric
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'cementContentKgM3' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'cementContentKgM3' }, ok)}
                              />
                              <ReviewFieldInput
                                label="مقطع بتن‌ریزی"
                                field={row.pourSection}
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'pourSection' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'pourSection' }, ok)}
                              />
                            </>
                          )}
                        </Box>

                        {!isCancelled && (
                          <Stack spacing={1} sx={{ mt: 1 }}>
                            <Typography variant="caption" fontWeight={700} sx={{ color: p.textSecondary }}>
                              نتایج ۷ روزه (اختیاری)
                            </Typography>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
                              <ReviewFieldInput
                                label="تاریخ ۷ روزه"
                                field={row.day7DateJalali}
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'day7DateJalali' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'day7DateJalali' }, ok)}
                              />
                              <ReviewFieldInput
                                label="وزن ۷ روزه (kg)"
                                field={row.day7WeightKg}
                                numeric
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'day7WeightKg' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'day7WeightKg' }, ok)}
                              />
                              <ReviewFieldInput
                                label="نیروی شکست ۷ روزه (kN)"
                                field={row.day7LoadKn}
                                numeric
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'day7LoadKn' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'day7LoadKn' }, ok)}
                              />
                            </Box>
                            <Typography variant="caption" fontWeight={700} sx={{ color: p.textSecondary }}>
                              نتایج ۲۸ روزه — آزمونه ۱ و ۲ (اختیاری)
                            </Typography>
                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1 }}>
                              <ReviewFieldInput
                                label="تاریخ ۲۸ روزه"
                                field={row.day28DateJalali}
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'day28DateJalali' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'day28DateJalali' }, ok)}
                              />
                              <ReviewFieldInput
                                label="وزن ۱ (kg)"
                                field={row.day28Weight1Kg}
                                numeric
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'day28Weight1Kg' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'day28Weight1Kg' }, ok)}
                              />
                              <ReviewFieldInput
                                label="وزن ۲ (kg)"
                                field={row.day28Weight2Kg}
                                numeric
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'day28Weight2Kg' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'day28Weight2Kg' }, ok)}
                              />
                              <ReviewFieldInput
                                label="نیروی شکست ۱ (kN)"
                                field={row.day28Load1Kn}
                                numeric
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'day28Load1Kn' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'day28Load1Kn' }, ok)}
                              />
                              <ReviewFieldInput
                                label="نیروی شکست ۲ (kN)"
                                field={row.day28Load2Kn}
                                numeric
                                onChangeValue={(v) => handleFieldEdit({ rowIndex: idx, field: 'day28Load2Kn' }, v)}
                                onToggleVerified={(ok) => handleToggleVerified({ rowIndex: idx, field: 'day28Load2Kn' }, ok)}
                              />
                            </Box>
                          </Stack>
                        )}
                      </Box>
                    );
                  })}
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setExtraction((prev) => (prev ? addExtractionRow(prev) : prev))}
                    startIcon={<Iconify icon="ph:plus" width={15} />}
                    sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start' }}
                  >
                    افزودن ردیف نمونه
                  </Button>
                </Stack>
              )}
            </Stack>
          </Box>
        )}
      </DialogContent>

      {/* Sticky Footer */}
      {stage === 'review' && reviewSummary && (
        <DialogActions
          sx={{
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: 'space-between',
            gap: 1,
            bgcolor: p.surface,
            borderTop: `1px solid ${p.border}`,
          }}
        >
          <Stack spacing={0.5}>
            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
              <PrecisionStatusPill
                label={`خطا: ${toPersianNumber(reviewSummary.errorCount)}`}
                tone={reviewSummary.errorCount > 0 ? 'danger' : 'neutral'}
                isDark={isDark}
                dense
              />
              <PrecisionStatusPill
                label={`هشدار: ${toPersianNumber(reviewSummary.warningCount)}`}
                tone={reviewSummary.warningCount > 0 ? 'warning' : 'neutral'}
                isDark={isDark}
                dense
              />
              <PrecisionStatusPill
                label={`اطمینان پایین: ${toPersianNumber(reviewSummary.lowConfidenceCount)}`}
                tone={reviewSummary.lowConfidenceCount > 0 ? 'warning' : 'neutral'}
                isDark={isDark}
                dense
              />
            </Stack>
            {!reviewSummary.canApply && (
              <Typography variant="caption" sx={{ color: p.tones.danger.fg, fontSize: 11, fontWeight: 600 }}>
                برای فعال‌شدن انتقال، همه خطاها را اصلاح کنید و موارد هشدار/اطمینان پایین را تأیید نمایید.
              </Typography>
            )}
          </Stack>

          <Stack direction="row" spacing={1} justifyContent="flex-end">
            {(reviewSummary.warningCount > 0 || reviewSummary.lowConfidenceCount > 0) && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => setExtraction((prev) => (prev ? verifyAllWarnings(prev) : prev))}
                sx={precisionSecondaryButtonSx(p)}
              >
                تأیید هشدارها
              </Button>
            )}
            <Button
              variant="contained"
              disabled={!reviewSummary.canApply}
              onClick={handleConfirmApply}
              startIcon={<Iconify icon="ph:check-circle-fill" width={18} />}
              sx={precisionPrimaryButtonSx(p)}
            >
              تأیید و انتقال به فرم
            </Button>
          </Stack>
        </DialogActions>
      )}
    </Dialog>
  );
}
