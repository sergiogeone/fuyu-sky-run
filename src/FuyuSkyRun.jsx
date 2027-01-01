import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Trophy, Volume2, VolumeX, X } from 'lucide-react';
import { sfx } from './sfx';
import { loadGameSprites } from './sprites';
import { createCloudSprites, drawIllustratedBalloons } from './art';
import welcomeBg from './assets/welcome_bg.webp';
import gameoverFuyu from './assets/gameover_fuyu.webp';
import pkg from '../package.json';

const GAME_VERSION = `v${pkg.version}`;

const BASE_W = 768;
const H = 432;
const GROUND_Y = 360;
const FUYU_H = 46;
const FUYUR_H = 44;
const FUYU_X = 96;
const MAX_LIVES = 1;
const BONE_ENERGY = 20; // 5 bones -> 100%
const FLIGHT_DRAIN_PER_SEC = 100 / 18; // Fixed 18s flight duration
const SKY_CAMERA_Y = 340; // Camera rises high into the clouds so ground disappears
const SEASON_DURATION = 50; // ~50s per season
const COMBO_DURATION = 2.0;
const COYOTE_TIME = 0.11;
const JUMP_BUFFER_TIME = 0.13;
const BEST_SCORE_KEY = 'fuyu_sky_run_v2_best_score';

function drawIllustratedCloud(ctx, cloudSprites, cloud, storm = false) {
  const list = storm ? cloudSprites?.storm : cloudSprites?.normal;
  if (!list || list.length === 0) return;
  const img = list[cloud.variant % list.length];
  if (!img) return;
  ctx.save();
  ctx.globalAlpha = cloud.alpha;
  ctx.drawImage(
    img,
    Math.round(cloud.x),
    Math.round(cloud.y),
    Math.round(img.width * cloud.scale),
    Math.round(img.height * cloud.scale)
  );
  ctx.restore();
}

