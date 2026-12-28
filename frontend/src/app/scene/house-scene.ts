import {
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  Scene,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ZoneStatus } from '../utils/building-state';
import { ZoneSpan } from '../utils/zone-layout';
import {
  cages,
  details,
  flock,
  glowTexture,
  ground,
  HOUSE,
  lining,
  shell,
  studioLights,
  xAt,
  zoneRing,
  zoneVolume,
} from './house-parts';

export interface SceneZone {
  readonly id: number;
  readonly status: ZoneStatus;
  readonly sensors: number;
  readonly span: ZoneSpan;
}

/** Прямоугольник холста, свободный от панелей: в него вписывается корпус. */
export interface FreeArea {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Точки в пикселях холста: датчик и место над крышей, куда ставится подпись. */
export interface ZoneAnchor {
  readonly id: number;
  readonly x: number;
  readonly sensorY: number;
  readonly roofY: number;
}

export interface HouseSceneOptions {
  readonly reducedMotion: boolean;
  readonly coarsePointer: boolean;
  readonly onSelect: (zoneId: number | null) => void;
  readonly onFrame: (anchors: readonly ZoneAnchor[]) => void;
}

interface ZoneObjects {
  zone: SceneZone;
  volume: Mesh<ReturnType<typeof zoneVolume>, MeshBasicMaterial>;
  ring: MeshBasicMaterial;
  halo: SpriteMaterial;
  floor: MeshBasicMaterial;
  sensor: Vector3;
}

/** Совпадает с --page в styles.scss: у сцены не должно быть видимого края. */
const BACKGROUND = 0xf1f5f5;
const STATUS_COLOR: Record<ZoneStatus, number> = {
  normal: 0x0fa968,
  unset: 0x2b8fb3,
  alert: 0xe3170a,
  offline: 0x75868d,
};
const SELECTED_COLOR = 0x0a6c84;
const SENSOR_HEIGHT = 3.35;
const PULSE_FRAME_MS = 45;
const PULSE_PERIOD_MS = 1700;
const SLOW_FRAME_MS = 70;
const SLOW_FRAMES_LIMIT = 10;
const CLICK_TOLERANCE_PX = 6;
const REFRAME_MS = 320;

function isWeakDevice(renderer: WebGLRenderer, coarsePointer: boolean): boolean {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  return (
    coarsePointer ||
    navigator.hardwareConcurrency <= 4 ||
    /swiftshader|llvmpipe|basic render/i.test(name)
  );
}

/** 3D-модель корпуса. Кадр рисуется, только когда что-то изменилось или пульсирует тревога. */
export class HouseScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 1, 400);
  private readonly controls: OrbitControls;
  private readonly environment: WebGLRenderTarget;
  private readonly glow: CanvasTexture;
  private readonly walls: Mesh;
  private readonly zoneRoot = new Group();
  private readonly raycaster = new Raycaster();
  private readonly listeners = new AbortController();
  private readonly resizeObserver: ResizeObserver;

  private zones: ZoneObjects[] = [];
  private zonesKey = '';
  private selectedId: number | null = null;
  private hoveredId: number | null = null;
  private pointerDown: { x: number; y: number } | null = null;
  private area: FreeArea | null = null;
  private shownArea: FreeArea | null = null;
  private areaMove: { from: FreeArea; start: number } | null = null;
  private frameRequest = 0;
  private dirty = true;
  private cameraMoved = false;
  private lastRender = 0;
  private lastRenderMeasured = true;
  private slowFrames = 0;
  private pulseAllowed: boolean;
  private lite: boolean;

  /** Бросает исключение, если WebGL недоступен. */
  constructor(
    private readonly host: HTMLElement,
    private readonly options: HouseSceneOptions,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    // Здание и свет неподвижны: тень считается один раз
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.lite = isWeakDevice(this.renderer, options.coarsePointer);
    this.pulseAllowed = !options.reducedMotion;

    const canvas = this.renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);

    this.scene.background = new Color(BACKGROUND);
    const pmrem = new PMREMGenerator(this.renderer);
    const studio = studioLights();
    this.environment = pmrem.fromScene(studio, 0.05);
    disposeTree(studio);
    pmrem.dispose();
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.55;

    this.glow = glowTexture();
    this.walls = new Mesh(shell(), this.glassMaterial());
    this.walls.castShadow = true;
    this.walls.receiveShadow = true;
    this.walls.renderOrder = 1;
    this.scene.add(ground(), details(), lining(), cages(), flock(this.lite ? 1.3 : 1));
    this.scene.add(this.walls, this.zoneRoot);
    this.addLights();

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 2.2, 0);
    this.controls.enablePan = false;
    this.controls.enableDamping = !options.reducedMotion;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.7;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = 1.5;
    this.controls.addEventListener('change', () => this.invalidate());
    this.controls.addEventListener('start', () => (this.cameraMoved = true));

    this.listen();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(host);
    this.resize();
  }

  setZones(zones: readonly SceneZone[]): void {
    const key = JSON.stringify(zones);
    if (key === this.zonesKey) {
      return;
    }
    this.zonesKey = key;
    disposeTree(this.zoneRoot);
    this.zoneRoot.clear();
    this.zones = zones.map((zone) => this.createZone(zone));
    this.invalidate();
  }

  setSelected(zoneId: number | null): void {
    this.selectedId = zoneId;
    this.invalidate();
  }

  setFreeArea(area: FreeArea): void {
    if (this.shownArea && !this.options.reducedMotion) {
      this.areaMove = { from: this.shownArea, start: performance.now() };
    } else {
      this.shownArea = area;
    }
    this.area = area;
    this.frameCamera();
    this.invalidate();
  }

  zoom(factor: number): void {
    this.cameraMoved = true;
    const offset = this.camera.position.clone().sub(this.controls.target);
    const distance = offset.length() * factor;
    offset.setLength(
      Math.min(this.controls.maxDistance, Math.max(this.controls.minDistance, distance)),
    );
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.invalidate();
  }

  resetView(): void {
    this.cameraMoved = false;
    this.frameCamera();
    this.invalidate();
  }

  destroy(): void {
    cancelAnimationFrame(this.frameRequest);
    this.listeners.abort();
    this.resizeObserver.disconnect();
    this.controls.dispose();
    disposeTree(this.scene);
    this.glow.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private glassMaterial(): MeshPhysicalMaterial {
    const frosted = {
      // Крыша темнее стен: оттенки заданы в вершинах, см. shell()
      vertexColors: true,
      metalness: 0,
      roughness: 0.44,
      envMap: this.environment.texture,
      envMapIntensity: 0.7,
    };
    return this.lite
      ? new MeshPhysicalMaterial({ ...frosted, transparent: true, opacity: 0.77 })
      : new MeshPhysicalMaterial({
          ...frosted,
          // Не 1: остаток обычного рассеянного света держит светотень на гранях, как у матового блока
          transmission: 0.66,
          // Низкий ior ослабляет размытие, не делая поверхность глянцевой
          ior: 1.2,
          thickness: HOUSE.thickness,
          attenuationColor: new Color(0xa9d0d6),
          attenuationDistance: 1.6,
        });
  }

  private addLights(): void {
    this.scene.add(new HemisphereLight(0xffffff, 0xb9c4c4, 0.9));
    const sun = new DirectionalLight(0xfff6e8, 2.6);
    sun.position.set(-17, 25, 21);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, {
      left: -24,
      right: 24,
      top: 18,
      bottom: -18,
      near: 5,
      far: 75,
    });
    this.scene.add(sun);
    for (const share of [0.17, 0.5, 0.83]) {
      const lamp = new PointLight(0xffe3b8, 38, 15, 1.5);
      lamp.position.set(xAt(share), 4.3, 0);
      this.scene.add(lamp);
    }
  }

  private createZone(zone: SceneZone): ZoneObjects {
    // Крайние зоны захватывают и свес крыши
    const from = zone.span.center - zone.span.width / 2;
    const to = zone.span.center + zone.span.width / 2;
    const start = xAt(from) - (from < 0.01 ? HOUSE.overhang + 0.06 : -0.12);
    const end = xAt(to) + (to > 0.99 ? HOUSE.overhang + 0.06 : -0.12);
    const width = end - start;
    const root = new Group();
    root.position.x = (start + end) / 2;
    root.userData['zoneId'] = zone.id;
    const color = STATUS_COLOR[zone.status];

    const overlay = { transparent: true, depthWrite: false, toneMapped: false };
    const volume = new Mesh(zoneVolume(width), new MeshBasicMaterial(overlay));
    volume.renderOrder = 2;

    const ring = new MeshBasicMaterial(overlay);
    for (const side of [-1, 1]) {
      const mesh = new Mesh(zoneRing(), ring);
      mesh.position.x = (side * width) / 2;
      mesh.renderOrder = 3;
      root.add(mesh);
    }

    const bulb = new MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.9,
      roughness: 0.4,
      wireframe: zone.sensors === 0,
    });
    // На белом фоне свечение — это цветной ореол, а не добавление яркости
    const halo = new SpriteMaterial({ ...overlay, map: this.glow, color, depthTest: false });
    const count = Math.max(zone.sensors, 1);
    const center = xAt(zone.span.center) - root.position.x;
    for (let i = 0; i < count; i++) {
      const x = center + (i - (count - 1) / 2) * Math.min(1.7, width / count);
      const ball = new Mesh(
        new SphereGeometry(0.46, zone.sensors ? 24 : 8, zone.sensors ? 16 : 6),
        bulb,
      );
      ball.position.set(x, SENSOR_HEIGHT, 0);
      root.add(ball);
      if (zone.sensors) {
        const shine = new Sprite(halo);
        shine.position.copy(ball.position);
        shine.scale.setScalar(zone.status === 'alert' ? 4.6 : 2.6);
        shine.renderOrder = 4;
        root.add(shine);
      }
    }

    const floor = new MeshBasicMaterial({ ...overlay, map: this.glow, color });
    if (zone.status === 'alert') {
      const pool = new Mesh(
        new PlaneGeometry(width * 1.5, HOUSE.width * 2.4).rotateX(-Math.PI / 2),
        floor,
      );
      pool.position.y = -0.47;
      root.add(pool);
    }

    root.add(volume);
    this.zoneRoot.add(root);
    const sensor = new Vector3(xAt(zone.span.center), SENSOR_HEIGHT, 0);
    return { zone, volume, ring, halo, floor, sensor };
  }

  private listen(): void {
    const canvas = this.renderer.domElement;
    const signal = this.listeners.signal;

    canvas.addEventListener(
      'pointerdown',
      (event) =>
        (this.pointerDown = event.isPrimary ? { x: event.clientX, y: event.clientY } : null),
      { signal },
    );
    canvas.addEventListener('pointercancel', () => (this.pointerDown = null), { signal });
    canvas.addEventListener(
      'pointerup',
      (event) => {
        const start = this.pointerDown;
        this.pointerDown = null;
        if (
          start &&
          Math.hypot(event.clientX - start.x, event.clientY - start.y) < CLICK_TOLERANCE_PX
        ) {
          this.options.onSelect(this.pick(event));
        }
      },
      { signal },
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (event.pointerType === 'mouse' && event.buttons === 0) {
          this.setHovered(this.pick(event));
        }
      },
      { signal },
    );
    canvas.addEventListener('pointerleave', () => this.setHovered(null), { signal });
    canvas.addEventListener(
      'webglcontextrestored',
      () => {
        this.renderer.shadowMap.needsUpdate = true;
        this.invalidate();
      },
      { signal },
    );
  }

  private setHovered(zoneId: number | null): void {
    if (zoneId !== this.hoveredId) {
      this.hoveredId = zoneId;
      this.renderer.domElement.style.cursor = zoneId === null ? '' : 'pointer';
      this.invalidate();
    }
  }

  private pick(event: PointerEvent): number | null {
    const box = this.renderer.domElement.getBoundingClientRect();
    const point = new Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    this.raycaster.setFromCamera(point, this.camera);
    const [hit] = this.raycaster.intersectObjects(
      this.zones.map((item) => item.volume),
      false,
    );
    return hit ? (hit.object.parent?.userData['zoneId'] as number) : null;
  }

  private resize(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) {
      return;
    }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.lite ? 1.5 : 2));
    this.renderer.setSize(width, height);
    this.frameCamera();
    this.renderNow();
  }

  private currentArea(): FreeArea {
    return (
      this.shownArea ?? {
        x: 0,
        y: 0,
        width: this.host.clientWidth,
        height: this.host.clientHeight,
      }
    );
  }

  /** Сдвигает кадр так, чтобы центр корпуса пришёлся на середину свободного места. */
  private frameCamera(): void {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) {
      return;
    }
    const area = this.currentArea();
    this.camera.aspect = width / height;
    this.camera.setViewOffset(
      width,
      height,
      width / 2 - (area.x + area.width / 2),
      height / 2 - (area.y + area.height / 2),
      width,
      height,
    );
    if (!this.cameraMoved) {
      this.placeCamera(area.width / area.height, area.height / height);
    }
  }

  /** Вид, в который корпус помещается целиком: на узком экране смотрим больше с торца. */
  private placeCamera(aspect: number, share: number): void {
    const wide = Math.min(1, Math.max(0, (aspect - 0.8) / 1));
    const azimuth = 1.02 - wide * 0.44;
    const elevation = 0.52 - wide * 0.16;
    const direction = new Vector3(
      -Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation),
    );
    const right = new Vector3(0, 1, 0).cross(direction).normalize();
    const up = direction.clone().cross(right);
    const tanY = Math.tan((this.camera.fov * Math.PI) / 360) * share;
    const tanX = tanY * aspect;

    let distance = 0;
    for (const x of [-HOUSE.length / 2 - 0.6, HOUSE.length / 2 + 0.6]) {
      for (const z of [-HOUSE.width / 2 - 1, HOUSE.width / 2 + 1]) {
        // Сверху оставляем место под подписи зон
        for (const y of [0, HOUSE.ridge + 1.8]) {
          const corner = new Vector3(x, y, z).sub(this.controls.target);
          const depth = corner.dot(direction);
          distance = Math.max(
            distance,
            Math.abs(corner.dot(right)) / (tanX * 0.98) + depth,
            Math.abs(corner.dot(up)) / (tanY * 0.88) + depth,
          );
        }
      }
    }
    this.controls.minDistance = Math.min(distance * 0.45, 32);
    this.controls.maxDistance = distance * 1.4;
    this.camera.position.copy(this.controls.target).addScaledVector(direction, distance);
    this.controls.update();
  }

  private get pulsing(): boolean {
    return this.pulseAllowed && this.zones.some((item) => item.zone.status === 'alert');
  }

  /** Просит новый кадр, в том числе чтобы заново расставить подписи. */
  invalidate(): void {
    this.dirty = true;
    this.schedule();
  }

  private schedule(): void {
    if (!this.frameRequest && (this.dirty || this.pulsing || this.areaMove)) {
      this.frameRequest = requestAnimationFrame((time) => this.frame(time));
    }
  }

  private frame(time: number): void {
    this.frameRequest = 0;
    if (!this.lastRenderMeasured) {
      this.lastRenderMeasured = true;
      this.watchSpeed(time - this.lastRender);
    }
    this.moveArea(time);
    if (this.dirty || time - this.lastRender >= PULSE_FRAME_MS) {
      this.dirty = false;
      this.controls.update();
      this.lastRender = time;
      this.lastRenderMeasured = false;
      this.renderNow(time);
    }
    this.schedule();
  }

  /** Плавный переезд корпуса, когда панель открылась или закрылась. */
  private moveArea(time: number): void {
    if (!this.areaMove || !this.area) {
      return;
    }
    const { from, start } = this.areaMove;
    const linear = Math.min(1, Math.max(0, (time - start) / REFRAME_MS));
    const t = 1 - (1 - linear) ** 3;
    const mix = (a: number, b: number) => a + (b - a) * t;
    this.shownArea = {
      x: mix(from.x, this.area.x),
      y: mix(from.y, this.area.y),
      width: mix(from.width, this.area.width),
      height: mix(from.height, this.area.height),
    };
    if (linear === 1) {
      this.areaMove = null;
    }
    this.frameCamera();
    this.dirty = true;
  }

  /** Видеокарта не успевает: сначала отказываемся от настоящего стекла, затем от пульсации. */
  private watchSpeed(elapsed: number): void {
    const slow = elapsed > SLOW_FRAME_MS && elapsed < 1000;
    this.slowFrames = slow ? this.slowFrames + 1 : 0;
    if (this.slowFrames < SLOW_FRAMES_LIMIT) {
      return;
    }
    this.slowFrames = 0;
    if (this.lite) {
      this.pulseAllowed = false;
      return;
    }
    this.lite = true;
    (this.walls.material as Material).dispose();
    this.walls.material = this.glassMaterial();
    this.renderer.setPixelRatio(1);
    this.dirty = true;
  }

  private renderNow(time = 0): void {
    const wave = this.pulsing ? 0.5 + 0.5 * Math.sin((time / PULSE_PERIOD_MS) * Math.PI * 2) : 0.7;
    for (const item of this.zones) {
      this.paintZone(item, wave);
    }
    this.renderer.render(this.scene, this.camera);
    this.options.onFrame(this.zones.map((item) => this.anchor(item)));
  }

  private paintZone({ zone, volume, ring, halo, floor }: ZoneObjects, wave: number): void {
    const alert = zone.status === 'alert';
    const selected = zone.id === this.selectedId;
    const hovered = zone.id === this.hoveredId;

    volume.material.color.set(alert ? STATUS_COLOR.alert : SELECTED_COLOR);
    volume.material.opacity =
      (alert ? 0.24 + wave * 0.16 : 0) + (selected ? 0.14 : hovered ? 0.07 : 0);
    // Клики невидимый объём ловит по-прежнему: Raycaster на visible не смотрит
    volume.visible = volume.material.opacity > 0;
    ring.color.set(alert ? STATUS_COLOR.alert : SELECTED_COLOR);
    ring.opacity = selected ? 1 : alert ? 0.6 + wave * 0.4 : hovered ? 0.5 : 0;
    halo.opacity = alert ? 0.7 + wave * 0.3 : zone.status === 'offline' ? 0.35 : 0.75;
    floor.opacity = 0.22 + wave * 0.2;
  }

  private anchor({ zone, sensor }: ZoneObjects): ZoneAnchor {
    const { clientWidth: width, clientHeight: height } = this.host;
    const point = sensor.clone().project(this.camera);
    const roof = sensor.clone().setY(HOUSE.ridge).project(this.camera);
    return {
      id: zone.id,
      x: ((point.x + 1) / 2) * width,
      sensorY: ((1 - point.y) / 2) * height,
      roofY: ((1 - roof.y) / 2) * height,
    };
  }
}

function disposeTree(root: Object3D): void {
  root.traverse((object) => {
    if (object instanceof Mesh || object instanceof Sprite) {
      object.geometry.dispose();
      const materials: Material[] = Array.isArray(object.material)
        ? object.material
        : [object.material];
      materials.forEach((material) => {
        if ('map' in material && material.map instanceof CanvasTexture) {
          material.map.dispose();
        }
        material.dispose();
      });
    }
    if ('dispose' in object && typeof object.dispose === 'function') {
      object.dispose();
    }
  });
}
