import '@fontsource-variable/fredoka';
import '@fontsource-variable/plus-jakarta-sans';
import './styles/tokens.css';
import './styles/base.css';
import './styles/dialogs.css';
import './styles/ui.css';

import { render } from 'preact';
import { GameController } from './game/GameController.ts';
import { App } from './ui/App.tsx';

const canvasRoot = document.getElementById('canvas-root')!;
const uiRoot = document.getElementById('ui-root')!;

const controller = new GameController();

// Mount Preact overlay immediately so Title Screen & fonts render right away
render(<App controller={controller} />, uiRoot);

// Boot PixiJS v8 WebGL2 GPU renderer, font-awaited BitmapFont, atlases & loop
void controller.boot(canvasRoot).catch((err) => {
  console.error('[Eggsplosion] Fatal boot error:', err);
});

// Expose debug handle for automated Playwright / DevTools inspection
(window as unknown as { __eggsplosion?: GameController }).__eggsplosion = controller;
