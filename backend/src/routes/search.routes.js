import { Router } from 'express';
import * as searchController from '../controllers/search.controller.js';
import { validate } from '../middlewares/validate.js';
import { extractRequirementSchema, searchPartsSchema } from '../validators/search.validator.js';

const router = Router();

router.post(
  '/extract',
  validate({ body: extractRequirementSchema }),
  searchController.extractRequirement
);

router.post(
  '/',
  validate({ body: searchPartsSchema }),
  searchController.searchInventory
);

export default router;
