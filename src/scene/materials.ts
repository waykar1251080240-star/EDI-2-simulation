import * as THREE from 'three';
import { ProceduralTextureSet } from './textures';

export interface CellMaterialLibrary {
  floor: THREE.MeshStandardMaterial;
  aluminum: THREE.MeshStandardMaterial;
  steelDark: THREE.MeshStandardMaterial;
  steelBright: THREE.MeshStandardMaterial;
  safetyYellow: THREE.MeshStandardMaterial;
  cabinetPaint: THREE.MeshStandardMaterial;
  conveyorBelt: THREE.MeshStandardMaterial;
  cameraBody: THREE.MeshStandardMaterial;
  cameraLens: THREE.MeshPhysicalMaterial;
  ledRingOff: THREE.MeshStandardMaterial;
  ledRingOn: THREE.MeshStandardMaterial;
  uvRingOff: THREE.MeshStandardMaterial;
  uvRingOn: THREE.MeshStandardMaterial;
  servoHousing: THREE.MeshStandardMaterial;
  copperCoil: THREE.MeshStandardMaterial;
  foamLH: THREE.MeshStandardMaterial;
  foamRH: THREE.MeshStandardMaterial;
  foamUnknown: THREE.MeshStandardMaterial;
  foamAcoustic: THREE.MeshStandardMaterial;
  foamEva: THREE.MeshStandardMaterial;
  defectPatch: THREE.MeshStandardMaterial;
  sensorLedOff: THREE.MeshStandardMaterial;
  sensorLedOn: THREE.MeshStandardMaterial;
  rejectBin: THREE.MeshStandardMaterial;
  hazardTrim: THREE.MeshStandardMaterial;
  passBin: THREE.MeshStandardMaterial;
  passTrim: THREE.MeshStandardMaterial;
  mcuScreen: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

export function createCellMaterials(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): CellMaterialLibrary {
  const floor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.floorAlbedo,
    bumpMap: textures.floorBump,
    bumpScale: 0.015,
    roughness: 0.78,
    metalness: 0.08,
  });

  const aluminum = new THREE.MeshStandardMaterial({
    color: 0xb9c3ce,
    metalness: 0.84,
    roughness: 0.28,
  });

  const steelDark = new THREE.MeshStandardMaterial({
    color: 0x2a313b,
    metalness: 0.55,
    roughness: 0.52,
  });

  const steelBright = new THREE.MeshStandardMaterial({
    color: 0xd7dfe8,
    metalness: 0.92,
    roughness: 0.16,
  });

  const safetyYellow = new THREE.MeshStandardMaterial({
    color: 0xe59d16,
    metalness: 0.2,
    roughness: 0.42,
  });

  const cabinetPaint = new THREE.MeshStandardMaterial({
    color: 0x3b4654,
    metalness: 0.35,
    roughness: 0.48,
  });

  const conveyorBelt = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.beltAlbedo,
    roughness: 0.86,
    metalness: 0.05,
  });

  const cameraBody = new THREE.MeshStandardMaterial({
    color: 0x1c2430,
    metalness: 0.65,
    roughness: 0.32,
  });

  const cameraLens = new THREE.MeshPhysicalMaterial({
    color: 0x99d6ff,
    metalness: 0.05,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.78,
    transparent: true,
    opacity: isSoftwareGl ? 0.45 : 1,
    ior: 1.55,
    clearcoat: 1.0,
  });

  const ledRingOff = new THREE.MeshStandardMaterial({
    color: 0xd6e2ec,
    emissive: 0x1e293b,
    emissiveIntensity: 0.3,
    roughness: 0.35,
    metalness: 0.1,
  });

  const ledRingOn = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0xe0f2fe,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.0,
  });

  const uvRingOff = new THREE.MeshStandardMaterial({
    color: 0x60a5fa,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    metalness: 0.1,
  });

  const uvRingOn = new THREE.MeshStandardMaterial({
    color: 0x93c5fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.4,
    roughness: 0.2,
    metalness: 0.0,
  });

  const servoHousing = new THREE.MeshStandardMaterial({
    color: 0x171b21,
    metalness: 0.68,
    roughness: 0.38,
  });

  const copperCoil = new THREE.MeshStandardMaterial({
    color: 0xb87333,
    metalness: 0.88,
    roughness: 0.25,
  });

  const foamLH = new THREE.MeshStandardMaterial({
    color: 0x3b424c,
    bumpMap: textures.foamBump,
    bumpScale: 0.025,
    roughness: 0.92,
    metalness: 0.0,
  });

  const foamRH = new THREE.MeshStandardMaterial({
    color: 0x454d59,
    bumpMap: textures.foamBump,
    bumpScale: 0.025,
    roughness: 0.92,
    metalness: 0.0,
  });

  const foamUnknown = new THREE.MeshStandardMaterial({
    color: 0x625649,
    bumpMap: textures.foamBump,
    bumpScale: 0.03,
    roughness: 0.95,
    metalness: 0.0,
  });

  const foamAcoustic = new THREE.MeshStandardMaterial({
    color: 0x263b4f,
    bumpMap: textures.foamBump,
    bumpScale: 0.038,
    roughness: 0.96,
    metalness: 0.0,
  });

  const foamEva = new THREE.MeshStandardMaterial({
    color: 0x737982,
    bumpMap: textures.foamBump,
    bumpScale: 0.012,
    roughness: 0.68,
    metalness: 0.04,
  });

  const defectPatch = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.55,
    roughness: 0.9,
    metalness: 0.0,
  });

  const sensorLedOff = new THREE.MeshStandardMaterial({
    color: 0x334155,
    emissive: 0x0f172a,
    emissiveIntensity: 0.2,
    roughness: 0.35,
  });

  const sensorLedOn = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  const rejectBin = new THREE.MeshStandardMaterial({
    color: 0x6b2024,
    roughness: 0.58,
    metalness: 0.32,
  });

  const hazardTrim = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.hazardStripe,
    roughness: 0.55,
    metalness: 0.15,
  });

  const passBin = new THREE.MeshStandardMaterial({
    color: 0x1e3a34,
    roughness: 0.52,
    metalness: 0.38,
  });

  const passTrim = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.4,
    metalness: 0.25,
  });

  const mcuScreen = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.mcuScreen,
    emissive: 0x0e334d,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.1,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    color: 0x05070a,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const all = [
    floor,
    aluminum,
    steelDark,
    steelBright,
    safetyYellow,
    cabinetPaint,
    conveyorBelt,
    cameraBody,
    cameraLens,
    ledRingOff,
    ledRingOn,
    uvRingOff,
    uvRingOn,
    servoHousing,
    copperCoil,
    foamLH,
    foamRH,
    foamUnknown,
    foamAcoustic,
    foamEva,
    defectPatch,
    sensorLedOff,
    sensorLedOn,
    rejectBin,
    hazardTrim,
    passBin,
    passTrim,
    mcuScreen,
    contactShadow,
  ];

  return {
    floor,
    aluminum,
    steelDark,
    steelBright,
    safetyYellow,
    cabinetPaint,
    conveyorBelt,
    cameraBody,
    cameraLens,
    ledRingOff,
    ledRingOn,
    uvRingOff,
    uvRingOn,
    servoHousing,
    copperCoil,
    foamLH,
    foamRH,
    foamUnknown,
    foamAcoustic,
    foamEva,
    defectPatch,
    sensorLedOff,
    sensorLedOn,
    rejectBin,
    hazardTrim,
    passBin,
    passTrim,
    mcuScreen,
    contactShadow,
    dispose: () => {
      all.forEach((m) => m.dispose());
    },
  };
}
