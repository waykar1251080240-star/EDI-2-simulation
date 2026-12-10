export type SampleType = 'LH' | 'RH' | 'UNKNOWN';

export type FoamMaterialType = 'PU_BOLSTER' | 'ACOUSTIC_NVH' | 'EVA_SEAL';

export type SimulationStage =
  | 'IDLE'
  | 'STAGE_1_QUALITY_INSPECTION'
  | 'STAGE_1_REJECT'
  | 'STAGE_2_CLASSIFICATION'
  | 'STAGE_2_MANUAL_HOLD'
  | 'STAGE_3_SORTING'
  | 'STAGE_4_DECISION';

export type SortingLane = 'LH' | 'RH' | 'HOLD' | 'REJECTED' | 'NONE';

export type FinalOutcome = 'PASS' | 'FAIL' | 'ON_HOLD' | 'PENDING';

export type Stage1SubStep =
  | 'NONE'
  | 'ARRIVAL_PROXIMITY'
  | 'CAMERA_1_LED'
  | 'OPENCV_ROI_INFERENCE'
  | 'QUALITY_DECISION'
  | 'REJECT_DIVERT';

export type Stage2SubStep =
  | 'NONE'
  | 'CAMERA_2_CAPTURE'
  | 'YOLO_CLASSIFY'
  | 'VERIFY_CONFIDENCE'
  | 'MANUAL_HOLD'
  | 'STORE_LABEL';

export type Stage3SubStep =
  | 'NONE'
  | 'MCU_COMMAND'
  | 'SERVO_DIVERT'
  | 'LANE_COLLECTION';

export type Stage4SubStep =
  | 'NONE'
  | 'COLLECT_STATUS'
  | 'DECISION_LOGIC'
  | 'UPDATE_RECORD'
  | 'MONITORING_DASHBOARD';

// Stage 1: Quality Inspection (Camera 1 + Python/OpenCV ROI + Model Inference)
export interface QualityInspectionMetrics {
  subStep: Stage1SubStep;
  proximityTriggered: boolean;
  cam1LedOn: boolean;
  cam1Captured: boolean;
  roiExtracted: boolean;
  lengthMm: number;
  widthMm: number;
  angleOffsetDeg: number;
  positionErrorMm: number;
  alignmentPass: boolean | null;
  dimensionalPass: boolean | null;
  visibleDefectPass: boolean | null;
  defectCount: number;
  qualityDecision: 'OK' | 'NOT_OK' | 'PENDING';
  rejectServoActive: boolean;
  rejectArmExtension: number; // 0..1
}

// Stage 2: LH / RH Component Classification (Camera 2 + YOLO Model + Manual Verification)
export interface VisionMetrics {
  subStep: Stage2SubStep;
  simulatedPipeline: string;
  detectedClass: SampleType;
  confidenceScore: number; // 0..100
  confidenceThreshold: number; // 75
  contourAreaPx: number;
  aspectRatio: number;
  centroidX: number;
  centroidY: number;
  orientationDeg: number;
  ledIlluminated: boolean;
  frameCaptured: boolean;
  operatorVerified: boolean;
  verifiedLabel: 'LH' | 'RH' | null;
}

// Stage 3: Mechanical Sorting (Microcontroller + LH/RH Servo Diverters + Collection Lanes)
export interface SortingControllerState {
  subStep: Stage3SubStep;
  mcuState: 'STANDBY' | 'PROCESSING' | 'ROUTING_LH' | 'ROUTING_RH' | 'HALTED';
  targetServoAngleDeg: number; // -32 (LH), +32 (RH), 0 (neutral)
  currentServoAngleDeg: number;
  assignedLane: SortingLane;
}

// Stage 4: Final Decision and Monitoring
export interface FinalDecisionState {
  subStep: Stage4SubStep;
  outcome: FinalOutcome;
  destinationLabel: string;
}

export interface SimulationConfig {
  sampleType: SampleType;
  foamKind: FoamMaterialType;
  confidence: number; // 40..99
  simulateDimFailure: boolean;
  simulateVisibleDefect: boolean;
  speedMultiplier: 0.5 | 1 | 2;
}

export interface ActiveComponentState {
  id: string;
  sampleType: SampleType;
  foamKind: FoamMaterialType;
  progress: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  rotationY: number;
  lane: SortingLane;
  hasVisibleDefect: boolean;
  dimSkewed: boolean;
  route:
    | 'INFEED'
    | 'STAGE1_REJECT'
    | 'MANUAL_HOLD'
    | 'LH_LANE'
    | 'RH_LANE'
    | 'COLLECTION_PASS';
}

export interface InspectionLogEntry {
  id: string;
  timestamp: string;
  sampleType: SampleType;
  foamKind: FoamMaterialType;
  qualityStatus: 'OK' | 'NOT_OK';
  dimAlignStatus: 'PASS' | 'FAIL';
  defectStatus: 'PASS' | 'FAIL';
  classifiedAs: SampleType;
  confidence: number;
  operatorVerified: boolean;
  lane: SortingLane;
  finalResult: 'PASS' | 'FAIL' | 'ON_HOLD';
  notes: string;
}

export interface SimulationState {
  status: 'READY' | 'RUNNING' | 'PAUSED' | 'AWAITING_OPERATOR' | 'COMPLETED';
  activeStage: SimulationStage;
  stageTime: number;
  totalElapsed: number;
  cycleCount: number;
  manualReturnPending: boolean;
  component: ActiveComponentState | null;
  quality: QualityInspectionMetrics;
  vision: VisionMetrics;
  sorting: SortingControllerState;
  decision: FinalDecisionState;
  statusMessage: string;
  history: InspectionLogEntry[];
}

export type CameraPreset = 'OVERVIEW' | 'STAGE_1' | 'STAGE_2' | 'STAGE_3' | 'STAGE_4';
