import React, { useState } from 'react';
import { Download, Trash2, X } from 'lucide-react';
import {
  CONFIDENCE_THRESHOLD,
  FOAM_KIND_SPECS,
  getStageIndex,
} from '../simulation/engine';
import {
  FoamMaterialType,
  InspectionLogEntry,
  SimulationConfig,
  SimulationState,
} from '../simulation/types';
import { SimulatedVisionCanvas } from './SimulatedVisionCanvas';

const FOAM_SHORT_CODES: Record<FoamMaterialType, string> = {
  PU_BOLSTER: 'PU',
  ACOUSTIC_NVH: 'NVH',
  EVA_SEAL: 'EVA',
};

interface InspectionDrawerProps {
  open: boolean;
  onClose: () => void;
  simState: SimulationState;
  config: SimulationConfig;
  onClearHistory: () => void;
}

function downloadInspectionCsv(history: InspectionLogEntry[]) {
  if (history.length === 0) return;
  const headers = [
    'ID',
    'Timestamp',
    'FoamKind',
    'InputPart',
    'QualityStatus',
    'DimAlign',
    'VisibleDefects',
    'ClassifiedAs',
    'ConfidencePct',
    'OperatorVerified',
    'Lane',
    'FinalResult',
    'Notes',
  ];
  const rows = history.map((r) => [
    r.id,
    r.timestamp,
    FOAM_KIND_SPECS[r.foamKind].label,
    r.sampleType,
    r.qualityStatus,
    r.dimAlignStatus,
    r.defectStatus,
    r.classifiedAs,
    String(r.confidence),
    r.operatorVerified ? 'YES' : 'NO',
    r.lane,
    r.finalResult,
    `"${r.notes.replace(/"/g, '""')}"`,
  ]);
  const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `foam_inspection_report_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const InspectionDrawer: React.FC<InspectionDrawerProps> = ({
  open,
  onClose,
  simState,
  config,
  onClearHistory,
}) => {
  const [tab, setTab] = useState<'TELEMETRY' | 'HISTORY'>('TELEMETRY');
  const [logFilter, setLogFilter] = useState<'ALL' | 'REJECTED'>('ALL');

  if (!open) return null;

  const activeStageNum = getStageIndex(simState.activeStage);
  const passCount = simState.history.filter((h) => h.finalResult === 'PASS').length;
  const failCount = simState.history.filter((h) => h.finalResult === 'FAIL').length;
  const holdCount = simState.history.filter(
    (h) => h.finalResult === 'ON_HOLD'
  ).length;
  const totalCount = simState.history.length;
  const passRate = totalCount > 0 ? Math.round((passCount / totalCount) * 100) : 0;

  const activeFoamKind = simState.component?.foamKind ?? config.foamKind;
  const filteredHistory =
    logFilter === 'REJECTED'
      ? simState.history.filter((h) => h.finalResult === 'FAIL')
      : simState.history;

  return (
    <aside
      aria-label="Industrial Monitoring and Inspection History"
      className="w-[420px] max-w-[100vw] shrink-0 h-full flex flex-col border-l border-slate-800 bg-[#10161f] overflow-hidden z-20"
    >
      {/* Header + Tabs */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 bg-[#141c27]">
        <div className="flex items-center gap-1 bg-[#0c1118] p-0.5 rounded border border-slate-800">
          <button
            type="button"
            onClick={() => setTab('TELEMETRY')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              tab === 'TELEMETRY'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Monitoring
          </button>
          <button
            type="button"
            onClick={() => setTab('HISTORY')}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap font-mono-tabular ${
              tab === 'HISTORY'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Inspection Log ({totalCount})
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close monitoring panel"
          className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto industrial-scroll p-3 space-y-3">
        {tab === 'TELEMETRY' ? (
          <>
            <p className="text-[11px] text-slate-400 leading-snug">
              Simulated vision &amp; sensor telemetry (no physical PLC or live
              hardware connected).
            </p>

            {/* Production Statistics Bar */}
            <div className="grid grid-cols-4 gap-1.5 text-center font-mono-tabular">
              <div className="px-2 py-1.5 rounded border border-slate-800 bg-[#121923]">
                <div className="text-[10px] text-slate-400">TOTAL</div>
                <div className="text-xs font-semibold text-slate-100">{totalCount}</div>
              </div>
              <div className="px-2 py-1.5 rounded border border-slate-800 bg-[#121923]">
                <div className="text-[10px] text-emerald-400">PASS</div>
                <div className="text-xs font-semibold text-emerald-300">{passCount}</div>
              </div>
              <div className="px-2 py-1.5 rounded border border-slate-800 bg-[#121923]">
                <div className="text-[10px] text-red-400">FAIL</div>
                <div className="text-xs font-semibold text-red-300">{failCount}</div>
              </div>
              <div className="px-2 py-1.5 rounded border border-slate-800 bg-[#121923]">
                <div className="text-[10px] text-amber-400">YIELD</div>
                <div className="text-xs font-semibold text-amber-300">{passRate}%</div>
              </div>
            </div>

            <SimulatedVisionCanvas
              activeStage={simState.activeStage}
              sampleType={
                simState.component?.sampleType ?? config.sampleType
              }
              foamKind={activeFoamKind}
              vision={simState.vision}
              quality={simState.quality}
              dimFailure={config.simulateDimFailure}
              visibleDefect={config.simulateVisibleDefect}
            />

            {/* Stage 1 Readout: Quality Inspection */}
            <section
              className={`p-2.5 rounded border transition-colors ${
                activeStageNum === 1
                  ? 'border-amber-500/70 bg-[#17202d]'
                  : 'border-slate-800 bg-[#121923]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>1. Quality Inspection (Cam 1)</span>
                <span
                  className={`font-mono-tabular ${
                    simState.quality.qualityDecision === 'OK'
                      ? 'text-emerald-400'
                      : simState.quality.qualityDecision === 'NOT_OK'
                      ? 'text-red-400'
                      : 'text-slate-400'
                  }`}
                >
                  {simState.quality.qualityDecision}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono-tabular">
                <div>Foam: {FOAM_KIND_SPECS[activeFoamKind].shortLabel}</div>
                <div>
                  Prox: {simState.quality.proximityTriggered ? 'TRIGGERED' : 'IDLE'}
                </div>
                <div>Len: {simState.quality.lengthMm.toFixed(1)} mm</div>
                <div>Wid: {simState.quality.widthMm.toFixed(1)} mm</div>
                <div>
                  Align/Dim:{' '}
                  <span
                    className={
                      simState.quality.dimensionalPass === null
                        ? 'text-slate-400'
                        : simState.quality.dimensionalPass
                        ? 'text-emerald-400'
                        : 'text-red-400'
                    }
                  >
                    {simState.quality.dimensionalPass === null
                      ? 'PENDING'
                      : simState.quality.dimensionalPass
                      ? 'PASS'
                      : 'FAIL'}
                  </span>
                </div>
                <div>
                  Defects:{' '}
                  <span
                    className={
                      simState.quality.visibleDefectPass === null
                        ? 'text-slate-400'
                        : simState.quality.visibleDefectPass
                        ? 'text-emerald-400'
                        : 'text-red-400'
                    }
                  >
                    {simState.quality.visibleDefectPass === null
                      ? 'PENDING'
                      : simState.quality.visibleDefectPass
                      ? 'NONE'
                      : `${simState.quality.defectCount} FOUND`}
                  </span>
                </div>
                <div className="col-span-2">
                  Step:{' '}
                  {simState.quality.subStep === 'NONE'
                    ? 'STANDBY'
                    : simState.quality.subStep}
                </div>
              </div>
            </section>

            {/* Stage 2 Readout: LH / RH Classification (YOLO) */}
            <section
              className={`p-2.5 rounded border transition-colors ${
                activeStageNum === 2
                  ? 'border-amber-500/70 bg-[#17202d]'
                  : 'border-slate-800 bg-[#121923]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>2. LH/RH Classification (Cam 2)</span>
                <span className="font-mono-tabular text-sky-400">
                  {simState.vision.detectedClass} · {simState.vision.confidenceScore}%
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono-tabular">
                <div>Model: YOLO LH/RH</div>
                <div>Threshold: {CONFIDENCE_THRESHOLD}%</div>
                <div>Cam 2 LED: {simState.vision.ledIlluminated ? 'ON' : 'OFF'}</div>
                <div>
                  Verified:{' '}
                  {simState.vision.operatorVerified
                    ? `OP (${simState.vision.verifiedLabel})`
                    : simState.vision.confidenceScore < CONFIDENCE_THRESHOLD ||
                      simState.vision.detectedClass === 'UNKNOWN'
                    ? 'HOLD REQ'
                    : 'AUTO'}
                </div>
                <div className="col-span-2">
                  Step:{' '}
                  {simState.vision.subStep === 'NONE'
                    ? 'STANDBY'
                    : simState.vision.subStep}
                </div>
              </div>
            </section>

            {/* Stage 3 Readout: Mechanical Sorting */}
            <section
              className={`p-2.5 rounded border transition-colors ${
                activeStageNum === 3
                  ? 'border-amber-500/70 bg-[#17202d]'
                  : 'border-slate-800 bg-[#121923]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>3. Mechanical Sorting (MCU)</span>
                <span className="font-mono-tabular text-amber-400">
                  {simState.sorting.assignedLane}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono-tabular">
                <div>MCU State: {simState.sorting.mcuState}</div>
                <div>
                  Servo: {simState.sorting.currentServoAngleDeg.toFixed(1)} deg
                </div>
                <div className="col-span-2">
                  Step:{' '}
                  {simState.sorting.subStep === 'NONE'
                    ? 'STANDBY'
                    : simState.sorting.subStep}
                </div>
              </div>
            </section>

            {/* Stage 4 Readout: Final Decision & Monitoring */}
            <section
              className={`p-2.5 rounded border transition-colors ${
                activeStageNum === 4
                  ? 'border-amber-500/70 bg-[#17202d]'
                  : 'border-slate-800 bg-[#121923]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span>4. Final Decision &amp; Monitoring</span>
                <span
                  className={`font-mono-tabular font-semibold ${
                    simState.decision.outcome === 'PASS'
                      ? 'text-emerald-400'
                      : simState.decision.outcome === 'FAIL'
                      ? 'text-red-400'
                      : simState.decision.outcome === 'ON_HOLD'
                      ? 'text-amber-400'
                      : 'text-slate-400'
                  }`}
                >
                  {simState.decision.outcome}
                </span>
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-slate-400 font-mono-tabular">
                <div className="col-span-2 truncate">
                  Dest: {simState.decision.destinationLabel}
                </div>
                <div className="col-span-2">
                  Step:{' '}
                  {simState.decision.subStep === 'NONE'
                    ? 'PENDING'
                    : simState.decision.subStep}
                </div>
              </div>
            </section>
          </>
        ) : (
          <div className="space-y-2.5">
            {/* Production Statistics & Export Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2.5 text-slate-300">
                <span>Pass: <strong className="text-emerald-400">{passCount}</strong></span>
                <span>Fail: <strong className="text-red-400">{failCount}</strong></span>
                <span>Hold: <strong className="text-amber-400">{holdCount}</strong></span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => downloadInspectionCsv(simState.history)}
                  disabled={totalCount === 0}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-sky-500/15 border border-sky-500/40 text-sky-300 hover:bg-sky-500/25 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <Download className="w-3 h-3" />
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={onClearHistory}
                  disabled={totalCount === 0}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              </div>
            </div>

            {/* Filter: All Records vs Rejected Component Records */}
            <div className="flex items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => setLogFilter('ALL')}
                className={`px-2 py-1 rounded border transition-colors ${
                  logFilter === 'ALL'
                    ? 'bg-slate-700 border-slate-600 text-white font-medium'
                    : 'bg-[#121923] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                All Records ({totalCount})
              </button>
              <button
                type="button"
                onClick={() => setLogFilter('REJECTED')}
                className={`px-2 py-1 rounded border transition-colors ${
                  logFilter === 'REJECTED'
                    ? 'bg-red-500/20 border-red-500/60 text-red-200 font-medium'
                    : 'bg-[#121923] border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Rejected Records ({failCount})
              </button>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded">
                {totalCount === 0
                  ? 'No components processed yet. Press Start to run a cycle.'
                  : 'No rejected components recorded.'}
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-800 rounded">
                <table className="w-full text-left text-[11px] font-mono-tabular border-collapse">
                  <thead className="bg-[#151e2b] text-slate-400 border-b border-slate-800">
                    <tr>
                      <th className="py-1.5 px-1.5 font-medium whitespace-nowrap">ID</th>
                      <th className="py-1.5 px-1.5 font-medium whitespace-nowrap">Foam</th>
                      <th className="py-1.5 px-1.5 font-medium whitespace-nowrap">Qual</th>
                      <th className="py-1.5 px-1.5 font-medium whitespace-nowrap">Class</th>
                      <th className="py-1.5 px-1.5 font-medium whitespace-nowrap">Conf</th>
                      <th className="py-1.5 px-1.5 font-medium whitespace-nowrap">Lane</th>
                      <th className="py-1.5 px-1.5 font-medium whitespace-nowrap">Result</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {filteredHistory.map((row) => (
                      <tr
                        key={`${row.id}-${row.timestamp}`}
                        title={row.notes}
                        className="hover:bg-slate-800/40"
                      >
                        <td className="py-1.5 px-1.5 text-slate-200 whitespace-nowrap">{row.id}</td>
                        <td
                          className="py-1.5 px-1.5 text-slate-300 whitespace-nowrap"
                          title={FOAM_KIND_SPECS[row.foamKind].label}
                        >
                          {FOAM_SHORT_CODES[row.foamKind]}
                        </td>
                        <td
                          className={`py-1.5 px-1.5 whitespace-nowrap ${
                            row.qualityStatus === 'OK'
                              ? 'text-emerald-400'
                              : 'text-red-400'
                          }`}
                        >
                          {row.qualityStatus}
                        </td>
                        <td className="py-1.5 px-1.5 text-slate-300 whitespace-nowrap">
                          {row.classifiedAs}
                          {row.operatorVerified ? '*' : ''}
                        </td>
                        <td className="py-1.5 px-1.5 text-slate-300 whitespace-nowrap">
                          {row.confidence}%
                        </td>
                        <td className="py-1.5 px-1.5 text-slate-300 whitespace-nowrap">{row.lane}</td>
                        <td
                          className={`py-1.5 px-1.5 font-semibold whitespace-nowrap ${
                            row.finalResult === 'PASS'
                              ? 'text-emerald-400'
                              : row.finalResult === 'FAIL'
                              ? 'text-red-400'
                              : 'text-amber-400'
                          }`}
                        >
                          {row.finalResult}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
