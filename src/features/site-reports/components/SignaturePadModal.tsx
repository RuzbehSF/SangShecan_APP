import React, { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';

import { Iconify } from '@/components/ui/iconify';
import { useAuthContext } from '@/features/auth/AuthContext';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getPrecisionPalette, precisionPrimaryButtonSx, precisionSecondaryButtonSx } from '@/shared/theme/precision-ui';
import type { DigitalSignatureRecord } from '../types';

interface Props {
  open: boolean;
  title?: string;
  stageLabel?: string;
  defaultSignerName?: string;
  saving?: boolean;
  onClose: () => void;
  onConfirm: (signature: DigitalSignatureRecord) => void | Promise<void>;
}

export function SignaturePadModal({
  open,
  title = 'امضای دیجیتال تأیید کارشناس',
  stageLabel,
  defaultSignerName,
  saving = false,
  onClose,
  onConfirm,
}: Props) {
  const { user } = useAuthContext();
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const resolvedDefaultSigner =
    defaultSignerName ||
    user?.displayName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
    'کارشناس کنترل کیفیت';

  const [signerName, setSignerName] = useState(resolvedDefaultSigner);
  const [hasStroke, setHasStroke] = useState(false);

  useEffect(() => {
    if (open) {
      setSignerName(resolvedDefaultSigner);
      setHasStroke(false);
    }
  }, [open, resolvedDefaultSigner]);

  const initCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, rect.width, rect.height);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  };

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(initCanvas, 60);
    return () => clearTimeout(timer);
  }, [open]);

  const getLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width === 0) initCanvas();
    canvas.setPointerCapture(e.pointerId);
    const pt = getLocalPoint(e);
    drawingRef.current = true;
    lastPointRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
      ctx.fillStyle = '#0F172A';
      ctx.fill();
    }
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPointRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const pt = getLocalPoint(e);
    const midX = (lastPointRef.current.x + pt.x) / 2;
    const midY = (lastPointRef.current.y + pt.y) / 2;
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.quadraticCurveTo(lastPointRef.current.x, lastPointRef.current.y, midX, midY);
    ctx.lineTo(pt.x, pt.y);
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    e.stopPropagation();
    drawingRef.current = false;
    lastPointRef.current = null;
  };

  const handleClear = () => {
    setHasStroke(false);
    initCanvas();
  };

  const handleSaveSignature = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    const dataUrl = canvas.toDataURL('image/png');
    await onConfirm({
      signerName: signerName.trim() || resolvedDefaultSigner,
      dataUrl,
      signedAt: new Date().toISOString(),
      stageLabel: stageLabel ?? null,
    });
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" dir="rtl">
      <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
        <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
      </Box>

      <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
        <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
          <Iconify icon="ph:pencil-simple-fill" width={18} sx={{ color: p.tones.brand.fg, flexShrink: 0 }} />
          <Typography variant="subtitle2" fontWeight={800} noWrap>
            {title}
          </Typography>
        </Stack>
        <IconButton size="small" onClick={onClose} aria-label="بستن">
          <Iconify icon="ph:x" width={18} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ borderColor: p.border }}>
        <Stack spacing={1.25} sx={{ pt: 0.25 }}>
          <TextField
            size="small"
            label="نام امضاکننده"
            value={signerName}
            onChange={(e) => setSignerName(e.target.value)}
            fullWidth
          />

          <Box
            sx={{
              position: 'relative',
              borderRadius: '14px',
              border: `1.5px dashed ${hasStroke ? p.tones.brand.fg : p.borderStrong}`,
              bgcolor: '#FFFFFF',
              overflow: 'hidden',
              height: 190,
            }}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{
                width: '100%',
                height: '100%',
                display: 'block',
                touchAction: 'none',
                cursor: 'crosshair',
              }}
            />

            {!hasStroke && (
              <Typography
                variant="caption"
                sx={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#94A3B8',
                  pointerEvents: 'none',
                  fontWeight: 700,
                }}
              >
                امضای خود را با کشیدن انگشت اینجا ثبت کنید
              </Typography>
            )}

            <Box
              sx={{
                position: 'absolute',
                left: 20,
                right: 20,
                bottom: 28,
                borderBottom: '1px dashed #CBD5E1',
                pointerEvents: 'none',
              }}
            />
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ gap: 1 }}>
        <Button
          onClick={handleClear}
          disabled={!hasStroke || saving}
          sx={{ ...precisionSecondaryButtonSx(p), minHeight: 40, px: 1.5 }}
        >
          پاک‌کردن
        </Button>
        <Button
          variant="contained"
          disabled={!hasStroke || saving}
          onClick={() => void handleSaveSignature()}
          startIcon={<Iconify icon="ph:seal-check-fill" width={17} />}
          sx={{ ...precisionPrimaryButtonSx(p), flex: 1, minHeight: 42 }}
        >
          {saving ? 'در حال ثبت...' : 'تأیید و ثبت امضا'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
