import { prisma } from '../db/prisma.ts';

export interface TopicView {
  id: number;
  title: string;
  theoryMd: string;
  position: number;
}

export const TopicModel = {
  findAll(): Promise<TopicView[]> {
    return prisma.topic.findMany({
      select: { id: true, title: true, theoryMd: true, position: true },
      orderBy: [{ position: 'asc' }, { id: 'asc' }],
    });
  },

  async exists(id: number): Promise<boolean> {
    const topic = await prisma.topic.findUnique({ where: { id }, select: { id: true } });
    return topic !== null;
  },
};
