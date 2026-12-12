// Crown Dash — player icons for every mode. All drawing is centered on (0,0), canvas y-down, size = 1 block in pixels.

export const COLORS = ['#7dff4d', '#38c8ff', '#ffd93b', '#ff5fd2', '#ff4d4d', '#ff9a2e', '#b15cff', '#ffffff',
  '#3bffcf', '#2f6bff', '#ff2e7e', '#a8ff3b', '#ffe9a8', '#6b3bff', '#1a1a1a', '#8a8a8a'];

export const DESIGNS = ['Classic', 'Diamond', 'Target', 'Smile', 'Split', 'Cross', 'Visor', 'Star', 'Grid', 'Crown', 'Kitty', 'Bolt'];

function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }

// The cube face: drawn inside a square of side s
export function drawCube(ctx, s, c1, c2, design) {
  const h = s / 2, lw = Math.max(1, s * 0.07);
  ctx.lineJoin = 'round';
  ctx.fillStyle = c1; ctx.strokeStyle = '#000'; ctx.lineWidth = lw;
  ctx.fillRect(-h, -h, s, s);
  const q = s * 0.18;
  ctx.fillStyle = c2;
  switch (design % DESIGNS.length) {
    case 0: // classic: inner frame + eyes + mouth
      ctx.strokeStyle = c2; ctx.lineWidth = s * 0.08; ctx.strokeRect(-h + s * 0.14, -h + s * 0.14, s * 0.72, s * 0.72);
      ctx.fillRect(-s * 0.24, -s * 0.2, s * 0.14, s * 0.14); ctx.fillRect(s * 0.1, -s * 0.2, s * 0.14, s * 0.14);
      ctx.fillRect(-s * 0.2, s * 0.1, s * 0.4, s * 0.08);
      break;
    case 1: ctx.beginPath(); ctx.moveTo(0, -h * 0.72); ctx.lineTo(h * 0.72, 0); ctx.lineTo(0, h * 0.72); ctx.lineTo(-h * 0.72, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c1; ctx.fillRect(-q / 2, -q / 2, q, q); break;
    case 2: ctx.fillRect(-h * 0.7, -h * 0.7, s * 0.7, s * 0.7); ctx.fillStyle = c1; ctx.fillRect(-h * 0.42, -h * 0.42, s * 0.42, s * 0.42);
      ctx.fillStyle = c2; ctx.fillRect(-h * 0.16, -h * 0.16, s * 0.16, s * 0.16); break;
    case 3: ctx.beginPath(); ctx.arc(-s * 0.17, -s * 0.1, s * 0.09, 0, 7); ctx.arc(s * 0.17, -s * 0.1, s * 0.09, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.lineWidth = s * 0.08; ctx.strokeStyle = c2; ctx.arc(0, s * 0.02, s * 0.22, 0.3, Math.PI - 0.3); ctx.stroke(); break;
    case 4: ctx.beginPath(); ctx.moveTo(-h, h); ctx.lineTo(h, -h); ctx.lineTo(h, h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#000'; ctx.fillRect(-s * 0.22, -s * 0.18, s * 0.12, s * 0.12); ctx.fillRect(s * 0.1, -s * 0.18, s * 0.12, s * 0.12); break;
    case 5: ctx.lineWidth = s * 0.16; ctx.strokeStyle = c2; ctx.beginPath(); ctx.moveTo(-h * 0.6, -h * 0.6); ctx.lineTo(h * 0.6, h * 0.6); ctx.moveTo(h * 0.6, -h * 0.6); ctx.lineTo(-h * 0.6, h * 0.6); ctx.stroke(); break;
    case 6: ctx.fillRect(-h * 0.8, -s * 0.18, s * 0.8, s * 0.2); ctx.fillStyle = '#000'; ctx.fillRect(-h * 0.5, -s * 0.13, s * 0.14, s * 0.1); ctx.fillRect(h * 0.22, -s * 0.13, s * 0.14, s * 0.1);
      ctx.fillStyle = c2; ctx.fillRect(-s * 0.16, s * 0.18, s * 0.32, s * 0.08); break;
    case 7: ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, r = i % 2 ? h * 0.3 : h * 0.78; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill(); break;
    case 8: { const g = s * 0.28; ctx.fillRect(-g - s * 0.04, -g - s * 0.04, g, g); ctx.fillRect(s * 0.04, s * 0.04, g, g); ctx.globalAlpha = 0.45; ctx.fillRect(s * 0.04, -g - s * 0.04, g, g); ctx.fillRect(-g - s * 0.04, s * 0.04, g, g); ctx.globalAlpha = 1; break; }
    case 9: ctx.beginPath(); ctx.moveTo(-h * 0.7, h * 0.45); ctx.lineTo(-h * 0.7, -h * 0.35); ctx.lineTo(-h * 0.35, 0); ctx.lineTo(0, -h * 0.6); ctx.lineTo(h * 0.35, 0); ctx.lineTo(h * 0.7, -h * 0.35); ctx.lineTo(h * 0.7, h * 0.45); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
    case 10: ctx.beginPath(); ctx.moveTo(-h, -h); ctx.lineTo(-h * 0.45, -h); ctx.lineTo(-h, -h * 0.45); ctx.fill(); ctx.beginPath(); ctx.moveTo(h, -h); ctx.lineTo(h * 0.45, -h); ctx.lineTo(h, -h * 0.45); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-s * 0.17, -s * 0.02, s * 0.07, s * 0.12, 0, 0, 7); ctx.ellipse(s * 0.17, -s * 0.02, s * 0.07, s * 0.12, 0, 0, 7); ctx.fill();
      ctx.fillRect(-s * 0.04, s * 0.15, s * 0.08, s * 0.06); break;
    case 11: ctx.beginPath(); ctx.moveTo(h * 0.15, -h * 0.8); ctx.lineTo(-h * 0.45, h * 0.1); ctx.lineTo(-h * 0.02, h * 0.1); ctx.lineTo(-h * 0.2, h * 0.8); ctx.lineTo(h * 0.5, -h * 0.15); ctx.lineTo(h * 0.05, -h * 0.15); ctx.closePath(); ctx.fill(); ctx.stroke(); break;
  }
  ctx.strokeStyle = '#000'; ctx.lineWidth = lw; ctx.strokeRect(-h, -h, s, s);
}

export function drawShip(ctx, s, c1, c2, design) {
  const lw = Math.max(1, s * 0.07);
  // little cube riding on top
  ctx.save(); ctx.translate(-s * 0.05, -s * 0.22); drawCube(ctx, s * 0.5, c1, c2, design); ctx.restore();
  ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = '#000';
  ctx.beginPath();
  ctx.moveTo(-s * 0.62, s * 0.05); ctx.lineTo(s * 0.55, s * 0.02); ctx.lineTo(s * 0.68, s * 0.16); ctx.lineTo(s * 0.4, s * 0.36);
  ctx.lineTo(-s * 0.5, s * 0.36); ctx.lineTo(-s * 0.7, s * 0.22); ctx.closePath();
  ctx.fillStyle = c1; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-s * 0.48, s * 0.17); ctx.lineTo(s * 0.4, s * 0.15); ctx.lineTo(s * 0.3, s * 0.27); ctx.lineTo(-s * 0.42, s * 0.27); ctx.closePath();
  ctx.fillStyle = c2; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-s * 0.7, s * 0.05); ctx.lineTo(-s * 0.85, -s * 0.18); ctx.lineTo(-s * 0.5, s * 0.05); ctx.closePath(); ctx.fillStyle = c2; ctx.fill(); ctx.stroke();
}

