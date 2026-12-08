import React from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    const message = error instanceof Error ? error.message : String(error ?? 'خطای ناشناخته');
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error('App ErrorBoundary caught:', error);
  }

  handleRecover = () => {
    this.setState({ hasError: false, message: '' });
    if (typeof window !== 'undefined') {
      window.location.hash = '#/';
    }
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <Box
        dir="rtl"
        sx={{
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          p: 2,
          bgcolor: '#F5F6F8',
        }}
      >
        <Card sx={{ maxWidth: 420, width: '100%', p: 3, borderRadius: '14px' }}>
          <Stack spacing={2}>
            <Typography variant="h6" fontWeight={800} color="error">
              خطایی در نمایش این بخش رخ داد
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>
              {this.state.message}
            </Typography>
            <Button variant="contained" onClick={this.handleRecover} fullWidth>
              بازگشت به صفحه اصلی
            </Button>
          </Stack>
        </Card>
      </Box>
    );
  }
}
