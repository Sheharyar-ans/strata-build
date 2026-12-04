import { DEVELOPMENTS, MATERIALS, type DevelopmentProject } from '../data/developments';
import { STAGES, type LightingKey } from '../data/stages';
import type { SceneEngine } from '../scene/SceneEngine';

function getEl<T extends Element>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing required element #${id}`);
  return el as unknown as T;
}

export class PageController {
  private readonly engine: SceneEngine;
  private readonly loader = getEl<HTMLDivElement>('loader');
  private readonly loaderBar = getEl<HTMLDivElement>('loader-bar');
  private readonly siteNav = getEl<HTMLElement>('site-nav');

  private readonly heroTrack = getEl<HTMLElement>('hero');
  private readonly heroStageStack = getEl<HTMLDivElement>('hero-stage-stack');
  private readonly heroStageImgs: HTMLImageElement[];
  private readonly heroEditorial = document.querySelector('.hero-editorial') as HTMLElement;
  private readonly heroStageLabel = getEl<HTMLSpanElement>('hero-stage-label');
  private readonly heroLine1 = getEl<HTMLSpanElement>('hero-line-1');
  private readonly heroLine2 = getEl<HTMLSpanElement>('hero-line-2');
  private readonly heroNextCard = getEl<HTMLButtonElement>('hero-next-card');
  private readonly heroNextThumb = getEl<HTMLImageElement>('hero-next-thumb');
  private readonly heroNextTitle = getEl<HTMLSpanElement>('hero-next-title');
  private readonly heroNextSub = getEl<HTMLSpanElement>('hero-next-sub');
  private readonly heroProgressNum = getEl<HTMLSpanElement>('hero-progress-num');
  private readonly heroRulerDot = getEl<HTMLDivElement>('hero-ruler-dot');

  private readonly compareToggle = getEl<HTMLButtonElement>('compare-toggle');
  private readonly journeySingle = getEl<HTMLDivElement>('journey-single');
  private readonly journeyCompare = getEl<HTMLDivElement>('journey-compare');
  private readonly journeyImg = getEl<HTMLImageElement>('journey-img');
  private readonly journeyCapCode = getEl<HTMLSpanElement>('journey-cap-code');
  private readonly journeyCapText = getEl<HTMLParagraphElement>('journey-cap-text');
  private readonly journeySteps = getEl<HTMLDivElement>('journey-steps');
  private readonly compareRange = getEl<HTMLInputElement>('compare-range');
  private readonly compareBeforeWrap = getEl<HTMLDivElement>('compare-before-wrap');
  private readonly compareDivider = getEl<HTMLDivElement>('compare-divider');

  private readonly explorerDots = getEl<HTMLDivElement>('explorer-dots');
  private readonly explorerReadout = getEl<HTMLSpanElement>('explorer-stage-readout');
  private readonly explorerPlay = getEl<HTMLButtonElement>('explorer-play');
  private readonly explorerLight = getEl<HTMLButtonElement>('explorer-light');

  private readonly projectsGrid = getEl<HTMLDivElement>('projects-grid');
  private readonly materialsList = getEl<HTMLDivElement>('materials-list');
  private readonly inquiryForm = getEl<HTMLFormElement>('inquiry-form');
  private readonly inquiryFeedback = getEl<HTMLParagraphElement>('inquiry-feedback');

  private readonly drawerBackdrop = getEl<HTMLDivElement>('drawer-backdrop');
  private readonly dossierDrawer = getEl<HTMLElement>('dossier-drawer');
  private readonly dossierClose = getEl<HTMLButtonElement>('dossier-close');
  private readonly dossierCode = getEl<HTMLDivElement>('dossier-code');
  private readonly dossierTitle = getEl<HTMLHeadingElement>('dossier-title');
  private readonly dossierImg = getEl<HTMLImageElement>('dossier-img');
  private readonly dossierSummary = getEl<HTMLParagraphElement>('dossier-summary');
  private readonly dossierParcel = getEl<HTMLElement>('dossier-parcel');
  private readonly dossierBuilt = getEl<HTMLElement>('dossier-built');
  private readonly dossierSchedule = getEl<HTMLElement>('dossier-schedule');
  private readonly dossierCantilever = getEl<HTMLElement>('dossier-cantilever');
  private readonly dossierHighlights = getEl<HTMLUListElement>('dossier-highlights');
  private readonly dossierCta = getEl<HTMLAnchorElement>('dossier-cta');

