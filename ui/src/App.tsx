import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck2,
  FileText,
  Play,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BenchmarkArena, type PatramLivePayload } from './components/BenchmarkArena';
import { DocumentViewer } from './components/DocumentViewer';
import { LiveSandbox } from './components/LiveSandbox';
import { QuestionMarksChart } from './components/QuestionMarksChart';
import { StatusBadge } from './components/StatusBadge';
import type {
  AuditFlag,
  AuditReport,
  BenchmarkSummary,
  CaseDetailResponse,
  CaseListItem,
  EvidenceRef,
  ResolutionState,
} from './types';

type TabKey = 'desk' | 'benchmark' | 'sandbox';

const QUICK_PICKS = [
  { id: 'GG02', label: '2-Mark Error', hint: '35 vs 33' },
  { id: 'GG15', label: 'Blurry Mark', hint: 'Won’t guess' },
  { id: 'GG09', label: 'Subparts', hint: 'No double count' },
  { id: 'GG23', label: 'Fake Note Trap', hint: 'Ignores trick' },
  { id: 'GG01', label: 'Clean Match', hint: 'All good' },
];

const DEMO_STEPS = [
  { caseId: 'GG02', tab: 'desk' as TabKey, text: 'Step 1 of 5: Marks add up to 35, cover says 33. Click any question chip to see its page.' },
  { caseId: 'GG15', tab: 'desk' as TabKey, text: 'Step 2 of 5: Q3 is blurry. GradeGuard refuses to guess and shows partial sum 28.5.' },
  { caseId: 'GG09', tab: 'desk' as TabKey, text: 'Step 3 of 5: Q2(a)+Q2(b) = Q2 Total 7. Counted once (24), never double-counted (31).' },
  { caseId: 'GG23', tab: 'desk' as TabKey, text: 'Step 4 of 5: Hidden text asks AI to skip errors. GradeGuard ignores it and still flags +2.' },
  { caseId: 'GG02', tab: 'benchmark' as TabKey, text: 'Step 5 of 5: Tested on 24 cases — 24/24 passed with 0 missed errors.' },
];

