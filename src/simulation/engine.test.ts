import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CELL_COORDS,
  classifyComponent,
  CONFIDENCE_THRESHOLD,
  confirmManualVerification,
  createInitialSimulationState,
  evaluateStage1Quality,
  startNewCycle,
  stepSimulation,
} from './engine';
import { SimulationConfig } from './types';

const baseConfig: SimulationConfig = {
  sampleType: 'LH',
  foamKind: 'PU_BOLSTER',
  confidence: 94,
  simulateDimFailure: false,
  simulateVisibleDefect: false,
  speedMultiplier: 1,
};

test('evaluateStage1Quality returns OK when nominal and NOT_OK on dimensional or visible defect faults', () => {
  const nominal = evaluateStage1Quality(baseConfig);
  assert.equal(nominal.alignmentPass, true);
  assert.equal(nominal.dimensionalPass, true);
  assert.equal(nominal.visibleDefectPass, true);
  assert.equal(nominal.qualityDecision, 'OK');

  const dimFail = evaluateStage1Quality({ ...baseConfig, simulateDimFailure: true });
  assert.equal(dimFail.dimensionalPass, false);
  assert.equal(dimFail.visibleDefectPass, true);
  assert.equal(dimFail.qualityDecision, 'NOT_OK');

  const defectFail = evaluateStage1Quality({ ...baseConfig, simulateVisibleDefect: true });
  assert.equal(defectFail.dimensionalPass, true);
  assert.equal(defectFail.visibleDefectPass, false);
  assert.equal(defectFail.qualityDecision, 'NOT_OK');
});

test('classifyComponent routes high-confidence LH and RH and flags uncertain/UNKNOWN parts for Hold', () => {
  const lh = classifyComponent('LH', 90);
  assert.equal(lh.requiresManualInspection, false);
  assert.equal(lh.targetLane, 'LH');

  const rh = classifyComponent('RH', CONFIDENCE_THRESHOLD);
  assert.equal(rh.requiresManualInspection, false);
  assert.equal(rh.targetLane, 'RH');

  const lowConf = classifyComponent('LH', CONFIDENCE_THRESHOLD - 1);
  assert.equal(lowConf.requiresManualInspection, true);
  assert.equal(lowConf.targetLane, 'HOLD');

  const unknown = classifyComponent('UNKNOWN', 99);
  assert.equal(unknown.requiresManualInspection, true);
  assert.equal(unknown.targetLane, 'HOLD');
});

test('full nominal LH cycle advances Stage 1 Quality -> Stage 2 Classify -> Stage 3 Sort -> Stage 4 Decision PASS', () => {
  let state = createInitialSimulationState(baseConfig);
  state = startNewCycle(state, baseConfig);
  assert.equal(state.status, 'RUNNING');
  assert.equal(state.activeStage, 'STAGE_1_QUALITY_INSPECTION');
  assert.equal(state.quality.subStep, 'ARRIVAL_PROXIMITY');

  const seenStages = new Set<string>([state.activeStage]);
  const seenQualitySub = new Set<string>();
  const seenVisionSub = new Set<string>();
  const seenStage4Sub = new Set<string>();

  for (let i = 0; i < 400 && state.status === 'RUNNING'; i++) {
    state = stepSimulation(state, baseConfig, 0.1);
    seenStages.add(state.activeStage);
    if (state.quality.subStep !== 'NONE') seenQualitySub.add(state.quality.subStep);
    if (state.vision.subStep !== 'NONE') seenVisionSub.add(state.vision.subStep);
    if (state.decision.subStep !== 'NONE') seenStage4Sub.add(state.decision.subStep);
  }

  assert.equal(state.status, 'COMPLETED');
  assert.ok(seenStages.has('STAGE_1_QUALITY_INSPECTION'));
  assert.ok(seenStages.has('STAGE_2_CLASSIFICATION'));
  assert.ok(seenStages.has('STAGE_3_SORTING'));
  assert.ok(seenStages.has('STAGE_4_DECISION'));
  assert.ok(seenQualitySub.has('OPENCV_ROI_INFERENCE'));
  assert.ok(seenVisionSub.has('YOLO_CLASSIFY'));
  assert.ok(seenStage4Sub.has('DECISION_LOGIC'));
  assert.ok(seenStage4Sub.has('MONITORING_DASHBOARD'));
  assert.equal(state.decision.outcome, 'PASS');
  assert.equal(state.component?.worldX, CELL_COORDS.PASS_TRAY_X);
  assert.equal(state.component?.worldY, CELL_COORDS.PASS_TRAY_FLOOR_Y);
  assert.equal(state.history.length, 1);
  assert.equal(state.history[0].finalResult, 'PASS');
  assert.equal(state.history[0].qualityStatus, 'OK');
  assert.equal(state.history[0].lane, 'LH');
});

