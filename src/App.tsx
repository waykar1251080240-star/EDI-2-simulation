import React, { useCallback, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Crosshair,
  Pause,
  Play,
  RotateCcw,
  Tag,
} from 'lucide-react';
import { InspectionDrawer } from './components/InspectionDrawer';
import { IndustrialCellViewport } from './scene/IndustrialCellViewport';
import {
  CONFIDENCE_THRESHOLD,
  confirmManualVerification,
  createInitialSimulationState,
  FOAM_KIND_SPECS,
  getStageIndex,
  startNewCycle,
  stepSimulation,
} from './simulation/engine';
import {
  CameraPreset,
  FoamMaterialType,
  SampleType,
  SimulationConfig,
  SimulationState,
} from './simulation/types';

const STAGES = [
  { num: 1, label: '1. Quality' },
  { num: 2, label: '2. Classify' },
  { num: 3, label: '3. Sorting' },
  { num: 4, label: '4. Decision' },
];

const CAMERA_PRESET_BUTTONS: { id: CameraPreset; label: string }[] = [
  { id: 'OVERVIEW', label: 'Overview' },
  { id: 'STAGE_1', label: 'Stage 1' },
  { id: 'STAGE_2', label: 'Stage 2' },
  { id: 'STAGE_3', label: 'Stage 3' },
  { id: 'STAGE_4', label: 'Stage 4' },
];

interface ProcessStepItem {
  id: string;
  label: string;
  state: 'done' | 'active' | 'pending';
}

function getActiveProcessSteps(simState: SimulationState): ProcessStepItem[] {
  const { activeStage, quality, vision, sorting, decision, status } = simState;
  const makeList = (
    defs: { id: string; label: string }[],
    currentId: string
  ): ProcessStepItem[] => {
    const idx = defs.findIndex((d) => d.id === currentId);
    return defs.map((d, i) => ({
      ...d,
      state:
        status === 'COMPLETED' || (idx !== -1 && i < idx)
          ? 'done'
          : i === idx
          ? 'active'
          : 'pending',
    }));
  };

  if (
    activeStage === 'STAGE_1_QUALITY_INSPECTION' ||
    activeStage === 'STAGE_1_REJECT'
  ) {
    const defs = [
      { id: 'ARRIVAL_PROXIMITY', label: 'Prox. Trigger' },
      { id: 'CAMERA_1_LED', label: 'Cam 1 + LED' },
      { id: 'OPENCV_ROI_INFERENCE', label: 'OpenCV ROI' },
      {
        id: activeStage === 'STAGE_1_REJECT' ? 'REJECT_DIVERT' : 'QUALITY_DECISION',
        label: activeStage === 'STAGE_1_REJECT' ? 'Reject -> Bin' : 'OK / NOT OK',
      },
    ];
    return makeList(defs, quality.subStep);
  }

  if (
    activeStage === 'STAGE_2_CLASSIFICATION' ||
    activeStage === 'STAGE_2_MANUAL_HOLD'
  ) {
    const tailDef =
      activeStage === 'STAGE_2_MANUAL_HOLD' && !simState.manualReturnPending
        ? { id: 'MANUAL_HOLD', label: 'Operator Confirm' }
        : { id: 'STORE_LABEL', label: 'Store Label' };
    const defs = [
      { id: 'CAMERA_2_CAPTURE', label: 'Cam 2 Capture' },
      { id: 'YOLO_CLASSIFY', label: 'YOLO LH/RH' },
      { id: 'VERIFY_CONFIDENCE', label: 'Verify Conf.' },
      tailDef,
    ];
    return makeList(defs, vision.subStep);
  }

  if (activeStage === 'STAGE_3_SORTING') {
    return makeList(
      [
        { id: 'MCU_COMMAND', label: 'Microcontroller' },
        { id: 'SERVO_DIVERT', label: `${sorting.assignedLane} Servo Diverter` },
        { id: 'LANE_COLLECTION', label: `${sorting.assignedLane} Collection Lane` },
      ],
      sorting.subStep
    );
  }

  if (activeStage === 'STAGE_4_DECISION') {
    return makeList(
      [
        { id: 'COLLECT_STATUS', label: 'Collect Status' },
        { id: 'DECISION_LOGIC', label: 'Decision Logic' },
        { id: 'UPDATE_RECORD', label: 'Update Record' },
        { id: 'MONITORING_DASHBOARD', label: 'Monitoring' },
      ],
      decision.subStep
    );
  }

  return [];
}

