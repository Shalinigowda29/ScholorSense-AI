import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth.js';
import { createDepartment,createStudentAccount,createFacultyAccount,createSemester,createSubject,assignFaculty,enrollStudent,lists,academicRecords,importAcademicRows } from '../controllers/adminController.js';
const router=Router(); router.use(authenticate,authorize('ADMIN'));
router.get('/lists',lists); router.post('/import',importAcademicRows); router.get('/records',academicRecords);
router.post('/departments',createDepartment); router.post('/students',createStudentAccount); router.post('/faculty',createFacultyAccount); router.post('/semesters',createSemester); router.post('/subjects',createSubject); router.post('/assignments',assignFaculty); router.post('/enrollments',enrollStudent);
export default router;
