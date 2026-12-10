import * as THREE from 'three';

export interface ProceduralTextureSet {
  floorAlbedo: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  beltAlbedo: THREE.CanvasTexture;
  foamBump: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  mcuScreen: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  // 1. Concrete shop floor with subtle slab seams
  const floorCanvas = document.createElement('canvas');
  floorCanvas.width = 512;
  floorCanvas.height = 512;
  const fctx = floorCanvas.getContext('2d')!;
  fctx.fillStyle = '#1b212a';
  fctx.fillRect(0, 0, 512, 512);

  // Subtle aggregate speckle
  for (let i = 0; i < 3200; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    const shade = 24 + (i % 14);
    fctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 12})`;
    fctx.fillRect(x, y, 2, 2);
  }

  // Expansion joint grid lines
  fctx.strokeStyle = '#12161c';
  fctx.lineWidth = 4;
  fctx.strokeRect(2, 2, 508, 508);
  fctx.lineWidth = 2;
  fctx.beginPath();
  fctx.moveTo(256, 0);
  fctx.lineTo(256, 512);
  fctx.moveTo(0, 256);
  fctx.lineTo(512, 256);
  fctx.stroke();

  const floorAlbedo = new THREE.CanvasTexture(floorCanvas);
  floorAlbedo.colorSpace = THREE.SRGBColorSpace;
  floorAlbedo.wrapS = THREE.RepeatWrapping;
  floorAlbedo.wrapT = THREE.RepeatWrapping;
  floorAlbedo.repeat.set(8, 6);
  floorAlbedo.anisotropy = maxAnisotropy;

  // Floor bump map
  const floorBumpCanvas = document.createElement('canvas');
  floorBumpCanvas.width = 256;
  floorBumpCanvas.height = 256;
  const fbctx = floorBumpCanvas.getContext('2d')!;
  fbctx.fillStyle = '#808080';
  fbctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2000; i++) {
    const x = (i * 53) % 256;
    const y = (i * 97) % 256;
    const v = 112 + (i % 32);
    fbctx.fillStyle = `rgb(${v},${v},${v})`;
    fbctx.fillRect(x, y, 2, 2);
  }
  const floorBump = new THREE.CanvasTexture(floorBumpCanvas);
  floorBump.wrapS = THREE.RepeatWrapping;
  floorBump.wrapT = THREE.RepeatWrapping;
  floorBump.repeat.set(8, 6);

  // 2. Conveyor belt texture with grip ribs
  const beltCanvas = document.createElement('canvas');
  beltCanvas.width = 256;
  beltCanvas.height = 256;
  const bctx = beltCanvas.getContext('2d')!;
  bctx.fillStyle = '#1b1f24';
  bctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 32) {
    bctx.fillStyle = '#252b33';
    bctx.fillRect(x, 8, 6, 240);
    bctx.fillStyle = '#121519';
    bctx.fillRect(x + 6, 8, 3, 240);
  }
  // Edge tracking strips
  bctx.fillStyle = '#2f3742';
  bctx.fillRect(0, 0, 256, 10);
  bctx.fillRect(0, 246, 256, 10);

  const beltAlbedo = new THREE.CanvasTexture(beltCanvas);
  beltAlbedo.colorSpace = THREE.SRGBColorSpace;
  beltAlbedo.wrapS = THREE.RepeatWrapping;
  beltAlbedo.wrapT = THREE.RepeatWrapping;
  beltAlbedo.repeat.set(6, 1);
  beltAlbedo.anisotropy = maxAnisotropy;

  // 3. Molded polyurethane foam micro-cell bump map
  const foamCanvas = document.createElement('canvas');
  foamCanvas.width = 256;
  foamCanvas.height = 256;
  const fmctx = foamCanvas.getContext('2d')!;
  fmctx.fillStyle = '#808080';
  fmctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4500; i++) {
    const x = (i * 41 + 13) % 256;
    const y = (i * 89 + 7) % 256;
    const r = i % 3 === 0 ? 2 : 1;
    const v = i % 2 === 0 ? 55 : 175;
    fmctx.fillStyle = `rgb(${v},${v},${v})`;
    fmctx.fillRect(x, y, r, r);
  }
  const foamBump = new THREE.CanvasTexture(foamCanvas);
  foamBump.wrapS = THREE.RepeatWrapping;
  foamBump.wrapT = THREE.RepeatWrapping;
  foamBump.repeat.set(3, 3);

  // 4. Industrial yellow/black hazard stripe
  const hazCanvas = document.createElement('canvas');
  hazCanvas.width = 256;
  hazCanvas.height = 64;
  const hctx = hazCanvas.getContext('2d')!;
  hctx.fillStyle = '#d99b0e';
  hctx.fillRect(0, 0, 256, 64);
  hctx.fillStyle = '#181a1f';
  for (let x = -64; x < 320; x += 48) {
    hctx.beginPath();
    hctx.moveTo(x, 0);
    hctx.lineTo(x + 24, 0);
    hctx.lineTo(x + 56, 64);
    hctx.lineTo(x + 32, 64);
    hctx.closePath();
    hctx.fill();
  }
  const hazardStripe = new THREE.CanvasTexture(hazCanvas);
  hazardStripe.colorSpace = THREE.SRGBColorSpace;
  hazardStripe.wrapS = THREE.RepeatWrapping;
  hazardStripe.wrapT = THREE.RepeatWrapping;
  hazardStripe.repeat.set(3, 1);
  hazardStripe.anisotropy = maxAnisotropy;

  // 5. Microcontroller / PLC HMI panel graphic
  const mcuCanvas = document.createElement('canvas');
  mcuCanvas.width = 256;
  mcuCanvas.height = 192;
  const mctx = mcuCanvas.getContext('2d')!;
  mctx.fillStyle = '#091622';
  mctx.fillRect(0, 0, 256, 192);
  mctx.strokeStyle = '#1e4e68';
  mctx.lineWidth = 4;
  mctx.strokeRect(8, 8, 240, 176);
  mctx.fillStyle = '#38bdf8';
  mctx.font = 'bold 18px monospace';
  mctx.fillText('CELL CTRL / MCU', 24, 38);
  mctx.fillStyle = '#94a3b8';
  mctx.font = '14px monospace';
  mctx.fillText('S1: CAM1 QUAL', 24, 70);
  mctx.fillText('S2: CAM2 YOLO', 24, 96);
  mctx.fillText('S3: LH/RH SERVO', 24, 122);
  mctx.fillStyle = '#10b981';
  mctx.fillText('MONITOR: ONLINE', 24, 158);
  const mcuScreen = new THREE.CanvasTexture(mcuCanvas);
  mcuScreen.colorSpace = THREE.SRGBColorSpace;
  mcuScreen.anisotropy = maxAnisotropy;

  return {
    floorAlbedo,
    floorBump,
    beltAlbedo,
    foamBump,
    hazardStripe,
    mcuScreen,
    dispose: () => {
      floorAlbedo.dispose();
      floorBump.dispose();
      beltAlbedo.dispose();
      foamBump.dispose();
      hazardStripe.dispose();
      mcuScreen.dispose();
    },
  };
}