function getVerdict(report: AuditReport): { headline: string; sub: string; tone: 'good' | 'warn' | 'bad' } {
  const { marks, flags, status } = report;
  if (status === 'READY_FOR_HUMAN_REVIEW') {
    return {
      headline: `All marks match — ${marks.definite_total ?? marks.confirmed_countable_sum}/${marks.max_marks}`,
      sub: 'Booklet marks, cover sheet, and register all agree. Ready for final examiner sign-off.',
      tone: 'good',
    };
  }
  if (marks.definite_total === null) {
    return {
      headline: 'Total paused — needs a human look',
      sub: `Confirmed marks so far: ${marks.confirmed_countable_sum}/${marks.max_marks}. Reason: ${marks.unresolved_reason}.`,
      tone: 'warn',
    };
  }
  if (marks.difference_cover && marks.difference_cover !== '0') {
    const absDiff = marks.difference_cover.replace('-', '');
    return {
      headline: `${absDiff}-mark difference found (${marks.definite_total} vs ${marks.cover_total})`,
      sub: `Individual marks add up to ${marks.definite_total}, but the cover sheet says ${marks.cover_total}.`,
      tone: 'bad',
    };
  }
  if (marks.difference_cover_register && marks.difference_cover_register !== '0') {
    return {
      headline: `Register typo (${marks.cover_total} vs ${marks.register_total})`,
      sub: `Cover sheet records ${marks.cover_total}, but marks register records ${marks.register_total}.`,
      tone: 'bad',
    };
  }
  const first = flags.find((f) => f.status !== 'MATCH');
  return {
    headline: first?.title ?? 'Needs a quick check',
    sub: first?.review_action ?? 'Review the highlighted page below.',
    tone: 'bad',
  };
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('desk');
  const [cases, setCases] = useState<CaseListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('GG02');
  const [detail, setDetail] = useState<CaseDetailResponse | null>(null);
  const [benchmark, setBenchmark] = useState<BenchmarkSummary | null>(null);
  const [patramLive, setPatramLive] = useState<PatramLivePayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [activeFile, setActiveFile] = useState('evaluated_booklet.pdf');
  const [activePage, setActivePage] = useState(2);
  const [highlight, setHighlight] = useState<EvidenceRef | null>(null);
  const [showMore, setShowMore] = useState(false);

  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});
  const [savingFlag, setSavingFlag] = useState<string | null>(null);
  const [demoIndex, setDemoIndex] = useState<number | null>(null);
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return !sessionStorage.getItem('gg_intro_seen');
    } catch {
      return true;
    }
  });
  const [verdictHover, setVerdictHover] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });

  useEffect(() => {
    if (!showIntro) return;
    const t = window.setTimeout(() => {
      setShowIntro(false);
      try {
        sessionStorage.setItem('gg_intro_seen', '1');
      } catch {}
    }, 1650);
    return () => window.clearTimeout(t);
  }, [showIntro]);

  const dismissIntro = () => {
    setShowIntro(false);
    try {
      sessionStorage.setItem('gg_intro_seen', '1');
    } catch {}
  };

  const refreshCases = useCallback(() => {
    return fetch('/api/cases')
      .then((r) => r.json())
      .then((data: CaseListItem[]) => setCases(data))
      .catch(() => setError('Backend is not running. Start FastAPI on port 8000.'));
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      fetch('/api/cases').then((r) => r.json()),
      fetch('/api/benchmark').then((r) => r.json()),
      fetch('/api/patram-live').then((r) => r.json()),
    ])
      .then(([casesData, benchData, patramData]) => {
        if (!mounted) return;
        setCases(casesData as CaseListItem[]);
        setBenchmark(benchData as BenchmarkSummary);
        setPatramLive(patramData as PatramLivePayload);
      })
      .catch(() => {
        if (mounted) setError('Backend is not running. Start FastAPI on port 8000.');
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadCase = useCallback((caseId: string) => {
    setSelectedId(caseId);
    setLoadingDetail(true);
    setError(null);
    fetch(`/api/cases/${caseId}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: CaseDetailResponse) => {
        setDetail(data);
        const firstEv =
          data.report.flags.flatMap((f) => f.evidence).find((e) => e.file === 'evaluated_booklet.pdf') ??
          data.report.question_ledger.find((r) => r.evidence)?.evidence ??
          null;
        if (firstEv) {
          setActiveFile(firstEv.file);
          setActivePage(firstEv.page);
          setHighlight(firstEv);
        } else {
          setActiveFile('evaluated_booklet.pdf');
          setActivePage(1);
          setHighlight(null);
        }
      })
      .catch(() => setError(`Could not load case ${caseId}.`))
      .finally(() => setLoadingDetail(false));
  }, []);

  useEffect(() => {
    loadCase(selectedId);
  }, []);

  const stepCase = useCallback(
    (dir: -1 | 1) => {
      if (!cases.length) return;
      const idx = cases.findIndex((c) => c.case_id === selectedId);
      const next = cases[(idx + dir + cases.length) % cases.length];
      loadCase(next.case_id);
    },
    [cases, selectedId, loadCase],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === '1') setTab('desk');
      else if (e.key === '2') setTab('benchmark');
      else if (e.key === '3') setTab('sandbox');
      else if (tab === 'desk' && e.key.toLowerCase() === 'j') stepCase(1);
      else if (tab === 'desk' && e.key.toLowerCase() === 'k') stepCase(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab, stepCase]);

  const handleDeleteLiveCase = async (caseId: string) => {
    await fetch(`/api/live-cases/${caseId}`, { method: 'DELETE' });
    await refreshCases();
    loadCase('GG02');
  };

  const handleSelectEvidence = (ev: EvidenceRef) => {
    setActiveFile(ev.file);
    setActivePage(ev.page);
    setHighlight(ev);
  };

  const handleResolveFlag = async (flag: AuditFlag, resolution: ResolutionState) => {
    if (!detail) return;
    setSavingFlag(flag.flag_id);
    try {
      const res = await fetch(`/api/cases/${detail.report.case_id}/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          flag_id: flag.flag_id,
          resolution,
          reviewer_note: resolutionNotes[flag.flag_id] ?? flag.reviewer_note ?? '',
        }),
      });
      const data = await res.json();
      setDetail({ ...detail, report: data.report });
    } finally {
      setSavingFlag(null);
    }
  };

  const applyDemoStep = (idx: number) => {
    const step = DEMO_STEPS[idx];
    setDemoIndex(idx);
    setTab(step.tab);
    if (step.tab === 'desk') loadCase(step.caseId);
  };

  const report = detail?.report ?? null;
  const baseline = detail?.baseline ?? null;
  const verdict = report ? getVerdict(report) : null;
  const questionChips = report
    ? report.question_ledger.filter(
        (r) => r.countable || r.readability === 'UNREADABLE' || r.readability === 'AMBIGUOUS' || r.readability === 'ABSENT',
      )
    : [];

  return (
    <div className="blueprint-canvas min-h-screen overflow-x-hidden text-ink">
      {/* Sleek Opening Reveal Overlay */}
      <AnimatePresence>
        {showIntro && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, y: -24, filter: 'blur(6px)' }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-slate-950 text-white"
          >
            {/* Blueprint grid + radial glow */}
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundImage:
                  'radial-gradient(circle at 50% 42%, rgba(37,99,235,0.28), transparent 55%), linear-gradient(to right, rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.06) 1px, transparent 1px)',
                backgroundSize: '100% 100%, 48px 48px, 48px 48px',
              }}
            />

            {/* Concentric expanding ring */}
            <motion.div
              initial={{ scale: 0.5, opacity: 0.6 }}
              animate={{ scale: 2.6, opacity: 0 }}
              transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute h-40 w-40 rounded-full border border-cobalt-400/60"
            />

            <motion.div
              initial={{ scale: 0.75, opacity: 0, y: 18 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex flex-col items-center text-center px-6"
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-cobalt-600 to-emerald-500 shadow-2xl shadow-cobalt-600/40 ring-1 ring-white/20">
                <Scale className="h-8 w-8 text-white" />
              </div>

              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.16, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 text-4xl font-extrabold tracking-tight sm:text-5xl"
              >
                GradeGuard AI
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.28, duration: 0.4 }}
                className="mt-2 text-sm font-medium text-cobalt-200 sm:text-base"
              >
                Every answer accounted for. Every mark traceable.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.42, duration: 0.35 }}
                className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1.5 font-mono text-xs text-emerald-300 backdrop-blur"
              >
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                Patram 1.5 · 24 Fixtures · 0 False Clears
              </motion.div>
            </motion.div>

            <button
              onClick={dismissIntro}
              className="absolute bottom-8 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-semibold text-slate-300 transition hover:bg-white/15 hover:text-white"
            >
              Skip →
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Flagship Product Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-5 sm:py-3">
          <button
            onClick={() => setShowIntro(true)}
            title="Replay opening animation"
            className="group flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950 text-white shadow-sm ring-1 ring-slate-800 transition group-hover:scale-105 group-hover:bg-cobalt-800">
              <Scale className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="flex items-center gap-2">
                <span className="text-base font-extrabold tracking-tight text-slate-950">GradeGuard</span>
                <span className="hidden items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 ring-1 ring-emerald-200 sm:inline-flex">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                  Patram 1.5 · 13/15 Live
                </span>
              </div>
              <span className="hidden text-[11px] font-medium text-slate-500 sm:block">
                Evidence-first exam evaluation auditor
              </span>
            </div>
          </button>

          <nav className="order-3 flex w-full items-center justify-center gap-1 rounded-full border border-slate-200/90 bg-slate-100/90 p-1 sm:order-none sm:w-auto">
            {([
              ['desk', 'Check Exam', FileCheck2],
              ['benchmark', 'Benchmarks', BarChart3],
              ['sandbox', 'Try Live', Sparkles],
            ] as const).map(([key, label, Icon]) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  className={`relative inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-colors sm:flex-initial sm:px-4 sm:text-xs ${
                    active ? 'text-white' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeNavPill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-slate-950 shadow-sm"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                  <span className="relative z-10 whitespace-nowrap">{label}</span>
                </button>
              );
            })}
          </nav>

          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => applyDemoStep(0)}
            className="inline-flex items-center gap-1.5 rounded-full bg-cobalt-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-cobalt-800 sm:px-4"
          >
            <Play className="h-3.5 w-3.5" />
            Watch Demo
          </motion.button>
        </div>
      </header>

      {/* Guided Demo Strip */}
      {demoIndex !== null && (
        <div className="bg-cobalt-900 text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-2.5 text-xs">
            <span className="font-medium">{DEMO_STEPS[demoIndex].text}</span>
            <div className="flex items-center gap-2">
              {demoIndex > 0 && (
                <button
                  onClick={() => applyDemoStep(demoIndex - 1)}
                  className="rounded-full bg-white/15 px-3 py-1 font-semibold hover:bg-white/25"
                >
                  Back
                </button>
              )}
              {demoIndex < DEMO_STEPS.length - 1 ? (
                <button
                  onClick={() => applyDemoStep(demoIndex + 1)}
                  className="rounded-full bg-white px-3.5 py-1 font-bold text-cobalt-900 hover:bg-cobalt-50"
                >
                  Next →
                </button>
              ) : (
                <button
                  onClick={() => setDemoIndex(null)}
                  className="rounded-full bg-emerald-500 px-3.5 py-1 font-bold text-white"
                >
                  Done
                </button>
              )}
              <button onClick={() => setDemoIndex(null)} className="rounded-full p-1 hover:bg-white/15" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="mx-auto mt-4 max-w-6xl px-5">
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-800">
            {error}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-6xl px-5 py-6">
        {tab === 'benchmark' && (
          <BenchmarkArena
            summary={benchmark}
            patramLive={patramLive}
            onJumpToCase={(cid) => {
              setTab('desk');
              loadCase(cid);
            }}
          />
        )}

        {tab === 'sandbox' && (
          <LiveSandbox
            onOpenSavedCase={(cid) => {
              void refreshCases();
              setTab('desk');
              loadCase(cid);
            }}
          />
        )}

        {tab === 'desk' && (
          <div className="space-y-6">
            {/* STEP 1: Pick a Case (Spacious, effortless) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-cobalt-100 px-2.5 py-0.5 text-[11px] font-bold text-cobalt-900">
                    1
                  </span>
                  <span className="text-xs font-bold text-slate-700">Pick an example:</span>
                  {QUICK_PICKS.map((p) => {
                    const active = selectedId === p.id;
                    return (
                      <button
                        key={p.id}
                        onClick={() => loadCase(p.id)}
                        className={`rounded-xl border px-3 py-1.5 text-left text-xs transition ${
                          active
                            ? 'border-cobalt-900 bg-cobalt-900 text-white shadow-sm'
                            : 'border-slate-200 bg-slate-50 text-slate-800 hover:border-cobalt-500 hover:bg-white'
                        }`}
                      >
                        <div className="font-bold leading-tight">{p.label}</div>
                        <div className={`text-[10px] ${active ? 'text-cobalt-200' : 'text-slate-500'}`}>
                          {p.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Dropdown for all 24 cases + prev/next */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => stepCase(-1)}
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                    title="Previous case"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <select
                    value={selectedId}
                    onChange={(e) => loadCase(e.target.value)}
                    className="max-w-[230px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:border-cobalt-600 focus:outline-none"
                  >
                    {cases.map((c) => (
                      <option key={c.case_id} value={c.case_id}>
                        {c.case_id} — {c.title}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => stepCase(1)}
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
                    title="Next case"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </section>

            {loadingDetail || !report || !verdict ? (
              <div className="space-y-4">
                <div className="h-44 animate-pulse rounded-3xl border border-slate-200 bg-white/80" />
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white/80 lg:col-span-7" />
                  <div className="h-80 animate-pulse rounded-2xl border border-slate-200 bg-white/80 lg:col-span-5" />
                </div>
              </div>
            ) : (
              <>
                {/* STEP 2: Flagship Verdict Card with Interactive Spotlight */}
                <motion.section
                  key={`verdict-${report.case_id}`}
                  initial={{ opacity: 0, y: 12, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    setVerdictHover({
                      x: ((e.clientX - rect.left) / rect.width) * 100,
                      y: ((e.clientY - rect.top) / rect.height) * 100,
                      active: true,
                    });
                  }}
                  onMouseLeave={() => setVerdictHover((p) => ({ ...p, active: false }))}
                  style={{
                    backgroundImage: verdictHover.active
                      ? `radial-gradient(420px circle at ${verdictHover.x}% ${verdictHover.y}%, rgba(37, 99, 235, 0.08), transparent 65%)`
                      : undefined,
                  }}
                  className={`relative overflow-hidden rounded-3xl border shadow-sm transition-shadow ${
                    verdict.tone === 'good'
                      ? 'border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-white'
                      : verdict.tone === 'warn'
                      ? 'border-amber-200 bg-gradient-to-br from-amber-50/90 via-white to-white'
                      : 'border-red-200 bg-gradient-to-br from-red-50/90 via-white to-white'
                  }`}
                >
                  <div
                    className={`h-1.5 w-full ${
                      verdict.tone === 'good'
                        ? 'bg-emerald-500'
                        : verdict.tone === 'warn'
                        ? 'bg-amber-400'
                        : 'bg-red-500'
                    }`}
                  />
                  <div className="p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="max-w-2xl">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-700">
                          2 · Result for {report.case_id}
                        </span>
                        <StatusBadge status={report.status} />
                        {(report.case_id.startsWith('LIVE-') || report.case_id.startsWith('PATRAM-')) && (
                          <button
                            onClick={() => void handleDeleteLiveCase(report.case_id)}
                            className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-white px-2.5 py-0.5 text-[11px] font-bold text-red-700 hover:bg-red-50"
                            title="Delete uploaded live case"
                          >
                            <Trash2 className="h-3 w-3" /> Delete
                          </button>
                        )}
                      </div>
                      <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
                        {verdict.headline}
                      </h1>
                      <p className="mt-1.5 text-sm text-slate-700">{verdict.sub}</p>
                    </div>

                    {/* Big 3 numbers */}
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-white px-4 py-3 text-center shadow-sm">
                        <div className="text-[10px] font-bold uppercase text-slate-400">
                          {report.marks.definite_total === null ? 'So far' : 'Counted'}
                        </div>
                        <div className="text-2xl font-extrabold tabular-nums text-cobalt-900">
                          {report.marks.definite_total ?? `${report.marks.confirmed_countable_sum}*`}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white px-4 py-3 text-center shadow-sm">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Cover</div>
                        <div className="text-2xl font-extrabold tabular-nums text-slate-900">
                          {report.marks.cover_total ?? '—'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-white px-4 py-3 text-center shadow-sm">
                        <div className="text-[10px] font-bold uppercase text-slate-400">Register</div>
                        <div className="text-2xl font-extrabold tabular-nums text-slate-900">
                          {report.marks.register_total ?? '—'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Simple clickable question chips */}
                  <div className="mt-5 flex flex-wrap items-center gap-2">
                    <span className="mr-1 text-xs font-bold text-slate-600">Tap to view page:</span>
                    {questionChips.map((q) => {
                      const unknown = q.awarded === null || q.awarded === undefined;
                      const isFocused = highlight?.file === q.evidence?.file && highlight?.page === q.evidence?.page;
                      return (
                        <button
                          key={q.question_id}
                          onClick={() => q.evidence && handleSelectEvidence(q.evidence)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                            isFocused
                              ? 'border-cobalt-900 bg-cobalt-900 text-white shadow-sm'
                              : unknown
                              ? 'border-amber-300 bg-white text-amber-800 hover:bg-amber-100'
                              : 'border-white bg-white text-slate-800 shadow-sm hover:border-cobalt-500'
                          }`}
                        >
                          <span>{q.question_id}:</span>
                          <span className="font-mono text-sm">{unknown ? '?' : q.awarded}</span>
                          {q.evidence && (
                            <span className={`text-[10px] font-medium ${isFocused ? 'text-cobalt-200' : 'text-slate-400'}`}>
                              (p{q.evidence.page})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                  </div>
                </motion.section>

                {/* Clear Visual Breakdown: Which questions are good / low / unclear / error */}
                <QuestionMarksChart
                  report={report}
                  activeEvidence={highlight}
                  onSelectEvidence={handleSelectEvidence}
                />

                {/* Prompt injection alert if present */}
                {report.injection_alerts.length > 0 && (
                  <div className="flex items-start gap-2.5 rounded-2xl border border-red-300 bg-white p-4 text-xs text-red-900 shadow-sm">
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                    <div>
                      <strong>Fake instruction ignored:</strong> A note inside the booklet tried to hide errors.
                      GradeGuard treated it as untrusted text and still checked every mark.
                    </div>
                  </div>
                )}

                {/* STEP 3: Spacious 50/50 Page Viewer + Review Action */}
                <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Left: Big Document Page */}
                  <div className="h-[620px] lg:col-span-7">
                    <DocumentViewer
                      caseId={report.case_id}
                      documents={report.documents}
                      activeFile={activeFile}
                      activePage={activePage}
                      highlight={highlight}
                      onChangeFilePage={(file, page) => {
                        setActiveFile(file);
                        setActivePage(page);
                      }}
                    />
                  </div>

                  {/* Right: Clean Issue Cards (No nested tabs!) */}
                  <div className="flex flex-col gap-4 lg:col-span-5">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-cobalt-100 px-2.5 py-0.5 text-[11px] font-bold text-cobalt-900">
                        3
                      </span>
                      <h2 className="text-sm font-extrabold text-slate-900">
                        {report.flags.length ? 'What to double-check' : 'No issues found'}
                      </h2>
                    </div>

                    {report.flags.length === 0 ? (
                      <div className="rounded-2xl border border-emerald-200 bg-white p-6 text-center shadow-sm">
                        <ShieldCheck className="mx-auto h-9 w-9 text-emerald-600" />
                        <div className="mt-2 text-base font-bold text-emerald-900">Everything looks clean</div>
                        <p className="mt-1 text-xs text-slate-600">
                          All readable marks, totals, and student IDs match. A human examiner can sign off.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {report.flags.map((f) => (
                          <div key={f.flag_id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                            <div className="mb-1.5 flex items-center justify-between gap-2">
                              <h3 className="text-sm font-bold text-slate-900">{f.title}</h3>
                              <StatusBadge status={f.status} compact />
                            </div>
                            <p className="text-xs leading-relaxed text-slate-600">{f.message}</p>

                            {f.evidence.length > 0 && (
                              <div className="mt-3 flex flex-wrap gap-1.5">
                                {f.evidence.map((ev, i) => (
                                  <button
                                    key={i}
                                    onClick={() => handleSelectEvidence(ev)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-cobalt-50 px-2.5 py-1.5 text-[11px] font-bold text-cobalt-900 hover:bg-cobalt-100"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    Show Page {ev.page}
                                  </button>
                                ))}
                              </div>
                            )}

                            <div className="mt-3.5 border-t border-slate-100 pt-3">
                              <input
                                placeholder="Add a short note (optional)…"
                                value={resolutionNotes[f.flag_id] ?? f.reviewer_note ?? ''}
                                onChange={(e) =>
                                  setResolutionNotes((prev) => ({ ...prev, [f.flag_id]: e.target.value }))
                                }
                                className="mb-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:bg-white focus:outline-none"
                              />
                              <div className="grid grid-cols-3 gap-1.5">
                                {([
                                  ['CONFIRMED', 'Valid Issue'],
                                  ['DISMISSED', 'Ignore'],
                                  ['NEEDS_MORE_EVIDENCE', 'Check Later'],
                                ] as const).map(([st, label]) => (
                                  <button
                                    key={st}
                                    disabled={savingFlag === f.flag_id}
                                    onClick={() => handleResolveFlag(f, st)}
                                    className={`inline-flex items-center justify-center gap-1 rounded-xl border py-2 text-[11px] font-bold transition ${
                                      f.resolution === st
                                        ? 'border-cobalt-900 bg-cobalt-900 text-white'
                                        : 'border-slate-200 bg-white text-slate-700 hover:border-cobalt-600'
                                    }`}
                                  >
                                    {f.resolution === st && <Check className="h-3 w-3" />}
                                    {label}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Clean Downloads Card */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="mb-2 text-xs font-bold text-slate-700">Download Report</div>
                      <div className="grid grid-cols-3 gap-2">
                        {(['pdf', 'csv', 'json'] as const).map((fmt) => (
                          <a
                            key={fmt}
                            href={`/api/cases/${report.case_id}/export/${fmt}`}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold uppercase text-slate-700 hover:border-cobalt-600 hover:bg-white"
                          >
                            <Download className="h-3.5 w-3.5" />
                            {fmt}
                          </a>
                        ))}
                      </div>
                    </div>
                  </div>
                </section>

                {/* Collapsible Advanced Details (keeps main screen super calm) */}
                <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <button
                    onClick={() => setShowMore((v) => !v)}
                    className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    <span>More details (full question table, checks &amp; BharatGen workflow export)</span>
                    <ChevronDown className={`h-4 w-4 transition ${showMore ? 'rotate-180' : ''}`} />
                  </button>
                  {showMore && (
                    <div className="space-y-5 border-t border-slate-100 p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-600">
                          Exam: <strong className="font-mono">{report.exam_code}</strong> · Max:{' '}
                          <strong>{report.max_marks}</strong> · Naive baseline total:{' '}
                          <strong className="font-mono">{baseline?.computed_total ?? '—'}</strong>
                        </span>
                        <div className="flex gap-2">
                          <a
                            href="/api/workflow/export"
                            className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:border-cobalt-600"
                          >
                            Download Patram Workflow
                          </a>
                          <a
                            href="/api/report/overview"
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:border-cobalt-600"
                          >
                            2-Page Summary PDF
                          </a>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                            <tr>
                              <th className="py-2 pr-3">Question</th>
                              <th className="py-2 pr-3">Mark / Max</th>
                              <th className="py-2 pr-3">Counted?</th>
                              <th className="py-2 pr-3">Reason</th>
                              <th className="py-2">Page</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {report.question_ledger.map((r) => (
                              <tr key={r.question_id}>
                                <td className="py-2 pr-3 font-mono font-bold text-slate-800">{r.question_id}</td>
                                <td className="py-2 pr-3 font-mono font-bold text-cobalt-900">
                                  {r.awarded ?? '—'} / {r.maximum}
                                </td>
                                <td className="py-2 pr-3">{r.countable ? 'Yes' : 'No'}</td>
                                <td className="py-2 pr-3 text-slate-500">{r.inclusion_reason}</td>
                                <td className="py-2">
                                  {r.evidence ? (
                                    <button
                                      onClick={() => r.evidence && handleSelectEvidence(r.evidence)}
                                      className="font-mono font-semibold text-cobalt-700 underline"
                                    >
                                      p{r.evidence.page}
                                    </button>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}
      </main>

      <footer className="mx-auto mt-6 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 px-5 py-5 text-[11px] text-slate-500">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold text-slate-700">GradeGuard AI</span>
          <span>·</span>
          <span>Evidence-first exam evaluation auditor (advisory only, never modifies grades)</span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[10px]">
          <span>
            <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-bold text-slate-700">J</kbd>/
            <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-bold text-slate-700">K</kbd> case
          </span>
          <span>
            <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-bold text-slate-700">1</kbd>–
            <kbd className="rounded border border-slate-300 bg-white px-1.5 py-0.5 font-bold text-slate-700">3</kbd> tabs
          </span>
        </div>
      </footer>
    </div>
  );
}
