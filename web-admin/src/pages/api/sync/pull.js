import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ message: 'Method Not Allowed' });

  const tenantId = req.headers['x-tenant-id'] || 'T-001';
  const branchId = req.headers['x-branch-id'];
  const cursorId = req.query.cursor;

  try {
    const events = await prisma.outboxEvent.findMany({
      where: {
        tenantId,
        ...(branchId ? { branchId } : {})
      },
      take: 100,
      skip: cursorId ? 1 : 0,
      ...(cursorId ? { cursor: { id: cursorId } } : {}),
      orderBy: { createdAt: 'asc' }
    });

    const nextCursor = events.length === 100 ? events[events.length - 1].id : null;

    res.status(200).json({ events, nextCursor });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: 'Internal server error' });
  }
}
