import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createTemplateLandmarkSet } from '../services/landmarkSchema';
import { mappingRegionsFor } from '../services/mappingGuide';
import { FaceMapSignature, faceMapSignaturePaths } from './FaceMapSignature';

describe('FaceMapSignature', () => {
  it('uses only approved guide lines and reviewed visible points', () => {
    const template = createTemplateLandmarkSet('front', 1024, 1536);
    const reviewed = {
      ...template,
      verified: false,
      points: template.points.map((point, index) => ({
        ...point,
        source: 'manual' as const,
        reviewState: index < 12 ? 'confirmed' as const : 'pending' as const,
      })),
    };
    const paths = faceMapSignaturePaths('front', reviewed);
    const allowedEdges = new Set(mappingRegionsFor('front').flatMap((region) => region.guideLines.flatMap((line) =>
      line.slice(1).map((id, index) => `${line[index]}|${id}`),
    )));

    expect(paths.length).toBeGreaterThan(0);
    paths.forEach((path) => {
      path.points.slice(1).forEach((point, index) => {
        expect(allowedEdges.has(`${path.points[index].id}|${point.id}`)).toBe(true);
      });
      path.points.forEach((point) => expect(reviewed.points.findIndex((candidate) => candidate.id === point.id)).toBeLessThan(12));
    });
  });

  it.each(['en', 'vi'] as const)('renders accessible front and side map context in %s', (language) => {
    const landmarks = {
      front: { ...createTemplateLandmarkSet('front', 1024, 1536), verified: true },
      side: { ...createTemplateLandmarkSet('side', 1024, 1536), verified: true },
    };
    const html = renderToStaticMarkup(<FaceMapSignature landmarks={landmarks} language={language} />);

    expect(html).toContain('<canvas');
    expect(html).toContain('role="img"');
    expect(html).toContain(language === 'vi' ? 'Chữ ký bản đồ khuôn mặt' : 'Face map signature');
    expect(html).toContain(language === 'vi' ? 'Chính diện' : 'Front');
    expect(html).toContain(language === 'vi' ? 'Góc nghiêng' : 'Side');
  });

  it('provides a compact, user-controlled view switch', () => {
    const landmarks = {
      front: { ...createTemplateLandmarkSet('front', 1024, 1536), verified: true },
      side: { ...createTemplateLandmarkSet('side', 1024, 1536), verified: true },
    };
    const html = renderToStaticMarkup(<FaceMapSignature landmarks={landmarks} language="en" compact />);
    expect(html).toContain('face-map-signature is-compact');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-pressed="false"');
  });
});
