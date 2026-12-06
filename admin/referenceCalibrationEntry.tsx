import React from 'react';
import ReactDOM from 'react-dom/client';
import { ReferenceCalibration } from './ReferenceCalibration';

const rootElement = document.getElementById('reference-calibration-root');
if (!rootElement) throw new Error('Could not find the reference calibration root element.');

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ReferenceCalibration />
  </React.StrictMode>,
);
