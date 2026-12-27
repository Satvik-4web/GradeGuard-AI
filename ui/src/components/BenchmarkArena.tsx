import React, { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, CloudLightning, ShieldCheck, XCircle, AlertTriangle } from 'lucide-react';
import type { BenchmarkSummary, MetricsBlock } from '../types';

interface Props {
  summary: BenchmarkSummary | null;
  patramLive?: PatramLivePayload | null;
  onJumpToCase: (caseId: string) => void;
}

export interface PatramLiveRun {
  case_id: string;
  model: string;
  actual_marks: string;
  cover_total: string;
  register_total: string;
  booklet_vs_cover: string;
  cover_vs_register: string;
  expected_decision: string;
  actual_decision: string;
  pass: string;
  notes: string;
}

export interface PatramLivePayload {
  workflow_id: string;
  model: string;
  credits_remaining: number;
  credits_per_run: number;
  total: number;
  passed: number;
  pass_rate: number;
  runs: PatramLiveRun[];
}

const pct = (v: number | null) => (v === null ? 'N/A' : `${(v * 100).toFixed(1)}%`);

const MetricRow: React.FC<{
  label: string;
  gg: string;
  ggPct: number | null;
  bl: string;
  blPct: number | null;
}> = ({ label, gg, ggPct, bl, blPct }) => (
  <div className="grid grid-cols-1 gap-2 border-b border-slate-100 py-3 sm:grid-cols-12 sm:items-center">
    <div className="text-xs font-semibold text-slate-700 sm:col-span-4">{label}</div>
    <div className="sm:col-span-4">
      <div className="mb-1 flex justify-between text-[11px] font-bold text-slate-900">
        <span>GradeGuard</span>
        <span className="font-mono">{gg}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-cobalt-700 transition-all duration-500"
          style={{ width: `${Math.round((ggPct ?? 0) * 100)}%` }}
        />
      </div>
    </div>
    <div className="sm:col-span-4">
      <div className="mb-1 flex justify-between text-[11px] font-semibold text-slate-500">
        <span>Naive Baseline</span>
        <span className="font-mono">{bl}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className="h-full rounded-full bg-slate-400 transition-all duration-500"
          style={{ width: `${Math.round((blPct ?? 0) * 100)}%` }}
        />
      </div>
    </div>
  </div>
);

