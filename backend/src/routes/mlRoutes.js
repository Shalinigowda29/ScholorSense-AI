import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { predictMyPerformance } from '../controllers/mlController.js';
const router = Router();
router.use(authenticate);
router.post('/predict/me', authorize('STUDENT'), predictMyPerformance);
export default router;
