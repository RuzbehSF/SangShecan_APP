import { SalesWorkflowStatus } from '@/features/orders/constants/order-workflow';

export type PrecisionTone =
  | 'brand'
  | 'success'
  | 'warning'
  | 'danger'
  | 'live'
  | 'neutral';

export interface PrecisionToneToken {
  fg: string;
  bg: string;
  dot: string;
  area: string;
  border: string;
  hover?: string;
}

export interface PrecisionBrandToken extends PrecisionToneToken {
  pressed: string;
  bgHover: string;
  solid: string;
  onSolid: string;
  tint: string;
}

export interface PrecisionInteractionTokens {
  focusRing: string;
  focusGap: string;
  selection: string;
  scrollbarThumb: string;
  scrollbarThumbHover: string;
}

export interface PrecisionChartTokens {
  series: readonly [string, string, string, string];
  grid: string;
  axis: string;
  ringTrack: string;
  segmentGap: string;
  heatRamp: readonly [string, string, string, string, string];
}

export interface PrecisionPalette {
  isDark: boolean;
  canvas: string;
  surface: string;
  surfaceSubtle: string;
  surfaceHover: string;
  surfaceActive: string;
  surfaceRaised: string;
  overlay: string;
  border: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textDisabled: string;
  ctaBg: string;
  ctaHover: string;
  ctaText: string;
  inverseBg: string;
  inverseText: string;
  cardShadow: string;
  popoverShadow: string;
  brand: PrecisionBrandToken;
  interaction: PrecisionInteractionTokens;
  chart: PrecisionChartTokens;
  tones: Record<PrecisionTone, PrecisionToneToken>;
}

const LIGHT_BRAND: PrecisionBrandToken = {
  fg: '#3B5BDB',
  hover: '#2F49B8',
  pressed: '#263C99',
  bg: '#EEF2FF',
  bgHover: '#E0E7FF',
  dot: '#3B5BDB',
  area: '#3B5BDB',
  border: 'rgba(59, 91, 219, 0.28)',
  solid: '#3B5BDB',
  onSolid: '#FFFFFF',
  tint: '#8FA5EE',
};

const DARK_BRAND: PrecisionBrandToken = {
  fg: '#8CA8FF',
  hover: '#A3B9FF',
  pressed: '#B8C9FF',
  bg: 'rgba(140, 168, 255, 0.14)',
  bgHover: 'rgba(140, 168, 255, 0.22)',
  dot: '#8CA8FF',
  area: '#8CA8FF',
  border: 'rgba(140, 168, 255, 0.30)',
  solid: '#8CA8FF',
  onSolid: '#101010',
  tint: '#5C78D6',
};

export const precisionLight: PrecisionPalette = {
  isDark: false,
  canvas: '#F5F6F8',
  surface: '#FFFFFF',
  surfaceSubtle: '#F9FAFB',
  surfaceHover: '#F2F4F7',
  surfaceActive: '#EAECF0',
  surfaceRaised: '#FFFFFF',
  overlay: 'rgba(16, 24, 40, 0.45)',
  border: '#E4E7EC',
  borderStrong: '#CBD2DC',
  textPrimary: '#111315',
  textSecondary: '#525866',
  textMuted: '#667085',
  textDisabled: '#98A2B3',
  ctaBg: '#111315',
  ctaHover: '#1F2329',
  ctaText: '#FFFFFF',
  inverseBg: '#111315',
  inverseText: '#F3F4F6',
  cardShadow: '0 1px 2px rgba(16, 24, 40, 0.04)',
  popoverShadow: '0 12px 32px rgba(16, 24, 40, 0.12), 0 2px 6px rgba(16, 24, 40, 0.06)',
  brand: LIGHT_BRAND,
  interaction: {
    focusRing: '#3B5BDB',
    focusGap: '#FFFFFF',
    selection: 'rgba(59, 91, 219, 0.18)',
    scrollbarThumb: '#CBD2DC',
    scrollbarThumbHover: '#667085',
  },
  chart: {
    series: ['#3B5BDB', '#8FA5EE', '#667085', '#A9B1BF'],
    grid: '#E4E7EC',
    axis: '#667085',
    ringTrack: '#E4E7EC',
    segmentGap: '#FFFFFF',
    heatRamp: ['#EEF2FF', '#D5DEFA', '#A9BBF2', '#6F89E8', '#3B5BDB'],
  },
  tones: {
    brand: LIGHT_BRAND,
    success: {
      fg: '#067647',
      bg: '#ECFDF3',
      dot: '#12B76A',
      area: '#12B76A',
      border: 'rgba(18, 183, 106, 0.28)',
    },
    warning: {
      fg: '#B54708',
      bg: '#FFFAEB',
      dot: '#F79009',
      area: '#F79009',
      border: 'rgba(247, 144, 9, 0.28)',
    },
    danger: {
      fg: '#B42318',
      bg: '#FEF3F2',
      dot: '#F04438',
      area: '#F04438',
      border: 'rgba(240, 68, 56, 0.28)',
    },
    live: {
      fg: '#026AA2',
      bg: '#F0F9FF',
      dot: '#0BA5EC',
      area: '#0BA5EC',
      border: 'rgba(11, 165, 236, 0.28)',
    },
    neutral: {
      fg: '#475467',
      bg: '#F2F4F7',
      dot: '#98A2B3',
      area: '#98A2B3',
      border: '#D0D5DD',
    },
  },
};

