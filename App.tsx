// Main App component with complete bilingual support (English & Vietnamese), guided upload flow and localized UI.
import React, { useId, useState, useCallback, useRef, useEffect, useSyncExternalStore } from 'react';
import {
  Camera,
  ChartLineUp,
  Check,
  ClockCounterClockwise,
  Eye,
  Globe,
  ImageSquare,
  UploadSimple,
  Warning,
  X,
} from '@phosphor-icons/react';
import { rateAppearance } from './services/geminiService';
import { saveRating, countRatings } from './services/historyDB';
import { createAnalysisPersistenceController } from './services/analysisPersistence';
import type { AnalysisResultV2, CaptureQuality, LandmarkSet, PresentationFrame, ViewKind } from './types';
import { Spinner } from './components/Spinner';
import { PrecisionResult } from './components/PrecisionResult';
import { GuidedLandmarkEditor } from './components/GuidedLandmarkEditor';
import { RatingHistoryGallery } from './components/RatingHistoryGallery';
import { ConsentDialog, ConsentToggle, getConsentStatus, safeGetLocalStorageItem, safeSetLocalStorageItem, setConsentStatus, type ConsentStatus } from './components/ConsentDialog';
import { mapFaceLocally } from './services/faceLandmarker';
import { prepareMappingView } from './services/mappingSession';
import { calculateMeasurements } from './services/measurementEngine';
import { scoreMeasurements } from './services/scoringEngine';
import { captureQualityCheckLabel, mappingWarningLabel } from './services/qualityLabels';
import {
  guidedPointIds,
  mappingRegionsFor,
  prepareLandmarksForReview,
  reviewedCount,
  suggestedRemapPoints,
} from './services/mappingGuide';
import { isCurrentLandmarkSet, migrateLandmarkSetToCurrentSchema } from './services/landmarkSchema';
import { uploadExampleFor } from './services/uploadExamples';
import { WorkflowOverview } from './components/WorkflowOverview';
import { Modal } from './components/Modal';
import { isSupportedPhoto } from './services/uploadValidation';
import { languageForCompletedResult, snapshotResultLanguage } from './services/resultLanguageLifecycle';
import { FaceMapSignature } from './components/FaceMapSignature';

const LANGUAGE_KEY = 'face-rating-language';

const getStoredLanguage = (): 'en' | 'vi' => (
  safeGetLocalStorageItem(LANGUAGE_KEY) === 'vi' ? 'vi' : 'en'
);
const MEASUREMENT_V2_ENABLED = import.meta.env.DEV || import.meta.env.VITE_MEASUREMENT_V2 === 'true';
const DEV_PROTOTYPE_MODE = import.meta.env.DEV && typeof window !== 'undefined'
  ? new URLSearchParams(window.location.search).get('prototype')
  : null;
export const OVERALL_LANDMARK_TOTAL = guidedPointIds('front').length + guidedPointIds('side').length;

interface PreparedImage {
    base64: string;
    mimeType: string;
    dataUrl: string;
    thumbDataUrl: string;
    sourceWidth: number;
    sourceHeight: number;
    normalizationTransform: number[];
}

export interface CameraSessionGate {
    open: () => number;
    close: () => void;
    beginCapture: () => number | null;
    releaseCapture: (session: number) => boolean;
    isCurrent: (session: number) => boolean;
}

/**
 * Synchronous camera-session gate. The ref-backed gate closes the same-tick
 * double-click gap that React state alone cannot cover and gives async capture
 * work a token to check before publishing a replacement image.
 */
export const createCameraSessionGate = (): CameraSessionGate => {
    let generation = 0;
    let activeSession: number | null = null;
    let captureSession: number | null = null;

    return {
        open: () => {
            activeSession = ++generation;
            captureSession = null;
            return activeSession;
        },
        close: () => {
            activeSession = null;
            captureSession = null;
        },
        beginCapture: () => {
            if (activeSession === null || captureSession !== null) return null;
            captureSession = activeSession;
            return captureSession;
        },
        releaseCapture: (session) => {
            if (activeSession !== session || captureSession !== session) return false;
            captureSession = null;
            return true;
        },
        isCurrent: (session) => activeSession === session,
    };
};

interface ImageUploadProps {
    key?: string;
    onImageReady: (image: Omit<PreparedImage, 'dataUrl'>) => void;
    onBusyChange?: (busy: boolean) => void;
    title: string;
    disabled: boolean;
    type: 'front' | 'side';
    description?: string;
    exampleImg?: string;
    initialImageSrc?: string | null;
    language: 'en' | 'vi';
    collapsedOnMobile?: boolean;
}

/** Downscales an already-compressed data URL to a ~200px grid thumbnail (~5-10 KB). */
const makeThumb = (dataUrl: string, size = 220): Promise<string> =>
    new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const scale = Math.min(1, size / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) return resolve(dataUrl);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.6));
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });

