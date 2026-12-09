import { assertEquals, assertRejects } from 'jsr:@std/assert';
import { removeInBatches } from './remove-in-batches.ts';

Deno.test('removeInBatches: splits paths into batches of at most 1,000', async () => {
  const paths = Array.from({ length: 2005 }, (_, i) => `file_${i}.jpg`);
  const batchSizes: number[] = [];
  const error = await removeInBatches(paths, async (batch) => {
    batchSizes.push(batch.length);
    return { error: null };
  });
  assertEquals(error, null);
  assertEquals(batchSizes, [1000, 1000, 5]);
});

Deno.test('removeInBatches: stops after the first failed batch', async () => {
  const calls: string[][] = [];
  const failure = { message: 'Storage unavailable' };
  const error = await removeInBatches(
    ['a', 'b', 'c', 'd', 'e'],
    async (batch) => {
      calls.push(batch);
      return { error: calls.length === 2 ? failure : null };
    },
    2,
  );
  assertEquals(error, failure);
  assertEquals(calls, [
    ['a', 'b'],
    ['c', 'd'],
  ]);
});

Deno.test('removeInBatches: rejects invalid batch sizes', async () => {
  await assertRejects(() => removeInBatches([], async () => ({ error: null }), 1001), RangeError);
  await assertRejects(() => removeInBatches([], async () => ({ error: null }), 0), RangeError);
});
