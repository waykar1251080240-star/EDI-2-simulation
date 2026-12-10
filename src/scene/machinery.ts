import * as THREE from 'three';
import { CELL_COORDS } from '../simulation/engine';
import { FoamMaterialType, SampleType } from '../simulation/types';
import { CellMaterialLibrary } from './materials';

export interface LabelAnchor {
  id: string;
  title: string;
  subtitle: string;
  stageNum?: number;
  position: THREE.Vector3;
}

export interface CellRigHandles {
  root: THREE.Group;
  proximityLedLeft: THREE.Mesh;
  proximityLedRight: THREE.Mesh;
  proximityBeam: THREE.Mesh;
  cam1Ring: THREE.Mesh;
  cam1ScanCone: THREE.Mesh;
  cam1LaserPlane: THREE.Mesh;
  rejectPusherArm: THREE.Group;
  rejectServoShaft: THREE.Mesh;
  cam2Ring: THREE.Mesh;
  cam2ScanCone: THREE.Mesh;
  diverterPivot: THREE.Group;
  servoShaft: THREE.Mesh;
  decisionGateLight: THREE.Mesh;
  stageZoneFrames: Record<number, THREE.Mesh>;
  stackLights: {
    green: THREE.Mesh;
    amber: THREE.Mesh;
    red: THREE.Mesh;
  };
  labelAnchors: LabelAnchor[];
  dispose: () => void;
}

function buildConveyorSegment(
  length: number,
  width: number,
  height: number,
  mats: CellMaterialLibrary,
  geometriesToDispose: THREE.BufferGeometry[]
): THREE.Group {
  const group = new THREE.Group();
  const frameH = 0.14;
  const railH = 0.08;

  // Bed base
  const bedGeo = new THREE.BoxGeometry(length, frameH, width + 0.08);
  geometriesToDispose.push(bedGeo);
  const bed = new THREE.Mesh(bedGeo, mats.steelDark);
  bed.position.y = height - frameH / 2 - 0.02;
  bed.castShadow = true;
  bed.receiveShadow = true;
  group.add(bed);

  // Moving belt top
  const beltGeo = new THREE.BoxGeometry(length - 0.04, 0.03, width - 0.04);
  geometriesToDispose.push(beltGeo);
  const belt = new THREE.Mesh(beltGeo, mats.conveyorBelt);
  belt.position.y = height - 0.015;
  belt.receiveShadow = true;
  group.add(belt);

  // Side aluminum guide rails
  const railGeo = new THREE.BoxGeometry(length, railH, 0.05);
  geometriesToDispose.push(railGeo);
  const railN = new THREE.Mesh(railGeo, mats.aluminum);
  railN.position.set(0, height + railH / 2 - 0.02, -width / 2 - 0.025);
  railN.castShadow = true;
  group.add(railN);

  const railS = new THREE.Mesh(railGeo, mats.aluminum);
  railS.position.set(0, height + railH / 2 - 0.02, width / 2 + 0.025);
  railS.castShadow = true;
  group.add(railS);

  // End rollers
  const rollerGeo = new THREE.CylinderGeometry(0.065, 0.065, width, 16);
  rollerGeo.rotateX(Math.PI / 2);
  geometriesToDispose.push(rollerGeo);
  const rollerStart = new THREE.Mesh(rollerGeo, mats.steelBright);
  rollerStart.position.set(-length / 2 + 0.04, height - 0.06, 0);
  group.add(rollerStart);
  const rollerEnd = new THREE.Mesh(rollerGeo, mats.steelBright);
  rollerEnd.position.set(length / 2 - 0.04, height - 0.06, 0);
  group.add(rollerEnd);

  // Support legs
  const legCount = Math.max(2, Math.round(length / 2.6) + 1);
  const legGeo = new THREE.BoxGeometry(0.08, height - frameH, 0.08);
  const footGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.04, 12);
  const crossGeo = new THREE.BoxGeometry(0.06, 0.06, width - 0.06);
  geometriesToDispose.push(legGeo, footGeo, crossGeo);

  for (let i = 0; i < legCount; i++) {
    const lx =
      -length / 2 + 0.35 + (i * (length - 0.7)) / Math.max(1, legCount - 1);
    for (const side of [-1, 1]) {
      const lz = side * (width / 2 - 0.02);
      const leg = new THREE.Mesh(legGeo, mats.aluminum);
      leg.position.set(lx, (height - frameH) / 2, lz);
      leg.castShadow = true;
      group.add(leg);

      const foot = new THREE.Mesh(footGeo, mats.steelDark);
      foot.position.set(lx, 0.02, lz);
      group.add(foot);
    }
    const cross = new THREE.Mesh(crossGeo, mats.steelDark);
    cross.position.set(lx, 0.32, 0);
    group.add(cross);
  }

  return group;
}

