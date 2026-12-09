import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import Card from '@mui/material/Card';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getPrecisionPalette, precisionPrimaryButtonSx, precisionSecondaryButtonSx } from '@/shared/theme/precision-ui';
import type { SiteAssignment, SiteReport, SiteSample, TruckCheck } from '../types';
import { buildPrintableReportHtml, getStageTitle, PRINTABLE_REPORT_CSS } from '../utils/pdfReportBuilder';
import { downloadStageXlsx, type ReportExportStage } from '../utils/xlsxExporter';

declare global {
  interface Window {
    OrbitNativePrint?: {
      printHtml: (html: string, jobName: string) => void;
    };
  }
}

interface Props {
  assignment: SiteAssignment;
  truckChecks: TruckCheck[];
  samples: SiteSample[];
  reports: SiteReport[];
}

const STAGES: Array<{ key: ReportExportStage; title: string; subtitle: string; icon: string }> = [
  { key: 'full', title: 'پرونده کامل سفارش', subtitle: 'تمام مراحل از اعزام تا ۲۸ روزه', icon: 'ph:file-text-fill' },
  { key: 'dispatch', title: 'مرحله ۱: سفارش و ابزار', subtitle: 'طرح اختلاط، تراک‌ها و چک‌لیست', icon: 'ph:factory-fill' },
  { key: 'pour', title: 'مرحله ۲: کنترل بتن‌ریزی', subtitle: 'دمای هوا، دمای بتن و اسلامپ', icon: 'ph:drop-fill' },
  { key: 'sampling', title: 'مرحله ۳: نمونه‌برداری', subtitle: 'مکعبی/استوانه‌ای و نگهداری', icon: 'ph:cube-fill' },
  { key: 'strength', title: 'مرحله ۴: مقاومت ۳/۷/۲۸ روزه', subtitle: 'نتایج شکست و ارزیابی قبولی', icon: 'ph:flask-fill' },
];

