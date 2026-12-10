import React, { useEffect, useRef } from 'react';
import { FOAM_KIND_SPECS } from '../simulation/engine';
import {
  FoamMaterialType,
  QualityInspectionMetrics,
  SampleType,
  SimulationStage,
  VisionMetrics,
} from '../simulation/types';

interface SimulatedVisionCanvasProps {
  activeStage: SimulationStage;
  sampleType: SampleType;
  foamKind: FoamMaterialType;
  vision: VisionMetrics;
  quality: QualityInspectionMetrics;
  dimFailure: boolean;
  visibleDefect: boolean;
}

export const SimulatedVisionCanvas: React.FC<SimulatedVisionCanvasProps> = ({
  activeStage,
  sampleType,
  foamKind,
  vision,
  quality,
  dimFailure,
  visibleDefect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const foamSpec = FOAM_KIND_SPECS[foamKind];

  const isStage1 =
    activeStage === 'IDLE' ||
    activeStage === 'STAGE_1_QUALITY_INSPECTION' ||
    activeStage === 'STAGE_1_REJECT';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#090d12';
    ctx.fillRect(0, 0, w, h);

    // Sensor grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
    ctx.lineWidth = 1;
    for (let x = 32; x < w; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 32; y < h; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const cx = w / 2;
    const cy = h / 2 + 4;

    ctx.save();
    ctx.translate(cx, cy);
    if (dimFailure) {
      ctx.rotate((7.0 * Math.PI) / 180);
    }

    const scale =
      foamKind === 'ACOUSTIC_NVH' ? 1.07 : foamKind === 'EVA_SEAL' ? 0.92 : 1.0;
    ctx.scale(scale, scale);

    const drawContour = () => {
      ctx.beginPath();
      if (sampleType === 'UNKNOWN') {
        ctx.moveTo(-46, -28);
        ctx.lineTo(18, -36);
        ctx.lineTo(44, -8);
        ctx.lineTo(32, 34);
        ctx.lineTo(-24, 38);
        ctx.lineTo(-50, 12);
        ctx.closePath();
      } else {
        const s = sampleType === 'RH' ? -1 : 1;
        ctx.moveTo(-68, -34 * s);
        ctx.lineTo(58, -40 * s);
        ctx.quadraticCurveTo(76, -26 * s, 72, 6 * s);
        ctx.lineTo(56, 38 * s);
        ctx.lineTo(14, 38 * s);
        ctx.lineTo(4, 18 * s);
        ctx.lineTo(-28, 22 * s);
        ctx.lineTo(-38, 40 * s);
        ctx.lineTo(-68, 30 * s);
        ctx.closePath();
      }
    };

    const illuminated = isStage1 ? quality.cam1LedOn : vision.ledIlluminated;

    drawContour();
    if (foamKind === 'ACOUSTIC_NVH') {
      ctx.fillStyle = illuminated
        ? 'rgba(96, 132, 178, 0.38)'
        : 'rgba(71, 98, 134, 0.24)';
    } else if (foamKind === 'EVA_SEAL') {
      ctx.fillStyle = illuminated
        ? 'rgba(194, 198, 206, 0.38)'
        : 'rgba(148, 154, 164, 0.24)';
    } else {
      ctx.fillStyle = illuminated
        ? 'rgba(148, 163, 184, 0.36)'
        : 'rgba(100, 116, 139, 0.22)';
    }
    ctx.fill();

    // Contour outline: red if Stage 1 quality fails, amber if uncertain, green otherwise
    if (quality.qualityDecision === 'NOT_OK' || dimFailure || visibleDefect) {
      ctx.strokeStyle = isStage1 || quality.qualityDecision === 'NOT_OK' ? '#ef4444' : '#10b981';
    } else if (sampleType === 'UNKNOWN' || vision.confidenceScore < vision.confidenceThreshold) {
      ctx.strokeStyle = isStage1 ? '#10b981' : '#f59e0b';
    } else {
      ctx.strokeStyle = '#10b981';
    }
    ctx.lineWidth = 2;
    ctx.stroke();

    // Visible Quality Defect markers (surface void / tear spots detected by Camera 1)
    if (visibleDefect) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.78)';
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.2;

      ctx.beginPath();
      ctx.arc(20, -8, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.rect(-24, 4, 22, 8);
      ctx.fill();
      ctx.stroke();
    }

    // ROI Bounding Box
    ctx.strokeStyle = isStage1 ? '#38bdf8' : '#a78bfa';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    if (sampleType === 'UNKNOWN') {
      ctx.strokeRect(-54, -40, 102, 82);
    } else {
      ctx.strokeRect(-74, -44, 152, 88);
    }
    ctx.setLineDash([]);

    // Centroid crosshair
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.moveTo(0, -7);
    ctx.moveTo(0, 7);
    ctx.stroke();

    ctx.restore();

    // Top-left simulated OpenCV / YOLO overlay telemetry
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10px "IBM Plex Mono", monospace';
    if (isStage1) {
      const qualTag =
        quality.qualityDecision === 'PENDING'
          ? dimFailure || visibleDefect
            ? 'FAULT'
            : 'OK'
          : quality.qualityDecision;
      ctx.fillText(
        `CAM1 OPENCV ROI: ${qualTag} · ${foamSpec.shortLabel}`,
        8,
        15
      );
      ctx.fillStyle = '#64748b';
      ctx.fillText(
        `LEN ${quality.lengthMm.toFixed(1)}  WID ${quality.widthMm.toFixed(1)}  DEFECTS ${visibleDefect ? 2 : 0}`,
        8,
        h - 8
      );
    } else {
      ctx.fillText(
        `CAM2 YOLO: ${vision.detectedClass} (${vision.confidenceScore}%) · ${foamSpec.shortLabel}`,
        8,
        15
      );
      ctx.fillStyle = '#64748b';
      ctx.fillText(
        `AREA ${vision.contourAreaPx}px  AR ${vision.aspectRatio.toFixed(2)}  THETA ${vision.orientationDeg.toFixed(1)}deg`,
        8,
        h - 8
      );
    }
  }, [
    activeStage,
    isStage1,
    sampleType,
    foamKind,
    foamSpec.shortLabel,
    vision,
    quality,
    dimFailure,
    visibleDefect,
  ]);

  const frameLocked = isStage1 ? quality.cam1Captured : vision.frameCaptured;

  return (
    <div className="border border-slate-700/80 rounded bg-[#090d12] overflow-hidden">
      <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-800 bg-[#10161f] text-[11px] text-slate-300">
        <span className="font-medium">
          {isStage1
            ? 'Cam 1: OpenCV Quality Feed'
            : 'Cam 2: YOLO LH/RH Classify Feed'}
        </span>
        <span className="font-mono-tabular text-slate-400">
          {frameLocked ? 'FRAME LOCKED' : 'LIVE PREVIEW'}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={300}
        height={138}
        className="w-full h-[138px] block"
      />
    </div>
  );
};