  private readonly prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private currentHeroP = 0;
  private lastFrameTime = performance.now();
  private heroStageIdx = 0;
  private heroSwapTimer = 0;
  private explorerStageIdx = -1;
  private isNight = false;
  private journeyButtons: HTMLButtonElement[] = [];
  private explorerDotButtons: HTMLButtonElement[] = [];

  constructor(engine: SceneEngine) {
    this.engine = engine;
    this.heroStageImgs = Array.from(document.querySelectorAll<HTMLImageElement>('.hero-stage-img'));
    this.renderJourneySteps();
    this.renderExplorerDots();
    this.renderProjects();
    this.renderMaterials();
    this.bindEvents();
    requestAnimationFrame(this.syncHeroLoop);
  }

  private renderJourneySteps(): void {
    STAGES.forEach((stage, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `journey-step-btn${idx === 0 ? ' is-active' : ''}`;
      btn.innerHTML = `
        <span class="journey-step-code">Stage ${stage.code}, week ${String(stage.week).padStart(2, '0')}</span>
        <span class="journey-step-name">${stage.name}</span>
      `;
      btn.addEventListener('click', () => this.selectJourneyStage(idx));
      this.journeySteps.appendChild(btn);
      this.journeyButtons.push(btn);
    });
  }

  private selectJourneyStage(idx: number): void {
    const stage = STAGES[idx];
    this.setCompareMode(false);
    this.journeyButtons.forEach((b, i) => b.classList.toggle('is-active', i === idx));
    this.journeyImg.style.opacity = '0.35';
    window.setTimeout(() => {
      this.journeyImg.src = `./media/stage-0${idx + 1}.jpg`;
      this.journeyImg.alt = `${stage.name} architectural view`;
      this.journeyCapCode.textContent = `Stage ${stage.code}, week ${String(stage.week).padStart(2, '0')}, ${stage.progressPercent}%`;
      this.journeyCapText.textContent = stage.summary;
      this.journeyImg.style.opacity = '1';
    }, 140);
  }

  private setCompareMode(enabled: boolean): void {
    this.compareToggle.setAttribute('aria-pressed', String(enabled));
    this.journeySingle.hidden = enabled;
    this.journeyCompare.hidden = !enabled;
  }

  private renderExplorerDots(): void {
    STAGES.forEach((stage, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'explorer-dot';
      btn.textContent = stage.code;
      btn.title = stage.name;
      btn.addEventListener('click', () => this.engine.jumpToStage(idx));
      this.explorerDots.appendChild(btn);
      this.explorerDotButtons.push(btn);
    });
  }

  private renderProjects(): void {
    DEVELOPMENTS.forEach((dev, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `project-card${idx === 0 ? ' project-card-lead' : ''}`;
      btn.innerHTML = `
        <div class="project-thumb-wrap">
          <img src="${dev.image}" alt="${dev.name}" loading="lazy" />
        </div>
        <div class="project-meta">
          <div>
            <div class="project-code">${dev.code}, ${dev.location}</div>
            <h3 class="project-name">${dev.name}</h3>
          </div>
          <div class="project-specs-line">${dev.builtArea}, ${dev.schedule}</div>
        </div>
      `;
      btn.addEventListener('click', () => this.openDossier(dev));
      this.projectsGrid.appendChild(btn);
    });
  }

  private renderMaterials(): void {
    MATERIALS.forEach((mat) => {
      const row = document.createElement('article');
      row.className = 'material-row';
      row.innerHTML = `
        <div class="material-swatch ${mat.swatchClass}"></div>
        <h3 class="material-name">${mat.name}</h3>
        <div class="material-finish">${mat.finish}</div>
        <p class="material-role">${mat.role}</p>
      `;
      this.materialsList.appendChild(row);
    });
  }

