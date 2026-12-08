'use client';

import React, { useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import { Iconify } from '@/components/ui/iconify';
import { useOptionalTenantTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import {
  getPrecisionPalette,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';

interface Props {
  open: boolean;
  onClose: () => void;
  onCapture: (dataUrl: string) => void;
  title?: string;
  projectInfo?: string;
}

export function WatermarkCameraModal({
  open,
  onClose,
  onCapture,
  title = 'ثبت عکس با مهر زمان و مکان',
  projectInfo = 'پروژه بتن‌ریزی',
}: Props) {
  const tenantTheme = useOptionalTenantTheme();
  const p = getPrecisionPalette(tenantTheme?.isDark ?? false);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const applyWatermark = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Resize large mobile camera images so offline localStorage & API payloads stay compact.
        const maxDim = 1400;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));

        // Draw resized image
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Watermark bar at bottom
        const barHeight = Math.max(64, Math.floor(canvas.height * 0.1));
        ctx.fillStyle = 'rgba(0, 0, 0, 0.65)';
        ctx.fillRect(0, canvas.height - barHeight, canvas.width, barHeight);

        // Watermark text
        const fontSize = Math.max(18, Math.floor(barHeight * 0.34));
        ctx.font = `bold ${fontSize}px sans-serif`;
        ctx.fillStyle = '#FFFFFF';
        ctx.direction = 'rtl';

        const nowPersian = new Intl.DateTimeFormat('fa-IR', {
          dateStyle: 'medium',
          timeStyle: 'medium',
        }).format(new Date());

        const text1 = `${projectInfo} | ثبت: ${nowPersian}`;
        const text2 = 'ORBIT LAB — نظارت کارگاهی آزمایشگاه بتن';

        ctx.fillText(text1, canvas.width - 20, canvas.height - barHeight + fontSize + 8);
        ctx.fillStyle = '#FFC107';
        ctx.font = `${Math.max(14, Math.floor(barHeight * 0.26))}px sans-serif`;
        ctx.fillText(text2, canvas.width - 20, canvas.height - 14);

        const watermarkedUrl = canvas.toDataURL('image/jpeg', 0.75);
        setPreview(watermarkedUrl);
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      applyWatermark(file);
    }
  };

  const handleClose = () => {
    setPreview(null);
    onClose();
  };

  const handleConfirm = () => {
    if (preview) {
      onCapture(preview);
      setPreview(null);
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      fullWidth
      maxWidth="xs"
      dir="rtl"
    >
      <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
        <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
      </Box>
      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: p.textPrimary }}>
        <span>{title}</span>
        <IconButton size="small" onClick={handleClose} aria-label="بستن">
          <Iconify icon="ph:x" width={18} />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ p: 2 }}>
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />

        {preview ? (
          <Stack spacing={1.5}>
            <Box sx={{ borderRadius: '12px', overflow: 'hidden', border: `1px solid ${p.border}` }}>
              <Box
                component="img"
                src={preview}
                alt="Watermarked preview"
                sx={{ width: '100%', maxHeight: 300, objectFit: 'contain', display: 'block' }}
              />
            </Box>
            <Stack direction="row" spacing={1}>
              <Button
                variant="outlined"
                size="small"
                fullWidth
                onClick={() => cameraInputRef.current?.click()}
                startIcon={<Iconify icon="ph:camera-fill" width={18} />}
                sx={{ ...precisionSecondaryButtonSx(p), minHeight: 42, borderRadius: '999px', fontWeight: 700 }}
              >
                دوربین مجدد
              </Button>
              <Button
                variant="outlined"
                size="small"
                fullWidth
                onClick={() => galleryInputRef.current?.click()}
                startIcon={<Iconify icon="ph:image-fill" width={18} />}
                sx={{ ...precisionSecondaryButtonSx(p), minHeight: 42, borderRadius: '999px', fontWeight: 700 }}
              >
                انتخاب از گالری
              </Button>
            </Stack>
          </Stack>
        ) : (
          <Stack spacing={1.5}>
            <Box
              onClick={() => cameraInputRef.current?.click()}
              sx={{
                border: `2px dashed ${p.tones.brand.border}`,
                borderRadius: '12px',
                p: 3,
                textAlign: 'center',
                cursor: 'pointer',
                bgcolor: p.surfaceSubtle,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1,
              }}
            >
              <Iconify icon="ph:camera-fill" width={48} sx={{ color: p.tones.brand.fg }} />
              <Typography variant="subtitle1" fontWeight={700} sx={{ color: p.textPrimary }}>
                گرفتن عکس با دوربین
              </Typography>
              <Typography variant="caption" sx={{ color: p.textSecondary }}>
                مهر خودکار تاریخ، ساعت و مشخصات پروژه درج می‌شود
              </Typography>
            </Box>
            <Button
              variant="outlined"
              fullWidth
              onClick={() => galleryInputRef.current?.click()}
              startIcon={<Iconify icon="ph:image-fill" width={20} />}
              sx={{ ...precisionSecondaryButtonSx(p), minHeight: 48, borderRadius: '999px', fontWeight: 700 }}
            >
              انتخاب عکس از گالری گوشی
            </Button>
          </Stack>
        )}
      </DialogContent>
      <DialogActions sx={{ p: 2, gap: 1, borderTop: `1px solid ${p.border}` }}>
        <Button onClick={handleClose} sx={{ ...precisionSecondaryButtonSx(p), minHeight: 44, px: 2.5, borderRadius: '999px', fontWeight: 700 }}>
          انصراف
        </Button>
        {preview && (
          <Button
            onClick={handleConfirm}
            variant="contained"
            sx={{ ...precisionPrimaryButtonSx(p), minHeight: 44, px: 2.5, borderRadius: '999px', fontWeight: 700 }}
            startIcon={<Iconify icon="ph:check-circle-fill" />}
          >
            تأیید و پیوست
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
