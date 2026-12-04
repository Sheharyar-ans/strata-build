export type LightingKey = 'day' | 'gold' | 'night';

export interface StageDefinition {
  index: number;
  code: string;
  name: string;
  shortName: string;
  anchor: number;
  progressPercent: number;
  week: number;
  headline: [string, string];
  summary: string;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
}

export interface LightingPreset {
  key: LightingKey;
  sunPosition: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  skyZenith: string;
  skyHorizon: string;
  skyGround: string;
  sunGlowColor: string;
  fogColor: string;
  fogDensity: number;
  interiorGlow: number;
  poolGlow: number;
  bloomStrength: number;
  exposure: number;
}

export const STAGES: StageDefinition[] = [
  {
    index: 0,
    code: '01',
    name: 'Raw land',
    shortName: 'Land',
    anchor: 0.0,
    progressPercent: 0,
    week: 0,
    headline: ['Bare hillside,', 'staked for survey'],
    summary: 'Topographic pegs set along the ridge before excavation starts.',
    cameraPos: [30, 17, 34],
    cameraTarget: [0, 1.0, 0]
  },
  {
    index: 1,
    code: '02',
    name: 'Foundation',
    shortName: 'Foundation',
    anchor: 0.2,
    progressPercent: 20,
    week: 7,
    headline: ['Cut into rock,', 'retaining wall poured'],
    summary:
      'Stepped footings, front retaining wall, and cantilevered pool basin cured in place.',
    cameraPos: [25, 11.5, 27],
    cameraTarget: [0.5, 1.4, 1.5]
  },
  {
    index: 2,
    code: '03',
    name: 'Structure',
    shortName: 'Structure',
    anchor: 0.4,
    progressPercent: 40,
    week: 14,
    headline: ['Steel columns and', 'cantilevered slabs'],
    summary: 'Ground deck, overhanging upper floor, roof slab, and cast stair core.',
    cameraPos: [24, 10.6, 26.5],
    cameraTarget: [-1.2, 4.2, -0.5]
  },
  {
    index: 3,
    code: '04',
    name: 'Enclosure',
    shortName: 'Enclosure',
    anchor: 0.6,
    progressPercent: 60,
    week: 22,
    headline: ['Board concrete,', 'travertine, and glass'],
    summary:
      'Structural walls clad in stone and cedar louvers, closed with low-iron glazing.',
    cameraPos: [-18, 7.6, 25],
    cameraTarget: [0, 3.6, 0]
  },
  {
    index: 4,
    code: '05',
    name: 'Interiors',
    shortName: 'Interiors',
    anchor: 0.8,
    progressPercent: 80,
    week: 29,
    headline: ['Filled pool basin,', 'fitted interior rooms'],
    summary:
      'Tile-lined pool filled to the weir, concealed ceiling lighting, and honed stone floors.',
    cameraPos: [14.5, 5.2, 22.5],
    cameraTarget: [0.8, 2.7, 2.5]
  },
  {
    index: 5,
    code: '06',
    name: 'Handover',
    shortName: 'Handover',
    anchor: 1.0,
    progressPercent: 100,
    week: 36,
    headline: ['Paved terrace,', 'planted ridge, ready'],
    summary: 'Limestone paving, olive and cypress planting, sunken hearth, and site handover.',
    cameraPos: [23.5, 8.8, 27.5],
    cameraTarget: [0, 3.1, 0.5]
  }
];

export const LIGHTING_PRESETS: Record<LightingKey, LightingPreset> = {
  day: {
    key: 'day',
    sunPosition: [26, 38, 20],
    sunColor: '#fff7ea',
    sunIntensity: 3.1,
    hemiSky: '#a8cdf2',
    hemiGround: '#595143',
    hemiIntensity: 1.05,
    skyZenith: '#3e6fa8',
    skyHorizon: '#c9ddec',
    skyGround: '#6c665a',
    sunGlowColor: '#fff5dc',
    fogColor: '#bccede',
    fogDensity: 0.0055,
    interiorGlow: 0.25,
    poolGlow: 0.35,
    bloomStrength: 0.16,
    exposure: 1.0
  },
  gold: {
    key: 'gold',
    sunPosition: [-36, 13.5, 24],
    sunColor: '#ffb76b',
    sunIntensity: 3.4,
    hemiSky: '#c7a488',
    hemiGround: '#3d2d22',
    hemiIntensity: 0.9,
    skyZenith: '#20304d',
    skyHorizon: '#e59d65',
    skyGround: '#382b23',
    sunGlowColor: '#ffd18b',
    fogColor: '#9c7861',
    fogDensity: 0.0068,
    interiorGlow: 0.95,
    poolGlow: 0.9,
    bloomStrength: 0.32,
    exposure: 1.06
  },
  night: {
    key: 'night',
    sunPosition: [-22, 26, -24],
    sunColor: '#6b88b8',
    sunIntensity: 0.8,
    hemiSky: '#1c2b48',
    hemiGround: '#0e0c0a',
    hemiIntensity: 0.52,
    skyZenith: '#070b14',
    skyHorizon: '#162036',
    skyGround: '#0a0908',
    sunGlowColor: '#8aa8dc',
    fogColor: '#101624',
    fogDensity: 0.0085,
    interiorGlow: 2.3,
    poolGlow: 2.1,
    bloomStrength: 0.52,
    exposure: 0.98
  }
};
