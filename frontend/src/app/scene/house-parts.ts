import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Point = [number, number];
type Size = [number, number, number];

/** Размеры условные, пропорции настоящего птичника: длинный, низкий, с двускатной крышей. */
export const HOUSE = {
  length: 30,
  width: 10,
  wall: 3.5,
  ridge: 6,
  /** Толщина стен и крыши и свес карниза: по ним видно, что здание капитальное. */
  thickness: 0.42,
  overhang: 0.75,
} as const;

const HALF = HOUSE.width / 2;
const EAVE = HALF + HOUSE.overhang;
const SLOPE = (HOUSE.ridge - HOUSE.wall - HOUSE.thickness) / HALF;

export function xAt(share: number): number {
  return (share - 0.5) * HOUSE.length;
}

/** Верх крыши на расстоянии z от конька. */
function roofTop(z: number): number {
  return HOUSE.ridge - SLOPE * Math.abs(z);
}

function trace<T extends Path>(path: T, points: Point[]): T {
  points.forEach(([x, y], index) => (index ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  return path;
}

/** Профиль в плоскости (z, y), вытянутый вдоль здания и отцентрованный. */
function extrudeAlong(shape: Shape, length: number, bevel = 0): BufferGeometry {
  const geometry = new ExtrudeGeometry(shape, {
    depth: length - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
  });
  return geometry.translate(0, 0, -length / 2 + bevel).rotateY(Math.PI / 2);
}

/** Внешний контур корпуса вместе со свесами крыши, раздутый на margin. */
function outline(margin: number): Point[] {
  const wall = HALF + margin;
  const eave = EAVE + margin;
  const low = roofTop(EAVE) - HOUSE.thickness - margin;
  const high = roofTop(EAVE) + margin;
  return [
    [-wall, 0],
    [wall, 0],
    [wall, low + SLOPE * HOUSE.overhang],
    [eave, low],
    [eave, high],
    [0, HOUSE.ridge + margin * 1.1],
    [-eave, high],
    [-eave, low],
    [-wall, low + SLOPE * HOUSE.overhang],
  ];
}

export function zoneVolume(length: number): BufferGeometry {
  return extrudeAlong(trace(new Shape(), outline(0.05)), length);
}

/** Обруч вокруг корпуса по границе зоны. */
export function zoneRing(): BufferGeometry {
  const shape = trace(new Shape(), outline(0.17));
  shape.holes.push(
    trace(
      new Path(),
      outline(0.04).map(([z, y]): Point => [z, Math.max(y, 0.02)]),
    ),
  );
  return extrudeAlong(shape, 0.14);
}

function radialTexture(stops: [number, number][]): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([at, alpha]) => gradient.addColorStop(at, `rgba(255,255,255,${alpha})`));
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function glowTexture(): CanvasTexture {
  return radialTexture([
    [0, 1],
    [0.18, 0.75],
    [0.45, 0.24],
    [1, 0],
  ]);
}

/** Мягкая тень под прямоугольным основанием, растушёванная к краям. */
function contactTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext('2d')!;
  // Рисуем только размытую тень: сам прямоугольник остаётся за краем (filter не везде есть)
  context.shadowColor = '#fff';
  context.shadowBlur = 44;
  context.shadowOffsetX = 1000;
  context.fillRect(76 - 1000, 60, 360, 136);
  return new CanvasTexture(canvas);
}

/** Светлая студия: из неё берутся мягкие блики на стекле. Файлов HDR в локальной сети нет. */
export function studioLights(): Scene {
  const studio = new Scene();
  studio.background = new Color(0xb9c6cb);
  const panel = (color: number, power: number, size: Size, at: Size) => {
    const mesh = new Mesh(
      new BoxGeometry(...size),
      new MeshBasicMaterial({ color: new Color(color).multiplyScalar(power) }),
    );
    mesh.position.set(...at);
    studio.add(mesh);
  };
  panel(0xffffff, 3.2, [22, 0.2, 9], [2, 13, -4]);
  panel(0xffffff, 2.2, [0.2, 9, 10], [-15, 6, 6]);
  panel(0xfff1dc, 1.6, [0.2, 6, 10], [15, 4, 2]);
  panel(0x6f8790, 1, [40, 0.2, 40], [0, -12, 0]);
  return studio;
}

