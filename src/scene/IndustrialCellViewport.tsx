import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CELL_COORDS, getStageIndex } from '../simulation/engine';
import { CameraPreset, SimulationState } from '../simulation/types';
import {
  buildIndustrialCell,
  createFoamComponentVisual,
  LabelAnchor,
} from './machinery';
import { createCellMaterials } from './materials';
import { createProceduralTextures } from './textures';

interface IndustrialCellViewportProps {
  simState: SimulationState;
  cameraPreset: CameraPreset;
  presetVersion: number;
  followFoam: boolean;
  followTriggerVersion: number;
  showLabels: boolean;
  onTick: (dt: number) => void;
  onFollowFoamChange?: (active: boolean) => void;
}

const CAMERA_PRESETS: Record<
  CameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  OVERVIEW: { pos: [0.6, 12.8, 21.6], target: [0.7, 1.0, 0.2] },
  STAGE_1: { pos: [-5.4, 4.9, 6.2], target: [-5.0, 1.2, 0.4] },
  STAGE_2: { pos: [0.6, 4.7, 5.8], target: [0.5, 1.2, -0.5] },
  STAGE_3: { pos: [4.6, 4.9, 6.6], target: [4.6, 1.2, 0.3] },
  STAGE_4: { pos: [9.3, 4.8, 6.5], target: [9.2, 1.0, 0.1] },
};

const _projVec = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetLook = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _panDelta = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _followGoal = new THREE.Vector3();
const _followDelta = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
}

