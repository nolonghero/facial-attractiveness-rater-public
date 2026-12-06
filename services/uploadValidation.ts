/** MIME-less files are accepted by extension, then still decoded before use. */
export function isSupportedPhoto(file: Pick<File, 'type' | 'name'>): boolean {
  return file.type
    ? ['image/jpeg', 'image/png', 'image/webp'].includes(file.type.toLowerCase())
    : /\.(jpe?g|png|webp)$/i.test(file.name);
}
