import { prisma } from '../config/prisma.js';

async function resolveStudent(req) {
  if (req.user.role === 'STUDENT') {
    return prisma.student.findUnique({ where: { userId: req.user.sub }, include: profileInclude });
  }
  const requestedStudentId = req.body?.studentId || req.query?.studentId;
  if (req.user.role === 'ADMIN' && requestedStudentId) {
    return prisma.student.findUnique({ where: { id: requestedStudentId }, include: profileInclude });
  }
  if (req.user.role === 'FACULTY' && requestedStudentId) {
    const faculty = await prisma.faculty.findUnique({ where: { userId: req.user.sub }, include: { assignments: { include: { subject: { include: { enrollments: true } } } } } });
    const allowed = faculty?.assignments.some(a => a.subject.enrollments.some(e => e.studentId === requestedStudentId));
    if (allowed) return prisma.student.findUnique({ where: { id: requestedStudentId }, include: profileInclude });
  }
  return null;
}

const profileInclude = {
  results: { include: { subject: true }, orderBy: { semesterNo: 'asc' } },
  attendance: { include: { subject: true } },
  assessments: { include: { subject: true }, orderBy: { assessedAt: 'desc' }, take: 30 },
  recommendations: { orderBy: { createdAt: 'desc' }, take: 10 },
};

function buildInsights(student) {
  const insights = [];
  const attendance = student.attendance.map(a => ({
    subject: a.subject.name,
    percent: a.classesHeld ? (a.classesAttended / a.classesHeld) * 100 : 0,
  }));
  const results = student.results.map(r => ({
    subject: r.subject.name,
    percent: r.maxScore ? (r.score / r.maxScore) * 100 : 0,
    semester: r.semesterNo,
  }));
  const assessments = student.assessments.map(a => ({
    subject: a.subject.name,
    title: a.title,
    percent: a.maxScore ? (a.score / a.maxScore) * 100 : 0,
  }));

  for (const a of attendance) {
    if (a.percent < 75) insights.push({ category: 'attendance', subject: a.subject, value: Number(a.percent.toFixed(1)), message: `Attendance in ${a.subject} is ${a.percent.toFixed(1)}%. Review the institution's attendance requirements and discuss a recovery plan with faculty.` });
  }
  for (const r of results) {
    if (r.percent < 50) insights.push({ category: 'performance', subject: r.subject, value: Number(r.percent.toFixed(1)), message: `The recorded result for ${r.subject} is ${r.percent.toFixed(1)}%. Prioritize reviewing the topics assessed and ask the subject faculty for targeted practice.` });
  }
  if (!insights.length && (attendance.length || results.length || assessments.length)) {
    insights.push({ category: 'progress', message: 'No low-attendance or low-result indicator was found in the available records. Continue tracking upcoming assessments and semester results.' });
  }
  if (!attendance.length && !results.length && !assessments.length) {
    insights.push({ category: 'data', message: 'There are not enough academic records yet to generate meaningful personalized insights. Ask faculty to add attendance, assessments or results.' });
  }
  return { attendance, results, assessments, insights };
}

export async function recommendations(req, res, next) {
  try {
    const student = await resolveStudent(req);
    if (!student) return res.status(403).json({ message: 'No authorized student profile is available for this account.' });
    const data = buildInsights(student);
    res.json({ student: { id: student.id, fullName: student.fullName }, recommendations: data.insights, source: 'computed-from-stored-academic-records' });
  } catch (error) { next(error); }
}

export async function chat(req, res, next) {
  try {
    const question = typeof req.body.message === 'string' ? req.body.message.trim() : '';
    if (!question || question.length > 1000) return res.status(400).json({ message: 'Enter a question between 1 and 1000 characters.' });
    const student = await resolveStudent(req);
    if (!student) return res.status(403).json({ message: 'This assistant can only answer for your own student profile. Faculty access requires an assigned-class authorization check.' });
    const data = buildInsights(student);
    const q = question.toLowerCase();
    let answer;
    if (q.includes('attendance')) {
      answer = data.attendance.length
        ? `Here is the attendance recorded in your profile: ${data.attendance.map(a => `${a.subject}: ${a.percent.toFixed(1)}%`).join('; ')}. These figures are calculated from classes attended divided by classes held.`
        : 'No attendance records are available in your profile yet.';
    } else if (q.includes('mark') || q.includes('score') || q.includes('result') || q.includes('performance')) {
      answer = data.results.length
        ? `Your recorded subject results are: ${data.results.map(r => `${r.subject} (semester ${r.semester}): ${r.percent.toFixed(1)}%`).join('; ')}. These are percentages calculated from stored marks, not future predictions.`
        : 'No semester result records are available yet. Once faculty records results, I can summarize them.';
    } else if (q.includes('recommend') || q.includes('improve') || q.includes('weak') || q.includes('study')) {
      answer = data.insights.map(i => i.message).join(' ') + ' Discuss any concerns with your faculty; this assistant provides academic support suggestions, not official academic decisions.';
    } else {
      answer = `I can summarize your recorded marks, attendance and improvement indicators. ${data.insights.map(i => i.message).join(' ')}`;
    }
    res.json({ answer, groundedIn: { results: data.results.length, attendanceRecords: data.attendance.length, assessments: data.assessments.length }, generatedBy: 'ScholarSense deterministic academic assistant', disclaimer: 'This response summarizes available records and is not a validated ML prediction or official academic decision.' });
  } catch (error) { next(error); }
}
