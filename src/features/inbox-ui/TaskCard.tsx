'use client';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import { Link } from 'react-router-dom';
import { Iconify } from '@/components/ui/iconify';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import { WorkTask, WorkTaskStatus, WorkTaskPriority } from '@/features/workspace/api/workspaceApi';
import {
  getPrecisionPalette,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill, type PrecisionTone } from '@/shared/components/precision/PrecisionStatusPill';

const ROLE_CODE_LABELS: Record<string, string> = {
  TRANSPORT_DISPATCHER: 'مسئول ترابری و اعزام',
  LAB_EXPERT: 'کارشناس آزمایشگاه',
  LAB_SUPERVISOR: 'سرپرست آزمایشگاه',
  PURCHASE_MANAGER: 'مدیر خرید',
  SALES_MANAGER: 'مدیر فروش',
  SALES_PLANNER: 'برنامه‌ریز فروش',
  WAREHOUSE_OPERATOR: 'انباردار',
  WEIGHBRIDGE_OPERATOR: 'اپراتور باسکول',
  BATCHING_OPERATOR: 'اپراتور بچینگ',
  DRIVER: 'راننده',
  FACTORY_MANAGER: 'مدیر کارخانه',
  PROJECT_SITE_EXPERT: 'کارشناس محل پروژه',
  RECEIVABLES_OFFICER: 'مسئول وصول مطالبات',
  MARKETER: 'بازاریاب',
  EXECUTIVE_VIEWER: 'مدیر اجرایی',
  SYSTEM_ADMIN: 'مدیر سیستم',
};

function humanizeRoleCodes(text: string): string {
  return text.replace(/[A-Z][A-Z_]{3,}/g, (code) => ROLE_CODE_LABELS[code] ?? code);
}

export type TaskCardProps = {
  task: WorkTask;
  isDark?: boolean;
  currentUserId?: string;
  onNavigate?: () => void;
  onAction?: (task: WorkTask, action: 'start' | 'submit' | 'approve' | 'reject' | 'cancel' | 'reopen', note?: string) => void;
  isBusy?: boolean;
};

const STATUS_CONFIG: Record<WorkTaskStatus, { label: string; tone: PrecisionTone; icon: string }> = {
  TODO: { label: 'انجام‌نشده', tone: 'neutral', icon: 'ph:clipboard-text' },
  IN_PROGRESS: { label: 'در حال انجام', tone: 'live', icon: 'ph:clock-fill' },
  SUBMITTED: { label: 'در انتظار بررسی', tone: 'warning', icon: 'ph:hourglass-fill' },
  APPROVED: { label: 'تأییدشده', tone: 'success', icon: 'ph:check-circle-fill' },
  REJECTED: { label: 'ردشده', tone: 'danger', icon: 'ph:x-circle-fill' },
  CANCELLED: { label: 'لغوشده', tone: 'neutral', icon: 'ph:prohibit-fill' },
  OVERDUE: { label: 'معوق شده', tone: 'danger', icon: 'ph:warning-fill' },
};

const PRIORITY_CONFIG: Record<WorkTaskPriority, { label: string; tone: PrecisionTone }> = {
  LOW: { label: 'عادی', tone: 'neutral' },
  NORMAL: { label: 'متوسط', tone: 'live' },
  HIGH: { label: 'مهم', tone: 'warning' },
  URGENT: { label: 'فوری', tone: 'danger' },
};

function formatPersianDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat('fa-IR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return dateStr;
  }
}