export const ImageUpload = ({ onImageReady, onBusyChange, title, disabled, type, description, exampleImg, initialImageSrc, language, collapsedOnMobile = false }: ImageUploadProps) => {
    const uploadId = useId();
    const uploadJobRef = useRef(0);
    const [isPreparing, setIsPreparing] = useState(false);
    const [imageSrc, setImageSrc] = useState<string | null>(initialImageSrc ?? null);
    const [isDragOver, setIsDragOver] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [canCapture, setCanCapture] = useState(false);
    const [liveQuality, setLiveQuality] = useState<CaptureQuality | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const cameraButtonRef = useRef<HTMLButtonElement>(null);
    const closeCameraButtonRef = useRef<HTMLButtonElement>(null);
    const wasCameraOpenRef = useRef(false);
    const streamRef = useRef<MediaStream | null>(null);
    const cameraGateRef = useRef<CameraSessionGate>(createCameraSessionGate());
    const cameraBusyRef = useRef(false);
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [isCapturing, setIsCapturing] = useState(false);

    const t = {
        upload: language === 'vi' ? 'Tải Ảnh' : 'Upload',
        camera: language === 'vi' ? 'Chụp Ảnh' : 'Camera',
        change: language === 'vi' ? 'Đổi Ảnh' : 'Change',
        remove: language === 'vi' ? 'Xoá' : 'Remove',
        dropHint: language === 'vi' ? 'Nhấn hoặc kéo thả ảnh vào đây' : 'Click or drag & drop a photo here',
        cameraGuide: language === 'vi' ? 'Căn mặt vào khung. Cách ~1.5m, ngang tầm mắt.' : 'Align face in frame. ~1.5m away, eye-level.',
        cameraErr: language === 'vi'
            ? 'Không thể truy cập camera. Vui lòng cấp quyền hoặc tải ảnh lên.'
            : 'Camera unavailable. Please grant permission or upload a photo instead.',
        capture: language === 'vi' ? 'Chụp' : 'Capture',
        closeCamera: language === 'vi' ? 'Đóng camera' : 'Close camera',
        ready: language === 'vi' ? 'Ảnh đã sẵn sàng' : 'Photo ready',
        badFile: language === 'vi'
            ? 'Không đọc được ảnh này. Hãy dùng JPG, PNG hoặc WebP; ảnh HEIC của iPhone cần đổi sang JPG.'
            : 'Could not read this image. Use JPG, PNG, or WebP; iPhone HEIC photos need converting to JPG.',
        preparing: language === 'vi' ? 'Đang chuẩn bị ảnh…' : 'Preparing photo…',
        warmingUp: language === 'vi' ? 'Đang khởi động camera…' : 'Warming up camera…',
        capturing: language === 'vi' ? 'Đang xử lý ảnh chụp…' : 'Processing capture…',
        changePhoto: language === 'vi' ? 'Đổi ảnh' : 'Change photo',
        cameraSession: language === 'vi' ? `${title} — điều khiển camera` : `${title} — camera controls`,
        cameraPreview: language === 'vi' ? `${title} — xem trước camera trực tiếp` : `${title} — live camera preview`,
    };

    const setCameraBusy = (busy: boolean) => {
        if (cameraBusyRef.current === busy) return;
        cameraBusyRef.current = busy;
        onBusyChange?.(busy);
    };

    // Stop the camera stream when the component unmounts
    useEffect(() => {
        return () => {
            uploadJobRef.current++;
            cameraGateRef.current.close();
            cameraBusyRef.current = false;
            onBusyChange?.(false);
            streamRef.current?.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        };
    }, []);

    // Move keyboard/screen-reader users into the opened camera controls, then
    // return them to the control that opened the camera when the session ends.
    useEffect(() => {
        if (isCameraOpen) {
            closeCameraButtonRef.current?.focus();
        } else if (wasCameraOpenRef.current) {
            cameraButtonRef.current?.focus();
        }
        wasCameraOpenRef.current = isCameraOpen;
    }, [isCameraOpen]);

    // While the camera is open, sample a reduced frame and run the same local
    // detector used after capture. This turns the preview into live pose/quality
    // guidance instead of a decorative face-shaped mask.
    useEffect(() => {
        if (!isCameraOpen) {
            setLiveQuality(null);
            return;
        }
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        const assess = async () => {
            const video = videoRef.current;
            if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
                timer = setTimeout(assess, 350);
                return;
            }
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, 1024 / Math.max(video.videoWidth, video.videoHeight));
            canvas.width = Math.max(2, Math.round(video.videoWidth * scale));
            canvas.height = Math.max(2, Math.round(video.videoHeight * scale));
            const context = canvas.getContext('2d');
            if (context) {
                context.translate(canvas.width, 0);
                context.scale(-1, 1);
                context.drawImage(video, 0, 0, canvas.width, canvas.height);
                try {
                    const mapped = await mapFaceLocally(type, canvas.toDataURL('image/jpeg', .78));
                    if (!cancelled) setLiveQuality(mapped.quality);
                } catch {
                    if (!cancelled) setLiveQuality(null);
                }
            }
            if (!cancelled) timer = setTimeout(assess, 900);
        };
        timer = setTimeout(assess, 250);
        return () => {
            cancelled = true;
            if (timer) clearTimeout(timer);
        };
    }, [isCameraOpen, type]);

    const compressImage = (file: File, maxWidth = 1024, maxHeight = 1024, quality = 0.7): Promise<{
        dataUrl: string;
        sourceWidth: number;
        sourceHeight: number;
        normalizationTransform: number[];
    }> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onload = (event) => {
                const img = new Image();
                img.src = event.target?.result as string;
                img.onload = () => {
                    // Browsers apply EXIF orientation during image decode. The
                    // oriented natural dimensions therefore define source space.
                    const sourceWidth = img.naturalWidth;
                    const sourceHeight = img.naturalHeight;
                    let width = img.width;
                    let height = img.height;

                    if (width > height) {
                        if (width > maxWidth) {
                            height = Math.round((height * maxWidth) / width);
                            width = maxWidth;
                        }
                    } else {
                        if (height > maxHeight) {
                            width = Math.round((width * maxHeight) / height);
                            height = maxHeight;
                        }
                    }

                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) { reject(new Error('Image canvas unavailable')); return; }
                    ctx.drawImage(img, 0, 0, width, height);
                    resolve({
                        dataUrl: canvas.toDataURL('image/jpeg', quality),
                        sourceWidth,
                        sourceHeight,
                        normalizationTransform: [width / sourceWidth, 0, 0, 0, height / sourceHeight, 0, 0, 0, 1],
                    });
                };
                img.onerror = (error) => reject(error);
            };
            reader.onerror = (error) => reject(error);
        });
    };

    const processFile = async (file: File) => {
        if (disabled || isPreparing) return;
        if (!isSupportedPhoto(file)) { setCameraError(t.badFile); return; }
        const job = ++uploadJobRef.current;
        setCameraError(null);
        setIsPreparing(true);
        onBusyChange?.(true);
        try {
            const prepared = await compressImage(file);
            const base64 = prepared.dataUrl.split(',')[1];
            const thumb = await makeThumb(prepared.dataUrl);
            if (job !== uploadJobRef.current) return;
            setImageSrc(prepared.dataUrl);
            onImageReady({
                base64,
                mimeType: 'image/jpeg',
                thumbDataUrl: thumb,
                sourceWidth: prepared.sourceWidth,
                sourceHeight: prepared.sourceHeight,
                normalizationTransform: prepared.normalizationTransform,
            });
        } catch (error) {
            console.error("Error compressing image:", error);
            if (job === uploadJobRef.current) setCameraError(t.badFile);
        } finally {
            if (job === uploadJobRef.current) {
                setIsPreparing(false);
                onBusyChange?.(false);
            }
        }
    };

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target?.files?.[0];
        if (file) processFile(file);
        // Allow re-selecting the same file
        event.target.value = '';
    };

    const handleDrop = (event: React.DragEvent) => {
        event.preventDefault();
        setIsDragOver(false);
        if (disabled || isCameraOpen || isPreparing) return;
        const file = event.dataTransfer.files?.[0];
        if (file) processFile(file);
    };

    const handleBoxClick = () => {
        if (disabled || isCameraOpen || isPreparing) return;
        fileInputRef.current?.click();
    };

    const handleCameraClick = async () => {
        if (disabled || isPreparing || isCameraOpen || cameraBusyRef.current) return;
        setCameraError(null);
        setCanCapture(false);
        setIsCapturing(false);
        const session = cameraGateRef.current.open();
        setCameraBusy(true);
        setIsCameraOpen(true);
        try {
            // explicitly request front-facing camera
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
            // The user may have closed the camera (or the card remounted) while the
            // permission prompt was up — drop the stream instead of leaking it.
            if (!cameraGateRef.current.isCurrent(session)) {
                stream.getTracks().forEach(track => track.stop());
                return;
            }
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
            }
        } catch (err) {
            console.error("Error accessing camera:", err);
            if (!cameraGateRef.current.isCurrent(session)) return;
            setCameraError(t.cameraErr);
            stopCamera();
        }
    };

    const handleCapture = async () => {
        const video = videoRef.current;
        // Tapping before the first frame arrives would produce a 0x0 canvas and an
        // empty "data:," image that only fails much later, at analysis time.
        if (video && video.readyState >= 2 && video.videoWidth > 0) {
            const session = cameraGateRef.current.beginCapture();
            if (session === null) return;
            setIsCapturing(true);
            try {
            const canvas = document.createElement('canvas');
            let width = video.videoWidth;
            let height = video.videoHeight;

            // Apply compression resizing here
            const maxWidth = 1024;
            const maxHeight = 1024;
            if (width > height) {
                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }
            } else {
                if (height > maxHeight) {
                    width = Math.round((width * maxHeight) / height);
                    height = maxHeight;
                }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                // Mirror the canvas to match the preview
                ctx.translate(canvas.width, 0);
                ctx.scale(-1, 1);
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            }

            // Directly use dataURL to bypass File constructor issues on mobile
            const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
            const base64 = dataUrl.split(',')[1];
            const thumb = await makeThumb(dataUrl);
            if (!cameraGateRef.current.isCurrent(session)) return;
            setImageSrc(dataUrl);
            onImageReady({
                base64,
                mimeType: 'image/jpeg',
                thumbDataUrl: thumb,
                sourceWidth: canvas.width,
                sourceHeight: canvas.height,
                normalizationTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1],
            });
            stopCamera();
            } finally {
                if (cameraGateRef.current.releaseCapture(session)) setIsCapturing(false);
            }
        }
    };

    const stopCamera = () => {
        cameraGateRef.current.close();
        streamRef.current?.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setCanCapture(false);
        setIsCapturing(false);
        setIsCameraOpen(false);
        setCameraBusy(false);
    };

    const boxClasses = [
        'upload-box',
        isDragOver ? 'dragover' : '',
        imageSrc && !isCameraOpen ? 'has-image' : '',
        isCameraOpen ? 'camera-active' : '',
    ].filter(Boolean).join(' ');

    return (
        <div className={`glass-card upload-container upload-${type} ${imageSrc ? 'ready' : ''} ${collapsedOnMobile && imageSrc && !isCameraOpen ? 'is-mobile-collapsed' : ''}`}>
            {imageSrc && <div className="upload-mobile-summary">
                <img src={imageSrc} alt="" />
                <div><strong>{title}</strong><span>{t.ready}</span></div>
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={disabled || isPreparing}>{t.change}</button>
                <button type="button" onClick={handleCameraClick} disabled={disabled || isPreparing}>{t.camera}</button>
            </div>}
            <div className="upload-title-row">
                {imageSrc && !isCameraOpen && (
                    <span className="upload-check" title={t.ready} role="status" aria-live="polite"><Check size={15} weight="bold" aria-hidden="true" /><span className="sr-only">{t.ready}</span></span>
                )}
                <h3 className="subtitle" style={{ fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>{title}</h3>
            </div>
            {description && <p className="upload-desc">{description}</p>}
            {isCameraOpen ? (
                <div
                    className={boxClasses}
                    role="group"
                    aria-label={t.cameraSession}
                    aria-describedby={`${uploadId}-camera-status${cameraError ? ` ${uploadId}-error` : ''}`}
                >
                    <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="upload-preview"
                        style={{ transform: 'scaleX(-1)' }}
                        aria-label={t.cameraPreview}
                        onLoadedData={() => setCanCapture(true)}
                    />
                    <div className={`live-quality-overlay ${liveQuality?.passed ? 'pass' : ''}`} aria-live="polite">
                        <strong>{language === 'vi' ? 'Kiểm tra trực tiếp' : 'Live quality check'}</strong>
                        {!liveQuality && <span>{language === 'vi' ? 'Đang tìm khuôn mặt…' : 'Finding the face…'}</span>}
                        {liveQuality?.checks.slice(0, 6).map((check) => (
                            <span key={check.id} className={check.passed ? 'pass' : 'warn'}>{check.passed ? '✓' : '!'} {captureQualityCheckLabel(check, language, type)}</span>
                        ))}
                    </div>
                    <div className="camera-controls">
                        <button type="button" ref={closeCameraButtonRef} onClick={(e) => { e.stopPropagation(); stopCamera(); }} className="btn-icon" aria-label={t.closeCamera} title={t.closeCamera}>
                            <X size={24} weight="bold" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); handleCapture(); }} disabled={!canCapture || isCapturing} className="btn-capture" aria-label={t.capture} title={isCapturing ? t.capturing : (canCapture ? t.capture : t.warmingUp)} aria-busy={isCapturing || undefined}>
                            <Eye size={24} weight="fill" aria-hidden="true" />
                        </button>
                    </div>
                    <div className="camera-guide-text">
                        <p id={`${uploadId}-camera-status`} role="status" aria-live="polite" aria-atomic="true">{isCapturing ? t.capturing : (canCapture ? t.cameraGuide : t.warmingUp)}</p>
                    </div>
                </div>
            ) : (
                <button
                    type="button"
                    className={boxClasses}
                    style={{ padding: 0, color: 'inherit', font: 'inherit' }}
                    onClick={handleBoxClick}
                    onDragOver={(e) => { e.preventDefault(); if (!disabled && !isPreparing) setIsDragOver(true); }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={handleDrop}
                    disabled={disabled || isPreparing}
                    aria-busy={isPreparing}
                    aria-describedby={cameraError ? `${uploadId}-error` : undefined}
                    aria-label={imageSrc ? `${title} — ${t.ready}. ${t.changePhoto}` : `${title} — ${t.upload}. ${t.dropHint}`}
                >
                 {!imageSrc && exampleImg && (
                     <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 'inherit', opacity: 0.25, pointerEvents: 'none' }}>
                         <img src={exampleImg} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                     </div>
                 )}
                {imageSrc && <img src={imageSrc} alt="" className="upload-preview" />}
                {isPreparing && <div className="upload-processing" role="status"><span className="spinner" aria-hidden="true" />{t.preparing}</div>}
                {!imageSrc && (
                    <>
                        <ImageSquare size={42} weight="thin" style={{ color: 'var(--text-muted)', position: 'relative', zIndex: 2 }} aria-hidden="true" />
                        <span className="upload-hint">{t.dropHint}</span>
                    </>
                )}
                </button>
            )}
            {cameraError && <p id={`${uploadId}-error`} className="alert-inline" role="alert">{cameraError}{imageSrc && <span> {language === 'vi' ? 'Ảnh trước đó vẫn được giữ nguyên.' : 'Your previous photo is unchanged.'}</span>}</p>}
            <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" aria-label={title} accept="image/png, image/jpeg, image/webp" disabled={disabled || isPreparing} />
            <div className="upload-actions">
                <button type="button" onClick={() => fileInputRef.current?.click()} disabled={disabled || isCameraOpen || isPreparing} className="btn-action" aria-label={`${imageSrc ? t.change : t.upload} — ${title}`}>
                    <UploadSimple size={17} weight="bold" aria-hidden="true" />
                    {imageSrc ? t.change : t.upload}
                </button>
                <button type="button" ref={cameraButtonRef} onClick={handleCameraClick} disabled={disabled || isCameraOpen || isPreparing} className="btn-action" aria-label={`${t.camera} — ${title}`}>
                    <Camera size={17} weight="bold" aria-hidden="true" />
                    {t.camera}
                </button>
            </div>
        </div>
    );
}

