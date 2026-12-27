import React from 'react';
import { motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Eye, HelpCircle, MinusCircle, TrendingDown } from 'lucide-react';
import type { AuditReport, EvidenceRef, LedgerRow } from '../types';

interface Props {
  report: AuditReport;
  activeEvidence?: EvidenceRef | null;
  onSelectEvidence: (ev: EvidenceRef) => void;
}

type QVisualState = 'valid' | 'low' | 'error' | 'unclear' | 'excluded';

function classifyRow(row: LedgerRow): {
  state: QVisualState;
  label: string;
  barClass: string;
  pillClass: string;
  pct: number;
} {
  const hasErrorFlag =
    row.flags.includes('BOUNDS_EXCEEDED') ||
    row.flags.includes('NEGATIVE_MARK_NO_POLICY') ||
    row.flags.includes('DUPLICATE_MARK_CONFLICT') ||
    row.flags.includes('SUBTOTAL_MISMATCH');

  if (hasErrorFlag) {
    const rawPct = row.awarded_numeric !== null && row.awarded_numeric !== undefined
      ? Math.max(0, Math.min(100, (row.awarded_numeric / Math.max(row.maximum, 1)) * 100))
      : 0;
    return {
      state: 'error',
      label: row.flags.includes('BOUNDS_EXCEEDED')
        ? 'Over max!'
        : row.flags.includes('NEGATIVE_MARK_NO_POLICY')
        ? 'Negative mark'
        : row.flags.includes('DUPLICATE_MARK_CONFLICT')
        ? '2 different marks'
        : 'Subtotal mismatch',
      barClass: 'bg-red-500',
      pillClass: 'bg-red-50 text-red-700 border-red-200',
      pct: rawPct,
    };
  }

  if (
    row.readability === 'UNREADABLE' ||
    row.readability === 'AMBIGUOUS' ||
    row.readability === 'ABSENT'
  ) {
    return {
      state: 'unclear',
      label:
        row.readability === 'UNREADABLE'
          ? 'Too blurry'
          : row.readability === 'AMBIGUOUS'
          ? 'Unclear / tick only'
          : 'No mark given',
      barClass: 'bg-amber-400',
      pillClass: 'bg-amber-50 text-amber-800 border-amber-200',
      pct: 0,
    };
  }

  if (!row.countable) {
    return {
      state: 'excluded',
      label: row.parent_id ? `Part of ${row.parent_id}` : 'Not counted',
      barClass: 'bg-slate-300',
      pillClass: 'bg-slate-100 text-slate-600 border-slate-200',
      pct: row.awarded_numeric !== null && row.awarded_numeric !== undefined
        ? Math.max(0, Math.min(100, (row.awarded_numeric / Math.max(row.maximum, 1)) * 100))
        : 0,
    };
  }

  const num = row.awarded_numeric ?? 0;
  const pct = Math.max(0, Math.min(100, (num / Math.max(row.maximum, 1)) * 100));

  if (pct < 50) {
    return {
      state: 'low',
      label: num === 0 ? 'Zero (0)' : 'Low (<50%)',
      barClass: 'bg-amber-500',
      pillClass: 'bg-amber-50 text-amber-800 border-amber-200',
      pct,
    };
  }

  return {
    state: 'valid',
    label: 'Valid mark',
    barClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    pct,
  };
}

