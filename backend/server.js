require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { orkesConductorClient } = require('@io-orkes/conductor-javascript');
const connectDB = require('./config/db');
const startWorkers = require('./worker');
const routes = require('./routes');

const app = express();
const port = process.env.PORT || 8080;
app.disable('x-powered-by');

// Middleware
const defaultOrigins = ['https://techtoe.vercel.app', 'http://localhost:5173', 'http://127.0.0.1:5173'];
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean)
  : defaultOrigins;

app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json());

// Initialize DB, Orkes client, routes, and workers
const initializeServer = async () => {
  try {
    await connectDB();

    const orkesClient = await orkesConductorClient({
      keyId: process.env.ORKES_KEY_ID?.trim(),
      keySecret: process.env.ORKES_KEY_SECRET?.trim(),
      serverUrl: process.env.ORKES_SERVER_URL?.trim(),
    });
    if (!orkesClient?.token) {
      throw new Error('Orkes Conductor authentication failed (empty token). Check ORKES_KEY_ID, ORKES_KEY_SECRET, and ORKES_SERVER_URL.');
    }
    console.log('✅ Orkes Conductor Client connected');

    // Make orkesClient available in routes
    app.use((req, res, next) => {
      req.orkesClient = orkesClient;
      next();
    });

    // Routes
    app.use('/', routes);

    // Fallback JSON error handler
    app.use((err, req, res, next) => {
      if (res.headersSent) return next(err);
      console.error('Unhandled Express error:', err);
      res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
    });

    // Start server
    app.listen(port, () => {
      console.log(`🚀 ChainCV backend running on http://localhost:${port}`);
      startWorkers(orkesClient);
    });
  } catch (err) {
    console.error('❌ Failed to initialize server:', err);
    process.exit(1);
  }
};

initializeServer();
