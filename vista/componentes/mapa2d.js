// Mapa plano de Bolivia en SVG, por municipio o departamento. Es el mapa por
// defecto: pesa poco, no tapa territorios y se puede leer de un vistazo. El 3D
// (mapa3d.js) se carga solo si la persona lo pide. Los dos tienen la misma
// interfaz: pintar, seleccionar y zoom.
import { colorEscala } from "./escala_mapa.js?v=20261222a";
import { poligonos } from "./topo.js?v=20261222a";

const NS = "http://www.w3.org/2000/svg";
const LAT0 = -16.7, COS = Math.cos(LAT0 * Math.PI / 180), K = 60;
const proyectar = ([lon, lat]) => [(lon + 69.7) * COS * K, (-9.6 - lat) * K];
const quieto = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Dónde va el nombre de cada departamento (longitud, latitud), a mano para que
// ninguno se encime ni se salga de su territorio.
const LUGAR = {
  1: [-64.2, -20.0], 2: [-68.05, -15.2], 3: [-65.75, -17.15], 4: [-67.75, -18.75], 5: [-66.9, -20.85],
  6: [-63.75, -21.65], 7: [-61.3, -17.4], 8: [-65.2, -14.0], 9: [-67.3, -11.2],
};

function trazo(partes) {
  return partes.map(p => p.map(a => "M" + a.map(c => proyectar(c).map(n => n.toFixed(1)).join(" ")).join("L") + "Z").join("")).join("");
}

