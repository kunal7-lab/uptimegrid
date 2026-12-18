import { Router } from 'express';
import * as searchController from '../controllers/search.controller.js';
import { requireDatabaseReady } from '../middlewares/databaseReady.js';
import { aiRateLimiter, aiSearchRateLimiter } from '../middlewares/rateLimiter.js';
import { validate } from '../middlewares/validate.js';
import { extractRequirementSchema, searchPartsSchema } from '../validators/search.validator.js';

const router = Router();

router.post(
  '/extract',
  aiRateLimiter,
  validate({ body: extractRequirementSchema }),
  searchController.extractRequirement
);

router.post(
  '/',
  requireDatabaseReady,
  aiSearchRateLimiter,
  validate({ body: searchPartsSchema }),
  searchController.searchInventory
);

export default router;
