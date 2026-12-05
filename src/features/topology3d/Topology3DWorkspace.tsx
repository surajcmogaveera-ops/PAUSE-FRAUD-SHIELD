import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Layers, Pause, Play, RotateCcw, Shield } from 'lucide-react';
import { buildIntelligenceGraph } from '../../shared/intelligenceGraph.ts';
import type {
  ActiveSessionAnalysis,
  GraphNodeCategory,
  IntelligenceGraphNode,
  WorkspaceId,
} from '../../shared/types.ts';

interface Topology3DWorkspaceProps {
  activeSession: ActiveSessionAnalysis | null;
  onOpenWorkspace: (id: WorkspaceId) => void;
}

type CameraPresetId = 'overview' | 'core' | 'perimeter';

const CAMERA_PRESETS: Record<
  CameraPresetId,
  { label: string; position: [number, number, number]; target: [number, number, number] }
> = {
  overview: { label: 'Overview', position: [0, 7.5, 14.5], target: [0, 2.0, 0] },
  core: { label: 'Shield Core', position: [3.2, 3.8, 6.2], target: [0, 2.2, 0] },
  perimeter: { label: 'Perimeter', position: [-10.5, 9.5, 11.0], target: [0, 1.4, 0] },
};

const CATEGORY_COLORS: Record<GraphNodeCategory, number> = {
  source: 0x00e5ff,
  phrase: 0x38bdf8,
  tactic: 0xf59e0b,
  action: 0xf97316,
  url: 0x00d4ff,
  url_indicator: 0xff2a5f,
  risk: 0xff2a5f,
  precaution: 0x39ff14,
};

const CATEGORY_LABELS: Record<GraphNodeCategory, string> = {
  source: 'Input Source',
  phrase: 'Observed Phrase',
  tactic: 'Scam Tactic',
  action: 'Requested Action',
  url: 'URL Entity',
  url_indicator: 'URL Indicator',
  risk: 'Risk Verdict',
  precaution: 'Safe Next Step',
};

const DEFAULT_DEMO_SESSION: ActiveSessionAnalysis = {
  workspaceOrigin: 'message',
  title: 'Sample Digital Arrest & UPI Threat',
  channel: 'call_transcript',
  rawText:
    'CBI Inspector Sharma: Your Aadhaar parcel has illegal items. Stay on video call, do not tell anyone, pay Rs 45000 via upi://pay?pa=verify@okbank or face arrest.',
  contextNote: 'Caller claiming to be CBI officer',
  result: {
    risk_level: 'HIGH',
    risk_headline: 'High risk — pause before acting',
    summary:
      'Impersonates law enforcement with arrest pressure, secrecy instructions, and an urgent payment demand.',
    evidence_observed: ['Stay on video call', 'do not tell anyone', 'pay Rs 45000'],
    detected_patterns: [
      {
        pattern: 'Digital arrest impersonation',
        evidence: 'CBI Inspector Sharma... face arrest',
        explanation: 'Real police and CBI never conduct arrests or demand money over video calls.',
        source: 'both',
      },
      {
        pattern: 'Secrecy isolation tactic',
        evidence: 'do not tell anyone',
        explanation: 'Scammers demand secrecy so family members cannot warn you.',
        source: 'both',
      },
      {
        pattern: 'Urgent UPI transfer demand',
        evidence: 'upi://pay?pa=verify@okbank',
        explanation: 'Official investigations never collect bail or verification funds over UPI.',
        source: 'safety_check',
      },
    ],
    requested_actions: ['Remain on call', 'Transfer Rs 45000 via UPI'],
    avoid_actions: ['Do not send money', 'Do not stay on the call'],
    recommended_actions: [
      'Hang up immediately and speak with a trusted family member.',
      'Report the contact via cybercrime.gov.in or dial 1930.',
    ],
    unverified_assumptions: ['Caller identity unverified.'],
    confidence: 'HIGH',
    limitations: ['Text screening only.'],
    url_inspection: {
      detected_urls: ['upi://pay?pa=verify@okbank'],
      findings: ['Payment URI requests transfer to unverified handle verify@okbank'],
      note: 'Static text inspection only.',
    },
    analysis_source: 'ai_and_safety_checks',
    safety_notice: 'Always verify independently.',
  },
};