function buildVisionCameraAssembly(
  mats: CellMaterialLibrary,
  geometriesToDispose: THREE.BufferGeometry[],
  isClassifyCam = false
): { group: THREE.Group; ringMesh: THREE.Mesh; scanCone: THREE.Mesh } {
  const group = new THREE.Group();

  const bracketGeo = new THREE.BoxGeometry(0.18, 0.22, 0.18);
  geometriesToDispose.push(bracketGeo);
  const bracket = new THREE.Mesh(bracketGeo, mats.aluminum);
  bracket.position.y = 0.2;
  group.add(bracket);

  const bodyGeo = new THREE.BoxGeometry(0.24, 0.3, 0.24);
  geometriesToDispose.push(bodyGeo);
  const body = new THREE.Mesh(bodyGeo, mats.cameraBody);
  body.position.y = 0.02;
  body.castShadow = true;
  group.add(body);

  const finGeo = new THREE.BoxGeometry(0.26, 0.03, 0.26);
  geometriesToDispose.push(finGeo);
  for (let i = -1; i <= 1; i++) {
    const fin = new THREE.Mesh(finGeo, mats.steelDark);
    fin.position.y = 0.02 + i * 0.07;
    group.add(fin);
  }

  const barrelGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.14, 20);
  geometriesToDispose.push(barrelGeo);
  const barrel = new THREE.Mesh(barrelGeo, mats.steelDark);
  barrel.position.y = -0.18;
  group.add(barrel);

  const lensGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.02, 20);
  geometriesToDispose.push(lensGeo);
  const lens = new THREE.Mesh(lensGeo, mats.cameraLens);
  lens.position.y = -0.255;
  group.add(lens);

  const ringHousingGeo = new THREE.CylinderGeometry(
    0.23,
    0.25,
    0.06,
    24,
    1,
    false
  );
  geometriesToDispose.push(ringHousingGeo);
  const ringHousing = new THREE.Mesh(ringHousingGeo, mats.steelDark);
  ringHousing.position.y = -0.22;
  group.add(ringHousing);

  const ringGeo = new THREE.TorusGeometry(0.16, 0.032, 12, 28);
  ringGeo.rotateX(Math.PI / 2);
  geometriesToDispose.push(ringGeo);
  const ringMesh = new THREE.Mesh(
    ringGeo,
    isClassifyCam ? mats.uvRingOff : mats.ledRingOff
  );
  ringMesh.position.y = -0.255;
  group.add(ringMesh);

  const coneGeo = new THREE.ConeGeometry(0.68, 1.45, 24, 1, true);
  geometriesToDispose.push(coneGeo);
  const coneMat = new THREE.MeshBasicMaterial({
    color: isClassifyCam ? 0x38bdf8 : 0xbae6fd,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const scanCone = new THREE.Mesh(coneGeo, coneMat);
  scanCone.position.y = -0.98;
  scanCone.visible = false;
  group.add(scanCone);

  return { group, ringMesh, scanCone };
}

function buildGantryBridge(
  spanZ: number,
  height: number,
  mats: CellMaterialLibrary,
  geometriesToDispose: THREE.BufferGeometry[]
): THREE.Group {
  const gantry = new THREE.Group();
  const postGeo = new THREE.BoxGeometry(0.11, height, 0.11);
  const baseGeo = new THREE.BoxGeometry(0.26, 0.05, 0.26);
  const beamGeo = new THREE.BoxGeometry(0.14, 0.14, spanZ + 0.22);
  geometriesToDispose.push(postGeo, baseGeo, beamGeo);

  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, mats.aluminum);
    post.position.set(0, height / 2, side * (spanZ / 2));
    post.castShadow = true;
    gantry.add(post);

    const base = new THREE.Mesh(baseGeo, mats.steelDark);
    base.position.set(0, 0.025, side * (spanZ / 2));
    gantry.add(base);
  }

  const beam = new THREE.Mesh(beamGeo, mats.aluminum);
  beam.position.set(0, height, 0);
  beam.castShadow = true;
  gantry.add(beam);

  return gantry;
}