export function crearMapa2D(contenedor, { topoMunicipios, topoDepartamentos, nombres, alSeleccionar, alPasar, etiquetas = true, conZoom = true }) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "mapa2d");
  svg.setAttribute("role", "img");
  const capaDe = (lista, clase) => {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", clase);
    const trazos = new Map();
    lista.forEach(({ codigo, partes }) => {
      const path = document.createElementNS(NS, "path");
      path.setAttribute("d", trazo(partes));
      path.dataset.codigo = codigo;
      g.append(path);
      trazos.set(codigo, path);
    });
    svg.append(g);
    return { g, trazos };
  };
  const deps = poligonos(topoDepartamentos, "departamento");
  const capas = { departamento: capaDe(deps, "terr") };
  if (topoMunicipios) capas.municipio = capaDe(poligonos(topoMunicipios, "codigo"), "terr");
  const limites = document.createElementNS(NS, "path");
  limites.setAttribute("class", "limites");
  limites.setAttribute("d", deps.map(d => trazo(d.partes)).join(""));
  const marco = document.createElementNS(NS, "path");
  marco.setAttribute("class", "elegido");
  const rotulos = document.createElementNS(NS, "g");
  rotulos.setAttribute("class", "rotulos");
  rotulos.setAttribute("aria-hidden", "true");
  svg.append(limites, marco, rotulos);
  contenedor.append(svg);

  // Encuadre: todo el país con un pequeño margen.
  const caja0 = capas.departamento.g.getBBox?.() ?? { x: 0, y: 0, width: 690, height: 800 };
  const M = 8, base = { x: caja0.x - M, y: caja0.y - M, w: caja0.width + 2 * M, h: caja0.height + 2 * M };
  let vista = { ...base }, cuadro = 0;
  function encuadrar(v) {
    vista = v;
    svg.setAttribute("viewBox", [v.x, v.y, v.w, v.h].map(n => n.toFixed(2)).join(" "));
    const acercado = v.w < base.w * 0.98;
    svg.classList.toggle("acercado", acercado);
    medir();
  }
  // Unidades del dibujo por píxel: así los rótulos miden lo mismo en el celular y en la computadora.
  function medir() {
    const r = svg.getBoundingClientRect();
    if (r.width) svg.style.setProperty("--px", `${Math.max(vista.w / r.width, vista.h / r.height).toFixed(4)}px`);
  }
  new ResizeObserver(medir).observe(svg);
  encuadrar({ ...base });
  function animar(destino) {
    cancelAnimationFrame(cuadro);
    if (quieto()) { encuadrar(destino); return; }
    const desde = { ...vista }, t0 = performance.now();
    const paso = ahora => {
      const t = Math.min(1, (ahora - t0) / 320), e = 1 - (1 - t) ** 3;
      encuadrar(Object.fromEntries(["x", "y", "w", "h"].map(k => [k, desde[k] + (destino[k] - desde[k]) * e])));
      if (t < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
  }
  const acotar = v => {
    const w = Math.max(base.w / 9, Math.min(base.w, v.w)), h = w * base.h / base.w;
    return {
      w, h,
      x: Math.max(base.x, Math.min(base.x + base.w - w, v.x)),
      y: Math.max(base.y, Math.min(base.y + base.h - h, v.y)),
    };
  };
  const acercar = (factor, cx = vista.x + vista.w / 2, cy = vista.y + vista.h / 2) => acotar({
    w: vista.w * factor, h: vista.h * factor,
    x: cx - (cx - vista.x) * factor, y: cy - (cy - vista.y) * factor,
  });

  let nivel = "departamento", seleccion = null, ultimo = null;
  function pintar(datos) {
    ultimo = datos;
    const { valores, referencia, polaridad, texto } = datos;
    nivel = capas[datos.nivel] ? datos.nivel : "departamento";
    Object.entries(capas).forEach(([n, c]) => { c.g.style.display = n === nivel ? "" : "none"; });
    svg.classList.toggle("por-municipio", nivel === "municipio");
    const numeros = Object.values(valores).filter(v => v != null).sort((a, b) => a - b);
    // Igual que en 3D: con muchos territorios la escala va del percentil 2 al 98.
    const recorte = numeros.length >= 30 ? Math.floor(numeros.length * 0.02) : 0;
    const minimo = numeros[recorte] ?? 0, maximo = numeros[numeros.length - 1 - recorte] ?? 0;
    capas[nivel].trazos.forEach((path, codigo) => {
      path.style.fill = colorEscala(valores[codigo], referencia, polaridad, minimo, maximo);
    });
    rotulos.replaceChildren();
    if (etiquetas && nivel === "departamento") {
      Object.entries(LUGAR).forEach(([codigo, lugar]) => {
        const [x, y] = proyectar(lugar);
        const t = document.createElementNS(NS, "text");
        t.setAttribute("x", x.toFixed(1)); t.setAttribute("y", y.toFixed(1));
        const v = valores[codigo];
        t.innerHTML = `<tspan x="${x.toFixed(1)}">${nombres?.[codigo] ?? ""}</tspan><tspan class="v" x="${x.toFixed(1)}" dy="1.15em">${v == null ? "sin dato" : texto ? texto(v) : v}</tspan>`;
        rotulos.append(t);
      });
    }
    if (seleccion && !capas[nivel].trazos.has(seleccion)) seleccion = null;
    marcar();
    return { minimo, maximo };
  }
  function marcar() {
    const path = seleccion ? capas[nivel].trazos.get(seleccion) : null;
    marco.setAttribute("d", path?.getAttribute("d") ?? "");
  }
  function seleccionar(codigo, { acercar: ir = false } = {}) {
    seleccion = codigo;
    marcar();
    const path = codigo ? capas[nivel].trazos.get(codigo) : null;
    if (!ir || !path || nivel !== "municipio") return;
    const b = path.getBBox(), w = Math.max(b.width * 3.2, b.height * 3.2 * base.w / base.h, base.w / 4.5);
    animar(acotar({ w, h: 0, x: b.x + b.width / 2 - w / 2, y: b.y + b.height / 2 - w * base.h / base.w / 2 }));
  }

  // Interacción: pasar, tocar, arrastrar (solo si está acercado) y pellizcar.
  const codigoEn = e => e.target.closest?.("path[data-codigo]")?.dataset.codigo ?? null;
  const aSvg = (x, y) => {
    const r = svg.getBoundingClientRect(), esc = Math.max(vista.w / r.width, vista.h / r.height);
    return [vista.x + vista.w / 2 + (x - r.left - r.width / 2) * esc, vista.y + vista.h / 2 + (y - r.top - r.height / 2) * esc, esc];
  };
  const dedos = new Map();
  let recorrido = 0, distancia = 0;
  svg.addEventListener("pointerdown", e => {
    dedos.set(e.pointerId, [e.clientX, e.clientY]);
    recorrido = 0;
    if (dedos.size === 2) { const [a, b] = [...dedos.values()]; distancia = Math.hypot(a[0] - b[0], a[1] - b[1]); }
  });
  svg.addEventListener("pointermove", e => {
    if (e.pointerType === "mouse" && !dedos.size) alPasar?.(codigoEn(e), e);
    if (!dedos.has(e.pointerId) || !conZoom) return;
    const antes = dedos.get(e.pointerId), ahora = [e.clientX, e.clientY];
    dedos.set(e.pointerId, ahora);
    recorrido += Math.hypot(ahora[0] - antes[0], ahora[1] - antes[1]);
    if (dedos.size === 2) {
      const [a, b] = [...dedos.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const [cx, cy] = aSvg((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
      if (distancia > 0 && d > 0) encuadrar(acercar(distancia / d, cx, cy));
      distancia = d;
    } else if (svg.classList.contains("acercado") && recorrido > 6) {
      svg.setPointerCapture?.(e.pointerId);
      const esc = aSvg(0, 0)[2];
      encuadrar(acotar({ ...vista, x: vista.x - (ahora[0] - antes[0]) * esc, y: vista.y - (ahora[1] - antes[1]) * esc }));
      alPasar?.(null);
    }
  });
  const soltar = e => { dedos.delete(e.pointerId); distancia = 0; };
  svg.addEventListener("pointerup", soltar);
  svg.addEventListener("pointercancel", soltar);
  svg.addEventListener("pointerleave", () => { alPasar?.(null); });
  svg.addEventListener("click", e => {
    if (recorrido > 6) return;
    const codigo = codigoEn(e);
    if (codigo) { seleccionar(codigo); alSeleccionar?.(codigo); }
  });

  return {
    svg,
    pintar,
    seleccionar,
    repintar: () => (ultimo ? pintar(ultimo) : null),
    describir: texto => svg.setAttribute("aria-label", texto),
    zoom: factor => animar(acercar(factor)),
    vistaInicial: () => animar({ ...base }),
  };
}