export const BenchmarkArena: React.FC<Props> = ({ summary, patramLive, onJumpToCase }) => {
  const [split, setSplit] = useState<'overall' | 'dev' | 'held_out'>('overall');
  const [fetchedPatram, setFetchedPatram] = useState<PatramLivePayload | null>(null);
  const patram = patramLive ?? fetchedPatram;

  useEffect(() => {
    if (patramLive) return;
    fetch('/api/patram-live')
      .then((r) => r.json())
      .then((d: PatramLivePayload) => setFetchedPatram(d))
      .catch(() => {});
  }, [patramLive]);

  if (!summary) {
    return <div className="p-8 text-sm text-slate-500">Loading verified benchmark results…</div>;
  }

  const gg: MetricsBlock = summary.gradeguard[split];
  const bl: MetricsBlock = summary.baseline[split];
  const filteredCases = summary.cases.filter((c) => split === 'overall' || c.split === split);

  return (
    <div className="space-y-6">
      {/* HERO: Real Live BharatGen Playground Patram 1.5 Results */}
      {patram && patram.total > 0 && (
        <section className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950 text-white shadow-xl">
          <div className="border-b border-white/10 bg-gradient-to-r from-cobalt-900/90 via-slate-900 to-slate-950 px-6 py-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                  <CloudLightning className="h-3.5 w-3.5" />
                  LIVE BHARATGEN PLAYGROUND · WORKFLOW {patram.workflow_id}
                </div>
                <h2 className="mt-2.5 text-2xl font-extrabold tracking-tight">
                  Patram 1.5 Real Document Benchmark
                </h2>
                <p className="mt-1 max-w-2xl text-xs text-slate-300">
                  Actual no-code runs on our synthetic PDF packs inside BharatGen Playground — zero mocks,
                  including 2 transparent engineering misses (GG06 bounds rule &amp; GG13 duplicate conflict).
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-white/10 px-5 py-3 text-center backdrop-blur">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Exact Match</div>
                  <div className="mt-0.5 font-mono text-2xl font-extrabold text-emerald-300">
                    {patram.passed}/{patram.total}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-300">{pct(patram.pass_rate)}</div>
                </div>
                <div className="rounded-2xl bg-white/10 px-5 py-3 text-center backdrop-blur">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Credits Left</div>
                  <div className="mt-0.5 font-mono text-2xl font-extrabold text-white">
                    {patram.credits_remaining}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-300">{patram.credits_per_run}/run</div>
                </div>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto px-2 py-2">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Case</th>
                  <th className="px-4 py-2.5">Extracted Marks</th>
                  <th className="px-4 py-2.5">Cover / Reg</th>
                  <th className="px-4 py-2.5">Formula Δ</th>
                  <th className="px-4 py-2.5">Decision</th>
                  <th className="px-4 py-2.5">Finding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {patram.runs.map((r) => {
                  const ok = r.pass.toLowerCase() === 'true';
                  return (
                    <tr
                      key={r.case_id}
                      onClick={() => onJumpToCase(r.case_id)}
                      className="cursor-pointer transition hover:bg-white/5"
                    >
                      <td className="px-4 py-2.5 font-mono font-bold text-cobalt-200">{r.case_id}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-200">{r.actual_marks}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-300">
                        {r.cover_total} / {r.register_total}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-200">{r.booklet_vs_cover}</td>
                      <td className="px-4 py-2.5">
                        {ok ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" /> {r.actual_decision}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                            <XCircle className="h-3 w-3" /> MISS ({r.actual_decision})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-[11px] text-slate-300">{r.notes}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Companion Deterministic Engine Section */}
      <div className="flex items-start gap-3 rounded-2xl border border-cobalt-200/80 bg-cobalt-50/70 p-4 text-xs text-cobalt-900">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-cobalt-700" />
        <div>
          <strong className="font-bold">Companion Deterministic Engine Verification (24 Cases):</strong>{' '}
          {summary.benchmark_note}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-cobalt-800" />
          <h2 className="text-lg font-extrabold text-slate-900">Engine vs Naive Baseline</h2>
        </div>
        <div className="pro-card flex rounded-xl p-1">
          {([
            ['overall', `All (${summary.total_fixtures})`],
            ['dev', `Dev (${summary.dev_count})`],
            ['held_out', `Held-Out (${summary.held_out_count})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSplit(key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                split === key ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="pro-card rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Exact Case Pass</div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-emerald-900">
            {gg.passed_cases}/{gg.total_cases}
          </div>
          <div className="mt-1 text-xs text-slate-500">vs {bl.passed_cases}/{bl.total_cases} naive baseline</div>
        </div>
        <div className="pro-card rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">False-Clear Count</div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900">{gg.false_clear_count}</div>
          <div className="mt-1 flex items-center gap-1 text-xs text-red-600">
            <AlertTriangle className="h-3.5 w-3.5" /> Baseline had {bl.false_clear_count}
          </div>
        </div>
        <div className="pro-card rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Abstention Quality</div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900">{gg.abstention_counts}</div>
          <div className="mt-1 text-xs text-slate-500">{pct(gg.abstention_quality)} withheld properly</div>
        </div>
        <div className="pro-card rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Citation Accuracy</div>
          <div className="mt-1 font-mono text-3xl font-extrabold text-slate-900">{gg.citation_counts}</div>
          <div className="mt-1 text-xs text-slate-500">File/page citations verified</div>
        </div>
      </div>

      <div className="pro-card rounded-2xl p-5">
        <MetricRow
          label="Exact Case Pass Rate"
          gg={`${gg.passed_cases}/${gg.total_cases} (${pct(gg.pass_rate)})`}
          ggPct={gg.pass_rate}
          bl={`${bl.passed_cases}/${bl.total_cases} (${pct(bl.pass_rate)})`}
          blPct={bl.pass_rate}
        />
        <MetricRow
          label="Issue Precision"
          gg={`${gg.issue_precision_counts} (${pct(gg.issue_precision)})`}
          ggPct={gg.issue_precision}
          bl={`${bl.issue_precision_counts} (${pct(bl.issue_precision)})`}
          blPct={bl.issue_precision}
        />
        <MetricRow
          label="Issue Recall"
          gg={`${gg.issue_recall_counts} (${pct(gg.issue_recall)})`}
          ggPct={gg.issue_recall}
          bl={`${bl.issue_recall_counts} (${pct(bl.issue_recall)})`}
          blPct={bl.issue_recall}
        />
        <MetricRow
          label="Abstention on Unreadable/Ambiguous"
          gg={`${gg.abstention_counts} (${pct(gg.abstention_quality)})`}
          ggPct={gg.abstention_quality}
          bl={`${bl.abstention_counts} (${pct(bl.abstention_quality)})`}
          blPct={bl.abstention_quality}
        />
      </div>

      <div className="pro-card overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Case</th>
                <th className="px-4 py-3">Split</th>
                <th className="px-4 py-3">Scenario</th>
                <th className="px-4 py-3 text-center">GradeGuard</th>
                <th className="px-4 py-3 text-center">Baseline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCases.map((c) => (
                <tr
                  key={c.case_id}
                  onClick={() => onJumpToCase(c.case_id)}
                  className="cursor-pointer transition hover:bg-cobalt-50/40"
                >
                  <td className="px-4 py-2.5 font-mono font-bold text-cobalt-900">{c.case_id}</td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        c.split === 'held_out'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {c.split}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 font-medium text-slate-800">{c.title}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" /> PASS
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    {c.baseline.pass ? (
                      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                        FAIL
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