export const precisionDark: PrecisionPalette = {
  isDark: true,
  canvas: '#101010',
  surface: '#181818',
  surfaceSubtle: '#202020',
  surfaceHover: '#262626',
  surfaceActive: '#2E2E2E',
  surfaceRaised: '#1E1E1E',
  overlay: 'rgba(0, 0, 0, 0.68)',
  border: '#2A2A2A',
  borderStrong: '#3C3C3C',
  textPrimary: '#F5F5F5',
  textSecondary: '#B3B3B3',
  textMuted: '#8E8E8E',
  textDisabled: '#585858',
  ctaBg: '#F5F5F5',
  ctaHover: '#E0E0E0',
  ctaText: '#101010',
  inverseBg: '#F5F5F5',
  inverseText: '#101010',
  cardShadow: 'none',
  popoverShadow: '0 12px 32px rgba(0, 0, 0, 0.65)',
  brand: DARK_BRAND,
  interaction: {
    focusRing: '#8CA8FF',
    focusGap: '#181818',
    selection: 'rgba(140, 168, 255, 0.26)',
    scrollbarThumb: '#3C3C3C',
    scrollbarThumbHover: '#8E8E8E',
  },
  chart: {
    series: ['#8CA8FF', '#99FFE4', '#B3B3B3', '#6E6E6E'],
    grid: '#2A2A2A',
    axis: '#8E8E8E',
    ringTrack: '#2A2A2A',
    segmentGap: '#181818',
    heatRamp: [
      'rgba(140, 168, 255, 0.10)',
      'rgba(140, 168, 255, 0.24)',
      'rgba(140, 168, 255, 0.42)',
      'rgba(140, 168, 255, 0.68)',
      'rgba(140, 168, 255, 1)',
    ],
  },
  tones: {
    brand: DARK_BRAND,
    success: {
      fg: '#99FFE4',
      bg: 'rgba(153, 255, 228, 0.14)',
      dot: '#5CE6C4',
      area: '#99FFE4',
      border: 'rgba(153, 255, 228, 0.28)',
    },
    warning: {
      fg: '#FFC799',
      bg: 'rgba(255, 199, 153, 0.14)',
      dot: '#FFA966',
      area: '#D9A070',
      border: 'rgba(255, 199, 153, 0.28)',
    },
    danger: {
      fg: '#FF8080',
      bg: 'rgba(255, 128, 128, 0.14)',
      dot: '#FF5C5C',
      area: '#C86464',
      border: 'rgba(255, 128, 128, 0.28)',
    },
    live: {
      fg: '#99FFE4',
      bg: 'rgba(153, 255, 228, 0.14)',
      dot: '#5CE6C4',
      area: '#52B89E',
      border: 'rgba(153, 255, 228, 0.28)',
    },
    neutral: {
      fg: '#B3B3B3',
      bg: 'rgba(179, 179, 179, 0.12)',
      dot: '#8E8E8E',
      area: '#6E6E6E',
      border: 'rgba(179, 179, 179, 0.24)',
    },
  },
};

export function getPrecisionPalette(isDark: boolean): PrecisionPalette {
  return isDark ? precisionDark : precisionLight;
}

/** Subtle cosmic gradient canvas background (inspired by the ORBIT login panel) for both themes. */
export function getPrecisionCanvasBackground(isDark: boolean): string {
  return isDark
    ? [
        'radial-gradient(ellipse at 24% 26%, rgba(140, 168, 255, 0.14) 0%, rgba(140, 168, 255, 0) 56%)',
        'radial-gradient(ellipse at 80% 78%, rgba(59, 91, 219, 0.10) 0%, rgba(59, 91, 219, 0) 50%)',
        'linear-gradient(155deg, #14161A 0%, #101010 60%, #0C0D10 100%)',
      ].join(', ')
    : [
        'radial-gradient(ellipse at 24% 26%, rgba(59, 91, 219, 0.08) 0%, rgba(59, 91, 219, 0) 56%)',
        'radial-gradient(ellipse at 80% 78%, rgba(108, 140, 255, 0.06) 0%, rgba(108, 140, 255, 0) 50%)',
        'linear-gradient(155deg, #F8FAFC 0%, #F5F6F8 60%, #EEF2F7 100%)',
      ].join(', ');
}