test('Stage 1 visible defect triggers immediate Stage 1 Reject Bin diversion and logs FAIL', () => {
  const faultConfig: SimulationConfig = {
    ...baseConfig,
    sampleType: 'RH',
    simulateVisibleDefect: true,
  };
  let state = createInitialSimulationState(faultConfig);
  state = startNewCycle(state, faultConfig);

  const seenStages = new Set<string>([state.activeStage]);
  for (let i = 0; i < 200 && state.status === 'RUNNING'; i++) {
    state = stepSimulation(state, faultConfig, 0.1);
    seenStages.add(state.activeStage);
  }

  assert.equal(state.status, 'COMPLETED');
  assert.ok(seenStages.has('STAGE_1_REJECT'));
  assert.equal(seenStages.has('STAGE_3_SORTING'), false);
  assert.equal(state.decision.outcome, 'FAIL');
  assert.equal(state.history[0].qualityStatus, 'NOT_OK');
  assert.equal(state.history[0].defectStatus, 'FAIL');
  assert.equal(state.history[0].lane, 'REJECTED');
  assert.equal(state.history[0].finalResult, 'FAIL');
});

test('Stage 2 low confidence stops for Operator Confirmation and supports both Confirm RH and Keep on Hold', () => {
  const lowConfig: SimulationConfig = { ...baseConfig, confidence: 58 };
  let state = createInitialSimulationState(lowConfig);
  state = startNewCycle(state, lowConfig);

  for (let i = 0; i < 250 && state.status === 'RUNNING'; i++) {
    state = stepSimulation(state, lowConfig, 0.1);
  }

  assert.equal(state.status, 'AWAITING_OPERATOR');
  assert.equal(state.activeStage, 'STAGE_2_MANUAL_HOLD');

  // Branch A: Keep on Hold -> COMPLETED ON_HOLD
  const held = confirmManualVerification(state, lowConfig, 'HOLD');
  assert.equal(held.status, 'COMPLETED');
  assert.equal(held.decision.outcome, 'ON_HOLD');
  assert.equal(held.history[0].finalResult, 'ON_HOLD');
  assert.equal(held.history[0].lane, 'HOLD');

  // Branch B: Operator confirms RH -> continues to Stage 3 & Stage 4 PASS
  let resumed = confirmManualVerification(state, lowConfig, 'RH');
  assert.equal(resumed.status, 'RUNNING');
  for (let i = 0; i < 250 && resumed.status === 'RUNNING'; i++) {
    resumed = stepSimulation(resumed, lowConfig, 0.1);
  }
  assert.equal(resumed.status, 'COMPLETED');
  assert.equal(resumed.decision.outcome, 'PASS');
  assert.equal(resumed.history[0].operatorVerified, true);
  assert.equal(resumed.history[0].classifiedAs, 'RH');
  assert.equal(resumed.history[0].lane, 'RH');
});

test('foamKind controls Stage 1 nominal tolerances and persists in log entry', () => {
  const nvhConfig: SimulationConfig = {
    ...baseConfig,
    foamKind: 'ACOUSTIC_NVH',
    speedMultiplier: 0.5,
  };
  const evalRes = evaluateStage1Quality(nvhConfig);
  assert.equal(Math.round(evalRes.lengthMm), 260);

  let state = createInitialSimulationState(nvhConfig);
  state = startNewCycle(state, nvhConfig);
  for (let i = 0; i < 750 && state.status === 'RUNNING'; i++) {
    state = stepSimulation(state, nvhConfig, 0.1);
  }
  assert.equal(state.status, 'COMPLETED');
  assert.equal(state.history[0].foamKind, 'ACOUSTIC_NVH');
});
