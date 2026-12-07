import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { FiUpload, FiCheckCircle, FiAlertCircle } from 'react-icons/fi';
import { RiLightbulbFlashLine } from 'react-icons/ri';
import jsPDF from 'jspdf';

interface AnalysisData {
  summary: string;
  strengths: string[];
  suggestion: string;
  overallScore: number;
}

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

const App: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<'idle' | 'uploading' | 'analyzing' | 'completed' | 'error'>('idle');
  const [analysisResult, setAnalysisResult] = useState<AnalysisData | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [progress, setProgress] = useState(0);
  const pollingInterval = useRef<number | null>(null);

  const stopPolling = () => {
    if (pollingInterval.current !== null) {
      clearInterval(pollingInterval.current);
      pollingInterval.current = null;
    }
  };

  useEffect(() => stopPolling, []);

  // Smooth progress bar animation without resetting between uploading -> analyzing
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

  const handleFileChange = (f: File) => {
    stopPolling();
    setAnalysisResult(null);
    setProgress(0);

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

  const downloadPDF = () => {
    if (!analysisResult) return;

    const doc = new jsPDF();
    const marginX = 14;
    const maxWidth = doc.internal.pageSize.getWidth() - marginX * 2;
    const pageHeight = doc.internal.pageSize.getHeight();
    let y = 20;

    const writeWrapped = (text: string, x: number, lineHeight = 6) => {
      const lines = doc.splitTextToSize(text, maxWidth - (x - marginX)) as string[];
      for (const line of lines) {
        if (y > pageHeight - 16) {
          doc.addPage();
          y = 20;
        }
        doc.text(line, x, y);
        y += lineHeight;
      }
    };

    doc.setFontSize(18);
    doc.text('AI Resume Analysis', marginX, y);
    y += 12;

    doc.setFontSize(12);
    writeWrapped(`Summary: ${analysisResult.summary}`, marginX);
    y += 4;

    doc.text('Strengths:', marginX, y);
    y += 7;
    analysisResult.strengths.forEach((s) => {
      writeWrapped(`- ${s}`, marginX + 4);
    });
    y += 4;

    doc.text('Suggestion:', marginX, y);
    y += 7;
    writeWrapped(analysisResult.suggestion, marginX + 4);
    y += 6;

    if (y > pageHeight - 16) {
      doc.addPage();
      y = 20;
    }
    doc.text(`Overall Score: ${analysisResult.overallScore} / 100`, marginX, y);

    doc.save('resume_analysis.pdf');
  };

  return (
    <div className="min-h-screen bg-gradient-to-r from-purple-50 to-blue-50 flex flex-col items-center justify-start py-12 px-4">
      <h1 className="text-4xl font-bold text-gray-800 mb-6">AI Resume Analyzer</h1>

      {/* File Upload Box */}
      <div
        className={`w-full max-w-lg p-6 bg-white rounded-xl shadow-md flex flex-col gap-4 border-2 border-dashed ${
          dragActive ? 'border-purple-400' : 'border-gray-300'
        }`}
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
      >
        <label className="flex flex-col items-center justify-center gap-2 cursor-pointer">
          <FiUpload className="text-purple-500 text-3xl" />
          <span className="text-gray-500">{file ? file.name : 'Drag & drop a PDF or click to upload'}</span>
          <input
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.[0]) handleFileChange(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </label>
        <button
          onClick={handleUploadAndAnalyze}
          disabled={!file || status === 'uploading' || status === 'analyzing'}
          className="bg-purple-500 text-white font-semibold py-2 rounded hover:bg-purple-600 disabled:opacity-50 transition-colors"
        >
          {status === 'uploading' || status === 'analyzing' ? 'Processing...' : 'Upload & Analyze'}
        </button>
        {status === 'error' && (
          <p role="alert" className="text-red-500 font-medium">
            {errorMessage}
          </p>
        )}

        {/* Progress Bar */}
        {(status === 'uploading' || status === 'analyzing') && (
          <div className="w-full mt-2">
            <div className="h-3 w-full bg-gray-200 rounded-full overflow-hidden">
              <div
                className="h-3 bg-purple-500 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              ></div>
            </div>
            <p className="text-purple-500 mt-1 text-sm font-medium">
              {status === 'uploading' ? 'Uploading file...' : 'Analyzing resume...'}
            </p>
          </div>
        )}
      </div>

      {/* Analysis Result */}
      {status === 'completed' && analysisResult && (
        <div className="mt-8 bg-white p-6 rounded-xl shadow-md w-full max-w-lg flex flex-col gap-4">
          <h2 className="text-2xl font-bold text-gray-700 flex items-center gap-2">
            <FiCheckCircle className="text-green-500" /> Analysis Result
          </h2>
          <p className="text-gray-700"><strong>Summary:</strong> {analysisResult.summary}</p>

          <div>
            <h3 className="font-semibold text-gray-600 flex items-center gap-1"><RiLightbulbFlashLine className="text-yellow-500" /> Strengths:</h3>
            <ul className="list-disc list-inside text-gray-700">
              {analysisResult.strengths.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </div>

          <div>
            <h3 className="font-semibold text-gray-600 flex items-center gap-1"><FiAlertCircle className="text-red-500" /> Suggestion:</h3>
            <p className="text-gray-700">{analysisResult.suggestion}</p>
          </div>

          <p className="text-gray-800 font-semibold"><strong>Overall Score:</strong> {analysisResult.overallScore} / 100</p>

          <button
            onClick={downloadPDF}
            className="mt-2 bg-green-500 text-white py-2 rounded hover:bg-green-600 transition-colors"
          >
            Download PDF
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
