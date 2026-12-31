import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellAtlasPreviewPose } from '../lib/cell-atlas/preview-motion';

const steps = ['anatomy', 'navigation', 'function'] as const;

test('the cell preview never turns its illustrated interior away, even after hours of motion', () => {
  for (let seconds = 0; seconds <= 7200; seconds += 0.5) {
    const poses = steps.map((step) => cellAtlasPreviewPose(step, seconds));
    for (const pose of poses) {
      assert(Math.abs(pose.yaw) < Math.PI / 10);
      assert(Math.abs(pose.pitch) < Math.PI / 20);
    }
    // Switching guide tabs should not require a side-on or rear-facing view.
    assert(
      Math.max(...poses.map((pose) => pose.yaw)) -
        Math.min(...poses.map((pose) => pose.yaw)) <
        Math.PI / 9
    );
  }
});

test('reduced motion uses a stable view regardless of previous animation time', () => {
  for (const step of steps) {
    const stillView = cellAtlasPreviewPose(step, 0, true);
    for (const seconds of [0.5, 12, 180, 1800, 7200]) {
      assert.deepEqual(cellAtlasPreviewPose(step, seconds, true), stillView);
    }
  }
});
