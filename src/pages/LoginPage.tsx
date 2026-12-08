import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CircularProgress from '@mui/material/CircularProgress';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import { useAuthContext } from '@/features/auth/AuthContext';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getApiBaseUrl, setApiBaseUrl } from '@/shared/api/client';
import { getApiErrorMessage } from '@/shared/api/parse-api-error';
import { getPrecisionPalette, precisionPrimaryButtonSx } from '@/shared/theme/precision-ui';

export function LoginPage() {
  const navigate = useNavigate();
  const { signIn } = useAuthContext();
  const { isDark, toggleDarkMode } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [serverUrl, setServerUrl] = useState(() => getApiBaseUrl());
  const [showServerConfig, setShowServerConfig] = useState(() => !getApiBaseUrl());
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error('نام کاربری و رمز عبور را وارد کنید');
      return;
    }

    setApiBaseUrl(serverUrl);
    setSubmitting(true);
    try {
      await signIn({ email: email.trim(), password });
      toast.success('ورود با موفقیت انجام شد');
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'ورود ناموفق بود؛ اطلاعات یا آدرس سرور را بررسی کنید'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      dir="rtl"
      sx={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        px: 2,
        py: 3,
        bgcolor: p.canvas,
      }}
    >
      <Card
        sx={{
          width: '100%',
          maxWidth: 420,
          p: { xs: 2.5, sm: 3.5 },
          borderRadius: '16px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <Stack spacing={2.5} component="form" onSubmit={handleSubmit}>
          <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
            <Stack direction="row" spacing={1.25} alignItems="center">
              <Box
                sx={{
                  width: 44,
                  height: 44,
                  borderRadius: '12px',
                  bgcolor: p.tones.brand.bg,
                  color: p.tones.brand.fg,
                  border: `1px solid ${p.tones.brand.border}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Iconify icon="ph:hard-hat-fill" width={24} />
              </Box>
              <Box>
                <Typography variant="h6" fontWeight={900} sx={{ color: p.textPrimary }}>
                  سنگ‌شکن | آزمایشگاه محل پروژه
                </Typography>
                <Typography variant="caption" sx={{ color: p.textSecondary }}>
                  اپلیکیشن همراه کارشناسان کنترل کیفیت کارگاه
                </Typography>
              </Box>
            </Stack>

            <IconButton size="small" onClick={toggleDarkMode} aria-label="تغییر تم">
              <Iconify icon={isDark ? 'ph:sun-fill' : 'ph:moon-fill'} width={20} />
            </IconButton>
          </Stack>

          <TextField
            label="نام کاربری یا ایمیل"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            fullWidth
            inputProps={{ dir: 'ltr' }}
          />

          <TextField
            label="رمز عبور"
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            fullWidth
            inputProps={{ dir: 'ltr' }}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    onClick={() => setShowPassword((prev) => !prev)}
                    edge="end"
                  >
                    <Iconify icon={showPassword ? 'ph:eye-slash' : 'ph:eye'} width={18} />
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />

          <Box>
            <Button
              type="button"
              size="small"
              variant="text"
              onClick={() => setShowServerConfig((prev) => !prev)}
              startIcon={<Iconify icon="ph:gear" width={16} />}
              sx={{ color: p.textSecondary, fontWeight: 700, px: 0 }}
            >
              {showServerConfig ? 'بستن تنظیمات سرور' : 'تنظیم آدرس سرور (API)'}
            </Button>
            <Collapse in={showServerConfig}>
              <TextField
                sx={{ mt: 1 }}
                size="small"
                fullWidth
                label="آدرس سرور مرکزی"
                placeholder="https://orbit.example.com"
                helperText="در حالت توسعه محلی با Vite Proxy می‌توان این فیلد را خالی گذاشت."
                value={serverUrl}
                onChange={(e) => setServerUrl(e.target.value)}
                inputProps={{ dir: 'ltr' }}
              />
            </Collapse>
          </Box>

          <Button
            type="submit"
            variant="contained"
            fullWidth
            disabled={submitting}
            sx={{ ...precisionPrimaryButtonSx(p), minHeight: 46, fontSize: 15 }}
          >
            {submitting ? <CircularProgress size={22} color="inherit" /> : 'ورود به پنل کارشناس'}
          </Button>

          {import.meta.env.DEV && (
            <Button
              type="button"
              variant="outlined"
              fullWidth
              onClick={() => {
                localStorage.setItem('jwt_access_token', 'dev-preview-token');
                localStorage.setItem(
                  'smartbeton_cached_user',
                  JSON.stringify({
                    id: 'dev-preview-user',
                    displayName: 'کارشناس آزمایشگاه (حالت پیش‌نمایش)',
                    role: 'PROJECT_SITE_EXPERT',
                  }),
                );
                window.location.hash = '#/';
                window.location.reload();
              }}
              sx={{ minHeight: 42, fontWeight: 700, borderRadius: '999px' }}
            >
              ورود پیش‌نمایش UI (بدون نیاز به سرور)
            </Button>
          )}
        </Stack>
      </Card>
    </Box>
  );
}
