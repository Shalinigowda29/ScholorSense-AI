import {Router} from 'express';
import {authenticate,authorize} from '../middleware/auth.js';
import {myWorkspace,saveFacultyRecord} from '../controllers/facultyController.js';
const router=Router();router.use(authenticate,authorize('FACULTY'));router.get('/me',myWorkspace);router.post('/records',saveFacultyRecord);export default router;
