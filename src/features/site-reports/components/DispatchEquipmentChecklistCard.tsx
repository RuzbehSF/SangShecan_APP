import React, { useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Checkbox from '@mui/material/Checkbox';
import Collapse from '@mui/material/Collapse';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import {
  DocumentOcrModal,
  mapPrePourDispatchChecklistToDraft,
  OcrQueueBanner,
  type DocumentOcrApplyPayload,
} from '@/features/document-ocr';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { toPersianNumber } from '@/lib/utils/persian-utils';
import {
  getPrecisionPalette,
  precisionPrimaryButtonSx,
  precisionSecondaryButtonSx,
} from '@/shared/theme/precision-ui';
import { PrecisionStatusPill } from '@/shared/components/precision/PrecisionStatusPill';
import type { PrePourChecklist, SiteAssignment } from '../types';
import { calculateSuggestedSampling, DEFAULT_DISPATCH_TOOLS } from '../utils/qcCalculations';
import type { DigitalSignatureRecord } from '../types';
import { PrePourChecklistCard } from './PrePourChecklistCard';
import { SignaturePadModal } from './SignaturePadModal';

interface Props {
  assignment: SiteAssignment;
  checklist: PrePourChecklist;
  onChange: (next: PrePourChecklist) => void;
  onSaveAndContinue: (overrideChecklist?: PrePourChecklist) => Promise<void> | void;
  saving?: boolean;
}

export function DispatchEquipmentChecklistCard({
  assignment,
  checklist,
  onChange,
  onSaveAndContinue,
  saving = false,
}: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [showSiteChecks, setShowSiteChecks] = useState(false);
  const [signOpen, setSignOpen] = useState(false);
  const [ocrOpen, setOcrOpen] = useState(false);
  const [ocrJobId, setOcrJobId] = useState<string | undefined>(undefined);

  const handleOcrApply = (result: DocumentOcrApplyPayload) => {
    if (result.validated.docType !== 'PRE_POUR_DISPATCH_CHECKLIST') return;
    const draft = mapPrePourDispatchChecklistToDraft(result.validated);
    onChange({
      ...checklist,
      ...draft,
      equipmentChecked: {
        ...(checklist.equipmentChecked ?? {}),
        ...(draft.equipmentChecked ?? {}),
      },
      preparedMoldCount: draft.plannedMoldCount ?? checklist.preparedMoldCount,
    });
    setShowSiteChecks(true);
    toast.success('اطلاعات چک‌لیست اعزام و پیش از بتن‌ریزی بارگذاری شد');
  };

  const vol = assignment.orderSummary?.volumeM3 ?? null;
  const suggestion = calculateSuggestedSampling(vol);
  const plannedGroups = checklist.plannedSampleGroups ?? suggestion.groups;
  const plannedMolds = checklist.plannedMoldCount ?? suggestion.totalMolds;
  const checkedMap = checklist.equipmentChecked ?? {};
  const readyCount = DEFAULT_DISPATCH_TOOLS.filter((t) => Boolean(checkedMap[t.key])).length;
  const allToolsReady = readyCount === DEFAULT_DISPATCH_TOOLS.length;

  const toggleTool = (key: string) => {
    onChange({
      ...checklist,
      equipmentChecked: {
        ...checkedMap,
        [key]: !checkedMap[key],
      },
      plannedSampleGroups: plannedGroups,
      plannedMoldCount: plannedMolds,
      preparedMoldCount: plannedMolds,
    });
  };

  const toggleAllTools = () => {
    const nextVal = !allToolsReady;
    const nextMap: Record<string, boolean> = {};
    DEFAULT_DISPATCH_TOOLS.forEach((t) => {
      nextMap[t.key] = nextVal;
    });
    onChange({
      ...checklist,
      equipmentChecked: nextMap,
      factoryPrepConfirmed: nextVal,
      plannedSampleGroups: plannedGroups,
      plannedMoldCount: plannedMolds,
      preparedMoldCount: plannedMolds,
    });
  };

  const updateMolds = (delta: number) => {
    const next = Math.max(1, plannedMolds + delta);
    onChange({
      ...checklist,
      plannedMoldCount: next,
      preparedMoldCount: next,
    });
  };

  return (
    <Stack spacing={1.5}>
      <OcrQueueBanner
        docTypes={['PRE_POUR_DISPATCH_CHECKLIST']}
        orderId={assignment.orderId}
        onOpenJob={(job) => {
          setOcrJobId(job.id);
          setOcrOpen(true);
        }}
      />

      <Button
        size="small"
        variant="outlined"
        onClick={() => {
          setOcrJobId(undefined);
          setOcrOpen(true);
        }}
        startIcon={<Iconify icon="ph:camera-plus" width={15} />}
        sx={{ ...precisionSecondaryButtonSx(p), alignSelf: 'flex-start', minHeight: 32, px: 1.25, fontSize: 11.5 }}
      >
        اسکن چک‌لیست اعزام / پیش از بتن‌ریزی
      </Button>

      {/* Compact Mold Count Bar */}
      <Card
        sx={{
          px: 1.5,
          py: 1.1,
          borderRadius: '14px',
          bgcolor: p.tones.brand.bg,
          border: `1px solid ${p.tones.brand.border}`,
          boxShadow: 'none',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1,
        }}
      >
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="body2" fontWeight={800} sx={{ color: p.tones.brand.fg }}>
            تعداد قالب اعزامی ({toPersianNumber(plannedGroups)} سری)
          </Typography>
          <Typography variant="caption" sx={{ color: p.textSecondary }}>
            پیشنهاد برای {toPersianNumber(vol ?? 0)} m³
          </Typography>
        </Box>

        <Stack direction="row" spacing={0.75} alignItems="center" flexShrink={0}>
          <IconButton
            size="small"
            onClick={() => updateMolds(-3)}
            sx={{ bgcolor: p.surface, border: `1px solid ${p.border}` }}
          >
            <Iconify icon="ph:minus" width={15} />
          </IconButton>
          <Typography variant="subtitle1" fontWeight={900} sx={{ color: p.tones.brand.fg, minWidth: 44, textAlign: 'center' }}>
            {toPersianNumber(plannedMolds)}
          </Typography>
          <IconButton
            size="small"
            onClick={() => updateMolds(3)}
            sx={{ bgcolor: p.surface, border: `1px solid ${p.border}` }}
          >
            <Iconify icon="ph:plus" width={15} />
          </IconButton>
        </Stack>
      </Card>

      {/* Compact Tools Checklist */}
      <Card
        sx={{
          p: 1.5,
          borderRadius: '14px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.25 }} gap={1}>
          <Stack direction="row" spacing={0.75} alignItems="center">
            <Typography variant="subtitle2" fontWeight={800} sx={{ color: p.textPrimary }}>
              وسایل اعزام
            </Typography>
            <PrecisionStatusPill
              label={`${toPersianNumber(readyCount)}/${toPersianNumber(DEFAULT_DISPATCH_TOOLS.length)}`}
              tone={allToolsReady ? 'success' : 'brand'}
              isDark={isDark}
              dense
            />
          </Stack>

          <Button size="small" variant="outlined" onClick={toggleAllTools} sx={{ ...precisionSecondaryButtonSx(p), minHeight: 30, px: 1.25, fontSize: 11.5 }}>
            {allToolsReady ? 'لغو همه' : 'همه آماده'}
          </Button>
        </Stack>

        <Stack spacing={0.55}>
          {DEFAULT_DISPATCH_TOOLS.map((tool) => {
            const checked = Boolean(checkedMap[tool.key]);
            const dynamicLabel =
              tool.key === 'molds'
                ? `قالب (${toPersianNumber(plannedMolds)} عدد)`
                : tool.label;
            return (
              <ButtonBase
                key={tool.key}
                onClick={() => toggleTool(tool.key)}
                sx={{
                  width: '100%',
                  textAlign: 'start',
                  px: 1,
                  py: 0.65,
                  borderRadius: '10px',
                  border: `1px solid ${checked ? p.tones.success.border : p.border}`,
                  bgcolor: checked ? p.tones.success.bg : p.surfaceSubtle,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 0.75,
                }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
                  <Checkbox checked={checked} size="small" sx={{ p: 0 }} />
                  <Typography variant="caption" fontWeight={700} sx={{ color: p.textPrimary }}>
                    {dynamicLabel}
                  </Typography>
                </Stack>
              </ButtonBase>
            );
          })}
        </Stack>
      </Card>

      {/* Optional Pre-Pour Site Safety Checklist */}
      <Box>
        <Button
          fullWidth
          size="small"
          variant="outlined"
          onClick={() => setShowSiteChecks((prev) => !prev)}
          endIcon={<Iconify icon={showSiteChecks ? 'ph:caret-up' : 'ph:caret-down'} width={15} />}
          sx={{ ...precisionSecondaryButtonSx(p), justifyContent: 'space-between', px: 1.5, minHeight: 38 }}
        >
          <span>چک‌لیست ایمنی کارگاه (اختیاری)</span>
        </Button>
        <Collapse in={showSiteChecks}>
          <Box sx={{ mt: 1 }}>
            <PrePourChecklistCard
              assignment={assignment}
              checklist={checklist}
              onChange={onChange}
              onSave={() => onSaveAndContinue()}
              saving={saving}
            />
          </Box>
        </Collapse>
      </Box>

      <Button
        variant="contained"
        fullWidth
        disabled={saving}
        onClick={() => setSignOpen(true)}
        startIcon={<Iconify icon="ph:check-circle-fill" width={19} />}
        sx={{ ...precisionPrimaryButtonSx(p), minHeight: 46 }}
      >
        {saving ? 'در حال ذخیره...' : 'امضا و شروع ثبت بتن‌ریزی ←'}
      </Button>

      <SignaturePadModal
        open={signOpen}
        title="امضای تأیید ابزار و اعزام"
        stageLabel="چک‌لیست تجهیزات اعزام"
        saving={saving}
        onClose={() => setSignOpen(false)}
        onConfirm={async (sig: DigitalSignatureRecord) => {
          const nextChecklist: PrePourChecklist = {
            ...checklist,
            plannedSampleGroups: plannedGroups,
            plannedMoldCount: plannedMolds,
            preparedMoldCount: plannedMolds,
            departedAt: checklist.departedAt || new Date().toISOString(),
            signature: sig,
          };
          onChange(nextChecklist);
          setSignOpen(false);
          await onSaveAndContinue(nextChecklist);
        }}
      />
      <DocumentOcrModal
        open={ocrOpen}
        docType="PRE_POUR_DISPATCH_CHECKLIST"
        orderId={assignment.orderId}
        siteAssignmentId={assignment.id}
        initialJobId={ocrJobId}
        onClose={() => {
          setOcrOpen(false);
          setOcrJobId(undefined);
        }}
        onApply={handleOcrApply}
      />
    </Stack>
  );
}
