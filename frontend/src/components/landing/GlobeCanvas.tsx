import { useEffect, useRef } from 'react';

export interface GlobeLanguage {
  id: string;
  name: string;
  endonym: string;
  region: string;
  focus: string;
  description: string;
  lat: number;
  lon: number;
  highlightRadius: number;
}

// Recognizable simplified continental landmass regions (lat, lon, rx, ry)
const LANDMASSES: ReadonlyArray<readonly [number, number, number, number]> = [
  // North America
  [58, -110, 26, 15],
  [44, -98, 22, 12],
  [33, -98, 15, 9],
  [22, -101, 7, 8],
  [63, -148, 14, 7],
  // Greenland
  [72, -42, 14, 8],
  // South America
  [-5, -60, 14, 13],
  [-16, -54, 13, 12],
  [-32, -64, 8, 12],
  [-46, -69, 4, 8],
  // Europe & British Isles
  [54, -3, 4.5, 4.5],
  [48, 6, 10, 7],
  [41, -4, 6, 4.5],
  [43, 13, 4, 5],
  [53, 18, 11, 7],
  [62, 16, 7, 7],
  // Africa
  [23, 8, 20, 11],
  [12, 20, 17, 10],
  [-2, 24, 12, 11],
  [-18, 24, 10, 10],
  [-29, 24, 6, 6],
  [-19, 46, 3, 5],
  // Middle East & Arabian Peninsula
  [25, 45, 10, 8],
  [33, 42, 8, 6],
  // Russia & Northern Eurasia
  [60, 55, 28, 11],
  [62, 102, 32, 11],
  [64, 145, 18, 8],
  // South & Central Asia
  [43, 68, 14, 8],
  [24, 78, 10, 9],
  [14, 78, 5, 6],
  // East Asia, China, Korea, Japan
  [36, 108, 17, 11],
  [27, 113, 9, 7],
  [37, 127.5, 3, 4],
  [36, 138.5, 4, 6],
  [43, 142, 3, 3],
  // Southeast Asia & Maritime
  [17, 101, 6, 8],
  [1, 103, 4, 4],
  [-5, 114, 8, 4],
  [13, 122, 3, 5],
  // Australia & New Zealand
  [-25, 134, 16, 10],
  [-42, 172, 4, 5],
];

function isLand(lat: number, lon: number): boolean {
  for (let i = 0; i < LANDMASSES.length; i++) {
    const [clat, clon, rx, ry] = LANDMASSES[i];
    let dlon = lon - clon;
    if (dlon > 180) dlon -= 360;
    if (dlon < -180) dlon += 360;
    const dlat = lat - clat;
    if ((dlon * dlon) / (rx * rx) + (dlat * dlat) / (ry * ry) <= 1) return true;
  }
  return false;
}

interface GlobeDot {
  x: number;
  y: number;
  z: number;
  lat: number;
  lon: number;
}