  private openDossier(dev: DevelopmentProject): void {
    this.dossierCode.textContent = `${dev.code}, ${dev.category}`;
    this.dossierTitle.textContent = dev.name;
    this.dossierImg.src = dev.image;
    this.dossierImg.alt = dev.name;
    this.dossierSummary.textContent = dev.summary;
    this.dossierParcel.textContent = dev.parcelArea;
    this.dossierBuilt.textContent = dev.builtArea;
    this.dossierSchedule.textContent = dev.schedule;
    this.dossierCantilever.textContent = dev.cantilever;
    this.dossierHighlights.innerHTML = dev.highlights.map((h) => `<li>${h}</li>`).join('');
    this.dossierDrawer.hidden = false;
    this.drawerBackdrop.hidden = false;
  }

  private closeDossier(): void {
    this.dossierDrawer.hidden = true;
    this.drawerBackdrop.hidden = true;
  }

  private updateHeaderState = (): void => {
    const navH = this.siteNav.offsetHeight || 80;
    const heroBottom = this.heroTrack.getBoundingClientRect().bottom;
    this.siteNav.classList.toggle('is-scrolled', heroBottom <= navH + 4);
  };

  private bindEvents(): void {
    window.addEventListener('scroll', this.updateHeaderState, { passive: true });
    window.addEventListener('resize', this.updateHeaderState);
    this.updateHeaderState();

    this.heroNextCard.addEventListener('click', () => {
      if (this.heroStageIdx < STAGES.length - 1) {
        const maxScroll = Math.max(1, this.heroTrack.offsetHeight - window.innerHeight);
        const targetY = ((this.heroStageIdx + 1) / (STAGES.length - 1)) * maxScroll;
        window.scrollTo({ top: targetY, behavior: 'smooth' });
      } else {
        document.getElementById('scope')?.scrollIntoView({ behavior: 'smooth' });
      }
    });

    this.compareToggle.addEventListener('click', () => {
      const active = this.compareToggle.getAttribute('aria-pressed') === 'true';
      this.setCompareMode(!active);
    });

    this.compareRange.addEventListener('input', () => {
      const val = Number(this.compareRange.value);
      this.compareBeforeWrap.style.clipPath = `inset(0 ${100 - val}% 0 0)`;
      this.compareDivider.style.left = `${val}%`;
    });

    this.explorerPlay.addEventListener('click', () => this.engine.togglePlay());
    this.explorerLight.addEventListener('click', () => {
      this.isNight = !this.isNight;
      const key: LightingKey = this.isNight ? 'night' : 'gold';
      this.explorerLight.setAttribute('aria-pressed', String(this.isNight));
      this.explorerLight.textContent = this.isNight ? 'Golden hour' : 'Dusk';
      this.engine.setLighting(key);
    });

    this.dossierClose.addEventListener('click', () => this.closeDossier());
    this.drawerBackdrop.addEventListener('click', () => this.closeDossier());
    this.dossierCta.addEventListener('click', () => this.closeDossier());
    window.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !this.dossierDrawer.hidden) {
        this.closeDossier();
      }
    });

    this.inquiryForm.addEventListener('submit', (e: SubmitEvent) => {
      e.preventDefault();
      const endpoint = this.inquiryForm.dataset.endpoint?.trim();
      const data = new FormData(this.inquiryForm);
      const name = String(data.get('name') ?? '').trim();
      const email = String(data.get('email') ?? '').trim();
      const brief = String(data.get('brief') ?? '').trim();

      if (!endpoint) {
        this.inquiryFeedback.classList.add('has-note');
        this.inquiryFeedback.textContent = `Draft ready for ${name || 'client'} (${email}). Add a backend URL to data-endpoint on #inquiry-form to submit directly, or send "${brief}" to studio@stratabuild.example.`;
        return;
      }

      fetch(endpoint, { method: 'POST', body: data })
        .then((res) => {
          this.inquiryFeedback.classList.add('has-note');
          this.inquiryFeedback.textContent = res.ok
            ? 'Inquiry transmitted to the studio endpoint.'
            : 'Endpoint returned an error. Please email studio@stratabuild.example directly.';
        })
        .catch(() => {
          this.inquiryFeedback.classList.add('has-note');
          this.inquiryFeedback.textContent =
            'Could not reach endpoint. Please email studio@stratabuild.example directly.';
        });
    });
  }

  private syncHeroLoop = (now: number): void => {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    const rect = this.heroTrack.getBoundingClientRect();
    const maxScroll = Math.max(1, this.heroTrack.offsetHeight - window.innerHeight);
    const targetP = Math.max(0, Math.min(1, -rect.top / maxScroll));

    if (this.prefersReducedMotion) {
      this.currentHeroP = targetP;
    } else {
      this.currentHeroP += (targetP - this.currentHeroP) * (1 - Math.exp(-dt * 10));
    }

    const pos = this.currentHeroP * (STAGES.length - 1);
    const k = Math.min(STAGES.length - 1, Math.floor(pos));
    const f = pos - k;
    const smoothF = f * f * (3 - 2 * f);

    for (let i = 0; i < this.heroStageImgs.length; i++) {
      if (i <= k) {
        this.heroStageImgs[i].style.opacity = '1';
      } else if (i === k + 1) {
        this.heroStageImgs[i].style.opacity = String(smoothF);
      } else {
        this.heroStageImgs[i].style.opacity = '0';
      }
    }

    if (!this.prefersReducedMotion) {
      this.heroStageStack.style.transform = `scale(${1 + this.currentHeroP * 0.06})`;
    }

    const pct = Math.round(this.currentHeroP * 100);
    this.heroProgressNum.textContent = String(pct);
    this.heroRulerDot.style.bottom = `${pct}%`;

    const idx = Math.min(STAGES.length - 1, Math.round(pos));
    if (idx !== this.heroStageIdx) {
      this.heroStageIdx = idx;
      this.swapHeroStage(idx);
    }

    requestAnimationFrame(this.syncHeroLoop);
  };

  private swapHeroStage(idx: number): void {
    const stage = STAGES[idx];
    const next = idx < STAGES.length - 1 ? STAGES[idx + 1] : null;

    if (next) {
      this.heroNextThumb.src = `./media/stage-0${next.index + 1}.jpg`;
      this.heroNextTitle.textContent = next.name;
      this.heroNextSub.textContent = next.headline.join(' ');
    } else {
      this.heroNextThumb.src = './media/stage-06.jpg';
      this.heroNextTitle.textContent = 'Site scope';
      this.heroNextSub.textContent = 'Continue to construction details';
    }

    window.clearTimeout(this.heroSwapTimer);
    this.heroEditorial.classList.add('is-swapping');
    this.heroLine1.classList.add('is-leaving');
    this.heroLine2.classList.add('is-leaving');

    this.heroSwapTimer = window.setTimeout(() => {
      this.heroStageLabel.textContent = `Stage ${stage.code}, ${stage.name}`;
      this.heroLine1.textContent = stage.headline[0];
      this.heroLine2.textContent = stage.headline[1];

      this.heroLine1.classList.remove('is-leaving');
      this.heroLine2.classList.remove('is-leaving');
      this.heroLine1.classList.add('is-entering');
      this.heroLine2.classList.add('is-entering');

      requestAnimationFrame(() => {
        this.heroEditorial.classList.remove('is-swapping');
        this.heroLine1.classList.remove('is-entering');
        this.heroLine2.classList.remove('is-entering');
      });
    }, 280);
  }

  public showReady(): void {
    this.loaderBar.style.transform = 'scaleX(1)';
    window.setTimeout(() => {
      this.loader.classList.add('is-done');
    }, 260);
  }

  public updateExplorerPlayback(isPlaying: boolean): void {
    this.explorerPlay.textContent = isPlaying ? 'Pause' : 'Play';
  }

  public updateExplorerProgress(t: number, stageIdx: number): void {
    const stage = STAGES[stageIdx];
    const pct = Math.round(t * 100);
    this.explorerReadout.textContent = `${stage.code} ${stage.name}, ${pct}%`;
    if (stageIdx !== this.explorerStageIdx) {
      this.explorerStageIdx = stageIdx;
      this.explorerDotButtons.forEach((b, i) => b.classList.toggle('is-active', i === stageIdx));
    }
  }
}