export function ReportExportCenter({ assignment, truckChecks, samples, reports }: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);
  const [stage, setStage] = useState<ReportExportStage>('full');
  const [previewOpen, setPreviewOpen] = useState(false);

  const payload = useMemo(
    () => ({ stage, assignment, truckChecks, samples, reports }),
    [stage, assignment, truckChecks, samples, reports],
  );

  const printableHtml = useMemo(() => buildPrintableReportHtml(payload), [payload]);

  const fullDocHtml = useMemo(
    () =>
      `<!DOCTYPE html><html lang="fa" dir="rtl"><head><meta charset="utf-8"/><title>${getStageTitle(stage)}</title><style>${PRINTABLE_REPORT_CSS}</style></head><body>${printableHtml}</body></html>`,
    [printableHtml, stage],
  );

  const handleDownloadXlsx = () => {
    try {
      const fileName = downloadStageXlsx(payload);
      toast.success(`فایل اکسل ${fileName} با موفقیت ایجاد شد`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'خطا در تولید فایل اکسل');
    }
  };

  const handleDownloadPrintableHtml = async () => {
    const fileName = `ORBIT-LAB-${assignment.orderSummary?.orderNumber || assignment.orderId}-${stage}.html`;
    const blob = new Blob([fullDocHtml], { type: 'text/html;charset=utf-8' });

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([blob], fileName, { type: 'text/html' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: getStageTitle(stage) });
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast.success('نسخه قابل چاپ ذخیره شد');
  };

  const handlePrint = () => {
    const jobName = `ORBIT-LAB-${assignment.orderSummary?.orderNumber || assignment.orderId}-${stage}`;
    if (typeof window !== 'undefined' && window.OrbitNativePrint?.printHtml) {
      window.OrbitNativePrint.printHtml(fullDocHtml, jobName);
      return;
    }
    window.print();
  };

  return (
    <>
      <Card
        sx={{
          p: { xs: 1.75, sm: 2.25 },
          borderRadius: '16px',
          bgcolor: p.surface,
          border: `1px solid ${p.border}`,
          boxShadow: p.cardShadow,
        }}
      >
        <Stack spacing={1.75}>
          <Box>
            <Typography variant="subtitle1" fontWeight={800} sx={{ color: p.textPrimary }}>
              خروجی رسمی PDF و Excel
            </Typography>
            <Typography variant="caption" sx={{ color: p.textSecondary }}>
              مرحله موردنظر را انتخاب کنید و در قالب استاندارد ORBIT LAB خروجی بگیرید
            </Typography>
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
              gap: 0.9,
            }}
          >
            {STAGES.map((item) => {
              const active = stage === item.key;
              return (
                <ButtonBase
                  key={item.key}
                  onClick={() => setStage(item.key)}
                  sx={{
                    p: 1.15,
                    borderRadius: '12px',
                    border: `1.5px solid ${active ? p.tones.brand.fg : p.border}`,
                    bgcolor: active ? p.tones.brand.bg : p.surfaceSubtle,
                    textAlign: 'start',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'flex-start',
                    gap: 1,
                  }}
                >
                  <Iconify
                    icon={item.icon}
                    width={20}
                    sx={{ color: active ? p.tones.brand.fg : p.textSecondary, flexShrink: 0 }}
                  />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={800} noWrap sx={{ color: p.textPrimary }}>
                      {item.title}
                    </Typography>
                    <Typography variant="caption" noWrap sx={{ color: p.textSecondary, display: 'block' }}>
                      {item.subtitle}
                    </Typography>
                  </Box>
                </ButtonBase>
              );
            })}
          </Box>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
            <Button
              variant="contained"
              fullWidth
              onClick={() => setPreviewOpen(true)}
              startIcon={<Iconify icon="ph:printer-fill" width={18} />}
              sx={{ ...precisionPrimaryButtonSx(p), minHeight: 46 }}
            >
              پیش‌نمایش و چاپ / PDF
            </Button>

            <Button
              variant="outlined"
              fullWidth
              onClick={handleDownloadXlsx}
              startIcon={<Iconify icon="ph:download-simple-fill" width={18} />}
              sx={{
                ...precisionSecondaryButtonSx(p),
                minHeight: 46,
                borderColor: p.tones.success.border,
                color: p.tones.success.fg,
              }}
            >
              دانلود Excel (.xlsx)
            </Button>
          </Stack>
        </Stack>
      </Card>

      {/* Print Preview Modal */}
      <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} fullWidth maxWidth="md" dir="rtl" scroll="paper">
        <Box sx={{ display: { xs: 'flex', sm: 'none' }, justifyContent: 'center', pt: 1 }}>
          <Box sx={{ width: 36, height: 4, borderRadius: 99, bgcolor: p.borderStrong }} />
        </Box>
        <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>پیش‌نمایش گزارش استاندارد ORBIT LAB</span>
          <IconButton size="small" onClick={() => setPreviewOpen(false)} aria-label="بستن">
            <Iconify icon="ph:x" width={18} />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ bgcolor: '#f1f5f9', p: { xs: 1, sm: 2.5 } }}>
          <style>{PRINTABLE_REPORT_CSS}</style>
          <Box
            sx={{
              bgcolor: '#fff',
              borderRadius: '8px',
              boxShadow: '0 4px 20px rgba(0,0,0,0.08)',
              overflow: 'hidden',
            }}
            dangerouslySetInnerHTML={{ __html: printableHtml }}
          />
        </DialogContent>
        <DialogActions
          sx={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 1,
            px: 2,
            py: 1.5,
            borderTop: `1px solid ${p.border}`,
          }}
        >
          <Button
            variant="outlined"
            fullWidth
            onClick={() => void handleDownloadPrintableHtml()}
            startIcon={<Iconify icon="ph:download-simple-fill" width={17} />}
            sx={{ ...precisionSecondaryButtonSx(p), minHeight: 44, fontSize: 13, whiteSpace: 'nowrap' }}
          >
            ذخیره فایل چاپی
          </Button>
          <Button
            variant="contained"
            fullWidth
            onClick={handlePrint}
            startIcon={<Iconify icon="ph:printer-fill" width={17} />}
            sx={{ ...precisionPrimaryButtonSx(p), minHeight: 44, fontSize: 13, whiteSpace: 'nowrap', m: '0 !important' }}
          >
            چاپ / ذخیره PDF
          </Button>
        </DialogActions>
      </Dialog>

      {/* Dedicated A4 Print Portal directly on body to bypass fixed AppShell overflow */}
      {typeof document !== 'undefined' &&
        previewOpen &&
        createPortal(
          <div id="orbit-print-root">
            <style>{PRINTABLE_REPORT_CSS}</style>
            <div dangerouslySetInnerHTML={{ __html: printableHtml }} />
          </div>,
          document.body,
        )}
    </>
  );
}
