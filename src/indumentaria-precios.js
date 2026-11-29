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

// Etiqueta de precio: mismo tamaño y misma esquina (abajo a la derecha) en todas las fotos, sin tapar la prenda.
const TAG = { right: 672, bottom: 1056, height: 104, pad: 30 };
export function drawPrice(ctx, price) {
  const number = String(price);
  const big = '68px Anton, Impact, sans-serif', small = '42px Anton, Impact, sans-serif';
  ctx.save();
  ctx.font = big;
  const numberWidth = ctx.measureText(number).width;
  ctx.font = small;
  const width = numberWidth + 12 + ctx.measureText('Bs').width + TAG.pad * 2;
  const x = TAG.right - width, y = TAG.bottom - TAG.height;
  ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#0d0d0c';
  ctx.beginPath(); ctx.roundRect(x, y, width, TAG.height, 28); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3; ctx.strokeStyle = '#ffffff';
  ctx.beginPath(); ctx.roundRect(x + 6, y + 6, width - 12, TAG.height - 12, 22); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = big; ctx.fillText(number, x + TAG.pad, y + 77);
  ctx.font = small; ctx.fillText('Bs', x + TAG.pad + numberWidth + 12, y + 77);
  ctx.restore();
}
