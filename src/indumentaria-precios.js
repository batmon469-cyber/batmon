// Fotos de la galería de Indumentaria, sus precios y la etiqueta que se dibuja sobre cada una.
// precios de referencia en bolivianos (editar aquí)
export const images = [
  { src: '/indumentaria/apparel-1-polera-militar-espalda.webp', alt: 'Polera Batmon Crowd, vista posterior', price: 80 },
  { src: '/indumentaria/apparel-2-polera-militar-frente.webp', alt: 'Polera Batmon Crowd, vista frontal', price: 80 },
  { src: '/indumentaria/apparel-7-militar-persona.webp', alt: 'Dos corredores con la polera militar Batmon Crowd, de frente y de espalda', price: 80 },
  { src: '/indumentaria/apparel-3-poster-militar.webp', alt: 'Nueva polera Batmon Crowd', price: 80 },
  { src: '/indumentaria/apparel-4-negra-espalda.webp', alt: 'Buzo manga larga Batmon Crowd, alas en la espalda', price: 100 },
  { src: '/indumentaria/apparel-5-negra-delante.webp', alt: 'Buzo manga larga Batmon Crowd Club, espalda', price: 100 },
  { src: '/indumentaria/apparel-8-negra-persona.webp', alt: 'Dos corredores con la polera negra Batmon Crowd, de frente y de espalda', price: 100 },
  { src: '/indumentaria/apparel-6-poster-negra.webp', alt: 'Buzos manga larga Batmon Crowd, vista de ambos diseños', price: 100 },
];

// Precio: solo el número, mismo tamaño y misma esquina (abajo a la derecha) en todas las fotos, sin tapar la prenda.
const PRICE_FONT = '"Bebas Neue", Anton, Impact, sans-serif';
const AT = { right: 668, baseline: 1054, number: 138, unit: 54, gap: 8 };
export function drawPrice(ctx, price) {
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';              // filo blanco fino: se lee también sobre fondos oscuros o con trama
  ctx.fillStyle = '#0d0d0c';
  const write = (text, size, x) => {
    ctx.font = `${size}px ${PRICE_FONT}`;
    ctx.lineWidth = 9;
    ctx.strokeText(text, x, AT.baseline);
    ctx.fillText(text, x, AT.baseline);
    return ctx.measureText(text).width;
  };
  const unit = write('Bs', AT.unit, AT.right);
  write(String(price), AT.number, AT.right - unit - AT.gap);
  ctx.restore();
}