function box(size: Size, at: Size): BufferGeometry {
  return new BoxGeometry(...size).translate(...at);
}

function merged(parts: BufferGeometry[]): BufferGeometry {
  // У выдавленных фигур индекса нет, у примитивов есть: приводим к одному виду
  const plain = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const result = mergeGeometries(plain);
  parts.forEach((part) => part.dispose());
  return result;
}

const WINDOWS = 10;
const WINDOW = { width: 1.25, height: 0.62, y: 2.35 };
const GATE = { width: 3.4, height: 2.75 };

function windowCenters(): number[] {
  return Array.from({ length: WINDOWS }, (_, i) => xAt((i + 0.5) / WINDOWS));
}

function rectangle(x: number, y: number, width: number, height: number): Point[] {
  return [
    [x - width / 2, y - height / 2],
    [x + width / 2, y - height / 2],
    [x + width / 2, y + height / 2],
    [x - width / 2, y + height / 2],
  ];
}

/** Стены с проёмами и крыша: одна сетка, чтобы стекло считалось за один проход. */
export function shell(): BufferGeometry {
  const { length, wall, ridge, thickness, overhang } = HOUSE;
  const bevel = 0.05;
  const parts: BufferGeometry[] = [];

  for (const side of [-1, 1]) {
    const shape = trace(new Shape(), rectangle(0, wall / 2, length, wall));
    for (const x of windowCenters()) {
      shape.holes.push(trace(new Path(), rectangle(x, WINDOW.y, WINDOW.width, WINDOW.height)));
    }
    parts.push(
      new ExtrudeGeometry(shape, {
        depth: thickness - bevel * 2,
        bevelSize: bevel,
        bevelThickness: bevel,
        bevelOffset: -bevel,
        bevelSegments: 2,
      }).translate(0, 0, side * (HALF - thickness / 2) - thickness / 2 + bevel),
    );
  }

  const inner = HALF - thickness;
  const gable: Point[] = [
    [-inner, 0],
    [inner, 0],
    [inner, roofTop(inner) - thickness],
    [0, ridge - thickness],
    [-inner, roofTop(inner) - thickness],
  ];
  for (const side of [-1, 1]) {
    parts.push(
      extrudeAlong(trace(new Shape(), gable), thickness).translate(
        side * (length / 2 - thickness / 2),
        0,
        0,
      ),
    );
  }

  const chevron: Point[] = [
    [-EAVE, roofTop(EAVE) - thickness],
    [0, ridge - thickness],
    [EAVE, roofTop(EAVE) - thickness],
    [EAVE, roofTop(EAVE)],
    [0, ridge],
    [-EAVE, roofTop(EAVE)],
  ];
  const roof = extrudeAlong(trace(new Shape(), chevron), length + overhang * 2, bevel);
  return merged([...parts.map((part) => painted(part, 0xf3f6f4)), painted(roof, 0xb4cfd6)]);
}

/** Внутренние поверхности. Через матовую стену видно комнату, а не улицу за ней. */
export function lining(): Mesh {
  const inner = HALF - HOUSE.thickness - 0.02;
  const room = extrudeAlong(
    trace(new Shape(), [
      [-inner, 0.02],
      [inner, 0.02],
      [inner, roofTop(inner) - HOUSE.thickness - 0.02],
      [0, HOUSE.ridge - HOUSE.thickness - 0.02],
      [-inner, roofTop(inner) - HOUSE.thickness - 0.02],
    ]),
    HOUSE.length - HOUSE.thickness * 2 - 0.04,
  );
  return new Mesh(
    room,
    new MeshStandardMaterial({ color: 0xd9e4e4, roughness: 0.95, side: BackSide }),
  );
}

