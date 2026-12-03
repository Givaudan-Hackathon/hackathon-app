export function isPublicDemo(): boolean {
  const mode = process.env.APP_MODE ?? 'development';
  if (mode !== 'development' && mode !== 'public-demo') {
    throw new Error('APP_MODE doit valoir development ou public-demo.');
  }
  if (process.env.NODE_ENV === 'production' && mode !== 'public-demo') {
    throw new Error('Le mode production doit être public-demo.');
  }
  return mode === 'public-demo';
}
