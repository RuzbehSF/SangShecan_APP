'use client';

import React, { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Popover from '@mui/material/Popover';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { DatePicker, DatePickerProps } from '@mui/x-date-pickers/DatePicker';
import { DateTimePicker, DateTimePickerProps } from '@mui/x-date-pickers/DateTimePicker';
import { TimePickerProps } from '@mui/x-date-pickers/TimePicker';
import { SxProps, Theme, alpha, useTheme } from '@mui/material/styles';
import { Iconify } from '@/components/ui/iconify';

export interface ShamsiDatePickerProps {
  label?: string;
  value?: string | Date | null;
  onChange: (isoDate: string, dateObj: Date | null) => void;
  fullWidth?: boolean;
  size?: 'small' | 'medium';
  disabled?: boolean;
  required?: boolean;
  error?: boolean;
  helperText?: string;
  minDate?: Date;
  maxDate?: Date;
  sx?: SxProps<Theme>;
  slotProps?: DatePickerProps<any>['slotProps'];
  placeholder?: string;
}

export interface ShamsiDateTimePickerProps {
  label?: string;
  value?: string | Date | null;
  onChange: (isoDateTime: string, dateObj: Date | null) => void;
  fullWidth?: boolean;
  size?: 'small' | 'medium';
  disabled?: boolean;
  required?: boolean;
  error?: boolean;
  helperText?: string;
  minDate?: Date;
  maxDate?: Date;
  sx?: SxProps<Theme>;
  slotProps?: DateTimePickerProps<any>['slotProps'];
}

export interface ShamsiTimePickerProps {
  label?: string;
  value?: string | null;
  onChange: (time: string) => void;
  fullWidth?: boolean;
  size?: 'small' | 'medium';
  disabled?: boolean;
  required?: boolean;
  error?: boolean;
  helperText?: string;
  sx?: SxProps<Theme>;
  slotProps?: TimePickerProps<any>['slotProps'];
}

/**
 * Safely parse a date string or Date object into a local Date at 12:00:00
 * to eliminate timezone boundaries / off-by-one day bugs.
 */
export function parseIsoDateSafely(value?: string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) {
      const [, y, m, d] = match;
      return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Safely parse a datetime string or Date object preserving local hours and minutes.
 */
export function parseIsoDateTimeSafely(value?: string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
    if (match) {
      const [, y, m, d, hh, mm] = match;
      return new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), 0);
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/**
 * Format a Date object to YYYY-MM-DD Gregorian string for backend APIs.
 */
export function formatDateToIsoString(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Format a Date object to YYYY-MM-DDTHH:mm Gregorian string for backend APIs.
 */
export function formatDateTimeToIsoString(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * ShamsiDatePicker:
 * A drop-in Jalali/Shamsi date picker component that seamlessly binds
 * to ISO date strings (e.g. "2026-10-13") or Date objects, while rendering
 * 100% Shamsi calendar, months, years, and Persian RTL numbering in the UI.
 */
export function ShamsiDatePicker({
  label,
  value,
  onChange,
  fullWidth = true,
  size = 'small',
  disabled = false,
  required = false,
  error = false,
  helperText,
  minDate,
  maxDate,
  sx,
  slotProps,
}: ShamsiDatePickerProps) {
  const parsedValue = useMemo(() => parseIsoDateSafely(value), [value]);

  const handleChange = (newValue: any) => {
    if (!newValue) {
      onChange('', null);
      return;
    }
    const dateObj =
      typeof newValue.toDate === 'function'
        ? newValue.toDate()
        : newValue instanceof Date
          ? newValue
          : new Date(newValue);

    if (!dateObj || Number.isNaN(dateObj.getTime())) {
      onChange('', null);
      return;
    }
    const isoString = formatDateToIsoString(dateObj);
    onChange(isoString, dateObj);
  };

  return (
    <DatePicker
      label={label}
      value={parsedValue}
      onChange={handleChange}
      disabled={disabled}
      minDate={minDate}
      maxDate={maxDate}
      sx={sx}
      slotProps={{
        ...slotProps,
        textField: {
          fullWidth,
          size,
          required,
          error,
          helperText,
          ...slotProps?.textField,
        },
      }}
    />
  );
}

/**
 * ShamsiDateTimePicker:
 * A drop-in Jalali/Shamsi datetime picker component combining Persian
 * calendar picker and time picker with ISO string binding.
 */
export function ShamsiDateTimePicker({
  label,
  value,
  onChange,
  fullWidth = true,
  size = 'small',
  disabled = false,
  required = false,
  error = false,
  helperText,
  minDate,
  maxDate,
  sx,
  slotProps,
}: ShamsiDateTimePickerProps) {
  const parsedValue = useMemo(() => parseIsoDateTimeSafely(value), [value]);

  const handleChange = (newValue: any) => {
    if (!newValue) {
      onChange('', null);
      return;
    }
    const dateObj =
      typeof newValue.toDate === 'function'
        ? newValue.toDate()
        : newValue instanceof Date
          ? newValue
          : new Date(newValue);

    if (!dateObj || Number.isNaN(dateObj.getTime())) {
      onChange('', null);
      return;
    }
    const isoString = formatDateTimeToIsoString(dateObj);
    onChange(isoString, dateObj);
  };

  return (
    <DateTimePicker
      label={label}
      value={parsedValue}
      onChange={handleChange}
      ampm={false}
      format="yyyy/MM/dd HH:mm"
      disabled={disabled}
      minDate={minDate}
      maxDate={maxDate}
      sx={sx}
      slotProps={{
        ...slotProps,
        textField: {
          fullWidth,
          size,
          required,
          error,
          helperText,
          ...slotProps?.textField,
        },
      }}
    />
  );
}

const QUICK_TIME_PRESETS = ['06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'];
const HOURS_LIST = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_LIST = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55'];

function toFaDigits(str: string): string {
  return str.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

function parseTimeParts(value?: string | null): { hour: string; minute: string } {
  const match = value?.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return { hour: '08', minute: '00' };
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return {
    hour: String(h).padStart(2, '0'),
    minute: String(m).padStart(2, '0'),
  };
}

export function ShamsiTimePicker({
  label,
  value,
  onChange,
  fullWidth = true,
  size = 'small',
  disabled = false,
  required = false,
  error = false,
  helperText,
  sx,
  slotProps,
}: ShamsiTimePickerProps) {
  const theme = useTheme();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const open = Boolean(anchorEl) && !disabled;

  const hasValue = Boolean(value?.trim());
  const { hour, minute } = useMemo(() => parseTimeParts(value), [value]);

  const handleOpen = (e: React.MouseEvent<HTMLElement>) => {
    if (disabled) return;
    setAnchorEl(e.currentTarget);
  };

  const handleClose = () => setAnchorEl(null);

  const selectHour = (h: string) => {
    onChange(`${h}:${minute}`);
  };

  const selectMinute = (m: string) => {
    onChange(`${hour}:${m}`);
    handleClose();
  };

  const selectPreset = (preset: string) => {
    onChange(preset);
    handleClose();
  };

  const mergedTextFieldProps = slotProps?.textField as Record<string, any> | undefined;

  return (
    <>
      <TextField
        label={label}
        value={hasValue ? toFaDigits(`${hour}:${minute}`) : ''}
        placeholder="انتخاب ساعت"
        fullWidth={fullWidth}
        size={size}
        disabled={disabled}
        required={required}
        error={error}
        helperText={helperText}
        onClick={handleOpen}
        sx={[
          { cursor: disabled ? 'default' : 'pointer' },
          ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
        ]}
        {...mergedTextFieldProps}
        slotProps={{
          input: {
            readOnly: true,
            sx: { cursor: disabled ? 'default' : 'pointer', fontWeight: hasValue ? 700 : 400 },
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  size="small"
                  edge="end"
                  disabled={disabled}
                  aria-label="باز کردن انتخاب ساعت"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpen(e);
                  }}
                >
                  <Iconify icon="ph:clock-fill" width={19} />
                </IconButton>
              </InputAdornment>
            ),
          },
        }}
      />

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={handleClose}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            dir: 'rtl',
            sx: {
              mt: 1,
              p: 2,
              width: 300,
              maxWidth: 'calc(100vw - 24px)',
              borderRadius: 3,
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: theme.shadows[12],
            },
          },
        }}
      >
        <Stack spacing={1.5}>
          {/* Header & Selected Preview */}
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
              ساعت تحویل
            </Typography>
            <Box
              sx={{
                px: 1.5,
                py: 0.4,
                borderRadius: 999,
                bgcolor: alpha(theme.palette.primary.main, 0.12),
                color: 'primary.main',
                fontWeight: 900,
                fontSize: 15,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {toFaDigits(`${hour}:${minute}`)}
            </Box>
          </Stack>

          {/* Quick Presets */}
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, fontWeight: 600 }}>
              انتخاب سریع
            </Typography>
            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
              {QUICK_TIME_PRESETS.map((preset) => {
                const active = hasValue && `${hour}:${minute}` === preset;
                return (
                  <Chip
                    key={preset}
                    size="small"
                    label={toFaDigits(preset)}
                    clickable
                    color={active ? 'primary' : 'default'}
                    variant={active ? 'filled' : 'outlined'}
                    onClick={() => selectPreset(preset)}
                    sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
                  />
                );
              })}
            </Stack>
          </Box>

          {/* Hours Grid (00-23) */}
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, fontWeight: 600 }}>
              ساعت
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 0.5 }}>
              {HOURS_LIST.map((h) => {
                const active = hour === h;
                return (
                  <Button
                    key={h}
                    size="small"
                    variant={active ? 'contained' : 'text'}
                    color={active ? 'primary' : 'inherit'}
                    onClick={() => selectHour(h)}
                    sx={{
                      minWidth: 0,
                      minHeight: 32,
                      p: 0,
                      borderRadius: 999,
                      fontWeight: active ? 800 : 600,
                      fontSize: 12.5,
                      fontVariantNumeric: 'tabular-nums',
                      bgcolor: active ? undefined : alpha(theme.palette.text.primary, 0.04),
                    }}
                  >
                    {toFaDigits(h)}
                  </Button>
                );
              })}
            </Box>
          </Box>

          {/* Minutes Grid (00-55 step 5) */}
          <Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75, fontWeight: 600 }}>
              دقیقه
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 0.5 }}>
              {MINUTES_LIST.map((m) => {
                const active = minute === m;
                return (
                  <Button
                    key={m}
                    size="small"
                    variant={active ? 'contained' : 'text'}
                    color={active ? 'primary' : 'inherit'}
                    onClick={() => selectMinute(m)}
                    sx={{
                      minWidth: 0,
                      minHeight: 32,
                      p: 0,
                      borderRadius: 999,
                      fontWeight: active ? 800 : 600,
                      fontSize: 12.5,
                      fontVariantNumeric: 'tabular-nums',
                      bgcolor: active ? undefined : alpha(theme.palette.text.primary, 0.04),
                    }}
                  >
                    {toFaDigits(m)}
                  </Button>
                );
              })}
            </Box>
          </Box>
        </Stack>
      </Popover>
    </>
  );
}

export default ShamsiDatePicker;
