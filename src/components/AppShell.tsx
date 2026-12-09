import React, { useState } from 'react';
import { Link } from 'react-router-dom';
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
          position: 'relative',
          flexShrink: 0,
          zIndex: 1100,
          bgcolor: isDark ? 'rgba(16, 16, 16, 0.90)' : 'rgba(255, 255, 255, 0.92)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderBottom: `1px solid ${p.border}`,
          boxShadow: isDark
            ? '0 6px 24px rgba(0, 0, 0, 0.42)'
            : '0 4px 20px rgba(17, 19, 21, 0.05)',
          px: { xs: 1.5, sm: 2.5 },
          pt: 'calc(11px + env(safe-area-inset-top, 0px))',
          pb: 1.15,
          '&::before': {
            content: '""',
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '2px',
            background: isDark
              ? 'linear-gradient(90deg, transparent 5%, #6C8CFF 35%, #99FFE4 50%, #6C8CFF 65%, transparent 95%)'
              : 'linear-gradient(90deg, transparent 5%, #3B5BDB 35%, #6C8CFF 50%, #3B5BDB 65%, transparent 95%)',
          },
        }}
      >
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={1}>
          {/* Chamfered ORBIT Brand Identity */}
          <Stack direction="row" alignItems="center" spacing={1.25} sx={{ minWidth: 0 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: '13px',
                borderTopLeftRadius: '5px',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                bgcolor: isDark ? '#181818' : p.surfaceSubtle,
                border: `1.5px solid ${p.tones.brand.border}`,
                boxShadow: isDark
                  ? '0 2px 10px rgba(140, 168, 255, 0.10)'
                  : '0 2px 10px rgba(59, 91, 219, 0.10)',
              }}
            >
              <Box
                component="img"
                src={isDark ? '/ORBIT LOGO/orbit-symbol-dark.svg' : '/ORBIT LOGO/orbit-symbol-light.svg'}
                alt="ORBIT LAB"
                sx={{ width: 23, height: 23, display: 'block' }}
              />
            </Box>

            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" alignItems="center" spacing={0.65}>
                <Typography
                  variant="subtitle2"
                  fontWeight={900}
                  noWrap
                  sx={{ color: p.textPrimary, fontSize: 15, letterSpacing: '0.04em', lineHeight: 1 }}
                >
                  <bdi dir="ltr">ORBIT</bdi>
                </Typography>
                <Box
                  component="span"
                  sx={{
                    px: 0.7,
                    py: 0.2,
                    borderRadius: '6px',
                    borderTopLeftRadius: '2px',
                    bgcolor: p.brand.solid,
                    color: p.brand.onSolid,
                    fontSize: 9.5,
                    fontWeight: 900,
                    letterSpacing: '0.06em',
                    lineHeight: 1.1,
                  }}
                >
                  <bdi dir="ltr">LAB</bdi>
                </Box>
              </Stack>

              <Stack direction="row" alignItems="center" spacing={0.6} sx={{ mt: 0.35 }}>
                <Box
                  sx={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    bgcolor: p.tones.success.dot,
                    boxShadow: `0 0 0 2.5px ${p.tones.success.bg}`,
                    flexShrink: 0,
                  }}
                />
                <Typography
                  variant="caption"
                  noWrap
                  sx={{ color: p.textSecondary, lineHeight: 1.1, fontSize: 11, fontWeight: 600 }}
                >
                  {userName}
                </Typography>
              </Stack>
            </Box>
          </Stack>

          {/* Cohesive Segmented Control Capsule */}
          <Stack
            direction="row"
            alignItems="center"
            spacing={0.35}
            sx={{
              p: '3px',
              borderRadius: '14px',
              bgcolor: p.surfaceSubtle,
              border: `1px solid ${p.border}`,
              flexShrink: 0,
            }}
          >
            <Tooltip title="کارتابل و مکاتبات">
              <IconButton
                component={Link}
                to="/workspace"
                size="small"
                aria-label="کارتابل و مکاتبات"
                sx={{
                  width: 34,
                  height: 34,
                  borderRadius: '10px',
                  color: p.textPrimary,
                  transition: 'transform 140ms ease, background-color 140ms ease',
                  '&:hover': { bgcolor: p.surfaceHover },
                  '&:active': { transform: 'scale(0.92)' },
                }}
              >
                <Iconify icon="ph:bell-fill" width={17} />
              </IconButton>
            </Tooltip>

            <Tooltip title="تنظیمات سرور">
              <IconButton
                size="small"
                onClick={() => {
                  setServerUrl(getApiBaseUrl());
                  setSettingsOpen(true);
                }}
                aria-label="تنظیمات سرور"
                sx={{
                  width: 34,
                  height: 34,
                  borderRadius: '10px',
                  color: p.textPrimary,
                  transition: 'transform 140ms ease, background-color 140ms ease',
                  '&:hover': { bgcolor: p.surfaceHover },
                  '&:active': { transform: 'scale(0.92)' },
                }}
              >
                <Iconify icon="ph:gear" width={17} />
              </IconButton>
            </Tooltip>

            <Tooltip title={isDark ? 'تم روشن' : 'تم تاریک'}>
              <IconButton
                size="small"
                onClick={toggleDarkMode}
                aria-label="تغییر تم"
                sx={{
                  width: 34,
                  height: 34,
                  borderRadius: '10px',
                  bgcolor: p.tones.brand.bg,
                  color: p.tones.brand.fg,
                  border: `1px solid ${p.tones.brand.border}`,
                  transition: 'transform 140ms ease, background-color 140ms ease',
                  '&:active': { transform: 'scale(0.92)' },
                }}
              >
                <Iconify icon={isDark ? 'ph:sun-fill' : 'ph:moon-fill'} width={17} />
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
        <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
          <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
        </Box>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>تنظیمات اتصال به سرور</span>
          <IconButton size="small" onClick={() => setSettingsOpen(false)} aria-label="بستن">
            <Iconify icon="ph:x" width={18} />
          </IconButton>
        </DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            size="small"
            margin="dense"
            label="آدرس سرور مرکزی (API)"
            placeholder="https://orbit.example.com"
            fullWidth
            value={serverUrl}
            onChange={(e) => setServerUrl(e.target.value)}
            inputProps={{ dir: 'ltr' }}
          />
        </DialogContent>
        <DialogActions sx={{ justifyContent: 'space-between' }}>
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
          <Stack direction="row" spacing={1}>
            <Button onClick={() => setSettingsOpen(false)}>انصراف</Button>
            <Button variant="contained" onClick={handleSaveServerUrl}>
              ذخیره
            </Button>
          </Stack>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
