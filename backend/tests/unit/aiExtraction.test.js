import { describe, expect, it } from 'vitest';
import {
  extractIndustrialRequirement,
  extractRequirementsDeterministically,
} from '../../src/services/aiExtraction.service.js';

describe('AI Requirement Intelligence & Deterministic Fallback', () => {
  it('parses unstructured industrial breakdown text deterministically', () => {
    const prompt =
      'Our CNC machine requires an SKF 6205 bearing urgently. Need two units within three hours near Nagpur MIDC.';
    const parsed = extractRequirementsDeterministically(prompt);

    expect(parsed.manufacturer).toBe('SKF');
    expect(parsed.partNumber).toBe('6205');
    expect(parsed.category).toBe('BEARINGS');
    expect(parsed.quantity).toBe(2);
    expect(parsed.maxDeliveryHours).toBe(3);
    expect(parsed.urgency).toBe('HIGH');
    expect(parsed.locationText).toMatch(/Nagpur MIDC/i);
    expect(parsed.machineModel).toMatch(/CNC/i);
  });

  it('uses deterministic fallback automatically when GEMINI_API_KEY is absent', async () => {
    const result = await extractIndustrialRequirement(
      'Critical line shutdown: need 4 units of Siemens 1LE1001-1CB2 5.5kW 415V motor in MIHAN within 2 hours',
      { apiKey: '' }
    );

    expect(result.source).toBe('deterministic_fallback');
    expect(result.fallbackUsed).toBe(true);
    expect(result.extracted.manufacturer).toBe('SIEMENS');
    expect(result.extracted.partNumber).toBe('1LE1001-1CB2');
    expect(result.extracted.quantity).toBe(4);
    expect(result.extracted.urgency).toBe('CRITICAL');
    expect(result.extracted.technicalSpecs).toMatchObject({ powerKw: 5.5, voltageV: 415 });
  });

  it('validates structured output from Gemini client when available', async () => {
    const mockAiClient = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
            partName: 'Deep Groove Ball Bearing 6205-2Z',
            partNumber: 'SKF-6205-2Z',
            manufacturer: 'SKF',
            category: 'BEARINGS',
            machineModel: 'Fanuc VMC-850',
            technicalSpecsJson: '{"boreMm":25}',
            quantity: 2,
            urgency: 'CRITICAL',
            locationText: 'Nagpur MIDC',
            maxDeliveryHours: 3,
            keywords: ['SKF', '6205'],
          }),
        }),
      },
    };

    const result = await extractIndustrialRequirement('Need SKF 6205-2Z', {
      apiKey: 'fake-key-for-unit-test',
      aiClient: mockAiClient,
    });

    expect(result.source).toBe('gemini');
    expect(result.fallbackUsed).toBe(false);
    expect(result.extracted.partNumber).toBe('SKF-6205-2Z');
    expect(result.extracted.technicalSpecs).toEqual({ boreMm: 25 });
  });

  it('falls back safely when Gemini returns malformed JSON or times out', async () => {
    const failingAiClient = {
      models: {
        generateContent: async () => ({ text: 'not valid json {{{' }),
      },
    };

    const result = await extractIndustrialRequirement(
      'Need 3 units of FAG 7008 bearing in Hingna MIDC',
      { apiKey: 'fake-key-for-unit-test', aiClient: failingAiClient }
    );

    expect(result.source).toBe('deterministic_fallback');
    expect(result.fallbackUsed).toBe(true);
    expect(result.extracted.manufacturer).toBe('FAG');
    expect(result.extracted.partNumber).toBe('7008');
    expect(result.extracted.quantity).toBe(3);
  });

  it('normalizes singular Gemini category labels and recovers on deprecated model 404', async () => {
    const calls = [];
    const modelFallbackClient = {
      models: {
        generateContent: async ({ model }) => {
          calls.push(model);
          if (model === 'gemini-2.5-flash') {
            const err = new Error('This model models/gemini-2.5-flash is no longer available');
            err.status = 404;
            throw err;
          }
          return {
            text: JSON.stringify({
              partName: 'SKF 6205 Bearing',
              partNumber: '6205',
              manufacturer: 'SKF',
              category: 'BEARING',
              machineModel: 'CNC',
              quantity: 2,
              urgency: 'HIGH',
              keywords: ['SKF', '6205'],
            }),
          };
        },
      },
    };

    const result = await extractIndustrialRequirement('Need two SKF 6205 bearings', {
      apiKey: 'fake-key-for-unit-test',
      model: 'gemini-2.5-flash',
      aiClient: modelFallbackClient,
    });

    expect(calls).toEqual(['gemini-2.5-flash', 'gemini-3.5-flash-lite']);
    expect(result.source).toBe('gemini');
    expect(result.model).toBe('gemini-3.5-flash-lite');
    expect(result.extracted.category).toBe('BEARINGS');
  });

  it('enforces timeout and redacts API keys if an error message leaks one', async () => {
    const slowClient = {
      models: {
        generateContent: ({ config }) =>
          new Promise((_, reject) => {
            config?.abortSignal?.addEventListener('abort', () => {
              reject(new Error('Aborted request with ?key=AIzaSyTestSecretKeyValue123456'));
            });
          }),
      },
    };

    const result = await extractIndustrialRequirement(
      'Need 2 SKF 6205 bearings in Nagpur MIDC',
      {
        apiKey: 'fake-key-for-unit-test',
        timeoutMs: 25,
        aiClient: slowClient,
      }
    );

    expect(result.source).toBe('deterministic_fallback');
    expect(result.fallbackUsed).toBe(true);
    expect(result.warnings.join(' ')).not.toContain('AIzaSyTestSecretKeyValue');
  });
});