interface MappingThumbnailProps {
    view: ViewKind;
    imageUrl: string;
    landmarkSet: LandmarkSet;
    label: string;
}

/** Exact normalized-coordinate map used for the last visual check. */
export const MappingThumbnail = ({ view, imageUrl, landmarkSet, label }: MappingThumbnailProps) => {
    const points = new Map(landmarkSet.points.filter((point) => point.visible).map((point) => [point.id, point]));
    const width = landmarkSet.imageWidth;
    const height = landmarkSet.imageHeight;
    const crosshairRadius = Math.max(4, Math.min(width, height) * .009);

    return <div className="overall-map-thumbnail">
        <img src={imageUrl} alt={label} />
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
            <g className="overall-map-lines">
                {mappingRegionsFor(view).flatMap((region) => region.guideLines.map((line, index) => {
                    const linePoints = line.map((id) => points.get(id)).filter((point): point is NonNullable<typeof point> => Boolean(point));
                    if (linePoints.length < 2) return null;
                    return <polyline
                        key={`${region.id}-${index}`}
                        points={linePoints.map((point) => `${point.x * width},${point.y * height}`).join(' ')}
                    />;
                }))}
            </g>
            {Array.from(points.values()).map((point) => <g
                key={point.id}
                className="overall-map-anchor"
                transform={`translate(${point.x * width} ${point.y * height})`}
            >
                <circle r={crosshairRadius} />
                <g className="overall-map-crosshair">
                    <line x1={-crosshairRadius * 1.45} y1="0" x2={crosshairRadius * 1.45} y2="0" />
                    <line x1="0" y1={-crosshairRadius * 1.45} x2="0" y2={crosshairRadius * 1.45} />
                </g>
            </g>)}
        </svg>
    </div>;
};

export const shouldShowAnalysisSpinner = (isLoading: boolean, hasResult: boolean) => isLoading && !hasResult;

export const ResultPersistenceStatus = ({ saving, language }: { saving: boolean; language: 'en' | 'vi' }) => {
    if (!saving) return null;
    return <p className="result-save-status" role="status" aria-live="polite">
        {language === 'vi' ? 'Đã tính xong. Đang lưu báo cáo trên thiết bị…' : 'Analysis complete. Saving the report on this device…'}
    </p>;
};

export const RemapRegionToggle = ({ expanded, language, onToggle }: {
    expanded: boolean;
    language: 'en' | 'vi';
    onToggle: () => void;
}) => <button
    type="button"
    className="remap-choice"
    aria-expanded={expanded}
    aria-controls={expanded ? 'remap-regions' : undefined}
    onClick={onToggle}
>
    <strong>{language === 'vi' ? 'Chọn một vùng khuôn mặt' : 'Choose a facial region'}</strong>
    <span>{language === 'vi' ? 'Chỉ mở lại nhóm mốc trong vùng bạn chọn.' : 'Reopen only the anchors in a region you select.'}</span>
</button>;