export const IndustrialCellViewport: React.FC<IndustrialCellViewportProps> = ({
  simState,
  cameraPreset,
  presetVersion,
  followFoam,
  followTriggerVersion,
  showLabels,
  onTick,
  onFollowFoamChange,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const projectLabelsFnRef = useRef<(() => void) | null>(null);
  const [labelAnchors, setLabelAnchors] = useState<LabelAnchor[]>([]);
  const [webglError, setWebglError] = useState<string | null>(null);

  const simStateRef = useRef(simState);
  simStateRef.current = simState;

  const showLabelsRef = useRef(showLabels);
  showLabelsRef.current = showLabels;

  const followFoamRef = useRef(followFoam);
  followFoamRef.current = followFoam;

  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  const onFollowFoamChangeRef = useRef(onFollowFoamChange);
  onFollowFoamChangeRef.current = onFollowFoamChange;

  const cameraTransitionRef = useRef<{
    active: boolean;
    preset: CameraPreset;
  }>({ active: false, preset: cameraPreset });

  const followFocusSnapRef = useRef(false);

  useEffect(() => {
    if (presetVersion > 0) {
      cameraTransitionRef.current = {
        active: true,
        preset: cameraPreset,
      };
      followFocusSnapRef.current = false;
    }
  }, [cameraPreset, presetVersion]);

  useEffect(() => {
    if (followFoam && followTriggerVersion > 0) {
      cameraTransitionRef.current.active = false;
      followFocusSnapRef.current = true;
    }
  }, [followFoam, followTriggerVersion]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL rendering context could not be initialized.');
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context lost. Reload page to restore 3D viewport.');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(0x131820);
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(0x131820, 0.022);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const initialPreset = CAMERA_PRESETS.OVERVIEW;
    camera.position.set(...initialPreset.pos);

    const controls = new OrbitControls(camera, canvas);
    controls.target.set(...initialPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.08;
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minDistance = 1.6;
    controls.maxDistance = 30;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.screenSpacePanning = false;
    controls.update();

    const handleControlStart = () => {
      cameraTransitionRef.current.active = false;
      followFocusSnapRef.current = false;
    };
    controls.addEventListener('start', handleControlStart);

    // Keyboard navigation: WASD / Arrow keys move ahead/back/left/right; Q/E zoom
    const pressedKeys = new Set<string>();
    const navKeys = new Set([
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'KeyQ',
      'KeyE',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Equal',
      'Minus',
    ]);

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return;
      }
      if (navKeys.has(e.code)) {
        pressedKeys.add(e.code);
        cameraTransitionRef.current.active = false;
        followFocusSnapRef.current = false;
        if (
          e.code !== 'KeyQ' &&
          e.code !== 'KeyE' &&
          e.code !== 'Equal' &&
          e.code !== 'Minus'
        ) {
          if (followFoamRef.current) {
            onFollowFoamChangeRef.current?.(false);
          }
        }
        if (e.code.startsWith('Arrow')) {
          e.preventDefault();
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    // 3-Point Industrial Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x1e2530, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.9);
    keyLight.position.set(7, 14, 9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 38;
    keyLight.shadow.camera.left = -13;
    keyLight.shadow.camera.right = 13;
    keyLight.shadow.camera.top = 9;
    keyLight.shadow.camera.bottom = -9;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    rimLight.position.set(-10, 8, -9);
    scene.add(rimLight);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const textures = createProceduralTextures(maxAniso);
    const materials = createCellMaterials(textures, isSoftwareGl);
    const rig = buildIndustrialCell(materials);
    scene.add(rig.root);

    const foamPart = createFoamComponentVisual(materials);
    foamPart.group.visible = false;
    scene.add(foamPart.group);

    // Pool of up to 4 previously collected PASS foam sheets resting inside the LH/RH Collection Tray
    const collectedPool = Array.from({ length: 4 }, () => {
      const visual = createFoamComponentVisual(materials);
      visual.group.visible = false;
      scene.add(visual.group);
      return visual;
    });

    setLabelAnchors(rig.labelAnchors);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function updateSceneFromSim(dt: number) {
      const s = simStateRef.current;

      // Animate conveyor belt UV scrolling when simulation is running (unless stopped for capture)
      const isBeltStoppedForCam =
        s.activeStage === 'STAGE_1_QUALITY_INSPECTION' &&
        (s.quality.subStep === 'CAMERA_1_LED' ||
          s.quality.subStep === 'OPENCV_ROI_INFERENCE');
      if (s.status === 'RUNNING' && !isBeltStoppedForCam) {
        textures.beltAlbedo.offset.x -= dt * 0.65;
      }

      // Stage 1 Proximity Sensor LEDs & Beam
      const proxOn = s.quality.proximityTriggered;
      rig.proximityLedLeft.material = proxOn ? materials.sensorLedOn : materials.sensorLedOff;
      rig.proximityLedRight.material = proxOn ? materials.sensorLedOn : materials.sensorLedOff;
      (rig.proximityBeam.material as THREE.MeshBasicMaterial).opacity = proxOn ? 0.85 : 0.25;

      // Stage 1 Camera 1 (Quality Inspection) LED Ring, Scan Cone & Laser Plane
      const cam1On = s.quality.cam1LedOn;
      rig.cam1Ring.material = cam1On ? materials.ledRingOn : materials.ledRingOff;
      rig.cam1ScanCone.visible = cam1On;
      const isCam1Scanning =
        s.activeStage === 'STAGE_1_QUALITY_INSPECTION' &&
        s.quality.subStep === 'OPENCV_ROI_INFERENCE';
      rig.cam1LaserPlane.visible = isCam1Scanning;
      if (isCam1Scanning) {
        rig.cam1LaserPlane.position.x =
          CELL_COORDS.STAGE1_CAM1_X + Math.sin(s.totalElapsed * 7) * 0.24;
      }

      // Stage 1 Reject Pusher Mechanism
      const ext = s.quality.rejectArmExtension * 2.05;
      rig.rejectPusherArm.position.z = 0.22 + ext;
      rig.rejectServoShaft.rotation.z = s.quality.rejectArmExtension * Math.PI;

      // Stage 2 Camera 2 (YOLO LH/RH Classification) Controlled Lighting
      const cam2On = s.vision.ledIlluminated;
      rig.cam2Ring.material = cam2On ? materials.uvRingOn : materials.uvRingOff;
      rig.cam2ScanCone.visible = cam2On;

      // Stage 3 Mechanical Sorting Diverter Rotation & Servo Shaft Spin
      const servoRad = THREE.MathUtils.degToRad(s.sorting.currentServoAngleDeg);
      rig.diverterPivot.rotation.y = -servoRad;
      rig.servoShaft.rotation.y = -servoRad;

      // Stage 4 Final Decision Logic Gate Beacon
      const gateMat = rig.decisionGateLight.material as THREE.MeshStandardMaterial;
      if (s.activeStage === 'STAGE_4_DECISION' || (s.status === 'COMPLETED' && s.decision.outcome === 'PASS')) {
        gateMat.color.setHex(0x10b981);
        gateMat.emissive.setHex(0x059669);
        gateMat.emissiveIntensity = 1.4;
      } else if (s.decision.outcome === 'FAIL') {
        gateMat.color.setHex(0xef4444);
        gateMat.emissive.setHex(0xdc2626);
        gateMat.emissiveIntensity = 1.5;
      } else if (s.decision.outcome === 'ON_HOLD') {
        gateMat.color.setHex(0xf59e0b);
        gateMat.emissive.setHex(0xd97706);
        gateMat.emissiveIntensity = 1.2;
      } else {
        gateMat.color.setHex(0x334155);
        gateMat.emissive.setHex(0x334155);
        gateMat.emissiveIntensity = 0.2;
      }

      // Active Stage Zone Floor Highlighting
      const activeIdx = getStageIndex(s.activeStage);
      for (const idx of [1, 2, 3, 4]) {
        const frame = rig.stageZoneFrames[idx];
        const mat = frame.material as THREE.MeshBasicMaterial;
        if (idx === activeIdx) {
          mat.color.setHex(0xf59e0b);
          mat.opacity = 0.85;
        } else {
          mat.color.setHex(0x334155);
          mat.opacity = 0.35;
        }
      }

      // MCU Stack Light Status
      const greenMat = rig.stackLights.green.material as THREE.MeshStandardMaterial;
      const amberMat = rig.stackLights.amber.material as THREE.MeshStandardMaterial;
      const redMat = rig.stackLights.red.material as THREE.MeshStandardMaterial;
      greenMat.emissiveIntensity =
        s.decision.outcome === 'PASS' || s.status === 'RUNNING' ? 1.5 : 0.25;
      amberMat.emissiveIntensity =
        s.status === 'PAUSED' ||
        s.status === 'AWAITING_OPERATOR' ||
        s.decision.outcome === 'ON_HOLD'
          ? 1.7
          : 0.2;
      redMat.emissiveIntensity = s.decision.outcome === 'FAIL' ? 1.8 : 0.15;

      // Active Foam Component Placement & Visual State
      if (s.component) {
        foamPart.group.visible = true;
        foamPart.setSampleType(s.component.sampleType);
        foamPart.setFoamKind(s.component.foamKind, s.component.sampleType);
        foamPart.setVisibleDefect(s.component.hasVisibleDefect);
        foamPart.group.position.set(
          s.component.worldX,
          s.component.worldY,
          s.component.worldZ
        );
        foamPart.group.rotation.y = s.component.rotationY;
      } else {
        foamPart.group.visible = false;
      }

      // Render previously collected PASS foam components neatly stacked in LH/RH Collection Area
      const activeFinishedPassId =
        s.status === 'COMPLETED' && s.decision.outcome === 'PASS'
          ? s.component?.id
          : null;
      const priorPasses = s.history
        .filter((h) => h.finalResult === 'PASS' && h.id !== activeFinishedPassId)
        .slice(0, collectedPool.length);

      let lhStack = activeFinishedPassId && s.sorting.assignedLane === 'LH' ? 1 : 0;
      let rhStack = activeFinishedPassId && s.sorting.assignedLane === 'RH' ? 1 : 0;
      for (let i = 0; i < collectedPool.length; i++) {
        const slot = collectedPool[i];
        const entry = priorPasses[i];
        if (!entry) {
          slot.group.visible = false;
          continue;
        }
        const isLH = entry.lane !== 'RH';
        const stackIdx = isLH ? lhStack++ : rhStack++;
        const laneZ = isLH ? CELL_COORDS.LH_LANE_Z : CELL_COORDS.RH_LANE_Z;
        slot.group.visible = true;
        slot.setSampleType(entry.sampleType);
        slot.setFoamKind(entry.foamKind, entry.sampleType);
        slot.setVisibleDefect(false);
        slot.group.position.set(
          CELL_COORDS.PASS_TRAY_X + ((stackIdx % 2) * 0.08 - 0.04),
          CELL_COORDS.PASS_TRAY_FLOOR_Y + stackIdx * 0.21,
          laneZ
        );
        slot.group.rotation.y = (stackIdx % 2 === 0 ? 1 : -1) * 0.05;
      }
    }

    function updateKeyboardNavigation(dt: number) {
      if (pressedKeys.size === 0) return;

      camera.getWorldDirection(_camForward);
      _camForward.y = 0;
      if (_camForward.lengthSq() < 1e-6) {
        _camForward.set(0, 0, -1);
      } else {
        _camForward.normalize();
      }
      _camRight.crossVectors(_camForward, _worldUp).normalize();

      const moveSpeed = 7.5 * dt;
      _panDelta.set(0, 0, 0);

      if (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp')) {
        _panDelta.addScaledVector(_camForward, moveSpeed);
      }
      if (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown')) {
        _panDelta.addScaledVector(_camForward, -moveSpeed);
      }
      if (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight')) {
        _panDelta.addScaledVector(_camRight, moveSpeed);
      }
      if (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft')) {
        _panDelta.addScaledVector(_camRight, -moveSpeed);
      }

      if (_panDelta.lengthSq() > 0) {
        controls.target.add(_panDelta);
        camera.position.add(_panDelta);
        controls.target.x = THREE.MathUtils.clamp(controls.target.x, -12, 12);
        controls.target.z = THREE.MathUtils.clamp(controls.target.z, -8, 8);
      }

      const zoomIn = pressedKeys.has('KeyE') || pressedKeys.has('Equal');
      const zoomOut = pressedKeys.has('KeyQ') || pressedKeys.has('Minus');
      if (zoomIn || zoomOut) {
        _panDelta.subVectors(camera.position, controls.target);
        const dist = _panDelta.length();
        const factor = zoomIn ? 1 - 1.4 * dt : 1 + 1.4 * dt;
        const nextDist = THREE.MathUtils.clamp(
          dist * factor,
          controls.minDistance,
          controls.maxDistance
        );
        _panDelta.setLength(nextDist);
        camera.position.copy(controls.target).add(_panDelta);
      }
    }

    function updateFollowCamera(dt: number) {
      if (!followFoamRef.current) return;
      const comp = simStateRef.current.component;
      if (!comp) return;

      _followGoal.set(comp.worldX, comp.worldY + 0.24, comp.worldZ);
      const alpha = 1 - Math.exp(-6.5 * dt);

      if (followFocusSnapRef.current) {
        _targetCamPos.set(
          comp.worldX - 0.7,
          comp.worldY + 2.95,
          comp.worldZ + 4.9
        );
        controls.target.lerp(_followGoal, alpha);
        camera.position.lerp(_targetCamPos, alpha);

        if (
          controls.target.distanceTo(_followGoal) < 0.08 &&
          camera.position.distanceTo(_targetCamPos) < 0.14
        ) {
          followFocusSnapRef.current = false;
        }
      } else {
        _followDelta.subVectors(_followGoal, controls.target).multiplyScalar(alpha);
        controls.target.add(_followDelta);
        camera.position.add(_followDelta);
      }
    }

    function updateCameraTransition(dt: number) {
      if (!cameraTransitionRef.current.active) return;
      const preset = CAMERA_PRESETS[cameraTransitionRef.current.preset];
      _targetCamPos.set(...preset.pos);
      _targetLook.set(...preset.target);

      const alpha = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(_targetCamPos, alpha);
      controls.target.lerp(_targetLook, alpha);

      if (
        camera.position.distanceTo(_targetCamPos) < 0.04 &&
        controls.target.distanceTo(_targetLook) < 0.04
      ) {
        camera.position.copy(_targetCamPos);
        controls.target.copy(_targetLook);
        cameraTransitionRef.current.active = false;
      }
    }

    function updateProjectedLabels() {
      if (!showLabelsRef.current) return;
      const w = container?.clientWidth || window.innerWidth;
      const h = container?.clientHeight || window.innerHeight;

      for (const anchor of rig.labelAnchors) {
        const el = labelRefs.current[anchor.id];
        if (!el) continue;

        _projVec.copy(anchor.position).project(camera);
        if (_projVec.z > 1 || _projVec.z < -1) {
          el.style.opacity = '0';
          continue;
        }
        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = ((-_projVec.y + 1) / 2) * h;

        if (sx < 40 || sx > w - 40 || sy < 56 || sy > h - 90) {
          el.style.opacity = '0';
        } else {
          el.style.opacity = '1';
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.25, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      onTickRef.current(dt);
      updateKeyboardNavigation(dt);
      updateFollowCamera(dt);
      updateCameraTransition(dt);
      controls.update();
      updateSceneFromSim(dt);
      renderer.render(scene, camera);
      updateProjectedLabels();

      container?.setAttribute('data-cam-x', camera.position.x.toFixed(2));
      container?.setAttribute('data-cam-z', camera.position.z.toFixed(2));
      container?.setAttribute('data-target-x', controls.target.x.toFixed(2));
      container?.setAttribute('data-target-z', controls.target.z.toFixed(2));

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    projectLabelsFnRef.current = updateProjectedLabels;

    if (isSoftwareGl) {
      updateSceneFromSim(0.016);
      renderer.render(scene, camera);
      updateProjectedLabels();
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      projectLabelsFnRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);

      foamPart.dispose();
      collectedPool.forEach((slot) => slot.dispose());
      rig.dispose();
      materials.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  useEffect(() => {
    if (showLabels && labelAnchors.length > 0) {
      projectLabelsFnRef.current?.();
    }
  }, [showLabels, labelAnchors]);

  const activeStageNum = getStageIndex(simState.activeStage);

  return (
    <div className="relative w-full h-full select-none">
      <div
        ref={mountRef}
        data-testid="three-viewport"
        className="w-full h-full bg-[#131820]"
      />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0e1319] text-slate-200 p-6">
          <div className="max-w-md border border-slate-700 bg-[#151c26] p-6 rounded-lg text-center">
            <h2 className="font-display text-lg font-semibold text-amber-400">
              3D Viewport Unavailable
            </h2>
            <p className="mt-2 text-sm text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {showLabels && !webglError && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {labelAnchors.map((anchor) => {
            const isActive = anchor.stageNum === activeStageNum;
            return (
              <div
                key={anchor.id}
                ref={(el) => {
                  labelRefs.current[anchor.id] = el;
                }}
                style={{ opacity: 0 }}
                className={`absolute top-0 left-0 px-2 py-1 rounded border text-left transition-colors duration-150 ${
                  isActive
                    ? 'bg-[#171f2b]/95 border-amber-500/80 text-amber-100'
                    : 'bg-[#10161e]/90 border-slate-700/80 text-slate-200'
                }`}
              >
                <div className="text-[11px] font-semibold leading-tight whitespace-nowrap">
                  {anchor.title}
                </div>
                <div className="text-[10px] text-slate-400 leading-tight whitespace-nowrap">
                  {anchor.subtitle}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
