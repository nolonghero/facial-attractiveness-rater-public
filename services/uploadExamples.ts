import type { ViewKind } from '../types';

export interface UploadExample {
  src: string;
  alt: 'Example';
}

const UPLOAD_EXAMPLES: Record<ViewKind, UploadExample> = {
  front: { src: '/front-example.jpg', alt: 'Example' },
  side: { src: '/side-example.jpg', alt: 'Example' },
};

export function uploadExampleFor(view: ViewKind): UploadExample {
  return UPLOAD_EXAMPLES[view];
}