function summarizeTaskDescription(text: string): string {
  return humanizeRoleCodes(text)
    .replace(/\b[A-Z][A-Z_]{2,}\b/g, (code) => ROLE_CODE_LABELS[code] ?? code)
    // Deduplicate "X - X" repeated cause strings inside descriptions
    .replace(/([^()—\-،.]{4,40}?)\s*-\s*\1/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function TaskCard({ task, isDark, currentUserId, onNavigate, onAction, isBusy }: TaskCardProps) {
  const dark = Boolean(isDark);
  const p = getPrecisionPalette(dark);

  const isOverdue =
    task.status === 'OVERDUE' ||
    (Boolean(task.dueAt) &&
      new Date(task.dueAt!).getTime() < Date.now() &&
      task.status !== 'APPROVED' &&
      task.status !== 'REJECTED' &&
      task.status !== 'CANCELLED');

  const statusCfg = STATUS_CONFIG[task.status] || STATUS_CONFIG.TODO;
  const priorityCfg = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.NORMAL;

  const assigneeName = task.assignedTo
    ? [task.assignedTo.firstName, task.assignedTo.lastName].filter(Boolean).join(' ') || task.assignedTo.email || null
    : null;

  const summary = task.description ? summarizeTaskDescription(task.description) : '';

  const compactBtnSx = {
    textTransform: 'none',
    minHeight: 32,
    px: 1.5,
    py: 0.4,
    fontSize: 12,
    fontWeight: 700,
    borderRadius: '8px',
  } as const;

  return (
    <Card
      elevation={0}
      sx={{
        p: 2,
        flexShrink: 0,
        borderRadius: '10px',
        border: `1px solid ${isOverdue ? p.tones.danger.border : p.border}`,
        bgcolor: isOverdue ? p.tones.danger.bg : p.surface,
        boxShadow: p.cardShadow,
        transition: 'border-color 0.16s ease',
        '&:hover': {
          borderColor: isOverdue ? p.tones.danger.fg : p.borderStrong,
        },
      }}
    >
      <Stack spacing={0.85}>
        {/* Top Header */}
        <Stack direction="row" alignItems="center" justifyContent="space-between" spacing={0.75}>
          <Stack direction="row" spacing={0.6} alignItems="center" flexWrap="wrap" useFlexGap>
            <PrecisionStatusPill
              label={statusCfg.label}
              tone={statusCfg.tone}
              isDark={dark}
            />
            {task.priority !== 'NORMAL' && (
              <PrecisionStatusPill
                label={priorityCfg.label}
                tone={priorityCfg.tone}
                isDark={dark}
                hideDot
              />
            )}
            {isOverdue && (
              <PrecisionStatusPill
                label="معوق"
                tone="danger"
                isDark={dark}
              />
            )}
          </Stack>

          {task.dueAt && (
            <Typography
              variant="caption"
              sx={{
                fontSize: 11,
                fontWeight: isOverdue ? 700 : 600,
                color: isOverdue ? p.tones.danger.fg : p.textMuted,
                display: 'flex',
                alignItems: 'center',
                gap: 0.4,
                whiteSpace: 'nowrap',
              }}
            >
              <Iconify icon="ph:calendar-dots-fill" width={13} />
              {formatPersianDate(task.dueAt)}
            </Typography>
          )}
        </Stack>

        {/* Task Title */}
        <Typography
          variant="subtitle2"
          component="h3"
          sx={{
            fontWeight: 800,
            fontSize: 13.5,
            lineHeight: 1.4,
            color: p.textPrimary,
          }}
        >
          {task.title}
        </Typography>

        {/* Concise 2-line Description */}
        {summary && (
          <Typography
            variant="body2"
            title={summary}
            sx={{
              fontSize: 12,
              color: p.textSecondary,
              lineHeight: 1.5,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            }}
          >
            {summary}
          </Typography>
        )}

        {/* Footer Actions & Optional Assignee */}
        <Stack
          direction="row"
          alignItems="center"
          justifyContent={assigneeName ? 'space-between' : 'flex-end'}
          flexWrap="wrap"
          gap={0.75}
          sx={{ pt: 0.5, borderTop: `1px solid ${p.border}` }}
        >
          {assigneeName && (
            <Typography variant="caption" sx={{ fontSize: 11.5, color: p.textSecondary }}>
              مسئول: <strong style={{ color: p.textPrimary }}>{assigneeName}</strong>
            </Typography>
          )}

          <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
            {(task as any).linkRoute && (
              <Button
                component={Link}
                to={(task as any).linkRoute}
                onClick={onNavigate}
                size="small"
                variant="outlined"
                startIcon={<Iconify icon="ph:arrow-up-right" width={14} />}
                sx={{ ...precisionSecondaryButtonSx(p), ...compactBtnSx }}
              >
                رفتن به کار
              </Button>
            )}

            {onAction && (
              <>
                {(task.status === 'TODO' || task.status === 'REJECTED' || task.status === 'OVERDUE') && (
                  <Button
                    size="small"
                    variant="contained"
                    disabled={isBusy}
                    onClick={() => onAction(task, 'start')}
                    startIcon={<Iconify icon="ph:play-fill" width={13} />}
                    sx={{ ...precisionPrimaryButtonSx(p), ...compactBtnSx }}
                  >
                    شروع کار
                  </Button>
                )}
                {(task.status === 'IN_PROGRESS' || task.status === 'OVERDUE') && (
                  <Button
                    size="small"
                    variant={task.status === 'OVERDUE' ? 'outlined' : 'contained'}
                    disabled={isBusy}
                    onClick={() => onAction(task, 'submit')}
                    startIcon={<Iconify icon="ph:checks-fill" width={14} />}
                    sx={{
                      ...(task.status === 'OVERDUE'
                        ? precisionSecondaryButtonSx(p)
                        : precisionPrimaryButtonSx(p)),
                      ...compactBtnSx,
                    }}
                  >
                    ارسال تأیید
                  </Button>
                )}
                {task.status === 'SUBMITTED' && (!currentUserId || task.createdById === currentUserId) && (
                  <Stack direction="row" spacing={0.5}>
                    <Button
                      size="small"
                      variant="contained"
                      color="success"
                      disabled={isBusy}
                      onClick={() => onAction(task, 'approve')}
                      startIcon={<Iconify icon="ph:check-circle-fill" width={14} />}
                      sx={compactBtnSx}
                    >
                      تأیید
                    </Button>
                    <Button
                      size="small"
                      variant="outlined"
                      color="error"
                      disabled={isBusy}
                      onClick={() => onAction(task, 'reject')}
                      startIcon={<Iconify icon="ph:x-circle-fill" width={14} />}
                      sx={compactBtnSx}
                    >
                      رد
                    </Button>
                  </Stack>
                )}
              </>
            )}
          </Stack>
        </Stack>
      </Stack>
    </Card>
  );
}
