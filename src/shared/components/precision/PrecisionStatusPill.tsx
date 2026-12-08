'use client';

import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { keyframes } from '@mui/system';
import {
  getPrecisionPalette,
  statusTone,
  type PrecisionTone,
  type StatusToneKey,
} from '@/shared/theme/precision-ui';

export type { PrecisionTone, StatusToneKey };

const livePulse = keyframes`
  0%, 100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.45;
    transform: scale(0.85);
  }
`;

export interface PrecisionStatusPillProps {
  label: string;
  tone?: PrecisionTone;
  status?: StatusToneKey;
  variant?: 'auto' | 'filled' | 'dot';
  dense?: boolean;
  isDark: boolean;
  hideDot?: boolean;
}

export function PrecisionStatusPill({
  label,
  tone,
  status,
  variant = 'auto',
  dense = false,
  isDark,
  hideDot = false,
}: PrecisionStatusPillProps) {
  const p = getPrecisionPalette(isDark);
  const resolvedTone: PrecisionTone =
    (status ? statusTone[status] : undefined) ?? tone ?? 'neutral';
  const t = p.tones[resolvedTone];

  const isDotMode =
    variant === 'dot' ||
    (variant === 'auto' &&
      dense &&
      (resolvedTone === 'success' || resolvedTone === 'neutral'));

  const isLive = resolvedTone === 'live' && !hideDot;

  if (isDotMode) {
    return (
      <Box
        component="span"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.75,
          lineHeight: 1.2,
          whiteSpace: 'nowrap',
          flexShrink: 0,
        }}
      >
        {!hideDot && (
          <Box
            component="span"
            sx={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              bgcolor: t.dot,
              flexShrink: 0,
            }}
          />
        )}
        <Typography
          component="span"
          sx={{
            fontSize: 12,
            fontWeight: 600,
            color: resolvedTone === 'neutral' ? p.textSecondary : p.textPrimary,
            lineHeight: 1.2,
          }}
        >
          {label}
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1,
        py: 0.35,
        borderRadius: '6px',
        bgcolor: t.bg,
        border: `1px solid ${t.border}`,
        color: t.fg,
        lineHeight: 1.2,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      {!hideDot && (
        <Box
          component="span"
          sx={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            bgcolor: t.dot,
            flexShrink: 0,
            ...(isLive && {
              animation: `${livePulse} 1.8s ease-in-out infinite`,
              '@media (prefers-reduced-motion: reduce)': {
                animation: 'none',
              },
            }),
          }}
        />
      )}
      <Typography
        component="span"
        sx={{
          fontSize: 11.5,
          fontWeight: 700,
          color: 'inherit',
          lineHeight: 1.2,
        }}
      >
        {label}
      </Typography>
    </Box>
  );
}
