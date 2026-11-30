// Mapa de una carrera (en vivo, revisión y detalle): ruta real, tramos estimados y ruta planeada.
import { esc } from '../../core/dom.js';

export async function mountMap(el, segments, { center = null, locate = null, zoomControl = false, interactive = true, ghost = null } = {}) {
  if (!el) return { map: null, recenter() {} };
  el.innerHTML = '<div class="run-map__loading">Cargando mapa…</div>';
  try {
    const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]);
    if (!el.isConnected) return { map: null, recenter() {} };
    el.innerHTML = '';
    const first = segments.flat().find((p) => Number.isFinite(+p.lat) && Number.isFinite(+p.lon));
    const startAt = center || (first ? [+first.lat, +first.lon] : [-19.0196, -65.2619]);
    const map = L.map(el, interactive ? { zoomControl: false, attributionControl: true, scrollWheelZoom: true } : { zoomControl: false, attributionControl: false, dragging: false, touchZoom: false, scrollWheelZoom: false, doubleClickZoom: false, boxZoom: false, keyboard: false, tap: false }).setView(startAt, first || center ? 16 : 13);
    map.attributionControl?.setPrefix(false);
    let baseLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>' }).addTo(map);
    const setBase = (l) => { map.removeLayer(baseLayer); baseLayer = L.tileLayer(l.url, { maxZoom: l.max, attribution: l.attr, subdomains: 'abc', className: l.cls || '' }).addTo(map); baseLayer.bringToBack(); };
    if (zoomControl) L.control.zoom({ position: 'topright' }).addTo(map);
    map.on('tileerror', () => { const msg = el.parentElement?.querySelector('.run-map__error'); if (msg) msg.hidden = false; });

    const ink = () => getComputedStyle(document.body).getPropertyValue('--ink').trim() || '#151515';
    const dot = (at, radius, fillColor, label, layer) => L.circleMarker(at, { radius, color: '#fff', weight: radius > 5 ? 3 : 2, fillColor, fillOpacity: 1 }).bindTooltip(label).addTo(layer);
    const routeLayer = L.featureGroup().addTo(map);
    const ghostLayer = L.featureGroup().addTo(map);
    const setGhost = (pts) => {
      ghostLayer.clearLayers();
      if (!pts || pts.length < 2) return;
      L.polyline(pts, { color: '#fff', weight: 9, opacity: .5 }).addTo(ghostLayer);
      L.polyline(pts, { color: ink(), weight: 5, opacity: .4, dashArray: '10 10', lineCap: 'round' }).addTo(ghostLayer);
      dot(pts[0], 6, '#24553a', 'Inicio de la ruta', ghostLayer);
      dot(pts.at(-1), 6, '#171717', 'Destino', ghostLayer);
      if (!segments.flat().length) map.fitBounds(ghostLayer.getBounds(), { padding: [36, 36], maxZoom: 16 });
    };
    setGhost(ghost);

    const drawSegments = (allSegments) => {
      routeLayer.clearLayers();
      const valid = allSegments.filter((s) => s.length).map((s) => ({ est: !!s[0]?.est, pts: s.map((p) => [+p.lat, +p.lon]).filter((p) => p.every(Number.isFinite)) })).filter((s) => s.pts.length);
      for (const { pts, est } of valid) if (pts.length > 1) L.polyline(pts, est ? { color: ink(), weight: 4, opacity: .6, dashArray: '2 10', lineCap: 'round' } : { color: ink(), weight: 5, opacity: .9, lineCap: 'round' }).addTo(routeLayer);
      valid.filter((s) => s.est).forEach(({ pts }, i) => {
        dot(pts[0], 5, '#8a8a85', `Estimado ${i + 1}: desde aquí`, routeLayer);
        dot(pts.at(-1), 5, '#8a8a85', `Estimado ${i + 1}: hasta aquí`, routeLayer);
      });
      const real = valid.filter((s) => !s.est);
      if (real.length) {
        dot(real[0].pts[0], 7, '#24553a', 'Inicio', routeLayer);
        const last = real.at(-1).pts;
        if (last.length > 1) dot(last.at(-1), 7, '#171717', 'Última posición', routeLayer);
      }
    };
    drawSegments(segments);

    const routePoints = segments.flat();
    if (!center && routePoints.length > 1) map.fitBounds(L.latLngBounds(routePoints.map((p) => [p.lat, p.lon])), { padding: [36, 36], maxZoom: 16 });
    if (locate) {
      navigator.geolocation?.getCurrentPosition((p) => { if (!map.getContainer().isConnected) return; const position = [p.coords.latitude, p.coords.longitude]; const marker = dot(position, 8, '#24553a', 'Tu ubicación', map); if (!routePoints.length) map.setView(position, 16); marker.bringToFront(); }, () => {}, { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 });
    }
    requestAnimationFrame(() => map.invalidateSize());
    return {
      map, L, setBase, setGhost, update: drawSegments,
      recenter: () => { const latest = routeLayer.getBounds(); if (latest.isValid()) map.fitBounds(latest, { padding: [36, 36], maxZoom: 16 }); else { const point = segments.flat().at(-1); if (point) map.setView([point.lat, point.lon], 16); else if (center) map.setView(center, 16); } },
    };
  } catch (error) {
    el.innerHTML = `<div class="run-map__fallback"><b>No se pudo cargar el mapa</b><span>El GPS y la actividad siguen disponibles. Revisa tu conexión.</span><small>${esc(error.message)}</small></div>`;
    return { map: null, recenter() {} };
  }
}
