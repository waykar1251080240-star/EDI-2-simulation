import {
  ActiveComponentState,
  FoamMaterialType,
  InspectionLogEntry,
  SimulationConfig,
  SimulationStage,
  SimulationState,
  SortingLane,
} from './types';

export const CONFIDENCE_THRESHOLD = 75;

export interface FoamKindSpec {
  id: FoamMaterialType;
  label: string;
  shortLabel: string;
  nominalLengthMm: number;
  nominalWidthMm: number;
  contourAreaPx: number;
  aspectRatio: number;
}

export const FOAM_KIND_SPECS: Record<FoamMaterialType, FoamKindSpec> = {
  PU_BOLSTER: {
    id: 'PU_BOLSTER',
    label: 'PU Bolster Foam',
    shortLabel: 'PU Bolster',
    nominalLengthMm: 240.0,
    nominalWidthMm: 115.0,
    contourAreaPx: 18640,
    aspectRatio: 1.94,
  },
  ACOUSTIC_NVH: {
    id: 'ACOUSTIC_NVH',
    label: 'Acoustic NVH Sheet',
    shortLabel: 'Acoustic NVH',
    nominalLengthMm: 260.0,
    nominalWidthMm: 125.0,
    contourAreaPx: 21400,
    aspectRatio: 2.02,
  },
  EVA_SEAL: {
    id: 'EVA_SEAL',
    label: 'Closed-Cell EVA',
    shortLabel: 'EVA Seal',
    nominalLengthMm: 220.0,
    nominalWidthMm: 105.0,
    contourAreaPx: 16280,
    aspectRatio: 1.86,
  },
};

// Spatial layout coordinates (meters in 3D world space along +X conveyor axis)
export const CELL_COORDS = {
  INFEED_X: -9.0,
  PROXIMITY_SENSOR_X: -7.5,
  STAGE1_CAM1_X: -5.4,
  STAGE1_REJECT_X: -3.2,
  REJECT_BIN_X: -3.0,
  REJECT_BIN_Z: 2.45,
  STAGE2_CAM2_X: 0.1,
  STAGE2_HOLD_X: 1.7,
  MANUAL_HOLD_Z: -2.65,
  DIVERTER_X: 3.4,
  LH_LANE_Z: -1.45,
  RH_LANE_Z: 1.45,
  STAGE4_DECISION_X: 7.8,
  OUTFEED_X: 9.45,
  PASS_TRAY_X: 10.55,
  PASS_TRAY_FLOOR_Y: 0.55,
  BELT_TOP_Y: 1.02,
} as const;

export function createInitialSimulationState(
  config: SimulationConfig,
  preserveHistory: InspectionLogEntry[] = [],
  cycleCount = 0
): SimulationState {
  const spec = FOAM_KIND_SPECS[config.foamKind];
  return {
    status: 'READY',
    activeStage: 'IDLE',
    stageTime: 0,
    totalElapsed: 0,
    cycleCount,
    manualReturnPending: false,
    component: null,
    quality: {
      subStep: 'NONE',
      proximityTriggered: false,
      cam1LedOn: false,
      cam1Captured: false,
      roiExtracted: false,
      lengthMm: spec.nominalLengthMm,
      widthMm: spec.nominalWidthMm,
      angleOffsetDeg: 0.3,
      positionErrorMm: 0.2,
      alignmentPass: null,
      dimensionalPass: null,
      visibleDefectPass: null,
      defectCount: 0,
      qualityDecision: 'PENDING',
      rejectServoActive: false,
      rejectArmExtension: 0,
    },
    vision: {
      subStep: 'NONE',
      simulatedPipeline: 'YOLO-Based LH/RH Classifier + OpenCV ROI (Simulated)',
      detectedClass: config.sampleType,
      confidenceScore: config.confidence,
      confidenceThreshold: CONFIDENCE_THRESHOLD,
      contourAreaPx:
        config.sampleType === 'UNKNOWN' ? 11420 : spec.contourAreaPx,
      aspectRatio: config.sampleType === 'UNKNOWN' ? 1.18 : spec.aspectRatio,
      centroidX: 320,
      centroidY: 240,
      orientationDeg: config.simulateDimFailure ? 7.4 : 0.4,
      ledIlluminated: false,
      frameCaptured: false,
      operatorVerified: false,
      verifiedLabel: null,
    },
    sorting: {
      subStep: 'NONE',
      mcuState: 'STANDBY',
      targetServoAngleDeg: 0,
      currentServoAngleDeg: 0,
      assignedLane: 'NONE',
    },
    decision: {
      subStep: 'NONE',
      outcome: 'PENDING',
      destinationLabel: 'Awaiting cycle start',
    },
    statusMessage: 'Cell standby. Select foam parameters and press Start.',
    history: preserveHistory,
  };
}

