// Tira de puntos: los nueve departamentos sobre una misma escala, con Bolivia
// como línea de referencia. Se usa en «Por departamento», en las tarjetas de
// «Indicadores en breve» y en la portada.
const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// puntos: [{ nombre, x (0 a 1), texto, resaltado, color }]; referencia: x de Bolivia (0 a 1).
// margen: [x0, x1] del punto resaltado, para mostrar el margen de error de una encuesta.
export function tira({ puntos, referencia, etiqueta, tramo = false, margen = null }) {
  const W = 320, H = 28, L = 8, x = v => L + Math.max(0, Math.min(1, v)) * (W - 2 * L);
  const fuerte = puntos.filter(p => p.resaltado), resto = puntos.filter(p => !p.resaltado);
  const xb = x(referencia);
  return `<svg class="tira" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(etiqueta)}" preserveAspectRatio="none">
    <line class="eje" x1="0" x2="${W}" y1="14" y2="14"></line>
    ${tramo && fuerte[0] ? `<line class="tramo" x1="${xb.toFixed(1)}" x2="${x(fuerte[0].x).toFixed(1)}" y1="14" y2="14" style="stroke:${fuerte[0].color}"></line>` : ""}
    ${margen && fuerte[0] ? `<line class="margen" x1="${x(margen[0]).toFixed(1)}" x2="${x(margen[1]).toFixed(1)}" y1="14" y2="14" style="stroke:${fuerte[0].color}"></line>` : ""}
    <line class="ref" x1="${xb.toFixed(1)}" x2="${xb.toFixed(1)}" y1="3" y2="25"></line>
  </svg><span class="tira-puntos" aria-hidden="true">${[...resto, ...fuerte].map(p =>
    `<i class="${p.resaltado ? "fuerte" : ""}" style="left:${(x(p.x) / W * 100).toFixed(2)}%;${p.resaltado ? `background:${p.color}` : ""}" data-texto="${esc(p.nombre)}: ${esc(p.texto)}"></i>`).join("")}</span>`;
}

// Un solo globo para todas las tiras de un contenedor.
export function globoTiras(contenedor) {
  let globo = contenedor.querySelector(":scope > .tira-globo");
  if (!globo) {
    globo = document.createElement("div");
    globo.className = "tira-globo";
    globo.hidden = true;
    contenedor.append(globo);
  }
  const ver = e => {
    const p = e.target.closest?.("[data-texto]");
    if (!p) { globo.hidden = true; return; }
    globo.textContent = p.dataset.texto;
    globo.hidden = false;
    const r = p.getBoundingClientRect(), c = contenedor.getBoundingClientRect();
    globo.style.left = `${Math.max(0, Math.min(c.width - globo.offsetWidth, r.left - c.left + r.width / 2 - globo.offsetWidth / 2))}px`;
    globo.style.top = `${r.top - c.top - globo.offsetHeight - 6}px`;
  };
  contenedor.addEventListener("pointerover", ver);
  contenedor.addEventListener("pointerdown", ver);
  contenedor.addEventListener("pointerleave", () => { globo.hidden = true; });
}
