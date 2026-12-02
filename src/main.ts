import { Body, type Wall } from './Body';
import { Vector2 } from './Vector2';
import { World, type GravityWell } from './World';

const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const statsEl = document.getElementById('stats') as HTMLDivElement;
const legendEl = document.getElementById('heatmap-legend') as HTMLDivElement;
const legendToggleBtn = document.getElementById('legend-toggle') as HTMLButtonElement;

const world = new World(window.innerWidth, window.innerHeight);

function resize(): void {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  world.width = canvas.width;
  world.height = canvas.height;
}
window.addEventListener('resize', resize);
resize();

// Seed the scene with a tearable cloth + starter balls
world.spawnCloth(world.width * 0.5, 90, 15, 9, 22);
for (let i = 0; i < 25; i++) {
  world.addBody(
    new Body({
      x: Math.random() * world.width,
      y: Math.random() * (world.height * 0.25),
      radius: 10 + Math.random() * 12,
    })
  );
}

// --- Input State ---
type Tool = 'ball' | 'wall' | 'erase' | 'rope' | 'cloth';

let isDragging = false;
let dragStart = new Vector2();
let mousePos = new Vector2(world.width * 0.5, world.height * 0.3);
let activeWell: GravityWell | null = null;
let showGrid = false;
let heatmap = false;
let showLegend = false;
let tool: Tool = 'ball';
let hoveredWall: Wall | null = null;

function setLegendVisible(visible: boolean): void {
  showLegend = visible;
  legendEl.classList.toggle('hidden', !showLegend);
  legendToggleBtn.classList.toggle('active', showLegend);
}

legendToggleBtn.addEventListener('mousedown', (e) => e.stopPropagation());
legendToggleBtn.addEventListener('click', () => {
  setLegendVisible(!showLegend);
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  mousePos = new Vector2(e.clientX, e.clientY);

  if (e.button === 0) {
    if (tool === 'rope') {
      world.spawnRope(mousePos.x, mousePos.y);
      return;
    }
    if (tool === 'cloth') {
      world.spawnCloth(mousePos.x, mousePos.y);
      return;
    }

    isDragging = true;
    dragStart = mousePos.clone();

    if (tool === 'erase') {
      const target = world.findWallAt(mousePos);
      if (target) {
        world.removeWall(target);
        hoveredWall = null;
      }
      world.cutConstraintsAt(mousePos);
    }
  } else if (e.button === 2) {
    activeWell = {
      pos: mousePos.clone(),
      strength: e.shiftKey ? -25_000_000 : 25_000_000,
      radius: 360,
    };
  }
});

window.addEventListener('mousemove', (e) => {
  mousePos = new Vector2(e.clientX, e.clientY);

  if (tool === 'erase') {
    hoveredWall = world.findWallAt(mousePos);
    if (isDragging) {
      if (hoveredWall) {
        world.removeWall(hoveredWall);
        hoveredWall = null;
      }
      world.cutConstraintsAt(mousePos);
    }
  } else {
    hoveredWall = null;
  }

  if (activeWell) {
    activeWell.pos = mousePos.clone();
    activeWell.strength = e.shiftKey ? -25_000_000 : 25_000_000;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0 && isDragging) {
    isDragging = false;
    if (tool === 'wall') {
      if (mousePos.sub(dragStart).mag() > 10) {
        world.addWall(dragStart.clone(), mousePos.clone());
      }
    } else if (tool === 'ball') {
      const launchVel = dragStart.sub(mousePos).scale(5);
      world.addBody(
        new Body({
          x: dragStart.x,
          y: dragStart.y,
          vx: launchVel.x,
          vy: launchVel.y,
          radius: 12 + Math.random() * 14,
        })
      );
    }
  } else if (e.button === 2) {
    activeWell = null;
  }
});

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'escape') {
    tool = 'ball';
    hoveredWall = null;
  } else if (key === 'w') {
    tool = tool === 'wall' ? 'ball' : 'wall';
    hoveredWall = null;
  } else if (key === 'e') {
    tool = tool === 'erase' ? 'ball' : 'erase';
    hoveredWall = tool === 'erase' ? world.findWallAt(mousePos) : null;
  } else if (key === 't') {
    tool = tool === 'cloth' ? 'ball' : 'cloth';
    hoveredWall = null;
  } else if (key === 'r') {
    tool = tool === 'rope' ? 'ball' : 'rope';
    hoveredWall = null;
  } else if (key === 'z') {
    world.undoLastWall();
  } else if (key === 'b') {
    for (let i = 0; i < 200; i++) {
      world.addBody(
        new Body({
          x: Math.random() * world.width,
          y: Math.random() * (world.height * 0.5),
          vx: (Math.random() - 0.5) * 300,
          vy: (Math.random() - 0.5) * 300,
          radius: 6 + Math.random() * 5,
        })
      );
    }
  } else if (key === 'h') {
    heatmap = !heatmap;
    setLegendVisible(heatmap);
  } else if (key === 'l') {
    setLegendVisible(!showLegend);
  } else if (key === 'g') {
    showGrid = !showGrid;
  } else if (key === 'c') {
    world.clear();
    hoveredWall = null;
  }
});