function painted(geometry: BufferGeometry, hex: number): BufferGeometry {
  const color = new Color(hex);
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    color.toArray(colors, i * 3);
  }
  return geometry.setAttribute('color', new BufferAttribute(colors, 3));
}

function henGeometry(): BufferGeometry {
  return merged([
    painted(new SphereGeometry(0.27, 9, 7).scale(1.25, 0.95, 0.85), 0xffffff),
    painted(new ConeGeometry(0.17, 0.42, 6).rotateZ(0.85).translate(-0.33, 0.2, 0), 0xe8dcc8),
    painted(
      new CylinderGeometry(0.08, 0.15, 0.32, 7).rotateZ(-0.3).translate(0.27, 0.24, 0),
      0xffffff,
    ),
    painted(new SphereGeometry(0.115, 8, 6).translate(0.33, 0.43, 0), 0xffffff),
    painted(new SphereGeometry(0.07, 6, 5).scale(1.3, 1, 0.4).translate(0.33, 0.55, 0), 0xd8261c),
    painted(
      new ConeGeometry(0.045, 0.13, 5).rotateZ(-Math.PI / 2).translate(0.48, 0.42, 0),
      0xf2a13a,
    ),
  ]);
}

/** Псевдослучайность с постоянным результатом: куры не должны прыгать при каждом открытии. */
function noise(seed: number): number {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
}

const ROWS = [-2.9, 0, 2.9];
const TIERS = [0.45, 1.6];
const ROW_LENGTH = HOUSE.length - 3.4;

export function flock(spacing: number): InstancedMesh {
  const perRow = Math.floor(ROW_LENGTH / spacing);
  const hens = new InstancedMesh(
    henGeometry(),
    new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }),
    perRow * ROWS.length * TIERS.length,
  );
  const place = new Object3D();
  const feathers = [0xb5622d, 0xc97a3f, 0x9a4c22, 0xf4e6cf].map((hex) => new Color(hex));
  let index = 0;
  for (const z of ROWS) {
    for (const y of TIERS) {
      for (let i = 0; i < perRow; i++) {
        place.position.set(
          (i + 0.5) * spacing - ROW_LENGTH / 2 + (noise(index) - 0.5) * 0.3,
          y + 0.34,
          z + (noise(index + 500) - 0.5) * 0.4,
        );
        place.rotation.y =
          (noise(index + 900) > 0.5 ? 0 : Math.PI) + (noise(index + 70) - 0.5) * 1.6;
        place.scale.setScalar(1.08 + noise(index + 300) * 0.25);
        place.updateMatrix();
        hens.setMatrixAt(index, place.matrix);
        hens.setColorAt(index, feathers[Math.floor(noise(index + 40) * feathers.length)]);
        index++;
      }
    }
  }
  return hens;
}

export function cages(): Mesh {
  const parts: BufferGeometry[] = [];
  const posts = 18;
  for (const z of ROWS) {
    for (const y of TIERS) {
      parts.push(box([ROW_LENGTH, 0.1, 1.4], [0, y, z]));
      for (const side of [-0.7, 0.7]) {
        parts.push(box([ROW_LENGTH, 0.07, 0.07], [0, y + 0.42, z + side]));
        parts.push(box([ROW_LENGTH, 0.07, 0.07], [0, y + 0.98, z + side]));
      }
    }
    for (let i = 0; i <= posts; i++) {
      for (const side of [-0.7, 0.7]) {
        parts.push(box([0.08, 2.6, 0.08], [(i / posts - 0.5) * ROW_LENGTH, 1.3, z + side]));
      }
    }
  }
  return new Mesh(
    merged(parts),
    new MeshStandardMaterial({ color: 0x4f6a75, metalness: 0.2, roughness: 0.6 }),
  );
}

