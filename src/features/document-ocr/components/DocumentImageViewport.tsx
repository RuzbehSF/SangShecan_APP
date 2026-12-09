import React, { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { Iconify } from '@/components/ui/iconify';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import { getPrecisionPalette } from '@/shared/theme/precision-ui';

interface Props {
  imageDataUrl: string;
  alt?: string;
}

const ZOOM_PRESETS = [1, 1.5, 2, 3] as const;

export function DocumentImageViewport({ imageDataUrl, alt = 'پیش‌نمایش برگه اسکن‌شده' }: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [expandedMobile, setExpandedMobile] = useState(false);

  // Stop touch events natively so panning inside the image never triggers
  // the parent mobile swipe-down dialog dismiss listener in App.tsx.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const stopTouch = (e: TouchEvent) => {
      e.stopPropagation();
    };
    el.addEventListener('touchstart', stopTouch, { passive: true });
    el.addEventListener('touchmove', stopTouch, { passive: true });
    el.addEventListener('touchend', stopTouch, { passive: true });
    return () => {
      el.removeEventListener('touchstart', stopTouch);
      el.removeEventListener('touchmove', stopTouch);
      el.removeEventListener('touchend', stopTouch);
    };
  }, []);

  const handleSetZoom = (nextZoom: number) => {
    const clamped = Math.min(3, Math.max(1, Number(nextZoom.toFixed(2))));
    setZoom(clamped);
    if (clamped === 1) {
      setPan({ x: 0, y: 0 });
    }
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (zoom <= 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setPan({
      x: dragRef.current.panX + dx,
      y: dragRef.current.panY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    dragRef.current = null;
  };

  return (
    <Box
      sx={{
        borderRadius: '14px',
        border: `1px solid ${p.border}`,
        bgcolor: p.surfaceSubtle,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Toolbar */}
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{
          px: 1,
          py: 0.65,
          borderBottom: `1px solid ${p.border}`,
          bgcolor: p.surface,
          gap: 0.5,
          flexWrap: 'wrap',
        }}
      >
        <Stack direction="row" spacing={0.5} alignItems="center">
          <IconButton
            size="small"
            onClick={() => handleSetZoom(zoom - 0.5)}
            disabled={zoom <= 1}
            aria-label="کوچک‌نمایی"
          >
            <Iconify icon="ph:magnifying-glass-minus" width={16} />
          </IconButton>

          {ZOOM_PRESETS.map((preset) => {
            const active = Math.abs(zoom - preset) < 0.05;
            return (
              <ButtonBase
                key={preset}
                onClick={() => handleSetZoom(preset)}
                sx={{
                  px: 0.85,
                  py: 0.35,
                  borderRadius: '7px',
                  fontSize: 12.5,
                  fontWeight: active ? 800 : 600,
                  bgcolor: active ? p.tones.brand.bg : 'transparent',
                  color: active ? p.tones.brand.fg : p.textSecondary,
                  border: `1px solid ${active ? p.tones.brand.border : p.border}`,
                }}
              >
                {toPersianNumber(preset)}×
              </ButtonBase>
            );
          })}

          <IconButton
            size="small"
            onClick={() => handleSetZoom(zoom + 0.5)}
            disabled={zoom >= 3}
            aria-label="بزرگ‌نمایی"
          >
            <Iconify icon="ph:magnifying-glass-plus" width={16} />
          </IconButton>
        </Stack>

        <Stack direction="row" spacing={0.5} alignItems="center">
          <IconButton size="small" onClick={handleReset} aria-label="بازنشانی نما">
            <Iconify icon="ph:arrow-counter-clockwise" width={16} />
          </IconButton>
          <IconButton
            size="small"
            onClick={() => setExpandedMobile((prev) => !prev)}
            sx={{ display: { xs: 'inline-flex', md: 'none' } }}
            aria-label="تغییر ارتفاع تصویر"
          >
            <Iconify
              icon={expandedMobile ? 'ph:arrows-in-simple' : 'ph:arrows-out-simple'}
              width={16}
            />
          </IconButton>
        </Stack>
      </Stack>

      {/* Pan/Zoom Viewport */}
      <Box
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        sx={{
          position: 'relative',
          width: '100%',
          height: { xs: expandedMobile ? 340 : 210, md: 520 },
          overflow: 'hidden',
          touchAction: 'none',
          cursor: zoom > 1 ? 'grab' : 'default',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: isDark ? '#0B0E14' : '#E2E8F0',
          userSelect: 'none',
        }}
      >
        <Box
          component="img"
          src={imageDataUrl}
          alt={alt}
          draggable={false}
          sx={{
            maxWidth: '100%',
            maxHeight: '100%',
            objectFit: 'contain',
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'center center',
            transition: dragRef.current ? 'none' : 'transform 140ms ease-out',
            pointerEvents: 'none',
          }}
        />
        {zoom > 1 && (
          <Typography
            variant="caption"
            sx={{
              position: 'absolute',
              bottom: 6,
              left: 8,
              px: 0.85,
              py: 0.25,
              borderRadius: '6px',
              bgcolor: 'rgba(15, 23, 42, 0.72)',
              color: '#FFFFFF',
              fontSize: 12,
              pointerEvents: 'none',
            }}
          >
            برای جابجایی تصویر بکشید
          </Typography>
        )}
      </Box>
    </Box>
  );
}
