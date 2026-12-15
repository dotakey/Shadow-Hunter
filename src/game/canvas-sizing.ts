/** Calculate a safe canvas backing-store scale for the available pixel budget. */
export function getCanvasPixelRatio(
  width: number,
  height: number,
  devicePixelRatio: number,
  pixelBudget = 4_194_304,
): number {
  const safeWidth = Number.isFinite(width) ? Math.max(1, width) : 1;
  const safeHeight = Number.isFinite(height) ? Math.max(1, height) : 1;
  const requested = Number.isFinite(devicePixelRatio)
    ? Math.max(0.5, Math.min(2, devicePixelRatio))
    : 1;
  const budget = Number.isFinite(pixelBudget) ? Math.max(1, pixelBudget) : 4_194_304;
  return Math.min(requested, Math.sqrt(budget / (safeWidth * safeHeight)));
}
