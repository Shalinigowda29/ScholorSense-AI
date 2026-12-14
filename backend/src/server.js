import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from './routes/authRoutes.js';
import academicRoutes from './routes/academicRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import mlRoutes from './routes/mlRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import facultyRoutes from './routes/facultyRoutes.js';
import { prisma } from './config/prisma.js';

const app = express();
app.use(helmet());
app.use(cors({ origin: [process.env.CLIENT_ORIGIN || 'http://localhost:5500', 'http://localhost:5500', 'http://127.0.0.1:5500'] }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300 }));
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'scholarsense-backend' }));
app.use('/api/auth', authRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/ml', mlRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/faculty', facultyRoutes);
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: 'Internal server error.' });
});

const port = Number(process.env.PORT || 5000);
const server = app.listen(port, () => console.log(`ScholarSense API listening on ${port}`));
async function shutdown() { server.close(); await prisma.$disconnect(); process.exit(0); }
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
