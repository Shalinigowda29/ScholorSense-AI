import { prisma } from '../config/prisma.js';
export async function myProfile(req, res, next) {
  try {
    const student = await prisma.student.findUnique({
      where: { userId: req.user.sub },
      include: {
        department: true,
        results: { include: { subject: true }, orderBy: { semesterNo: 'asc' } },
        attendance: { include: { subject: true } },
        assessments: { include: { subject: true }, orderBy: { assessedAt: 'desc' } },
        predictions: { orderBy: { createdAt: 'desc' }, take: 5 },
        recommendations: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });
    if (!student) return res.status(404).json({ message: 'No student profile is linked to this account.' });
    res.json({ student });
  } catch (error) { next(error); }
}
