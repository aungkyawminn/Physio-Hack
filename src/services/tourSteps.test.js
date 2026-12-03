import test from 'node:test';
import assert from 'node:assert/strict';
import { TOUR_STEPS } from './tourSteps.js';
import { MESSAGES } from './i18n.js';

test('Guided tour defines 9 start-to-end visual steps with complete EN and MY translations', () => {
  assert.equal(TOUR_STEPS.length, 9);
  const seenIds = new Set();

  for (const step of TOUR_STEPS) {
    assert.ok(step.id && !seenIds.has(step.id), `Duplicate or missing step id: ${step.id}`);
    seenIds.add(step.id);

    const keys = [step.categoryKey, step.titleKey, step.benefitKey, step.howKey, step.controlKey];
    for (const key of keys) {
      assert.equal(typeof MESSAGES.en[key], 'string', `Missing EN key: ${key}`);
      assert.ok(MESSAGES.en[key].trim().length > 0, `Empty EN key: ${key}`);
      assert.equal(typeof MESSAGES.my[key], 'string', `Missing MY key: ${key}`);
      assert.ok(MESSAGES.my[key].trim().length > 0, `Empty MY key: ${key}`);
    }
  }
});