export type DeltaPolarity = 'upIsGood' | 'upIsBad' | 'none';

export function deltaTone(delta: number, polarity: DeltaPolarity): PrecisionTone {
  if (delta === 0 || polarity === 'none') return 'neutral';
  const isGood = polarity === 'upIsGood' ? delta > 0 : delta < 0;
  return isGood ? 'success' : 'danger';
}

export const statusTone = {
  // سفارش و تولید
  draft: 'neutral',
  registered: 'neutral',
  pendingProduction: 'neutral',
  batching: 'live',
  inTransit: 'live',
  discharging: 'live',
  delivered: 'success',
  delayed: 'warning',
  needsCorrection: 'warning',
  cancelled: 'danger',
  rejected: 'danger',
  batchingHalted: 'danger',
  // آزمایشگاه
  sampleInTest: 'live',
  testPassed: 'success',
  testFailed: 'danger',
  slumpOutOfRange: 'danger',
  // انبار
  stockOk: 'neutral',
  stockNearLimit: 'warning',
  shortage: 'danger',
} as const satisfies Record<string, Exclude<PrecisionTone, 'brand'>>;

export type StatusToneKey = keyof typeof statusTone;

export type PrecisionDensity = 'standard' | 'control-room';

export function getPrecisionDensityTokens(density: PrecisionDensity = 'standard') {
  if (density === 'control-room') {
    return {
      minTouchTarget: 48,
      touchGap: 8,
      bodyFontSize: 14,
      unitFontSize: 13,
      kpiFontSize: 32,
    } as const;
  }
  return {
    minTouchTarget: 40,
    touchGap: 6,
    bodyFontSize: 13.5,
    unitFontSize: 11.5,
    kpiFontSize: 24,
  } as const;
}

const DANGER_STATUSES = new Set<string>([
  SalesWorkflowStatus.REJECTED,
  SalesWorkflowStatus.LAB_REJECTED,
  SalesWorkflowStatus.CANCELLED,
  SalesWorkflowStatus.PRODUCTION_PLAN_BLOCKED,
  SalesWorkflowStatus.INVENTORY_SHORTAGE,
]);

const WARNING_STATUSES = new Set<string>([
  SalesWorkflowStatus.NEEDS_CORRECTION,
  SalesWorkflowStatus.MATERIAL_REQUIREMENT_NEEDS_CORRECTION,
  SalesWorkflowStatus.MIX_DESIGN_NEEDS_CORRECTION,
]);

const SUCCESS_STATUSES = new Set<string>([
  SalesWorkflowStatus.APPROVED_FOR_PLANNING,
  SalesWorkflowStatus.SCHEDULED,
  SalesWorkflowStatus.MATERIAL_REQUIREMENT_APPROVED,
  SalesWorkflowStatus.MIX_DESIGN_APPROVED,
  SalesWorkflowStatus.INVENTORY_RESERVED,
  SalesWorkflowStatus.PRODUCTION_PLANNED,
  SalesWorkflowStatus.PRODUCTION_JOBS_PREPARED,
  SalesWorkflowStatus.READY_FOR_DISPATCH_PLANNING,
]);

export function mapSalesStatusToPrecisionTone(
  status?: string | null,
): PrecisionTone {
  if (!status || status === SalesWorkflowStatus.DRAFT) return 'neutral';
  if (DANGER_STATUSES.has(status)) return 'danger';
  if (WARNING_STATUSES.has(status)) return 'warning';
  if (SUCCESS_STATUSES.has(status)) return 'success';
  return 'live';
}

export function precisionFocusRingSx(p: PrecisionPalette) {
  return {
    '&:focus-visible': {
      outline: `2px solid ${p.interaction.focusRing}`,
      outlineOffset: '2px',
    },
  };
}

/** Soft chrome palette for mobile header (matches light/dark content tone without harsh inversion). */
export function getPrecisionChromePalette(isDark: boolean) {
  return isDark
    ? {
        bg: '#161616',
        border: '#2A2A2A',
        text: '#F5F5F5',
        textMuted: '#B3B3B3',
        hoverBg: '#262626',
        activeBg: 'rgba(140, 168, 255, 0.14)',
        activeBorder: 'transparent',
        activeText: '#F5F5F5',
        activeIcon: '#8CA8FF',
        tooltipBg: '#202020',
        tooltipText: '#F5F5F5',
        controlBg: '#202020',
        focusBorder: '#8CA8FF',
      }
    : {
        bg: '#FFFFFF',
        border: '#E4E7EC',
        text: '#111315',
        textMuted: '#667085',
        hoverBg: '#F2F4F7',
        activeBg: '#EEF2FF',
        activeBorder: 'transparent',
        activeText: '#111315',
        activeIcon: '#3B5BDB',
        tooltipBg: '#111315',
        tooltipText: '#FFFFFF',
        controlBg: '#F5F6F8',
        focusBorder: '#3B5BDB',
      };
}