const DOTS: GlobeDot[] = (() => {
  const dots: GlobeDot[] = [];
  const TOTAL_POINTS = 4800;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < TOTAL_POINTS; i++) {
    const y = 1 - (i / (TOTAL_POINTS - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const theta = GOLDEN_ANGLE * i;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    const lat = Math.asin(y) * (180 / Math.PI);
    const lon = Math.atan2(z, x) * (180 / Math.PI);
    if (isLand(lat, lon)) {
      dots.push({ x, y, z, lat, lon });
    }
  }
  return dots;
})();

export interface GlobeCanvasProps {
  activeLanguage: GlobeLanguage;
  selectionTick: number;
}

export function GlobeCanvas({ activeLanguage, selectionTick }: GlobeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeLangRef = useRef<GlobeLanguage>(activeLanguage);

  const cameraRef = useRef({
    rotY: Math.PI / 2 - (activeLanguage.lon * Math.PI) / 180,
    rotX: Math.max(-1.0, Math.min(1.0, (activeLanguage.lat * Math.PI) / 180)),
    targetRotY: Math.PI / 2 - (activeLanguage.lon * Math.PI) / 180,
    targetRotX: Math.max(-1.0, Math.min(1.0, (activeLanguage.lat * Math.PI) / 180)),
    isDragging: false,
    lastPointerX: 0,
    lastPointerY: 0,
    autoDrift: true,
  });

  useEffect(() => {
    activeLangRef.current = activeLanguage;
    if (selectionTick === 0) return;
    const cam = cameraRef.current;
    const pLon = (activeLanguage.lon * Math.PI) / 180;
    const pLat = (activeLanguage.lat * Math.PI) / 180;
    const desiredY = Math.PI / 2 - pLon;
    let deltaY = (desiredY - cam.rotY) % (Math.PI * 2);
    if (deltaY > Math.PI) deltaY -= Math.PI * 2;
    if (deltaY < -Math.PI) deltaY += Math.PI * 2;
    cam.targetRotY = cam.rotY + deltaY;
    cam.targetRotX = Math.max(-1.0, Math.min(1.0, pLat));
    cam.autoDrift = false;
  }, [activeLanguage, selectionTick]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const handlePointerDown = (e: PointerEvent) => {
      const cam = cameraRef.current;
      cam.isDragging = true;
      cam.autoDrift = false;
      cam.lastPointerX = e.clientX;
      cam.lastPointerY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: PointerEvent) => {
      const cam = cameraRef.current;
      if (!cam.isDragging) return;
      const dx = e.clientX - cam.lastPointerX;
      const dy = e.clientY - cam.lastPointerY;
      cam.lastPointerX = e.clientX;
      cam.lastPointerY = e.clientY;
      cam.targetRotY += dx * 0.007;
      cam.targetRotX = Math.max(-1.0, Math.min(1.0, cam.targetRotX + dy * 0.007));
    };

    const handlePointerUp = () => {
      cameraRef.current.isDragging = false;
    };

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);

    const drawGlobe = () => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2 - 10;
      const radius = Math.min(w, h) * 0.41;
      const cam = cameraRef.current;

      ctx.clearRect(0, 0, w, h);

      if (cam.autoDrift && !cam.isDragging) {
        cam.targetRotY += 0.0014;
      }
      cam.rotY += (cam.targetRotY - cam.rotY) * 0.08;
      cam.rotX += (cam.targetRotX - cam.rotX) * 0.08;

      // Soft paper-world ground shadow
      const shadowGrad = ctx.createRadialGradient(
        cx,
        cy + radius + 24,
        10,
        cx,
        cy + radius + 24,
        radius * 0.85
      );
      shadowGrad.addColorStop(0, 'rgba(29, 28, 21, 0.16)');
      shadowGrad.addColorStop(1, 'rgba(29, 28, 21, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy + radius + 22, radius * 0.78, 18, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm paper sphere body
      const sphereGrad = ctx.createRadialGradient(
        cx - radius * 0.32,
        cy - radius * 0.32,
        radius * 0.1,
        cx,
        cy,
        radius
      );
      sphereGrad.addColorStop(0, '#FCF9F2');
      sphereGrad.addColorStop(0.65, '#F3EDE0');
      sphereGrad.addColorStop(1, '#E2DAC9');
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(29, 28, 21, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const activeLang = activeLangRef.current;
      const cosY = Math.cos(cam.rotY);
      const sinY = Math.sin(cam.rotY);
      const cosX = Math.cos(cam.rotX);
      const sinX = Math.sin(cam.rotX);

      for (let i = 0; i < DOTS.length; i++) {
        const d = DOTS[i];
        const x1 = d.x * cosY - d.z * sinY;
        const z1 = d.x * sinY + d.z * cosY;
        const y2 = d.y * cosX - z1 * sinX;
        const z2 = d.y * sinX + z1 * cosX;

        if (z2 < -0.04) continue;

        const px = cx + x1 * radius;
        const py = cy - y2 * radius;

        let dlon = d.lon - activeLang.lon;
        if (dlon > 180) dlon -= 360;
        if (dlon < -180) dlon += 360;
        const dlat = d.lat - activeLang.lat;
        const dist = Math.sqrt(dlon * dlon + dlat * dlat);
        const isHighlighted = dist <= activeLang.highlightRadius;

        const depthAlpha = Math.max(0.22, Math.min(1, z2 * 0.95 + 0.15));
        const dotRadius = isHighlighted ? 2.25 : 1.55;

        ctx.fillStyle = isHighlighted
          ? `rgba(27, 59, 43, ${depthAlpha})`
          : `rgba(66, 72, 67, ${depthAlpha * 0.72})`;

        ctx.beginPath();
        ctx.arc(px, py, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Active language pin marker on front hemisphere
      const pLat = (activeLang.lat * Math.PI) / 180;
      const pLon = (activeLang.lon * Math.PI) / 180;
      const px0 = Math.cos(pLat) * Math.cos(pLon);
      const py0 = Math.sin(pLat);
      const pz0 = Math.cos(pLat) * Math.sin(pLon);

      const px1 = px0 * cosY - pz0 * sinY;
      const pz1 = px0 * sinY + pz0 * cosY;
      const py2 = py0 * cosX - pz1 * sinX;
      const pz2 = py0 * sinX + pz1 * cosX;

      if (pz2 > 0) {
        const sx = cx + px1 * radius;
        const sy = cy - py2 * radius;
        ctx.strokeStyle = '#C8EA2B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 9, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#1B3B2B';
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(drawGlobe);
    };

    rafId = requestAnimationFrame(drawGlobe);

    return () => {
      cancelAnimationFrame(rafId);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      id="voxtrace-globe"
      width={520}
      height={520}
      aria-label="Interactive dotted 3D language globe. Drag to rotate."
      className="w-full h-full cursor-grab active:cursor-grabbing touch-none"
    />
  );
}
