import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Typography from '@mui/material/Typography';

import { Iconify } from '@/components/ui/iconify';
import { TaskCard } from '@/features/inbox-ui/TaskCard';
import { TaskRejectDialog } from '@/features/inbox-ui/TaskRejectDialog';
import { useMyWorkspaceTasks } from '@/features/inbox-ui/useMyWorkspaceTasks';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { workspaceApi, WorkLetter, WorkTask } from '@/features/workspace/api/workspaceApi';
import { displayDateTime } from '@/features/orders/utils/display';
import { notifyApiError } from '@/shared/api/parse-api-error';
import { getPrecisionPalette, precisionSecondaryButtonSx } from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';

export function WorkspacePage() {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [tab, setTab] = useState<'tasks' | 'letters'>('tasks');
  const [rejectTarget, setRejectTarget] = useState<WorkTask | null>(null);
  const [letters, setLetters] = useState<WorkLetter[]>([]);
  const [lettersLoading, setLettersLoading] = useState(false);

  const {
    currentUserId,
    allTasks,
    isLoading: tasksLoading,
    busyId,
    runAction,
    mutate,
  } = useMyWorkspaceTasks(true);

  const loadLetters = useCallback(async () => {
    setLettersLoading(true);
    try {
      const res = await workspaceApi.listLetters({ box: 'inbox' });
      setLetters(res?.data || []);
    } catch (err) {
      notifyApiError(err, 'خطا در دریافت نامه‌های کارتابل');
    } finally {
      setLettersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'letters') {
      void loadLetters();
    }
  }, [tab, loadLetters]);

  return (
    <Box
      dir="rtl"
      sx={{
        maxWidth: 920,
        mx: 'auto',
        px: { xs: 1.5, sm: 2.5 },
        pt: 2,
        pb: 'calc(24px + env(safe-area-inset-bottom, 0px))',
      }}
    >
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
        <Stack direction="row" spacing={1} alignItems="center">
          <Button
            component={Link}
            to="/"
            size="small"
            variant="outlined"
            startIcon={<Iconify icon="ph:arrow-right" width={16} />}
            sx={precisionSecondaryButtonSx(p)}
          >
            بازگشت
          </Button>
          <Typography variant="h6" fontWeight={800} sx={{ color: p.textPrimary }}>
            کارتابل یکپارچه
          </Typography>
        </Stack>

        <Button
          size="small"
          variant="outlined"
          onClick={() => (tab === 'tasks' ? void mutate() : void loadLetters())}
          startIcon={<Iconify icon="ph:arrows-clockwise" width={16} />}
          sx={precisionSecondaryButtonSx(p)}
        >
          به‌روزرسانی
        </Button>
      </Stack>

      <Tabs
        value={tab}
        onChange={(_, val) => setTab(val)}
        sx={{ mb: 2, borderBottom: `1px solid ${p.border}` }}
      >
        <Tab value="tasks" label="کارهای ارجاع‌شده" sx={{ fontWeight: 700 }} />
        <Tab value="letters" label="نامه‌ها و مکاتبات" sx={{ fontWeight: 700 }} />
      </Tabs>

      {tab === 'tasks' && (
        tasksLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <CircularProgress />
          </Box>
        ) : allTasks.length === 0 ? (
          <Card sx={{ p: 3, textAlign: 'center', bgcolor: p.surface, border: `1px solid ${p.border}`, boxShadow: 'none' }}>
            <Typography variant="body2" sx={{ color: p.textSecondary }}>
              هیچ کار فعالی در کارتابل شما ثبت نشده است.
            </Typography>
          </Card>
        ) : (
          <Stack spacing={1.5}>
            {allTasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                isDark={isDark}
                currentUserId={currentUserId}
                isBusy={busyId === task.id}
                onAction={(target, action, note) => {
                  if (action === 'reject') {
                    setRejectTarget(target);
                    return;
                  }
                  void runAction(target, action, note);
                }}
              />
            ))}
          </Stack>
        )
      )}

      {tab === 'letters' && (
        lettersLoading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
            <CircularProgress />
          </Box>
        ) : letters.length === 0 ? (
          <Card sx={{ p: 3, textAlign: 'center', bgcolor: p.surface, border: `1px solid ${p.border}`, boxShadow: 'none' }}>
            <Typography variant="body2" sx={{ color: p.textSecondary }}>
              نامه‌ای در صندوق ورودی وجود ندارد.
            </Typography>
          </Card>
        ) : (
          <Stack spacing={1.5}>
            {letters.map((letter) => (
              <Card
                key={letter.id}
                sx={{
                  p: 2,
                  borderRadius: '12px',
                  bgcolor: p.surface,
                  border: `1px solid ${p.border}`,
                  boxShadow: 'none',
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
                    {letter.subject}
                  </Typography>
                  <PrecisionStatusPill
                    label={letter.letterNumber}
                    tone="neutral"
                    isDark={isDark}
                    dense
                    hideDot
                  />
                </Stack>
                <Typography variant="body2" sx={{ color: p.textSecondary, whiteSpace: 'pre-line', mb: 1 }}>
                  {letter.body}
                </Typography>
                <Typography variant="caption" sx={{ color: p.textMuted }}>
                  {displayDateTime(letter.createdAt)}
                </Typography>
              </Card>
            ))}
          </Stack>
        )
      )}

      <TaskRejectDialog
        task={rejectTarget}
        busy={Boolean(rejectTarget && busyId === rejectTarget.id)}
        onClose={() => setRejectTarget(null)}
        onConfirm={async (task, note) => {
          const ok = await runAction(task, 'reject', note);
          if (ok) setRejectTarget(null);
          return ok;
        }}
      />
    </Box>
  );
}