export function drawBall(ctx, s, c1, c2, design) {
  const r = s * 0.5, lw = Math.max(1, s * 0.07);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fillStyle = c1; ctx.fill();
  ctx.fillStyle = c2;
  for (let i = 0; i < 4; i++) { ctx.save(); ctx.rotate(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(0, -r * 0.2); ctx.lineTo(r * 0.24, -r * 0.82); ctx.lineTo(-r * 0.24, -r * 0.82); ctx.closePath(); ctx.fill(); ctx.restore(); }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.32, 0, 7); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = lw * 0.8; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.lineWidth = lw; ctx.stroke();
  if (design % 3 === 1) { ctx.fillStyle = '#000'; ctx.fillRect(-r * 0.15, -r * 0.15, r * 0.3, r * 0.3); }
}

export function drawUfo(ctx, s, c1, c2, design) {
  const lw = Math.max(1, s * 0.07);
  ctx.beginPath(); ctx.ellipse(0, -s * 0.12, s * 0.36, s * 0.34, 0, Math.PI, 0); ctx.fillStyle = 'rgba(190,240,255,0.55)'; ctx.fill();
  ctx.save(); ctx.translate(0, -s * 0.16); drawCube(ctx, s * 0.42, c1, c2, design); ctx.restore();
  ctx.beginPath(); ctx.ellipse(0, -s * 0.12, s * 0.36, s * 0.34, 0, Math.PI, 0); ctx.strokeStyle = '#000'; ctx.lineWidth = lw; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.66, s * 0.2, 0, 0, 7); ctx.fillStyle = c1; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, s * 0.14, s * 0.46, s * 0.09, 0, 0, 7); ctx.fillStyle = c2; ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, s * 0.3, s * 0.3, s * 0.06, 0, 0, 7); ctx.fillStyle = '#000'; ctx.fill();
}

export function drawWave(ctx, s, c1, c2) {
  const lw = Math.max(1, s * 0.08);
  ctx.beginPath(); ctx.moveTo(s * 0.55, 0); ctx.lineTo(-s * 0.45, -s * 0.42); ctx.lineTo(-s * 0.22, 0); ctx.lineTo(-s * 0.45, s * 0.42); ctx.closePath();
  ctx.fillStyle = c1; ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 0.25, 0); ctx.lineTo(-s * 0.2, -s * 0.18); ctx.lineTo(-s * 0.1, 0); ctx.lineTo(-s * 0.2, s * 0.18); ctx.closePath(); ctx.fillStyle = c2; ctx.fill();
}

