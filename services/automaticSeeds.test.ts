import { describe, expect, it } from 'vitest';
import { createTemplateLandmarkSet, mergeMeshIntoSemantic } from './landmarkSchema';

type MeshPoint = { x: number; y: number; z?: number };
describe('automatic semantic seed correspondence', () => {
  it.each(['front', 'side'] as const)('%s keeps outer vermilion edges separate from lip contact', view => {
    const mesh: MeshPoint[] = [];
    mesh[0] = { x: .5, y: .6, z: -.01 };
    mesh[13] = { x: .5, y: .64, z: -.01 };
    mesh[14] = { x: .5, y: .66, z: -.03 };
    mesh[17] = { x: .5, y: .7, z: -.02 };
    const mapped = mergeMeshIntoSemantic(createTemplateLandmarkSet(view, 1000, 1000), mesh, .9);
    const point = (id: string) => mapped.points.find(p => p.id === id)!;
    expect(point('labiale_superius').y).toBe(.6);
    expect(point('stomion').y).toBe(.65);
    expect(point('stomion').z).toBe(-.02);
    expect(point('labiale_inferius').y).toBe(.7);
  });
  it('does not claim detector provenance or confidence for the two front Cupid peaks', () => {
    const mesh: MeshPoint[] = [];
    mesh[0] = { x: .5, y: .6, z: -.01 };
    const mapped = mergeMeshIntoSemantic(createTemplateLandmarkSet('front', 1000, 1000), mesh, .95);
    expect(mapped.points.find(point => point.id === 'labiale_superius')).toMatchObject({ source: 'automatic' });
    for (const id of ['crista_philtri_left', 'crista_philtri_right']) {
      expect(mapped.points.find(point => point.id === id)).toMatchObject({
        source: 'template', confidence: .2, reviewState: 'pending',
      });
    }
  });
  it.each(['left', 'right'] as const)('selects the camera-facing iris in a %s profile, not the eye nearest the nose', direction => {
    const mesh: MeshPoint[] = [];
    mesh[468] = { x: direction === 'right' ? .74 : .26, y: .4, z: -.08 };
    mesh[473] = { x: direction === 'right' ? .82 : .18, y: .4, z: .11 };
    const mapped = mergeMeshIntoSemantic(createTemplateLandmarkSet('side', 1000, 1000), mesh, .9, [], direction);
    expect(mapped.points.find(p => p.id === 'iris')?.x).toBe(mesh[468].x);
  });
  it('uses the larger projected eye opening when depth is missing', () => {
    const mesh: MeshPoint[] = [];
    mesh[468] = { x: .7, y: .4 }; mesh[473] = { x: .8, y: .4 };
    mesh[33] = { x: .66, y: .4 }; mesh[133] = { x: .74, y: .4 };
    mesh[263] = { x: .79, y: .4 }; mesh[362] = { x: .81, y: .4 };
    const mapped = mergeMeshIntoSemantic(createTemplateLandmarkSet('side', 1000, 1000), mesh, .9, [], 'right');
    expect(mapped.points.find(p => p.id === 'iris')?.x).toBe(.7);
  });
});
