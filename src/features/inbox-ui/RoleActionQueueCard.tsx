'use client';

import { useState } from 'react';
import { Link } from 'react-router-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { Iconify } from '@/components/ui/iconify';
import { usePermissions } from '@/features/rbac/hooks/usePermissions';
import { useOptionalTenantTheme } from '@/features/tenant-panel/hooks/use-tenant-page-theme';
import { useTenantBasePath } from '@/features/tenant-panel/hooks/use-tenant-base-path';
import { buildTenantHref } from '@/features/tenant-panel/tenant-nav';
import { WorkTask } from '@/features/workspace/api/workspaceApi';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import {
  getPrecisionPalette,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
  type PrecisionTone,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import { TaskCard } from './TaskCard';
import { TaskRejectDialog } from './TaskRejectDialog';
import { useMyWorkspaceTasks } from './useMyWorkspaceTasks';

export type RoleActionItem = {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  badgeColor?: 'default' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning';
  href?: string;
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  urgent?: boolean;
};

export type RoleActionQueueCardProps = {
  isDark?: boolean;
  title?: string;
  domainItems?: RoleActionItem[];
  maxTasks?: number;
  hideWhenEmpty?: boolean;
  compactWhenEmpty?: boolean;
};

function mapBadgeTone(
  badgeColor?: RoleActionItem['badgeColor'],
  urgent?: boolean,
): Exclude<PrecisionTone, 'brand'> {
  if (urgent) return 'warning';
  switch (badgeColor) {
    case 'error':
      return 'danger';
    case 'warning':
      return 'warning';
    case 'success':
      return 'success';
    case 'info':
      return 'live';
    default:
      return 'neutral';
  }
}

export function RoleActionQueueCard({
  isDark: isDarkProp,
  title = 'صف اقدام فوری',
  domainItems = [],
  maxTasks = 3,
  hideWhenEmpty = false,
  compactWhenEmpty = false,
}: RoleActionQueueCardProps) {
  const tenantTheme = useOptionalTenantTheme();
  const isDark = isDarkProp ?? tenantTheme?.isDark ?? false;
  const p = getPrecisionPalette(isDark);
  const basePath = useTenantBasePath();
  const { canViewPath } = usePermissions();

  const [rejectTarget, setRejectTarget] = useState<WorkTask | null>(null);
  const [busyDomainId, setBusyDomainId] = useState<string | null>(null);
  const [showAllTasks, setShowAllTasks] = useState(false);

  const {
    currentUserId,
    openTasks,
    overdueCount,
    isLoading,
    busyId,
    runAction,
  } = useMyWorkspaceTasks(true);

  const hasTaskCap = maxTasks > 0 && openTasks.length > maxTasks;
  const visibleTasks = hasTaskCap && !showAllTasks ? openTasks.slice(0, maxTasks) : openTasks;
  const hiddenTasksCount = hasTaskCap ? openTasks.length - maxTasks : 0;
  const totalPending = domainItems.length + openTasks.length;

  if (hideWhenEmpty && !isLoading && totalPending === 0) {
    return null;
  }

  const handleTaskAction = async (
    task: WorkTask,
    action: 'start' | 'submit' | 'approve' | 'reject' | 'cancel' | 'reopen',
    note?: string,
  ) => {
    if (action === 'reject' && !note) {
      setRejectTarget(task);
      return;
    }
    await runAction(task, action, note);
  };

  const handleConfirmReject = async (task: WorkTask, note: string) => {
    const ok = await runAction(task, 'reject', note);
    if (ok) setRejectTarget(null);
    return ok;
  };

  const handleDomainAction = async (item: RoleActionItem) => {
    if (!item.onAction) return;
    setBusyDomainId(item.id);
    try {
      await item.onAction();
    } finally {
      setBusyDomainId(null);
    }
  };

  const canOpenWorkspace = canViewPath('/workspace');
  const isCompactEmpty = compactWhenEmpty && !isLoading && totalPending === 0;

  return (
    <>
      <Card
        elevation={0}
        sx={{
          px: isCompactEmpty ? { xs: 1.5, sm: 2 } : { xs: 1.75, sm: 2.25 },
          py: isCompactEmpty ? 1 : { xs: 1.75, sm: 2.25 },
          minWidth: 0,
          borderRadius: '12px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          flexWrap="wrap"
          useFlexGap
          gap={1}
          sx={{ mb: totalPending > 0 || isLoading ? 1.75 : 0 }}
        >
          <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
            <Iconify icon="ph:lightning" width={20} style={{ color: p.textSecondary }} />
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 800, color: p.textPrimary }}>
              {title}
            </Typography>
            <PrecisionStatusPill
              label={
                totalPending > 0
                  ? `${toPersianNumber(totalPending)} مورد باز`
                  : 'همه کارها انجام شده'
              }
              tone={totalPending > 0 ? 'neutral' : 'success'}
              isDark={isDark}
            />
            {overdueCount > 0 && (
              <PrecisionStatusPill
                label={`${toPersianNumber(overdueCount)} معوق`}
                tone="danger"
                isDark={isDark}
              />
            )}
          </Stack>

          {canOpenWorkspace && (
            <Button
              component={Link}
              to={buildTenantHref(basePath, '/workspace')}
              size="small"
              endIcon={<Iconify icon="ph:caret-left" width={16} />}
              sx={{
                textTransform: 'none',
                fontWeight: 700,
                color: `${p.brand.fg} !important`,
                minHeight: { xs: 40, sm: 32 },
              }}
            >
              کارتابل کامل
            </Button>
          )}
        </Stack>

        {isLoading && domainItems.length === 0 ? (
          <Stack spacing={1}>
            <Skeleton variant="rounded" height={56} sx={{ borderRadius: '10px', bgcolor: p.surfaceSubtle }} />
            <Skeleton variant="rounded" height={56} sx={{ borderRadius: '10px', bgcolor: p.surfaceSubtle }} />
          </Stack>
        ) : totalPending === 0 ? (
          isCompactEmpty ? null : (
            <Typography variant="body2" sx={{ mt: 1, color: p.textSecondary }}>
              کار ارجاع‌شده یا اقدام فوری بازی در حال حاضر ندارید.
            </Typography>
          )
        ) : (
          <Stack spacing={1}>
            {/* Use block stacking for scrollable items so flex-shrink never squishes TaskCards vertically */}
            <Box
              sx={{
                maxHeight: showAllTasks || domainItems.length > 4 ? { xs: 360, sm: 460 } : 'none',
                overflowY: showAllTasks || domainItems.length > 4 ? 'auto' : 'visible',
                overscrollBehavior: 'contain',
                WebkitOverflowScrolling: 'touch',
                scrollbarWidth: 'thin',
                paddingInlineEnd: showAllTasks || domainItems.length > 4 ? 0.5 : 0,
                '& > * + *': { mt: 1 },
              }}
            >
              {domainItems.map((item) => (
                <Box
                  key={item.id}
                  sx={{
                    flexShrink: 0,
                    px: 1.5,
                    py: 1.15,
                    borderRadius: '10px',
                    border: `1px solid ${item.urgent ? p.tones.warning.border : p.border}`,
                    bgcolor: item.urgent ? p.tones.warning.bg : p.surfaceSubtle,
                    display: 'flex',
                    alignItems: { xs: 'flex-start', sm: 'center' },
                    justifyContent: 'space-between',
                    flexDirection: { xs: 'column', sm: 'row' },
                    gap: 1,
                  }}
                >
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                      {item.badge && (
                        <PrecisionStatusPill
                          label={item.badge}
                          tone={mapBadgeTone(item.badgeColor, item.urgent)}
                          isDark={isDark}
                          dense
                        />
                      )}
                      <Typography variant="body2" sx={{ fontWeight: 700, fontSize: 13, color: p.textPrimary }}>
                        {item.title}
                      </Typography>
                    </Stack>
                    {item.subtitle && (
                      <Typography
                        variant="caption"
                        sx={{
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          mt: 0.3,
                          fontSize: 11.5,
                          lineHeight: 1.45,
                          color: p.textSecondary,
                        }}
                      >
                        {item.subtitle}
                      </Typography>
                    )}
                  </Box>

                  {(item.href || item.onAction) && (
                    item.href ? (
                      <Button
                        component={Link}
                        to={buildTenantHref(basePath, item.href)}
                        size="small"
                        variant={item.urgent ? 'contained' : 'outlined'}
                        endIcon={<Iconify icon="ph:arrow-left" width={14} />}
                        sx={{
                          ...(item.urgent ? precisionPrimaryButtonSx(p) : precisionSecondaryButtonSx(p)),
                          flexShrink: 0,
                          fontWeight: 700,
                          minHeight: { xs: 40, sm: 32 },
                          px: 1.5,
                          py: 0.35,
                          fontSize: 11.5,
                        }}
                      >
                        {item.actionLabel || 'رسیدگی'}
                      </Button>
                    ) : (
                      <Button
                        size="small"
                        variant={item.urgent ? 'contained' : 'outlined'}
                        disabled={busyDomainId === item.id}
                        onClick={() => void handleDomainAction(item)}
                        sx={{
                          ...(item.urgent ? precisionPrimaryButtonSx(p) : precisionSecondaryButtonSx(p)),
                          flexShrink: 0,
                          fontWeight: 700,
                          minHeight: { xs: 40, sm: 32 },
                          px: 1.5,
                          py: 0.35,
                          fontSize: 11.5,
                        }}
                      >
                        {item.actionLabel || 'انجام'}
                      </Button>
                    )
                  )}
                </Box>
              ))}

              {visibleTasks.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  isDark={isDark}
                  currentUserId={currentUserId}
                  isBusy={busyId === task.id}
                  onAction={handleTaskAction}
                />
              ))}
            </Box>

            {hasTaskCap && (
              <Box sx={{ display: 'flex', justifyContent: 'center', pt: 0.25 }}>
                <Button
                  size="small"
                  variant="text"
                  onClick={() => setShowAllTasks((prev) => !prev)}
                  endIcon={
                    <Iconify
                      icon={showAllTasks ? 'ph:caret-up' : 'ph:caret-down'}
                      width={14}
                    />
                  }
                  sx={{ fontWeight: 700, fontSize: 11.5, color: p.brand.fg, minHeight: 36 }}
                >
                  {showAllTasks
                    ? 'نمایش کمتر'
                    : `مشاهده ${toPersianNumber(hiddenTasksCount)} مورد کارتابلی دیگر`}
                </Button>
              </Box>
            )}
          </Stack>
        )}
      </Card>

      <TaskRejectDialog
        task={rejectTarget}
        busy={Boolean(busyId)}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleConfirmReject}
      />
    </>
  );
}