// --- Preview & Overlay Renderers ---
function drawRopePreview(startX: number, startY: number, links = 14, spacing = 24): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(startX + (links - 1) * spacing * 0.4, startY + (links - 1) * spacing);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let i = 0; i < links; i++) {
    const x = startX + i * spacing * 0.4;
    const y = startY + i * spacing;
    ctx.beginPath();
    ctx.arc(x, y, i === 0 ? 10 : 9, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? 'rgba(248, 250, 252, 0.55)' : 'rgba(56, 189, 248, 0.3)';
    ctx.fill();
  }
  ctx.restore();
}

function drawClothPreview(
  centerX: number,
  startY: number,
  cols = 15,
  rows = 9,
  spacing = 22
): void {
  const originX = centerX - ((cols - 1) * spacing) / 2;
  const width = (cols - 1) * spacing;
  const height = (rows - 1) * spacing;

  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
  ctx.lineWidth = 1.5;

  // Grid lines
  ctx.beginPath();
  for (let r = 0; r < rows; r++) {
    const y = startY + r * spacing;
    ctx.moveTo(originX, y);
    ctx.lineTo(originX + width, y);
  }
  for (let c = 0; c < cols; c++) {
    const x = originX + c * spacing;
    ctx.moveTo(x, startY);
    ctx.lineTo(x, startY + height);
  }
  ctx.stroke();

  // Pinned top anchor dots
  for (let c = 0; c < cols; c++) {
    if (c % 3 === 0 || c === cols - 1) {
      ctx.beginPath();
      ctx.arc(originX + c * spacing, startY, 6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.65)';
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawOverlays(): void {
  if (tool === 'rope') {
    drawRopePreview(mousePos.x, mousePos.y);
  } else if (tool === 'cloth') {
    drawClothPreview(mousePos.x, mousePos.y);
  }

  if (isDragging) {
    if (tool === 'wall') {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.75)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(dragStart.x, dragStart.y);
      ctx.lineTo(mousePos.x, mousePos.y);
      ctx.stroke();
    } else if (tool === 'ball') {
      const launch = dragStart.sub(mousePos);
      const tip = dragStart.add(launch);

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dragStart.x, dragStart.y);
      ctx.lineTo(tip.x, tip.y);
      ctx.stroke();

      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.beginPath();
      ctx.arc(dragStart.x, dragStart.y, 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (tool === 'erase') {
    ctx.strokeStyle = 'rgba(248, 113, 113, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(mousePos.x, mousePos.y, 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (activeWell) {
    const isRepulse = activeWell.strength < 0;
    ctx.strokeStyle = isRepulse
      ? 'rgba(248, 113, 113, 0.45)'
      : 'rgba(167, 139, 250, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(activeWell.pos.x, activeWell.pos.y, activeWell.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// --- Fixed-Timestep Simulation Loop ---
const FIXED_DT = 1 / 60;
const MAX_FRAME_TIME = 0.05;
let accumulator = 0;
let lastTime = performance.now();

let frameCount = 0;
let fpsTimer = lastTime;
let fps = 60;

function loop(now: number): void {
  const frameTime = Math.min((now - lastTime) / 1000, MAX_FRAME_TIME);
  lastTime = now;
  accumulator += frameTime;

  while (accumulator >= FIXED_DT) {
    world.step(FIXED_DT, activeWell);
    accumulator -= FIXED_DT;
  }

  world.render(ctx, showGrid, hoveredWall, heatmap);
  drawOverlays();

  frameCount++;
  if (now - fpsTimer >= 500) {
    fps = Math.round((frameCount * 1000) / (now - fpsTimer));
    frameCount = 0;
    fpsTimer = now;
    statsEl.textContent = `Bodies: ${world.bodies.length} | Walls: ${world.walls.length} | Tool: ${tool.toUpperCase()} | Heatmap: ${heatmap ? 'ON' : 'OFF'} | FPS: ${fps}`;
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);