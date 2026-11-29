// Deslizar de lado sobre un carrusel: la tarjeta sigue al dedo y al soltar avanza exactamente una.
// El carrusel sigue conducido por el scroll de la página, así que aquí se traduce «tarjeta» ↔ «posición».
// Cada carrusel publica `scrollStops()`: la posición de la página en la que queda centrada cada tarjeta.
const CARD_DRAG = 0.5;     // fracción del ancho que hay que arrastrar para recorrer una tarjeta
const COMMIT = 0.12;       // con este avance (en tarjetas) ya se pasa a la siguiente
const REACH = 0.45;        // pantallas antes y después del tramo fijo donde el control sigue activo
const EXIT = 0.7;          // pantallas que baja o sube al deslizar más allá de la última o la primera

export function startCardSwipe(area, startX) {
  const stops = area.scrollStops?.();
  if (!stops || stops.length < 2) return null;
  const count = stops.length, first = stops[0], last = stops[count - 1], view = window.innerHeight;
  if (window.scrollY < first - view * REACH || window.scrollY > last + view * REACH) return null;

  const indexAt = (y) => {
    let i = 0;
    while (i < count - 2 && y > stops[i + 1]) i++;
    return i + (y - stops[i]) / Math.max(1, stops[i + 1] - stops[i]);
  };
  const positionAt = (index) => {
    const i = Math.max(0, Math.min(count - 2, Math.floor(index)));
    return stops[i] + (index - i) * (stops[i + 1] - stops[i]);
  };
  const origin = Math.max(-0.5, Math.min(count - 0.5, indexAt(window.scrollY)));
  let index = origin;

  return {
    move(x) {
      const moved = (startX - x) / (area.clientWidth * CARD_DRAG);
      index = origin + Math.max(-1, Math.min(1, moved));        // un gesto, una tarjeta como máximo
      window.scrollTo({ top: positionAt(index), behavior: 'instant' });
    },
    // posición a la que hay que llegar al soltar
    release() {
      const moved = index - origin;
      let card = Math.round(index);
      if (moved > COMMIT) card = Math.floor(origin + 0.25) + 1;
      else if (moved < -COMMIT) card = Math.ceil(origin - 0.25) - 1;
      if (card < 0) return first - view * EXIT;
      if (card > count - 1) return last + view * EXIT;
      return stops[card];
    },
  };
}
