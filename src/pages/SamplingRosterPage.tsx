import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { Iconify } from '@/components/ui/iconify';
import { siteReportsApi } from '@/features/site-reports/api/siteReportsApi';
import { SiteSample } from '@/features/site-reports/types';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { displayDateTime } from '@/features/orders/utils/display';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import { notifyApiError } from '@/shared/api/parse-api-error';
import { getPrecisionPalette, precisionSecondaryButtonSx } from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';

export function SamplingRosterPage() {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [samples, setSamples] = useState<SiteSample[]>([]);
  const [loading, setLoading] = useState(true);

  const loadSamples = useCallback(async () => {
    setLoading(true);
    try {
      const data = await siteReportsApi.listSamples();
      setSamples(data);
    } catch (err) {
      notifyApiError(err, 'خطا در دریافت لیست نمونه‌ها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSamples();
  }, [loadSamples]);

  return (
    <Box
      dir="rtl"
      sx={{
        maxWidth: 920,
        mx: 'auto',
        px: { xs: 1.5, sm: 2.5 },
        pt: 2,
        pb: 'calc(24px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Button
            component={Link}
            to="/"
            size="small"
            variant="outlined"
            startIcon={<Iconify icon="ph:arrow-right" width={16} />}
            sx={precisionSecondaryButtonSx(p)}
          >
            بازگشت
          </Button>
          <Typography variant="h6" fontWeight={800} sx={{ color: p.textPrimary }}>
            نمونه‌برداری‌های من
          </Typography>
        </Stack>

        <Button
          size="small"
          variant="outlined"
          onClick={() => void loadSamples()}
          startIcon={<Iconify icon="ph:arrows-clockwise" width={16} />}
          sx={precisionSecondaryButtonSx(p)}
        >
          به‌روزرسانی
        </Button>
      </Stack>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
          <CircularProgress />
        </Box>
      ) : samples.length === 0 ? (
        <Card sx={{ p: 3, textAlign: 'center', bgcolor: p.surface, border: `1px solid ${p.border}`, boxShadow: 'none' }}>
          <Typography variant="body2" sx={{ color: p.textSecondary }}>
            هنوز نمونه‌ای در کارگاه ثبت نشده است.
          </Typography>
        </Card>
      ) : (
        <Stack spacing={1.5}>
          {samples.map((sample, idx) => (
            <Card
              key={sample.id || sample.clientId || idx}
              sx={{
                p: 2,
                borderRadius: '12px',
                bgcolor: p.surface,
                border: `1px solid ${p.border}`,
                boxShadow: 'none',
              }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
                  کد نمونه: <bdi dir="ltr">{toPersianNumber(sample.sampleCode || '—')}</bdi>
                </Typography>
                <PrecisionStatusPill
                  label={sample.isOfflineUnsent ? 'در صف آفلاین' : 'ثبت‌شده'}
                  tone={sample.isOfflineUnsent ? 'warning' : 'success'}
                  isDark={isDark}
                  dense
                />
              </Stack>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 0.75 }}>
                <PrecisionStatusPill
                  label={`${toPersianNumber(sample.cubeCount)} قالب`}
                  tone="neutral"
                  isDark={isDark}
                  dense
                  hideDot
                />
                {sample.plateNumber && (
                  <PrecisionStatusPill
                    label={`پلاک: ${toPersianNumber(sample.plateNumber)}`}
                    tone="brand"
                    isDark={isDark}
                    dense
                    hideDot
                  />
                )}
                {sample.ambientTempC != null && (
                  <PrecisionStatusPill
                    label={`دمای محیط: ${toPersianNumber(sample.ambientTempC)} °C`}
                    tone="neutral"
                    isDark={isDark}
                    dense
                    hideDot
                  />
                )}
                {sample.locationName && (
                  <PrecisionStatusPill
                    label={sample.locationName}
                    tone="neutral"
                    isDark={isDark}
                    dense
                    hideDot
                  />
                )}
              </Stack>
              {sample.sampledAt && (
                <Typography variant="caption" sx={{ color: p.textMuted }}>
                  {displayDateTime(sample.sampledAt)}
                </Typography>
              )}
            </Card>
          ))}
        </Stack>
      )}
    </Box>
  );
}
