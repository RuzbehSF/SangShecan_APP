import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { Iconify } from '@/components/ui/iconify';
import { pumpTypeLabel } from '@/features/orders/constants/pump-types';
import { displayDate, displayM3 } from '@/features/orders/utils/display';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import {
  getPrecisionPalette,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import type { SiteAssignment } from '../types';
import {
  calculateSuggestedSampling,
  calculateVolumeBalance,
  parseTargetStrengthMpa,
} from '../utils/qcCalculations';

interface Props {
  assignment: SiteAssignment;
  isSelected: boolean;
  todayIso: string;
  localMode: boolean;
  onEnterWorkflow: (assignment: SiteAssignment) => void;
  onDelete?: (assignmentId: string) => void;
}

function buildMapsUrl(lat?: number | null, lng?: number | null, address?: string | null): string | null {
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }
  const trimmed = address?.trim();
  return trimmed ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}` : null;
}

export function OrderDossierCard({
  assignment,
  isSelected,
  todayIso,
  localMode,
  onEnterWorkflow,
  onDelete,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const s = assignment.orderSummary;
  const orderNumber = s?.orderNumber || assignment.order?.orderNumber || 'سفارش';
  const customer =
    s?.customerName ||
    assignment.order?.customer?.displayName ||
    assignment.order?.customer?.name ||
    'مشتری پروژه';
  const address =
    s?.destinationAddress ||
    assignment.order?.destinationAddress ||
    assignment.order?.deliveryAddress ||
    null;
  const phone = s?.customerPhone || assignment.order?.customer?.mobile || assignment.order?.customer?.phone;
  const mapsUrl = buildMapsUrl(s?.latitude ?? assignment.order?.latitude, s?.longitude ?? assignment.order?.longitude, address);

  const vol = s?.volumeM3 ?? null;
  const grade = s?.concreteGrade || assignment.order?.concreteGrade || '—';
  const slump = s?.slumpMm ?? assignment.order?.slumpMm ?? null;
  const targetMpa = parseTargetStrengthMpa(grade, s?.targetStrengthMpa);
  const trucks = assignment.dispatchedTrucks ?? [];
  const balance = calculateVolumeBalance(vol, trucks);
  const suggested = calculateSuggestedSampling(vol);
  const mix = s?.mixDesignPaper;
  const pourTime = assignment.scheduledTime || s?.pourStartTime || null;

  const statusTone =
    assignment.status === 'COMPLETED'
      ? 'success'
      : assignment.status === 'IN_PROGRESS'
        ? 'live'
        : assignment.status === 'CANCELLED'
          ? 'danger'
          : 'brand';

  const statusLabel =
    assignment.status === 'COMPLETED'
      ? 'تکمیل'
      : assignment.status === 'IN_PROGRESS'
        ? 'در حال اجرا'
        : assignment.status === 'CANCELLED'
          ? 'لغو'
          : 'آماده';

  return (
    <>
      {/* Compact Scannable List Card */}
      <Card
        onClick={() => setDetailsOpen(true)}
        sx={{
          p: 1.4,
          borderRadius: '14px',
          cursor: 'pointer',
          bgcolor: isSelected ? p.tones.brand.bg : p.surface,
          border: `1.5px solid ${isSelected ? p.tones.brand.fg : p.border}`,
          boxShadow: 'none',
          transition: 'border-color 160ms ease, background-color 160ms ease',
          '&:hover': {
            borderColor: p.tones.brand.fg,
          },
        }}
      >
        <Stack spacing={0.9}>
          {/* Row 1: Order # + Status + Pour Time */}
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
            <Stack direction="row" spacing={0.6} alignItems="center" sx={{ minWidth: 0 }}>
              <PrecisionStatusPill label={toPersianNumber(orderNumber)} tone="brand" isDark={isDark} hideDot dense />
              <PrecisionStatusPill label={statusLabel} tone={statusTone} isDark={isDark} dense />
              {assignment.assignedDate === todayIso && (
                <PrecisionStatusPill label="امروز" tone="success" isDark={isDark} hideDot dense />
              )}
            </Stack>

            <Stack direction="row" spacing={0.5} alignItems="center" flexShrink={0}>
              <Iconify icon="ph:clock-fill" width={14} sx={{ color: p.textSecondary }} />
              <Typography variant="caption" fontWeight={800} sx={{ color: p.textPrimary }}>
                {pourTime ? toPersianNumber(pourTime) : displayDate(assignment.assignedDate)}
              </Typography>
            </Stack>
          </Stack>

          {/* Row 2: Project / Customer Name + short address */}
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" fontWeight={800} noWrap sx={{ color: p.textPrimary }}>
              {customer}
            </Typography>
            {address && (
              <Typography variant="caption" noWrap sx={{ color: p.textSecondary, display: 'block' }}>
                {toPersianNumber(address)}
              </Typography>
            )}
          </Box>

          {/* Row 3: Concise specs strip + Direct Start CTA */}
          <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
            <Stack direction="row" spacing={0.6} alignItems="center" flexWrap="wrap" useFlexGap sx={{ minWidth: 0 }}>
              <Typography variant="caption" fontWeight={800} sx={{ color: p.textPrimary }}>
                {toPersianNumber(grade)}
              </Typography>
              {vol != null && (
                <Typography variant="caption" sx={{ color: p.textSecondary }}>
                  · {displayM3(vol)}
                </Typography>
              )}
              {slump != null && (
                <Typography variant="caption" sx={{ color: p.textSecondary }}>
                  · اسلامپ {toPersianNumber(slump)}
                </Typography>
              )}
              <Typography variant="caption" fontWeight={700} sx={{ color: p.tones.brand.fg }}>
                · {toPersianNumber(suggested.totalMolds)} قالب
              </Typography>
              {trucks.length > 0 && (
                <Typography variant="caption" sx={{ color: p.textSecondary }}>
                  · {toPersianNumber(trucks.length)} تراک
                </Typography>
              )}
            </Stack>

            <Button
              size="small"
              variant="contained"
              onClick={(e) => {
                e.stopPropagation();
                onEnterWorkflow(assignment);
              }}
              sx={{
                ...precisionPrimaryButtonSx(p),
                minHeight: 32,
                px: 1.5,
                fontSize: 12.5,
                flexShrink: 0,
              }}
            >
              شروع کار
            </Button>
          </Stack>
        </Stack>
      </Card>

      {/* Full Order Details Dialog (opened on card click) */}
      <Dialog open={detailsOpen} onClose={() => setDetailsOpen(false)} fullWidth maxWidth="sm" dir="rtl" scroll="paper">
        <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
          <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
        </Box>

        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
            <PrecisionStatusPill label={toPersianNumber(orderNumber)} tone="brand" isDark={isDark} hideDot dense />
            <Typography variant="subtitle2" fontWeight={800} noWrap>
              {customer}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={0.25} flexShrink={0}>
            {mapsUrl && (
              <IconButton component="a" href={mapsUrl} target="_blank" rel="noopener noreferrer" size="small" aria-label="مسیریابی">
                <Iconify icon="ph:navigation-arrow-fill" width={17} />
              </IconButton>
            )}
            {phone && (
              <IconButton component="a" href={`tel:${phone}`} size="small" aria-label="تماس">
                <Iconify icon="ph:phone-call-fill" width={17} />
              </IconButton>
            )}
            {localMode && onDelete && (
              <IconButton
                size="small"
                color="error"
                aria-label="حذف"
                onClick={() => setConfirmDeleteOpen(true)}
              >
                <Iconify icon="ph:trash" width={17} />
              </IconButton>
            )}
            <IconButton size="small" onClick={() => setDetailsOpen(false)} aria-label="بستن">
              <Iconify icon="ph:x" width={17} />
            </IconButton>
          </Stack>
        </DialogTitle>

        <DialogContent dividers sx={{ borderColor: p.border }}>
          <Stack spacing={1.25}>
            {address && (
              <Stack direction="row" spacing={0.75} alignItems="center">
                <Iconify icon="ph:map-pin-fill" width={15} sx={{ color: p.textSecondary, flexShrink: 0 }} />
                <Typography variant="caption" sx={{ color: p.textSecondary }}>{toPersianNumber(address)}</Typography>
              </Stack>
            )}

            {/* Schedule Strip */}
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 1,
                p: 1,
                borderRadius: '12px',
                bgcolor: p.surfaceSubtle,
                border: `1px solid ${p.border}`,
              }}
            >
              <Box>
                <Typography variant="caption" sx={{ color: p.textMuted, display: 'block', fontSize: 12 }}>
                  تولید کارخانه
                </Typography>
                <Typography variant="body2" fontWeight={800}>
                  {displayDate(assignment.assignedDate)}
                  {s?.productionStartTime ? ` · ${toPersianNumber(s.productionStartTime)}` : ''}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" sx={{ color: p.textMuted, display: 'block', fontSize: 12 }}>
                  ساعت بتن‌ریزی
                </Typography>
                <Typography variant="body2" fontWeight={800}>
                  {toPersianNumber(pourTime || 'نامشخص')}
                </Typography>
              </Box>
            </Box>

            {/* Technical Spec Grid */}
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 0.75 }}>
              {[
                { label: 'رده بتن', val: toPersianNumber(grade) },
                { label: 'مقاومت', val: targetMpa ? `${toPersianNumber(targetMpa)} MPa` : '—' },
                { label: 'اسلامپ', val: slump ? `${toPersianNumber(slump)} mm` : '—' },
                { label: 'حجم کل', val: vol ? displayM3(vol) : '—' },
              ].map((cell) => (
                <Box
                  key={cell.label}
                  sx={{
                    p: 0.85,
                    borderRadius: '10px',
                    border: `1px solid ${p.border}`,
                    bgcolor: p.canvas,
                    textAlign: 'center',
                  }}
                >
                  <Typography variant="caption" sx={{ color: p.textMuted, fontSize: 12, display: 'block' }}>
                    {cell.label}
                  </Typography>
                  <Typography variant="body2" fontWeight={800} noWrap>
                    {cell.val}
                  </Typography>
                </Box>
              ))}
            </Box>

            {/* Sampling Suggestion */}
            <Box
              sx={{
                p: 0.9,
                borderRadius: '10px',
                bgcolor: p.tones.brand.bg,
                border: `1px solid ${p.tones.brand.border}`,
              }}
            >
              <Typography variant="caption" fontWeight={700} sx={{ color: p.tones.brand.fg }}>
                نمونه‌گیری پیشنهادی: {toPersianNumber(suggested.groups)} سری ({toPersianNumber(suggested.totalMolds)} قالب)
              </Typography>
            </Box>

            {/* Mix Design Paper */}
            <Box
              sx={{
                p: 1.1,
                borderRadius: '12px',
                border: `1px solid ${p.border}`,
                bgcolor: p.surfaceSubtle,
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.4 }}>
                <Typography variant="caption" fontWeight={800}>طرح اختلاط کاغذی</Typography>
                <PrecisionStatusPill label={toPersianNumber(s?.mixDesignCode || mix?.code || 'ثبت کارخانه')} tone="neutral" isDark={isDark} dense hideDot />
              </Stack>
              <Typography variant="caption" sx={{ color: p.textSecondary, display: 'block' }}>
                {`سیمان: ${mix?.cementKgM3 ? `${toPersianNumber(mix.cementKgM3)} kg/m³` : '—'} · W/C: ${toPersianNumber(mix?.waterCementRatio || '—')} · سنگدانه: ${s?.maxAggregateSizeMm ? `${toPersianNumber(s.maxAggregateSizeMm)} mm` : '—'} · ${pumpTypeLabel(s?.pumpType)}`}
              </Typography>
              {mix?.additiveName && (
                <Typography variant="caption" sx={{ color: p.tones.brand.fg, display: 'block', mt: 0.35, fontWeight: 700 }}>
                  افزودنی: {toPersianNumber(mix.additiveName)}
                </Typography>
              )}
            </Box>

            {/* Dispatched Trucks */}
            <Box
              sx={{
                p: 1.1,
                borderRadius: '12px',
                border: `1px solid ${p.border}`,
                bgcolor: p.surfaceSubtle,
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.6 }} flexWrap="wrap" gap={0.5}>
                <Typography variant="caption" fontWeight={800}>
                  تراک‌میکسرها ({toPersianNumber(trucks.length)})
                </Typography>
                <PrecisionStatusPill
                  label={toPersianNumber(balance.label)}
                  tone={balance.isBalanced ? 'success' : trucks.length > 0 ? 'warning' : 'neutral'}
                  isDark={isDark}
                  dense
                />
              </Stack>
              {trucks.length === 0 ? (
                <Typography variant="caption" sx={{ color: p.textMuted }}>
                  تراکی ثبت نشده است.
                </Typography>
              ) : (
                <Stack divider={<Divider flexItem />} spacing={0.4}>
                  {trucks.map((t, idx) => (
                    <Stack key={t.id || idx} direction="row" justifyContent="space-between" alignItems="center" sx={{ py: 0.3 }}>
                      <Typography variant="caption" fontWeight={700}>
                        {toPersianNumber(t.plateNumber)}{t.driverName ? ` · ${t.driverName}` : ''}
                      </Typography>
                      <Typography variant="caption" fontWeight={800}>
                        {t.plannedVolumeM3 != null ? displayM3(t.plannedVolumeM3) : '—'}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              )}
            </Box>
          </Stack>
        </DialogContent>

        <DialogActions sx={{ gap: 1 }}>
          <Button onClick={() => setDetailsOpen(false)} sx={precisionSecondaryButtonSx(p)}>
            بستن
          </Button>
          <Button
            variant="contained"
            onClick={() => {
              setDetailsOpen(false);
              onEnterWorkflow(assignment);
            }}
            startIcon={<Iconify icon="ph:list-checks-fill" width={17} />}
            sx={{ ...precisionPrimaryButtonSx(p), flex: 1, minHeight: 42 }}
          >
            ورود به کارگاه
          </Button>
        </DialogActions>
      </Dialog>

      {/* Confirm Order Delete Dialog */}
      <Dialog open={confirmDeleteOpen} onClose={() => setConfirmDeleteOpen(false)} fullWidth maxWidth="xs" dir="rtl">
        <DialogTitle sx={{ fontWeight: 800, fontSize: 16 }}>
          حذف سفارش
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: p.textSecondary }}>
            {`آیا از حذف سفارش «${toPersianNumber(orderNumber)} — ${customer}» مطمئن هستید؟ این عملیات قابل بازگشت نیست.`}
          </Typography>
        </DialogContent>
        <DialogActions sx={{ gap: 1 }}>
          <Button onClick={() => setConfirmDeleteOpen(false)} sx={precisionSecondaryButtonSx(p)}>
            انصراف
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => {
              setConfirmDeleteOpen(false);
              setDetailsOpen(false);
              onDelete?.(assignment.id);
            }}
            startIcon={<Iconify icon="ph:trash" width={16} />}
            sx={{ borderRadius: '999px', fontWeight: 800 }}
          >
            حذف سفارش
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
