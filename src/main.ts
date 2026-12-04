import { SceneEngine } from './scene/SceneEngine';
import { PageController } from './ui/PageController';

const canvas = document.getElementById('viewport') as HTMLCanvasElement | null;
const container = document.getElementById('explorer-canvas-wrap');

if (!canvas || !container) {
  throw new Error('Could not find #viewport canvas or #explorer-canvas-wrap');
}

let page: PageController | null = null;

const engine = new SceneEngine(canvas, container, {
  onProgress: (t, stageIdx) => {
    page?.updateExplorerProgress(t, stageIdx);
  },
  onPlaybackChange: (isPlaying) => {
    page?.updateExplorerPlayback(isPlaying);
  },
  onReady: () => {
    page?.showReady();
  }
});

page = new PageController(engine);
page.showReady();
page.updateExplorerProgress(0, 0);
page.updateExplorerPlayback(true);

window.addEventListener('beforeunload', () => {
  engine.dispose();
});