export const QuestionMarksChart: React.FC<Props> = ({ report, activeEvidence, onSelectEvidence }) => {
  const { marks, question_ledger } = report;

  const classified = question_ledger.map((row) => ({
    row,
    info: classifyRow(row),
  }));

  const countValid = classified.filter((c) => c.info.state === 'valid').length;
  const countLow = classified.filter((c) => c.info.state === 'low').length;
  const countUnclear = classified.filter((c) => c.info.state === 'unclear').length;
  const countError = classified.filter((c) => c.info.state === 'error').length;

  const maxM = Math.max(marks.max_marks, 1);
  const compVal = marks.definite_total !== null && marks.definite_total !== undefined
    ? Number(marks.definite_total)
    : marks.confirmed_countable_sum_numeric;
  const coverVal = marks.cover_total !== null && marks.cover_total !== undefined ? Number(marks.cover_total) : null;
  const regVal = marks.register_total !== null && marks.register_total !== undefined ? Number(marks.register_total) : null;

  const diffCover = marks.difference_cover && marks.difference_cover !== '0' ? marks.difference_cover : null;

  const totalCountableOrNeeded = Math.max(1, countValid + countLow + countUnclear + countError);
  const readableCount = countValid + countLow;
  const accountedPct = Math.round((readableCount / totalCountableOrNeeded) * 100);
  const ringCircumference = 2 * Math.PI * 26;
  const ringOffset = ringCircumference * (1 - accountedPct / 100);

  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      {/* LEFT: Question-by-Question Marks Chart */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Question-by-Question Marks Check
            </h3>
            <p className="text-xs text-slate-500">
              Green = valid · Amber = low/unclear · Red = error. Click any bar to see its page.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-700">{countValid} Valid</span>
            {countLow > 0 && (
              <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">{countLow} Low</span>
            )}
            {countUnclear > 0 && (
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-900">{countUnclear} Unclear</span>
            )}
            {countError > 0 && (
              <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-red-700">{countError} Error</span>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          {classified.map(({ row, info }, idx) => {
            const isSelected =
              row.evidence &&
              activeEvidence?.file === row.evidence.file &&
              activeEvidence?.page === row.evidence.page;

            const Icon =
              info.state === 'valid'
                ? CheckCircle2
                : info.state === 'low'
                ? TrendingDown
                : info.state === 'error'
                ? AlertCircle
                : info.state === 'unclear'
                ? HelpCircle
                : MinusCircle;

            const targetWidth = `${Math.max(info.pct, row.awarded_numeric ? 4 : 0)}%`;

            return (
              <motion.button
                key={`${report.case_id}-${row.question_id}`}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.045, duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -1.5, scale: 1.005 }}
                whileTap={{ scale: 0.995 }}
                onClick={() => row.evidence && onSelectEvidence(row.evidence)}
                className={`group flex w-full flex-col gap-1.5 rounded-xl border p-3 text-left transition-colors ${
                  isSelected
                    ? 'border-cobalt-600 bg-cobalt-50/60 ring-2 ring-cobalt-200'
                    : 'border-slate-100 bg-slate-50/60 hover:border-cobalt-400 hover:bg-white hover:shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-extrabold text-slate-900">
                      {row.parent_id ? `↳ ${row.question_id}` : row.question_id}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${info.pillClass}`}
                    >
                      <Icon className="h-3 w-3" />
                      {info.label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-sm font-extrabold tabular-nums text-slate-900">
                      {row.awarded ?? '?'}
                      <span className="text-xs font-normal text-slate-400"> / {row.maximum}</span>
                    </span>
                    {row.evidence && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500 shadow-sm transition group-hover:bg-cobalt-50 group-hover:text-cobalt-700">
                        <Eye className="h-3 w-3" /> p{row.evidence.page}
                      </span>
                    )}
                  </div>
                </div>

                {/* Animated Progress bar */}
                <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  {info.state === 'unclear' ? (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 0.85 }}
                      transition={{ duration: 0.4 }}
                      className="h-full w-full bg-[repeating-linear-gradient(45deg,#fbbf24,#fbbf24_6px,#fef3c7_6px,#fef3c7_12px)]"
                    />
                  ) : (
                    <motion.div
                      initial={{ width: '0%' }}
                      animate={{ width: targetWidth }}
                      transition={{ delay: 0.08 + idx * 0.05, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                      className={`h-full rounded-full ${info.barClass}`}
                    />
                  )}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* RIGHT: Visual Totals Comparison */}
      <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5">
        <div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Total Marks Comparison</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                All three documents side-by-side (out of {marks.max_marks}).
              </p>
            </div>
            {/* Marks Accounted Ring Gauge */}
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center" title="Readable questions accounted for">
              <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                <circle cx="32" cy="32" r="26" fill="none" stroke="#E2E8F0" strokeWidth="6" />
                <motion.circle
                  key={`${report.case_id}-${accountedPct}`}
                  cx="32"
                  cy="32"
                  r="26"
                  fill="none"
                  stroke={accountedPct === 100 ? '#059669' : '#D97706'}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  initial={{ strokeDashoffset: ringCircumference }}
                  animate={{ strokeDashoffset: ringOffset }}
                  transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <div className="absolute text-center leading-none">
                <div className="font-mono text-xs font-extrabold text-slate-900">{accountedPct}%</div>
                <div className="text-[8px] font-bold uppercase text-slate-400">Read</div>
              </div>
            </div>
          </div>

          <div className="mt-5 space-y-5">
            {/* Booklet sum */}
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-xs font-bold text-slate-700">
                  {marks.definite_total === null ? 'Booklet (Confirmed so far)' : 'Booklet Sum (Calculated)'}
                </span>
                <span className="font-mono text-base font-extrabold text-cobalt-900">
                  {compVal} / {marks.max_marks}
                </span>
              </div>
              <div className="h-4 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    marks.definite_total === null ? 'bg-amber-400' : 'bg-cobalt-700'
                  }`}
                  style={{ width: `${Math.min(100, (compVal / maxM) * 100)}%` }}
                />
              </div>
              <div className="mt-1 font-mono text-[10px] text-slate-400">
                {marks.confirmed_expression} = {marks.confirmed_countable_sum}
              </div>
            </div>

            {/* Cover sheet */}
            <button
              onClick={() =>
                onSelectEvidence({
                  file: 'cover_sheet.pdf',
                  page: 1,
                  text: `Cover Total: ${marks.cover_total ?? 'N/A'}`,
                })
              }
              className="block w-full text-left"
            >
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-xs font-bold text-slate-700">Cover Sheet Total</span>
                <span className={`font-mono text-base font-extrabold ${diffCover ? 'text-red-700' : 'text-slate-900'}`}>
                  {coverVal ?? '—'} / {marks.max_marks}
                </span>
              </div>
              <div className="h-4 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    diffCover ? 'bg-red-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${coverVal !== null ? Math.min(100, (coverVal / maxM) * 100) : 0}%` }}
                />
              </div>
            </button>

            {/* Marks register */}
            <button
              onClick={() =>
                onSelectEvidence({
                  file: 'marks_register.pdf',
                  page: 1,
                  text: `Register Total: ${marks.register_total ?? 'N/A'}`,
                })
              }
              className="block w-full text-left"
            >
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-xs font-bold text-slate-700">Marks Register Total</span>
                <span
                  className={`font-mono text-base font-extrabold ${
                    marks.difference_cover_register && marks.difference_cover_register !== '0'
                      ? 'text-red-700'
                      : 'text-slate-900'
                  }`}
                >
                  {regVal ?? '—'} / {marks.max_marks}
                </span>
              </div>
              <div className="h-4 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    marks.difference_cover_register && marks.difference_cover_register !== '0'
                      ? 'bg-red-500'
                      : 'bg-emerald-500'
                  }`}
                  style={{ width: `${regVal !== null ? Math.min(100, (regVal / maxM) * 100) : 0}%` }}
                />
              </div>
            </button>
          </div>
        </div>

        {/* Clean takeaway callout */}
        <div
          className={`mt-5 rounded-xl border p-3.5 text-xs font-semibold ${
            marks.definite_total === null
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : diffCover
              ? 'border-red-200 bg-red-50 text-red-900'
              : marks.difference_cover_register && marks.difference_cover_register !== '0'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900'
          }`}
        >
          {marks.definite_total === null
            ? `Final total paused because of unclear/missing mark(s). Check the amber bar(s) on the left.`
            : diffCover
            ? `Difference of ${diffCover.replace('-', '')} marks between booklet (${marks.definite_total}) and cover sheet (${marks.cover_total}).`
            : marks.difference_cover_register && marks.difference_cover_register !== '0'
            ? `Cover sheet (${marks.cover_total}) and register (${marks.register_total}) do not match.`
            : `All three totals match cleanly at ${marks.definite_total}/${marks.max_marks}.`}
        </div>
      </div>
    </section>
  );
};
