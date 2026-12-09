'use client';

import React from 'react';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Stack from '@mui/material/Stack';
import FormControlLabel from '@mui/material/FormControlLabel';
import Checkbox from '@mui/material/Checkbox';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import TextField from '@mui/material/TextField';
import Divider from '@mui/material/Divider';
import { Iconify } from '@/components/ui/iconify';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getPrecisionPalette, precisionPrimaryButtonSx } from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { PrePourChecklist, SiteAssignment } from '../types';

interface Props {
  assignment: SiteAssignment;
  checklist: PrePourChecklist;
  onChange: (checklist: PrePourChecklist) => void;
  onSave?: () => void;
  saving?: boolean;
  hideSaveButton?: boolean;
}

type BooleanChecklistKey =
  | 'factoryPrepConfirmed'
  | 'accessClear'
  | 'vibratorReady'
  | 'safetyConfirmed'
  | 'initialGroutDiscarded'
  | 'vibrationBriefed'
  | 'foremanSigned';

const CHECKLIST_ITEMS: Array<{ key: BooleanChecklistKey; label: string; group: 'factory' | 'site' }> = [
  {
    key: 'factoryPrepConfirmed',
    group: 'factory',
    label: 'حضور در کارخانه، روغن‌کاری و آماده‌سازی قالب‌ها و تحویل روان‌کننده انجام شد',
  },
  {
    key: 'accessClear',
    group: 'site',
    label: 'مسیر استقرار تراک‌میکسر و پمپ در محل پروژه کاملاً باز و ایمن است',
  },
  {
    key: 'vibratorReady',
    group: 'site',
    label: 'ویبراتورها، شیلنگ یدکی و تجهیزات اجرای بتن آماده هستند',
  },
  {
    key: 'safetyConfirmed',
    group: 'site',
    label: 'استحکام قالب‌بندی، داربست و ایمنی کارگاه بررسی و تأیید شد',
  },
  {
    key: 'initialGroutDiscarded',
    group: 'site',
    label: 'دور ریختن دوغاب اولیهٔ لوله‌های پمپ (عدم تخلیه در مقطع اصلی) به پیمانکار ابلاغ شد',
  },
  {
    key: 'vibrationBriefed',
    group: 'site',
    label: 'آموزش و تأکید ویبره‌زنی صحیح و کافی به پیمانکار انجام شد',
  },
  {
    key: 'foremanSigned',
    group: 'site',
    label: 'توافق اسلامپ و هماهنگی شروع بتن‌ریزی با نمایندهٔ پروژه انجام شد',
  },
];