export function evaluateStage1Quality(config: SimulationConfig): {
  alignmentPass: boolean;
  dimensionalPass: boolean;
  visibleDefectPass: boolean;
  qualityDecision: 'OK' | 'NOT_OK';
  lengthMm: number;
  widthMm: number;
  angleOffsetDeg: number;
  positionErrorMm: number;
  defectCount: number;
  notes: string;
} {
  const spec = FOAM_KIND_SPECS[config.foamKind];
  const alignmentPass = !config.simulateDimFailure;
  const dimensionalPass = !config.simulateDimFailure;
  const visibleDefectPass = !config.simulateVisibleDefect;

  const lengthMm = config.simulateDimFailure
    ? spec.nominalLengthMm - 5.8
    : spec.nominalLengthMm + 0.1;
  const widthMm = config.simulateDimFailure
    ? spec.nominalWidthMm + 4.4
    : spec.nominalWidthMm + 0.2;
  const angleOffsetDeg = config.simulateDimFailure ? 6.8 : 0.4;
  const positionErrorMm = config.simulateDimFailure ? 3.9 : 0.3;
  const defectCount = config.simulateVisibleDefect ? 2 : 0;

  const qualityDecision =
    alignmentPass && dimensionalPass && visibleDefectPass ? 'OK' : 'NOT_OK';

  let notes = 'Quality OK; tolerances & surface nominal';
  if (!dimensionalPass && !visibleDefectPass) {
    notes = 'Cam 1: Dim/Align error & visible surface defects';
  } else if (!dimensionalPass) {
    notes = 'Cam 1: Out-of-tolerance alignment or dimensions';
  } else if (!visibleDefectPass) {
    notes = 'Cam 1: Visible surface defect / void detected';
  }

  return {
    alignmentPass,
    dimensionalPass,
    visibleDefectPass,
    qualityDecision,
    lengthMm,
    widthMm,
    angleOffsetDeg,
    positionErrorMm,
    defectCount,
    notes,
  };
}