function App() {
  const [language, setLanguage] = useState<'en' | 'vi'>(getStoredLanguage);
  const [activeTab, setActiveTab] = useState<'rate' | 'gallery'>('rate');
  const [frontImage, setFrontImage] = useState<PreparedImage | null>(null);
  const [sideImage, setSideImage] = useState<PreparedImage | null>(null);
  const [frontPreparing, setFrontPreparing] = useState(false);
  const [sidePreparing, setSidePreparing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [persistence] = useState(() => createAnalysisPersistenceController(saveRating));
  const saveState = useSyncExternalStore(persistence.subscribe, persistence.getSnapshot, persistence.getSnapshot);
  const isSavingHistory = saveState.status === 'pending';
  const [result, setResult] = useState<AnalysisResultV2 | null>(null);
  const [workflow, setWorkflow] = useState<'upload' | 'mapping' | 'result'>('upload');
  const [frontLandmarks, setFrontLandmarks] = useState<LandmarkSet | null>(null);
  const [sideLandmarks, setSideLandmarks] = useState<LandmarkSet | null>(null);
  const [captureQuality, setCaptureQuality] = useState<Record<'front' | 'side', CaptureQuality> | null>(null);
  const [mappingWarnings, setMappingWarnings] = useState<string[]>([]);
  const [mappingView, setMappingView] = useState<'front' | 'side' | 'summary'>('front');
  const [mappingQueues, setMappingQueues] = useState<Record<'front' | 'side', string[]> | null>(null);
  const [mappingSessionKey, setMappingSessionKey] = useState(0);
  const [showRemapSheet, setShowRemapSheet] = useState(false);
  const [showRegionChooser, setShowRegionChooser] = useState(false);
  const [presentationFrame, setPresentationFrame] = useState<PresentationFrame>('male');
  const [appearanceOptIn, setAppearanceOptIn] = useState(() => !DEV_PROTOTYPE_MODE && getConsentStatus() === 'accepted');
  // Language the AI narrative is generated in — chosen BEFORE analysis so no re-translation call is ever needed.
  const [resultLang, setResultLang] = useState<'en' | 'vi'>(getStoredLanguage);
  const resultLangTouched = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [isImageError, setIsImageError] = useState(false);
  const [historyCount, setHistoryCount] = useState(0);
  const [galleryRefreshTrigger, setGalleryRefreshTrigger] = useState(0);
  const [consent, setConsent] = useState<ConsentStatus>(() => DEV_PROTOTYPE_MODE ? 'declined' : getConsentStatus());
  const [showConsentDialog, setShowConsentDialog] = useState(false);
  const [prototypeLoading, setPrototypeLoading] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  // Incremented on reset so a response from an abandoned analysis is ignored.
  const analysisRunRef = useRef(0);
  const lastSavedRecordRef = useRef<number | null>(null);

  useEffect(() => {
    if (saveState.status !== 'saved' || lastSavedRecordRef.current === saveState.recordId) return;
    lastSavedRecordRef.current = saveState.recordId;
    setGalleryRefreshTrigger(previous => previous + 1);
  }, [saveState]);

  useEffect(() => {
    if (saveState.status !== 'pending' && saveState.status !== 'failed') return;
    const protectUnsavedReport = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', protectUnsavedReport);
    return () => window.removeEventListener('beforeunload', protectUnsavedReport);
  }, [saveState.status]);

  // Show consent dialog on first visit
  useEffect(() => {
    if (consent === 'pending') {
      setShowConsentDialog(true);
    }
  }, []);

  // Persist language & keep document lang attribute in sync
  useEffect(() => {
    safeSetLocalStorageItem(LANGUAGE_KEY, language);
    document.documentElement.lang = language;
    // Result language follows the UI language until the user explicitly picks one
    if (!resultLangTouched.current) setResultLang(language);
  }, [language]);

  // Load history count on mount / refresh (count-only query, no images loaded)
  useEffect(() => {
    countRatings().then(setHistoryCount).catch(() => {});
  }, [galleryRefreshTrigger]);

  const handleConsentChoice = (status: ConsentStatus) => {
    setConsentStatus(status);
    setConsent(status);
    setAppearanceOptIn(status === 'accepted');
    setShowConsentDialog(false);
  };

  const handleStartMapping = useCallback(async () => {
    if (!frontImage || !sideImage || isLoading) return;
    if (frontLandmarks && sideLandmarks && captureQuality) {
      if (!isCurrentLandmarkSet(frontLandmarks, 'front') || !isCurrentLandmarkSet(sideLandmarks, 'side')) {
        const frontMigration = migrateLandmarkSetToCurrentSchema(frontLandmarks);
        const sideMigration = migrateLandmarkSetToCurrentSchema(sideLandmarks);
        setFrontLandmarks(frontMigration.set);
        setSideLandmarks(sideMigration.set);
        setMappingQueues({ front: frontMigration.pendingIds, side: sideMigration.pendingIds });
        setMappingView(frontMigration.pendingIds.length ? 'front' : sideMigration.pendingIds.length ? 'side' : 'summary');
        setMappingSessionKey(value => value + 1);
      }
      setWorkflow('mapping');
      return;
    }
    const requestLanguage = snapshotResultLanguage(resultLang).resultLanguage;
    const mappingRun = ++analysisRunRef.current;
    setIsLoading(true);
    setError(null);
    setIsImageError(false);
    setResult(null);

    // Prevent submitting empty or invalid base64 (e.g. cancelled camera captures)
    if (frontImage.base64.length < 100 || sideImage.base64.length < 100) {
      setIsImageError(true);
      setError(requestLanguage === 'vi' ? 'Dữ liệu ảnh không hợp lệ. Vui lòng chụp/tải ảnh lại.' : 'Invalid image data. Please capture/upload again.');
      setIsLoading(false);
      return;
    }

    try {
      const [frontMapping, sideMapping] = await Promise.all([
        prepareMappingView('front', frontImage, frontLandmarks, captureQuality?.front, mapFaceLocally),
        prepareMappingView('side', sideImage, sideLandmarks, captureQuality?.side, mapFaceLocally),
      ]);
      if (mappingRun !== analysisRunRef.current) return;
      setFrontLandmarks(frontMapping.landmarks);
      setSideLandmarks(sideMapping.landmarks);
      setCaptureQuality({ front: frontMapping.quality, side: sideMapping.quality });
      setMappingWarnings([frontMapping.warning, sideMapping.warning].filter((warning): warning is string => Boolean(warning)));
      setMappingQueues(null);
      setMappingView(!frontMapping.landmarks.verified ? 'front' : !sideMapping.landmarks.verified ? 'side' : 'summary');
      setMappingSessionKey((value) => value + 1);
      setWorkflow('mapping');
    } catch (err) {
      if (mappingRun !== analysisRunRef.current) return;
      const errorMsg = err instanceof Error ? err.message : (requestLanguage === 'vi' ? 'Đã xảy ra lỗi không mong muốn.' : 'An unknown error occurred.');
      setIsImageError(false);
      setError(errorMsg);
    } finally {
      if (mappingRun === analysisRunRef.current) setIsLoading(false);
    }
  }, [frontImage, sideImage, resultLang, isLoading, frontLandmarks, sideLandmarks, captureQuality]);

  const handleCalculate = useCallback(async (allowQualityOverride = false) => {
    if (!frontImage || !sideImage || !frontLandmarks?.verified || !sideLandmarks?.verified || !captureQuality || isLoading) return;
    const retainedSave = persistence.getSnapshot();
    if (retainedSave.status === 'pending' || retainedSave.status === 'failed') {
      setError(resultLang === 'vi'
        ? 'Hãy xử lý báo cáo chưa lưu ở thông báo phía trên trước khi tính kết quả mới.'
        : 'Resolve the unsaved report in the notice above before calculating another result.');
      return;
    }
    if (!isCurrentLandmarkSet(frontLandmarks, 'front') || !isCurrentLandmarkSet(sideLandmarks, 'side')) {
      setError(resultLang === 'vi'
        ? 'Bản đồ mốc dùng lược đồ cũ. Hãy mở lại bước hiệu chỉnh để kiểm tra các mốc môi mới trước khi tính.'
        : 'This mapping uses an older landmark schema. Reopen mapping and review the new lip anchors before calculating.');
      return;
    }
    const run = ++analysisRunRef.current;
    // This has to happen before the first await. The UI-language effect may
    // update the default selector while the optional AI report is in flight.
    const languageSnapshot = snapshotResultLanguage(resultLang);
    setIsLoading(true);
    setError(null);
    try {
      const rawMeasurements = calculateMeasurements(frontLandmarks, sideLandmarks);
      const scored = scoreMeasurements(rawMeasurements, presentationFrame, captureQuality, { allowQualityOverride });
      let next: AnalysisResultV2 = {
        resultLanguage: languageSnapshot.resultLanguage,
        version: 2,
        adultOnlyConfirmed: true,
        presentationFrame,
        captureQuality,
        landmarks: { front: frontLandmarks, side: sideLandmarks },
        measurements: scored.measurements,
        scores: scored.scores,
        createdAt: Date.now(),
      };
      if (
        appearanceOptIn
        && consent === 'accepted'
      ) {
        try {
          const appearanceResult = await rateAppearance({
            frontImage,
            sideImage,
            geometryScore: scored.scores.geometryScore,
            measurements: scored.measurements,
            captureQuality,
            presentationFrame,
            language: languageSnapshot.resultLanguage,
            allowQualityOverride,
          });
          next = {
            ...next,
            appearance: appearanceResult.appearance,
            narrative: appearanceResult.appearance.summary,
            measurements: appearanceResult.measurements ?? next.measurements,
            scores: {
              ...(appearanceResult.scores ?? next.scores),
              ...(appearanceResult.appearanceScore === undefined ? {} : { appearanceScore: appearanceResult.appearanceScore }),
            },
          };
        } catch (appearanceError) {
          next = {
            ...next,
            appearanceUnavailableReason: appearanceError instanceof Error
              ? appearanceError.message
              : (languageSnapshot.resultLanguage === 'vi'
                ? 'Phân tích ngoại hình bằng AI hiện không khả dụng.'
                : 'AI appearance analysis was unavailable.'),
          };
        }
      }
      if (run !== analysisRunRef.current) return;
      setResult(next);
      setWorkflow('result');
      // Report generation is complete. Local persistence is a separate,
      // non-blocking phase so the completed report never sits behind a spinner.
      setIsLoading(false);
      try {
        await persistence.persist({
          version: 2,
          timestamp: Date.now(),
          frontImageDataUrl: frontImage.dataUrl,
          sideImageDataUrl: sideImage.dataUrl,
          thumbDataUrl: frontImage.thumbDataUrl,
          result: next,
          presentationFrame,
          totalScore: next.scores.appearanceScore ?? next.scores.geometryScore ?? 0,
          resultLanguage: next.resultLanguage,
        });
      } catch (saveError) {
        // The independent persistence state retains the exact report and exposes
        // retry/export even if the visible workflow changed during the write.
        console.error('Failed to save precision analysis:', saveError);
      }
    } catch (err) {
      if (run !== analysisRunRef.current) return;
      setError(err instanceof Error
        ? err.message
        : (languageSnapshot.resultLanguage === 'vi' ? 'Không thể hoàn tất phân tích.' : 'Analysis failed.'));
    } finally {
      if (run === analysisRunRef.current) setIsLoading(false);
    }
  }, [frontImage, sideImage, frontLandmarks, sideLandmarks, captureQuality, presentationFrame, appearanceOptIn, consent, resultLang, isLoading, persistence]);

  const addDataUrl = (file: Omit<PreparedImage, 'dataUrl'>): PreparedImage => {
      return {...file, dataUrl: `data:${file.mimeType};base64,${file.base64}`}
  }

  const replacePhoto = (view: ViewKind, file: Omit<PreparedImage, 'dataUrl'>) => {
    // Results of any older detection request must not attach to the new photo.
    analysisRunRef.current++;
    setIsLoading(false);
    setResult(null);
    setError(null);
    setMappingQueues(null);
    setMappingWarnings([]);
    if (view === 'front') {
      setFrontImage(addDataUrl(file));
      setFrontLandmarks(null);
    } else {
      setSideImage(addDataUrl(file));
      setSideLandmarks(null);
    }
    // Retain quality for the unchanged view. The changed view has no landmarks
    // and cannot be calculated until fresh detection replaces its quality.
  };

  const loadPrototypePhotos = async () => {
    if (!DEV_PROTOTYPE_MODE || prototypeLoading) return;
    setPrototypeLoading(true);
    setConsent('declined');
    setAppearanceOptIn(false);
    setShowConsentDialog(false);
    const prepareAsset = async (src: string): Promise<Omit<PreparedImage, 'dataUrl'>> => {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`Could not load prototype asset: ${src}`);
      const blob = await response.blob();
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(reader.error ?? new Error('Could not read prototype image'));
        reader.readAsDataURL(blob);
      });
      const dimensions = await new Promise<{ width: number; height: number }>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
        image.onerror = () => reject(new Error(`Could not decode prototype asset: ${src}`));
        image.src = dataUrl;
      });
      return {
        base64: dataUrl.split(',')[1] ?? '',
        mimeType: blob.type || 'image/jpeg',
        thumbDataUrl: await makeThumb(dataUrl),
        sourceWidth: dimensions.width,
        sourceHeight: dimensions.height,
        normalizationTransform: [1, 0, 0, 0, 1, 0, 0, 0, 1],
      };
    };
    try {
      const [front, side] = await Promise.all([
        prepareAsset(uploadExampleFor('front').src),
        prepareAsset(uploadExampleFor('side').src),
      ]);
      replacePhoto('front', front);
      replacePhoto('side', side);
    } finally {
      setPrototypeLoading(false);
    }
  };

  const completePrototypeMapping = () => {
    if (!DEV_PROTOTYPE_MODE || !frontLandmarks || !sideLandmarks) return;
    const complete = (set: LandmarkSet): LandmarkSet => ({
      ...set,
      verified: true,
      points: set.points.map((point) => ({
        ...point,
        reviewState: point.visible ? 'confirmed' : 'unavailable',
        pendingConfirmation: false,
      })),
    });
    setFrontLandmarks(complete(frontLandmarks));
    setSideLandmarks(complete(sideLandmarks));
    setMappingView('summary');
    setMappingQueues(null);
    setWorkflow('mapping');
  };

  const handleReset = () => {
    if ((frontImage || sideImage || result || isLoading) && !window.confirm(language === 'vi'
      ? 'Bắt đầu lại và bỏ ảnh cùng tiến trình đang mở? Báo cáo chưa lưu vẫn được giữ trong phiên này để thử lưu lại hoặc tải xuống.'
      : 'Start over and clear the open photos and progress? Any unsaved report stays available in this session for retry or download.')) return;
    analysisRunRef.current++;
    setFrontImage(null);
    setSideImage(null);
    setResult(null);
    setWorkflow('upload');
    setFrontLandmarks(null);
    setSideLandmarks(null);
    setCaptureQuality(null);
    setMappingWarnings([]);
    setMappingView('front');
    setMappingQueues(null);
    setShowRemapSheet(false);
    setShowRegionChooser(false);
    setError(null);
    setIsImageError(false);
    setIsLoading(false);
    setActiveTab('rate');
    setResetKey(prev => prev + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const beginRemap = (queues: Record<'front' | 'side', string[]> | null) => {
    if (!result) return;
    analysisRunRef.current++;
    const frontMigration = migrateLandmarkSetToCurrentSchema(result.landmarks.front);
    const sideMigration = migrateLandmarkSetToCurrentSchema(result.landmarks.side);
    const mergedQueues = queues ? {
      front: [...new Set([...queues.front, ...frontMigration.pendingIds])],
      side: [...new Set([...queues.side, ...sideMigration.pendingIds])],
    } : null;
    const nextFront = prepareLandmarksForReview(frontMigration.set, mergedQueues?.front);
    const nextSide = prepareLandmarksForReview(sideMigration.set, mergedQueues?.side);
    const firstView = !mergedQueues || mergedQueues.front.length ? 'front' : 'side';
    setFrontLandmarks(nextFront);
    setSideLandmarks(nextSide);
    setMappingQueues(mergedQueues);
    setMappingView(firstView);
    setMappingSessionKey((value) => value + 1);
    setResult(null);
    setError(null);
    setIsImageError(false);
    setIsLoading(false);
    setShowRemapSheet(false);
    setShowRegionChooser(false);
    setWorkflow('mapping');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleMappingViewComplete = (view: 'front' | 'side') => {
    const nextView = view === 'front' ? 'side' : null;
    if (nextView && !sideLandmarks?.verified && (!mappingQueues || mappingQueues[nextView].length > 0)) {
      setMappingView(nextView);
      setMappingSessionKey((value) => value + 1);
    } else {
      setMappingView('summary');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const reopenMappingRegion = (view: 'front' | 'side', pointIds: string[]) => {
    const queues = { front: [] as string[], side: [] as string[] };
    queues[view] = pointIds;
    if (view === 'front' && frontLandmarks) setFrontLandmarks(prepareLandmarksForReview(frontLandmarks, pointIds));
    if (view === 'side' && sideLandmarks) setSideLandmarks(prepareLandmarksForReview(sideLandmarks, pointIds));
    setMappingQueues(queues);
    setMappingView(view);
    setMappingSessionKey((value) => value + 1);
  };

  const canAnalyze = frontImage && sideImage && !isLoading && !frontPreparing && !sidePreparing;
  const totalReviewed = (frontLandmarks ? reviewedCount(frontLandmarks) : 0) + (sideLandmarks ? reviewedCount(sideLandmarks) : 0);
  const remapSuggestions = result ? suggestedRemapPoints(result) : [];
  const resultNeedsMigration = Boolean(result && (
    !isCurrentLandmarkSet(result.landmarks.front, 'front') || !isCurrentLandmarkSet(result.landmarks.side, 'side')
  ));
  const suggestedQueues = {
    front: remapSuggestions.filter((item) => item.view === 'front').map((item) => item.pointId),
    side: remapSuggestions.filter((item) => item.view === 'side').map((item) => item.pointId),
  };

  const texts = {
    title: 'MOGWATCH',
    subtitle: language === 'vi'
      ? 'Bản đồ mốc cục bộ, 80 phép đo hình học và điểm số có thể tái lập.'
      : 'Local landmark mapping, 80 geometric measurements, and reproducible scoring.',
    frontTitle: language === 'vi' ? 'Ảnh chính diện' : 'Front photo',
    sideTitle: language === 'vi' ? 'Ảnh góc nghiêng' : 'Side photo',
    analyzeBtn: language === 'vi' ? 'Chấm Điểm Ngay' : 'Rate My Face',
    anotherBtn: language === 'vi' ? 'Chấm Khuôn Mặt Khác' : 'Rate Another Face',
    remapBtn: language === 'vi' ? 'Hiệu Chỉnh Lại Mốc' : 'Remap / Recalibrate Anchors',
    remapHint: language === 'vi'
      ? 'Sai số do đặt mốc? Mở lại bản đồ hiện tại để kéo chỉnh và tính lại.'
      : 'Measurements look wrong? Reopen this mapping, adjust the anchors, and recalculate.',
    errTitle: language === 'vi' ? 'Có lỗi xảy ra.' : 'Something went wrong.',
    tryAgain: language === 'vi' ? 'Thử Lại' : 'Try Again',
    disclaimer: language === 'vi'
      ? 'Số đo ảnh không phải chẩn đoán y khoa. Khoảng tham chiếu người lớn đang thử nghiệm; ngoại hình thực tế luôn chủ quan và đa dạng.'
      : 'Photo measurements are not a medical diagnosis. Adult reference intervals are provisional; real-world attractiveness remains subjective and diverse.',
    tabRate: language === 'vi' ? 'Phân tích' : 'Analyze',
    tabGallery: language === 'vi' ? 'Lịch sử' : 'History',
    stepFront: language === 'vi' ? 'Ảnh Chính Diện' : 'Front Photo',
    stepSide: language === 'vi' ? 'Ảnh Nghiêng' : 'Side Photo',
    stepAnalyze: language === 'vi' ? 'Chấm Điểm' : 'Get Rated',
    hintBoth: language === 'vi' ? 'Thêm cả hai ảnh để bắt đầu' : 'Add both photos to start',
    hintFront: language === 'vi' ? 'Còn thiếu ảnh chính diện' : 'Front photo still needed',
    hintSide: language === 'vi' ? 'Còn thiếu ảnh góc nghiêng' : 'Side photo still needed',
    switchLang: language === 'en' ? 'Chuyển sang Tiếng Việt' : 'Switch to English',
    resultLangLabel: language === 'vi' ? 'Ngôn ngữ kết quả' : 'Result language',
    resultLangHint: language === 'vi'
      ? 'Chọn trước khi chấm — kết quả viết thẳng bằng ngôn ngữ này, không cần dịch lại.'
      : 'Pick before rating — the report is written directly in this language, no re-translation needed.',
    invalidTitle: language === 'vi' ? 'Ảnh không đạt chuẩn để chấm' : "Photos don't meet rating standards",
    invalidIntro: language === 'vi'
      ? 'Hệ thống từ chối chấm cặp ảnh này. Kiểm tra lại theo chuẩn sau rồi thử lại:'
      : 'The rater refused this photo pair. Check against the standard below and retry:',
    invalidChecklist: language === 'vi'
      ? [
          'Chính diện: nhìn thẳng ống kính, ngang tầm mắt, mặt thư giãn, không cười',
          'Nghiêng: đúng 90°, thấy rõ đường viền trán – mũi – cằm',
          'Không kính, không tóc che mặt, ánh sáng đều, không gắt',
          'Ảnh rõ nét, chỉ một người trong khung, không filter/chỉnh sửa',
          'Chụp cách ~1.5m (tránh méo ống kính khi chụp quá gần)',
        ]
      : [
          'Front: looking straight into the lens, eye-level, relaxed face, no smiling',
          'Side: true 90°, forehead–nose–chin outline clearly visible',
          'No glasses, no hair covering the face, even non-harsh lighting',
          'Sharp photo, exactly one person in frame, no filters/retouching',
          'Shot from ~1.5m away (avoids lens distortion from close-ups)',
        ],
  };

  const analyzeHint = !frontImage && !sideImage ? texts.hintBoth
    : !frontImage ? texts.hintFront
    : !sideImage ? texts.hintSide
    : null;

  if (!MEASUREMENT_V2_ENABLED) {
    return (
      <main className="container feature-disabled">
        <section className="glass-card">
          <span className="precision-kicker">measurement-v2</span>
          <h1>{language === 'vi' ? 'Tính năng đang tạm ẩn' : 'Feature currently gated'}</h1>
          <p>{language === 'vi'
            ? 'Bản đồ khuôn mặt v2 chưa được bật cho môi trường triển khai này.'
            : 'Precision facial mapping v2 is not enabled for this deployment environment.'}</p>
        </section>
      </main>
    );
  }

  return (
    <div className={`container product-shell ${workflow === 'mapping' ? 'mapping-active' : ''}`}>
        <a className="skip-link" href="#main-content">{language === 'vi' ? 'Đến nội dung chính' : 'Skip to content'}</a>
        {/* Consent Dialog */}
        {showConsentDialog && (
            <ConsentDialog
                language={language}
                onAccept={() => handleConsentChoice('accepted')}
                onDecline={() => handleConsentChoice('declined')}
            />
        )}

        {DEV_PROTOTYPE_MODE === 'controls' && (
          <aside className="prototype-state-jumper" aria-label="Development prototype states">
            <strong>Cobalt prototype</strong>
            <button type="button" onClick={() => void loadPrototypePhotos()} disabled={prototypeLoading}>{prototypeLoading ? 'Loading…' : 'Use sample photos'}</button>
            <button type="button" onClick={() => void handleStartMapping()} disabled={!canAnalyze}>Open mapping</button>
            <button type="button" onClick={completePrototypeMapping} disabled={!frontLandmarks || !sideLandmarks}>Open summary</button>
            <button type="button" onClick={() => void handleCalculate(true)} disabled={!frontLandmarks?.verified || !sideLandmarks?.verified}>Open report</button>
          </aside>
        )}

        <header className="site-header animate-fade-in">
          <div className="site-brand">
            <h1 className="brand"><button type="button" onClick={handleReset} title={language === 'en' ? 'Return to Home' : 'Quay Lại Trang Chủ'} aria-label="MOGWATCH">
              <span className="brand-wordmark" aria-hidden="true"><span>M</span><i className="brand-split-o" /><span>G</span><b>/</b><span>WATCH</span></span>
              <span className="sr-only">MOGWATCH</span>
            </button></h1>
            <p className="brand-tag">{language === 'vi' ? 'Mỗi điểm đều hiển thị' : 'Every point visible'}</p>
          </div>

          <nav className="tab-navigation" aria-label={language === 'vi' ? 'Điều hướng chính' : 'Main'}>
            <button
                className={`tab-btn ${activeTab === 'rate' ? 'active' : ''}`}
                onClick={() => setActiveTab('rate')}
                aria-current={activeTab === 'rate' ? 'page' : undefined}
            >
                <ChartLineUp size={18} weight="bold" aria-hidden="true" />
                {texts.tabRate}
            </button>
            <button
                className={`tab-btn ${activeTab === 'gallery' ? 'active' : ''}`}
                onClick={() => setActiveTab('gallery')}
                aria-current={activeTab === 'gallery' ? 'page' : undefined}
            >
                <ClockCounterClockwise size={18} weight="bold" aria-hidden="true" />
                {texts.tabGallery}
                {historyCount > 0 && (
                    <span className="tab-count">{historyCount}</span>
                )}
            </button>
          </nav>

          <div className="topbar">
              <ConsentToggle
                  language={language}
                  status={consent}
                  onChange={(status) => handleConsentChoice(status)}
              />
              <button
                  onClick={() => setLanguage(lang => lang === 'en' ? 'vi' : 'en')}
                  className="lang-btn"
                  title={texts.switchLang}
                  aria-label={texts.switchLang}
              >
                  <Globe size={16} weight="bold" aria-hidden="true" />
                  <span aria-hidden="true">{language === 'en' ? 'VI' : 'EN'}</span>
                  <span>{language === 'en' ? 'Tiếng Việt' : 'English'}</span>
              </button>
          </div>
        </header>

        <main className="main-content" id="main-content" tabIndex={-1}>
            {(saveState.status === 'pending' || saveState.status === 'failed') && (
              <section className="glass-panel" aria-label={language === 'vi' ? 'Báo cáo chưa lưu' : 'Unsaved report'}>
                <p role="status">{saveState.status === 'pending'
                  ? (language === 'vi' ? 'Đang lưu báo cáo vào lịch sử trên thiết bị. Đừng đóng trang cho đến khi lưu xong.' : 'Saving your report to device history. Keep this page open until saving finishes.')
                  : (language === 'vi' ? 'Chưa lưu được báo cáo. Bản sao vẫn được giữ trong phiên này; bạn có thể thử lưu lại hoặc tải xuống trước khi đóng trang.' : 'Your report could not be saved. A copy is retained in this session; retry saving or download it before closing this page.')}</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem' }}>
                  {saveState.status === 'failed' && <button className="btn btn-primary" onClick={() => { void persistence.retry().catch(() => { /* Retained failure remains visible. */ }); }}>
                    {language === 'vi' ? 'Thử lưu lại' : 'Retry save'}
                  </button>}
                  <button className="btn btn-secondary" onClick={() => {
                    const retained = persistence.getSnapshot();
                    if (!retained.payload) return;
                    const url = URL.createObjectURL(new Blob([JSON.stringify(retained.payload, null, 2)], { type: 'application/json' }));
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `unsaved-analysis-${retained.payload.timestamp}.json`;
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }}>{language === 'vi' ? 'Tải bản sao JSON (kèm ảnh)' : 'Download JSON backup (includes photos)'}</button>
                  {saveState.status === 'failed' && <button className="btn btn-secondary" onClick={() => {
                    if (window.confirm(language === 'vi'
                      ? 'Bỏ bản sao chưa lưu? Nếu chưa tải xuống, bạn sẽ không thể thử lưu lại báo cáo này. Báo cáo này chưa có trong lịch sử.'
                      : 'Discard the unsaved backup? Unless downloaded, it will no longer be available to retry. This report is not in history.')) persistence.discardFailed();
                  }}>{language === 'vi' ? 'Bỏ bản sao chưa lưu…' : 'Discard unsaved backup…'}</button>}
                </div>
              </section>
            )}
            {/* ── Rate Tab ── */}
            {activeTab === 'rate' && (
              <>
                {!result && !isLoading && workflow === 'upload' && (
                  <section className={`intake-workspace${frontImage && sideImage ? ' photos-complete' : ''}`}>
                    <WorkflowOverview language={language} photoCount={Number(Boolean(frontImage)) + Number(Boolean(sideImage))} />
                    <div className="flex-row upload-pair">
                        <ImageUpload
                           key={`front-${resetKey}`}
                           type="front"
                           onBusyChange={setFrontPreparing}
                           title={texts.frontTitle}
                           description={language === 'vi' ? 'Nhìn thẳng vào máy ảnh. Giữ máy ngang tầm mắt.' : 'Face the camera directly. Keep it at eye level.'}
                           exampleImg={uploadExampleFor('front').src}
                           initialImageSrc={frontImage?.dataUrl}
                           onImageReady={(image) => replacePhoto('front', image)}
                           disabled={isLoading}
                           language={language}
                           collapsedOnMobile={Boolean(frontImage)}
                        />
                        <ImageUpload
                           key={`side-${resetKey}`}
                           type="side"
                           onBusyChange={setSidePreparing}
                           title={texts.sideTitle}
                           description={language === 'vi' ? 'Giữ toàn bộ đường nét góc nghiêng trong khung.' : 'Keep the full profile visible.'}
                           exampleImg={uploadExampleFor('side').src}
                           initialImageSrc={sideImage?.dataUrl}
                           onImageReady={(image) => replacePhoto('side', image)}
                           disabled={isLoading}
                           language={language}
                           collapsedOnMobile={Boolean(frontImage && sideImage)}
                        />
                    </div>
                    <div className="analyze-section">
                        <div className="precision-options glass-card">
                            <label>
                                <span>{language === 'vi' ? 'Giới tính tham chiếu' : 'Reference sex'}</span>
                                <select value={presentationFrame} onChange={(event) => setPresentationFrame(event.target.value as PresentationFrame)}>
                                  <option value="male">{language === 'vi' ? 'Nam' : 'Male'}</option><option value="female">{language === 'vi' ? 'Nữ' : 'Female'}</option>
                                </select>
                            </label>
                            <label className="appearance-opt-in">
                                <input
                                  type="checkbox"
                                  checked={appearanceOptIn}
                                  disabled={consent !== 'accepted'}
                                  onChange={(event) => setAppearanceOptIn(event.target.checked)}
                                />
                                <span>{language === 'vi' ? 'Phân tích AI về Misc, độ góc cạnh và dấu hiệu ngoại hình nhìn thấy (tải ảnh lên Gemini)' : 'AI Misc, angularity, and visible-indicator analysis (uploads photos to Gemini)'}</span>
                            </label>
                            <div className="intake-consent-control">
                              <ConsentToggle
                                language={language}
                                status={consent}
                                onChange={(status) => handleConsentChoice(status)}
                              />
                            </div>
                            <p className="adult-only-disclaimer">{language === 'vi'
                              ? 'Chỉ dành cho người từ 18 tuổi. Tiếp tục nghĩa là bạn xác nhận đối tượng là người lớn. Phép đo là tất định; các khoảng đánh giá vẻ đẹp nam/nữ vẫn là tham chiếu thử nghiệm.'
                              : 'Adults 18+ only. By continuing, you confirm the subject is an adult. Measurements are deterministic; the male/female beauty target ranges remain experimental.'}</p>
                            <p>{consent !== 'accepted'
                              ? (language === 'vi' ? 'Bạn đã tắt chia sẻ ảnh; hình học vẫn chạy hoàn toàn cục bộ.' : 'Photo sharing is disabled; geometry still runs entirely locally.')
                              : (language === 'vi' ? 'Hình học luôn được tính cục bộ. Chỉ tùy chọn ngoại hình mới gửi ảnh.' : 'Geometry is always local. Only the optional appearance estimate sends photos.')}</p>
                        </div>
                        <div className="result-lang" role="group" aria-label={texts.resultLangLabel}>
                            <span className="result-lang-label">{texts.resultLangLabel}</span>
                            <div className="result-lang-toggle">
                                {(['en', 'vi'] as const).map((lc) => (
                                    <button
                                        key={lc}
                                        className={`result-lang-btn ${resultLang === lc ? 'active' : ''}`}
                                        onClick={() => { resultLangTouched.current = true; setResultLang(lc); }}
                                        aria-pressed={resultLang === lc}
                                    >
                                        {lc === 'en' ? 'English' : 'Tiếng Việt'}
                                    </button>
                                ))}
                            </div>
                            <span className="result-lang-hint">{texts.resultLangHint}</span>
                        </div>
                        <button
                            onClick={handleStartMapping}
                            disabled={!canAnalyze}
                            className="btn btn-primary btn-analyze"
                        >
                            {frontLandmarks && sideLandmarks
                              ? (language === 'vi' ? 'Tiếp tục hiệu chỉnh mốc' : 'Resume mapping')
                                : (language === 'vi' ? 'Tiếp tục đến bản đồ' : 'Continue to map')}
                        </button>
                        {analyzeHint && <p className="analyze-hint" role="status" aria-live="polite" aria-atomic="true">{analyzeHint}</p>}
                        {(frontPreparing || sidePreparing) && <p className="analyze-hint" role="status">{language === 'vi' ? 'Đợi ảnh chuẩn bị xong rồi tiếp tục.' : 'Wait for your photo to finish preparing before continuing.'}</p>}
                    </div>
                  </section>
                )}

                {!result && !isLoading && workflow === 'mapping' && frontImage && sideImage && frontLandmarks && sideLandmarks && captureQuality && (
                  <div className="mapping-workflow animate-fade-in">
                    <section className="mapping-intro glass-card">
                      <div>
                        <span className="precision-kicker">{language === 'vi' ? 'Trình hướng dẫn từng điểm' : 'Point-by-point mapping'}</span>
                        <h2>{mappingView === 'summary'
                          ? (language === 'vi' ? 'Bản đồ khuôn mặt đã sẵn sàng' : 'Your face map is ready')
                          : (language === 'vi' ? 'Chỉ cần đặt chữ thập — tỷ lệ được tính tự động' : 'Place the crosshair — ratios calculate automatically')}</h2>
                        <p>{language === 'vi' ? 'Bạn không cần biết tên tỷ lệ. Kiểm tra từng mốc bằng hướng dẫn đơn giản; giao điểm chữ thập là tọa độ đo.' : 'You never need to learn the ratio names. Check one point at a time using plain-language guidance; the crosshair intersection is the measurement coordinate.'}</p>
                      </div>
                      <button className="btn-action" onClick={() => setWorkflow('upload')}>{language === 'vi' ? 'Quay lại ảnh' : 'Back to photos'}</button>
                    </section>
                    {mappingWarnings.length > 0 && <div className="mapping-warning">{mappingWarnings.map((warning) => mappingWarningLabel(warning, language)).join(' · ')}</div>}
                    {mappingView !== 'summary' && (() => {
                      const activeView = mappingView;
                      const quality = captureQuality[activeView];
                      const cautions = quality.checks.filter((check) => !check.passed);
                      return <div className={`capture-quality-current glass-card ${quality.passed ? 'pass' : 'warn'}`}>
                        <div className="capture-advisory-summary">
                          <strong>{activeView === 'front' ? texts.frontTitle : texts.sideTitle}</strong>
                          <span>{Math.round(quality.confidence * 100)}% {language === 'vi' ? 'tin cậy ảnh' : 'capture confidence'}</span>
                          <b>{quality.passed
                            ? (language === 'vi' ? 'Ảnh phù hợp để đo' : 'Capture ready')
                            : (language === 'vi' ? `${cautions.length} lưu ý — vẫn được mapping và tính điểm` : `${cautions.length} advisories — mapping and scoring stay available`)}</b>
                        </div>
                        {cautions.length > 0 && <details className="capture-advisory-details">
                          <summary>{language === 'vi' ? 'Xem cách cải thiện ảnh' : 'See capture improvements'}</summary>
                          <ul>{cautions.map((check) => <li key={check.id}>{captureQualityCheckLabel(check, language, activeView)}</li>)}</ul>
                        </details>}
                      </div>;
                    })()}

                    {mappingView === 'front' && <GuidedLandmarkEditor
                      key={`front-${mappingSessionKey}`}
                      view="front"
                      imageUrl={frontImage.dataUrl}
                      initial={frontLandmarks}
                      language={language}
                      onChange={setFrontLandmarks}
                      onComplete={() => handleMappingViewComplete('front')}
                      onExit={() => setWorkflow('upload')}
                      onBack={() => setWorkflow('upload')}
                      queuePointIds={mappingQueues?.front}
                      overallReviewed={totalReviewed}
                      overallTotal={OVERALL_LANDMARK_TOTAL}
                    />}
                    {mappingView === 'side' && <GuidedLandmarkEditor
                      key={`side-${mappingSessionKey}`}
                      view="side"
                      imageUrl={sideImage.dataUrl}
                      initial={sideLandmarks}
                      language={language}
                      onChange={setSideLandmarks}
                      onComplete={() => handleMappingViewComplete('side')}
                      onExit={() => setWorkflow('upload')}
                      onBack={() => {
                        if (!mappingQueues || mappingQueues.front.length) {
                          setMappingView('front'); setMappingSessionKey((value) => value + 1);
                        } else setMappingView('summary');
                      }}
                      queuePointIds={mappingQueues?.side}
                      overallReviewed={totalReviewed}
                      overallTotal={OVERALL_LANDMARK_TOTAL}
                    />}

                    {mappingView === 'summary' && <section className="overall-mapping-summary glass-card">
                      <div className="overall-summary-head">
                        <div><span className="precision-kicker">{OVERALL_LANDMARK_TOTAL} / {OVERALL_LANDMARK_TOTAL} {language === 'vi' ? 'mốc' : 'anchors'}</span><h2>{language === 'vi' ? 'Kiểm tra nhanh trước khi tính' : 'Final visual check'}</h2><p>{language === 'vi' ? 'Chọn một vùng nếu cần xem lại. Tất cả tỷ lệ sẽ được tính cùng lúc sau bước này.' : 'Choose any region to reopen it. Every ratio will calculate together after this step.'}</p></div>
                        <div className="overall-review-count"><strong>{totalReviewed}/{OVERALL_LANDMARK_TOTAL}</strong><span>{language === 'vi' ? 'đã xử lý' : 'resolved'}</span></div>
                      </div>
                      <div className="overall-view-summaries">
                        {(['front', 'side'] as const).map((view) => {
                          const landmarkSet = view === 'front' ? frontLandmarks : sideLandmarks;
                          const image = view === 'front' ? frontImage : sideImage;
                          return <article key={view}>
                            <MappingThumbnail
                              view={view}
                              imageUrl={image.dataUrl}
                              landmarkSet={landmarkSet}
                              label={view === 'front'
                                ? (language === 'vi' ? 'Bản đồ mốc chính diện' : 'Front landmark map')
                                : (language === 'vi' ? 'Bản đồ mốc góc nghiêng' : 'Side landmark map')}
                            />
                            <div><strong>{view === 'front' ? (language === 'vi' ? 'Chính diện' : 'Front') : (language === 'vi' ? 'Góc nghiêng' : 'Side')}</strong><span>{reviewedCount(landmarkSet)}/{landmarkSet.points.length}</span></div>
                          </article>;
                        })}
                      </div>
                      <FaceMapSignature
                        landmarks={{ front: frontLandmarks, side: sideLandmarks }}
                        language={language}
                      />
                      <div className="overall-region-grid">
                        {(['front', 'side'] as const).flatMap((view) => mappingRegionsFor(view).map((region) => (
                          <button type="button" key={region.id} onClick={() => reopenMappingRegion(view, region.pointIds)}>
                            <span>{view === 'front' ? (language === 'vi' ? 'Chính diện' : 'Front') : (language === 'vi' ? 'Nghiêng' : 'Side')} · {region.label[language]}</span>
                            <small>{language === 'vi' ? 'Mở lại vùng' : 'Reopen region'} →</small>
                          </button>
                        )))}
                      </div>
                      <div className="mapping-submit">
                        {(() => {
                          const capturePass = captureQuality.front.passed && captureQuality.side.passed;
                          return <>
                            <button
                              className={`btn btn-primary btn-analyze ${capturePass ? '' : 'quality-override-button'}`}
                              disabled={!frontLandmarks.verified || !sideLandmarks.verified}
                              onClick={() => handleCalculate(!capturePass)}
                            >
                              {capturePass
                                ? appearanceOptIn && consent === 'accepted'
                                  ? (language === 'vi' ? 'Tính Tỷ Lệ + Tạo Báo Cáo AI' : 'Calculate Ratios + Generate AI Report')
                                  : (language === 'vi' ? 'Tính 80 Phép Đo' : 'Calculate 80 Measurements')
                                : appearanceOptIn && consent === 'accepted'
                                  ? (language === 'vi' ? 'Tính Dù Ảnh Chưa Tối Ưu + Báo Cáo AI' : 'Calculate Anyway + AI Report')
                                  : (language === 'vi' ? 'Tính Dù Ảnh Chưa Tối Ưu' : 'Calculate Anyway (Quality Warning)')}
                            </button>
                            {!capturePass && <p className="quality-override-warning">{language === 'vi'
                              ? 'Bạn đã hiệu chỉnh xong landmark. Kết quả vẫn được tính theo yêu cầu, nhưng độ tin cậy sẽ thấp hơn vì ảnh không đạt một số kiểm tra chất lượng.'
                              : 'Your landmarks are complete. The result will be calculated on request, but confidence will be lower because one or more capture checks failed.'}</p>}
                          </>;
                        })()}
                        {(!frontLandmarks.verified || !sideLandmarks.verified) && <p>{language === 'vi' ? 'Còn mốc chưa được xử lý.' : 'Some anchors still need review.'}</p>}
                      </div>
                    </section>}
                  </div>
                )}

                {shouldShowAnalysisSpinner(isLoading, Boolean(result)) && <Spinner language={language} stage={workflow === 'upload' ? 'mapping' : 'report'} />}

                {isImageError && (
                    <div className="alert-invalid animate-fade-in" role="alert">
                        <div className="alert-invalid-head">
                            <span className="alert-invalid-icon" aria-hidden="true">
                                <Warning size={20} weight="bold" aria-hidden="true" />
                            </span>
                            <h3>{texts.invalidTitle}</h3>
                        </div>
                        <p className="alert-invalid-intro">{texts.invalidIntro}</p>
                        <ul className="alert-invalid-list">
                            {texts.invalidChecklist.map((item, i) => (
                                <li key={i}><span aria-hidden="true">✕</span>{item}</li>
                            ))}
                        </ul>
                        <button onClick={() => { setError(null); setIsImageError(false); }} className="btn btn-primary">{texts.tryAgain}</button>
                    </div>
                )}

                {error && !isImageError && (
                    <div className="alert-error animate-fade-in" role="alert">
                        <p style={{ fontWeight: 600 }}>{texts.errTitle}</p>
                        <p style={{ marginTop: '0.5rem', marginBottom: '1rem' }}>{error}</p>
                         <button onClick={() => { setError(null); setIsImageError(false); }} className="btn btn-primary">{texts.tryAgain}</button>
                    </div>
                )}

                {result && frontImage && sideImage && (
                    <div className="animate-fade-in" style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '2rem', alignItems: 'center' }}>
                        <ResultPersistenceStatus
                            saving={isSavingHistory}
                            language={languageForCompletedResult(result.resultLanguage, resultLang)}
                        />
                        <div className="result-action-bar" role="group" aria-label={language === 'vi' ? 'Tùy chọn kết quả' : 'Result options'}>
                            <button
                                onClick={() => { setShowRemapSheet(true); setShowRegionChooser(remapSuggestions.length === 0); }}
                                className="btn btn-secondary remap-result-button"
                                title={texts.remapHint}
                                aria-label={texts.remapBtn}
                            >
                                {texts.remapBtn}
                            </button>
                        </div>
                        {showRemapSheet && <Modal overlayClassName="remap-sheet-backdrop" labelledBy="remap-sheet-title" onDismiss={() => setShowRemapSheet(false)}>
                          <section className="remap-choice-sheet glass-card">
                            <header>
                              <div>
                                <span className="precision-kicker">{language === 'vi' ? 'Hiệu chỉnh có mục tiêu' : 'Targeted remapping'}</span>
                                <h2 id="remap-sheet-title" tabIndex={-1} autoFocus>{language === 'vi' ? 'Bạn muốn kiểm tra lại phần nào?' : 'What would you like to recheck?'}</h2>
                                <p>{language === 'vi' ? 'Tọa độ và ảnh hiện tại được giữ nguyên. Các kết quả đã lưu không bị thay đổi; hãy xử lý báo cáo chưa lưu trước khi tính lại.' : 'Your current photos and coordinates stay in place. Saved results remain unchanged; resolve any unsaved report before recalculating.'}</p>
                              </div>
                              <button type="button" className="remap-sheet-close" onClick={() => setShowRemapSheet(false)} aria-label={language === 'vi' ? 'Đóng' : 'Close'}>×</button>
                            </header>
                            <div className="remap-choice-list">
                              <button type="button" className="remap-choice primary" onClick={() => remapSuggestions.length || resultNeedsMigration ? beginRemap(suggestedQueues) : setShowRegionChooser(true)}>
                                <strong>{language === 'vi' ? 'Kiểm tra các mốc được đề xuất' : 'Recheck suggested points'}</strong>
                                <span>{resultNeedsMigration
                                  ? (language === 'vi'
                                    ? 'Báo cáo cũ vẫn được giữ nguyên. Chỉ các mốc môi mới hoặc có hướng dẫn đã đổi sẽ được yêu cầu kiểm tra.'
                                    : 'The old report stays unchanged. Only new lip anchors or anchors with changed guidance will require review.')
                                  : remapSuggestions.length
                                  ? (language === 'vi' ? `${remapSuggestions.length} mốc có tín hiệu độ tin cậy cần xem lại.` : `${remapSuggestions.length} anchors have reliability signals worth reviewing.`)
                                  : (language === 'vi' ? 'Không phát hiện mốc đáng ngờ. Hãy chọn vùng bạn muốn xem lại.' : 'No suspicious anchors were detected. Choose the region that looks wrong instead.')}</span>
                              </button>
                              <RemapRegionToggle
                                expanded={showRegionChooser}
                                language={language}
                                onToggle={() => setShowRegionChooser((value) => !value)}
                              />
                              <button type="button" className="remap-choice" onClick={() => beginRemap(null)}>
                                <strong>{language === 'vi' ? `Kiểm tra lại toàn bộ ${OVERALL_LANDMARK_TOTAL} mốc` : `Review all ${OVERALL_LANDMARK_TOTAL} points again`}</strong>
                                <span>{language === 'vi' ? 'Bắt đầu lại từ mốc chính diện đầu tiên, nhưng giữ nguyên vị trí hiện tại.' : 'Restart at the first front anchor while preserving every current position.'}</span>
                              </button>
                            </div>
                            {showRegionChooser && <div id="remap-regions" className="remap-region-chooser">
                              <h3>{language === 'vi' ? 'Chọn vùng' : 'Choose a region'}</h3>
                              <div>
                                {(['front', 'side'] as const).flatMap((view) => mappingRegionsFor(view).map((region) => (
                                  <button type="button" key={region.id} onClick={() => beginRemap({ front: view === 'front' ? region.pointIds : [], side: view === 'side' ? region.pointIds : [] })}>
                                    <span>{view === 'front' ? (language === 'vi' ? 'Chính diện' : 'Front') : (language === 'vi' ? 'Góc nghiêng' : 'Side')}</span>
                                    <strong>{region.label[language]}</strong>
                                    <small>{region.pointIds.length} {language === 'vi' ? 'mốc' : 'points'}</small>
                                  </button>
                                )))}
                              </div>
                            </div>}
                          </section>
                        </Modal>}
                        <PrecisionResult result={result} imageUrls={{ front: frontImage.dataUrl, side: sideImage.dataUrl }} language={languageForCompletedResult(result.resultLanguage, resultLang)} onRemap={() => { setShowRemapSheet(true); setShowRegionChooser(remapSuggestions.length === 0); }} />
                        <button onClick={handleReset} className="btn btn-primary mt-4" style={{ fontSize: '1.1rem', padding: '0.8rem 2rem' }}>
                            {texts.anotherBtn}
                        </button>
                    </div>
                )}
              </>
            )}

            {/* ── Gallery Tab ── */}
            {activeTab === 'gallery' && (
                <RatingHistoryGallery
                    language={language}
                    refreshTrigger={galleryRefreshTrigger}
                    onStartAnalysis={() => setActiveTab('rate')}
                    onHistoryChange={() => countRatings().then(setHistoryCount).catch(() => {})}
                />
            )}
        </main>

        <footer className="footer animate-fade-in">
            <p>{texts.disclaimer}</p>
            {import.meta.env.DEV && <p><a href="/reference-calibration.html" target="_blank" rel="noreferrer">
                {language === 'vi' ? 'Công cụ quản trị cục bộ: chỉnh mốc ảnh mẫu' : 'Local admin tool: calibrate reference photos'}
            </a></p>}
        </footer>
    </div>
  );
}

export default App;
