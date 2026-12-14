import { prisma } from '../config/prisma.js';

export async function myWorkspace(req,res,next){
 try {
  const faculty=await prisma.faculty.findUnique({where:{userId:req.user.sub},include:{department:true,assignments:{include:{subject:{include:{semester:true,enrollments:{include:{student:{include:{department:true,attendance:true,assessments:true,results:true}}}}}}}}}});
  if(!faculty)return res.status(404).json({message:'No faculty profile is linked to this account.'});
  const subjects=faculty.assignments.map(a=>({id:a.subject.id,code:a.subject.code,name:a.subject.name,credits:a.subject.credits,semester:a.subject.semester,students:a.subject.enrollments.map(e=>({id:e.student.id,usn:e.student.usn,fullName:e.student.fullName,semester:e.student.semester,attendance:e.student.attendance.filter(x=>x.subjectId===a.subject.id),assessments:e.student.assessments.filter(x=>x.subjectId===a.subject.id),results:e.student.results.filter(x=>x.subjectId===a.subject.id)}))}));
  res.json({faculty:{id:faculty.id,fullName:faculty.fullName,employeeCode:faculty.employeeCode,department:faculty.department},subjects,studentCount:new Set(subjects.flatMap(s=>s.students.map(x=>x.id))).size});
 }catch(e){next(e)}
}
export async function saveFacultyRecord(req,res,next){
 try {
  const faculty=await prisma.faculty.findUnique({where:{userId:req.user.sub},include:{assignments:true}});
  if(!faculty)return res.status(404).json({message:'Faculty profile not found.'});
  const {studentId,subjectId,type,...values}=req.body;
  if(!faculty.assignments.some(a=>a.subjectId===subjectId))return res.status(403).json({message:'You can only record marks or attendance for subjects assigned to you.'});
  const enrollment=await prisma.enrollment.findUnique({where:{studentId_subjectId:{studentId,subjectId}}});
  if(!enrollment)return res.status(400).json({message:'Student is not enrolled in this subject.'});
  if(type==='attendance'){
   const held=Number(values.classesHeld),attended=Number(values.classesAttended);
   if(!Number.isInteger(held)||held<1||!Number.isInteger(attended)||attended<0||attended>held)return res.status(400).json({message:'Enter valid classes held and attended.'});
   const row=await prisma.attendance.upsert({where:{studentId_subjectId:{studentId,subjectId}},create:{studentId,subjectId,classesHeld:held,classesAttended:attended},update:{classesHeld:held,classesAttended:attended,recordedAt:new Date()}});return res.status(201).json({attendance:row});
  }
  const score=Number(values.score),maxScore=Number(values.maxScore);
  if(!Number.isFinite(score)||!Number.isFinite(maxScore)||maxScore<=0||score<0||score>maxScore)return res.status(400).json({message:'Score must be between zero and the maximum score.'});
  if(type==='assessment') {const row=await prisma.assessment.create({data:{studentId,subjectId,title:String(values.title||'Assessment').slice(0,100),score,maxScore}});return res.status(201).json({assessment:row});}
  if(type==='result') {const semesterNo=Number(values.semesterNo);if(!Number.isInteger(semesterNo)||semesterNo<1||semesterNo>12)return res.status(400).json({message:'Enter a valid semester number.'});const row=await prisma.academicResult.upsert({where:{studentId_subjectId_semesterNo:{studentId,subjectId,semesterNo}},create:{studentId,subjectId,semesterNo,score,maxScore},update:{score,maxScore,resultDate:new Date()}});return res.status(201).json({result:row});}
  return res.status(400).json({message:'Unknown academic record type.'});
 }catch(e){next(e)}
}
