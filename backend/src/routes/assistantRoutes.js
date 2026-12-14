import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { chat, recommendations } from '../controllers/assistantController.js';
const router = Router();
router.use(authenticate);
router.post('/chat', authorize('STUDENT', 'ADMIN', 'FACULTY'), chat);
router.get('/recommendations', authorize('STUDENT', 'ADMIN', 'FACULTY'), recommendations);
export default router;