function shadowed(geometry: BufferGeometry, material: MeshStandardMaterial): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Непрозрачные детали: фундамент, ворота, окна, вентиляция, бункер. */
export function details(): Group {
  const { length, ridge, overhang } = HOUSE;
  const concrete = new MeshStandardMaterial({ color: 0xaeb8ba, roughness: 0.95 });
  const white = new MeshStandardMaterial({ color: 0xf3f6f6, roughness: 0.6 });
  const metal = new MeshStandardMaterial({ color: 0xbfcbd0, metalness: 0.45, roughness: 0.42 });
  const dark = new MeshStandardMaterial({ color: 0x4c6470, metalness: 0.15, roughness: 0.55 });
  const pane = new MeshStandardMaterial({ color: 0x7fa3b3, metalness: 0.2, roughness: 0.15 });
  const group = new Group();

  // Цоколь выступает из-под стен, перед воротами пандус
  group.add(
    shadowed(
      merged([
        box([length + 0.5, 0.5, HOUSE.width + 0.5], [0, -0.25, 0]),
        box([2.2, 0.3, GATE.width + 0.8], [-length / 2 - 1.2, -0.35, 0]),
        box([1.2, 0.3, 1.5], [-length / 2 - 0.8, -0.35, 3.3]),
      ]),
      concrete,
    ),
  );

  const frames: BufferGeometry[] = [];
  const panes: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const z = side * (HALF - 0.02);
    for (const x of windowCenters()) {
      const { width, height, y } = WINDOW;
      frames.push(
        box([width + 0.24, 0.12, 0.2], [x, y + height / 2 + 0.06, z]),
        box([width + 0.34, 0.1, 0.34], [x, y - height / 2 - 0.05, z + side * 0.05]),
        box([0.12, height, 0.2], [x - width / 2 - 0.06, y, z]),
        box([0.12, height, 0.2], [x + width / 2 + 0.06, y, z]),
        box([0.07, height, 0.12], [x, y, z]),
      );
      panes.push(box([width, height, 0.06], [x, y, z - side * 0.16]));
    }
  }

  const front = -length / 2;
  const { width: gateWidth, height: gateHeight } = GATE;
  const gate: BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    gate.push(
      box(
        [0.14, gateHeight, gateWidth / 2 - 0.05],
        [front - 0.08, gateHeight / 2, side * (gateWidth / 4)],
      ),
    );
    for (const y of [0.55, 1.38, 2.2]) {
      gate.push(box([0.06, 0.09, gateWidth / 2 - 0.35], [front - 0.17, y, side * (gateWidth / 4)]));
    }
  }
  gate.push(box([0.12, 2.1, 0.95], [front - 0.07, 1.05, 3.3]));
  frames.push(
    box([0.3, 0.2, gateWidth + 0.5], [front - 0.1, gateHeight + 0.1, 0]),
    box([0.3, gateHeight, 0.2], [front - 0.1, gateHeight / 2, gateWidth / 2 + 0.12]),
    box([0.3, gateHeight, 0.2], [front - 0.1, gateHeight / 2, -gateWidth / 2 - 0.12]),
    box([0.7, 0.1, 1.4], [front - 0.3, 2.25, 3.3]),
  );

  // Конёк и водосточные желоба подчёркивают толщину крыши
  const roofLength = length + overhang * 2;
  const trim = [
    box([roofLength + 0.04, 0.14, 0.5], [0, ridge + 0.02, 0]),
    ...[-1, 1].map((side) =>
      new CylinderGeometry(0.13, 0.13, roofLength, 10)
        .rotateZ(Math.PI / 2)
        .translate(0, roofTop(EAVE) - 0.12, side * (EAVE + 0.1)),
    ),
    ...[-1, 1].flatMap((side) =>
      [-1, 1].map((end) =>
        new CylinderGeometry(0.08, 0.08, 3.1, 8).translate(
          end * (length / 2 - 0.3),
          1.55,
          side * (HALF + 0.14),
        ),
      ),
    ),
  ];

  const chimneys: BufferGeometry[] = [];
  const caps: BufferGeometry[] = [];
  for (const share of [0.12, 0.31, 0.5, 0.69, 0.88]) {
    const x = xAt(share);
    chimneys.push(new CylinderGeometry(0.42, 0.42, 1.5, 20).translate(x, ridge + 0.55, -0.9));
    caps.push(new ConeGeometry(0.72, 0.36, 20).translate(x, ridge + 1.62, -0.9));
    caps.push(new CylinderGeometry(0.5, 0.5, 0.12, 20).translate(x, ridge + 0.05, -0.9));
  }

  const back = length / 2;
  const fanHoods: BufferGeometry[] = [];
  const blades: BufferGeometry[] = [];
  for (const z of [-2.7, 0, 2.7]) {
    fanHoods.push(
      box([0.36, 0.16, 2.2], [back + 0.16, 2.78, z]),
      box([0.36, 0.16, 2.2], [back + 0.16, 0.62, z]),
      box([0.36, 2.3, 0.16], [back + 0.16, 1.7, z - 1.05]),
      box([0.36, 2.3, 0.16], [back + 0.16, 1.7, z + 1.05]),
      new TorusGeometry(0.9, 0.1, 8, 28).rotateY(Math.PI / 2).translate(back + 0.24, 1.7, z),
    );
    blades.push(box([0.06, 2, 2], [back + 0.03, 1.7, z]));
    for (const blade of [0, 1, 2]) {
      fanHoods.push(
        new BoxGeometry(0.06, 1.7, 0.3)
          .rotateY(0.45)
          .rotateX((blade * Math.PI) / 3)
          .translate(back + 0.18, 1.7, z),
      );
    }
  }

  const siloX = front + 5.4;
  const siloZ = -HALF - 3;
  const silo = [
    new CylinderGeometry(1.35, 1.35, 3.7, 32).translate(siloX, 4.4, siloZ),
    new ConeGeometry(1.45, 1, 32).translate(siloX, 6.75, siloZ),
    new CylinderGeometry(1.35, 0.32, 1.5, 32).translate(siloX, 1.8, siloZ),
    ...[2.9, 3.9, 4.9, 5.9].map((y) =>
      new TorusGeometry(1.36, 0.04, 6, 32).rotateX(Math.PI / 2).translate(siloX, y, siloZ),
    ),
    ...[-0.95, 0.95].flatMap((dx) =>
      [-0.95, 0.95].map((dz) =>
        new CylinderGeometry(0.08, 0.08, 3.4, 8).translate(siloX + dx, 1.2, siloZ + dz),
      ),
    ),
  ];

  group.add(
    shadowed(merged(frames), white),
    shadowed(merged(panes), pane),
    shadowed(merged(gate), dark),
    shadowed(merged([...trim, ...caps]), dark),
    shadowed(merged([...chimneys, ...fanHoods]), metal),
    shadowed(merged(blades), dark),
    shadowed(merged(silo), metal),
  );
  return group;
}

/** Земля без края: видны только тени, поэтому модель сливается с фоном страницы. */
export function ground(): Group {
  const group = new Group();
  const size = 160;
  const shade = new Mesh(
    new PlaneGeometry(size, size).rotateX(-Math.PI / 2),
    new ShadowMaterial({ color: 0x27424d, opacity: 0.2 }),
  );
  shade.receiveShadow = true;
  const contact = new Mesh(
    new PlaneGeometry(HOUSE.length * 1.5, HOUSE.width * 2.15).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({
      map: contactTexture(),
      color: 0x2b4149,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  contact.position.y = 0.01;
  group.add(shade, contact);
  group.position.y = -0.5;
  return group;
}
