export interface SelectionRegion { x: number; y: number; width: number; height: number; }
export interface PixelRegion { x: number; y: number; width: number; height: number; }

export function selectionToPixels(region: SelectionRegion, imageWidth: number, imageHeight: number): PixelRegion {
  const { x, y, width, height } = region;
  if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 || x + width > 1.000001 || y + height > 1.000001 || imageWidth < 1 || imageHeight < 1) throw new Error('Invalid selection');
  const left = Math.min(imageWidth - 1, Math.floor(x * imageWidth));
  const top = Math.min(imageHeight - 1, Math.floor(y * imageHeight));
  const right = Math.min(imageWidth, Math.max(left + 1, Math.ceil((x + width) * imageWidth)));
  const bottom = Math.min(imageHeight, Math.max(top + 1, Math.ceil((y + height) * imageHeight)));
  return { x: left, y: top, width: right - left, height: bottom - top };
}
