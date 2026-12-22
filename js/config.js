// Reglas y medidas. Aquí se ajusta el equilibrio del juego.
export const VERSION = 1; // súbela si cambias los mensajes de red
export const MAX_PEOPLE = 8;

// Mesa reglamentaria, en metros. La bola y las raquetas son mayores de lo real para que se vean bien.
export const TABLE = { w: 1.525, l: 2.74, h: 0.76, net: 0.1525 };
export const BALL_R = 0.032;
export const RACKET_R = 0.17;
export const REACH = { x: 0.215, y: 0.27 };
export const PLANE = 1.52; // distancia de la raqueta al centro de la mesa
export const AREA = { x: 1.25, y0: 0.62, y1: 1.75 };

export const MODES = {
  feria: { label: 'Feria', blurb: 'Bote, farolillos y golpes especiales. A 41', to: 41, extras: true },
  clasico: { label: 'Clásico', blurb: 'Un punto por jugada, sin bonificaciones. A 11', to: 11, extras: false },
};

export const BOTE = {
  every: 4,        // cada cuántos golpes sube uno el bote
  cap: 12,         // tope, para que siempre se pueda remontar
  maxMult: 6,
  diana: 1,        // premio por botar en la diana
  duende: 2,       // premio por colar un golpe con duende
};
export const DUENDE = 3; // golpes clavados para cargarlo
export const TIMING = { perfect: 0.13, strong: 0.3 }; // segundos entre el clic y el impacto

// Farolillos. `who`: a quién afecta. `uses`: golpes o puntos que dura.
export const LAMPS = {
  x2: { name: 'Bote ×2', text: '×2', color: 0xffc928, weight: 5 },
  x3: { name: 'Bote ×3', text: '×3', color: 0xff7a1a, weight: 1.6 },
  mas3: { name: 'Bote +3', text: '+3', color: 0xf4f0e6, weight: 4 },
  grande: { name: 'Raqueta grande', hint: 'durante 3 puntos', color: 0x2fae66, weight: 3, uses: 3, per: 'point' },
  encoge: { name: 'Encoge al rival', hint: 'durante 2 puntos', color: 0xe2352f, weight: 3, uses: 2, per: 'point', rival: true },
  loca: { name: 'Bola loca', hint: 'durante 2 golpes', color: 0xe85aa0, weight: 3, uses: 2, per: 'hit' },
  fantasma: { name: 'Bola fantasma', hint: 'durante 2 golpes', color: 0x9fd8e8, weight: 2.4, uses: 2, per: 'hit' },
  lenta: { name: 'A cámara lenta', hint: 'frena 3 golpes del rival', color: 0x3f7fd8, weight: 2.6, uses: 3, per: 'rivalhit' },
  muro: { name: 'Salvavidas', hint: 'devuelve un fallo', color: 0x8a5fd0, weight: 2.2, uses: 1, per: 'miss' },
};
export const LAMP_BOX = { rx: 0.19, ry: 0.21 };
export const DIANA_R = 0.19;

export const BOTS = {
  facil: { label: 'Fácil', name: 'Corcho', err: 0.19, speed: 2.1, strong: 0.12, perfect: 0.15, aim: 0.35 },
  normal: { label: 'Normal', name: 'La Zurda', err: 0.158, speed: 3, strong: 0.32, perfect: 0.3, aim: 0.6 },
  dificil: { label: 'Difícil', name: 'Látigo', err: 0.128, speed: 4.2, strong: 0.5, perfect: 0.5, aim: 0.8 },
  maestro: { label: 'Maestro', name: 'Doña Efecto', err: 0.103, speed: 6, strong: 0.65, perfect: 0.75, aim: 0.95 },
};

export const COLORS = [0xd8202f, 0x1a1a22, 0x1f6fd6, 0x1e9e58, 0xe2571a, 0x8a3fc4, 0xe23f8c, 0x12908f];

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