// Pre-allocated scratch helpers outside animation loop (zero per-frame allocations)
const _scratchVec = new THREE.Vector3();
const _scratchTarget = new THREE.Vector3();
const _scratchMat = new THREE.Matrix4();
const _scratchColor = new THREE.Color();

function createProceduralGridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#050914';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(0, 212, 255, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(57, 255, 20, 0.12)';
    ctx.lineWidth = 1;
    const step = 64;
    for (let i = step; i < 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    grad.addColorStop(0.55, 'rgba(0, 12, 24, 0.42)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildCompositeShieldCore(isSoftwareGl: boolean, riskColorHex: number): {
  group: THREE.Group;
  innerRing: THREE.Mesh;
  outerRing: THREE.Mesh;
  shieldPlate: THREE.Mesh;
  crystalShell: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.position.set(0, 0, 0);

  // 1. Lathe pedestal seated flush at y = 0
  const pedestalPoints = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(1.75, 0),
    new THREE.Vector2(1.68, 0.16),
    new THREE.Vector2(1.22, 0.24),
    new THREE.Vector2(1.12, 0.45),
    new THREE.Vector2(0.85, 0.56),
    new THREE.Vector2(0.01, 0.56),
  ];
  const pedestalGeo = new THREE.LatheGeometry(pedestalPoints, 32);
  pedestalGeo.computeTangents();
  const pedestalMat = new THREE.MeshStandardMaterial({
    color: 0x091628,
    metalness: 0.78,
    roughness: 0.42,
  });
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.castShadow = !isSoftwareGl;
  pedestal.receiveShadow = true;
  group.add(pedestal);

  // 2. Lower stabilizer neon collar
  const collarGeo = new THREE.TorusGeometry(1.38, 0.045, 16, 48);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x00d4ff,
    emissive: 0x006688,
    emissiveIntensity: 0.75,
    metalness: 0.85,
    roughness: 0.18,
  });
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.26;
  group.add(collar);

  // 3. Beveled hexagonal shield silhouette
  const shieldShape = new THREE.Shape();
  shieldShape.moveTo(0, 1.35);
  shieldShape.lineTo(1.02, 0.85);
  shieldShape.lineTo(0.86, -0.45);
  shieldShape.lineTo(0, -1.25);
  shieldShape.lineTo(-0.86, -0.45);
  shieldShape.lineTo(-1.02, 0.85);
  shieldShape.closePath();

  const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.26,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.06,
  });
  shieldGeo.center();
  shieldGeo.computeTangents();
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x0f2542,
    metalness: 0.88,
    roughness: 0.2,
  });
  const shieldPlate = new THREE.Mesh(shieldGeo, shieldMat);
  shieldPlate.position.y = 2.15;
  shieldPlate.castShadow = !isSoftwareGl;
  group.add(shieldPlate);

  // 4. Matte inner recessed core plate (contrasting roughness >= 0.25 delta)
  const coreGeo = new THREE.ExtrudeGeometry(shieldShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.02,
    bevelThickness: 0.02,
  });
  coreGeo.center();
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x030c18,
    metalness: 0.18,
    roughness: 0.76,
  });
  const innerCore = new THREE.Mesh(coreGeo, coreMat);
  innerCore.scale.set(0.72, 0.72, 1);
  innerCore.position.set(0, 2.15, 0.14);
  group.add(innerCore);

  // 5. Accent chevron emblem inside core
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 0.48);
  chevronShape.lineTo(0.42, 0.18);
  chevronShape.lineTo(0.26, -0.28);
  chevronShape.lineTo(0, -0.46);
  chevronShape.lineTo(-0.26, -0.28);
  chevronShape.lineTo(-0.42, 0.18);
  chevronShape.closePath();

  const emblemGeo = new THREE.ExtrudeGeometry(chevronShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.015,
    bevelThickness: 0.015,
  });
  emblemGeo.center();
  const emblemMat = new THREE.MeshStandardMaterial({
    color: riskColorHex,
    emissive: riskColorHex,
    emissiveIntensity: 0.55,
    metalness: 0.55,
    roughness: 0.25,
  });
  const emblem = new THREE.Mesh(emblemGeo, emblemMat);
  emblem.position.set(0, 2.15, 0.2);
  group.add(emblem);

  // 6. Optical crystal shield barrier shell
  const crystalGeo = new THREE.CylinderGeometry(1.36, 1.36, 2.95, 24, 1, true);
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: 0x38e8ff,
    metalness: 0.0,
    roughness: 0.08,
    transmission: isSoftwareGl ? 0 : 0.84,
    transparent: true,
    opacity: isSoftwareGl ? 0.22 : 0.9,
    ior: 1.52,
    thickness: 0.6,
    clearcoat: 1.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const crystalShell = new THREE.Mesh(crystalGeo, crystalMat);
  crystalShell.position.y = 2.15;
  crystalShell.renderOrder = 2;
  group.add(crystalShell);

  // 7. Inner orbital gyro ring
  const innerRingGeo = new THREE.TorusGeometry(1.75, 0.03, 12, 64);
  const innerRingMat = new THREE.MeshStandardMaterial({
    color: 0x39ff14,
    emissive: 0x1e8f0a,
    emissiveIntensity: 0.7,
    metalness: 0.82,
    roughness: 0.2,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.position.y = 2.15;
  innerRing.rotation.x = Math.PI / 3;
  group.add(innerRing);

  // 8. Outer orbital gyro ring
  const outerRingGeo = new THREE.TorusGeometry(2.22, 0.032, 12, 72);
  const outerRingMat = new THREE.MeshStandardMaterial({
    color: 0x00d4ff,
    emissive: 0x006688,
    emissiveIntensity: 0.65,
    metalness: 0.88,
    roughness: 0.16,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.position.y = 2.15;
  outerRing.rotation.y = Math.PI / 4;
  outerRing.rotation.x = -Math.PI / 5;
  group.add(outerRing);

  return { group, innerRing, outerRing, shieldPlate, crystalShell };
}

function buildCompositeNodeBeacon(
  node: IntelligenceGraphNode,
  position: THREE.Vector3,
  isSoftwareGl: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.position.copy(position);

  const colorHex = CATEGORY_COLORS[node.category] ?? 0x00d4ff;

  // Part 1: Matte metallic base ring
  const ringGeo = new THREE.TorusGeometry(0.46, 0.04, 10, 28);
  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x102845,
    metalness: 0.85,
    roughness: 0.24,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = Math.PI / 2;
  group.add(ring);

  // Part 2: Core faceted crystal
  const gemGeo = new THREE.OctahedronGeometry(0.32, 0);
  const gemMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.42,
    metalness: 0.35,
    roughness: 0.55,
  });
  const gem = new THREE.Mesh(gemGeo, gemMat);
  gem.position.y = 0.08;
  gem.castShadow = !isSoftwareGl;
  gem.layers.enable(1);
  gem.userData = { node };
  group.add(gem);

  // Part 3: Top sensor cap
  const capGeo = new THREE.CylinderGeometry(0.11, 0.18, 0.14, 12);
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    metalness: 0.9,
    roughness: 0.18,
  });
  const cap = new THREE.Mesh(capGeo, capMat);
  cap.position.y = 0.44;
  group.add(cap);

  return group;
}

