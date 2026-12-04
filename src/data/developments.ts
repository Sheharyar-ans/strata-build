export interface DevelopmentProject {
  id: string;
  code: string;
  name: string;
  location: string;
  category: string;
  image: string;
  parcelArea: string;
  builtArea: string;
  schedule: string;
  cantilever: string;
  summary: string;
  highlights: string[];
}

export const DEVELOPMENTS: DevelopmentProject[] = [
  {
    id: 'hillside-lot-04',
    code: 'Lot 04',
    name: 'Hillside House',
    location: 'Sierra Foothills, Spain',
    category: 'Ridge residence study',
    image: './media/portfolio-1.jpg',
    parcelArea: '1,320 sq m',
    builtArea: '595 sq m',
    schedule: '36 weeks',
    cantilever: '16 m pool deck',
    summary:
      'A two-level residence anchored directly into hillside limestone, combining cast concrete retaining walls with honed travertine and valley-facing glass.',
    highlights: [
      'Drilled bedrock micropiles under the front pool cantilever',
      'Double-height steel stair spine and cedar solar louvers',
      'Honed limestone terrace with sunken hearth and olive planting'
    ]
  },
  {
    id: 'casa-solis',
    code: 'Lot 09',
    name: 'Casa Solis',
    location: 'Mijas Coast, Andalusia',
    category: 'Coastal cliff house',
    image: './media/portfolio-2.jpg',
    parcelArea: '1,720 sq m',
    builtArea: '730 sq m',
    schedule: '42 weeks',
    cantilever: '20 m sea terrace',
    summary:
      'White limestone wings cantilevered over a coastal bluff, opening straight onto a saltwater deck above the Mediterranean.',
    highlights: [
      'Marine-grade dark bronze window framing',
      'Pocketed glass walls opening the living room to the deck',
      'Sub-grade four-car garage carved behind the main retaining wall'
    ]
  },
  {
    id: 'veranda-ridge',
    code: 'Lot 12',
    name: 'Veranda Ridge',
    location: 'Palm Desert, California',
    category: 'Courtyard house',
    image: './media/portfolio-3.jpg',
    parcelArea: '2,040 sq m',
    builtArea: '760 sq m',
    schedule: '40 weeks',
    cantilever: '3.4 m shaded overhang',
    summary:
      'A single-datum desert house organized around a shallow cooling court, shaded by cedar soffits and thick travertine mass walls.',
    highlights: [
      'Deep west-facing roof overhangs cut peak solar gain',
      'Shallow reflecting court aligned to prevailing valley breeze',
      'Concealed rooftop solar array behind cast concrete parapets'
    ]
  }
];

export interface MaterialSpec {
  code: string;
  name: string;
  origin: string;
  finish: string;
  role: string;
  swatchClass: string;
}

export const MATERIALS: MaterialSpec[] = [
  {
    code: '01',
    name: 'Board-formed concrete',
    origin: 'Cast in place',
    finish: 'Rough cedar imprint, recessed tie cones',
    role: 'Retaining walls, cantilevered slab fascia, and hearth core.',
    swatchClass: 'swatch-concrete'
  },
  {
    code: '02',
    name: 'Roman travertine',
    origin: 'Honed ashlar blocks',
    finish: 'Unfilled matte pore cut',
    role: 'Upper suite envelope, terrace paving, and interior stone islands.',
    swatchClass: 'swatch-travertine'
  },
  {
    code: '03',
    name: 'Western red cedar',
    origin: 'Kiln-dried heartwood',
    finish: 'Oiled vertical slats',
    role: 'Solar privacy louvers, soffit linings, and shaded pergola beams.',
    swatchClass: 'swatch-cedar'
  },
  {
    code: '04',
    name: 'Low-iron glazing',
    origin: 'Triple laminated glass',
    finish: 'Dark bronze thermal mullions',
    role: 'Floor-to-ceiling curtain walls and frameless balcony guards.',
    swatchClass: 'swatch-glass'
  }
];
