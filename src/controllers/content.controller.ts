import type { Request, Response } from 'express';
import { z } from 'zod';
import * as contentService from '../services/content.service.ts';
import { parseRequest } from '../utils/parse-request.ts';

const id = z.coerce.number().int().positive();

const taskParams = z.object({ id });
const listTasksQuery = z.object({ topicId: id.optional() });
const createTaskBody = z.object({
  topicId: z.number().int().positive(),
  datasetId: z.number().int().positive(),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().min(1).max(10_000),
  referenceQuery: z.string().trim().min(1).max(10_000),
  requiresOrder: z.boolean().default(false),
});

export async function listTopics(_req: Request, res: Response): Promise<void> {
  res.json(await contentService.listTopics());
}

export async function listTasks(req: Request, res: Response): Promise<void> {
  const { topicId } = parseRequest(listTasksQuery, req.query);
  res.json(await contentService.listTasks(topicId));
}

export async function getTask(req: Request, res: Response): Promise<void> {
  const params = parseRequest(taskParams, req.params);
  res.json(await contentService.getTask(params.id));
}

export async function createTask(req: Request, res: Response): Promise<void> {
  const body = parseRequest(createTaskBody, req.body);
  res.status(201).json(await contentService.createTask(body));
}