const INITIAL_CONFIG: SimulationConfig = {
  sampleType: 'LH',
  foamKind: 'PU_BOLSTER',
  confidence: 92,
  simulateDimFailure: false,
  simulateVisibleDefect: false,
  speedMultiplier: 1,
};

export default function App() {
  const [config, setConfig] = useState<SimulationConfig>(INITIAL_CONFIG);
  const configRef = useRef<SimulationConfig>(INITIAL_CONFIG);
  configRef.current = config;

  const [simState, setSimState] = useState<SimulationState>(() =>
    createInitialSimulationState(INITIAL_CONFIG)
  );
  const simStateRef = useRef<SimulationState>(simState);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('OVERVIEW');
  const [presetVersion, setPresetVersion] = useState(0);
  const [followFoam, setFollowFoam] = useState(true);
  const [followTriggerVersion, setFollowTriggerVersion] = useState(0);
  const [showLabels, setShowLabels] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [controlsCollapsed, setControlsCollapsed] = useState(false);

  const lastUiSyncRef = useRef(0);

  const commitState = useCallback((next: SimulationState) => {
    simStateRef.current = next;
    setSimState(next);
  }, []);

  const handleTick = useCallback((dt: number) => {
    const prev = simStateRef.current;
    if (prev.status !== 'RUNNING') return;

    const next = stepSimulation(prev, configRef.current, dt);
    simStateRef.current = next;

    const now = performance.now();
    const discreteChanged =
      next.activeStage !== prev.activeStage ||
      next.status !== prev.status ||
      next.quality.subStep !== prev.quality.subStep ||
      next.vision.subStep !== prev.vision.subStep ||
      next.sorting.subStep !== prev.sorting.subStep ||
      next.decision.subStep !== prev.decision.subStep ||
      next.quality.cam1LedOn !== prev.quality.cam1LedOn ||
      next.quality.cam1Captured !== prev.quality.cam1Captured ||
      next.vision.ledIlluminated !== prev.vision.ledIlluminated;

    if (discreteChanged || now - lastUiSyncRef.current > 85) {
      lastUiSyncRef.current = now;
      setSimState(next);
    }
  }, []);

  const handleStart = () => {
    const current = simStateRef.current;
    if (current.status === 'PAUSED') {
      commitState({
        ...current,
        status: 'RUNNING',
        statusMessage: `Resumed cycle for ${current.component?.id ?? 'component'}.`,
      });
      return;
    }
    setFollowFoam(true);
    setFollowTriggerVersion((v) => v + 1);
    const next = startNewCycle(current, configRef.current);
    commitState(next);
  };

  const handlePause = () => {
    const current = simStateRef.current;
    if (current.status === 'RUNNING') {
      commitState({
        ...current,
        status: 'PAUSED',
        statusMessage: 'Simulation paused by operator.',
      });
    }
  };

  const handleReset = () => {
    const current = simStateRef.current;
    const resetState = createInitialSimulationState(
      configRef.current,
      current.history,
      current.cycleCount
    );
    commitState(resetState);
  };

  const handleOperatorConfirm = (choice: 'LH' | 'RH' | 'HOLD') => {
    const next = confirmManualVerification(
      simStateRef.current,
      configRef.current,
      choice
    );
    commitState(next);
  };

  const handleClearHistory = () => {
    const current = simStateRef.current;
    commitState({
      ...current,
      history: [],
    });
  };

  const selectPreset = (preset: CameraPreset) => {
    setFollowFoam(false);
    setCameraPreset(preset);
    setPresetVersion((v) => v + 1);
  };

  const toggleFollowFoam = () => {
    setFollowFoam((prev) => {
      const next = !prev;
      if (next) {
        setFollowTriggerVersion((v) => v + 1);
      }
      return next;
    });
  };

  const activeStageNum = getStageIndex(simState.activeStage);
  const isHoldBranch =
    simState.activeStage === 'STAGE_2_MANUAL_HOLD' ||
    simState.activeStage === 'STAGE_1_REJECT';
  const activeProcessSteps = getActiveProcessSteps(simState);

  return (
    <div
      data-sim-status={simState.status}
      data-active-stage={simState.activeStage}
      data-history-count={simState.history.length}
      className="flex flex-col w-screen h-screen overflow-hidden bg-[#0e1319] text-slate-100"
    >
      {/* Top Engineering Header */}
      <header className="shrink-0 z-30 flex items-center justify-between gap-4 px-4 py-2 bg-[#0e1319] border-b border-slate-800">
        <div className="flex items-center gap-4 min-w-0">
          <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap truncate">
            Automotive Foam Sorting &amp; Inspection Cell
          </h1>
        </div>

        {/* Stage Highlight Stepper */}
        <nav
          aria-label="Simulation Stages"
          className="hidden lg:flex items-center gap-1 bg-[#141b25] p-1 rounded border border-slate-800"
        >
          {STAGES.map((st) => {
            const isActive = activeStageNum === st.num;
            return (
              <button
                key={st.num}
                type="button"
                onClick={() =>
                  selectPreset(`STAGE_${st.num}` as CameraPreset)
                }
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  isActive
                    ? isHoldBranch && (st.num === 1 || st.num === 2)
                      ? 'bg-red-500/20 text-red-200 border border-red-500/70'
                      : 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {st.label}
              </button>
            );
          })}
        </nav>

        {/* Camera & Utility Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-0.5 bg-[#141b25] p-0.5 rounded border border-slate-800">
            {CAMERA_PRESET_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => selectPreset(btn.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  !followFoam && cameraPreset === btn.id
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleFollowFoam}
            aria-pressed={followFoam}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
              followFoam
                ? 'bg-sky-500/20 border-sky-400/70 text-sky-200'
                : 'bg-[#141b25] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Follow Foam
          </button>

          <button
            type="button"
            onClick={() => setShowLabels((s) => !s)}
            aria-pressed={showLabels}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
              showLabels
                ? 'bg-slate-800 border-slate-600 text-slate-100'
                : 'bg-[#141b25] border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            Labels
          </button>

          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-pressed={drawerOpen}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors whitespace-nowrap font-mono-tabular ${
              drawerOpen
                ? 'bg-amber-500/15 border-amber-500/60 text-amber-200'
                : 'bg-[#141b25] border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            Monitoring ({simState.history.length})
          </button>
        </div>
      </header>

      {/* Main Split Workspace: 3D Cell Viewport + Docked Monitoring Panel */}
      <div className="flex flex-1 min-h-0 w-full overflow-hidden">
        <main className="relative flex-1 min-w-0 h-full overflow-clip">
          <IndustrialCellViewport
            simState={simState}
            cameraPreset={cameraPreset}
            presetVersion={presetVersion}
            followFoam={followFoam}
            followTriggerVersion={followTriggerVersion}
            showLabels={showLabels}
            onTick={handleTick}
            onFollowFoamChange={setFollowFoam}
          />

          {/* Real-time Status Readout Strip + Active Sub-Process Stepper */}
          <div className="absolute top-3 left-3 z-20 max-w-[calc(100%-1.5rem)] flex flex-col items-start gap-1.5 pointer-events-none">
            <div className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5 rounded border border-slate-700/80 bg-[#10161f]/92 text-xs">
              <span className="font-mono-tabular font-semibold text-amber-400">
                {simState.status === 'AWAITING_OPERATOR'
                  ? 'MANUAL VERIFY'
                  : simState.status}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                |
              </span>
              <span
                data-testid="status-message"
                className="text-slate-200 leading-snug"
              >
                {simState.statusMessage}
              </span>
              {simState.decision.outcome !== 'PENDING' && (
                <>
                  <span className="text-slate-600" aria-hidden="true">
                    |
                  </span>
                  <span
                    className={`font-mono-tabular font-semibold ${
                      simState.decision.outcome === 'PASS'
                        ? 'text-emerald-400'
                        : simState.decision.outcome === 'FAIL'
                        ? 'text-red-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {simState.decision.outcome}
                  </span>
                </>
              )}
            </div>

            {activeProcessSteps.length > 0 && (
              <div
                data-testid="process-stepper"
                className="inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded border border-slate-700/80 bg-[#0d121a]/92 text-[11px]"
              >
                {activeProcessSteps.map((step, i) => (
                  <React.Fragment key={step.id}>
                    <span
                      className={`px-1.5 py-0.5 rounded font-medium whitespace-nowrap ${
                        step.state === 'active'
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : step.state === 'done'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                          : 'text-slate-400'
                      }`}
                    >
                      {step.label}
                    </span>
                    {i < activeProcessSteps.length - 1 && (
                      <span className="text-slate-600" aria-hidden="true">
                        &rarr;
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          {/* Stage 2 Interactive Operator Verification Prompt ("Operator Confirms Type?") */}
          {simState.status === 'AWAITING_OPERATOR' && simState.component && (
            <div
              role="region"
              aria-label="Operator Manual Verification"
              data-testid="operator-verify-card"
              className="absolute top-24 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,440px)] p-3.5 rounded-lg border border-amber-500/80 bg-[#10161f]/95 shadow-2xl"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-amber-200">
                    Stage 2 · Manual Verification Required ({simState.component.id})
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-300 leading-snug">
                    {simState.vision.detectedClass === 'UNKNOWN'
                      ? 'YOLO prediction uncertain (UNKNOWN geometry detected).'
                      : `YOLO prediction uncertain (${simState.vision.detectedClass}, ${simState.vision.confidenceScore}% < ${CONFIDENCE_THRESHOLD}%).`}{' '}
                    Confirm component type to proceed to Stage 3 sorting, or keep on hold.
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOperatorConfirm('LH')}
                      className="px-2.5 py-1.5 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors"
                    >
                      Verify LH
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOperatorConfirm('RH')}
                      className="px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors"
                    >
                      Verify RH
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOperatorConfirm('HOLD')}
                      className="px-2.5 py-1.5 rounded border border-slate-600 bg-[#18212d] hover:bg-slate-800 text-slate-200 text-xs font-medium transition-colors"
                    >
                      Keep on Hold
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Unified Collapsible Bottom Control Dock */}
          <div
            className={`absolute bottom-0 left-1/2 -translate-x-1/2 z-20 w-[calc(100%-1.5rem)] max-w-[960px] flex flex-col items-center pointer-events-none transition-transform duration-200 ${
              controlsCollapsed ? 'translate-y-[calc(100%-28px)]' : 'translate-y-0'
            }`}
          >
            <button
              type="button"
              onClick={() => setControlsCollapsed((c) => !c)}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-0.5 rounded-t border border-b-0 border-slate-700/90 bg-[#10161f]/95 text-[11px] font-medium text-slate-300 hover:text-white"
            >
              {controlsCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Show Controls
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Hide Controls
                </>
              )}
            </button>

            <div className="pointer-events-auto w-full mb-2 px-2.5 py-2 rounded-lg border border-slate-700/90 bg-[#10161f]/95 shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                {/* Playback Controls */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={handleStart}
                    disabled={
                      simState.status === 'RUNNING' ||
                      simState.status === 'AWAITING_OPERATOR'
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:pointer-events-none text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {simState.status === 'PAUSED' ? 'Resume' : 'Start'}
                  </button>
                  <button
                    type="button"
                    onClick={handlePause}
                    disabled={simState.status !== 'RUNNING'}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-slate-700 bg-[#18212d] hover:bg-slate-800 disabled:opacity-45 disabled:pointer-events-none text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Pause
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded border border-slate-700 bg-[#18212d] hover:bg-slate-800 text-slate-100 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                </div>

                {/* Foam Material Kind Selector */}
                <div className="flex items-center gap-1 shrink-0">
                  <label
                    htmlFor="foam-kind-select"
                    className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
                  >
                    Foam
                  </label>
                  <select
                    id="foam-kind-select"
                    aria-label="Foam Kind"
                    value={config.foamKind}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        foamKind: e.target.value as FoamMaterialType,
                      }))
                    }
                    className="max-w-[140px] px-1.5 py-1 text-xs font-medium rounded border border-slate-700 bg-[#0b1016] text-slate-100 focus:outline-none focus:border-sky-500"
                  >
                    {(Object.keys(FOAM_KIND_SPECS) as FoamMaterialType[]).map(
                      (kind) => (
                        <option key={kind} value={kind}>
                          {FOAM_KIND_SPECS[kind].label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                {/* Sample Component Selector */}
                <div className="flex items-center gap-1 shrink-0">
                  <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap">
                    Part
                  </span>
                  <div
                    role="group"
                    aria-label="Sample Component Type"
                    className="flex items-center gap-0.5 bg-[#0b1016] p-0.5 rounded border border-slate-800"
                  >
                    {(['LH', 'RH', 'UNKNOWN'] as SampleType[]).map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() =>
                          setConfig((c) => ({ ...c, sampleType: type }))
                        }
                        className={`px-1.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                          config.sampleType === type
                            ? 'bg-sky-500 text-slate-950 font-semibold'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {type}
                      </button>
                    ))}
                  </div>
                </div>

                {/* YOLO Classification Confidence Slider */}
                <div className="flex items-center gap-1 shrink-0">
                  <label
                    htmlFor="confidence-slider"
                    className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
                  >
                    Conf.
                  </label>
                  <input
                    id="confidence-slider"
                    type="range"
                    min={40}
                    max={99}
                    value={config.confidence}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        confidence: Number(e.target.value),
                      }))
                    }
                    className="industrial-slider w-14"
                  />
                  <span
                    className={`font-mono-tabular text-xs font-semibold w-8 text-right ${
                      config.confidence < CONFIDENCE_THRESHOLD
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                    }`}
                  >
                    {config.confidence}%
                  </span>
                </div>

                {/* Stage 1 Quality Fault Toggles + Speed */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-pressed={config.simulateDimFailure}
                    onClick={() =>
                      setConfig((c) => ({
                        ...c,
                        simulateDimFailure: !c.simulateDimFailure,
                      }))
                    }
                    className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                      config.simulateDimFailure
                        ? 'bg-red-500/20 border-red-500 text-red-200'
                        : 'bg-[#161e29] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    Dim. Fail
                  </button>

                  <button
                    type="button"
                    aria-pressed={config.simulateVisibleDefect}
                    onClick={() =>
                      setConfig((c) => ({
                        ...c,
                        simulateVisibleDefect: !c.simulateVisibleDefect,
                      }))
                    }
                    className={`px-2 py-1.5 text-[11px] font-medium rounded border transition-colors whitespace-nowrap ${
                      config.simulateVisibleDefect
                        ? 'bg-red-500/20 border-red-500 text-red-200'
                        : 'bg-[#161e29] border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    Defect Fail
                  </button>

                  <div
                    role="group"
                    aria-label="Simulation speed"
                    className="flex items-center gap-0.5 bg-[#0b1016] p-0.5 rounded border border-slate-800"
                  >
                    {([0.5, 1, 2] as const).map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        aria-pressed={config.speedMultiplier === spd}
                        onClick={() =>
                          setConfig((c) => ({
                            ...c,
                            speedMultiplier: spd,
                          }))
                        }
                        className={`px-1.5 py-1 text-[11px] font-mono-tabular font-medium rounded transition-colors whitespace-nowrap ${
                          config.speedMultiplier === spd
                            ? 'bg-slate-700 text-white font-semibold'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-1.5 pt-1 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  360° Orbit: Drag &middot; Move Ahead/Back/Left/Right: WASD or Arrow Keys &middot; Zoom: Scroll or Q/E
                </span>
                <span className="font-mono-tabular text-slate-300">
                  {followFoam ? 'Camera: Following Foam' : 'Camera: Manual 360°'}
                </span>
              </div>
            </div>
          </div>
        </main>

        <InspectionDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          simState={simState}
          config={config}
          onClearHistory={handleClearHistory}
        />
      </div>
    </div>
  );
}
