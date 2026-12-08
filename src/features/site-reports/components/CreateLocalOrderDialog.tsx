import React, { useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import MenuItem from '@mui/material/MenuItem';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { toast } from 'sonner';

import { Iconify } from '@/components/ui/iconify';
import { PUMP_TYPE_OPTIONS } from '@/features/orders/constants/pump-types';
import { useTenantPageTheme } from '@/features/tenant-panel/context/tenant-theme-context';
import { getPrecisionPalette, precisionPrimaryButtonSx } from '@/shared/theme/precision-ui';
import { siteReportsApi } from '../api/siteReportsApi';
import type { SiteAssignment } from '../types';

const CONCRETE_GRADES = ['C20', 'C25', 'C30', 'C35', 'C40', 'C45', 'C50'];

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (assignment: SiteAssignment) => void;
}

export function CreateLocalOrderDialog({ open, onClose, onCreated }: Props) {
  const { isDark } = useTenantPageTheme();
  const p = getPrecisionPalette(isDark);

  const [customerName, setCustomerName] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [concreteGrade, setConcreteGrade] = useState('C30');
  const [slumpMm, setSlumpMm] = useState('120');
  const [volumeM3, setVolumeM3] = useState('40');
  const [pumpType, setPumpType] = useState('GROUND');
  const [scheduledTime, setScheduledTime] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setCustomerName('');
    setOrderNumber('');
    setDestinationAddress('');
    setConcreteGrade('C30');
    setSlumpMm('120');
    setVolumeM3('40');
    setPumpType('GROUND');
    setScheduledTime('');
    setNotes('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      toast.error('نام کارفرما یا پروژه الزامی است');
      return;
    }

    setSaving(true);
    try {
      const created = await siteReportsApi.createLocalOrder({
        orderNumber: orderNumber.trim() || undefined,
        customerName: customerName.trim(),
        destinationAddress: destinationAddress.trim() || undefined,
        concreteGrade,
        slumpMm: Number(slumpMm) > 0 ? Number(slumpMm) : undefined,
        volumeM3: Number(volumeM3) > 0 ? Number(volumeM3) : undefined,
        pumpType,
        scheduledTime: scheduledTime.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success('سفارش جدید با موفقیت ثبت شد');
      resetForm();
      onCreated(created);
      onClose();
    } catch {
      toast.error('خطا در ثبت سفارش');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="xs" dir="rtl" scroll="paper">
      <DialogTitle sx={{ fontWeight: 800, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Iconify icon="ph:plus-circle-fill" width={22} sx={{ color: p.tones.brand.fg }} />
        ثبت سفارش / مأموریت جدید
      </DialogTitle>
      <DialogContent>
        <Stack component="form" id="create-local-order-form" onSubmit={handleSubmit} spacing={1.75} sx={{ mt: 1 }}>
          <TextField
            label="نام کارفرما یا پروژه *"
            placeholder="مثلاً: پروژه برج سپهر - شرکت پارس"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            fullWidth
            required
          />
          <Stack direction="row" spacing={1.25}>
            <TextField
              label="شماره سفارش (اختیاری)"
              placeholder="خودکار"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              fullWidth
              inputProps={{ dir: 'ltr' }}
            />
            <TextField
              label="ساعت مقرر"
              placeholder="مثلاً 09:30"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              fullWidth
              inputProps={{ dir: 'ltr' }}
            />
          </Stack>
          <Stack direction="row" spacing={1.25}>
            <TextField
              select
              label="رده بتن"
              value={concreteGrade}
              onChange={(e) => setConcreteGrade(e.target.value)}
              fullWidth
            >
              {CONCRETE_GRADES.map((g) => (
                <MenuItem key={g} value={g}>
                  {g}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="نوع پمپ"
              value={pumpType}
              onChange={(e) => setPumpType(e.target.value)}
              fullWidth
            >
              {PUMP_TYPE_OPTIONS.map((opt) => (
                <MenuItem key={opt.value} value={opt.value}>
                  {opt.label}
                </MenuItem>
              ))}
            </TextField>
          </Stack>
          <Stack direction="row" spacing={1.25}>
            <TextField
              label="حجم بتن (m³)"
              type="number"
              value={volumeM3}
              onChange={(e) => setVolumeM3(e.target.value)}
              fullWidth
              inputProps={{ dir: 'ltr', min: 1, step: '0.5' }}
            />
            <TextField
              label="اسلامپ هدف (mm)"
              type="number"
              value={slumpMm}
              onChange={(e) => setSlumpMm(e.target.value)}
              fullWidth
              inputProps={{ dir: 'ltr', min: 0, step: '5' }}
            />
          </Stack>
          <TextField
            label="آدرس محل پروژه"
            value={destinationAddress}
            onChange={(e) => setDestinationAddress(e.target.value)}
            fullWidth
          />
          <TextField
            label="توضیحات / دستورالعمل آزمایشگاه"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            multiline
            rows={2}
            fullWidth
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={saving}>
          انصراف
        </Button>
        <Button
          type="submit"
          form="create-local-order-form"
          variant="contained"
          disabled={saving}
          sx={{ ...precisionPrimaryButtonSx(p), px: 2.5 }}
        >
          ثبت سفارش
        </Button>
      </DialogActions>
    </Dialog>
  );
}