export function buildIndustrialCell(
  mats: CellMaterialLibrary
): CellRigHandles {
  const root = new THREE.Group();
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const localMaterialsToDispose: THREE.Material[] = [];

  // 1. Factory Epoxy Shop Floor
  const floorGeo = new THREE.PlaneGeometry(36, 26);
  floorGeo.rotateX(-Math.PI / 2);
  geometriesToDispose.push(floorGeo);
  const floor = new THREE.Mesh(floorGeo, mats.floor);
  floor.receiveShadow = true;
  root.add(floor);

  // Perimeter safety aisle strip
  const borderMat = new THREE.MeshBasicMaterial({
    color: 0xd99b0e,
    transparent: true,
    opacity: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  localMaterialsToDispose.push(borderMat);
  const lineHGeo = new THREE.PlaneGeometry(23.0, 0.09);
  lineHGeo.rotateX(-Math.PI / 2);
  const lineVGeo = new THREE.PlaneGeometry(0.09, 8.8);
  lineVGeo.rotateX(-Math.PI / 2);
  geometriesToDispose.push(lineHGeo, lineVGeo);
  for (const z of [-4.35, 4.35]) {
    const ln = new THREE.Mesh(lineHGeo, borderMat);
    ln.position.set(0.8, 0.015, z);
    root.add(ln);
  }
  for (const x of [-10.7, 12.3]) {
    const ln = new THREE.Mesh(lineVGeo, borderMat);
    ln.position.set(x, 0.015, 0);
    root.add(ln);
  }

  // Stage Floor Zone Highlight Frames (1..4)
  const stageZoneConfigs = [
    { stage: 1, x: -5.5, z: 0.45, w: 7.5, d: 5.4 },
    { stage: 2, x: 0.55, z: -0.95, w: 4.0, d: 5.1 },
    { stage: 3, x: 5.1, z: 0.35, w: 4.8, d: 5.6 },
    { stage: 4, x: 9.45, z: 0, w: 3.7, d: 4.8 },
  ];
  const stageZoneFrames: Record<number, THREE.Mesh> = {};
  for (const cfg of stageZoneConfigs) {
    const frameMat = new THREE.MeshBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.4,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    localMaterialsToDispose.push(frameMat);
    const shape = new THREE.Shape();
    shape.moveTo(-cfg.w / 2, -cfg.d / 2);
    shape.lineTo(cfg.w / 2, -cfg.d / 2);
    shape.lineTo(cfg.w / 2, cfg.d / 2);
    shape.lineTo(-cfg.w / 2, cfg.d / 2);
    shape.closePath();

    const hole = new THREE.Path();
    const pad = 0.1;
    hole.moveTo(-cfg.w / 2 + pad, -cfg.d / 2 + pad);
    hole.lineTo(cfg.w / 2 - pad, -cfg.d / 2 + pad);
    hole.lineTo(cfg.w / 2 - pad, cfg.d / 2 - pad);
    hole.lineTo(-cfg.w / 2 + pad, cfg.d / 2 - pad);
    hole.closePath();
    shape.holes.push(hole);

    const frameGeo = new THREE.ShapeGeometry(shape);
    frameGeo.rotateX(-Math.PI / 2);
    geometriesToDispose.push(frameGeo);
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.set(cfg.x, 0.02, cfg.z);
    root.add(frameMesh);
    stageZoneFrames[cfg.stage] = frameMesh;
  }

  // 2. CONVEYORS
  // Single Main Inspection & Classification Conveyor (x = -9.4 to +2.85 -> length 12.25, center -3.275)
  const mainConveyor = buildConveyorSegment(
    12.25,
    1.15,
    CELL_COORDS.BELT_TOP_Y,
    mats,
    geometriesToDispose
  );
  mainConveyor.position.set(-3.275, 0, 0);
  root.add(mainConveyor);

  // Proximity Sensor / Object Detection Trigger at x = -7.5
  const sensorPostGeo = new THREE.BoxGeometry(0.1, 0.38, 0.1);
  const sensorLedGeo = new THREE.SphereGeometry(0.045, 12, 12);
  const sensorBeamGeo = new THREE.CylinderGeometry(0.012, 0.012, 1.24, 8);
  sensorBeamGeo.rotateX(Math.PI / 2);
  geometriesToDispose.push(sensorPostGeo, sensorLedGeo, sensorBeamGeo);

  const postL = new THREE.Mesh(sensorPostGeo, mats.steelDark);
  postL.position.set(CELL_COORDS.PROXIMITY_SENSOR_X, CELL_COORDS.BELT_TOP_Y + 0.16, -0.64);
  const postR = new THREE.Mesh(sensorPostGeo, mats.steelDark);
  postR.position.set(CELL_COORDS.PROXIMITY_SENSOR_X, CELL_COORDS.BELT_TOP_Y + 0.16, 0.64);
  root.add(postL, postR);

  const proximityLedLeft = new THREE.Mesh(sensorLedGeo, mats.sensorLedOff);
  proximityLedLeft.position.set(CELL_COORDS.PROXIMITY_SENSOR_X, CELL_COORDS.BELT_TOP_Y + 0.38, -0.64);
  const proximityLedRight = new THREE.Mesh(sensorLedGeo, mats.sensorLedOff);
  proximityLedRight.position.set(CELL_COORDS.PROXIMITY_SENSOR_X, CELL_COORDS.BELT_TOP_Y + 0.38, 0.64);
  root.add(proximityLedLeft, proximityLedRight);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.45,
  });
  localMaterialsToDispose.push(beamMat);
  const proximityBeam = new THREE.Mesh(sensorBeamGeo, beamMat);
  proximityBeam.position.set(CELL_COORDS.PROXIMITY_SENSOR_X, CELL_COORDS.BELT_TOP_Y + 0.18, 0);
  root.add(proximityBeam);

  // 3. STAGE 1: CAMERA 1 (QUALITY INSPECTION CAMERA + CONTROLLED LED) AT x = -5.4
  const stage1Gantry = buildGantryBridge(1.85, 2.75, mats, geometriesToDispose);
  stage1Gantry.position.set(CELL_COORDS.STAGE1_CAM1_X, 0, 0);
  root.add(stage1Gantry);

  const cam1Assembly = buildVisionCameraAssembly(mats, geometriesToDispose, false);
  cam1Assembly.group.position.set(CELL_COORDS.STAGE1_CAM1_X, 2.48, 0);
  root.add(cam1Assembly.group);

  // Laser alignment scan plane under Camera 1
  const laserGeo = new THREE.PlaneGeometry(0.85, 1.25);
  geometriesToDispose.push(laserGeo);
  const laserMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  localMaterialsToDispose.push(laserMat);
  const cam1LaserPlane = new THREE.Mesh(laserGeo, laserMat);
  cam1LaserPlane.position.set(CELL_COORDS.STAGE1_CAM1_X, 1.68, 0);
  cam1LaserPlane.visible = false;
  root.add(cam1LaserPlane);

  // STAGE 1 REJECT MECHANISM (x = -3.2) + REJECT BIN (x = -3.0, z = +2.45)
  const rejectUnit = new THREE.Group();
  rejectUnit.position.set(CELL_COORDS.STAGE1_REJECT_X, 0, -1.65);

  const rejStandGeo = new THREE.BoxGeometry(0.45, 1.08, 0.45);
  const rejServoGeo = new THREE.BoxGeometry(0.32, 0.32, 0.34);
  const rejShaftGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.35, 12);
  geometriesToDispose.push(rejStandGeo, rejServoGeo, rejShaftGeo);

  const rejStand = new THREE.Mesh(rejStandGeo, mats.steelDark);
  rejStand.position.y = 0.54;
  rejStand.castShadow = true;
  rejectUnit.add(rejStand);

  const rejServo = new THREE.Mesh(rejServoGeo, mats.servoHousing);
  rejServo.position.set(0, 1.24, 0);
  rejectUnit.add(rejServo);

  const rejectServoShaft = new THREE.Mesh(rejShaftGeo, mats.steelBright);
  rejectServoShaft.rotation.x = Math.PI / 2;
  rejectServoShaft.position.set(0, 1.24, 0.25);
  rejectUnit.add(rejectServoShaft);

  const rejectPusherArm = new THREE.Group();
  rejectPusherArm.position.set(0, CELL_COORDS.BELT_TOP_Y + 0.14, 0.22);

  const pushRodGeo = new THREE.CylinderGeometry(0.032, 0.032, 1.0, 12);
  pushRodGeo.rotateX(Math.PI / 2);
  const paddleGeo = new THREE.BoxGeometry(0.42, 0.16, 0.07);
  geometriesToDispose.push(pushRodGeo, paddleGeo);

  const pushRod = new THREE.Mesh(pushRodGeo, mats.steelBright);
  pushRod.position.z = 0.26;
  rejectPusherArm.add(pushRod);

  const paddle = new THREE.Mesh(paddleGeo, mats.safetyYellow);
  paddle.position.z = 0.72;
  paddle.castShadow = true;
  rejectPusherArm.add(paddle);

  rejectUnit.add(rejectPusherArm);
  root.add(rejectUnit);

  // Hollow Reject Bin with hazard-striped top rim
  const rejectBinGroup = new THREE.Group();
  rejectBinGroup.position.set(CELL_COORDS.REJECT_BIN_X, 0, CELL_COORDS.REJECT_BIN_Z);

  const binBaseGeo = new THREE.BoxGeometry(1.55, 0.08, 1.25);
  const binWallFBGeo = new THREE.BoxGeometry(1.55, 0.72, 0.07);
  const binWallLRGeo = new THREE.BoxGeometry(0.07, 0.72, 1.25);
  const binTrimFBGeo = new THREE.BoxGeometry(1.61, 0.1, 0.11);
  const binTrimLRGeo = new THREE.BoxGeometry(0.11, 0.1, 1.31);
  geometriesToDispose.push(binBaseGeo, binWallFBGeo, binWallLRGeo, binTrimFBGeo, binTrimLRGeo);

  const binBase = new THREE.Mesh(binBaseGeo, mats.rejectBin);
  binBase.position.y = 0.04;
  binBase.receiveShadow = true;
  rejectBinGroup.add(binBase);

  for (const sz of [-0.59, 0.59]) {
    const w = new THREE.Mesh(binWallFBGeo, mats.rejectBin);
    w.position.set(0, 0.4, sz);
    w.castShadow = true;
    rejectBinGroup.add(w);

    const rimFB = new THREE.Mesh(binTrimFBGeo, mats.hazardTrim);
    rimFB.position.set(0, 0.76, sz);
    rejectBinGroup.add(rimFB);
  }
  for (const sx of [-0.74, 0.74]) {
    const w = new THREE.Mesh(binWallLRGeo, mats.rejectBin);
    w.position.set(sx, 0.4, 0);
    w.castShadow = true;
    rejectBinGroup.add(w);

    const rimLR = new THREE.Mesh(binTrimLRGeo, mats.hazardTrim);
    rimLR.position.set(sx, 0.76, 0);
    rejectBinGroup.add(rimLR);
  }
  root.add(rejectBinGroup);

  // 4. STAGE 2: CAMERA 2 (YOLO LH/RH CLASSIFICATION) + MANUAL VERIFICATION BENCH
  const stage2Gantry = buildGantryBridge(1.85, 2.75, mats, geometriesToDispose);
  stage2Gantry.position.set(CELL_COORDS.STAGE2_CAM2_X, 0, 0);
  root.add(stage2Gantry);

  const cam2Assembly = buildVisionCameraAssembly(mats, geometriesToDispose, true);
  cam2Assembly.group.position.set(CELL_COORDS.STAGE2_CAM2_X, 2.48, 0);
  root.add(cam2Assembly.group);

  // Manual Verification Spur & Hold Bench (x = 1.9, z = -2.65)
  const manualSpur = buildConveyorSegment(
    1.55,
    1.05,
    CELL_COORDS.BELT_TOP_Y - 0.03,
    mats,
    geometriesToDispose
  );
  manualSpur.rotation.y = Math.PI / 2;
  manualSpur.position.set(CELL_COORDS.STAGE2_HOLD_X + 0.15, 0, -1.45);
  root.add(manualSpur);

  const manualTableGeo = new THREE.BoxGeometry(1.75, 0.12, 1.35);
  const manualPadGeo = new THREE.BoxGeometry(1.5, 0.04, 1.15);
  geometriesToDispose.push(manualTableGeo, manualPadGeo);
  const manualBench = new THREE.Group();
  manualBench.position.set(CELL_COORDS.STAGE2_HOLD_X + 0.3, 0, CELL_COORDS.MANUAL_HOLD_Z);
  const benchTop = new THREE.Mesh(manualTableGeo, mats.steelDark);
  benchTop.position.y = CELL_COORDS.BELT_TOP_Y - 0.08;
  benchTop.castShadow = true;
  benchTop.receiveShadow = true;
  manualBench.add(benchTop);
  const benchPad = new THREE.Mesh(manualPadGeo, mats.safetyYellow);
  benchPad.position.y = CELL_COORDS.BELT_TOP_Y - 0.025;
  manualBench.add(benchPad);
  const benchLegGeo = new THREE.BoxGeometry(0.08, CELL_COORDS.BELT_TOP_Y - 0.1, 0.08);
  geometriesToDispose.push(benchLegGeo);
  for (const lx of [-0.7, 0.7]) {
    for (const lz of [-0.5, 0.5]) {
      const leg = new THREE.Mesh(benchLegGeo, mats.aluminum);
      leg.position.set(lx, (CELL_COORDS.BELT_TOP_Y - 0.1) / 2, lz);
      manualBench.add(leg);
    }
  }
  root.add(manualBench);

  // 5. STAGE 3: MECHANICAL SORTING (MCU CABINET + SERVO DIVERTER + LH/RH LANES)
  // Transition Apron Plate bridging Main Conveyor (x=2.85) to LH/RH Lanes (x=4.3)
  const plateGeo = new THREE.BoxGeometry(2.2, 0.08, 4.1);
  geometriesToDispose.push(plateGeo);
  const junctionPlate = new THREE.Mesh(plateGeo, mats.steelDark);
  junctionPlate.position.set(3.85, CELL_COORDS.BELT_TOP_Y - 0.05, 0);
  junctionPlate.receiveShadow = true;
  root.add(junctionPlate);

  const guideGeo = new THREE.BoxGeometry(1.45, 0.08, 0.05);
  geometriesToDispose.push(guideGeo);
  const guideLH = new THREE.Mesh(guideGeo, mats.aluminum);
  guideLH.position.set(4.1, CELL_COORDS.BELT_TOP_Y + 0.03, -1.32);
  guideLH.rotation.y = 0.48;
  root.add(guideLH);

  const guideRH = new THREE.Mesh(guideGeo, mats.aluminum);
  guideRH.position.set(4.1, CELL_COORDS.BELT_TOP_Y + 0.03, 1.32);
  guideRH.rotation.y = -0.48;
  root.add(guideRH);

  // LH & RH Sorting Lanes (x = 4.3 to 9.5 -> length 5.2, center 6.9)
  const laneLength = 5.2;
  const laneCenterX = 6.9;
  const lhConveyor = buildConveyorSegment(
    laneLength,
    1.1,
    CELL_COORDS.BELT_TOP_Y,
    mats,
    geometriesToDispose
  );
  lhConveyor.position.set(laneCenterX, 0, CELL_COORDS.LH_LANE_Z);
  root.add(lhConveyor);

  const rhConveyor = buildConveyorSegment(
    laneLength,
    1.1,
    CELL_COORDS.BELT_TOP_Y,
    mats,
    geometriesToDispose
  );
  rhConveyor.position.set(laneCenterX, 0, CELL_COORDS.RH_LANE_Z);
  root.add(rhConveyor);

  // Lane Edge Color Markers
  const markerGeo = new THREE.BoxGeometry(2.4, 0.04, 0.02);
  geometriesToDispose.push(markerGeo);
  const lhStripeMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4 });
  const rhStripeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.4 });
  localMaterialsToDispose.push(lhStripeMat, rhStripeMat);
  const lhMarker = new THREE.Mesh(markerGeo, lhStripeMat);
  lhMarker.position.set(6.2, CELL_COORDS.BELT_TOP_Y + 0.03, CELL_COORDS.LH_LANE_Z - 0.61);
  root.add(lhMarker);
  const rhMarker = new THREE.Mesh(markerGeo, rhStripeMat);
  rhMarker.position.set(6.2, CELL_COORDS.BELT_TOP_Y + 0.03, CELL_COORDS.RH_LANE_Z + 0.61);
  root.add(rhMarker);

  // Microcontroller Cabinet (x = 3.0, z = +2.75)
  const mcuGroup = new THREE.Group();
  mcuGroup.position.set(3.0, 0, 2.75);

  const pedGeo = new THREE.BoxGeometry(0.42, 0.72, 0.42);
  const cabGeo = new THREE.BoxGeometry(0.82, 1.15, 0.62);
  const cabDoorGeo = new THREE.BoxGeometry(0.76, 1.05, 0.04);
  const screenGeo = new THREE.PlaneGeometry(0.52, 0.38);
  const conduitGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.35, 10);
  conduitGeo.rotateX(Math.PI / 2);
  geometriesToDispose.push(pedGeo, cabGeo, cabDoorGeo, screenGeo, conduitGeo);

  const ped = new THREE.Mesh(pedGeo, mats.steelDark);
  ped.position.y = 0.36;
  ped.castShadow = true;
  mcuGroup.add(ped);

  const cab = new THREE.Mesh(cabGeo, mats.cabinetPaint);
  cab.position.y = 1.28;
  cab.castShadow = true;
  mcuGroup.add(cab);

  const cabDoor = new THREE.Mesh(cabDoorGeo, mats.steelDark);
  cabDoor.position.set(0, 1.28, -0.31);
  mcuGroup.add(cabDoor);

  const screenFront = new THREE.Mesh(screenGeo, mats.mcuScreen);
  screenFront.position.set(0, 1.48, 0.315);
  mcuGroup.add(screenFront);

  const conduit = new THREE.Mesh(conduitGeo, mats.steelDark);
  conduit.position.set(0.3, 0.45, -1.35);
  mcuGroup.add(conduit);

  const poleGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.28, 10);
  const lightSegGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.11, 16);
  geometriesToDispose.push(poleGeo, lightSegGeo);
  const stackPole = new THREE.Mesh(poleGeo, mats.aluminum);
  stackPole.position.set(0.24, 1.98, 0);
  mcuGroup.add(stackPole);

  const greenMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x059669,
    emissiveIntensity: 0.4,
    roughness: 0.3,
  });
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.25,
    roughness: 0.3,
  });
  const redMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xb91c1c,
    emissiveIntensity: 0.15,
    roughness: 0.3,
  });
  localMaterialsToDispose.push(greenMat, amberMat, redMat);

  const greenLight = new THREE.Mesh(lightSegGeo, greenMat);
  greenLight.position.set(0.24, 2.16, 0);
  const amberLight = new THREE.Mesh(lightSegGeo, amberMat);
  amberLight.position.set(0.24, 2.28, 0);
  const redLight = new THREE.Mesh(lightSegGeo, redMat);
  redLight.position.set(0.24, 2.4, 0);
  mcuGroup.add(greenLight, amberLight, redLight);

  root.add(mcuGroup);

  // Servo Motor + Rotating Shaft Diverter (x = 3.4, z = 0)
  const servoMountGroup = new THREE.Group();
  servoMountGroup.position.set(CELL_COORDS.DIVERTER_X, 0, 0);

  const motorBodyGeo = new THREE.BoxGeometry(0.32, 0.36, 0.32);
  const encoderCapGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.12, 16);
  const shaftGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.56, 16);
  const hubGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.1, 18);
  geometriesToDispose.push(motorBodyGeo, encoderCapGeo, shaftGeo, hubGeo);

  const servoArch = buildGantryBridge(1.65, 2.05, mats, geometriesToDispose);
  servoMountGroup.add(servoArch);

  const motorBody = new THREE.Mesh(motorBodyGeo, mats.servoHousing);
  motorBody.position.set(0, 1.78, 0);
  motorBody.castShadow = true;
  servoMountGroup.add(motorBody);

  const encoderCap = new THREE.Mesh(encoderCapGeo, mats.copperCoil);
  encoderCap.position.set(0, 2.0, 0);
  servoMountGroup.add(encoderCap);

  const servoShaft = new THREE.Mesh(shaftGeo, mats.steelBright);
  servoShaft.position.set(0, 1.38, 0);
  servoMountGroup.add(servoShaft);

  const diverterPivot = new THREE.Group();
  diverterPivot.position.set(0, CELL_COORDS.BELT_TOP_Y + 0.12, 0);

  const hub = new THREE.Mesh(hubGeo, mats.steelBright);
  diverterPivot.add(hub);

  const armGeo = new THREE.BoxGeometry(1.15, 0.16, 0.09);
  const bumperGeo = new THREE.BoxGeometry(1.08, 0.13, 0.12);
  geometriesToDispose.push(armGeo, bumperGeo);

  const armMesh = new THREE.Mesh(armGeo, mats.safetyYellow);
  armMesh.position.set(0.55, 0, 0);
  armMesh.castShadow = true;
  diverterPivot.add(armMesh);

  const bumper = new THREE.Mesh(bumperGeo, mats.steelDark);
  bumper.position.set(0.56, 0, 0);
  diverterPivot.add(bumper);

  servoMountGroup.add(diverterPivot);
  root.add(servoMountGroup);

  // 6. STAGE 4: FINAL DECISION LOGIC ARCH (x = 7.8) + LH/RH COLLECTION TRAY (x = 10.55)
  const decisionArch = buildGantryBridge(4.4, 2.25, mats, geometriesToDispose);
  decisionArch.position.set(CELL_COORDS.STAGE4_DECISION_X, 0, 0);
  root.add(decisionArch);

  const decisionLightGeo = new THREE.BoxGeometry(0.22, 0.16, 2.0);
  geometriesToDispose.push(decisionLightGeo);
  const decisionGateMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0x334155,
    emissiveIntensity: 0.2,
    roughness: 0.35,
  });
  localMaterialsToDispose.push(decisionGateMat);
  const decisionGateLight = new THREE.Mesh(decisionLightGeo, decisionGateMat);
  decisionGateLight.position.set(CELL_COORDS.STAGE4_DECISION_X, 2.12, 0);
  root.add(decisionGateLight);

  // Attached LH / RH Component Collection Tray
  const passTrayGroup = new THREE.Group();
  passTrayGroup.position.set(CELL_COORDS.PASS_TRAY_X, 0, 0);

  const chuteGeo = new THREE.BoxGeometry(0.65, 0.04, 1.06);
  const chuteRailGeo = new THREE.BoxGeometry(0.65, 0.08, 0.04);
  geometriesToDispose.push(chuteGeo, chuteRailGeo);
  for (const laneZ of [CELL_COORDS.LH_LANE_Z, CELL_COORDS.RH_LANE_Z]) {
    const chute = new THREE.Mesh(chuteGeo, mats.steelBright);
    chute.position.set(-0.82, 0.87, laneZ);
    chute.rotation.z = -0.34;
    chute.receiveShadow = true;
    passTrayGroup.add(chute);

    for (const side of [-0.54, 0.54]) {
      const cRail = new THREE.Mesh(chuteRailGeo, mats.aluminum);
      cRail.position.set(-0.82, 0.91, laneZ + side);
      cRail.rotation.z = -0.34;
      passTrayGroup.add(cRail);
    }
  }

  const trayW = 1.68;
  const trayD = 4.28;
  const trayFloorY = 0.5;
  const trayWallH = 0.36;

  const trayBaseGeo = new THREE.BoxGeometry(trayW, 0.08, trayD);
  const trayWallLRGeo = new THREE.BoxGeometry(trayW, trayWallH, 0.07);
  const trayWallFBGeo = new THREE.BoxGeometry(0.07, trayWallH, trayD);
  const trayDividerGeo = new THREE.BoxGeometry(trayW - 0.14, 0.28, 0.06);
  const trayTrimLRGeo = new THREE.BoxGeometry(trayW + 0.06, 0.06, 0.09);
  const trayTrimFBGeo = new THREE.BoxGeometry(0.09, 0.06, trayD + 0.06);
  const trayLegGeo = new THREE.BoxGeometry(0.08, trayFloorY, 0.08);
  const trayFootGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.04, 12);
  geometriesToDispose.push(
    trayBaseGeo,
    trayWallLRGeo,
    trayWallFBGeo,
    trayDividerGeo,
    trayTrimLRGeo,
    trayTrimFBGeo,
    trayLegGeo,
    trayFootGeo
  );

  const trayBase = new THREE.Mesh(trayBaseGeo, mats.passBin);
  trayBase.position.y = trayFloorY;
  trayBase.receiveShadow = true;
  passTrayGroup.add(trayBase);

  const trayDivider = new THREE.Mesh(trayDividerGeo, mats.aluminum);
  trayDivider.position.set(0, trayFloorY + 0.16, 0);
  passTrayGroup.add(trayDivider);

  for (const sz of [-trayD / 2 + 0.035, trayD / 2 - 0.035]) {
    const w = new THREE.Mesh(trayWallLRGeo, mats.passBin);
    w.position.set(0, trayFloorY + trayWallH / 2, sz);
    w.castShadow = true;
    passTrayGroup.add(w);

    const trim = new THREE.Mesh(trayTrimLRGeo, mats.passTrim);
    trim.position.set(0, trayFloorY + trayWallH + 0.02, sz);
    passTrayGroup.add(trim);
  }
  for (const sx of [-trayW / 2 + 0.035, trayW / 2 - 0.035]) {
    const w = new THREE.Mesh(trayWallFBGeo, mats.passBin);
    w.position.set(sx, trayFloorY + trayWallH / 2, 0);
    w.castShadow = true;
    passTrayGroup.add(w);

    const trim = new THREE.Mesh(trayTrimFBGeo, mats.passTrim);
    trim.position.set(sx, trayFloorY + trayWallH + 0.02, 0);
    passTrayGroup.add(trim);
  }

  for (const lx of [-trayW / 2 + 0.14, trayW / 2 - 0.14]) {
    for (const lz of [-trayD / 2 + 0.25, trayD / 2 - 0.25]) {
      const leg = new THREE.Mesh(trayLegGeo, mats.aluminum);
      leg.position.set(lx, trayFloorY / 2, lz);
      leg.castShadow = true;
      passTrayGroup.add(leg);

      const foot = new THREE.Mesh(trayFootGeo, mats.steelDark);
      foot.position.set(lx, 0.02, lz);
      passTrayGroup.add(foot);
    }
  }
  root.add(passTrayGroup);

  // 3D Label Anchors matching updated architecture
  const labelAnchors: LabelAnchor[] = [
    {
      id: 'lbl-prox',
      title: 'Proximity Sensor',
      subtitle: 'Object Detection Trigger',
      stageNum: 1,
      position: new THREE.Vector3(CELL_COORDS.PROXIMITY_SENSOR_X, 1.55, 0),
    },
    {
      id: 'lbl-cam1',
      title: 'Camera 1 (Quality)',
      subtitle: 'OpenCV ROI & Defect Check',
      stageNum: 1,
      position: new THREE.Vector3(CELL_COORDS.STAGE1_CAM1_X, 2.95, 0),
    },
    {
      id: 'lbl-reject-servo',
      title: 'Reject Mechanism',
      subtitle: 'Quality NOT OK Diverter',
      stageNum: 1,
      position: new THREE.Vector3(CELL_COORDS.STAGE1_REJECT_X, 1.75, -1.65),
    },
    {
      id: 'lbl-reject-bin',
      title: 'Reject Bin',
      subtitle: 'NOT OK Containment',
      stageNum: 1,
      position: new THREE.Vector3(CELL_COORDS.REJECT_BIN_X, 1.15, CELL_COORDS.REJECT_BIN_Z),
    },
    {
      id: 'lbl-cam2',
      title: 'Camera 2 (Classify)',
      subtitle: 'YOLO LH / RH Model',
      stageNum: 2,
      position: new THREE.Vector3(CELL_COORDS.STAGE2_CAM2_X, 3.08, 0.3),
    },
    {
      id: 'lbl-manual',
      title: 'Manual Verification',
      subtitle: 'Hold / Operator Confirm',
      stageNum: 2,
      position: new THREE.Vector3(CELL_COORDS.STAGE2_HOLD_X + 0.35, 1.65, CELL_COORDS.MANUAL_HOLD_Z - 0.55),
    },
    {
      id: 'lbl-mcu',
      title: 'Microcontroller',
      subtitle: 'Sorting Command Ctrl',
      stageNum: 3,
      position: new THREE.Vector3(3.0, 1.95, 3.2),
    },
    {
      id: 'lbl-diverter',
      title: 'LH/RH Servo Diverter',
      subtitle: 'Mechanical Sorting Shaft',
      stageNum: 3,
      position: new THREE.Vector3(CELL_COORDS.DIVERTER_X, 2.58, -0.25),
    },
    {
      id: 'lbl-lh-lane',
      title: 'LH Sorting Lane',
      subtitle: 'LH Collection Channel',
      stageNum: 3,
      position: new THREE.Vector3(6.2, 1.45, CELL_COORDS.LH_LANE_Z - 0.65),
    },
    {
      id: 'lbl-rh-lane',
      title: 'RH Sorting Lane',
      subtitle: 'RH Collection Channel',
      stageNum: 3,
      position: new THREE.Vector3(6.2, 1.45, CELL_COORDS.RH_LANE_Z + 0.65),
    },
    {
      id: 'lbl-decision-gate',
      title: 'Final Decision Logic',
      subtitle: 'Quality + Classify + Sort',
      stageNum: 4,
      position: new THREE.Vector3(CELL_COORDS.STAGE4_DECISION_X, 2.55, 0),
    },
    {
      id: 'lbl-collection-tray',
      title: 'LH / RH Collection Area',
      subtitle: 'Qualified Outfeed Tray',
      stageNum: 4,
      position: new THREE.Vector3(CELL_COORDS.PASS_TRAY_X, 1.32, 0),
    },
  ];

  return {
    root,
    proximityLedLeft,
    proximityLedRight,
    proximityBeam,
    cam1Ring: cam1Assembly.ringMesh,
    cam1ScanCone: cam1Assembly.scanCone,
    cam1LaserPlane,
    rejectPusherArm,
    rejectServoShaft,
    cam2Ring: cam2Assembly.ringMesh,
    cam2ScanCone: cam2Assembly.scanCone,
    diverterPivot,
    servoShaft,
    decisionGateLight,
    stageZoneFrames,
    stackLights: {
      green: greenLight,
      amber: amberLight,
      red: redLight,
    },
    labelAnchors,
    dispose: () => {
      geometriesToDispose.forEach((g) => g.dispose());
      localMaterialsToDispose.forEach((m) => m.dispose());
    },
  };
}

