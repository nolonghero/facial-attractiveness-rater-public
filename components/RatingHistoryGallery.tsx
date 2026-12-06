import React, { useState, useEffect, useCallback, useId, useRef, useMemo } from 'react';
import { ImagesSquare, Trash, X } from '@phosphor-icons/react';
import { Modal } from './Modal';
import { RatingRecord, RatingSummary, getRatingSummaries, getRatingById, deleteRating, clearAllRatings } from '../services/historyDB';
import { RatingResult } from './RatingResult';
import { PrecisionResult } from './PrecisionResult';
import type { AnalysisResultV2, RatingResult as LegacyRatingResult } from '../types';
import { filterHistory, historyScore, historySex } from '../services/historyDisplay';

interface GalleryProps {
  language: 'en' | 'vi';
  refreshTrigger?: number;
  /** Lets the parent refresh its history-count badge after deletes/clears. */
  onHistoryChange?: () => void;
  onStartAnalysis?: () => void;
}

export type HistoryActionIssue = 'open' | 'missing' | 'delete' | 'clear';

export function HistoryActionNotice({ issue, language }: { issue: HistoryActionIssue; language: 'en' | 'vi' }) {
  const messages: Record<HistoryActionIssue, { en: string; vi: string }> = {
    open: { en: 'Could not open this report. Please try again. Your saved reports have not been changed.', vi: 'Không mở được báo cáo này. Hãy thử lại. Các báo cáo đã lưu không bị thay đổi.' },
    missing: { en: 'This report is no longer in this browser’s history. Refresh the list to see the available reports.', vi: 'Báo cáo này không còn trong lịch sử của trình duyệt. Tải lại danh sách để xem các báo cáo hiện có.' },
    delete: { en: 'Could not confirm deletion. Close this report and refresh the history list before trying again.', vi: 'Chưa xác nhận được việc xóa. Đóng báo cáo và tải lại danh sách lịch sử trước khi thử lại.' },
    clear: { en: 'Could not confirm that history was cleared. Refresh the report list before trying again.', vi: 'Chưa xác nhận được việc xóa lịch sử. Tải lại danh sách báo cáo trước khi thử lại.' },
  };
  return <p className="history-action-notice" role="alert">{messages[issue][language]}</p>;
}

// ─── Detail Modal ─────────────────────────────────────────────────────
const DetailModal: React.FC<{
  record: RatingRecord;
  onClose: () => void;
  onDelete: (id: number) => void;
  language: 'en' | 'vi';
  deleting: boolean;
  deleteFailed: boolean;
}> = ({ record, onClose, onDelete, language, deleting, deleteFailed }) => {
  const id = useId();
  const t = {
    close: language === 'vi' ? 'Đóng' : 'Close',
    delete: language === 'vi' ? 'Xoá Bản Ghi' : 'Delete Record',
    confirmDelete: language === 'vi' ? 'Bạn có chắc muốn xoá bản ghi này?' : 'Are you sure you want to delete this record?',
  };

  const handleDelete = () => {
    if (record.id !== undefined && window.confirm(t.confirmDelete)) {
      onDelete(record.id);
    }
  };

  return (
    <Modal overlayClassName="gallery-modal-overlay" labelledBy={`${id}-title`} onDismiss={onClose}>
      <div className="gallery-modal-content" onClick={(e) => e.stopPropagation()}>
        <h2 id={`${id}-title`} className="sr-only">{language === 'vi' ? 'Báo cáo đã lưu' : 'Saved report'}</h2>
        {/* Modal Header */}
        <div className="gallery-modal-header">
          <span className="gallery-modal-date">
            {new Date(record.timestamp).toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US', {
              year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
            })}
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button onClick={handleDelete} disabled={deleting} className="btn gallery-btn-delete" title={t.delete} aria-label={t.delete}>
              <Trash size={18} weight="bold" aria-hidden="true" />
            </button>
            <button onClick={onClose} className="btn gallery-btn-close" title={t.close} aria-label={t.close} autoFocus>
              <X size={20} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>

        {deleting && <p className="history-action-status" role="status">{language === 'vi' ? 'Đang xóa báo cáo…' : 'Deleting report…'}</p>}
        {deleteFailed && <HistoryActionNotice issue="delete" language={language} />}
        {/* Full Rating Result */}
        <div
          className="gallery-modal-body"
          tabIndex={0}
          role="document"
          aria-label={language === 'vi' ? 'Nội dung kết quả đánh giá' : 'Rating result details'}
        >
          {record.version === 2 ? (
            <PrecisionResult
              result={record.result as AnalysisResultV2}
              imageUrls={{ front: record.frontImageDataUrl, side: record.sideImageDataUrl }}
              language={record.resultLanguage || 'en'}
            />
          ) : (
            <>
              <div className="legacy-result-badge">{language === 'vi' ? 'Phân tích AI ước tính (bản cũ)' : 'Legacy AI-estimated analysis'}</div>
              <RatingResult
                result={record.result as LegacyRatingResult}
                imageUrls={{ front: record.frontImageDataUrl, side: record.sideImageDataUrl }}
                language={record.resultLanguage || 'en'}
              />
            </>
          )}
        </div>
      </div>
    </Modal>
  );
};

