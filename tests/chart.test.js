// Where today's label sits on the Outlook's drawing (owner's screenshot, 2026-12-04: "Today 45.1" lay on the line).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { labelAbove, CHART } from '../app/js/ui/chart.js';

test('today\'s label goes where the line under it leaves room', () => {
  // the owner's case: the line comes down from the record on the left, then ticks up a little into today's dot.
  // The last step came from below, but the months before it cross the space above the dot
  const falling = [60, 75, 95, 110, 128, 120, 133, 141, 150, 158];
  assert.equal(labelAbove(falling, 155, true), false, 'below: the fall passes above the dot');
  // a line that climbs into today's dot leaves the space above it free
  const rising = [190, 186, 181, 177, 170, 166, 160, 151, 144, 139];
  assert.equal(labelAbove(rising, 130, true), true);
  // a line that crosses neither space: away from the side the last step came from, as before (OL5)
  assert.equal(labelAbove([20, 22, 21, 20], 100, true), true);
  assert.equal(labelAbove([20, 22, 21, 20], 100, false), false);
});

test('today\'s label never leaves the drawing', () => {
  assert.equal(labelAbove([190, 195, 199], 200, false), true, 'no room under a dot at the bottom edge');
  assert.equal(labelAbove([50, 60, 70], 30, true), false, 'no room above a dot at the top edge');
});

test('a price at its highest has room for its label above the dot (review, 2026-12-04)', () => {
  // at the record the line climbs into today's dot from below: under the dot the label lay on the line
  const climb = [70, 95, 110, 100, 85, 70, 60];
  assert.equal(labelAbove(climb, 51, true), true);
  assert.equal(labelAbove(climb, 41, true), true, 'a dot 41 down still has room for two lines of label above it');
  assert.ok(CHART.TOP >= 40, 'the highest value is drawn at least 40 down, so the label above it stays inside');
});
