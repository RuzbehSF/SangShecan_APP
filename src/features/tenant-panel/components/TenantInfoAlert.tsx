'use client';

import Alert, { type AlertProps } from '@mui/material/Alert';
import Box from '@mui/material/Box';
import { Iconify } from '@/components/ui/iconify';
import { useOptionalTenantTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getPrecisionPalette } from '@/shared/theme/precision-ui';

const SEVERITY_CONFIG = {
  info: { tone: 'live' as const, icon: 'ph:info' },
  warning: { tone: 'warning' as const, icon: 'ph:warning' },
  error: { tone: 'danger' as const, icon: 'ph:x-circle' },
  success: { tone: 'success' as const, icon: 'ph:check-circle' },
};

/** Precision inline banner (با حفظ سازگاری کامل با AlertProps در مسیرهای Legacy) */
export function TenantInfoAlert({
  children,
  sx,
  severity = 'info',
  action,
  icon,
  ...rest
}: AlertProps) {
  const tenantTheme = useOptionalTenantTheme();

  if (tenantTheme?.isPrecisionTheme === false) {
    return (
      <Alert
        severity={severity}
        action={action}
        icon={icon}
        sx={{
          borderRadius: 2,
          ...sx,
        }}
        {...rest}
      >
        {children}
      </Alert>
    );
  }

  const p = getPrecisionPalette(tenantTheme?.isDark ?? false);
  const cfg = SEVERITY_CONFIG[severity] ?? SEVERITY_CONFIG.info;
  const tonePalette = p.tones[cfg.tone];

  return (
    <Box
      role="alert"
      sx={[
        {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.5,
          px: 2,
          py: 1.35,
          borderRadius: '10px',
          bgcolor: tonePalette.bg,
          border: '1px solid',
          borderColor: tonePalette.border,
          color: tonePalette.fg,
          fontSize: '0.875rem',
          fontWeight: 500,
          lineHeight: 1.6,
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0, flex: 1 }}>
        {icon !== false && (
          <Box sx={{ display: 'inline-flex', flexShrink: 0, color: tonePalette.fg }}>
            {icon || <Iconify icon={cfg.icon} width={20} />}
          </Box>
        )}
        <Box sx={{ minWidth: 0, flex: 1 }}>{children}</Box>
      </Box>
      {action ? <Box sx={{ flexShrink: 0 }}>{action}</Box> : null}
    </Box>
  );
}