// ─── Gallery Card ─────────────────────────────────────────────────────
export const GalleryCard: React.FC<{
  record: RatingSummary;
  onClick: () => void;
  language: 'en' | 'vi';
  animationDelay: number;
  disabled?: boolean;
}> = ({ record, onClick, language, animationDelay, disabled }) => {
  const score = historyScore(record);
  const sex = historySex(record);
  const fallbackSummary = record.scoreKind === 'appearance'
    ? (language === 'vi' ? 'Ước tính ngoại hình từ báo cáo đã lưu.' : 'Appearance estimate from your saved report.')
    : record.scoreKind === 'legacy' || record.version === 1
      ? (language === 'vi' ? 'Phân tích ước tính đã lưu (bản cũ).' : 'Saved estimated analysis (legacy report).')
      : (language === 'vi' ? 'Số đo hình học từ bản đồ mốc đã lưu.' : 'Geometric measurements from your saved landmark map.');
  const summary = record.summary.trim() || fallbackSummary;
  const scoreTone = score === null ? 'unscored' : record.totalScore >= 7 ? 'high' : record.totalScore >= 5 ? 'mid' : 'low';

  const tierLabel =
    score === null ? (language === 'vi' ? 'Chưa có điểm' : 'Not scored') :
    record.scoreKind === 'appearance' ? (language === 'vi' ? 'Ước tính ngoại hình' : 'Appearance estimate') :
    record.version === 2 ? (language === 'vi' ? 'Hình học v2' : 'Geometry v2') :
    record.totalScore >= 8 ? (language === 'vi' ? 'Siêu Cấp' : 'Top Tier') :
    record.totalScore >= 7 ? (language === 'vi' ? 'Cấp Cao' : 'Elite') :
    record.totalScore >= 6 ? (language === 'vi' ? 'Trên TB' : 'Above Avg') :
    record.totalScore >= 5 ? (language === 'vi' ? 'Trung Bình' : 'Average') :
    (language === 'vi' ? 'Dưới TB' : 'Below Avg');

  return (
    <div
      className="gallery-card"
      onClick={() => { if (!disabled) onClick(); }}
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!disabled) onClick(); } }}
      role="button"
      tabIndex={0}
      style={{ animationDelay: `${animationDelay}ms` }}
    >
      <div className="gallery-card-image-wrapper">
        <img
          src={record.thumbDataUrl}
          alt=""
          className="gallery-card-image"
          loading="lazy"
          decoding="async"
        />
        <div className="gallery-card-score" data-score-tone={scoreTone} aria-label={score === null ? (language === 'vi' ? 'Chưa có điểm' : 'Not scored') : undefined}>
          <span>{language === 'vi' ? 'Điểm' : 'Score'}</span>
          <strong>{score === null ? '—' : score.toFixed(record.version === 2 ? 2 : 1)}</strong>
        </div>
        <div className="gallery-card-tier">{tierLabel}</div>
      </div>
      <div className="gallery-card-info">
        <div className="gallery-card-meta">
          <span className="gallery-card-gender">
            {sex === 'Male' ? (language === 'vi' ? 'Nam' : 'Male')
              : sex === 'Female' ? (language === 'vi' ? 'Nữ' : 'Female')
              : (language === 'vi' ? 'Không chỉ định' : 'Unspecified')}
          </span>
          <span className="gallery-card-date">
            {new Date(record.timestamp).toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-US', {
              month: 'short', day: 'numeric', year: 'numeric'
            })}
          </span>
        </div>
        <p className="gallery-card-summary">
          {summary.slice(0, 80)}{summary.length > 80 ? '…' : ''}
        </p>
        <span className="gallery-card-open">{language === 'vi' ? 'Mở hồ sơ' : 'Open dossier'} →</span>
      </div>
    </div>
  );
};