/** Sidebar palette: high-contrast dark rail in Light mode; softly elevated slate in Dark mode. */
export function getPrecisionSidebarPalette(isDark: boolean, isRtl = true) {
  const fadeDir = isRtl ? '270deg' : '90deg';
  return isDark
    ? {
        bg: '#161616',
        border: '#2A2A2A',
        text: '#F5F5F5',
        textMuted: '#B3B3B3',
        hoverBg: 'rgba(255, 255, 255, 0.06)',
        activeBgFade: `linear-gradient(${fadeDir}, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.04) 55%, rgba(255, 255, 255, 0) 100%)`,
        activeCollapsedBg: 'rgba(255, 255, 255, 0.12)',
        activeText: '#FFFFFF',
        activeIcon: '#FFFFFF',
        tooltipBg: '#202020',
        tooltipText: '#F5F5F5',
        controlBg: '#202020',
      }
    : {
        bg: '#1F2329',
        border: 'rgba(255, 255, 255, 0.10)',
        text: '#F5F6F8',
        textMuted: '#B0B7C3',
        hoverBg: 'rgba(255, 255, 255, 0.07)',
        activeBgFade: `linear-gradient(${fadeDir}, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.05) 55%, rgba(255, 255, 255, 0) 100%)`,
        activeCollapsedBg: 'rgba(255, 255, 255, 0.14)',
        activeText: '#FFFFFF',
        activeIcon: '#FFFFFF',
        tooltipBg: '#181B20',
        tooltipText: '#FFFFFF',
        controlBg: '#2A2F38',
      };
}

export function precisionCountBadgeSx(p: PrecisionPalette) {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 20,
    height: 20,
    px: 0.75,
    borderRadius: '999px',
    bgcolor: p.ctaBg,
    color: p.ctaText,
    fontSize: 11,
    fontWeight: 700,
    fontVariantNumeric: 'tabular-nums',
    lineHeight: 1,
  };
}

export function precisionAvatarSx(p: PrecisionPalette) {
  return {
    bgcolor: p.surfaceHover,
    color: p.textSecondary,
    border: `1px solid ${p.border}`,
    fontWeight: 700,
  };
}

export function precisionPrimaryButtonSx(p: PrecisionPalette) {
  return {
    '&, &.MuiButton-root, &.MuiButton-containedPrimary': {
      borderRadius: '8px !important',
      backgroundColor: p.ctaBg,
      color: p.ctaText,
      backgroundImage: 'none',
      boxShadow: 'none',
      fontWeight: 700,
      '&:hover': {
        backgroundColor: p.ctaHover,
        backgroundImage: 'none',
        boxShadow: 'none',
      },
      '&:focus-visible': {
        outline: `2px solid ${p.interaction.focusRing}`,
        outlineOffset: '2px',
      },
      '&.Mui-disabled': {
        opacity: 0.45,
        backgroundColor: p.ctaBg,
        color: p.ctaText,
      },
    },
  };
}

export function precisionSecondaryButtonSx(p: PrecisionPalette) {
  return {
    '&, &.MuiButton-root, &.MuiButton-outlined': {
      borderRadius: '8px !important',
      borderColor: p.border,
      backgroundColor: p.surface,
      color: p.textSecondary,
      boxShadow: 'none',
      fontWeight: 600,
      '&:hover': {
        borderColor: p.borderStrong,
        backgroundColor: p.surfaceHover,
        color: p.textPrimary,
        boxShadow: 'none',
      },
      '&:active': {
        backgroundColor: p.surfaceActive,
      },
      '&:focus-visible': {
        outline: `2px solid ${p.interaction.focusRing}`,
        outlineOffset: '2px',
      },
    },
  };
}

export function precisionBrandChipButtonSx(
  p: PrecisionPalette,
  active: boolean,
) {
  return {
    px: 1.25,
    py: 0.45,
    borderRadius: '7px',
    fontSize: 12,
    fontWeight: active ? 700 : 600,
    bgcolor: active ? p.brand.bg : 'transparent',
    color: active ? p.brand.fg : p.textSecondary,
    border: `1px solid ${active ? p.brand.border : p.border}`,
    transition: 'all 0.12s ease',
    '&:hover': {
      bgcolor: active ? p.brand.bgHover : p.surfaceHover,
    },
    '&:active': {
      bgcolor: active ? p.brand.bgHover : p.surfaceActive,
    },
    '&:focus-visible': {
      outline: `2px solid ${p.interaction.focusRing}`,
      outlineOffset: '2px',
    },
  };
}
