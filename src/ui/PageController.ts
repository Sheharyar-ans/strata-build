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
  private readonly cursorDot = document.getElementById('cursor-dot');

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
  private readonly heroRulerLine = document.querySelector('.ruler-line') as HTMLElement | null;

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
  private readonly isFinePointer = window.matchMedia('(pointer: fine)').matches;

  private heroTop = 0;
  private heroMaxScroll = 1;
  private heroBottomThreshold = 1;
  private rulerHeight = 200;
  private viewportW = window.innerWidth || 1440;
  private viewportH = window.innerHeight || 900;

  private currentHeroP = 0;
  private targetHeroP = 0;
  private parallaxX = 0;
  private parallaxY = 0;
  private targetParallaxX = 0;
  private targetParallaxY = 0;
  private heroRafId = 0;
  private lastFrameTime = performance.now();
  private lastHeroPct = -1;
  private lastNavSticky = false;
  private heroStageIdx = 0;
  private heroSwapTimer = 0;
  private explorerStageIdx = -1;
  private isNight = false;
  private journeyButtons: HTMLButtonElement[] = [];
  private explorerDotButtons: HTMLButtonElement[] = [];

  private cursorX = -40;
  private cursorY = -40;
  private targetCursorX = -40;
  private targetCursorY = -40;
  private cursorScale = 1;
  private targetCursorScale = 1;
  private cursorRafId = 0;
  private cursorVisible = false;

  constructor(engine: SceneEngine) {
    this.engine = engine;
    this.heroStageImgs = Array.from(document.querySelectorAll<HTMLImageElement>('.hero-stage-img'));
    this.renderJourneySteps();
    this.renderExplorerDots();
    this.renderProjects();
    this.renderMaterials();
    this.setupRowObserver();
    this.measureLayout();
    this.bindEvents();
    this.renderHeroAt(0);
    this.predecodeHeroStages();
  }

  private predecodeHeroStages(): void {
    const tasks = this.heroStageImgs.map((img) =>
      typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve()
    );
    Promise.allSettled(tasks).then(() => {
      this.showReady();
    });
  }

  private setupRowObserver(): void {
    const rows = document.querySelectorAll('.scope-spec-row, .material-row');
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-inview');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.25 }
    );
    rows.forEach((row) => obs.observe(row));
  }

  private measureLayout = (): void => {
    this.viewportW = window.innerWidth || 1440;
    this.viewportH = window.innerHeight || 900;
    const rect = this.heroTrack.getBoundingClientRect();
    this.heroTop = rect.top + window.scrollY;
    this.heroMaxScroll = Math.max(1, this.heroTrack.offsetHeight - this.viewportH);
    const navH = this.siteNav.offsetHeight || 80;
    this.heroBottomThreshold = this.heroTop + this.heroTrack.offsetHeight - navH - 4;
    this.rulerHeight = this.heroRulerLine?.offsetHeight || 200;
    this.onScroll();
  };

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

  private onScroll = (): void => {
    const y = window.scrollY;
    const isSticky = y >= this.heroBottomThreshold;
    if (isSticky !== this.lastNavSticky) {
      this.lastNavSticky = isSticky;
      this.siteNav.classList.toggle('is-scrolled', isSticky);
    }

    this.targetHeroP = Math.max(0, Math.min(1, (y - this.heroTop) / this.heroMaxScroll));
    this.scheduleHeroFrame();
  };

  private scheduleHeroFrame(): void {
    if (!this.heroRafId) {
      this.lastFrameTime = performance.now();
      this.heroRafId = requestAnimationFrame(this.syncHeroLoop);
    }
  }

  private scheduleCursorFrame(): void {
    if (!this.cursorRafId) {
      this.cursorRafId = requestAnimationFrame(this.tickCursor);
    }
  }

  private tickCursor = (): void => {
    this.cursorRafId = 0;
    if (!this.cursorDot) return;

    this.cursorX += (this.targetCursorX - this.cursorX) * 0.22;
    this.cursorY += (this.targetCursorY - this.cursorY) * 0.22;
    this.cursorScale += (this.targetCursorScale - this.cursorScale) * 0.22;
    this.cursorDot.style.transform = `translate3d(${(this.cursorX - 8).toFixed(1)}px, ${(this.cursorY - 8).toFixed(1)}px, 0) scale(${this.cursorScale.toFixed(3)})`;

    if (
      Math.abs(this.targetCursorX - this.cursorX) > 0.2 ||
      Math.abs(this.targetCursorY - this.cursorY) > 0.2 ||
      Math.abs(this.targetCursorScale - this.cursorScale) > 0.01
    ) {
      this.cursorRafId = requestAnimationFrame(this.tickCursor);
    }
  };

  private bindEvents(): void {
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('resize', this.measureLayout);

    if (this.isFinePointer && !this.prefersReducedMotion) {
      window.addEventListener(
        'pointermove',
        (e: PointerEvent) => {
          this.targetCursorX = e.clientX;
          this.targetCursorY = e.clientY;
          if (!this.cursorVisible && this.cursorDot) {
            this.cursorVisible = true;
            this.cursorX = e.clientX;
            this.cursorY = e.clientY;
            this.cursorDot.classList.add('is-active');
          }
          if (this.cursorDot) {
            const target = e.target as HTMLElement | null;
            const hoverable = Boolean(target?.closest('a, button, input[type="range"]'));
            this.targetCursorScale = hoverable ? 2.2 : 1;
          }
          this.scheduleCursorFrame();

          if (window.scrollY < this.heroBottomThreshold) {
            const nx = (e.clientX / this.viewportW) * 2 - 1;
            const ny = (e.clientY / this.viewportH) * 2 - 1;
            this.targetParallaxX = -nx * 7;
            this.targetParallaxY = -ny * 5;
            this.scheduleHeroFrame();
          }
        },
        { passive: true }
      );
    }

    document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        const href = link.getAttribute('href');
        if (!href || href.length < 2) return;
        const target = document.querySelector(href);
        if (target) {
          e.preventDefault();
          target.scrollIntoView({ behavior: this.prefersReducedMotion ? 'auto' : 'smooth' });
        }
      });
    });

    this.heroNextCard.addEventListener('click', () => {
      if (this.heroStageIdx < STAGES.length - 1) {
        const targetY = this.heroTop + ((this.heroStageIdx + 1) / (STAGES.length - 1)) * this.heroMaxScroll;
        window.scrollTo({
          top: targetY,
          behavior: this.prefersReducedMotion ? 'auto' : 'smooth'
        });
      } else {
        document.getElementById('scope')?.scrollIntoView({
          behavior: this.prefersReducedMotion ? 'auto' : 'smooth'
        });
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

  private renderHeroAt(p: number): void {
    const pos = p * (STAGES.length - 1);
    const k = Math.min(STAGES.length - 1, Math.floor(pos));
    const f = pos - k;
    const smoothF = f * f * (3 - 2 * f);

    for (let i = 0; i < this.heroStageImgs.length; i++) {
      const img = this.heroStageImgs[i];
      if (i === k) {
        img.style.visibility = 'visible';
        img.style.opacity = '1';
      } else if (i === k + 1 && smoothF > 0.004) {
        img.style.visibility = 'visible';
        img.style.opacity = smoothF.toFixed(3);
      } else {
        img.style.opacity = '0';
        img.style.visibility = 'hidden';
      }
    }

    if (!this.prefersReducedMotion) {
      const sc = (1.02 + p * 0.05).toFixed(4);
      this.heroStageStack.style.transform = `translate3d(${this.parallaxX.toFixed(2)}px, ${this.parallaxY.toFixed(2)}px, 0) scale3d(${sc}, ${sc}, 1)`;
    }

    const pct = Math.round(p * 100);
    if (pct !== this.lastHeroPct) {
      this.lastHeroPct = pct;
      this.heroProgressNum.textContent = String(pct);
    }

    const dy = -p * this.rulerHeight;
    this.heroRulerDot.style.transform = `translate3d(-50%, calc(50% + ${dy.toFixed(1)}px), 0)`;

    const idx = Math.min(STAGES.length - 1, Math.round(pos));
    if (idx !== this.heroStageIdx) {
      this.heroStageIdx = idx;
      this.swapHeroStage(idx);
    }
  }

  private syncHeroLoop = (now: number): void => {
    this.heroRafId = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (this.prefersReducedMotion) {
      this.currentHeroP = this.targetHeroP;
      this.renderHeroAt(this.currentHeroP);
      return;
    }

    const damp = 1 - Math.exp(-dt * 12);
    this.currentHeroP += (this.targetHeroP - this.currentHeroP) * damp;
    this.parallaxX += (this.targetParallaxX - this.parallaxX) * (1 - Math.exp(-dt * 6));
    this.parallaxY += (this.targetParallaxY - this.parallaxY) * (1 - Math.exp(-dt * 6));

    const settled =
      Math.abs(this.targetHeroP - this.currentHeroP) < 0.0005 &&
      Math.abs(this.targetParallaxX - this.parallaxX) < 0.04 &&
      Math.abs(this.targetParallaxY - this.parallaxY) < 0.04;

    if (settled) {
      this.currentHeroP = this.targetHeroP;
      this.parallaxX = this.targetParallaxX;
      this.parallaxY = this.targetParallaxY;
      this.renderHeroAt(this.currentHeroP);
      return;
    }

    this.renderHeroAt(this.currentHeroP);
    this.heroRafId = requestAnimationFrame(this.syncHeroLoop);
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
    }, 220);
  }

  public showReady(): void {
    this.loaderBar.style.transform = 'scaleX(1)';
    window.setTimeout(() => {
      this.loader.classList.add('is-done');
    }, 200);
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
