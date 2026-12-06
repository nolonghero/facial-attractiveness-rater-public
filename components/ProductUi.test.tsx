import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MappingWalkthrough } from './MappingWalkthrough';
import { WorkflowOverview } from './WorkflowOverview';
import { Spinner } from './Spinner';
import { PrecisionResult } from './PrecisionResult';
import { createTemplateLandmarkSet } from '../services/landmarkSchema';
import { calculateMeasurements } from '../services/measurementEngine';
import { scoreMeasurements } from '../services/scoringEngine';
import type { AnalysisResultV2, CaptureQuality } from '../types';

describe('product navigation and clear progress', () => {
  it.each(['en', 'vi'] as const)('offers real reference previews and explicit carousel controls in %s', (language) => {
    const html = renderToStaticMarkup(<MappingWalkthrough language={language} />);
    expect(html).toContain('/guides/landmark-reference-front.png');
    expect(html).toContain('landmark-guide-reticle');
    expect(html).toContain(language === 'vi' ? 'Ví dụ tiếp' : 'Next example');
    expect(html).toContain(language === 'vi' ? 'Ví dụ trước' : 'Previous example');
    expect(html).toContain(language === 'vi' ? 'không kéo điểm để giống tỷ lệ' : 'don’t move points to copy');
    expect(html).toContain('aria-live="polite"');
  });
  it.each(['en', 'vi'] as const)('explains the complete three-step workflow in %s', (language) => {
    const html = renderToStaticMarkup(<WorkflowOverview language={language} photoCount={1} />);
    expect(html).toContain('1/2');
    expect(html.match(/<li[ >]/g)).toHaveLength(3);
    expect(html).toContain('aria-current="step"');
    expect(html).toContain(language === 'vi' ? 'Kiểm tra mốc' : 'Check landmarks');
    expect(html).toContain(language === 'vi' ? 'Xem kết quả' : 'Read your report');
    expect(html).not.toContain('cephalometric');
    expect(html).not.toContain('/guides/landmark-reference-front.png');
  });

  it.each(['en', 'vi'] as const)('reports the actual loading phase without invented milestones in %s', (language) => {
    const mapping = renderToStaticMarkup(<Spinner language={language} stage="mapping" />);
    const report = renderToStaticMarkup(<Spinner language={language} stage="report" />);
    expect(mapping).toContain(language === 'vi' ? 'Đang chuẩn bị bản đồ' : 'Preparing your face maps');
    expect(report).toContain(language === 'vi' ? 'Đang chuẩn bị báo cáo' : 'Preparing your report');
    expect(mapping).not.toContain('15–30');
    expect(mapping).toContain('role="status"');
  });

  it.each(['en', 'vi'] as const)('gives each report real, unique section destinations in %s', (language) => {
    const landmarks = { front: createTemplateLandmarkSet('front', 1024, 1024), side: createTemplateLandmarkSet('side', 1024, 1024) };
    const quality = (view: 'front' | 'side'): CaptureQuality => ({ view, passed: false, confidence: .5, checks: [], faceHeightPixels: 500, yaw: null, pitch: null, roll: null });
    const captureQuality = { front: quality('front'), side: quality('side') };
    const measured = scoreMeasurements(calculateMeasurements(landmarks.front, landmarks.side), 'male', captureQuality);
    const result: AnalysisResultV2 = { version: 2, adultOnlyConfirmed: true, presentationFrame: 'male', landmarks, captureQuality, ...measured, createdAt: 1 };
    const html = renderToStaticMarkup(<><PrecisionResult result={result} language={language} imageUrls={{ front: '/front.jpg', side: '/side.jpg' }} /><PrecisionResult result={result} language={language} imageUrls={{ front: '/front.jpg', side: '/side.jpg' }} /></>);
    const destinations = [...html.matchAll(/href="#([^"]+)"/g)].map((match) => match[1]);
    expect(destinations).toHaveLength(10);
    expect(new Set(destinations).size).toBe(10);
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    destinations.forEach((id) => expect(html).toContain(`id="${id}"`));
    expect(html).toContain('bell-curve-container');
    expect(html).toContain('precision-measurements');
    expect(html).toContain(language === 'vi' ? 'Bản đồ chưa đủ:' : 'Mapping incomplete:');
    expect(html).toContain(language === 'vi' ? 'Chất lượng ảnh:' : 'Photo quality:');
    expect(html).toContain(language === 'vi' ? 'tiếp tục với ảnh hiện tại' : 'continue with the current photos');
    expect(html).toContain(language === 'vi' ? 'Thang điểm Hài hòa hình học' : 'Geometric Harmony score spectrum');
    expect(html).toContain(language === 'vi' ? 'Báo cáo này chỉ có điểm hài hòa hình học.' : 'This report contains geometric harmony only.');
    expect(html).not.toContain(language === 'vi' ? 'được trình bày riêng bên dưới' : 'AI Misc, Angularity and Dimorphism are assessed separately below.');
  });
});
