import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(8) });

export async function login(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: 'Enter a valid email and password (minimum 8 characters).' });
    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE' || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
    return res.json({ token, user: { id: user.id, email: user.email, role: user.role } });
  } catch (error) { next(error); }
}

export async function me(req, res, next) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.user.sub }, select: { id: true, email: true, role: true, status: true } });
    if (!user || user.status !== 'ACTIVE') return res.status(401).json({ message: 'Account is unavailable.' });
    res.json({ user });
  } catch (error) { next(error); }
}
