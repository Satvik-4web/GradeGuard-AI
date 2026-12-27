import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, AlertOctagon, ShieldAlert, CheckCircle2, FileText } from 'lucide-react';
import type { AuditReport, EvidenceRef, LedgerRow } from '../types';

interface Props {
  report: AuditReport;
  onSelectEvidence: (ev: EvidenceRef) => void;
}

export const LedgerFlowVisualizer: React.FC<Props> = ({ report, onSelectEvidence }) => {
  const countableRows: LedgerRow[] = report.question_ledger.filter(
    (r) => r.countable || r.readability === 'UNREADABLE' || r.readability === 'AMBIGUOUS' || r.readability === 'ABSENT',
  );
  const { marks } = report;
  const hasMismatch = marks.difference_cover !== null && marks.difference_cover !== undefined && marks.difference_cover !== '0';
  const hasRegMismatch =
    marks.difference_cover_register !== null &&
    marks.difference_cover_register !== undefined &&
    marks.difference_cover_register !== '0';
  const abstained = marks.definite_total === null || marks.definite_total === undefined;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Marks Breakdown
          </h3>
          <p className="text-xs text-slate-500">
            Tap any question below to view that exact page.
          </p>
        </div>
        <span className="rounded-lg bg-slate-100 px-3 py-1 font-mono text-xs font-semibold text-slate-700">
          {marks.confirmed_expression} = {marks.confirmed_countable_sum}
        </span>
      </div>

      {/* Horizontal flow */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center">
        {/* Source Mark Cards */}
        <div className="flex flex-wrap gap-2 xl:flex-1">
          {countableRows.map((row, idx) => {
            const isUnknown = row.awarded === null || row.awarded === undefined;
            return (
              <motion.button
                key={`${row.question_id}-${idx}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05, duration: 0.25 }}
                onClick={() => row.evidence && onSelectEvidence(row.evidence)}
                className={`group flex min-w-[92px] flex-col rounded-xl border px-3 py-2 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                  isUnknown
                    ? 'border-amber-300 bg-amber-50/70'
                    : row.flags.includes('BOUNDS_EXCEEDED') || row.flags.includes('NEGATIVE_MARK_NO_POLICY')
                    ? 'border-red-300 bg-red-50/70'
                    : 'border-slate-200 bg-slate-50 hover:border-cobalt-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-mono text-[11px] font-bold text-slate-600">{row.question_id}</span>
                  {row.evidence && <FileText className="h-3 w-3 text-slate-400 group-hover:text-cobalt-600" />}
                </div>
                <span
                  className={`mt-0.5 text-lg font-extrabold tabular-nums ${
                    isUnknown ? 'text-amber-700' : 'text-cobalt-900'
                  }`}
                >
                  {isUnknown ? '?' : row.awarded}
                  <span className="ml-0.5 text-[11px] font-medium text-slate-400">/{row.maximum}</span>
                </span>
                <span className="mt-0.5 truncate text-[10px] text-slate-500">
                  {row.evidence ? `p${row.evidence.page}` : row.readability}
                </span>
              </motion.button>
            );
          })}
        </div>

        <div className="hidden items-center justify-center text-slate-300 xl:flex">
          <ArrowRight className="h-5 w-5" />
        </div>

        {/* Comparison Triad */}
        <div className="grid grid-cols-3 gap-2.5 xl:w-[390px] xl:shrink-0">
          {/* Computed */}
          <motion.div
            key={`comp-${report.case_id}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className={`rounded-xl border p-3 ${
              abstained
                ? 'border-amber-300 bg-amber-50'
                : hasMismatch
                ? 'border-cobalt-200 bg-cobalt-50'
                : 'border-emerald-200 bg-emerald-50'
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              {abstained ? 'Partial Sum' : 'Computed'}
            </div>
            <div className={`mt-1 text-xl font-extrabold tabular-nums ${abstained ? 'text-amber-800' : 'text-cobalt-900'}`}>
              {abstained ? marks.confirmed_countable_sum : marks.definite_total}
              <span className="text-xs font-medium text-slate-500">/{marks.max_marks}</span>
            </div>
            <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold">
              {abstained ? (
                <span className="flex items-center gap-1 text-amber-700">
                  <ShieldAlert className="h-3 w-3" /> Final withheld
                </span>
              ) : (
                <span className="text-cobalt-700">Exact Decimal</span>
              )}
            </div>
          </motion.div>

          {/* Cover Sheet */}
          <button
            onClick={() => {
              const ev = report.flags.flatMap((f) => f.evidence).find((e) => e.file === 'cover_sheet.pdf');
              onSelectEvidence(
                ev ?? { file: 'cover_sheet.pdf', page: 1, text: `Cover: ${marks.cover_total ?? 'N/A'}` },
              );
            }}
            className={`rounded-xl border p-3 text-left transition hover:shadow-md ${
              hasMismatch ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white hover:border-cobalt-600'
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Cover Sheet</div>
            <div className={`mt-1 text-xl font-extrabold tabular-nums ${hasMismatch ? 'text-red-700' : 'text-slate-900'}`}>
              {marks.cover_total ?? '—'}
              <span className="text-xs font-medium text-slate-400">/{marks.max_marks}</span>
            </div>
            <div className="mt-1 text-[10px] font-semibold">
              {hasMismatch ? (
                <span className="flex items-center gap-1 text-red-700">
                  <AlertOctagon className="h-3 w-3" /> Δ {Number(marks.difference_cover) > 0 ? `+${marks.difference_cover}` : marks.difference_cover}
                </span>
              ) : (
                <span className="flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> {abstained ? 'Unverified' : 'Matches'}
                </span>
              )}
            </div>
          </button>

          {/* Marks Register */}
          <button
            onClick={() => {
              const ev = report.flags.flatMap((f) => f.evidence).find((e) => e.file === 'marks_register.pdf');
              onSelectEvidence(
                ev ?? { file: 'marks_register.pdf', page: 1, text: `Register: ${marks.register_total ?? 'N/A'}` },
              );
            }}
            className={`rounded-xl border p-3 text-left transition hover:shadow-md ${
              hasRegMismatch ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-white hover:border-cobalt-600'
            }`}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Register</div>
            <div className={`mt-1 text-xl font-extrabold tabular-nums ${hasRegMismatch ? 'text-red-700' : 'text-slate-900'}`}>
              {marks.register_total ?? '—'}
              <span className="text-xs font-medium text-slate-400">/{marks.max_marks}</span>
            </div>
            <div className="mt-1 text-[10px] font-semibold">
              {hasRegMismatch ? (
                <span className="flex items-center gap-1 text-red-700">
                  <AlertOctagon className="h-3 w-3" /> Transfer Δ
                </span>
              ) : (
                <span className="flex items-center gap-1 text-emerald-700">
                  <CheckCircle2 className="h-3 w-3" /> Matches cover
                </span>
              )}
            </div>
          </button>
        </div>
      </div>

      {abstained && marks.unresolved_reason && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Abstention Gate Triggered:</strong> Definite final total withheld because{' '}
            {marks.unresolved_reason}. GradeGuard never guesses unreadable, ambiguous, or missing marks.
          </span>
        </div>
      )}
    </div>
  );
};
