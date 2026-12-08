'use client';

import { useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';

import { useOptionalTenantTheme } from '@/features/tenant-panel/hooks/use-tenant-page-theme';
import {
  getPrecisionPalette,
  precisionFocusRingSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { WorkTask } from '@/features/workspace/api/workspaceApi';

type Props = {
  task: WorkTask | null;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (task: WorkTask, note: string) => Promise<boolean>;
};

export function TaskRejectDialog({ task, busy, onClose, onConfirm }: Props) {
  const tenantTheme = useOptionalTenantTheme();
  const isDark = tenantTheme?.isDark ?? false;
  const p = getPrecisionPalette(isDark);
  const [note, setNote] = useState('');

  const handleClose = () => {
    setNote('');
    onClose();
  };

  const handleConfirm = async () => {
    if (!task || !note.trim()) return;
    const ok = await onConfirm(task, note.trim());
    if (ok) {
      setNote('');
    }
  };

  return (
    <Dialog
      open={Boolean(task)}
      onClose={handleClose}
      maxWidth="xs"
      fullWidth
      slotProps={{
        paper: {
          elevation: 0,
          sx: {
            borderRadius: '12px',
            bgcolor: p.surfaceRaised,
            color: p.textPrimary,
            border: `1px solid ${p.border}`,
            backgroundImage: 'none',
            boxShadow: p.popoverShadow,
          },
        },
        backdrop: {
          sx: { bgcolor: p.overlay },
        },
      }}
    >
      <DialogTitle sx={{ fontWeight: 800, color: p.textPrimary, bgcolor: p.surface }}>علت رد کار</DialogTitle>
      <DialogContent dividers sx={{ borderColor: p.border }}>
        <TextField
          autoFocus
          fullWidth
          multiline
          rows={3}
          label="توضیح"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          sx={{ mt: 1, '& .MuiOutlinedInput-root': { borderRadius: '8px' } }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.75, gap: 1, bgcolor: p.surface }}>
        <Button
          onClick={handleClose}
          variant="outlined"
          sx={{ ...precisionSecondaryButtonSx(p), minHeight: 40, px: 2 }}
        >
          انصراف
        </Button>
        <Button
          variant="contained"
          disabled={!note.trim() || busy}
          onClick={() => void handleConfirm()}
          sx={{
            minHeight: 40,
            px: 2.5,
            borderRadius: '8px',
            fontWeight: 700,
            bgcolor: p.tones.danger.fg,
            color: p.ctaText,
            backgroundImage: 'none',
            boxShadow: 'none',
            '&:hover': {
              bgcolor: p.tones.danger.fg,
              opacity: 0.9,
              boxShadow: 'none',
            },
            '&.Mui-disabled': {
              opacity: 0.45,
              bgcolor: p.tones.danger.fg,
              color: p.ctaText,
            },
            ...precisionFocusRingSx(p),
          }}
        >
          ثبت رد
        </Button>
      </DialogActions>
    </Dialog>
  );
}