// ─── Main Gallery Component ──────────────────────────────────────────
export const RatingHistoryGallery: React.FC<GalleryProps> = ({ language, refreshTrigger, onHistoryChange, onStartAnalysis }) => {
  const [records, setRecords] = useState<RatingSummary[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<RatingRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const [mutating, setMutating] = useState(false);
  const [actionIssue, setActionIssue] = useState<HistoryActionIssue | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [restoreFocusAfterRemoval, setRestoreFocusAfterRemoval] = useState(false);
  useEffect(() => {
    if (!restoreFocusAfterRemoval || isLoading) return;
    // Wait for the refreshed list to commit: the removed card/clear button is
    // no longer a valid focus-return target for the native detail dialog.
    headingRef.current?.focus();
    setRestoreFocusAfterRemoval(false);
  }, [restoreFocusAfterRemoval, isLoading]);
  const openRunRef = useRef(0);
  useEffect(() => () => { openRunRef.current++; }, []);

  // Filters
  const [genderFilter, setGenderFilter] = useState<'all' | 'Male' | 'Female'>('all');
  const [scoreMin, setScoreMin] = useState(0);
  const [scoreMax, setScoreMax] = useState(10);
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'highest' | 'lowest'>('newest');
  const filtered = useMemo(() => filterHistory(records, { gender: genderFilter, min: scoreMin, max: scoreMax, sort: sortBy }), [records, genderFilter, scoreMin, scoreMax, sortBy]);

  const t = {
    title: language === 'vi' ? 'Báo cáo đã lưu' : 'Your saved reports',
    subtitle: language === 'vi'
      ? 'Lưu trên trình duyệt này. Mở một báo cáo để xem lại ảnh, số đo và đánh giá.'
      : 'Stored in this browser. Open a report to revisit your photos, measurements and assessment.',
    empty: language === 'vi' ? 'Báo cáo đầu tiên của bạn sẽ xuất hiện ở đây.' : 'Your first report will appear here.',
    clearAll: language === 'vi' ? 'Xoá Toàn Bộ' : 'Clear All',
    confirmClear: language === 'vi' ? 'Bạn có chắc muốn xoá TOÀN BỘ lịch sử đánh giá?' : 'Are you sure you want to delete ALL rating history?',
    allGenders: language === 'vi' ? 'Tất cả' : 'All',
    male: language === 'vi' ? 'Nam' : 'Male',
    female: language === 'vi' ? 'Nữ' : 'Female',
    scoreRange: language === 'vi' ? 'Khoảng điểm' : 'Score Range',
    sortLabel: language === 'vi' ? 'Sắp xếp' : 'Sort',
    newest: language === 'vi' ? 'Mới nhất' : 'Newest',
    oldest: language === 'vi' ? 'Cũ nhất' : 'Oldest',
    highest: language === 'vi' ? 'Điểm cao nhất' : 'Highest Score',
    lowest: language === 'vi' ? 'Điểm thấp nhất' : 'Lowest Score',
    totalRecords: language === 'vi' ? 'bản ghi' : 'records',
    showing: language === 'vi' ? 'Hiển thị' : 'Showing',
    loadError: language === 'vi' ? 'Không tải được kho lưu trữ.' : "Couldn't load the vault.",
    retry: language === 'vi' ? 'Thử Lại' : 'Retry',
  };

  const loadRecords = useCallback(async () => {
    setIsLoading(true);
    setLoadError(false);
    try {
      const data = await getRatingSummaries();
      setRecords(data);
    } catch (err) {
      console.error('Failed to load rating history:', err);
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const openRecord = useCallback(async (id: number) => {
    const run = ++openRunRef.current;
    setOpeningId(id);
    setActionIssue(null);
    try {
      const full = await getRatingById(id);
      if (run !== openRunRef.current) return;
      if (full) setSelectedRecord(full);
      else setActionIssue('missing');
    } catch (err) {
      console.error('Failed to open rating record:', err);
      if (run === openRunRef.current) setActionIssue('open');
    } finally {
      if (run === openRunRef.current) setOpeningId(null);
    }
  }, []);

  useEffect(() => {
    loadRecords();
  }, [loadRecords, refreshTrigger]);

  const handleDelete = async (id: number) => {
    if (mutating) return;
    setMutating(true);
    setActionIssue(null);
    try {
      await deleteRating(id);
      setSelectedRecord(null);
      await loadRecords();
      setRestoreFocusAfterRemoval(true);
      onHistoryChange?.();
    } catch (error) {
      console.error('Failed to delete rating:', error);
      setActionIssue('delete');
    } finally { setMutating(false); }
  };

  const handleClearAll = async () => {
    if (!mutating && window.confirm(t.confirmClear)) {
      setMutating(true);
      setActionIssue(null);
      try {
        await clearAllRatings();
        await loadRecords();
        setRestoreFocusAfterRemoval(true);
        onHistoryChange?.();
      } catch (error) {
        console.error('Failed to clear rating history:', error);
        setActionIssue('clear');
      } finally { setMutating(false); }
    }
  };

  return (
    <div className="gallery-container animate-fade-in">
      {/* Header */}
      <div className="gallery-header">
        <div>
          <h2 ref={headingRef} tabIndex={-1} className="title text-gradient" style={{ fontSize: '2.2rem' }}>{t.title}</h2>
          <p className="subtitle">{t.subtitle}</p>
        </div>
        {records.length > 0 && (
          <button onClick={handleClearAll} disabled={mutating || openingId !== null} className="btn gallery-btn-clear-all">
            <Trash size={16} weight="bold" aria-hidden="true" />
            {t.clearAll}
          </button>
        )}
      </div>

      {openingId !== null && <p className="history-action-status" role="status">{language === 'vi' ? 'Đang mở báo cáo…' : 'Opening report…'}</p>}
      {mutating && !selectedRecord && <p className="history-action-status" role="status">{language === 'vi' ? 'Đang cập nhật lịch sử…' : 'Updating history…'}</p>}
      {actionIssue && !selectedRecord && <div>
        <HistoryActionNotice issue={actionIssue} language={language} />
        <button type="button" className="btn-action" onClick={() => { setActionIssue(null); void loadRecords(); }}>{language === 'vi' ? 'Tải lại danh sách' : 'Refresh report list'}</button>
      </div>}

      {/* Filters */}
      {records.length > 0 && (
        <div className="gallery-filters glass-card">
          {/* Gender Toggle */}
          <div className="gallery-filter-group">
            <div className="gallery-filter-toggle">
              {(['all', 'Male', 'Female'] as const).map((val) => (
                <button
                  key={val}
                  className={`gallery-toggle-btn ${genderFilter === val ? 'active' : ''}`}
                  aria-pressed={genderFilter === val}
                  onClick={() => setGenderFilter(val)}
                >
                  {val === 'all' ? t.allGenders : val === 'Male' ? t.male : t.female}
                </button>
              ))}
            </div>
          </div>

          {/* Score Range */}
          <div className="gallery-filter-group">
            <label className="gallery-filter-label">{t.scoreRange}</label>
            <div className="gallery-score-range">
              <input
                type="number"
                min={0} max={10} step={0.5}
                value={scoreMin}
                onChange={(e) => {
                  const v = e.target.valueAsNumber;
                  setScoreMin(Number.isNaN(v) ? 0 : Math.max(0, Math.min(10, v)));
                }}
                className="gallery-score-input"
                aria-label={`${t.scoreRange} min`}
              />
              <span style={{ color: 'var(--text-muted)' }}>—</span>
              <input
                type="number"
                min={0} max={10} step={0.5}
                value={scoreMax}
                onChange={(e) => {
                  const v = e.target.valueAsNumber;
                  setScoreMax(Number.isNaN(v) ? 10 : Math.max(0, Math.min(10, v)));
                }}
                className="gallery-score-input"
                aria-label={`${t.scoreRange} max`}
              />
            </div>
          </div>

          {/* Sort */}
          <div className="gallery-filter-group">
            <label className="gallery-filter-label" htmlFor="history-sort">{t.sortLabel}</label>
            <select
              id="history-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="gallery-select"
            >
              <option value="newest">{t.newest}</option>
              <option value="oldest">{t.oldest}</option>
              <option value="highest">{t.highest}</option>
              <option value="lowest">{t.lowest}</option>
            </select>
          </div>

          {/* Count */}
          <div className="gallery-record-count">
            {t.showing} <strong>{filtered.length}</strong> / {records.length} {t.totalRecords}
          </div>
        </div>
      )}

      {/* Grid */}
      {isLoading ? (
        <div className="gallery-loading" role="status">
          <div className="spinner" aria-hidden="true" />
          <span className="sr-only">{language === 'vi' ? 'Đang tải báo cáo đã lưu' : 'Loading saved reports'}</span>
        </div>
      ) : loadError ? (
        <div className="gallery-empty">
          <p>{t.loadError}</p>
          <button onClick={loadRecords} className="btn btn-secondary mt-4">{t.retry}</button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="gallery-empty">
          <ImagesSquare size={64} weight="thin" style={{ color: 'var(--text-muted)', marginBottom: '1rem' }} aria-hidden="true" />
          <p>{records.length ? (language === 'vi' ? 'Không có báo cáo phù hợp với bộ lọc.' : 'No reports match these filters.') : t.empty}</p>
          {records.length > 0
            ? <button type="button" className="btn btn-secondary mt-4" onClick={() => { setGenderFilter('all'); setScoreMin(0); setScoreMax(10); }}>{language === 'vi' ? 'Đặt lại bộ lọc' : 'Reset filters'}</button>
            : onStartAnalysis && <button type="button" className="btn btn-primary mt-4" onClick={onStartAnalysis}>{language === 'vi' ? 'Đến trang phân tích' : 'Go to analysis'}</button>}
        </div>
      ) : (
        <div className="gallery-grid">
          {filtered.map((record, idx) => (
            <GalleryCard
              key={record.id}
              record={record}
              onClick={() => openRecord(record.id)}
              language={language}
              // Capped so a large history never leaves the grid invisible for seconds.
              animationDelay={Math.min(idx, 10) * 60}
              disabled={openingId !== null || mutating}
            />
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selectedRecord && (
        <DetailModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
          onDelete={handleDelete}
          language={language}
          deleting={mutating}
          deleteFailed={actionIssue === 'delete'}
        />
      )}
    </div>
  );
};
