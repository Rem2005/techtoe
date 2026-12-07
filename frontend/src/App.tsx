import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import {
  FiUpload,
  FiCheckCircle,
  FiAlertCircle,
  FiFileText,
  FiDownload,
  FiX,
  FiRefreshCw,
  FiCopy,
  FiCheck,
  FiShield,
  FiLoader,
} from 'react-icons/fi';
import { RiLightbulbFlashLine, RiSparklingLine } from 'react-icons/ri';
import jsPDF from 'jspdf';

interface AnalysisData {
  summary: string;
  strengths: string[];
  suggestion: string;
  overallScore: number;
}

type AppStatus = 'idle' | 'uploading' | 'analyzing' | 'completed' | 'error';

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_POLL_ATTEMPTS = 40; // 40 * 3s = 120s max wait

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:8080' : 'https://techtoe.onrender.com')
).replace(/\/+$/, '');

function extractErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string; message?: string } | undefined;
    if (data?.error) return data.error;
    if (data?.message) return data.message;
    if (err.code === 'ECONNABORTED') {
      return 'Request timed out while contacting the analysis server.';
    }
    if (err.response?.status === 503) {
      return 'Analysis server is currently unavailable (503). Please try again shortly.';
    }
    if (!err.response) {
      return 'Unable to reach the analysis server. Please check your connection or backend status.';
    }
    return `${fallback} (HTTP ${err.response.status})`;
  }
  return err instanceof Error && err.message ? err.message : fallback;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getScoreMeta(score: number): {
  label: string;
  strokeClass: string;
  badgeClass: string;
  textClass: string;
} {
  if (score >= 80) {
    return {
      label: 'Strong Resume',
      strokeClass: 'text-emerald-500',
      badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
      textClass: 'text-emerald-600',
    };
  }
  if (score >= 60) {
    return {
      label: 'Solid Foundation',
      strokeClass: 'text-amber-500',
      badgeClass: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200',
      textClass: 'text-amber-600',
    };
  }
  return {
    label: 'Needs Improvement',
    strokeClass: 'text-rose-500',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-rose-200',
    textClass: 'text-rose-600',
  };
}

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<AppStatus>('idle');
  const [analysisResult, setAnalysisResult] = useState<AnalysisData | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const pollingInterval = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopPolling = () => {
    if (pollingInterval.current !== null) {
      clearInterval(pollingInterval.current);
      pollingInterval.current = null;
    }
  };

  useEffect(() => stopPolling, []);

  // Smooth progress animation without resetting between uploading -> analyzing
  useEffect(() => {
    if (status === 'uploading' || status === 'analyzing') {
      const interval = window.setInterval(() => {
        setProgress((prev) => (prev >= 95 ? prev : Math.min(95, prev + Math.random() * 5)));
      }, 300);
      return () => clearInterval(interval);
    }
    if (status === 'completed' || status === 'error') {
      setProgress(100);
    }
  }, [status]);

  const resetAll = () => {
    stopPolling();
    setFile(null);
    setStatus('idle');
    setAnalysisResult(null);
    setErrorMessage('');
    setProgress(0);
    setCopied(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (f: File) => {
    stopPolling();
    setAnalysisResult(null);
    setProgress(0);
    setCopied(false);

    const isPdf = f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      setFile(null);
      setStatus('error');
      setErrorMessage('Please select a valid PDF file (.pdf).');
      return;
    }
    if (f.size === 0) {
      setFile(null);
      setStatus('error');
      setErrorMessage('The selected PDF file is empty.');
      return;
    }
    if (f.size > MAX_FILE_SIZE_BYTES) {
      setFile(null);
      setStatus('error');
      setErrorMessage('File size exceeds the 10 MB limit.');
      return;
    }

    setFile(f);
    setStatus('idle');
    setErrorMessage('');
  };

  const handleUploadAndAnalyze = async () => {
    if (!file) {
      setStatus('error');
      setErrorMessage('Please select a PDF file.');
      return;
    }

    stopPolling();
    setProgress(5);
    setErrorMessage('');
    setAnalysisResult(null);
    setCopied(false);
    setStatus('uploading');

    const formData = new FormData();
    formData.append('resume', file);

    try {
      const uploadRes = await axios.post<{ resumeId: string }>(`${API_BASE_URL}/upload`, formData, {
        timeout: 30000,
      });
      const resumeId = uploadRes.data.resumeId;
      if (!resumeId) {
        throw new Error('Server did not return a resumeId.');
      }

      setProgress((prev) => Math.max(prev, 35));
      await axios.post(`${API_BASE_URL}/analyze`, { resumeId }, { timeout: 15000 });
      setStatus('analyzing');

      let attempts = 0;
      pollingInterval.current = window.setInterval(async () => {
        attempts += 1;
        if (attempts > MAX_POLL_ATTEMPTS) {
          stopPolling();
          setErrorMessage('Analysis timed out. Please try again.');
          setStatus('error');
          return;
        }

        try {
          const statusRes = await axios.get<{ status: string; data?: AnalysisData; message?: string }>(
            `${API_BASE_URL}/analysis/status/${resumeId}`,
            { timeout: 10000 }
          );

          if (statusRes.data.status === 'COMPLETED' && statusRes.data.data) {
            stopPolling();
            setAnalysisResult(statusRes.data.data);
            setStatus('completed');
          } else if (statusRes.data.status === 'FAILED') {
            stopPolling();
            setErrorMessage(statusRes.data.message || 'Analysis failed.');
            setStatus('error');
          }
        } catch (pollErr) {
          stopPolling();
          setErrorMessage(extractErrorMessage(pollErr, 'Could not fetch analysis status.'));
          setStatus('error');
        }
      }, 3000);
    } catch (uploadErr) {
      stopPolling();
      setErrorMessage(extractErrorMessage(uploadErr, 'File upload failed.'));
      setStatus('error');
    }
  };

  const handleDrag = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') setDragActive(true);
    if (e.type === 'dragleave') setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const copySummary = async () => {
    if (!analysisResult) return;
    const text = [
      `Overall Score: ${analysisResult.overallScore} / 100`,
      '',
      `Summary: ${analysisResult.summary}`,
      '',
      'Strengths:',
      ...analysisResult.strengths.map((s) => `- ${s}`),
      '',
      `Suggestion: ${analysisResult.suggestion}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable in restricted contexts; ignore silently
    }
  };

  const downloadPDF = () => {
    if (!analysisResult) return;

    const doc = new jsPDF();
    const marginX = 16;
    const pageWidth = doc.internal.pageSize.getWidth();
    const maxWidth = pageWidth - marginX * 2;
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = 20;

    const ensureSpace = (needed = 12) => {
      if (y + needed > pageHeight - 16) {
        doc.addPage();
        y = 20;
      }
    };

    const writeWrapped = (text: string, x: number, lineHeight = 6) => {
      const lines = doc.splitTextToSize(text, maxWidth - (x - marginX)) as string[];
      for (const line of lines) {
        ensureSpace(lineHeight);
        doc.text(line, x, y);
        y += lineHeight;
      }
    };

    // Header
    doc.setFontSize(20);
    doc.setTextColor(30, 41, 59);
    doc.text('AI Resume Analysis', marginX, y);
    y += 7;

    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    const metaLine = file
      ? `File: ${file.name}  |  Generated by TechToe`
      : 'Generated by TechToe AI Resume Analyzer';
    doc.text(metaLine, marginX, y);
    y += 5;

    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 10;

    // Score callout
    doc.setFontSize(13);
    doc.setTextColor(79, 70, 229);
    doc.text(`Overall Score: ${analysisResult.overallScore} / 100`, marginX, y);
    y += 10;

    // Summary
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Summary', marginX, y);
    y += 6;
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    writeWrapped(analysisResult.summary, marginX);
    y += 6;

    // Strengths
    ensureSpace(14);
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Key Strengths', marginX, y);
    y += 7;
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    analysisResult.strengths.forEach((s) => {
      writeWrapped(`- ${s}`, marginX + 3);
      y += 1;
    });
    y += 5;

    // Suggestion
    ensureSpace(14);
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('Top Actionable Suggestion', marginX, y);
    y += 6;
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    writeWrapped(analysisResult.suggestion, marginX);

    doc.save('resume_analysis.pdf');
  };

  const isProcessing = status === 'uploading' || status === 'analyzing';
  const clampedScore = analysisResult ? Math.max(0, Math.min(100, analysisResult.overallScore)) : 0;
  const scoreMeta = getScoreMeta(clampedScore);
  const circleRadius = 36;
  const circleCircumference = 2 * Math.PI * circleRadius;
  const circleOffset = circleCircumference - (clampedScore / 100) * circleCircumference;

  return (
    <div className="min-h-screen bg-gradient-to-b from-indigo-50/60 via-slate-50 to-slate-100/70 text-slate-900 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-10 border-b border-slate-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="TechToe logo" className="h-8 w-8 rounded-lg object-contain" />
            <span className="text-base font-bold tracking-tight text-slate-900">TechToe</span>
            <span className="hidden items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-indigo-200/70 sm:inline-flex">
              <RiSparklingLine className="h-3.5 w-3.5" />
              AI Resume Suite
            </span>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 text-xs text-slate-500 sm:inline-flex">
              <FiShield className="h-3.5 w-3.5 text-emerald-600" />
              PDF up to 10 MB
            </span>
            {(file || analysisResult || status === 'error') && !isProcessing && (
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
              >
                <FiRefreshCw className="h-3.5 w-3.5" />
                New Analysis
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero */}
        <div className="mx-auto mb-8 max-w-2xl text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            AI Resume Analyzer
          </h1>
          <p className="mt-2.5 text-sm text-slate-600 sm:text-base">
            Upload your PDF resume to get an instant executive summary, key strengths, actionable
            improvements, and a downloadable PDF report.
          </p>
        </div>

        {/* Upload Card */}
        <section
          aria-label="Resume upload"
          className="mx-auto max-w-2xl rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-7"
        >
          <div
            className={`rounded-xl border-2 border-dashed p-6 transition-all sm:p-8 ${
              dragActive
                ? 'border-indigo-500 bg-indigo-50/50'
                : file
                  ? 'border-indigo-200 bg-slate-50/70'
                  : 'border-slate-300 bg-slate-50/50 hover:border-indigo-400 hover:bg-indigo-50/20'
            }`}
            onDragEnter={handleDrag}
            onDragOver={handleDrag}
            onDragLeave={handleDrag}
            onDrop={handleDrop}
          >
            <label className="flex cursor-pointer flex-col items-center justify-center gap-3 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-100">
                {file ? <FiFileText className="h-6 w-6" /> : <FiUpload className="h-6 w-6" />}
              </div>

              {file ? (
                <div className="flex flex-col items-center gap-1">
                  <span className="max-w-xs truncate text-sm font-semibold text-slate-800 sm:max-w-md">
                    {file.name}
                  </span>
                  <span className="text-xs text-slate-500">
                    {formatFileSize(file.size)} · Click to replace PDF
                  </span>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1">
                  <span className="text-sm font-medium text-slate-700 sm:text-base">
                    Drag &amp; drop a PDF or click to upload
                  </span>
                  <span className="text-xs text-slate-500">
                    Supports text &amp; scanned PDFs up to 10 MB
                  </span>
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                disabled={isProcessing}
                onChange={(e) => {
                  if (e.target.files?.[0]) handleFileChange(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>

            {file && !isProcessing && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={resetAll}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 transition-colors"
                >
                  <FiX className="h-3.5 w-3.5" />
                  Clear file
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleUploadAndAnalyze}
            disabled={!file || isProcessing}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 transition-colors"
          >
            {isProcessing ? (
              <>
                <FiLoader className="h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <RiSparklingLine className="h-4 w-4" />
                Upload &amp; Analyze
              </>
            )}
          </button>

          {/* Error Banner */}
          {status === 'error' && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              <FiAlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <p className="font-medium break-words">{errorMessage}</p>
            </div>
          )}

          {/* Progress & Workflow Stage Indicator */}
          {isProcessing && (
            <div className="mt-5 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-indigo-900">
                <span>
                  {status === 'uploading'
                    ? 'Uploading file to secure storage...'
                    : 'Analyzing resume with AI workflow...'}
                </span>
                <span>{Math.round(progress)}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                <div
                  className="h-2 rounded-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] font-medium">
                <div
                  className={`rounded-md py-1 ${
                    status === 'uploading'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  1. Upload PDF
                </div>
                <div
                  className={`rounded-md py-1 ${
                    status === 'analyzing'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-400 ring-1 ring-slate-200'
                  }`}
                >
                  2. AI Evaluation
                </div>
                <div className="rounded-md bg-white py-1 text-slate-400 ring-1 ring-slate-200">
                  3. Report Ready
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Analysis Results Dashboard */}
        {status === 'completed' && analysisResult && (
          <section
            aria-label="Analysis result"
            className="mx-auto mt-8 max-w-4xl space-y-5"
          >
            {/* Score & Action Header */}
            <div className="flex flex-col gap-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <div className="flex items-center gap-5">
                {/* Circular Score Gauge */}
                <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                  <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88" aria-hidden="true">
                    <circle
                      cx="44"
                      cy="44"
                      r={circleRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      className="text-slate-100"
                    />
                    <circle
                      cx="44"
                      cy="44"
                      r={circleRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={circleCircumference}
                      strokeDashoffset={circleOffset}
                      className={`${scoreMeta.strokeClass} transition-all duration-700`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold text-slate-900">{clampedScore}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      / 100
                    </span>
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900 sm:text-2xl">
                      <FiCheckCircle className="h-5 w-5 text-emerald-500" />
                      Analysis Result
                    </h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${scoreMeta.badgeClass}`}>
                      {scoreMeta.label}
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-slate-600">
                    <strong>Overall Score:</strong>{' '}
                    <span className={scoreMeta.textClass}>{analysisResult.overallScore} / 100</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={copySummary}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors sm:flex-none"
                >
                  {copied ? (
                    <>
                      <FiCheck className="h-4 w-4 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <FiCopy className="h-4 w-4" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={downloadPDF}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition-colors sm:flex-none"
                >
                  <FiDownload className="h-4 w-4" />
                  Download PDF
                </button>
              </div>
            </div>

            {/* Structured Cards */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Executive Summary */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6 md:col-span-2">
                <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                  <FiFileText className="h-4 w-4 text-indigo-600" />
                  Summary
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
                  {analysisResult.summary}
                </p>
              </div>

              {/* Strengths */}
              <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                  <RiLightbulbFlashLine className="h-4 w-4 text-amber-500" />
                  Strengths
                </h3>
                <ul className="mt-3 space-y-2.5">
                  {analysisResult.strengths.map((s, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700"
                    >
                      <FiCheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Actionable Suggestion */}
              <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white p-5 shadow-sm sm:p-6">
                <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-amber-800">
                  <FiAlertCircle className="h-4 w-4 text-amber-600" />
                  Suggestion
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-700 sm:text-base">
                  {analysisResult.suggestion}
                </p>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200/70 bg-white/60 py-4 text-center text-xs text-slate-500">
        TechToe AI Resume Analyzer · Built with React, Orkes Conductor &amp; Google Gemini
      </footer>
    </div>
  );
};

export default App;