export function PrePourChecklistCard({
  assignment,
  checklist,
  onChange,
  onSave,
  saving = false,
  hideSaveButton = false,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const toggleKey = (key: BooleanChecklistKey) => {
    onChange({
      ...checklist,
      [key]: !checklist[key],
    });
  };

  const allChecked = Boolean(
    checklist.factoryPrepConfirmed &&
      checklist.accessClear &&
      checklist.vibratorReady &&
      checklist.safetyConfirmed &&
      checklist.initialGroutDiscarded &&
      checklist.vibrationBriefed &&
      checklist.foremanSigned,
  );

  return (
    <Card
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
              چک‌لیست آماده‌سازی و پیش از بتن‌ریزی
            </Typography>
            <Typography variant="caption" sx={{ color: p.textSecondary }}>
              سفارش {assignment.orderSummary?.orderNumber || assignment.order?.orderNumber || '—'} — کارفرما:{' '}
              {assignment.orderSummary?.customerName || assignment.order?.customer?.name || '-'}
            </Typography>
          </Box>
          <PrecisionStatusPill
            label={allChecked ? 'آمادهٔ بتن‌ریزی' : 'در انتظار تکمیل'}
            tone={allChecked ? 'success' : 'warning'}
            isDark={isDark}
          />
        </Stack>

        {/* بند ۱: آماده‌سازی در کارخانه */}
        <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.25 }}>
          ۱. آماده‌سازی در کارخانه (قالب و روان‌کننده)
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
          <TextField
            label="تعداد قالب‌های آماده و روغن‌کاری‌شده"
            type="number"
            fullWidth
            value={checklist.preparedMoldCount ?? ''}
            onChange={(e) =>
              onChange({
                ...checklist,
                preparedMoldCount: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            placeholder="مثال: ۶"
            slotProps={{ input: { style: { minHeight: 52 } } }}
          />
          <TextField
            label="نوع و مقدار روان‌کنندهٔ همراه"
            fullWidth
            value={checklist.plasticizerTypeAmount ?? ''}
            onChange={(e) => onChange({ ...checklist, plasticizerTypeAmount: e.target.value })}
            placeholder="مثال: فوق‌روان‌کننده ۲۰ لیتر"
            slotProps={{ input: { style: { minHeight: 52 } } }}
          />
        </Stack>

        <Divider sx={{ my: 2 }} />

        {/* بند ۲: شرایط پروژه و توافق با نماینده */}
        <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.25 }}>
          ۲. شرایط کارگاه و توافق اسلامپ با نمایندهٔ پروژه
        </Typography>
        <Stack spacing={1.5} sx={{ mb: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField
              label="نوع مقطع بتن‌ریزی"
              fullWidth
              value={checklist.sectionType ?? ''}
              onChange={(e) => onChange({ ...checklist, sectionType: e.target.value })}
              placeholder="مثال: فونداسیون، ستون، سقف..."
              slotProps={{ input: { style: { minHeight: 52 } } }}
            />
            <TextField
              label="طول خط لولهٔ پمپاژ (متر)"
              type="number"
              fullWidth
              value={checklist.pumpLineLengthMeters ?? ''}
              onChange={(e) =>
                onChange({
                  ...checklist,
                  pumpLineLengthMeters: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="مثال: ۴۲"
              slotProps={{ input: { style: { minHeight: 52 } } }}
            />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField
              label="نام نماینده / ناظر پروژه"
              fullWidth
              value={checklist.projectRepName ?? ''}
              onChange={(e) => onChange({ ...checklist, projectRepName: e.target.value })}
              placeholder="مثال: مهندس رضایی"
              slotProps={{ input: { style: { minHeight: 52 } } }}
            />
            <TextField
              label="اسلامپ توافق‌شده با نماینده (میلی‌متر)"
              type="number"
              fullWidth
              value={checklist.requestedSlumpMm ?? ''}
              onChange={(e) =>
                onChange({
                  ...checklist,
                  requestedSlumpMm: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="مثال: ۱۲۰"
              slotProps={{ input: { style: { minHeight: 52 } } }}
            />
          </Stack>
        </Stack>

        {/* بندهای ۴ و ۵ و آمادگی کارگاه */}
        <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1.25 }}>
          ۳. تأییدیهٔ آمادگی و ابلاغ‌های پیش از تخلیه
        </Typography>
        <Stack spacing={1.25} sx={{ mb: 3 }}>
          {CHECKLIST_ITEMS.map((item) => {
            const checked = Boolean(checklist[item.key]);
            return (
              <Box
                key={item.key}
                onClick={() => toggleKey(item.key)}
                sx={{
                  p: 1.75,
                  borderRadius: '10px',
                  border: '1px solid',
                  borderColor: checked ? p.brand.border : p.border,
                  bgcolor: checked ? p.tones.brand.bg : p.surfaceSubtle,
                  cursor: 'pointer',
                  minHeight: 52,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <FormControlLabel
                  control={<Checkbox checked={checked} sx={{ '& .MuiSvgIcon-root': { fontSize: 26 } }} />}
                  label={
                    <Typography variant="body2" fontWeight={700} sx={{ color: p.textPrimary }}>
                      {item.label}
                    </Typography>
                  }
                  sx={{ m: 0, width: '100%', pointerEvents: 'none' }}
                />
              </Box>
            );
          })}
        </Stack>

        {!hideSaveButton && onSave && (
          <Button
            variant="contained"
            fullWidth
            disabled={saving}
            onClick={onSave}
            startIcon={<Iconify icon={allChecked ? 'ph:seal-check' : 'ph:disc-fill'} />}
            sx={{
              ...precisionPrimaryButtonSx(p),
              minHeight: 48,
              fontSize: 15,
            }}
          >
            {saving ? 'در حال ثبت...' : allChecked ? 'تأیید نهایی آمادگی و شروع بتن‌ریزی' : 'ثبت موقت چک‌لیست و اطلاعات'}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
