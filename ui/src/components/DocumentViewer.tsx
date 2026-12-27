import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCw,
  ZoomIn,
  ZoomOut,
  Crosshair,
} from 'lucide-react';
import type { DocumentMeta, EvidenceRef } from '../types';

interface Props {
  caseId: string;
  documents: DocumentMeta[];
  activeFile: string;
  activePage: number;
  highlight?: EvidenceRef | null;
  onChangeFilePage: (file: string, page: number) => void;
}

const ROLE_LABELS: Record<string, string> = {
  'question_paper.pdf': 'Question Paper',
  'evaluated_booklet.pdf': 'Booklet',
  'cover_sheet.pdf': 'Cover Sheet',
  'marks_register.pdf': 'Register',
};

export const DocumentViewer: React.FC<Props> = ({
  caseId,
  documents,
  activeFile,
  activePage,
  highlight,
  onChangeFilePage,
}) => {
  const [zoom, setZoom] = useState(1);
  const [extraRotation, setExtraRotation] = useState(0);
  const [compareFile, setCompareFile] = useState<'none' | 'cover_sheet.pdf' | 'marks_register.pdf'>('none');

  const docMeta = documents.find((d) => d.filename === activeFile) ?? documents[0];
  const maxPages = docMeta?.page_count ?? 1;
  const imgSrc = `/api/cases/${caseId}/pages/${encodeURIComponent(activeFile)}/${activePage}`;
  const pdfSrc = `/api/cases/${caseId}/document/${encodeURIComponent(activeFile)}`;

  const showBox =
    highlight &&
    highlight.file === activeFile &&
    highlight.page === activePage &&
    highlight.bbox;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Document tab strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3 py-2">
        <div className="flex flex-wrap gap-1">
          {documents.map((d) => {
            const isActive = d.filename === activeFile;
            return (
              <button
                key={d.filename}
                onClick={() => {
                  setExtraRotation(0);
                  onChangeFilePage(d.filename, 1);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  isActive
                    ? 'bg-cobalt-900 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {ROLE_LABELS[d.filename] ?? d.filename}
              </button>
            );
          })}
        </div>
        <a
          href={pdfSrc}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-cobalt-600 hover:text-cobalt-700"
        >
          <Download className="h-3.5 w-3.5" />
          PDF
        </a>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-1.5 text-xs text-slate-600">
        <div className="flex items-center gap-1">
          <button
            disabled={activePage <= 1}
            onClick={() => onChangeFilePage(activeFile, activePage - 1)}
            className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[82px] text-center font-mono text-[11px] font-semibold">
            Page {activePage} / {maxPages}
          </span>
          <button
            disabled={activePage >= maxPages}
            onClick={() => onChangeFilePage(activeFile, activePage + 1)}
            className="rounded p-1 hover:bg-slate-100 disabled:opacity-30"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {docMeta?.rotation_degrees?.[String(activePage)] ? (
            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
              Scanned {docMeta.rotation_degrees[String(activePage)]}° CW
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
            className="rounded p-1 hover:bg-slate-100"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[11px]">{Math.round(zoom * 100)}%</span>
          <button
            onClick={() => setZoom((z) => Math.min(2, +(z + 0.15).toFixed(2)))}
            className="rounded p-1 hover:bg-slate-100"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setExtraRotation((r) => (r + 90) % 360)}
            className="ml-1 inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-medium hover:bg-slate-100"
            aria-label="Rotate page"
          >
            <RotateCw className="h-3 w-3" /> Rotate
          </button>
          <select
            value={compareFile}
            onChange={(e) => setCompareFile(e.target.value as 'none' | 'cover_sheet.pdf' | 'marks_register.pdf')}
            className="ml-1.5 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700"
            aria-label="Compare side-by-side"
          >
            <option value="none">Single view</option>
            <option value="cover_sheet.pdf">Compare w/ Cover</option>
            <option value="marks_register.pdf">Compare w/ Register</option>
          </select>
        </div>
      </div>

      {/* Active evidence ribbon */}
      {highlight && highlight.file === activeFile && highlight.page === activePage && (
        <div className="flex items-center gap-2 border-b border-cobalt-100 bg-cobalt-50/70 px-3 py-1.5 text-[11px] font-medium text-cobalt-900">
          <Crosshair className="h-3.5 w-3.5 shrink-0 text-cobalt-700" />
          <span className="truncate">
            Focused evidence: <strong className="font-mono">{highlight.text}</strong>
          </span>
        </div>
      )}

      {/* Rendered Page Canvas */}
      <div className="paper-grid relative flex-1 overflow-auto p-4">
        {compareFile !== 'none' && compareFile !== activeFile ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <div className="mb-1 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {ROLE_LABELS[activeFile] ?? activeFile} · p{activePage}
              </div>
              <div className="doc-shadow relative overflow-hidden rounded-lg border border-slate-200 bg-white">
                <img
                  src={imgSrc}
                  alt={`${activeFile} page ${activePage}`}
                  className="block h-auto w-full select-none"
                />
                {showBox && highlight?.bbox && (
                  <div
                    className="pointer-events-none absolute rounded-md border-[3px] border-cobalt-600 bg-cobalt-600/10 ring-4 ring-cobalt-400/30"
                    style={{
                      left: `${highlight.bbox.x0 * 100}%`,
                      top: `${highlight.bbox.y0 * 100}%`,
                      width: `${(highlight.bbox.x1 - highlight.bbox.x0) * 100}%`,
                      height: `${(highlight.bbox.y1 - highlight.bbox.y0) * 100}%`,
                    }}
                  />
                )}
              </div>
            </div>
            <div>
              <div className="mb-1 text-center text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {ROLE_LABELS[compareFile] ?? compareFile} · p1
              </div>
              <div className="doc-shadow overflow-hidden rounded-lg border border-amber-200 bg-white">
                <img
                  src={`/api/cases/${caseId}/pages/${encodeURIComponent(compareFile)}/1`}
                  alt={`${compareFile} page 1`}
                  className="block h-auto w-full select-none"
                />
              </div>
            </div>
          </div>
        ) : (
          <div
            className="mx-auto origin-top transition-transform duration-200"
            style={{
              width: `${Math.round(100 * zoom)}%`,
              maxWidth: `${Math.round(620 * zoom)}px`,
              transform: `rotate(${extraRotation}deg)`,
            }}
          >
            <div className="doc-shadow relative overflow-hidden rounded-lg border border-slate-200 bg-white">
              <img
                src={imgSrc}
                alt={`${activeFile} page ${activePage}`}
                className="block h-auto w-full select-none"
              />
              {showBox && highlight?.bbox && (
                <motion.div
                  key={`${activeFile}-${activePage}-${highlight.text}`}
                  initial={{ opacity: 0, scale: 1.08 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="pointer-events-none absolute rounded-md border-[3px] border-cobalt-600 bg-cobalt-600/10 ring-4 ring-cobalt-400/35"
                  style={{
                    left: `${highlight.bbox.x0 * 100}%`,
                    top: `${highlight.bbox.y0 * 100}%`,
                    width: `${(highlight.bbox.x1 - highlight.bbox.x0) * 100}%`,
                    height: `${(highlight.bbox.y1 - highlight.bbox.y0) * 100}%`,
                  }}
                >
                  <span className="absolute -top-6 right-0 rounded bg-cobalt-700 px-1.5 py-0.5 font-mono text-[9px] font-bold text-white shadow">
                    EVIDENCE
                  </span>
                </motion.div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
