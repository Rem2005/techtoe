const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');
const Resume = require('./models/Resume');
const Analysis = require('./models/Analysis');

const router = express.Router();

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB (fits MongoDB 16 MB BSON limit with overhead)

// Upload directory
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

// Multer setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const safeName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}-${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter: (req, file, cb) => {
    const isPdfExt = path.extname(file.originalname).toLowerCase() === '.pdf';
    const isPdfMime =
      file.mimetype === 'application/pdf' ||
      file.mimetype === 'application/x-pdf' ||
      (file.mimetype === 'application/octet-stream' && isPdfExt);

    if (!isPdfExt || !isPdfMime) {
      return cb(new Error('Only valid PDF files (.pdf) are allowed.'));
    }
    cb(null, true);
  },
});

const handleResumeUpload = (req, res, next) => {
  upload.single('resume')(req, res, (err) => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File size exceeds the 10 MB limit.' });
    }
    return res.status(400).json({ error: err.message || 'Invalid file upload.' });
  });
};

// Health check
router.get('/', (req, res) => res.json({ ok: true, msg: 'ChainCV backend running' }));
router.get('/health', (req, res) => res.json({ ok: true, msg: 'ChainCV backend running' }));

// Upload resume
router.post('/upload', handleResumeUpload, async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

    const fileData = await fs.promises.readFile(req.file.path);
    if (fileData.length === 0) {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return res.status(400).json({ error: 'Uploaded PDF file is empty.' });
    }
    if (fileData.subarray(0, 5).toString('ascii') !== '%PDF-') {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return res.status(400).json({ error: 'Invalid PDF file. Please upload a valid PDF document.' });
    }

    const createdBy =
      typeof req.body?._createdBy === 'string' && req.body._createdBy.trim()
        ? req.body._createdBy.trim().slice(0, 120)
        : 'default-user@example.com';

    const newResume = new Resume({
      originalName: req.file.originalname,
      filePath: req.file.path,
      fileData,
      _createdBy: createdBy,
    });

    const savedResume = await newResume.save();
    res.status(201).json({
      message: 'File uploaded and ready for analysis.',
      resumeId: savedResume._id,
      fileName: savedResume.originalName,
    });
  } catch (err) {
    console.error('Error during file upload:', err);
    if (req.file?.path) await fs.promises.unlink(req.file.path).catch(() => {});
    res.status(500).json({ error: 'Server error during upload' });
  }
});

// Trigger analysis workflow
router.post('/analyze', async (req, res) => {
  const { resumeId } = req.body || {};
  try {
    if (!resumeId || typeof resumeId !== 'string') {
      return res.status(400).json({ error: 'resumeId is required' });
    }
    if (!mongoose.Types.ObjectId.isValid(resumeId)) {
      return res.status(400).json({ error: 'Invalid resumeId format' });
    }
    if (!req.orkesClient) {
      return res.status(503).json({ error: 'Workflow service is not ready' });
    }

    const resume = await Resume.findById(resumeId).select('_id _createdBy');
    if (!resume) return res.status(404).json({ error: 'Resume not found' });

    const workflowInstance = await req.orkesClient.workflowResource.startWorkflow({
      name: "resume_analysis_workflow_v2",
      version: 1,
      input: {
        resumeId: resume._id.toString(),
        _createdBy: resume._createdBy || "default-user@example.com"
      },
    });

    await Resume.findByIdAndUpdate(resumeId, { status: 'PROCESSING' });

    res.status(202).json({
      message: "Analysis workflow started successfully.",
      workflowId: typeof workflowInstance === 'string' ? workflowInstance : workflowInstance?.workflowId,
    });
  } catch (err) {
    console.error('Error starting analysis workflow:', err);
    if (resumeId && typeof resumeId === 'string' && mongoose.Types.ObjectId.isValid(resumeId)) {
      await Resume.findByIdAndUpdate(resumeId, { status: 'FAILED', error: err.message, failedAt: new Date() }).catch(() => {});
    }
    res.status(500).json({ error: 'Could not start analysis workflow' });
  }
});

// Check analysis status
router.get('/analysis/status/:resumeId', async (req, res) => {
  try {
    const { resumeId } = req.params;
    if (typeof resumeId !== 'string' || !mongoose.Types.ObjectId.isValid(resumeId)) {
      return res.status(400).json({ status: 'FAILED', message: 'Invalid resumeId format.' });
    }

    const result = await Analysis.findOne({ resumeId });
    if (result) return res.json({ status: 'COMPLETED', data: result.analysisData });

    const resume = await Resume.findById(resumeId).select('status error');
    if (!resume) {
      return res.status(404).json({ status: 'FAILED', message: 'Resume not found.' });
    }
    if (resume.status === 'FAILED') {
      return res.json({ status: 'FAILED', message: resume.error || 'Analysis failed during processing.' });
    }

    res.json({ status: 'PENDING' });
  } catch (err) {
    console.error('Error fetching analysis status:', err);
    res.status(500).json({ error: 'Server error while checking status' });
  }
});

module.exports = router;
