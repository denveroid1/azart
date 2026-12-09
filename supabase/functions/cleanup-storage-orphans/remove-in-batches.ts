// Remove Storage objects in batches because the Storage API accepts at most 1,000 paths per call.
type RemoveResult = { error: { message: string } | null };
type RemoveBatch = (paths: string[]) => Promise<RemoveResult>;

export async function removeInBatches(
  paths: string[],
  remove: RemoveBatch,
  batchSize = 1000,
): Promise<{ message: string } | null> {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 1000) {
    throw new RangeError('batchSize must be an integer between 1 and 1000');
  }
  for (let offset = 0; offset < paths.length; offset += batchSize) {
    const { error } = await remove(paths.slice(offset, offset + batchSize));
    if (error) return error;
  }
  return null;
}