export interface FoamPartVisual {
  group: THREE.Group;
  setSampleType: (type: SampleType) => void;
  setFoamKind: (kind: FoamMaterialType, sampleType: SampleType) => void;
  setVisibleDefect: (hasDefect: boolean) => void;
  dispose: () => void;
}

function createExtrudedBolsterGeometry(mirrorZ: boolean): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const s = mirrorZ ? -1 : 1;
  shape.moveTo(-0.42, -0.22 * s);
  shape.lineTo(0.36, -0.26 * s);
  shape.quadraticCurveTo(0.46, -0.18 * s, 0.44, 0.04 * s);
  shape.lineTo(0.34, 0.25 * s);
  shape.lineTo(0.08, 0.25 * s);
  shape.lineTo(0.02, 0.12 * s);
  shape.lineTo(-0.18, 0.14 * s);
  shape.lineTo(-0.24, 0.26 * s);
  shape.lineTo(-0.42, 0.2 * s);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

export function createFoamComponentVisual(
  mats: CellMaterialLibrary
): FoamPartVisual {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];

  const shadowGeo = new THREE.CircleGeometry(0.46, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  geometries.push(shadowGeo);
  const contactShadow = new THREE.Mesh(shadowGeo, mats.contactShadow);
  contactShadow.position.y = 0.01;
  group.add(contactShadow);

  const lhGeo = createExtrudedBolsterGeometry(false);
  const rhGeo = createExtrudedBolsterGeometry(true);
  const bossGeo = new THREE.CylinderGeometry(0.075, 0.09, 0.06, 14);
  const unkGeo = new THREE.DodecahedronGeometry(0.26, 0);
  geometries.push(lhGeo, rhGeo, bossGeo, unkGeo);

  const lhGroup = new THREE.Group();
  const lhBody = new THREE.Mesh(lhGeo, mats.foamLH);
  lhBody.position.y = 0.1;
  lhBody.castShadow = true;
  lhGroup.add(lhBody);
  const lhBoss = new THREE.Mesh(bossGeo, mats.foamLH);
  lhBoss.position.set(-0.2, 0.21, -0.08);
  lhGroup.add(lhBoss);

  const rhGroup = new THREE.Group();
  const rhBody = new THREE.Mesh(rhGeo, mats.foamRH);
  rhBody.position.y = 0.1;
  rhBody.castShadow = true;
  rhGroup.add(rhBody);
  const rhBoss = new THREE.Mesh(bossGeo, mats.foamRH);
  rhBoss.position.set(-0.2, 0.21, 0.08);
  rhGroup.add(rhBoss);

  const unknownGroup = new THREE.Group();
  const unkBody = new THREE.Mesh(unkGeo, mats.foamUnknown);
  unkBody.scale.set(1.25, 0.55, 0.95);
  unkBody.position.y = 0.13;
  unkBody.castShadow = true;
  unknownGroup.add(unkBody);

  group.add(lhGroup, rhGroup, unknownGroup);

  // Visible Surface Defect / Void Markers (shown when simulateVisibleDefect is enabled)
  const defectGroup = new THREE.Group();
  const voidGeo1 = new THREE.CylinderGeometry(0.065, 0.055, 0.04, 12);
  const voidGeo2 = new THREE.BoxGeometry(0.18, 0.035, 0.06);
  geometries.push(voidGeo1, voidGeo2);
  const voidMesh1 = new THREE.Mesh(voidGeo1, mats.defectPatch);
  voidMesh1.position.set(0.14, 0.195, -0.04);
  const voidMesh2 = new THREE.Mesh(voidGeo2, mats.defectPatch);
  voidMesh2.position.set(-0.08, 0.195, 0.05);
  voidMesh2.rotation.y = 0.45;
  defectGroup.add(voidMesh1, voidMesh2);
  defectGroup.visible = false;
  group.add(defectGroup);

  return {
    group,
    setSampleType: (type: SampleType) => {
      lhGroup.visible = type === 'LH';
      rhGroup.visible = type === 'RH';
      unknownGroup.visible = type === 'UNKNOWN';
    },
    setFoamKind: (kind: FoamMaterialType, sampleType: SampleType) => {
      const mat =
        kind === 'ACOUSTIC_NVH'
          ? mats.foamAcoustic
          : kind === 'EVA_SEAL'
          ? mats.foamEva
          : sampleType === 'RH'
          ? mats.foamRH
          : mats.foamLH;
      lhBody.material = mat;
      lhBoss.material = mat;
      rhBody.material = mat;
      rhBoss.material = mat;
      unkBody.material = kind === 'PU_BOLSTER' ? mats.foamUnknown : mat;

      if (kind === 'ACOUSTIC_NVH') {
        group.scale.set(1.08, 1.24, 1.08);
      } else if (kind === 'EVA_SEAL') {
        group.scale.set(0.93, 0.72, 0.92);
      } else {
        group.scale.set(1, 1, 1);
      }
    },
    setVisibleDefect: (hasDefect: boolean) => {
      defectGroup.visible = hasDefect;
    },
    dispose: () => {
      geometries.forEach((g) => g.dispose());
    },
  };
}
