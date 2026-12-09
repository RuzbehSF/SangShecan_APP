import React from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { Iconify } from '@/components/ui/iconify';
import { TenantInfoAlert } from '@/features/tenant-panel/components/TenantInfoAlert';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { getPrecisionPalette } from '@/shared/theme/precision-ui';
import {
  OCR_CATEGORY_CATALOG,
  OCR_CATEGORY_GROUPS,
  type OcrCategoryGroup,
} from '../categoryCatalog';
import type { OcrDocumentType } from '../types';

interface Props {
  open: boolean;
  hasActiveOrder: boolean;
  onClose: () => void;
  onSelectCategory: (docType: OcrDocumentType) => void;
}

const GROUP_ORDER: OcrCategoryGroup[] = ['orders', 'site', 'lab'];

export function CategorySelectDialog({
  open,
  hasActiveOrder,
  onClose,
  onSelectCategory,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" dir="rtl" scroll="paper">
      <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
        <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
      </Box>

      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
          <Box
            sx={{
              width: 32,
              height: 32,
              borderRadius: '10px',
              bgcolor: p.tones.brand.bg,
              color: p.tones.brand.fg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Iconify icon="ph:camera-plus" width={18} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={800} noWrap sx={{ color: p.textPrimary }}>
              اسکن هوشمند برگه
            </Typography>
            <Typography variant="caption" noWrap sx={{ color: p.textSecondary, display: 'block', fontSize: 12 }}>
              نوع برگه را انتخاب کنید تا با هوش مصنوعی استخراج شود
            </Typography>
          </Box>
        </Stack>
        <IconButton size="small" onClick={onClose} aria-label="بستن">
          <Iconify icon="ph:x" width={18} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor: p.border }}>
        <Stack spacing={2.25}>
          {!hasActiveOrder && (
            <TenantInfoAlert severity="info">
              برای اسکن برگه‌های «عملیات کارگاه»، ابتدا یک سفارش انتخاب کنید یا برگه سفارش را اسکن کنید.
            </TenantInfoAlert>
          )}

          {GROUP_ORDER.map((groupKey) => {
            const groupMeta = OCR_CATEGORY_GROUPS[groupKey];
            const items = OCR_CATEGORY_CATALOG.filter((item) => item.group === groupKey);

            return (
              <Stack key={groupKey} spacing={1}>
                <Box>
                  <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
                    {groupMeta.titleFa}
                  </Typography>
                  <Typography variant="caption" sx={{ color: p.textSecondary, fontSize: 12 }}>
                    {groupMeta.subtitleFa}
                  </Typography>
                </Box>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                    gap: 1,
                  }}
                >
                  {items.map((item) => {
                    const disabled = item.requiresActiveOrder && !hasActiveOrder;
                    return (
                      <ButtonBase
                        key={item.docType}
                        disabled={disabled}
                        onClick={() => {
                          onClose();
                          onSelectCategory(item.docType);
                        }}
                        sx={{
                          p: 1.3,
                          borderRadius: '14px',
                          border: `1px solid ${p.border}`,
                          bgcolor: p.surfaceSubtle,
                          textAlign: 'start',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'stretch',
                          justifyContent: 'space-between',
                          gap: 0.75,
                          opacity: disabled ? 0.5 : 1,
                          transition: 'border-color 150ms ease, transform 120ms ease',
                          '&:hover': disabled ? undefined : { borderColor: p.tones.brand.fg },
                          '&:active': disabled ? undefined : { transform: 'scale(0.98)' },
                        }}
                      >
                        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                          <Box
                            sx={{
                              width: 32,
                              height: 32,
                              borderRadius: '9px',
                              bgcolor: p.tones.brand.bg,
                              color: p.tones.brand.fg,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <Iconify icon={item.icon} width={17} />
                          </Box>
                          {disabled && (
                            <PrecisionStatusPill label="نیازمند سفارش" tone="warning" isDark={isDark} hideDot dense />
                          )}
                        </Stack>
                        <Box>
                          <Typography variant="body2" fontWeight={800} sx={{ color: p.textPrimary, mb: 0.2 }}>
                            {item.titleFa}
                          </Typography>
                          <Typography variant="caption" sx={{ color: p.textSecondary, display: 'block', fontSize: 12, lineHeight: 1.4 }}>
                            {item.subtitleFa}
                          </Typography>
                        </Box>
                      </ButtonBase>
                    );
                  })}
                </Box>
              </Stack>
            );
          })}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