function drawMudPuddle(ctx, x, y, w, h) {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.save();
  ctx.fillStyle = '#451A03';
  ctx.beginPath();
  ctx.ellipse(rx + w / 2, ry + h / 2 + 2, w / 2, h / 2 + 1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#78350F';
  ctx.beginPath();
  ctx.ellipse(rx + w / 2, ry + h / 2 + 1, w / 2 - 3, h / 2 - 1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#D97706';
  ctx.beginPath();
  ctx.ellipse(rx + w * 0.36, ry + h * 0.45, w * 0.14, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlaneWarning(ctx, y, now, curW, vy = 0) {
  const blink = Math.floor(now / 90) % 2 === 0;
  const wy = Math.max(46, Math.min(H - 46, Math.round(y + 18)));
  ctx.save();
  ctx.fillStyle = blink ? '#EF4444' : '#F97316';
  ctx.fillRect(curW - 36, wy - 12, 26, 24);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.strokeRect(curW - 36, wy - 12, 26, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  const label = vy > 5 ? '!↘' : vy < -5 ? '!↗' : '!';
  ctx.fillText(label, curW - 23, wy + 5);
  ctx.restore();
}

const PLANE_PATTERNS = [
  'vertical_pair',
  'offset_pair',
  'staggered_trio',
  'wall_gap',
  'crossing'
];

function buildPlanePattern(pattern, flightProgress, planeH) {
  const ph = planeH || 44;
  const topY = 46;
  const botY = H - ph - 34; // ~354 when ph=44
  // Guaranteed passable gap: at least 2x Fuyur height (88px), wider early in flight
  const gap = Math.round(138 - flightProgress * 40); // 138px -> 98px (>= 2.2x FUYUR_H)
  const stagger = 0.44 - flightProgress * 0.14; // 0.44s -> 0.30s

  if (pattern === 'vertical_pair') {
    const centerY = 175 + (Math.random() - 0.5) * 60;
    const highY = Math.max(topY, Math.round(centerY - gap / 2 - ph));
    const lowY = Math.min(botY, Math.round(centerY + gap / 2));
    return [
      { y: highY, delay: 0, vy: 0 },
      { y: lowY, delay: 0, vy: 0 }
    ];
  }

  if (pattern === 'offset_pair') {
    const highFirst = Math.random() < 0.5;
    const yHigh = topY + Math.round(Math.random() * 44);
    const yLow = botY - Math.round(Math.random() * 44);
    return [
      { y: highFirst ? yHigh : yLow, delay: 0, vy: 0 },
      { y: highFirst ? yLow : yHigh, delay: stagger, vy: 0 }
    ];
  }

  if (pattern === 'staggered_trio') {
    const goDown = Math.random() < 0.5;
    const midY = Math.round((topY + botY) / 2);
    const ys = goDown ? [topY + 8, midY, botY - 8] : [botY - 8, midY, topY + 8];
    const step = 0.38 - flightProgress * 0.1;
    return [
      { y: ys[0], delay: 0, vy: 0 },
      { y: ys[1], delay: step, vy: 0 },
      { y: ys[2], delay: step * 2, vy: 0 }
    ];
  }

  if (pattern === 'wall_gap') {
    const slots = [46, 102, 158, 214, 270, 326];
    const posChoice = Math.random();
    const gapTop = posChoice < 0.33 ? 46 : posChoice < 0.66 ? 148 : 246;
    const gapBot = gapTop + gap;
    return slots
      .filter((sy) => sy + ph <= gapTop + 6 || sy >= gapBot - 6)
      .map((sy) => ({ y: sy, delay: 0, vy: 0 }));
  }

  // 'crossing': two planes converging from opposite heights leaving a clear center gap
  return [
    { y: topY + 4, delay: 0, vy: 34 },
    { y: botY - 4, delay: 0, vy: -34 }
  ];
}

const SEASONS = [
  {
    id: 'spring',
    name: 'Primavera',
    emoji: '🌸',
    skyTop: '#38BDF8',
    skyBottom: '#E0F2FE',
    sunColor: '#FDE047',
    hillFar: '#86EFAC',
    hillNear: '#4ADE80',
    groundTop: '#22C55E',
    groundDirt: '#92400E',
    groundTrim: '#15803D',
    particleColor: '#F9A8D4'
  },
  {
    id: 'summer',
    name: 'Verano',
    emoji: '☀️',
    skyTop: '#0284C7',
    skyBottom: '#FEF08A',
    sunColor: '#FACC15',
    hillFar: '#A3E635',
    hillNear: '#84CC16',
    groundTop: '#65A30D',
    groundDirt: '#A16207',
    groundTrim: '#4D7C0F',
    particleColor: '#FEF9C3'
  },
  {
    id: 'autumn',
    name: 'Otoño',
    emoji: '🍂',
    skyTop: '#C2410C',
    skyBottom: '#FED7AA',
    sunColor: '#FB923C',
    hillFar: '#F59E0B',
    hillNear: '#D97706',
    groundTop: '#B45309',
    groundDirt: '#78350F',
    groundTrim: '#92400E',
    particleColor: '#EA580C'
  },
  {
    id: 'winter',
    name: 'Invierno',
    emoji: '❄️',
    skyTop: '#1E3A8A',
    skyBottom: '#BAE6FD',
    sunColor: '#E0F2FE',
    hillFar: '#CBD5E1',
    hillNear: '#94A3B8',
    groundTop: '#F8FAFC',
    groundDirt: '#64748B',
    groundTrim: '#CBD5E1',
    particleColor: '#FFFFFF'
  }
];

function drawHeart(ctx, x, y, filled) {
  ctx.fillStyle = filled ? '#EF4444' : 'rgba(15, 23, 42, 0.35)';
  ctx.fillRect(x + 2, y, 5, 4);
  ctx.fillRect(x + 9, y, 5, 4);
  ctx.fillRect(x, y + 2, 16, 6);
  ctx.fillRect(x + 2, y + 8, 12, 3);
  ctx.fillRect(x + 4, y + 11, 8, 2);
  ctx.fillRect(x + 6, y + 13, 4, 2);
  if (filled) {
    ctx.fillStyle = '#FCA5A5';
    ctx.fillRect(x + 3, y + 3, 3, 2);
  }
}

function sampleSkyPalette(bgImg, fallbackTop, fallbackBottom) {
  try {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 4;
    const cctx = c.getContext('2d');
    // Sample middle 40% of the very top strip (avoids edge trees)
    const sx = Math.floor(bgImg.width * 0.3);
    const sw = Math.floor(bgImg.width * 0.4);
    cctx.drawImage(bgImg, sx, 0, sw, 6, 0, 0, 32, 4);
    const data = cctx.getImageData(0, 0, 32, 4).data;
    let r = 0;
    let g = 0;
    let b = 0;
    const count = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
    }
    r = Math.round(r / count);
    g = Math.round(g / count);
    b = Math.round(b / count);
    const zr = Math.max(12, Math.round(r * 0.72));
    const zg = Math.max(20, Math.round(g * 0.78));
    const zb = Math.min(255, Math.round(b * 0.96 + 12));
    return {
      r,
      g,
      b,
      edge: `rgb(${r}, ${g}, ${b})`,
      zenith: `rgb(${zr}, ${zg}, ${zb})`
    };
  } catch {
    return {
      r: null,
      g: null,
      b: null,
      edge: fallbackBottom,
      zenith: fallbackTop
    };
  }
}

export function formatScoreTime(seconds) {
  const s = Math.max(0, Number(seconds) || 0);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return mins > 0 ? `${String(mins).padStart(2, '0')}:${rem}` : `${s.toFixed(1)}s`;
}

export default function FuyuSkyRun({
  onGameOver,
  modalOpen = false,
  restartSignal = 0,
  isFullscreen = false,
  onToggleFullscreen,
  gameOverContent = null,
  scores = [],
  onShowRanking = null
}) {
  const outerRef = useRef(null);
  const canvasRef = useRef(null);
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;
  const isFullscreenRef = useRef(isFullscreen);
  isFullscreenRef.current = isFullscreen;

  const [canvasW, setCanvasW] = useState(BASE_W);
  const canvasWRef = useRef(BASE_W);
  const [showRanking, setShowRanking] = useState(false);

  const spritesRef = useRef(null);
  const cloudSpritesRef = useRef(null);
  const [spritesReady, setSpritesReady] = useState(false);

  const [uiState, setUiState] = useState('idle');
  const [gameOverSummary, setGameOverSummary] = useState(() => {
    let savedBest = 0;
    try {
      savedBest = Number(localStorage.getItem(BEST_SCORE_KEY)) || 0;
    } catch {
      savedBest = 0;
    }
    return {
      score: 0,
      bestScore: savedBest,
      prevBest: savedBest,
      isNewRecord: false,
      diff: 0,
      seasonName: 'Primavera',
      seasonEmoji: '🌸',
      cycles: 0
    };
  });
  const gameOverAtRef = useRef(0);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  useEffect(() => {
    mutedRef.current = muted;
    sfx.setMusicMuted(muted);
  }, [muted]);

  useEffect(() => {
    cloudSpritesRef.current = createCloudSprites();
    let active = true;
    loadGameSprites().then((loaded) => {
      if (!active) return;
      spritesRef.current = loaded;
      setSpritesReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isFullscreen) {
      canvasWRef.current = BASE_W;
      setCanvasW(BASE_W);
      return;
    }
    const updateSize = () => {
      const el = outerRef.current;
      if (!el) return;
      const vw = el.clientWidth || window.innerWidth;
      const vh = el.clientHeight || window.innerHeight;
      if (vw > 0 && vh > 0) {
        const aspect = vw / vh;
        const nextW =
          aspect > 16 / 9
            ? Math.min(1200, Math.max(BASE_W, Math.round(H * aspect)))
            : BASE_W;
        canvasWRef.current = nextW;
        setCanvasW(nextW);
      }
    };
    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    if (ro && outerRef.current) ro.observe(outerRef.current);
    window.addEventListener('resize', updateSize);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateSize);
    };
  }, [isFullscreen]);

  const gameRef = useRef(null);

  const resetAndStart = useCallback(() => {
    sfx.stopFlightMusic();
    setShowRanking(false);
    const curW = canvasWRef.current;
    gameRef.current = {
      status: 'playing',
      elapsed: 0,
      score: 0,
      lives: MAX_LIVES,
      energy: 0,
      boneStreak: 0,
      comboMult: 1,
      comboTimer: 0,
      coyoteTimer: 0,
      jumpBufferTimer: 0,
      isFlying: false,
      isParachuting: false,
      cameraY: 0,
      invulnTimer: 0,
      flapTimer: 0,
      transformTimer: 0,
      fuyuY: GROUND_Y - FUYU_H,
      fuyuVy: 0,
      onGround: true,
      speed: 300,
      groundScroll: 0,
      hillScroll: 0,
      cloudScroll: 0,
      bgScroll: 0,
      animTime: 0,
      frame: 0,
      spawnTimer: 2.5,
      boneTimer: 1.0,
      fgCloudTimer: 0.35,
      lastSeasonIdx: 0,
      prevSeasonIdx: 0,
      seasonBlend: 1,
      seasonBannerTimer: 2.2,
      seasonGraceTimer: 0,
      cycleCount: 0,
      mudSlowTimer: 0,
      windCooldown: 7.5,
      windWarningTimer: 0,
      windActiveTimer: 0,
      slipTimer: 0,
      winterCurrentDir: 1,
      winterCurrentTimer: 4.5,
      obstacles: [],
      planeWarnings: [],
      lastPlanePattern: null,
      mudPuddles: [],
      bones: [],
      fgClouds: [],
      bgCloudsFar: Array.from({ length: 5 }, (_, idx) => ({
        x: idx * 230 + Math.random() * 80,
        y: 22 + Math.random() * 140,
        scale: 0.48 + Math.random() * 0.24,
        speedMult: 0.14 + Math.random() * 0.08,
        alpha: 0.46,
        variant: idx % 4
      })),
      bgCloudsMid: Array.from({ length: 5 }, (_, idx) => ({
        x: idx * 220 + 60 + Math.random() * 80,
        y: 65 + Math.random() * 185,
        scale: 0.72 + Math.random() * 0.32,
        speedMult: 0.28 + Math.random() * 0.12,
        alpha: 0.72,
        variant: (idx + 1) % 4
      })),
      sparkles: [],
      popups: [],
      particles: Array.from({ length: 36 }, () => ({
        x: Math.random() * curW,
        y: Math.random() * (GROUND_Y - 20),
        vx: -25 - Math.random() * 40,
        vy: 16 + Math.random() * 24,
        size: 3 + Math.floor(Math.random() * 3)
      }))
    };
    setUiState('playing');
  }, []);

  useEffect(() => {
    if (restartSignal > 0) {
      resetAndStart();
    }
  }, [restartSignal, resetAndStart]);

  const triggerAction = useCallback(() => {
    if (modalOpenRef.current) return;
    sfx.unlock();
    const g = gameRef.current;
    if (!g) {
      resetAndStart();
      return;
    }
    if (g.status === 'gameover') {
      if (performance.now() - gameOverAtRef.current > 180) {
        resetAndStart();
      }
      return;
    }
    if (g.status !== 'playing') {
      return;
    }
    if (g.isFlying) {
      g.fuyuVy = -295;
      g.flapTimer = 0.16;
      sfx.flap(mutedRef.current);
    } else if (!g.isParachuting) {
      if ((g.onGround || g.coyoteTimer > 0) && g.slipTimer <= 0) {
        g.fuyuVy = -605;
        g.onGround = false;
        g.coyoteTimer = 0;
        g.jumpBufferTimer = 0;
        sfx.jump(mutedRef.current);
      } else {
        g.jumpBufferTimer = JUMP_BUFFER_TIME;
      }
    }
  }, [resetAndStart]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (modalOpenRef.current) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || (e.code === 'Enter' && gameRef.current?.status === 'gameover')) {
        e.preventDefault();
        triggerAction();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerAction]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const W = canvasWRef.current;

      const sprites = spritesRef.current;
      const cloudSprites = cloudSpritesRef.current;
      const g = gameRef.current;

      if (g && g.status === 'playing') {
        g.elapsed += dt;
        g.animTime += dt;
        g.frame = Math.floor(g.animTime * 9);

        const seasonIdx = Math.floor(g.elapsed / SEASON_DURATION) % SEASONS.length;
        const season = SEASONS[seasonIdx];
        const cycleCount = Math.floor(g.elapsed / (SEASON_DURATION * SEASONS.length));
        g.cycleCount = cycleCount;

        if (seasonIdx !== g.lastSeasonIdx) {
          g.prevSeasonIdx = g.lastSeasonIdx;
          g.lastSeasonIdx = seasonIdx;
          g.seasonBlend = 0;
          g.seasonBannerTimer = 2.6;
          g.seasonGraceTimer = 2.0; // No new obstacles right on season transition
          sfx.season(mutedRef.current);
        }
        if (g.seasonBlend < 1) {
          g.seasonBlend = Math.min(1, g.seasonBlend + dt / 1.5);
        }
        if (g.seasonGraceTimer > 0) {
          g.seasonGraceTimer = Math.max(0, g.seasonGraceTimer - dt);
        }

        if (g.mudSlowTimer > 0) g.mudSlowTimer = Math.max(0, g.mudSlowTimer - dt);
        if (g.slipTimer > 0) g.slipTimer = Math.max(0, g.slipTimer - dt);

        // Autumn wind gusts (1s warning before gust)
        if (season.id === 'autumn' && !g.isFlying && !g.isParachuting) {
          if (g.windWarningTimer > 0) {
            g.windWarningTimer = Math.max(0, g.windWarningTimer - dt);
            if (g.windWarningTimer <= 0) {
              g.windActiveTimer = 3.8;
            }
          } else if (g.windActiveTimer > 0) {
            g.windActiveTimer = Math.max(0, g.windActiveTimer - dt);
            if (g.windActiveTimer <= 0) {
              g.windCooldown = 8.0 + Math.random() * 4.0;
            }
          } else {
            g.windCooldown -= dt;
            if (g.windCooldown <= 0) {
              g.windWarningTimer = 1.0;
              sfx.windWarn(mutedRef.current);
            }
          }
        } else {
          g.windWarningTimer = 0;
          g.windActiveTimer = 0;
        }

        // Speed scales with elapsed time and completed cycles, modified by mud & wind
        const baseSpeed = Math.min(720, 300 + g.elapsed * 1.6 + cycleCount * 38);
        let speedMult = 1;
        if (g.mudSlowTimer > 0) speedMult *= 0.68;
        if (g.windActiveTimer > 0) speedMult *= 0.78;
        g.speed = baseSpeed * speedMult;

        g.groundScroll = (g.groundScroll + g.speed * dt) % 48;
        g.hillScroll = (g.hillScroll + g.speed * 0.25 * dt) % 240;
        g.cloudScroll = (g.cloudScroll + g.speed * 0.12 * dt) % 880;
        const bgW = sprites?.backgrounds?.[season.id]?.width || 2780;
        g.bgScroll = (g.bgScroll + g.speed * 0.35 * dt) % (bgW * 2);

        if (g.invulnTimer > 0) g.invulnTimer = Math.max(0, g.invulnTimer - dt);
        if (g.flapTimer > 0) g.flapTimer = Math.max(0, g.flapTimer - dt);
        if (g.transformTimer > 0) g.transformTimer = Math.max(0, g.transformTimer - dt);
        if (g.seasonBannerTimer > 0) g.seasonBannerTimer = Math.max(0, g.seasonBannerTimer - dt);
        if (g.jumpBufferTimer > 0) g.jumpBufferTimer = Math.max(0, g.jumpBufferTimer - dt);
        if (g.comboTimer > 0) {
          g.comboTimer = Math.max(0, g.comboTimer - dt);
          if (g.comboTimer <= 0) {
            g.boneStreak = 0;
            g.comboMult = 1;
          }
        }

        // Physics & vertical camera
        if (g.isFlying) {
          g.coyoteTimer = 0;
          g.slipTimer = 0;
          g.cameraY = Math.min(SKY_CAMERA_Y, g.cameraY + 310 * dt);
          g.energy = Math.max(0, g.energy - FLIGHT_DRAIN_PER_SEC * dt);
          g.fuyuVy += 740 * dt;

          // Winter vertical wind currents during flight
          if (season.id === 'winter') {
            g.winterCurrentTimer -= dt;
            if (g.winterCurrentTimer <= 0) {
              g.winterCurrentDir *= -1;
              g.winterCurrentTimer = 4.2 + Math.random() * 1.5;
            }
            g.fuyuVy += g.winterCurrentDir * 155 * dt;
          }

          g.fuyuVy = Math.min(290, g.fuyuVy);
          g.fuyuY += g.fuyuVy * dt;

          if (g.fuyuY < 42) {
            g.fuyuY = 42;
            g.fuyuVy = 0;
          }
          const maxFlyY = g.cameraY > 80 ? H - FUYUR_H - 34 : GROUND_Y - FUYUR_H - 18;
          if (g.fuyuY > maxFlyY) {
            g.fuyuY = maxFlyY;
            g.fuyuVy = 0;
          }

          if (g.energy <= 0) {
            g.isFlying = false;
            g.isParachuting = true;
            g.planeWarnings = [];
            g.fuyuVy = 18;
            g.invulnTimer = Math.max(g.invulnTimer, 1.5);
            g.onGround = false;
            sfx.stopFlightMusic();
          }
        } else if (g.isParachuting) {
          g.coyoteTimer = 0;
          g.slipTimer = 0;
          g.cameraY = Math.max(0, g.cameraY - 125 * dt);
          // Gentle slow descent with colorful balloons
          g.fuyuVy = Math.min(78, g.fuyuVy + 160 * dt);
          g.fuyuY += g.fuyuVy * dt;

          const floorY = GROUND_Y - FUYU_H;
          if (g.fuyuY >= floorY) {
            g.fuyuY = floorY;
            g.fuyuVy = 0;
          }
          if (g.cameraY <= 0 && g.fuyuY >= floorY) {
            g.cameraY = 0;
            g.fuyuY = floorY;
            g.fuyuVy = 0;
            g.onGround = true;
            g.coyoteTimer = COYOTE_TIME;
            g.isParachuting = false;
            for (let s = 0; s < 10; s++) {
              const ang = (Math.PI * 2 * s) / 10;
              g.sparkles.push({
                x: FUYU_X + 26,
                y: g.fuyuY + 10,
                vx: Math.cos(ang) * (40 + Math.random() * 45),
                vy: Math.sin(ang) * (40 + Math.random() * 45) - 35,
                life: 0.45
              });
            }
          }
        } else {
          if (g.onGround) {
            g.coyoteTimer = COYOTE_TIME;
          } else {
            g.coyoteTimer = Math.max(0, g.coyoteTimer - dt);
          }
          g.cameraY = Math.max(0, g.cameraY - 300 * dt);
          const gravity = g.windActiveTimer > 0 ? 1740 * 1.24 : 1740;
          g.fuyuVy += gravity * dt;
          g.fuyuY += g.fuyuVy * dt;
          if (g.fuyuY >= GROUND_Y - FUYU_H) {
            const wasAirborne = !g.onGround;
            g.fuyuY = GROUND_Y - FUYU_H;
            if (wasAirborne && season.id === 'winter') {
              g.slipTimer = 0.2;
            }
            if (g.jumpBufferTimer > 0 && g.slipTimer <= 0) {
              g.fuyuVy = -605;
              g.onGround = false;
              g.coyoteTimer = 0;
              g.jumpBufferTimer = 0;
              sfx.jump(mutedRef.current);
            } else {
              g.fuyuVy = 0;
              g.onGround = true;
              g.coyoteTimer = COYOTE_TIME;
            }
          }
        }

        // Sky clouds (far, mid, and foreground parallax layers)
        if (g.cameraY > 20) {
          for (const bc of g.bgCloudsFar) {
            bc.x -= g.speed * bc.speedMult * dt;
            if (bc.x < -220) {
              bc.x = W + 40 + Math.random() * 100;
              bc.y = 20 + Math.random() * 145;
              bc.variant = Math.floor(Math.random() * 4);
            }
          }
          for (const bc of g.bgCloudsMid) {
            bc.x -= g.speed * bc.speedMult * dt;
            if (bc.x < -240) {
              bc.x = W + 40 + Math.random() * 100;
              bc.y = 58 + Math.random() * 190;
              bc.variant = Math.floor(Math.random() * 4);
            }
          }
        }
        if (g.isFlying || g.isParachuting || g.cameraY > 60) {
          g.fgCloudTimer -= dt;
          if (g.fgCloudTimer <= 0) {
            g.fgClouds.push({
              x: W + 60,
              y: 22 + Math.random() * (H - 120),
              scale: 0.85 + Math.random() * 0.55,
              speedMult: 1.24 + Math.random() * 0.32,
              alpha: 0.42 + Math.random() * 0.16,
              variant: Math.floor(Math.random() * 4)
            });
            g.fgCloudTimer = 0.7 + Math.random() * 0.85;
          }
        }
        for (let i = g.fgClouds.length - 1; i >= 0; i--) {
          const fc = g.fgClouds[i];
          fc.x -= g.speed * fc.speedMult * dt;
          if (fc.x < -260) {
            g.fgClouds.splice(i, 1);
          }
        }

        // Plane entry warnings countdown -> spawn plane
        for (let i = g.planeWarnings.length - 1; i >= 0; i--) {
          const pwObj = g.planeWarnings[i];
          if ((pwObj.delay || 0) > 0) {
            pwObj.delay -= dt;
            continue;
          }
          pwObj.timer -= dt;
          if (pwObj.timer <= 0) {
            g.planeWarnings.splice(i, 1);
            const planeSprite = sprites?.planes[pwObj.seasonId || season.id];
            const pw = planeSprite?.width || 68;
            const ph = planeSprite?.height || 44;
            g.obstacles.push({
              type: 'plane',
              x: W + 24,
              y: pwObj.y,
              vy: pwObj.vy || 0,
              w: pw,
              h: ph,
              speedMult: 1.18 * (pwObj.speedScale || 1),
              grazed: false,
              nearMissed: false
            });
          }
        }

        // Spawn obstacles (blocked during 2s season transition grace period)
        const densityMult = Math.pow(0.92, cycleCount);
        g.spawnTimer -= dt;
        if (g.spawnTimer <= 0 && g.seasonGraceTimer <= 0) {
          if (g.isFlying) {
            const flightProgress = Math.max(0, Math.min(1, 1 - g.energy / 100));
            const third = flightProgress < 1 / 3 ? 0 : flightProgress < 2 / 3 ? 1 : 2;
            const pool =
              third === 0
                ? ['vertical_pair', 'crossing']
                : third === 1
                  ? ['offset_pair', 'staggered_trio']
                  : ['wall_gap'];
            const speedScale = 1 + third * 0.15; // +15% plane speed per third
            const candidates = pool.filter((p) => p !== g.lastPlanePattern);
            const chosen = candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
            g.lastPlanePattern = chosen;

            const planeSprite = sprites?.planes[season.id];
            const planeH = planeSprite?.height || 44;
            const items = buildPlanePattern(chosen, flightProgress, planeH);
            const warnDur = Math.max(0.55, 0.76 - flightProgress * 0.16);
            let maxDelay = 0;
            for (const item of items) {
              if (item.delay > maxDelay) maxDelay = item.delay;
              g.planeWarnings.push({
                y: item.y,
                vy: item.vy || 0,
                delay: item.delay || 0,
                timer: warnDur,
                speedScale,
                seasonId: season.id
              });
            }
            const breather = Math.max(0.45, (1.05 - third * 0.25) * densityMult);
            g.spawnTimer = maxDelay + warnDur + breather;
          } else if (!g.isParachuting && g.cameraY < 20) {
            if (season.id === 'summer' && Math.random() < 0.34) {
              g.mudPuddles.push({
                x: W + 24,
                y: GROUND_Y - 4,
                w: 66,
                h: 12,
                hit: false
              });
              g.spawnTimer = Math.max(0.7, (1.15 + Math.random() * 0.45) * densityMult);
            } else {
              const isHedge = Math.random() < 0.58;
              const hedgeSprite = sprites?.hedges[season.id];
              const dogSprite = sprites?.smallDogs?.[0];
              const ow = isHedge ? hedgeSprite?.width || 52 : dogSprite?.width || 53;
              const oh = isHedge ? hedgeSprite?.height || 44 : dogSprite?.height || 34;
              g.obstacles.push({
                type: 'ground',
                kind: isHedge ? 'hedge' : 'dog',
                x: W + 24,
                y: GROUND_Y - oh,
                w: ow,
                h: oh,
                speedMult: isHedge ? 1 : 1.08,
                grazed: false,
                nearMissed: false
              });
              const baseGroundInterval = Math.max(0.75, (1.42 - g.elapsed * 0.002 + Math.random() * 0.5) * densityMult);
              g.spawnTimer = g.elapsed < 5.0 ? Math.max(baseGroundInterval, 2.0) : baseGroundInterval;
            }
          }
        }

        // Spawn bones (Spring = abundant, Summer = high arcs, Autumn = occasional 3x golden bones)
        g.boneTimer -= dt;
        if (g.boneTimer <= 0) {
          const isSky = g.isFlying;
          const isGolden = season.id === 'autumn' && Math.random() < 0.28;
          let boneY;
          if (isSky) {
            boneY = 56 + Math.random() * (g.cameraY > 80 ? H - 140 : GROUND_Y - 130);
          } else if (season.id === 'summer') {
            boneY = GROUND_Y - (Math.random() < 0.72 ? 104 : 84);
          } else if (isGolden) {
            boneY = GROUND_Y - 102; // Higher/riskier arc for 3x golden bone
          } else {
            boneY = GROUND_Y - (Math.random() < 0.5 ? 92 : 44);
          }
          if (isSky || (!g.isParachuting && g.cameraY < 20)) {
            const basePts = isSky ? 15 : 5;
            g.bones.push({
              x: W + 24,
              y: boneY,
              w: sprites?.bone?.width || 27,
              h: sprites?.bone?.height || 26,
              isSky,
              isGolden,
              points: isGolden ? basePts * 3 : basePts,
              bob: Math.random() * Math.PI * 2,
              missed: false
            });
          }
          if (isSky) {
            g.boneTimer = 1.7 + Math.random() * 1.0;
          } else if (season.id === 'spring') {
            g.boneTimer = 1.15 + Math.random() * 0.75;
          } else if (season.id === 'summer') {
            g.boneTimer = 1.28 + Math.random() * 0.85;
          } else {
            g.boneTimer = 1.45 + Math.random() * 1.0;
          }
        }

        // Forgiving hitbox around visual sprite
        const activeSprite = g.isFlying
          ? sprites?.fuyurFly[0]
          : sprites?.fuyuRun[0];
        const curW = activeSprite?.width || (g.isFlying ? 116 : 74);
        const curH = g.isFlying ? FUYUR_H : FUYU_H;
        const fx = FUYU_X + 14;
        const fy = g.fuyuY + 8;
        const fw = curW - 28;
        const fh = curH - 14;

        // Summer mud puddles (non-lethal slow)
        for (let i = g.mudPuddles.length - 1; i >= 0; i--) {
          const mp = g.mudPuddles[i];
          mp.x -= g.speed * dt;
          if (mp.x + mp.w < -30) {
            g.mudPuddles.splice(i, 1);
            continue;
          }
          const mpY = mp.y + g.cameraY;
          if (
            !mp.hit &&
            g.onGround &&
            !g.isFlying &&
            fx < mp.x + mp.w - 6 &&
            fx + fw > mp.x + 6 &&
            fy + fh >= mpY - 4
          ) {
            mp.hit = true;
            g.mudSlowTimer = 0.9;
            g.popups.push({
              x: FUYU_X + 36,
              y: g.fuyuY - 6,
              text: '¡BARRO!',
              color: '#F59E0B',
              life: 0.7
            });
            sfx.mud(mutedRef.current);
          }
        }

        for (let i = g.obstacles.length - 1; i >= 0; i--) {
          const obs = g.obstacles[i];
          obs.x -= g.speed * (obs.speedMult || 1) * dt;
          if (obs.vy) {
            obs.y = Math.max(38, Math.min(H - obs.h - 24, obs.y + obs.vy * dt));
          }
          if (obs.x + obs.w < -30) {
            g.obstacles.splice(i, 1);
            continue;
          }
          const obsY = obs.type === 'ground' ? obs.y + g.cameraY : obs.y;
          const padX = obs.type === 'plane' ? 10 : 8;
          const padY = obs.type === 'plane' ? 8 : 6;
          if (
            g.invulnTimer <= 0 &&
            fx < obs.x + obs.w - padX &&
            fx + fw > obs.x + padX &&
            fy < obsY + obs.h - padY &&
            fy + fh > obsY + padY
          ) {
            g.lives -= 1;
            g.invulnTimer = 1.5;
            g.obstacles.splice(i, 1);
            if (g.lives <= 0) {
              g.status = 'gameover';
              sfx.stopFlightMusic();
              sfx.gameOver(mutedRef.current);
              let prevBest = 0;
              try {
                prevBest = Number(localStorage.getItem(BEST_SCORE_KEY)) || 0;
              } catch {
                prevBest = 0;
              }
              const newBest = Math.max(prevBest, g.score);
              try {
                localStorage.setItem(BEST_SCORE_KEY, String(newBest));
              } catch {
                // ignore storage errors
              }
              gameOverAtRef.current = performance.now();
              setGameOverSummary({
                score: g.score,
                bestScore: newBest,
                prevBest,
                isNewRecord: g.score > prevBest,
                diff: g.score > prevBest ? g.score - prevBest : Math.max(0, prevBest - g.score),
                seasonName: season.name,
                seasonEmoji: season.emoji,
                cycles: cycleCount
              });
              setUiState('gameover');
              if (onGameOverRef.current) {
                Promise.resolve(onGameOverRef.current(g.score)).catch(() => {});
              }
              break;
            } else {
              sfx.hit(mutedRef.current);
            }
          } else if (
            g.invulnTimer <= 0 &&
            (!g.onGround || g.isFlying) &&
            !obs.nearMissed
          ) {
            const nearVert = obs.type === 'plane' ? FUYUR_H / 2 : 26;
            const nearHit =
              obs.type === 'plane'
                ? fx < obs.x + obs.w - padX &&
                  fx + fw > obs.x + padX &&
                  fy < obsY + obs.h - padY + nearVert &&
                  fy + fh > obsY + padY - nearVert
                : fx < obs.x + obs.w + 8 &&
                  fx + fw > obs.x - 8 &&
                  fy < obsY + obs.h + 26 &&
                  fy + fh > obsY - 26;
            if (nearHit) {
              obs.grazed = true;
            }
            if (obs.grazed && obs.x + obs.w < fx) {
              obs.nearMissed = true;
              g.score += 10;
              g.popups.push({
                x: FUYU_X + 44,
                y: Math.max(46, g.fuyuY - 8),
                text: '¡POR LOS PELOS! +10',
                color: '#38BDF8',
                life: 0.95
              });
              sfx.nearMiss(mutedRef.current);
            }
          }
        }

        // Collect bones
        const energyGainMult =
          season.id === 'summer' ? 1.5 : season.id === 'winter' ? 0.75 : 1.0;
        for (let i = g.bones.length - 1; i >= 0; i--) {
          const b = g.bones[i];
          b.x -= g.speed * dt;
          b.bob += dt * 5;
          if (!b.missed && b.x + b.w < FUYU_X - 10) {
            b.missed = true;
            g.boneStreak = 0;
            g.comboMult = 1;
            g.comboTimer = 0;
          }
          if (b.x + b.w < -30) {
            g.bones.splice(i, 1);
            continue;
          }
          const boneY = b.isSky ? b.y : b.y + g.cameraY;
          if (
            fx < b.x + b.w &&
            fx + fw > b.x &&
            fy < boneY + b.h &&
            fy + fh > boneY
          ) {
            g.bones.splice(i, 1);
            g.boneStreak += 1;
            g.comboMult = Math.min(4, Math.max(1, g.boneStreak));
            g.comboTimer = COMBO_DURATION;
            const gained = b.points * g.comboMult;
            g.score += gained;
            g.popups.push({
              x: b.x + b.w / 2,
              y: boneY,
              text: b.isGolden
                ? `★ +${gained}${g.comboMult > 1 ? ` x${g.comboMult}` : ''}`
                : g.comboMult > 1
                  ? `+${gained} x${g.comboMult}`
                  : `+${gained}`,
              color: b.isGolden ? '#FACC15' : g.comboMult >= 3 ? '#38BDF8' : b.isSky ? '#FDE047' : '#FFFFFF',
              life: 0.85
            });
            if (!g.isFlying) {
              g.energy = Math.min(100, g.energy + BONE_ENERGY * energyGainMult);
            }
            if (!g.isFlying && g.energy >= 100) {
              g.isFlying = true;
              g.spawnTimer = 0.75;
              g.lastPlanePattern = null;
              g.fuyuVy = -220;
              g.flapTimer = 0.25;
              g.transformTimer = 1.6;
              g.invulnTimer = Math.max(g.invulnTimer, 1.2);
              for (let s = 0; s < 18; s++) {
                const ang = (Math.PI * 2 * s) / 18;
                g.sparkles.push({
                  x: FUYU_X + 42,
                  y: g.fuyuY + 20,
                  vx: Math.cos(ang) * (55 + Math.random() * 65),
                  vy: Math.sin(ang) * (55 + Math.random() * 65),
                  life: 0.55
                });
              }
              sfx.takeoff(mutedRef.current);
              sfx.startFlightMusic(mutedRef.current);
            } else {
              sfx.bone(mutedRef.current, g.comboMult);
            }
          }
        }

        // Sparkles & Popups
        for (let i = g.sparkles.length - 1; i >= 0; i--) {
          const sp = g.sparkles[i];
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.life -= dt;
          if (sp.life <= 0) g.sparkles.splice(i, 1);
        }
        for (let i = g.popups.length - 1; i >= 0; i--) {
          const p = g.popups[i];
          p.y -= 36 * dt;
          p.life -= dt;
          if (p.life <= 0) g.popups.splice(i, 1);
        }

        // Ambient seasonal particles
        const windActive = g.windWarningTimer > 0 || g.windActiveTimer > 0;
        const winterFlight = g.isFlying && season.id === 'winter';
        for (const pt of g.particles) {
          const vx = windActive
            ? pt.vx - g.speed * 0.68
            : winterFlight
              ? pt.vx - g.speed * 0.35
              : pt.vx - g.speed * 0.15;
          const vy = winterFlight ? g.winterCurrentDir * 72 : windActive ? pt.vy * 0.45 : pt.vy;
          pt.x += vx * dt;
          pt.y += vy * dt;
          if (pt.x < -12) pt.x = W + 12;
          const maxY = g.isFlying || season.id === 'winter' ? H - 6 : GROUND_Y - 6;
          if (pt.y > maxY) {
            pt.y = -6;
            pt.x = Math.random() * W;
          } else if (pt.y < -8) {
            pt.y = maxY;
            pt.x = Math.random() * W;
          }
        }
      }

      // --- RENDER ---
      const active = gameRef.current;
      const seasonIdx = active ? active.lastSeasonIdx : 0;
      const prevSeasonIdx = active ? active.prevSeasonIdx : 0;
      const seasonBlend = active ? active.seasonBlend : 1;
      const season = SEASONS[seasonIdx];
      const prevSeason = SEASONS[prevSeasonIdx];
      const camY = Math.round(active ? active.cameraY : 0);
      const bgImg = sprites?.backgrounds?.[season.id];
      const prevBgImg = sprites?.backgrounds?.[prevSeason.id];

      let skyPal = null;
      if (bgImg) {
        if (!sprites._skyPalettes) sprites._skyPalettes = {};
        if (!sprites._skyPalettes[season.id]) {
          sprites._skyPalettes[season.id] = sampleSkyPalette(bgImg, season.skyTop, season.skyBottom);
        }
        skyPal = sprites._skyPalettes[season.id];
      }

      // High-altitude sky backdrop matched to the seasonal background art
      const gradBottom = bgImg && camY < H ? Math.max(120, camY + 12) : H;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, gradBottom);
      skyGrad.addColorStop(0, skyPal ? skyPal.zenith : season.skyTop);
      skyGrad.addColorStop(1, skyPal ? skyPal.edge : season.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      const drawTiledBg = (img, alpha = 1) => {
        if (!img) return;
        const bgW = img.width;
        const period = bgW * 2;
        const offset = Math.round((active ? active.bgScroll : 0) % period);
        ctx.save();
        ctx.globalAlpha = alpha;
        for (let tileIdx = 0; tileIdx < 3; tileIdx++) {
          const tx = -offset + tileIdx * bgW;
          if (tx + bgW < 0 || tx > W) continue;
          if (tileIdx % 2 === 1) {
            ctx.save();
            ctx.translate(tx + bgW, camY);
            ctx.scale(-1, 1);
            ctx.drawImage(img, 0, 0, bgW, GROUND_Y);
            ctx.restore();
          } else {
            ctx.drawImage(img, tx, camY, bgW, GROUND_Y);
          }
        }
        ctx.restore();
      };

      if (bgImg && camY < H) {
        if (seasonBlend < 1 && prevBgImg) {
          drawTiledBg(prevBgImg, 1);
          drawTiledBg(bgImg, seasonBlend);
        } else {
          drawTiledBg(bgImg, 1);
        }
        // Softly dissolve top edge of background image into the sky above when rising
        if (camY > 0 && skyPal && skyPal.r !== null) {
          const seamAlpha = Math.min(1, camY / 28);
          const seamGrad = ctx.createLinearGradient(0, camY, 0, camY + 72);
          seamGrad.addColorStop(0, `rgba(${skyPal.r}, ${skyPal.g}, ${skyPal.b}, ${seamAlpha})`);
          seamGrad.addColorStop(1, `rgba(${skyPal.r}, ${skyPal.g}, ${skyPal.b}, 0)`);
          ctx.fillStyle = seamGrad;
          ctx.fillRect(0, camY, W, 72);
        }
        // Subtle contrast wash near ground so sprites pop cleanly
        const wash = ctx.createLinearGradient(0, GROUND_Y - 110 + camY, 0, GROUND_Y + camY);
        wash.addColorStop(0, 'rgba(0, 0, 0, 0)');
        wash.addColorStop(1, 'rgba(15, 23, 42, 0.16)');
        ctx.fillStyle = wash;
        ctx.fillRect(0, GROUND_Y - 110 + camY, W, 110);
      } else if (!bgImg && camY < H) {
        // Sun / Moon
        ctx.fillStyle = season.sunColor;
        ctx.fillRect(W - 108, 36 + camY, 38, 38);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(W - 102, 42 + camY, 26, 26);

        // Distant pixel clouds
        const cloudShift = active ? active.cloudScroll : 0;
        for (let c = 0; c < 4; c++) {
          const cx = ((c * 220 - cloudShift + 880) % 880) - 80;
          const cy = 50 + (c % 2) * 32 + camY;
          ctx.fillStyle = 'rgba(255,255,255,0.78)';
          ctx.fillRect(Math.round(cx), cy, 58, 14);
          ctx.fillStyle = 'rgba(255,255,255,0.9)';
          ctx.fillRect(Math.round(cx) + 12, cy - 8, 30, 10);
        }

        // Parallax pixel hills
        const hillShift = active ? active.hillScroll : 0;
        for (let h = -1; h < 4; h++) {
          const hx = Math.round(h * 240 - hillShift);
          ctx.fillStyle = season.hillFar;
          ctx.fillRect(hx + 16, GROUND_Y - 54 + camY, 180, 54);
          ctx.fillRect(hx + 52, GROUND_Y - 72 + camY, 108, 22);
          ctx.fillStyle = season.hillNear;
          ctx.fillRect(hx + 120, GROUND_Y - 34 + camY, 160, 34);
        }
      }

      // Winter far-visibility mist (soft fog on right half, obstacles stay sharp in front)
      if (season.id === 'winter') {
        const mistGrad = ctx.createLinearGradient(W * 0.48, 0, W, 0);
        mistGrad.addColorStop(0, 'rgba(224, 242, 254, 0)');
        mistGrad.addColorStop(1, 'rgba(224, 242, 254, 0.24)');
        ctx.fillStyle = mistGrad;
        ctx.fillRect(W * 0.48, 0, W * 0.52, H);
      }

      // High-altitude background clouds (illustrated parallax layers; storm clouds in autumn)
      const isStorm = season.id === 'autumn';
      if (active && camY > 25 && cloudSprites) {
        const skyAlpha = Math.min(1, (camY - 25) / 120);
        for (const bc of active.bgCloudsFar) {
          if (bc.y < camY + 80) {
            drawIllustratedCloud(ctx, cloudSprites, { ...bc, alpha: bc.alpha * skyAlpha }, isStorm);
          }
        }
        for (const bc of active.bgCloudsMid) {
          if (bc.y < camY + 80) {
            drawIllustratedCloud(ctx, cloudSprites, { ...bc, alpha: bc.alpha * skyAlpha }, isStorm);
          }
        }
      }

      // Ambient particles
      if (active) {
        ctx.fillStyle = season.particleColor;
        for (const pt of active.particles) {
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
        }
      }

      // Ground (slides off bottom of screen when flying high)
      const groundScreenY = GROUND_Y + camY;
      if (groundScreenY < H) {
        ctx.fillStyle = season.groundTrim;
        ctx.fillRect(0, groundScreenY, W, 10);
        ctx.fillStyle = season.groundDirt;
        ctx.fillRect(0, groundScreenY + 10, W, H - groundScreenY - 10);
        ctx.fillStyle = season.groundTop;
        ctx.fillRect(0, groundScreenY, W, 5);

        // Scrolling grass blades & pebbles (48px seamless loop)
        const scroll = active ? active.groundScroll : 0;
        for (let gx = -scroll; gx < W; gx += 48) {
          const rx = Math.round(gx);
          ctx.fillStyle = season.groundTop;
          ctx.fillRect(rx + 6, groundScreenY - 3, 4, 3);
          ctx.fillStyle = 'rgba(0,0,0,0.22)';
          ctx.fillRect(rx + 8, groundScreenY + 16, 8, 3);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(rx + 28, groundScreenY + 28, 10, 3);
        }

        // Summer mud puddles (non-lethal)
        if (active && active.mudPuddles.length > 0) {
          for (const mp of active.mudPuddles) {
            drawMudPuddle(ctx, mp.x, mp.y + camY, mp.w, mp.h);
          }
        }
      }

      // Bones & Obstacles
      if (active && sprites) {
        for (const b of active.bones) {
          const by = Math.round(b.y + Math.sin(b.bob) * 3 + (b.isSky ? 0 : camY));
          const bx = Math.round(b.x);
          if (b.isSky || b.isGolden) {
            const cx = bx + b.w / 2;
            const cy = by + b.h / 2;
            const pulse = (b.isGolden ? 22 : 18) + Math.sin(now / 120 + b.bob) * 4;
            const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, pulse);
            aura.addColorStop(0, b.isGolden ? 'rgba(250, 204, 21, 0.9)' : 'rgba(253, 224, 71, 0.75)');
            aura.addColorStop(0.6, b.isGolden ? 'rgba(245, 158, 11, 0.45)' : 'rgba(56, 189, 248, 0.35)');
            aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
            ctx.fill();
            // Orbiting star pixels
            const ang = now / 220 + b.bob;
            ctx.fillStyle = b.isGolden ? '#FACC15' : '#FEF08A';
            ctx.fillRect(Math.round(cx + Math.cos(ang) * 15), Math.round(cy + Math.sin(ang) * 15), 3, 3);
            ctx.fillRect(Math.round(cx - Math.cos(ang) * 15), Math.round(cy - Math.sin(ang) * 15), 3, 3);
          }
          if (sprites.bone) {
            ctx.drawImage(sprites.bone, bx, by);
          }
        }
        for (const obs of active.obstacles) {
          const img =
            obs.type === 'plane'
              ? sprites.planes[season.id]
              : obs.kind === 'hedge'
                ? sprites.hedges[season.id]
                : sprites.smallDogs[active.frame % sprites.smallDogs.length];
          const drawY = obs.type === 'ground' ? obs.y + camY : obs.y;
          if (img && drawY < H + 40) {
            ctx.save();
            if (obs.type === 'ground') {
              ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
              ctx.fillRect(Math.round(obs.x) + 4, Math.round(drawY + obs.h - 2), obs.w - 8, 5);
            }
            ctx.shadowColor = 'rgba(15, 23, 42, 0.92)';
            ctx.shadowBlur = 6;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 2;
            ctx.drawImage(img, Math.round(obs.x), Math.round(drawY));
            ctx.restore();
          }
        }
        // Plane entry warnings
        for (const pwObj of active.planeWarnings) {
          if ((pwObj.delay || 0) <= 0) {
            drawPlaneWarning(ctx, pwObj.y, now, W, pwObj.vy || 0);
          }
        }
      }

      // Fuyu / Fuyur Luckdragon
      if (sprites) {
        const invuln = active ? active.invulnTimer : 0;
        const shouldShow = !(invuln > 0 && Math.floor(invuln * 14) % 2 === 0);
        if (shouldShow) {
          const fy = active ? active.fuyuY : GROUND_Y - FUYU_H;
          const frame = active ? active.frame : Math.floor(now / 140);
          if (active?.isFlying && sprites.fuyurFly.length > 0) {
            const dragonSprite = sprites.fuyurFly[frame % sprites.fuyurFly.length];
            const tilt = active.flapTimer > 0 ? -0.14 : 0.06;
            ctx.save();
            ctx.translate(FUYU_X + dragonSprite.width / 2, fy + dragonSprite.height / 2);
            ctx.rotate(tilt);
            ctx.drawImage(dragonSprite, -dragonSprite.width / 2, -dragonSprite.height / 2);
            ctx.restore();
          } else if (active?.isParachuting && (sprites.fuyuJump || sprites.fuyuRun.length > 0)) {
            const fuyuSprite = sprites.fuyuJump || sprites.fuyuRun[0];
            const swayX = Math.sin(active.animTime * 4.0) * 4;
            const swayRot = Math.sin(active.animTime * 3.2) * 0.1;
            drawIllustratedBalloons(ctx, FUYU_X + 24 + swayX, Math.round(fy) + 18, active.animTime);
            ctx.save();
            ctx.translate(FUYU_X + swayX + fuyuSprite.width / 2, fy + fuyuSprite.height / 2);
            ctx.rotate(swayRot);
            ctx.drawImage(fuyuSprite, -fuyuSprite.width / 2, -fuyuSprite.height / 2);
            ctx.restore();
          } else if (sprites.fuyuRun.length > 0) {
            const fuyuSprite =
              !active?.onGround && active && sprites.fuyuJump
                ? sprites.fuyuJump
                : sprites.fuyuRun[frame % sprites.fuyuRun.length];
            if (active?.slipTimer > 0) {
              ctx.save();
              ctx.translate(FUYU_X + fuyuSprite.width / 2, Math.round(fy) + fuyuSprite.height / 2);
              ctx.rotate(-0.12);
              ctx.drawImage(fuyuSprite, -fuyuSprite.width / 2, -fuyuSprite.height / 2);
              ctx.restore();
            } else {
              ctx.drawImage(fuyuSprite, FUYU_X, Math.round(fy));
            }
          }
        }
      }

      // Foreground illustrated clouds passing in front of Fuyu / Fuyur
      if (active && active.fgClouds.length > 0 && cloudSprites) {
        for (const fc of active.fgClouds) {
          drawIllustratedCloud(ctx, cloudSprites, fc, isStorm);
        }
      }

      // Transformation sparkles & Score popups
      if (active) {
        ctx.fillStyle = '#FDE047';
        for (const sp of active.sparkles) {
          ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 4, 4);
        }
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        for (const p of active.popups) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillText(p.text, Math.round(p.x) + 1, Math.round(p.y) + 1);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, Math.round(p.x), Math.round(p.y));
        }
        ctx.textAlign = 'left';
      }

      // HUD (safe corner margins)
      const hudPadX = isFullscreenRef.current ? 24 : 16;
      const hudPadY = isFullscreenRef.current ? 14 : 12;

      const lives = active ? active.lives : MAX_LIVES;
      for (let l = 0; l < MAX_LIVES; l++) {
        drawHeart(ctx, hudPadX + l * 22, hudPadY + 2, l < lives);
      }

      // Energy bar (blinks and warns "¡ATERRIZANDO!" in the last 3s of flight)
      const energy = active ? active.energy : 0;
      const isFlying = active ? active.isFlying : false;
      const isLandingSoon = isFlying && energy <= FLIGHT_DRAIN_PER_SEC * 3;
      const landingBlink = isLandingSoon && Math.floor(now / 120) % 2 === 0;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fillRect(hudPadX + 26, hudPadY + 2, 136, 14);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(hudPadX + 28, hudPadY + 4, 132, 10);
      const barW = Math.round((energy / 100) * 132);
      ctx.fillStyle = isLandingSoon
        ? landingBlink
          ? '#EF4444'
          : '#F97316'
        : isFlying
          ? '#38BDF8'
          : '#FACC15';
      ctx.fillRect(hudPadX + 28, hudPadY + 4, barW, 10);
      ctx.fillStyle = isLandingSoon && landingBlink ? '#FCA5A5' : '#FFFFFF';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(
        isLandingSoon ? '¡ATERRIZANDO!' : isFlying ? 'FUYUR!' : 'ENERGÍA',
        hudPadX + 170,
        hudPadY + 13
      );

      // Combo HUD (x2, x3, x4 + 2s timer bar)
      if (active && active.comboMult > 1 && active.comboTimer > 0) {
        const comboColor =
          active.comboMult >= 4 ? '#F472B6' : active.comboMult === 3 ? '#38BDF8' : '#FACC15';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(hudPadX + 26, hudPadY + 20, 136, 12);
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(hudPadX + 28, hudPadY + 22, 132, 8);
        const comboW = Math.round((active.comboTimer / COMBO_DURATION) * 132);
        ctx.fillStyle = comboColor;
        ctx.fillRect(hudPadX + 28, hudPadY + 22, comboW, 8);
        ctx.fillStyle = comboColor;
        ctx.font = 'bold 11px monospace';
        ctx.fillText(`COMBO x${active.comboMult}`, hudPadX + 170, hudPadY + 30);
      }

      // Score points & season pill
      const pts = active ? active.score : 0;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fillRect(W - hudPadX - 210, hudPadY, 210, 24);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${season.emoji} ${season.name.toUpperCase()} · ${pts} PTS`, W - hudPadX - 8, hudPadY + 16);
      ctx.textAlign = 'left';

      // Autumn wind warning / gust indicator & Winter flight current indicator
      if (active && (active.windWarningTimer > 0 || active.windActiveTimer > 0)) {
        ctx.fillStyle = active.windWarningTimer > 0 ? 'rgba(234, 88, 12, 0.85)' : 'rgba(194, 65, 12, 0.82)';
        ctx.fillRect(W - hudPadX - 210, hudPadY + 28, 210, 20);
        ctx.fillStyle = '#FEF08A';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(
          active.windWarningTimer > 0 ? '💨 ¡VIENTO INMINENTE!' : '💨 VIENTO EN CONTRA',
          W - hudPadX - 8,
          hudPadY + 42
        );
        ctx.textAlign = 'left';
      } else if (active && active.isFlying && season.id === 'winter') {
        ctx.fillStyle = 'rgba(30, 58, 138, 0.82)';
        ctx.fillRect(W - hudPadX - 210, hudPadY + 28, 210, 20);
        ctx.fillStyle = '#BAE6FD';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'right';
        ctx.fillText(
          active.winterCurrentDir < 0 ? '❄️ CORRIENTE ARRIBA ↑' : '❄️ CORRIENTE ABAJO ↓',
          W - hudPadX - 8,
          hudPadY + 42
        );
        ctx.textAlign = 'left';
      }

      // Transform / Season banner
      if (active && active.transformTimer > 0) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
        ctx.fillRect(W / 2 - 115, 58, 230, 34);
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 15px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('✨ ¡MODO FUYUR! ✨', W / 2, 80);
        ctx.textAlign = 'left';
      } else if (active && active.seasonBannerTimer > 0) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.74)';
        ctx.fillRect(W / 2 - 115, 58, 230, 34);
        ctx.fillStyle = '#FDE047';
        ctx.font = 'bold 15px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${season.emoji} ¡${season.name.toUpperCase()}!`, W / 2, 80);
        ctx.textAlign = 'left';
      }

      // Version indicator
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(GAME_VERSION, W / 2, H - 8);
      ctx.textAlign = 'left';

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      sfx.stopFlightMusic();
    };
  }, []);

  const handleOpenRanking = (e) => {
    e?.stopPropagation?.();
    if (scores && scores.length > 0) {
      setShowRanking(true);
    } else if (onShowRanking) {
      onShowRanking();
    } else {
      setShowRanking(true);
    }
  };

  return (
    <div
      ref={outerRef}
      className={
        isFullscreen
          ? 'relative w-full h-full flex items-center justify-center bg-[#081020] select-none overflow-hidden'
          : 'relative w-full select-none space-y-3'
      }
    >
      <div
        className={
          isFullscreen
            ? canvasW > BASE_W
              ? 'relative w-full h-full overflow-hidden bg-[#0F172A]'
              : 'relative w-full max-h-full aspect-video overflow-hidden bg-[#0F172A]'
            : 'relative w-full aspect-video rounded-2xl overflow-hidden border border-black/15 dark:border-white/15 bg-[#0F172A] shadow-2xl'
        }
      >
        <canvas
          ref={canvasRef}
          width={canvasW}
          height={H}
          onPointerDown={(e) => {
            e.preventDefault();
            triggerAction();
          }}
          style={{ touchAction: 'none' }}
          className="w-full h-full block cursor-pointer"
        />

        {/* Fullscreen button (opposite corner of mute) */}
        {onToggleFullscreen && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFullscreen();
            }}
            style={
              isFullscreen
                ? {
                    bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                    left: 'max(0.75rem, env(safe-area-inset-left))'
                  }
                : undefined
            }
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className="absolute bottom-3 left-3 z-20 p-2 rounded-lg bg-black/60 hover:bg-black/80 text-white border border-white/15 transition cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}

        {/* Mute button */}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            sfx.unlock();
            setMuted((m) => !m);
          }}
          style={
            isFullscreen
              ? {
                  bottom: 'max(0.75rem, env(safe-area-inset-bottom))',
                  right: 'max(0.75rem, env(safe-area-inset-right))'
                }
              : undefined
          }
          title={muted ? 'Activar sonido' : 'Silenciar sonido'}
          className="absolute bottom-3 right-3 z-20 p-2 rounded-lg bg-black/60 hover:bg-black/80 text-white border border-white/15 transition cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* Self-contained Welcome Screen (title, play, ranking, controls) */}
        {uiState === 'idle' && !showRanking && (
          <div
            onClick={triggerAction}
            className="absolute inset-0 z-10 flex flex-col items-center justify-end p-3 sm:p-5 text-center cursor-pointer overflow-hidden"
          >
            <img
              src={welcomeBg}
              alt="Fuyu's Sky Run"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <span className="absolute top-3 right-3 z-10 font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-black/60 text-white/90 border border-white/15">
              {GAME_VERSION}
            </span>
            <div className="absolute inset-0 bg-gradient-to-t from-[#081020]/90 via-[#081020]/25 to-transparent" />

            <div className="relative z-10 flex flex-col items-center gap-2 pb-1 max-w-lg">
              <h2
                className="font-display text-xl sm:text-3xl font-black tracking-tight text-white leading-none"
                style={{ textShadow: '0 2px 10px rgba(0,0,0,0.85)' }}
              >
                FUYU&apos;S SKY RUN
              </h2>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerAction();
                  }}
                  className="font-mono text-xs sm:text-sm font-bold uppercase tracking-wider bg-[#00DCDC] hover:bg-cyan-300 text-[#081020] px-5 py-2 rounded-full shadow-xl border-2 border-white/80 transition cursor-pointer"
                >
                  {spritesReady ? 'Empezar partida' : 'Cargando...'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenRanking}
                  className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider bg-black/65 hover:bg-black/85 text-amber-300 px-4 py-2 rounded-full border border-white/25 transition cursor-pointer"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Ver ranking
                </button>
              </div>
              <p className="text-[11px] font-mono text-zinc-200 bg-black/50 px-3 py-1 rounded-full border border-white/10">
                ESPACIO / ↑ / Tocar pantalla: Saltar y aletear
              </p>
            </div>
          </div>
        )}

        {/* Landscape Game Over Screen (fits horizontally without scroll or clipping) */}
        {uiState === 'gameover' && !modalOpen && !showRanking && (
          <div
            onClick={(e) => {
              if (e.target.closest('button, input, textarea, select, a, form')) return;
              if (performance.now() - gameOverAtRef.current > 180) {
                resetAndStart();
              }
            }}
            className="absolute inset-0 z-10 bg-[#090F1E]/95 flex items-center justify-center px-4 py-3 overflow-hidden cursor-pointer"
          >
            <div className="w-full max-w-2xl flex flex-row items-center gap-3 sm:gap-5">
              <div className="shrink-0 flex flex-col items-center">
                <div className="relative w-20 h-20 sm:w-28 sm:h-28 rounded-xl overflow-hidden border-2 border-rose-500/75 shadow-2xl">
                  <img
                    src={gameoverFuyu}
                    alt="Fuyu derrotado"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-4 pb-1 px-1.5 text-center">
                    <p
                      className="font-display text-[11px] sm:text-sm font-black uppercase tracking-wider text-rose-500 leading-none"
                      style={{ textShadow: '0 2px 0 #000' }}
                    >
                      GAME OVER
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0 text-left space-y-1.5">
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  <div className="rounded-lg bg-white/5 border border-white/10 px-2 py-1">
                    <p className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      Puntos
                    </p>
                    <p className="font-display text-sm sm:text-lg font-bold text-[#00DCDC] leading-tight">
                      {gameOverSummary.score}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white/5 border border-white/10 px-2 py-1">
                    <p className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      Mejor marca
                    </p>
                    <p className="font-display text-sm sm:text-lg font-bold text-amber-300 leading-tight">
                      {gameOverSummary.bestScore}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white/5 border border-white/10 px-2 py-1">
                    <p className="text-[9px] sm:text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      Estación
                    </p>
                    <p className="font-mono text-xs sm:text-sm font-bold text-white leading-tight truncate">
                      {gameOverSummary.seasonEmoji} {gameOverSummary.seasonName}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono">
                  <span
                    className={`font-bold ${
                      gameOverSummary.isNewRecord
                        ? 'text-emerald-300'
                        : gameOverSummary.score === gameOverSummary.prevBest && gameOverSummary.score > 0
                          ? 'text-amber-300'
                          : 'text-zinc-300'
                    }`}
                  >
                    {gameOverSummary.isNewRecord
                      ? gameOverSummary.prevBest > 0
                        ? `¡Nuevo récord! +${gameOverSummary.diff} pts`
                        : `¡Primera marca personal!`
                      : gameOverSummary.score === gameOverSummary.prevBest && gameOverSummary.score > 0
                        ? '¡Empataste tu récord!'
                        : gameOverSummary.prevBest > 0
                          ? `Faltaron ${gameOverSummary.diff} pts para el récord`
                          : '¡Recoge huesos para estrenar marca!'}
                  </span>
                  <span className="text-zinc-400">
                    Vueltas: {gameOverSummary.cycles} · {GAME_VERSION}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={resetAndStart}
                    className="font-mono text-xs font-bold bg-[#00DCDC] hover:bg-cyan-300 text-[#081020] px-4 py-1.5 rounded-full transition cursor-pointer"
                  >
                    Volver a jugar
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenRanking}
                    className="inline-flex items-center gap-1.5 font-mono text-xs font-bold border border-white/25 text-amber-300 hover:bg-white/10 px-3.5 py-1.5 rounded-full transition cursor-pointer"
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    Ver ranking
                  </button>
                </div>

                {gameOverContent && (
                  <div className="pt-0.5 text-xs">{gameOverContent}</div>
                )}

                <p className="text-[10px] font-mono text-zinc-400">
                  Toca en cualquier parte o pulsa ESPACIO para reintentar
                </p>
              </div>
            </div>
          </div>
        )}

        {/* In-game Ranking Overlay */}
        {showRanking && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 z-30 bg-[#090F1E]/95 flex items-center justify-center p-4"
          >
            <div className="w-full max-w-md rounded-2xl border border-white/15 bg-[#0F172A] p-4 space-y-3 shadow-2xl">
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <h3 className="font-display font-bold text-sm sm:text-base text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-amber-400" />
                  Ranking Top 10
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRanking(false)}
                  className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                  aria-label="Cerrar ranking"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {scores && scores.length > 0 ? (
                <ol className="space-y-1 max-h-52 overflow-y-auto pr-1">
                  {scores.slice(0, 10).map((row, idx) => (
                    <li
                      key={row.id || idx}
                      className="flex items-center justify-between text-xs font-mono px-2.5 py-1.5 rounded-lg bg-white/5 text-zinc-200"
                    >
                      <span className="truncate">
                        <span className="text-amber-300 font-bold mr-2">#{idx + 1}</span>
                        {row.playerName || 'Jugador'}
                      </span>
                      <span className="text-[#00DCDC] font-bold shrink-0 ml-2">
                        {Math.round(Number(row.score) || 0)} pts
                      </span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-xs font-mono text-zinc-400 py-4 text-center">
                  Todavía no hay puntuaciones registradas en el ranking.
                </p>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowRanking(false)}
                  className="font-mono text-xs font-bold bg-[#00DCDC] hover:bg-cyan-300 text-[#081020] px-4 py-1.5 rounded-full transition cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Jump / Flap Button below the game screen (outside fullscreen) */}
      {!isFullscreen && uiState !== 'gameover' && (
        <div className="md:hidden">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerAction();
            }}
            style={{ touchAction: 'manipulation' }}
            className="w-full py-4 rounded-2xl font-mono text-sm font-bold uppercase tracking-wider bg-[#141619] active:bg-[#0891B2] text-white dark:bg-[#00DCDC] dark:active:bg-cyan-300 dark:text-[#081020] shadow-lg active:scale-[0.98] transition select-none cursor-pointer"
          >
            {uiState === 'playing' ? 'Saltar / Aletear' : 'Empezar'}
          </button>
        </div>
      )}
    </div>
  );
}
