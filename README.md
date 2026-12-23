# Fuyu's Sky Run

Endless runner 16-bit estilo **SNES / GBA** protagonizado por **Fuyu**, pensado para jugar directamente en navegador de escritorio y móvil.

![Fuyu's Sky Run](./src/assets/cover.webp)

## Mecánicas

- **1 solo botón**: `Espacio`, `↑`, `W`, clic o tocar la pantalla (`touch-action: none`).
- **Fase suelo**: esquiva setos y perritos pequeños mientras recoges huesos (**+5 pts** cada uno).
- **Transformación en Fuyur**: al reunir 5 huesos llenas la barra de energía y Fuyu se transforma en **Fuyur** (el dragón de la suerte) para volar por el cielo esquivando biplanos y recogiendo huesos brillantes (**+15 pts**).
- **4 estaciones dinámicas**: cada 60 segundos cambia la estación del año (**Primavera**, **Verano**, **Otoño** e **Invierno**) junto con sus escenarios y obstáculos.
- **1 vida**: un choque y termina la partida.
- **Audio retro**: efectos de sonido sintetizados con Web Audio API (sin archivos externos) y botón de silenciar.

## Uso en React / Vite

```bash
npm install github:sergiogeone/fuyu-sky-run
```

```jsx
import FuyuSkyRun from 'fuyu-sky-run';

<FuyuSkyRun
  onGameOver={(score) => console.log('Puntos:', score)}
  modalOpen={false}
  restartSignal={0}
/>
```

Juega en vivo en **[geone.dev/juegos/fuyu-sky-run](https://geone.dev/juegos/fuyu-sky-run)**.
