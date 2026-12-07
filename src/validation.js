const types = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' };
export function validateFile(file) {
  if (!Object.hasOwn(types, file.type)) return 'Choose a PNG, JPEG or WebP image.';
  if (!file.size || file.size > 20 * 1024 * 1024) return 'Images must be between 1 byte and 20 MB.';
  return '';
}
export function outputName(name, type, status) {
  const stem = name.replace(/\.[^.]*$/, '') || 'image';
  return `${stem}-${status === 'removed' ? 'clean' : 'original'}.${types[type] || 'png'}`;
}
