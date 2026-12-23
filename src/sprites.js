import fuyuRun0 from './assets/fuyu_run_0.png';
import fuyuRun1 from './assets/fuyu_run_1.png';
import fuyuRun2 from './assets/fuyu_run_2.png';
import fuyuJump from './assets/fuyu_jump.png';
import fuyurFly0 from './assets/fuyur_fly_0.png';
import fuyurFly1 from './assets/fuyur_fly_1.png';
import fuyurFly2 from './assets/fuyur_fly_2.png';
import bone from './assets/bone.png';
import hedgeSpring from './assets/hedge_spring.png';
import hedgeSummer from './assets/hedge_summer.png';
import hedgeAutumn from './assets/hedge_autumn.png';
import hedgeWinter from './assets/hedge_winter.png';
import smallDog0 from './assets/small_dog_0.png';
import smallDog1 from './assets/small_dog_1.png';
import smallDog2 from './assets/small_dog_2.png';
import planeRed from './assets/plane_red.png';
import planeBlue from './assets/plane_blue.png';
import bgSpring from './assets/bg_spring.webp';
import bgSummer from './assets/bg_summer.webp';
import bgAutumn from './assets/bg_autumn.webp';
import bgWinter from './assets/bg_winter.webp';

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

let cachedPromise = null;

export function loadGameSprites() {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (cachedPromise) return cachedPromise;

  cachedPromise = Promise.all([
    loadImage(fuyuRun0),
    loadImage(fuyuRun1),
    loadImage(fuyuRun2),
    loadImage(fuyuJump),
    loadImage(fuyurFly0),
    loadImage(fuyurFly1),
    loadImage(fuyurFly2),
    loadImage(bone),
    loadImage(hedgeSpring),
    loadImage(hedgeSummer),
    loadImage(hedgeAutumn),
    loadImage(hedgeWinter),
    loadImage(smallDog0),
    loadImage(smallDog1),
    loadImage(smallDog2),
    loadImage(planeRed),
    loadImage(planeBlue),
    loadImage(bgSpring),
    loadImage(bgSummer),
    loadImage(bgAutumn),
    loadImage(bgWinter)
  ]).then(
    ([
      r0,
      r1,
      r2,
      jmp,
      fl0,
      fl1,
      fl2,
      bn,
      hs,
      hsu,
      ha,
      hw,
      sd0,
      sd1,
      sd2,
      pr,
      pb,
      bgs,
      bgsu,
      bga,
      bgw
    ]) => ({
      fuyuRun: [r0, r1, r2].filter(Boolean),
      fuyuJump: jmp,
      fuyurFly: [fl0, fl1, fl2].filter(Boolean),
      bone: bn,
      hedges: {
        spring: hs,
        summer: hsu,
        autumn: ha,
        winter: hw
      },
      smallDogs: [sd0, sd1, sd2].filter(Boolean),
      planes: {
        spring: pr,
        summer: pr,
        autumn: pb,
        winter: pb
      },
      backgrounds: {
        spring: bgs,
        summer: bgsu,
        autumn: bga,
        winter: bgw
      }
    })
  );

  return cachedPromise;
}