export function Topology3DWorkspace({
  activeSession,
  onOpenWorkspace,
}: Topology3DWorkspaceProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const session = activeSession ?? DEFAULT_DEMO_SESSION;

  const graph = useMemo(() => buildIntelligenceGraph(session), [session]);

  const [selectedNode, setSelectedNode] = useState<IntelligenceGraphNode | null>(
    () => graph.nodes[0] ?? null,
  );
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPresetId>('overview');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const explodeTargetRef = useRef(0);
  const autoRotateRef = useRef(true);
  const cameraTransitionRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_PRESETS.overview.position),
    target: new THREE.Vector3(...CAMERA_PRESETS.overview.target),
  });

  useEffect(() => {
    explodeTargetRef.current = explodeFactor;
  }, [explodeFactor]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    setSelectedNode(graph.nodes[0] ?? null);
  }, [graph]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectPreset = (presetId: CameraPresetId) => {
    setActivePreset(presetId);
    const preset = CAMERA_PRESETS[presetId];
    cameraTransitionRef.current = {
      active: true,
      pos: new THREE.Vector3(...preset.position),
      target: new THREE.Vector3(...preset.target),
    };
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // Detect software WebGL cleanly
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 420);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050914);
    scene.fog = new THREE.FogExp2(0x050914, 0.026);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 120);
    camera.position.set(...CAMERA_PRESETS.overview.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.overview.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 4;
    controls.maxDistance = 26;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.addEventListener('start', () => {
      cameraTransitionRef.current.active = false;
    });

    // Studio 3-point + Hemisphere lighting
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x030a15, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.85);
    keyLight.position.set(8, 14, 9);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 36;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x39ff14, 0.85);
    rimLight.position.set(-10, 7, -9);
    scene.add(rimLight);

    // Ground plane + procedural cyber grid texture
    const gridTexture = createProceduralGridTexture();
    gridTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floorGeo = new THREE.PlaneGeometry(72, 72);
    const floorMat = new THREE.MeshStandardMaterial({
      map: gridTexture,
      roughness: 0.78,
      metalness: 0.25,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    floor.material.polygonOffset = true;
    floor.material.polygonOffsetFactor = 1;
    floor.material.polygonOffsetUnits = 1;
    scene.add(floor);

    // Soft radial contact shadow beneath Shield Core
    const contactShadowTexture = createContactShadowTexture();
    const shadowPlaneGeo = new THREE.PlaneGeometry(4.8, 4.8);
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: contactShadowTexture,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.01;
    scene.add(shadowPlane);

    // Instanced perimeter lattice beacons (48 nodes around outer ring)
    const instanceCount = 48;
    const pylonGeo = new THREE.CylinderGeometry(0.06, 0.1, 0.35, 8);
    const pylonMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.72,
      roughness: 0.28,
    });
    const perimeterInstances = new THREE.InstancedMesh(pylonGeo, pylonMat, instanceCount);
    for (let i = 0; i < instanceCount; i++) {
      const angle = (i / instanceCount) * Math.PI * 2;
      const radius = 10.5 + (i % 2) * 1.4;
      _scratchVec.set(Math.cos(angle) * radius, 0.175, Math.sin(angle) * radius);
      _scratchMat.makeTranslation(_scratchVec.x, _scratchVec.y, _scratchVec.z);
      perimeterInstances.setMatrixAt(i, _scratchMat);
      _scratchColor.setHex(i % 3 === 0 ? 0x39ff14 : 0x00d4ff);
      perimeterInstances.setColorAt(i, _scratchColor);
    }
    perimeterInstances.instanceMatrix.needsUpdate = true;
    if (perimeterInstances.instanceColor) perimeterInstances.instanceColor.needsUpdate = true;
    perimeterInstances.computeBoundingSphere();
    scene.add(perimeterInstances);

    // Build Composite Shield Core
    const riskHex =
      session.result.risk_level === 'HIGH'
        ? 0xff2a5f
        : session.result.risk_level === 'NEEDS_CAUTION'
          ? 0xf59e0b
          : 0x39ff14;
    const shieldCore = buildCompositeShieldCore(isSoftwareGl, riskHex);
    scene.add(shieldCore.group);

    // Position Graph Nodes in concentric 3D rings around Shield Core
    const nodeGroups: {
      group: THREE.Group;
      basePos: THREE.Vector3;
      radialDir: THREE.Vector3;
      phase: number;
    }[] = [];

    const nonRiskNodes = graph.nodes;
    const totalNodes = Math.max(nonRiskNodes.length, 1);

    nonRiskNodes.forEach((node, idx) => {
      const tier = idx % 2 === 0 ? 4.4 : 6.4;
      const angle = (idx / totalNodes) * Math.PI * 2;
      const yBase = 1.6 + (idx % 3) * 0.75;
      const basePos = new THREE.Vector3(
        Math.cos(angle) * tier,
        yBase,
        Math.sin(angle) * tier,
      );
      const radialDir = new THREE.Vector3(Math.cos(angle), 0.25, Math.sin(angle)).normalize();
      const nodeBeacon = buildCompositeNodeBeacon(node, basePos, isSoftwareGl);
      scene.add(nodeBeacon);
      nodeGroups.push({ group: nodeBeacon, basePos, radialDir, phase: idx * 0.7 });

      // Energy conduit tube back to Shield Core
      const midPoint = basePos.clone().multiplyScalar(0.5);
      midPoint.y += 0.45;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 2.15, 0),
        midPoint,
        basePos.clone(),
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.018, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: CATEGORY_COLORS[node.category] ?? 0x00d4ff,
        transparent: true,
        opacity: 0.35,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      scene.add(tube);
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster for node click selection (restricted to layer 1)
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      if (hits.length > 0) {
        const hitNode = hits[0].object.userData?.node as IntelligenceGraphNode | undefined;
        if (hitNode) {
          setSelectedNode(hitNode);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 420);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // Animation loop with software-WebGL afterDraw pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let currentExplode = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed || document.hidden) return;
      const dt = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      // Exponential damping for exploded view & camera presets
      const dampAlpha = 1 - Math.exp(-7 * dt);
      currentExplode = THREE.MathUtils.lerp(currentExplode, explodeTargetRef.current, dampAlpha);

      shieldCore.crystalShell.position.y = 2.15 + currentExplode * 0.95;
      shieldCore.shieldPlate.position.y = 2.15 + currentExplode * 0.35;

      if (!prefersReducedMotion && autoRotateRef.current) {
        shieldCore.innerRing.rotation.z += dt * 0.55;
        shieldCore.outerRing.rotation.z -= dt * 0.38;
        shieldCore.shieldPlate.rotation.y = Math.sin(elapsed * 0.65) * 0.18;
      }

      for (const item of nodeGroups) {
        const hoverOffset = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.4 + item.phase) * 0.12;
        _scratchVec
          .copy(item.basePos)
          .addScaledVector(item.radialDir, currentExplode * 2.4);
        _scratchVec.y += hoverOffset;
        item.group.position.copy(_scratchVec);
      }

      if (cameraTransitionRef.current.active) {
        const camDamp = 1 - Math.exp(-6 * dt);
        camera.position.lerp(cameraTransitionRef.current.pos, camDamp);
        _scratchTarget.copy(controls.target).lerp(cameraTransitionRef.current.target, camDamp);
        controls.target.copy(_scratchTarget);
        if (camera.position.distanceTo(cameraTransitionRef.current.pos) < 0.04) {
          cameraTransitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const handleVisibilityChange = () => {
      if (!document.hidden && !disposed) {
        clock.getDelta();
        tick();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      envTarget.dispose();
      gridTexture.dispose();
      contactShadowTexture.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });

      renderer.dispose();
    };
  }, [graph, session.result.risk_level]);

  return (
    <div className="space-y-4">
      <div className="relative w-full h-[calc(100vh-11rem)] min-h-[540px] rounded-2xl overflow-hidden border border-[#00D4FF]/25 bg-[#060C18]">
        {/* Isolated WebGL canvas container (zero sibling React HUD elements inside) */}
        <div ref={mountRef} className="w-full h-full" />

        {/* Minimal Top-Left Context Header (Solid dark rgba, zero backdrop-filter over WebGL) */}
        <div
          className="absolute top-4 left-4 z-10 max-w-sm rounded-xl border border-[#00D4FF]/25 px-4 py-3 pointer-events-auto"
          style={{ backgroundColor: 'rgba(3, 10, 22, 0.92)' }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-[#38E8FF]">
            <Shield className="w-3.5 h-3.5 text-[#39FF14]" aria-hidden="true" />
            <span>3D Threat Topology</span>
          </div>
          <h1 className="mt-1 text-base sm:text-lg font-semibold text-white truncate">
            {session.title}
          </h1>
          <p className="mt-0.5 text-xs text-slate-300">
            {activeSession
              ? 'Live evidence mapped around the protective core. Click any node to inspect.'
              : 'Showing sample Digital Arrest threat topology. Run a check to map your own message.'}
          </p>
          {!activeSession && (
            <button
              type="button"
              onClick={() => onOpenWorkspace('message')}
              className="mt-2.5 px-3 py-1.5 text-xs font-semibold text-slate-950 bg-gradient-to-r from-[#00D4FF] to-[#39FF14] rounded-lg"
            >
              Analyze a message
            </button>
          )}
        </div>

        {/* Selected Node Detail Card (Bottom-Left above dock only when a node is selected) */}
        {selectedNode && (
          <div
            className="hidden md:block absolute top-4 right-4 z-10 w-72 rounded-xl border border-[#00D4FF]/25 p-4 pointer-events-auto"
            style={{ backgroundColor: 'rgba(3, 10, 22, 0.92)' }}
          >
            <span className="text-[11px] font-semibold tracking-wider text-[#39FF14] uppercase">
              {CATEGORY_LABELS[selectedNode.category]}
            </span>
            <h2 className="mt-1 text-sm font-semibold text-white">{selectedNode.label}</h2>
            <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">{selectedNode.detail}</p>
          </div>
        )}

        {contextLost && (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center p-6 text-center"
            style={{ backgroundColor: 'rgba(2, 8, 16, 0.96)' }}
          >
            <p className="text-base font-semibold text-white">3D graphics context paused</p>
            <p className="mt-1 text-sm text-slate-300">
              Your browser reclaimed the WebGL context. Reload or select another workspace.
            </p>
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock */}
        <div
          className="absolute left-1/2 -translate-x-1/2 bottom-4 z-10 w-[min(900px,94%)] pointer-events-auto"
        >
          <div className="flex justify-center mb-1.5">
            <button
              type="button"
              onClick={() => setDockCollapsed((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-[#00D4FF]/25 text-xs font-medium text-[#38E8FF] hover:text-[#38E8FF]"
              style={{ backgroundColor: 'rgba(3, 10, 22, 0.94)' }}
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Show Controls (H)</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Hide Controls (H)</span>
                </>
              )}
            </button>
          </div>

          {!dockCollapsed && (
            <div
              className="rounded-xl border border-[#00D4FF]/25 px-4 py-3 flex flex-wrap items-center justify-between gap-4"
              style={{ backgroundColor: 'rgba(3, 10, 22, 0.94)' }}
            >
              {/* Camera View Presets */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((presetId) => (
                  <button
                    key={presetId}
                    type="button"
                    onClick={() => handleSelectPreset(presetId)}
                    className={`px-3 py-1.5 min-h-[34px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      activePreset === presetId
                        ? 'bg-[#00D4FF]/20 border-[#39FF14]/65 text-white'
                        : 'bg-slate-900 border-[#00D4FF]/25 text-slate-300 hover:text-white'
                    }`}
                  >
                    {CAMERA_PRESETS[presetId].label}
                  </button>
                ))}
              </div>

              {/* Exploded Layer Separation Slider */}
              <label className="flex items-center gap-2.5 text-xs text-slate-300">
                <Layers className="w-3.5 h-3.5 text-[#38E8FF]" aria-hidden="true" />
                <span className="whitespace-nowrap">Explode Layers</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={explodeFactor}
                  onChange={(e) => setExplodeFactor(Number(e.target.value))}
                  aria-label="Explode 3D threat topology layers"
                  className="w-24 sm:w-32 accent-[#39FF14]"
                />
              </label>

              {/* Motion & Reset Actions */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoRotate((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-medium text-[#38E8FF] bg-slate-900 border border-[#00D4FF]/25 rounded-lg whitespace-nowrap"
                >
                  {autoRotate ? (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause Orbit</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Resume Orbit</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExplodeFactor(0);
                    handleSelectPreset('overview');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-xs font-medium text-slate-200 bg-slate-900 border border-[#00D4FF]/25 rounded-lg whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-[#39FF14]" aria-hidden="true" />
                  <span>Reset View</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
