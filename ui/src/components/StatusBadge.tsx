import React from 'react';
import { AlertTriangle, CheckCircle2, HelpCircle, MinusCircle, XCircle } from 'lucide-react';
import type { FlagStatus } from '../types';

export const StatusBadge: React.FC<{
  status: FlagStatus | 'REVIEW_REQUIRED' | 'READY_FOR_HUMAN_REVIEW';
  compact?: boolean;
}> = ({ status, compact }) => {
  const map = {
    MATCH: {
      bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      icon: CheckCircle2,
      label: 'Matches',
    },
    READY_FOR_HUMAN_REVIEW: {
      bg: 'bg-emerald-50 text-emerald-800 border-emerald-300',
      icon: CheckCircle2,
      label: 'All Good',
    },
    CONFLICT: {
      bg: 'bg-red-50 text-red-800 border-red-200',
      icon: XCircle,
      label: 'Mismatch',
    },
    REVIEW_REQUIRED: {
      bg: 'bg-red-50 text-red-800 border-red-300',
      icon: AlertTriangle,
      label: 'Needs Check',
    },
    MISSING: {
      bg: 'bg-rose-50 text-rose-800 border-rose-200',
      icon: MinusCircle,
      label: 'Missing',
    },
    UNCERTAIN: {
      bg: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: HelpCircle,
      label: 'Unclear',
    },
    NOT_APPLICABLE: {
      bg: 'bg-slate-100 text-slate-600 border-slate-200',
      icon: MinusCircle,
      label: 'N/A',
    },
  } as const;

  const cfg = map[status] ?? map.UNCERTAIN;
  const Icon = cfg.icon;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-semibold tracking-tight ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      } ${cfg.bg}`}
    >
      <Icon className={compact ? 'h-3 w-3 shrink-0' : 'h-3.5 w-3.5 shrink-0'} />
      <span>{cfg.label}</span>
    </span>
  );
};
