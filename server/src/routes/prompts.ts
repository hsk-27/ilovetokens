import { Router } from 'express';
import { prisma } from '../db.js';
import { SavedPromptCreateSchema, SavedPromptUpdateSchema } from '../schemas.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

    const prompts = await prisma.savedPrompt.findMany({
      where: {
        ...(category && category !== 'all' ? { category } : {}),
        ...(search
          ? {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
                { content: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { updatedAt: 'desc' },
      include: {
        _count: { select: { runs: true } },
        runs: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            originalTokens: true,
            optimizedTokens: true,
            tokensSaved: true,
            reductionPct: true,
            retentionScore: true,
            createdAt: true,
          },
        },
      },
    });

    res.json({ prompts });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const parsed = SavedPromptCreateSchema.parse(req.body);
    const prompt = await prisma.savedPrompt.create({
      data: parsed,
    });
    res.status(201).json({ prompt });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const parsed = SavedPromptUpdateSchema.parse(req.body);
    const prompt = await prisma.savedPrompt.update({
      where: { id: req.params.id },
      data: parsed,
    });
    res.json({ prompt });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await prisma.savedPrompt.delete({ where: { id: req.params.id } });
    res.json({ deleted: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
});

export default router;
