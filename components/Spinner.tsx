import React from 'react';

interface SpinnerProps {
    language?: 'en' | 'vi';
    stage?: 'mapping' | 'report';
}

export const Spinner: React.FC<SpinnerProps> = ({ language = 'en', stage = 'report' }) => {
    const vi = language === 'vi';
    return (
        <div className="spinner-container processing-state animate-fade-in" role="status" aria-live="polite">
            <div className="processing-reticle" aria-hidden="true"><span /></div>
            <p className="spinner-message">{stage === 'mapping'
                ? (vi ? 'Đang chuẩn bị bản đồ khuôn mặt' : 'Preparing your face maps')
                : (vi ? 'Đang chuẩn bị báo cáo' : 'Preparing your report')}</p>
            <p className="spinner-note">
                {stage === 'mapping'
                    ? (vi ? 'Đang kiểm tra hai ảnh và tìm vị trí mốc ban đầu trên thiết bị. Bạn sẽ kiểm tra từng mốc ở bước tiếp theo.' : 'Checking both photos and finding initial landmarks on your device. You will review each point next.')
                    : (vi ? 'Đang tổng hợp kết quả. Phân tích AI tùy chọn có thể cần thêm thời gian. Hãy giữ trang này mở.' : 'Assembling your results. Optional AI analysis can take a little longer. Keep this page open.')}
            </p>
        </div>
    );
};
