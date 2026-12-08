import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import { useAuthContext } from '@/features/auth/AuthContext';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getApiBaseUrl, setApiBaseUrl } from '@/shared/api/client';
import { demoDb } from '@/shared/db/demoDb';
import { getPrecisionPalette } from '@/shared/theme/precision-ui';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuthContext();
  const { isDark, toggleDarkMode } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [serverUrl, setServerUrl] = useState(() => getApiBaseUrl());

  const userName =
    user?.displayName ||
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
    user?.email ||
    'کارشناس کارگاه';

  const handleSaveServerUrl = () => {
    setApiBaseUrl(serverUrl);
    setSettingsOpen(false);
    toast.success('آدرس سرور ذخیره شد');
  };

  return (
    <Box
      dir="rtl"
      sx={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        bgcolor: p.canvas,
        color: p.textPrimary,
      }}
    >
      <Box
        component="header"
        sx={{
          flexShrink: 0,
          zIndex: 1100,
          bgcolor: p.surface,
          borderBottom: `1px solid ${p.border}`,
          px: { xs: 1.5, sm: 2.5 },
          pt: 'calc(8px + env(safe-area-inset-top, 0px))',
          pb: 1,
        }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          <Stack direction="row" alignItems="center" spacing={1} sx={{ minWidth: 0 }}>
            <Box
              sx={{
                width: 32,
                height: 32,
                borderRadius: '8px',
                bgcolor: p.tones.brand.bg,
                color: p.tones.brand.fg,
                border: `1px solid ${p.tones.brand.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Iconify icon="ph:hard-hat-fill" width={18} />
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle2" fontWeight={800} noWrap sx={{ color: p.textPrimary }}>
                سنگ‌شکن
              </Typography>
              <Typography variant="caption" noWrap sx={{ color: p.textSecondary, display: 'block', lineHeight: 1.1 }}>
                {userName}
              </Typography>
            </Box>
          </Stack>

          <Stack direction="row" alignItems="center" spacing={0.5}>
            <Tooltip title="تنظیمات سرور">
              <IconButton
                size="small"
                onClick={() => {
                  setServerUrl(getApiBaseUrl());
                  setSettingsOpen(true);
                }}
                aria-label="تنظیمات سرور"
              >
                <Iconify icon="ph:gear" width={19} />
              </IconButton>
            </Tooltip>

            <Tooltip title={isDark ? 'تم روشن' : 'تم تاریک'}>
              <IconButton size="small" onClick={toggleDarkMode} aria-label="تغییر تم">
                <Iconify icon={isDark ? 'ph:sun-fill' : 'ph:moon-fill'} width={19} />
              </IconButton>
            </Tooltip>
          </Stack>
        </Stack>
      </Box>

      <Box
        component="main"
        id="app-scroll-container"
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          touchAction: 'pan-y',
          overscrollBehaviorY: 'contain',
        }}
      >
        {children}
      </Box>

      <Box id="app-bottom-nav-slot" sx={{ flexShrink: 0, zIndex: 1200 }} />

      <Dialog open={settingsOpen} onClose={() => setSettingsOpen(false)} fullWidth maxWidth="xs" dir="rtl">
        <DialogTitle sx={{ fontWeight: 800 }}>تنظیمات اتصال به سرور</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="آدرس سرور مرکزی (API)"
            placeholder="https://orbit.example.com"
            fullWidth
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            inputProps={{ dir: 'ltr' }}
          />
        </DialogContent>
        <DialogActions sx={{ justifyContent: 'space-between', px: 3, pb: 2 }}>
          <Button
            color="error"
            size="small"
            onClick={async () => {
              await demoDb.reset();
              setSettingsOpen(false);
              toast.success('دیتابیس محلی پاک‌سازی شد');
              window.location.reload();
            }}
          >
            پاک‌سازی دیتابیس محلی
          </Button>
          <Box>
            <Button onClick={() => setSettingsOpen(false)}>انصراف</Button>
            <Button variant="contained" onClick={handleSaveServerUrl}>
              ذخیره
            </Button>
          </Box>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
