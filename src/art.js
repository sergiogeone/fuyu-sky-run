// Illustrated volumetric cloud sprites and glossy balloons painted to match
// the hand-painted seasonal landscape backgrounds.

function buildCloudPath(ctx, puffs, baseY, baseW) {
  ctx.beginPath();
  const first = puffs[0];
  ctx.moveTo(first.x - first.r * 0.7, baseY);
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i];
    ctx.arc(p.x, p.y, p.r, Math.PI * 0.85, Math.PI * 2.15, false);
  }
  const last = puffs[puffs.length - 1];
  ctx.quadraticCurveTo(last.x + last.r * 0.9, baseY, baseW * 0.88, baseY);
  ctx.quadraticCurveTo(baseW * 0.5, baseY + 6, first.x - first.r * 0.7, baseY);
  ctx.closePath();
}

function paintCloudCanvas(width, height, puffs, baseY, storm = false) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');

  // Soft outer drop-shadow halo for atmospheric depth
  ctx.save();
  ctx.shadowColor = storm ? 'rgba(15, 23, 42, 0.28)' : 'rgba(56, 189, 248, 0.18)';
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  buildCloudPath(ctx, puffs, baseY, width);
  ctx.fillStyle = storm ? '#64748B' : '#F8FAFC';
  ctx.fill();
  ctx.restore();

  // Clip to silhouette for volumetric painted shading
  ctx.save();
  buildCloudPath(ctx, puffs, baseY, width);
  ctx.clip();

  // Base vertical gradient (sunlit top -> cool shaded bottom)
  const grad = ctx.createLinearGradient(0, 4, 0, baseY + 4);
  if (storm) {
    grad.addColorStop(0, '#94A3B8');
    grad.addColorStop(0.55, '#64748B');
    grad.addColorStop(1, '#334155');
  } else {
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.62, '#F1F5F9');
    grad.addColorStop(1, '#CBD5E1');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Volumetric highlights on each puff's upper-left
  for (const p of puffs) {
    const hl = ctx.createRadialGradient(
      p.x - p.r * 0.28,
      p.y - p.r * 0.32,
      p.r * 0.08,
      p.x,
      p.y,
      p.r * 1.05
    );
    if (storm) {
      hl.addColorStop(0, 'rgba(226, 232, 240, 0.42)');
      hl.addColorStop(0.6, 'rgba(148, 163, 184, 0.12)');
      hl.addColorStop(1, 'rgba(51, 65, 85, 0)');
    } else {
      hl.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      hl.addColorStop(0.6, 'rgba(255, 255, 255, 0.35)');
      hl.addColorStop(1, 'rgba(224, 242, 254, 0)');
    }
    ctx.fillStyle = hl;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r * 1.05, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft underside shadow band
  const under = ctx.createLinearGradient(0, baseY - 18, 0, baseY + 6);
  under.addColorStop(0, 'rgba(15, 23, 42, 0)');
  under.addColorStop(1, storm ? 'rgba(15, 23, 42, 0.42)' : 'rgba(100, 116, 139, 0.26)');
  ctx.fillStyle = under;
  ctx.fillRect(0, baseY - 18, width, 26);

  ctx.restore();
  return c;
}

export function createCloudSprites() {
  if (typeof document === 'undefined') return { normal: [], storm: [] };
  const specs = [
    {
      w: 156,
      h: 76,
      baseY: 62,
      puffs: [
        { x: 38, y: 48, r: 22 },
        { x: 66, y: 34, r: 28 },
        { x: 100, y: 38, r: 25 },
        { x: 126, y: 50, r: 19 }
      ]
    },
    {
      w: 196,
      h: 72,
      baseY: 58,
      puffs: [
        { x: 36, y: 48, r: 18 },
        { x: 68, y: 38, r: 24 },
        { x: 106, y: 32, r: 27 },
        { x: 142, y: 40, r: 22 },
        { x: 168, y: 49, r: 16 }
      ]
    },
    {
      w: 132,
      h: 82,
      baseY: 68,
      puffs: [
        { x: 34, y: 52, r: 20 },
        { x: 64, y: 32, r: 30 },
        { x: 98, y: 46, r: 22 }
      ]
    },
    {
      w: 112,
      h: 54,
      baseY: 42,
      puffs: [
        { x: 30, y: 34, r: 15 },
        { x: 56, y: 26, r: 20 },
        { x: 82, y: 34, r: 14 }
      ]
    }
  ];

  return {
    normal: specs.map((s) => paintCloudCanvas(s.w, s.h, s.puffs, s.baseY, false)),
    storm: specs.map((s) => paintCloudCanvas(s.w, s.h, s.puffs, s.baseY, true))
  };
}

const BALLOON_SPECS = [
  { light: '#FCA5A5', mid: '#EF4444', dark: '#991B1B', dx: -22, dy: -46, rx: 11, ry: 14 },
  { light: '#FEF08A', mid: '#FACC15', dark: '#A16207', dx: -6, dy: -56, rx: 12, ry: 15 },
  { light: '#BAE6FD', mid: '#38BDF8', dark: '#0369A1', dx: 11, dy: -51, rx: 11.5, ry: 14.5 },
  { light: '#FBCFE8', mid: '#F472B6', dark: '#9D174D', dx: 25, dy: -42, rx: 10.5, ry: 13 }
];

export function drawIllustratedBalloons(ctx, anchorX, anchorY, animTime) {
  BALLOON_SPECS.forEach((b, idx) => {
    const sway = Math.sin(animTime * 3.6 + idx * 1.15) * 4;
    const bob = Math.cos(animTime * 2.9 + idx * 0.9) * 2.5;
    const bx = anchorX + b.dx + sway;
    const by = anchorY + b.dy + bob;
    const knotY = by + b.ry + 1;

    // Curved string to Fuyu's back harness
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(anchorX, anchorY);
    ctx.quadraticCurveTo(
      anchorX + (b.dx + sway) * 0.42,
      anchorY + b.dy * 0.45,
      bx,
      knotY
    );
    ctx.stroke();

    // Soft shadow behind balloon
    ctx.shadowColor = 'rgba(15, 23, 42, 0.32)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;

    // Volumetric balloon body (smooth bezier oval)
    ctx.beginPath();
    ctx.ellipse(bx, by, b.rx, b.ry, sway * 0.015, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(
      bx - b.rx * 0.35,
      by - b.ry * 0.35,
      b.rx * 0.12,
      bx,
      by,
      b.ry * 1.15
    );
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.22, b.light);
    grad.addColorStop(0.65, b.mid);
    grad.addColorStop(1, b.dark);
    ctx.fillStyle = grad;
    ctx.fill();

    // Balloon knot triangle
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.moveTo(bx - 2.5, knotY + 2);
    ctx.lineTo(bx + 2.5, knotY + 2);
    ctx.lineTo(bx, knotY - 2);
    ctx.closePath();
    ctx.fillStyle = b.dark;
    ctx.fill();

    // Glossy specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.ellipse(bx - b.rx * 0.36, by - b.ry * 0.32, b.rx * 0.22, b.ry * 0.32, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}