export function classifyComponent(
  sampleType: SimulationConfig['sampleType'],
  confidence: number
): {
  classifiedAs: SimulationConfig['sampleType'];
  requiresManualInspection: boolean;
  targetLane: SortingLane;
} {
  if (sampleType === 'UNKNOWN' || confidence < CONFIDENCE_THRESHOLD) {
    return {
      classifiedAs: sampleType === 'UNKNOWN' ? 'UNKNOWN' : sampleType,
      requiresManualInspection: true,
      targetLane: 'HOLD',
    };
  }
  return {
    classifiedAs: sampleType,
    requiresManualInspection: false,
    targetLane: sampleType === 'LH' ? 'LH' : 'RH',
  };
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function formatClockTime(totalSeconds: number, cycleIndex: number): string {
  const baseMin = 8 + Math.floor((cycleIndex * 18 + totalSeconds) / 60);
  const sec = Math.floor((cycleIndex * 18 + totalSeconds) % 60);
  return `08:${String(baseMin % 60).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function startNewCycle(
  prevState: SimulationState,
  config: SimulationConfig
): SimulationState {
  const nextCycle = prevState.cycleCount + 1;
  const partId = `FM-${String(1000 + nextCycle)}`;
  const fresh = createInitialSimulationState(config, prevState.history, nextCycle);

  const component: ActiveComponentState = {
    id: partId,
    sampleType: config.sampleType,
    foamKind: config.foamKind,
    progress: 0,
    worldX: CELL_COORDS.INFEED_X,
    worldY: CELL_COORDS.BELT_TOP_Y,
    worldZ: 0,
    rotationY: config.simulateDimFailure ? 0.14 : 0,
    lane: 'NONE',
    hasVisibleDefect: config.simulateVisibleDefect,
    dimSkewed: config.simulateDimFailure,
    route: 'INFEED',
  };

  return {
    ...fresh,
    status: 'RUNNING',
    activeStage: 'STAGE_1_QUALITY_INSPECTION',
    stageTime: 0,
    quality: {
      ...fresh.quality,
      subStep: 'ARRIVAL_PROXIMITY',
    },
    component,
    statusMessage: `Entry · Automotive Foam Component ${partId} (${FOAM_KIND_SPECS[config.foamKind].shortLabel}) placed on conveyor belt.`,
  };
}

export function confirmManualVerification(
  state: SimulationState,
  config: SimulationConfig,
  choice: 'LH' | 'RH' | 'HOLD'
): SimulationState {
  if (state.status !== 'AWAITING_OPERATOR' || !state.component) {
    return state;
  }

  const part = { ...state.component };

  if (choice === 'HOLD') {
    const entry: InspectionLogEntry = {
      id: part.id,
      timestamp: formatClockTime(state.totalElapsed, state.cycleCount),
      sampleType: part.sampleType,
      foamKind: part.foamKind,
      qualityStatus: 'OK',
      dimAlignStatus: 'PASS',
      defectStatus: 'PASS',
      classifiedAs: state.vision.detectedClass,
      confidence: config.confidence,
      operatorVerified: false,
      lane: 'HOLD',
      finalResult: 'ON_HOLD',
      notes: 'Operator kept uncertain component on hold for further inspection',
    };

    return {
      ...state,
      status: 'COMPLETED',
      activeStage: 'STAGE_2_MANUAL_HOLD',
      manualReturnPending: false,
      vision: {
        ...state.vision,
        subStep: 'MANUAL_HOLD',
        operatorVerified: false,
        verifiedLabel: null,
      },
      sorting: {
        ...state.sorting,
        assignedLane: 'HOLD',
        mcuState: 'HALTED',
      },
      decision: {
        subStep: 'MONITORING_DASHBOARD',
        outcome: 'ON_HOLD',
        destinationLabel: 'Manual Hold Bench (Further Inspection)',
      },
      statusMessage: `Stage 2 · Hold: ${part.id} kept on hold and logged for further inspection.`,
      history: [entry, ...state.history].slice(0, 30),
    };
  }

  // Operator confirmed LH or RH label -> return component to conveyor & enter Stage 3 Mechanical Sorting
  part.lane = choice;
  part.sampleType = choice;
  return {
    ...state,
    status: 'RUNNING',
    activeStage: 'STAGE_2_MANUAL_HOLD',
    stageTime: 0,
    manualReturnPending: true,
    component: part,
    vision: {
      ...state.vision,
      subStep: 'STORE_LABEL',
      detectedClass: choice,
      operatorVerified: true,
      verifiedLabel: choice,
    },
    sorting: {
      ...state.sorting,
      assignedLane: choice,
      mcuState: choice === 'LH' ? 'ROUTING_LH' : 'ROUTING_RH',
      targetServoAngleDeg: choice === 'LH' ? -32 : 32,
    },
    statusMessage: `Stage 2 · Operator Verified ${choice}: Storing label and returning ${part.id} to Stage 3 Mechanical Sorting.`,
  };
}

export function stepSimulation(
  state: SimulationState,
  config: SimulationConfig,
  rawDt: number
): SimulationState {
  if (state.status !== 'RUNNING' || !state.component) {
    return state;
  }

  const dt = Math.min(rawDt, 0.25) * config.speedMultiplier;
  const nextElapsed = state.totalElapsed + dt;
  const nextStageTime = state.stageTime + dt;

  const next: SimulationState = {
    ...state,
    totalElapsed: nextElapsed,
    stageTime: nextStageTime,
    component: { ...state.component },
    quality: { ...state.quality },
    vision: { ...state.vision },
    sorting: { ...state.sorting },
    decision: { ...state.decision },
  };

  const part = next.component!;
  const spec = FOAM_KIND_SPECS[part.foamKind];

  // Smoothly damp Stage 3 diverter servo angle toward target
  const servoDiff =
    next.sorting.targetServoAngleDeg - next.sorting.currentServoAngleDeg;
  next.sorting.currentServoAngleDeg += servoDiff * Math.min(1, dt * 8);

  // STAGE 1: QUALITY INSPECTION (duration: 7.2s)
  if (next.activeStage === 'STAGE_1_QUALITY_INSPECTION') {
    const duration = 7.2;
    const t = Math.min(1, nextStageTime / duration);
    const qualEval = evaluateStage1Quality(config);

    if (t < 0.26) {
      // Arrival -> Proximity Sensor / Object Detection Trigger -> Stop at Cam 1
      next.quality.subStep = 'ARRIVAL_PROXIMITY';
      const m = smoothstep(t / 0.26);
      part.worldX = lerp(CELL_COORDS.INFEED_X, CELL_COORDS.STAGE1_CAM1_X, m);
      next.quality.proximityTriggered = part.worldX >= CELL_COORDS.PROXIMITY_SENSOR_X - 0.15;
      next.statusMessage = next.quality.proximityTriggered
        ? `Stage 1 · Proximity Sensor Triggered: Synchronizing ${part.id} at Quality Inspection Station.`
        : `Entry · Conveying ${part.id} toward Proximity Sensor & Camera 1.`;
    } else if (t < 0.5) {
      // Camera 1: Quality Inspection Camera + Controlled LED Illumination + Image Acquisition
      next.quality.subStep = 'CAMERA_1_LED';
      next.quality.proximityTriggered = true;
      part.worldX = CELL_COORDS.STAGE1_CAM1_X;
      next.quality.cam1LedOn = true;
      next.quality.cam1Captured = t >= 0.4;
      next.statusMessage = next.quality.cam1Captured
        ? `Stage 1 · Image Acquisition: Camera 1 frame transferred to processing system.`
        : `Stage 1 · Camera 1 + Controlled LED: Illuminating ${part.id} for quality capture.`;
    } else if (t < 0.78) {
      // Python / OpenCV Preprocessing, Resize/Normalize, ROI Extraction, Quality Model Inference
      next.quality.subStep = 'OPENCV_ROI_INFERENCE';
      next.quality.proximityTriggered = true;
      next.quality.cam1LedOn = true;
      next.quality.cam1Captured = true;
      next.quality.roiExtracted = t >= 0.62;
      part.worldX = CELL_COORDS.STAGE1_CAM1_X;
      next.quality.lengthMm = qualEval.lengthMm;
      next.quality.widthMm = qualEval.widthMm;
      next.quality.angleOffsetDeg = qualEval.angleOffsetDeg;
      next.quality.positionErrorMm = qualEval.positionErrorMm;
      next.quality.defectCount = qualEval.defectCount;
      next.statusMessage =
        t < 0.62
          ? `Stage 1 · OpenCV Preprocessing: Resizing, normalizing, and extracting ROI on ${part.id}.`
          : `Stage 1 · Quality Model Inference: Checking alignment, dimensions & visible defects.`;
    } else {
      // Quality Inspection Decision (OK / NOT OK)
      next.quality.subStep = 'QUALITY_DECISION';
      next.quality.cam1LedOn = false;
      next.quality.alignmentPass = qualEval.alignmentPass;
      next.quality.dimensionalPass = qualEval.dimensionalPass;
      next.quality.visibleDefectPass = qualEval.visibleDefectPass;
      next.quality.qualityDecision = qualEval.qualityDecision;
      const m = smoothstep((t - 0.78) / 0.22);
      part.worldX = lerp(CELL_COORDS.STAGE1_CAM1_X, CELL_COORDS.STAGE1_REJECT_X, m);
      next.statusMessage =
        qualEval.qualityDecision === 'OK'
          ? `Stage 1 · Quality Decision OK: ${part.id} meets quality criteria — proceeding to Stage 2.`
          : `Stage 1 · Quality Decision NOT OK: ${qualEval.notes} — sending rejection signal.`;
    }

    if (t >= 1) {
      next.stageTime = 0;
      if (qualEval.qualityDecision === 'NOT_OK') {
        next.activeStage = 'STAGE_1_REJECT';
        next.quality.subStep = 'REJECT_DIVERT';
        next.quality.rejectServoActive = true;
        part.route = 'STAGE1_REJECT';
        part.lane = 'REJECTED';
        next.sorting.mcuState = 'HALTED';
        next.decision.outcome = 'FAIL';
        next.decision.destinationLabel = 'Stage 1 Reject Bin';
        next.statusMessage = `Stage 1 · Reject Mechanism Activated: Diverting ${part.id} to Reject Bin.`;
      } else {
        next.activeStage = 'STAGE_2_CLASSIFICATION';
        next.quality.subStep = 'NONE';
        next.vision.subStep = 'CAMERA_2_CAPTURE';
        next.statusMessage = `Stage 2 · OK Component Proceeds to Camera 2 Classification Station.`;
      }
    }
    return next;
  }

  // STAGE 1 REJECT BRANCH -> RECORDS INTO STAGE 4 MONITORING (duration: 3.8s)
  if (next.activeStage === 'STAGE_1_REJECT') {
    const duration = 3.8;
    const t = Math.min(1, nextStageTime / duration);
    const qualEval = evaluateStage1Quality(config);

    if (t < 0.72) {
      next.quality.subStep = 'REJECT_DIVERT';
      next.quality.rejectServoActive = true;
      const subT = t / 0.72;
      if (subT < 0.65) {
        const m = smoothstep(subT / 0.65);
        part.worldX = lerp(CELL_COORDS.STAGE1_REJECT_X, CELL_COORDS.REJECT_BIN_X, m);
        part.worldZ = lerp(0, CELL_COORDS.REJECT_BIN_Z, m);
        part.worldY = CELL_COORDS.BELT_TOP_Y - m * 0.24;
        next.quality.rejectArmExtension = Math.sin(m * Math.PI);
      } else {
        const m = smoothstep((subT - 0.65) / 0.35);
        part.worldX = CELL_COORDS.REJECT_BIN_X;
        part.worldZ = CELL_COORDS.REJECT_BIN_Z;
        part.worldY = lerp(CELL_COORDS.BELT_TOP_Y - 0.24, 0.32, m);
        next.quality.rejectArmExtension = 0;
      }
      next.statusMessage = `Stage 1 · Reject Mechanism: Pushing NOT OK component ${part.id} into Reject Bin.`;
    } else {
      next.quality.rejectArmExtension = 0;
      next.quality.rejectServoActive = false;
      next.decision.subStep = 'MONITORING_DASHBOARD';
      next.statusMessage = `Stage 4 · Recording NOT OK Inspection Result for ${part.id} in Monitoring Dashboard.`;
    }

    if (t >= 1) {
      next.status = 'COMPLETED';
      next.decision.subStep = 'MONITORING_DASHBOARD';
      next.decision.outcome = 'FAIL';
      next.decision.destinationLabel = 'Stage 1 Reject Bin';
      next.statusMessage = `Inspection Cycle Completed: ${part.id} FAIL (Quality Rejected at Stage 1).`;

      const entry: InspectionLogEntry = {
        id: part.id,
        timestamp: formatClockTime(nextElapsed, next.cycleCount),
        sampleType: part.sampleType,
        foamKind: part.foamKind,
        qualityStatus: 'NOT_OK',
        dimAlignStatus: qualEval.dimensionalPass ? 'PASS' : 'FAIL',
        defectStatus: qualEval.visibleDefectPass ? 'PASS' : 'FAIL',
        classifiedAs: part.sampleType,
        confidence: config.confidence,
        operatorVerified: false,
        lane: 'REJECTED',
        finalResult: 'FAIL',
        notes: qualEval.notes,
      };
      next.history = [entry, ...next.history].slice(0, 30);
    }
    return next;
  }

  // STAGE 2: LH / RH COMPONENT CLASSIFICATION (duration: 5.6s)
  if (next.activeStage === 'STAGE_2_CLASSIFICATION') {
    const duration = 5.6;
    const t = Math.min(1, nextStageTime / duration);
    const classification = classifyComponent(part.sampleType, config.confidence);

    if (t < 0.34) {
      // Proceed to Camera 2: Classification Camera + Controlled Lighting & Image Capture
      next.vision.subStep = 'CAMERA_2_CAPTURE';
      const m = smoothstep(t / 0.34);
      part.worldX = lerp(CELL_COORDS.STAGE1_REJECT_X, CELL_COORDS.STAGE2_CAM2_X, m);
      next.vision.ledIlluminated = m > 0.45;
      next.vision.frameCaptured = m > 0.85;
      next.statusMessage = `Stage 2 · Camera 2 (Classification): Illuminating and capturing ${part.id}.`;
    } else if (t < 0.68) {
      // Image Preprocessing -> YOLO-Based LH / RH Classification Model
      next.vision.subStep = 'YOLO_CLASSIFY';
      part.worldX = CELL_COORDS.STAGE2_CAM2_X;
      next.vision.ledIlluminated = true;
      next.vision.frameCaptured = true;
      next.vision.detectedClass = classification.classifiedAs;
      next.vision.confidenceScore = config.confidence;
      next.vision.contourAreaPx =
        part.sampleType === 'UNKNOWN' ? 11420 : spec.contourAreaPx;
      next.vision.aspectRatio =
        part.sampleType === 'UNKNOWN' ? 1.18 : spec.aspectRatio;
      next.vision.orientationDeg = config.simulateDimFailure ? 6.8 : 0.4;
      next.statusMessage = `Stage 2 · YOLO LH/RH Model: Predicted ${classification.classifiedAs} (${config.confidence}% confidence).`;
    } else {
      // Verify Prediction Confidence -> Store Label OR Send Hold Signal
      next.vision.subStep = classification.requiresManualInspection
        ? 'VERIFY_CONFIDENCE'
        : 'STORE_LABEL';
      next.vision.ledIlluminated = false;
      next.vision.frameCaptured = true;
      const m = smoothstep((t - 0.68) / 0.32);
      part.worldX = lerp(CELL_COORDS.STAGE2_CAM2_X, CELL_COORDS.STAGE2_HOLD_X, m);
      next.statusMessage = classification.requiresManualInspection
        ? `Stage 2 · Uncertain (${classification.classifiedAs}, ${config.confidence}% < ${CONFIDENCE_THRESHOLD}%): Sending Hold Signal to Controller.`
        : `Stage 2 · Confidence Verified (${config.confidence}%): Storing ${classification.classifiedAs} label for Stage 3.`;
    }

    if (t >= 1) {
      next.stageTime = 0;
      if (classification.requiresManualInspection) {
        next.activeStage = 'STAGE_2_MANUAL_HOLD';
        next.manualReturnPending = false;
        next.vision.subStep = 'MANUAL_HOLD';
        next.sorting.subStep = 'NONE';
        next.sorting.assignedLane = 'HOLD';
        next.sorting.mcuState = 'HALTED';
        part.lane = 'HOLD';
        part.route = 'MANUAL_HOLD';
        next.statusMessage = `Stage 2 · Stop / Hold Component: Moving ${part.id} to Manual Verification station.`;
      } else {
        next.activeStage = 'STAGE_3_SORTING';
        next.vision.subStep = 'NONE';
        next.sorting.subStep = 'MCU_COMMAND';
        next.sorting.assignedLane = classification.targetLane;
        next.sorting.mcuState =
          classification.targetLane === 'LH' ? 'ROUTING_LH' : 'ROUTING_RH';
        next.sorting.targetServoAngleDeg =
          classification.targetLane === 'LH' ? -32 : 32;
        part.lane = classification.targetLane;
        next.statusMessage = `Stage 3 · Microcontroller: Classification (${classification.targetLane}) received, processing sorting command.`;
      }
    }
    return next;
  }

  // STAGE 2 MANUAL HOLD / OPERATOR VERIFICATION BRANCH
  if (next.activeStage === 'STAGE_2_MANUAL_HOLD') {
    if (!next.manualReturnPending) {
      // Move onto Manual Verification bench, then wait for operator confirmation
      const duration = 2.4;
      const t = Math.min(1, nextStageTime / duration);
      const m = smoothstep(t);
      next.vision.subStep = 'MANUAL_HOLD';
      part.worldX = lerp(CELL_COORDS.STAGE2_HOLD_X, CELL_COORDS.STAGE2_HOLD_X + 0.35, m);
      part.worldZ = lerp(0, CELL_COORDS.MANUAL_HOLD_Z, m);
      part.rotationY = lerp(part.rotationY, 0.35, m);
      next.statusMessage = `Stage 2 · Manual Verification: Moving uncertain component ${part.id} onto verification bench.`;

      if (t >= 1) {
        next.status = 'AWAITING_OPERATOR';
        next.statusMessage = `Stage 2 · Operator Confirms Type? Verify ${part.id} as LH, RH, or Keep on Hold.`;
      }
      return next;
    } else {
      // Operator confirmed LH or RH -> return component back onto conveyor to Stage 3
      const duration = 1.6;
      const t = Math.min(1, nextStageTime / duration);
      const m = smoothstep(t);
      next.vision.subStep = 'STORE_LABEL';
      part.worldX = lerp(CELL_COORDS.STAGE2_HOLD_X + 0.35, CELL_COORDS.STAGE2_HOLD_X + 0.65, m);
      part.worldZ = lerp(CELL_COORDS.MANUAL_HOLD_Z, 0, m);
      part.rotationY = lerp(0.35, 0, m);
      next.statusMessage = `Stage 2 · Verified Label (${next.vision.verifiedLabel}): Returning ${part.id} to conveyor for Stage 3 sorting.`;

      if (t >= 1) {
        next.stageTime = 0;
        next.manualReturnPending = false;
        next.activeStage = 'STAGE_3_SORTING';
        next.vision.subStep = 'NONE';
        next.sorting.subStep = 'MCU_COMMAND';
        next.statusMessage = `Stage 3 · Microcontroller: Processing verified ${next.sorting.assignedLane} sorting command.`;
      }
      return next;
    }
  }

  // STAGE 3: MECHANICAL SORTING (duration: 6.4s)
  if (next.activeStage === 'STAGE_3_SORTING') {
    const duration = 6.4;
    const t = Math.min(1, nextStageTime / duration);
    const targetZ =
      next.sorting.assignedLane === 'LH'
        ? CELL_COORDS.LH_LANE_Z
        : CELL_COORDS.RH_LANE_Z;
    const startX = CELL_COORDS.STAGE2_HOLD_X + 0.55;

    part.route = next.sorting.assignedLane === 'LH' ? 'LH_LANE' : 'RH_LANE';

    if (t < 0.25) {
      next.sorting.subStep = 'MCU_COMMAND';
      const m = smoothstep(t / 0.25);
      part.worldX = lerp(startX, CELL_COORDS.DIVERTER_X - 0.6, m);
      next.statusMessage = `Stage 3 · Microcontroller Processes Command: Selecting ${next.sorting.assignedLane} sorting direction.`;
    } else if (t < 0.52) {
      next.sorting.subStep = 'SERVO_DIVERT';
      const m = smoothstep((t - 0.25) / 0.27);
      part.worldX = lerp(CELL_COORDS.DIVERTER_X - 0.6, CELL_COORDS.DIVERTER_X + 0.4, m);
      next.statusMessage = `Stage 3 · Activate ${next.sorting.assignedLane} Servo Diverter: Rotated to ${Math.round(next.sorting.currentServoAngleDeg)}°.`;
    } else {
      next.sorting.subStep = 'LANE_COLLECTION';
      const m = smoothstep((t - 0.52) / 0.48);
      part.worldX = lerp(CELL_COORDS.DIVERTER_X + 0.4, CELL_COORDS.STAGE4_DECISION_X - 0.9, m);
      part.worldZ = lerp(0, targetZ, Math.min(1, m * 1.45));
      next.statusMessage = `Stage 3 · Direct to ${next.sorting.assignedLane} Sorting Lane: Guiding ${part.id} toward ${next.sorting.assignedLane} Component Collection Area.`;
    }

    if (t >= 1) {
      next.stageTime = 0;
      next.activeStage = 'STAGE_4_DECISION';
      next.sorting.subStep = 'NONE';
      next.sorting.mcuState = 'PROCESSING';
      next.decision.subStep = 'COLLECT_STATUS';
      next.decision.outcome = 'PASS';
      next.decision.destinationLabel = `${next.sorting.assignedLane} Component Collection Area`;
      next.sorting.targetServoAngleDeg = 0;
      next.statusMessage = `Stage 4 · Collecting Quality, Classification & Sorting Status for ${part.id}.`;
    }
    return next;
  }

  // STAGE 4: FINAL DECISION AND MONITORING (duration: 5.2s)
  if (next.activeStage === 'STAGE_4_DECISION') {
    const duration = 5.2;
    const t = Math.min(1, nextStageTime / duration);
    const laneZ =
      next.sorting.assignedLane === 'LH'
        ? CELL_COORDS.LH_LANE_Z
        : CELL_COORDS.RH_LANE_Z;
    const startX = CELL_COORDS.STAGE4_DECISION_X - 0.9;

    part.worldZ = laneZ;
    part.route = 'COLLECTION_PASS';

    if (t < 0.28) {
      next.decision.subStep = 'COLLECT_STATUS';
      const m = smoothstep(t / 0.28);
      part.worldX = lerp(startX, CELL_COORDS.STAGE4_DECISION_X, m);
      next.statusMessage = `Stage 4 · Collecting Quality (OK), Classification (${next.sorting.assignedLane}), & Sorting Status.`;
    } else if (t < 0.54) {
      next.decision.subStep = 'DECISION_LOGIC';
      part.worldX = CELL_COORDS.STAGE4_DECISION_X;
      next.statusMessage = `Stage 4 · Final Decision Logic: All Conditions Satisfied -> PASS (Quality Accepted & Sorted to ${next.sorting.assignedLane}).`;
    } else if (t < 0.86) {
      next.decision.subStep = 'UPDATE_RECORD';
      const subT = (t - 0.54) / 0.32;
      if (subT < 0.58) {
        const m = smoothstep(subT / 0.58);
        part.worldX = lerp(CELL_COORDS.STAGE4_DECISION_X, CELL_COORDS.OUTFEED_X, m);
        part.worldY = CELL_COORDS.BELT_TOP_Y;
      } else {
        const m = smoothstep((subT - 0.58) / 0.42);
        part.worldX = lerp(CELL_COORDS.OUTFEED_X, CELL_COORDS.PASS_TRAY_X, m);
        part.worldY = lerp(CELL_COORDS.BELT_TOP_Y, CELL_COORDS.PASS_TRAY_FLOOR_Y, m);
      }
      next.statusMessage = `Stage 4 · Transferring ${part.id} into ${next.sorting.assignedLane} Collection Area & updating Production Inspection Record.`;
    } else {
      next.decision.subStep = 'MONITORING_DASHBOARD';
      part.worldX = CELL_COORDS.PASS_TRAY_X;
      part.worldY = CELL_COORDS.PASS_TRAY_FLOOR_Y;
      next.statusMessage = `Industrial Monitoring · Updating statistics, history log & exportable records for ${part.id}.`;
    }

    if (t >= 1) {
      next.status = 'COMPLETED';
      next.decision.subStep = 'MONITORING_DASHBOARD';
      next.decision.outcome = 'PASS';
      part.worldX = CELL_COORDS.PASS_TRAY_X;
      part.worldY = CELL_COORDS.PASS_TRAY_FLOOR_Y;
      part.worldZ = laneZ;
      next.statusMessage = `Inspection Cycle Completed: ${part.id} PASS — sorted into ${next.sorting.assignedLane} Collection Area.`;

      const entry: InspectionLogEntry = {
        id: part.id,
        timestamp: formatClockTime(nextElapsed, next.cycleCount),
        sampleType: part.sampleType,
        foamKind: part.foamKind,
        qualityStatus: 'OK',
        dimAlignStatus: 'PASS',
        defectStatus: 'PASS',
        classifiedAs: next.vision.detectedClass,
        confidence: config.confidence,
        operatorVerified: next.vision.operatorVerified,
        lane: next.sorting.assignedLane,
        finalResult: 'PASS',
        notes: next.vision.operatorVerified
          ? `Quality OK · Operator verified ${next.sorting.assignedLane}`
          : `Quality OK · Sorted to ${next.sorting.assignedLane} Collection Area`,
      };
      next.history = [entry, ...next.history].slice(0, 30);
    }
    return next;
  }

  return next;
}

export function getStageIndex(stage: SimulationStage): number {
  switch (stage) {
    case 'STAGE_1_QUALITY_INSPECTION':
    case 'STAGE_1_REJECT':
      return 1;
    case 'STAGE_2_CLASSIFICATION':
    case 'STAGE_2_MANUAL_HOLD':
      return 2;
    case 'STAGE_3_SORTING':
      return 3;
    case 'STAGE_4_DECISION':
      return 4;
    default:
      return 0;
  }
}
