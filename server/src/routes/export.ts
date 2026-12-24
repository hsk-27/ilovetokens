import { Router } from 'express';
import { ExportRequestSchema } from '../schemas.js';
import { generateExportCode } from '../engine/exporter.js';
import { MODEL_CATALOG } from '../engine/pricing.js';

const router = Router();

router.get('/models', (_req, res) => {
  res.json({ models: MODEL_CATALOG });
});

router.post('/export', (req, res, next) => {
  try {
    const parsed = ExportRequestSchema.parse(req.body);
    const exported = generateExportCode(parsed);
    res.json(exported);
  } catch (err) {
    next(err);
  }
});

export default router;
