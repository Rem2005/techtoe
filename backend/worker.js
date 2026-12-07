const { TaskManager } = require('@io-orkes/conductor-javascript');
const pdf = require('pdf-parse');
const fs = require('fs');
const { analyzeResumeWithAI } = require('./services/aiAnalyzer');
const Analysis = require('./models/Analysis');
const Resume = require('./models/Resume');

// --- Fetch file path task ---
async function fetch_file_path_from_mongo(task) {
  const { resumeId, _createdBy } = task.inputData;
  try {
    let resume = resumeId
      ? await Resume.findById(resumeId).select('_id filePath')
      : await Resume.findOne({ _createdBy }).select('_id filePath');
    if (!resume || !resume.filePath) throw new Error('Resume not found or filePath missing');

    return { status: 'COMPLETED', outputData: { filePath: resume.filePath, resumeId: resume._id.toString() } };
  } catch (err) {
    return { status: 'COMPLETED', outputData: { filePath: null, resumeId, error: err.message } };
  }
}

// --- Process resume task ---
async function process_resume(task) {
  const { filePath, resumeId } = task.inputData;

  try {
    let dataBuffer = null;
    if (filePath && fs.existsSync(filePath)) {
      dataBuffer = await fs.promises.readFile(filePath);
    } else if (resumeId) {
      const resumeDoc = await Resume.findById(resumeId).select('fileData');
      if (resumeDoc?.fileData) {
        dataBuffer = resumeDoc.fileData;
      }
    }

    if (!dataBuffer || dataBuffer.length === 0) {
      throw new Error(`Resume file not found on disk or in database for resumeId: ${resumeId}`);
    }

    let extractedText = '';
    try {
      const data = await pdf(dataBuffer);
      extractedText = data.text?.trim() || '';
    } catch (parseErr) {
      console.warn(`pdf-parse failed (${parseErr.message}), falling back to Gemini native PDF analysis.`);
    }

    if (extractedText) console.log('Text extraction successful.');
    const analysisJson = extractedText
      ? await analyzeResumeWithAI(extractedText)
      : await analyzeResumeWithAI({ pdfBuffer: dataBuffer });
    console.log('AI analysis successful.');

    await Analysis.create({ resumeId, analysisData: analysisJson, createdAt: new Date() });
    await Resume.findByIdAndUpdate(resumeId, { status: 'COMPLETED', completedAt: new Date() });

    return { status: 'COMPLETED', outputData: { status: 'Success', message: 'Resume processed', resumeId } };
  } catch (err) {
    console.error('Resume processing failed:', err);
    if (resumeId) {
      await Resume.findByIdAndUpdate(resumeId, { status: 'FAILED', error: err.message, failedAt: new Date() }).catch(() => {});
    }
    return { status: 'COMPLETED', outputData: { status: 'Failure', message: err.message, resumeId } };
  } finally {
    if (filePath && fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath).catch(() => {});
    }
  }
}

// --- Worker initialization ---
function startWorkers(client) {
  console.log('=== STARTING ORKES WORKERS ===');
  const taskManager = new TaskManager(client, [
    { taskDefName: 'fetch_file_path_from_mongo', execute: fetch_file_path_from_mongo },
    { taskDefName: 'process_resume', execute: process_resume },
  ], { logger: console, options: { concurrency: 5, pollInterval: 1000 } });

  taskManager.startPolling();
  console.log('=== WORKERS READY AND POLLING ===');
}

module.exports = startWorkers;
