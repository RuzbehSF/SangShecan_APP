import React, { useEffect, useMemo } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import rtlPlugin from '@mui/stylis-plugin-rtl';
import { prefixer } from 'stylis';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import CssBaseline from '@mui/material/CssBaseline';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { faIR } from '@mui/x-date-pickers/locales';
import { Toaster } from 'sonner';

import { PersianDateFnsJalaliAdapter } from '@/components/ui/locales/persian-date-adapter';
import { AppShell } from '@/components/AppShell';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AuthProvider, useAuthContext } from '@/features/auth/AuthContext';
import { SiteExpertPanelMobileView } from '@/features/site-reports/views/SiteExpertPanelMobileView';
import { TenantThemeProvider, useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { SamplingRosterPage } from '@/pages/SamplingRosterPage';
import { WorkspacePage } from '@/pages/WorkspacePage';
import { getPrecisionPalette } from '@/shared/theme/precision-ui';

const rtlCache = createCache({
  key: 'muirtl',
  stylisPlugins: [prefixer, rtlPlugin],
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { loading } = useAuthContext();

  if (loading) {
    return (
      <Box sx={{ minHeight: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    );
  }

  return <AppShell>{children}</AppShell>;
}

function ThemedApp() {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  useEffect(() => {
    let activePaper: HTMLElement | null = null;
    let startY = 0;
    let currentDelta = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth > 600 || e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.tagName === 'CANVAS') return;
      const paper = target?.closest('.MuiDialog-paper') as HTMLElement | null;
      if (!paper) return;
      const content = paper.querySelector('.MuiDialogContent-root') as HTMLElement | null;
      if (content && content.scrollTop > 2 && content.contains(target)) return;
      activePaper = paper;
      startY = e.touches[0].clientY;
      currentDelta = 0;
      activePaper.style.transition = 'none';
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!activePaper || e.touches.length !== 1) return;
      const delta = e.touches[0].clientY - startY;
      if (delta > 0) {
        currentDelta = delta;
        activePaper.style.transform = `translateY(${delta}px)`;
      } else {
        currentDelta = 0;
        activePaper.style.transform = '';
      }
    };

    const onTouchEnd = () => {
      if (!activePaper) return;
      const paper = activePaper;
      activePaper = null;
      paper.style.transition = 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
      if (currentDelta > 90) {
        paper.style.transform = 'translateY(100%)';
        setTimeout(() => {
          paper.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          paper.style.transform = '';
          paper.style.transition = '';
        }, 160);
      } else {
        paper.style.transform = '';
      }
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchmove', onTouchMove, { passive: true });
    document.addEventListener('touchend', onTouchEnd);
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchmove', onTouchMove);
      document.removeEventListener('touchend', onTouchEnd);
    };
  }, []);

  const theme = useMemo(
    () =>
      createTheme(
        {
          direction: 'rtl',
          palette: {
            mode: isDark ? 'dark' : 'light',
            primary: {
              main: p.tones.brand.fg,
            },
            background: {
              default: p.canvas,
              paper: p.surface,
            },
            text: {
              primary: p.textPrimary,
              secondary: p.textSecondary,
            },
          },
          typography: {
            fontFamily: `'Vazirmatn', system-ui, -apple-system, sans-serif`,
          },
          shape: {
            borderRadius: 12,
          },
          components: {
            MuiButton: {
              styleOverrides: {
                root: {
                  borderRadius: 12,
                  fontWeight: 700,
                  textTransform: 'none',
                },
              },
            },
            MuiOutlinedInput: {
              styleOverrides: {
                root: {
                  borderRadius: 12,
                },
              },
            },
            MuiCard: {
              styleOverrides: {
                root: {
                  borderRadius: 16,
                },
              },
            },
            MuiBackdrop: {
              styleOverrides: {
                root: {
                  backgroundColor: isDark ? 'rgba(6, 9, 15, 0.72)' : 'rgba(15, 23, 42, 0.45)',
                  backdropFilter: 'blur(6px)',
                  WebkitBackdropFilter: 'blur(6px)',
                },
              },
            },
            MuiDialog: {
              defaultProps: {
                transitionDuration: { enter: 200, exit: 150 },
              },
              styleOverrides: {
                container: {
                  '@media (max-width: 600px)': {
                    alignItems: 'flex-end',
                  },
                },
                paper: {
                  borderRadius: 20,
                  margin: 16,
                  backgroundImage: 'none',
                  border: `1px solid ${p.border}`,
                  boxShadow: p.popoverShadow,
                  '@media (max-width: 600px)': {
                    margin: 0,
                    width: '100%',
                    maxWidth: '100%',
                    maxHeight: '88dvh',
                    borderRadius: '22px 22px 0 0',
                    borderBottom: 'none',
                  },
                },
              },
            },
            MuiDialogTitle: {
              styleOverrides: {
                root: {
                  padding: '14px 18px',
                  fontSize: '1rem',
                  fontWeight: 800,
                },
              },
            },
            MuiDialogContent: {
              styleOverrides: {
                root: {
                  padding: '12px 18px',
                },
              },
            },
            MuiDialogActions: {
              styleOverrides: {
                root: {
                  padding: '12px 18px',
                  '@media (max-width: 600px)': {
                    paddingBottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
                  },
                },
              },
            },
          },
        },
        faIR,
      ),
    [isDark, p],
  );

  return (
    <CacheProvider value={rtlCache}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <LocalizationProvider
          dateAdapter={PersianDateFnsJalaliAdapter as any}
          localeText={faIR.components.MuiLocalizationProvider.defaultProps.localeText}
        >
          <Toaster position="top-center" richColors dir="rtl" />
          <ErrorBoundary>
            <AuthProvider>
            <HashRouter>
              <Routes>
                <Route path="/login" element={<Navigate to="/" replace />} />
                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <SiteExpertPanelMobileView />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/site-reports"
                  element={
                    <ProtectedRoute>
                      <SiteExpertPanelMobileView />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/workspace"
                  element={
                    <ProtectedRoute>
                      <WorkspacePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/laboratory/sampling-roster"
                  element={
                    <ProtectedRoute>
                      <SamplingRosterPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </HashRouter>
          </AuthProvider>
          </ErrorBoundary>
        </LocalizationProvider>
      </ThemeProvider>
    </CacheProvider>
  );
}

export default function App() {
  return (
    <TenantThemeProvider>
      <ThemedApp />
    </TenantThemeProvider>
  );
}
