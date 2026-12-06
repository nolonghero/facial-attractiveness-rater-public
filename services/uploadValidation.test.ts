import { describe, expect, it } from 'vitest';
import { isSupportedPhoto } from './uploadValidation';

describe('upload format validation', () => {
  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts the advertised %s format', (type) => {
    expect(isSupportedPhoto({ type, name: 'photo' })).toBe(true);
  });
  it.each(['portrait.JPG', 'portrait.jpeg', 'portrait.png', 'portrait.webp'])('permits MIME-less photo %s for subsequent decoding', (name) => {
    expect(isSupportedPhoto({ type: '', name })).toBe(true);
  });
  it.each([
    { type: 'application/pdf', name: 'photo.jpg' },
    { type: 'image/heic', name: 'photo.heic' },
    { type: 'image/svg+xml', name: 'photo.svg' },
    { type: '', name: 'photo.jpg.exe' },
  ])('rejects unsupported files instead of silently ignoring them: $name', (file) => {
    expect(isSupportedPhoto(file)).toBe(false);
  });
});
