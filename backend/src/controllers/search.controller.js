import { extractIndustrialRequirement } from '../services/aiExtraction.service.js';
import { searchSparePartsAndInventory } from '../services/search.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function extractRequirement(req, res) {
  const result = await extractIndustrialRequirement(req.body.text);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Requirement extracted successfully',
    data: result,
  });
}

export async function searchInventory(req, res) {
  const result = await searchSparePartsAndInventory(req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Spare part search completed',
    data: result,
  });
}
