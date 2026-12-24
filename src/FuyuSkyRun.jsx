import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import { sfx } from './sfx';
import { loadGameSprites } from './sprites';
import welcomeBg from './assets/welcome_bg.webp';
import gameoverFuyu from './assets/gameover_fuyu.webp';

const W = 768;
const H = 432;
const GROUND_Y = 360;
const FUYU_H = 46;
const FUYUR_H = 44;
const FUYU_X = 96;
const MAX_LIVES = 1;
const BONE_ENERGY = 20; // 5 bones -> 100%
const FLIGHT_DRAIN_PER_SEC = 9.0; // ~11s flight without extra bones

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
  gameOverContent = null
}) {
  const canvasRef = useRef(null);
  const onGameOverRef = useRef(onGameOver);
  onGameOverRef.current = onGameOver;
  const modalOpenRef = useRef(modalOpen);
  modalOpenRef.current = modalOpen;

  const spritesRef = useRef(null);
  const [spritesReady, setSpritesReady] = useState(false);

  const [uiState, setUiState] = useState('idle');
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  useEffect(() => {
    mutedRef.current = muted;
    sfx.setMusicMuted(muted);
  }, [muted]);

  useEffect(() => {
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

  const gameRef = useRef(null);

  const resetAndStart = useCallback(() => {
    sfx.stopFlightMusic();
    gameRef.current = {
      status: 'playing',
      elapsed: 0,
      score: 0,
      lives: MAX_LIVES,
      energy: 0,
      isFlying: false,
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
      spawnTimer: 1.0,
      boneTimer: 1.2,
      lastSeasonIdx: 0,
      seasonBannerTimer: 2.2,
      obstacles: [],
      bones: [],
      sparkles: [],
      popups: [],
      particles: Array.from({ length: 24 }, () => ({
        x: Math.random() * W,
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
    if (g.status !== 'playing') {
      return;
    }
    if (g.isFlying) {
      g.fuyuVy = -295;
      g.flapTimer = 0.16;
      sfx.flap(mutedRef.current);
    } else if (g.onGround) {
      g.fuyuVy = -605;
      g.onGround = false;
      sfx.jump(mutedRef.current);
    }
  }, [resetAndStart]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (modalOpenRef.current) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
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

      const sprites = spritesRef.current;
      const g = gameRef.current;

      if (g && g.status === 'playing') {
        g.elapsed += dt;
        g.animTime += dt;
        g.frame = Math.floor(g.animTime * 9);
        g.speed = Math.min(620, 300 + g.elapsed * 2.4);
        g.groundScroll = (g.groundScroll + g.speed * dt) % 48;
        g.hillScroll = (g.hillScroll + g.speed * 0.25 * dt) % 240;
        g.cloudScroll = (g.cloudScroll + g.speed * 0.12 * dt) % 880;
        const bgW = sprites?.backgrounds?.[SEASONS[g.lastSeasonIdx].id]?.width || 2780;
        g.bgScroll = (g.bgScroll + g.speed * 0.35 * dt) % (bgW * 2);

        if (g.invulnTimer > 0) g.invulnTimer = Math.max(0, g.invulnTimer - dt);
        if (g.flapTimer > 0) g.flapTimer = Math.max(0, g.flapTimer - dt);
        if (g.transformTimer > 0) g.transformTimer = Math.max(0, g.transformTimer - dt);
        if (g.seasonBannerTimer > 0) g.seasonBannerTimer = Math.max(0, g.seasonBannerTimer - dt);

        const seasonIdx = Math.floor(g.elapsed / 60) % SEASONS.length;
        if (seasonIdx !== g.lastSeasonIdx) {
          g.lastSeasonIdx = seasonIdx;
          g.seasonBannerTimer = 2.6;
          sfx.season(mutedRef.current);
        }

        // Physics
        if (g.isFlying) {
          g.energy = Math.max(0, g.energy - FLIGHT_DRAIN_PER_SEC * dt);
          g.fuyuVy += 740 * dt;
          g.fuyuVy = Math.min(290, g.fuyuVy);
          g.fuyuY += g.fuyuVy * dt;

          if (g.fuyuY < 42) {
            g.fuyuY = 42;
            g.fuyuVy = 0;
          }
          if (g.fuyuY > GROUND_Y - FUYUR_H - 18) {
            g.fuyuY = GROUND_Y - FUYUR_H - 18;
            g.fuyuVy = 0;
          }

          if (g.energy <= 0) {
            g.isFlying = false;
            g.invulnTimer = Math.max(g.invulnTimer, 1.2);
            g.onGround = false;
            sfx.stopFlightMusic();
          }
        } else {
          g.fuyuVy += 1740 * dt;
          g.fuyuY += g.fuyuVy * dt;
          if (g.fuyuY >= GROUND_Y - FUYU_H) {
            g.fuyuY = GROUND_Y - FUYU_H;
            g.fuyuVy = 0;
            g.onGround = true;
          }
        }

        // Spawn obstacles
        g.spawnTimer -= dt;
        if (g.spawnTimer <= 0) {
          if (g.isFlying) {
            const planeSprite = sprites?.planes[SEASONS[seasonIdx].id];
            const pw = planeSprite?.width || 68;
            const ph = planeSprite?.height || 44;
            const planeY = 48 + Math.random() * (GROUND_Y - FUYUR_H - 96);
            g.obstacles.push({
              type: 'plane',
              x: W + 24,
              y: planeY,
              w: pw,
              h: ph,
              speedMult: 1.18
            });
            g.spawnTimer = Math.max(0.7, 1.3 - g.elapsed * 0.002 + Math.random() * 0.5);
          } else {
            const isHedge = Math.random() < 0.58;
            const hedgeSprite = sprites?.hedges[SEASONS[seasonIdx].id];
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
              speedMult: isHedge ? 1 : 1.08
            });
            g.spawnTimer = Math.max(0.8, 1.45 - g.elapsed * 0.0025 + Math.random() * 0.55);
          }
        }

        // Spawn bones (ground = 5 pts, sky = 15 pts glowing bone)
        g.boneTimer -= dt;
        if (g.boneTimer <= 0) {
          const isSky = g.isFlying;
          const boneY = isSky
            ? 56 + Math.random() * (GROUND_Y - 130)
            : GROUND_Y - (Math.random() < 0.5 ? 92 : 44);
          g.bones.push({
            x: W + 24,
            y: boneY,
            w: sprites?.bone?.width || 27,
            h: sprites?.bone?.height || 26,
            isSky,
            points: isSky ? 15 : 5,
            bob: Math.random() * Math.PI * 2
          });
          g.boneTimer = isSky ? 1.8 + Math.random() * 1.1 : 1.45 + Math.random() * 1.1;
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

        for (let i = g.obstacles.length - 1; i >= 0; i--) {
          const obs = g.obstacles[i];
          obs.x -= g.speed * (obs.speedMult || 1) * dt;
          if (obs.x + obs.w < -30) {
            g.obstacles.splice(i, 1);
            continue;
          }
          const padX = obs.type === 'plane' ? 10 : 8;
          const padY = obs.type === 'plane' ? 8 : 6;
          if (
            g.invulnTimer <= 0 &&
            fx < obs.x + obs.w - padX &&
            fx + fw > obs.x + padX &&
            fy < obs.y + obs.h - padY &&
            fy + fh > obs.y + padY
          ) {
            g.lives -= 1;
            g.invulnTimer = 1.5;
            g.obstacles.splice(i, 1);
            if (g.lives <= 0) {
              g.status = 'gameover';
              sfx.stopFlightMusic();
              sfx.gameOver(mutedRef.current);
              setUiState('gameover');
              if (onGameOverRef.current) {
                onGameOverRef.current(g.score);
              }
              break;
            } else {
              sfx.hit(mutedRef.current);
            }
          }
        }

        // Collect bones
        for (let i = g.bones.length - 1; i >= 0; i--) {
          const b = g.bones[i];
          b.x -= g.speed * dt;
          b.bob += dt * 5;
          if (b.x + b.w < -30) {
            g.bones.splice(i, 1);
            continue;
          }
          if (
            fx < b.x + b.w &&
            fx + fw > b.x &&
            fy < b.y + b.h &&
            fy + fh > b.y
          ) {
            g.bones.splice(i, 1);
            g.score += b.points;
            g.popups.push({
              x: b.x + b.w / 2,
              y: b.y,
              text: `+${b.points}`,
              color: b.isSky ? '#FDE047' : '#FFFFFF',
              life: 0.75
            });
            g.energy = Math.min(100, g.energy + BONE_ENERGY);
            if (!g.isFlying && g.energy >= 100) {
              g.isFlying = true;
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
              sfx.bone(mutedRef.current);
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
        for (const pt of g.particles) {
          pt.x += (pt.vx - g.speed * 0.15) * dt;
          pt.y += pt.vy * dt;
          if (pt.x < -12) pt.x = W + 12;
          if (pt.y > GROUND_Y - 6) {
            pt.y = -6;
            pt.x = Math.random() * W;
          }
        }
      }

      // --- RENDER ---
      const active = gameRef.current;
      const seasonIdx = active ? active.lastSeasonIdx : 0;
      const season = SEASONS[seasonIdx];

      const bgImg = sprites?.backgrounds?.[season.id];
      if (bgImg) {
        const bgW = bgImg.width;
        const period = bgW * 2;
        const offset = Math.round((active ? active.bgScroll : 0) % period);
        for (let tileIdx = 0; tileIdx < 3; tileIdx++) {
          const tx = -offset + tileIdx * bgW;
          if (tx + bgW < 0 || tx > W) continue;
          if (tileIdx % 2 === 1) {
            ctx.save();
            ctx.translate(tx + bgW, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(bgImg, 0, 0, bgW, GROUND_Y);
            ctx.restore();
          } else {
            ctx.drawImage(bgImg, tx, 0, bgW, GROUND_Y);
          }
        }
        // Subtle contrast wash near ground so sprites pop cleanly
        const wash = ctx.createLinearGradient(0, GROUND_Y - 110, 0, GROUND_Y);
        wash.addColorStop(0, 'rgba(0, 0, 0, 0)');
        wash.addColorStop(1, 'rgba(15, 23, 42, 0.16)');
        ctx.fillStyle = wash;
        ctx.fillRect(0, GROUND_Y - 110, W, 110);
      } else {
        // Sky gradient fallback while loading
        const grad = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
        grad.addColorStop(0, season.skyTop);
        grad.addColorStop(1, season.skyBottom);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, GROUND_Y);

        // Sun / Moon
        ctx.fillStyle = season.sunColor;
        ctx.fillRect(W - 108, 36, 38, 38);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(W - 102, 42, 26, 26);

        // Distant pixel clouds
        const cloudShift = active ? active.cloudScroll : 0;
        for (let c = 0; c < 4; c++) {
          const cx = ((c * 220 - cloudShift + 880) % 880) - 80;
          const cy = 50 + (c % 2) * 32;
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
          ctx.fillRect(hx + 16, GROUND_Y - 54, 180, 54);
          ctx.fillRect(hx + 52, GROUND_Y - 72, 108, 22);
          ctx.fillStyle = season.hillNear;
          ctx.fillRect(hx + 120, GROUND_Y - 34, 160, 34);
        }
      }

      // Ambient particles
      if (active) {
        ctx.fillStyle = season.particleColor;
        for (const pt of active.particles) {
          ctx.fillRect(Math.round(pt.x), Math.round(pt.y), pt.size, pt.size);
        }
      }

      // Ground
      ctx.fillStyle = season.groundTrim;
      ctx.fillRect(0, GROUND_Y, W, 10);
      ctx.fillStyle = season.groundDirt;
      ctx.fillRect(0, GROUND_Y + 10, W, H - GROUND_Y - 10);
      ctx.fillStyle = season.groundTop;
      ctx.fillRect(0, GROUND_Y, W, 5);

      // Scrolling grass blades & pebbles (48px seamless loop)
      const scroll = active ? active.groundScroll : 0;
      for (let gx = -scroll; gx < W; gx += 48) {
        const rx = Math.round(gx);
        ctx.fillStyle = season.groundTop;
        ctx.fillRect(rx + 6, GROUND_Y - 3, 4, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(rx + 8, GROUND_Y + 16, 8, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(rx + 28, GROUND_Y + 28, 10, 3);
      }

      // Bones & Obstacles
      if (active && sprites) {
        for (const b of active.bones) {
          const by = Math.round(b.y + Math.sin(b.bob) * 3);
          const bx = Math.round(b.x);
          if (b.isSky) {
            const cx = bx + b.w / 2;
            const cy = by + b.h / 2;
            const pulse = 18 + Math.sin(now / 120 + b.bob) * 4;
            const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, pulse);
            aura.addColorStop(0, 'rgba(253, 224, 71, 0.75)');
            aura.addColorStop(0.6, 'rgba(56, 189, 248, 0.35)');
            aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(cx, cy, pulse, 0, Math.PI * 2);
            ctx.fill();
            // Orbiting star pixels
            const ang = now / 220 + b.bob;
            ctx.fillStyle = '#FEF08A';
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
          if (img) {
            ctx.drawImage(img, Math.round(obs.x), Math.round(obs.y));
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
          } else if (sprites.fuyuRun.length > 0) {
            const fuyuSprite =
              !active?.onGround && active && sprites.fuyuJump
                ? sprites.fuyuJump
                : sprites.fuyuRun[frame % sprites.fuyuRun.length];
            ctx.drawImage(fuyuSprite, FUYU_X, Math.round(fy));
          }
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

      // HUD
      const lives = active ? active.lives : MAX_LIVES;
      for (let l = 0; l < MAX_LIVES; l++) {
        drawHeart(ctx, 16 + l * 22, 14, l < lives);
      }

      // Energy bar
      const energy = active ? active.energy : 0;
      const isFlying = active ? active.isFlying : false;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fillRect(42, 14, 136, 14);
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(44, 16, 132, 10);
      const barW = Math.round((energy / 100) * 132);
      ctx.fillStyle = isFlying ? '#38BDF8' : '#FACC15';
      ctx.fillRect(44, 16, barW, 10);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(isFlying ? 'FUYUR!' : 'ENERGÍA', 186, 25);

      // Score points & season pill
      const pts = active ? active.score : 0;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.68)';
      ctx.fillRect(W - 216, 12, 200, 24);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`${season.name.toUpperCase()} · ${pts} PTS`, W - 24, 28);
      ctx.textAlign = 'left';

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

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      sfx.stopFlightMusic();
    };
  }, []);

  return (
    <div className="relative w-full select-none space-y-3">
      <div className="relative rounded-2xl overflow-hidden border border-black/15 dark:border-white/15 bg-[#0F172A] shadow-2xl">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={(e) => {
            e.preventDefault();
            triggerAction();
          }}
          style={{ touchAction: 'none' }}
          className="w-full aspect-video block cursor-pointer"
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
          title={muted ? 'Activar sonido' : 'Silenciar sonido'}
          className="absolute bottom-3 right-3 z-20 p-2 rounded-lg bg-black/60 hover:bg-black/80 text-white border border-white/15 transition cursor-pointer"
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        {/* Welcome Screen */}
        {uiState === 'idle' && (
          <div
            onClick={triggerAction}
            className="absolute inset-0 z-10 flex flex-col items-center justify-between p-4 sm:p-6 text-center cursor-pointer overflow-hidden"
          >
            <img
              src={welcomeBg}
              alt="Fuyu's Sky Run"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#081020]/80 via-transparent to-[#081020]/85" />

            <div className="relative z-10 pt-1 sm:pt-3">
              <h3
                className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white uppercase"
                style={{ textShadow: '0 3px 0 #081020, 0 0 18px rgba(0, 220, 220, 0.55)' }}
              >
                Fuyu&apos;s Sky Run
              </h3>
            </div>

            <div className="relative z-10 pb-1 sm:pb-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  triggerAction();
                }}
                className="font-mono text-xs sm:text-sm font-bold uppercase tracking-wider bg-[#00DCDC] hover:bg-cyan-300 text-[#081020] px-6 py-2.5 rounded-full shadow-xl border-2 border-white/80 transition cursor-pointer"
              >
                {spritesReady ? 'Empezar partida' : 'Cargando...'}
              </button>
            </div>
          </div>
        )}

        {/* Street Fighter 2 Style Game Over Screen */}
        {uiState === 'gameover' && !modalOpen && (
          <div className="absolute inset-0 z-10 bg-[#090F1E]/95 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
            <div className="w-full max-w-xl flex flex-row items-center gap-3.5 sm:gap-6">
              <div className="shrink-0 flex flex-col items-center space-y-1.5">
                <p className="font-display text-sm sm:text-xl font-bold text-white leading-none">
                  Puntos: <span className="text-[#00DCDC]">{gameRef.current?.score || 0} pts</span>
                </p>
                <div className="relative w-24 h-24 sm:w-40 sm:h-40 rounded-xl overflow-hidden border-2 border-rose-500/75 shadow-2xl">
                  <img
                    src={gameoverFuyu}
                    alt="Fuyu derrotado"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent pt-5 pb-1.5 px-2 text-center">
                    <p
                      className="font-display text-xs sm:text-lg font-black uppercase tracking-wider text-rose-500 leading-none"
                      style={{ textShadow: '0 2px 0 #000' }}
                    >
                      GAME OVER
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0 text-left space-y-2.5">
                {gameOverContent ? (
                  gameOverContent
                ) : (
                  <button
                    type="button"
                    onClick={resetAndStart}
                    className="font-mono text-xs font-bold bg-[#00DCDC] hover:bg-cyan-300 text-[#081020] px-5 py-2.5 rounded-full transition cursor-pointer"
                  >
                    Jugar de nuevo
                  </button>
                )}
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