export function drawRobot(ctx, s, c1, c2, design, phase, air) {
  const lw = Math.max(1, s * 0.07);
  ctx.lineWidth = lw; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round';
  // legs
  const a = air ? 0.5 : Math.sin(phase) * 0.6, b = air ? -0.3 : Math.sin(phase + Math.PI) * 0.6;
  for (const [ang, x] of [[a, -s * 0.15], [b, s * 0.15]]) {
    ctx.save(); ctx.translate(x, s * 0.12); ctx.rotate(ang);
    ctx.fillStyle = c2; ctx.fillRect(-s * 0.08, 0, s * 0.16, s * 0.3); ctx.strokeRect(-s * 0.08, 0, s * 0.16, s * 0.3);
    ctx.fillStyle = c1; ctx.fillRect(-s * 0.12, s * 0.27, s * 0.28, s * 0.1); ctx.strokeRect(-s * 0.12, s * 0.27, s * 0.28, s * 0.1);
    ctx.restore();
  }
  ctx.save(); ctx.translate(0, -s * 0.12);
  rr(ctx, -s * 0.38, -s * 0.36, s * 0.76, s * 0.56, s * 0.12); ctx.fillStyle = c1; ctx.fill(); ctx.stroke();
  ctx.fillStyle = c2; ctx.fillRect(-s * 0.28, -s * 0.22, s * 0.56, s * 0.18);
  ctx.fillStyle = '#000'; ctx.fillRect(s * 0.02, -s * 0.18, s * 0.1, s * 0.1); ctx.fillRect(s * 0.16, -s * 0.18, s * 0.1, s * 0.1);
  ctx.fillStyle = c2; ctx.fillRect(-s * 0.48, -s * 0.1, s * 0.12, s * 0.24); ctx.strokeRect(-s * 0.48, -s * 0.1, s * 0.12, s * 0.24);
  ctx.restore();
}

export function drawSpider(ctx, s, c1, c2, design, phase, air) {
  const lw = Math.max(1, s * 0.07);
  ctx.lineWidth = s * 0.09; ctx.strokeStyle = '#000'; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const side = i < 2 ? -1 : 1, k = i % 2;
    const sw = air ? 0.3 : Math.sin(phase + i * 1.6) * 0.35;
    ctx.beginPath(); ctx.moveTo(side * s * 0.15, s * 0.05);
    const kx = side * s * (0.38 + k * 0.1), ky = -s * 0.05 + sw * s * 0.2;
    ctx.lineTo(kx, ky); ctx.lineTo(kx + side * s * 0.1, s * 0.42); ctx.stroke();
    ctx.strokeStyle = c2; ctx.lineWidth = s * 0.045; ctx.stroke(); ctx.strokeStyle = '#000'; ctx.lineWidth = s * 0.09;
  }
  ctx.lineWidth = lw;
  ctx.beginPath(); ctx.ellipse(0, -s * 0.05, s * 0.36, s * 0.26, 0, 0, 7); ctx.fillStyle = c1; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0, -s * 0.1, s * 0.2, s * 0.12, 0, 0, 7); ctx.fillStyle = c2; ctx.fill();
  ctx.fillStyle = '#000'; ctx.fillRect(s * 0.1, -s * 0.12, s * 0.08, s * 0.08);
}

export function drawSwing(ctx, s, c1, c2, design) {
  const lw = Math.max(1, s * 0.07);
  ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = '#000';
  for (const sg of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(-s * 0.1, sg * s * 0.2); ctx.lineTo(-s * 0.62, sg * s * 0.52); ctx.lineTo(-s * 0.3, sg * s * 0.18); ctx.closePath();
    ctx.fillStyle = c2; ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, 7); ctx.fillStyle = c1; ctx.fill(); ctx.stroke();
  ctx.save(); drawCube(ctx, s * 0.42, c2, c1, design); ctx.restore();
}

export function drawPlayer(ctx, mode, s, c1, c2, design, phase = 0, air = false) {
  switch (mode) {
    case 1: return drawShip(ctx, s, c1, c2, design);
    case 2: return drawBall(ctx, s, c1, c2, design);
    case 3: return drawUfo(ctx, s, c1, c2, design);
    case 4: return drawWave(ctx, s, c1, c2, design);
    case 5: return drawRobot(ctx, s, c1, c2, design, phase, air);
    case 6: return drawSpider(ctx, s, c1, c2, design, phase, air);
    case 7: return drawSwing(ctx, s, c1, c2, design);
    default: return drawCube(ctx, s, c1, c2, design);
  }
}

// Draw an icon into a small <canvas> element (menus)
export function iconCanvas(cv, mode, c1, c2, design) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = cv.clientWidth || cv.width, h = cv.clientHeight || cv.height;
  cv.width = w * dpr; cv.height = h * dpr;
  const ctx = cv.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  drawPlayer(ctx, mode, Math.min(w, h) * (mode === 1 || mode === 3 || mode === 7 ? 0.62 : 0.7), c1, c2, design, 0.6, false);
}
