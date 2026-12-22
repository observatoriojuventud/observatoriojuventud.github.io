import { colorEscala } from "./componentes/escala_mapa.js?v=20261222b";
import { crearMapa2D } from "./componentes/mapa2d.js?v=20261222b";
import { tira, globoTiras } from "./componentes/tira.js?v=20261222b";
const DESTACADOS = [
  "i078_pobreza_ingreso",
  "i038_no_estudian_ni_trabajan",
  "i062_acuerdo_laboral_verbal",
  "i016_secundaria_concluida_jovenes",
  "i092_inseguridad_alimentaria",
  "i110_malestar_emocional_frecuente",
  "i128_embarazo_adolescencia",
  "i135_discriminacion_ultimo_anio",
  "i033_internet_hogar",
];
const CLAVES = DESTACADOS.slice(0, 4);
const FICHA_MUNICIPIO = [
  "i016_secundaria_concluida_jovenes",
  "i038_no_estudian_ni_trabajan",
  "i042_desempleo_juvenil",
  "i033_internet_hogar",
  "i087_acceso_agua_red",
  "i095_cobertura_seguro_salud",
];
const FICHA_DEPARTAMENTO = [
  "i078_pobreza_ingreso",
  "i038_no_estudian_ni_trabajan",
  "i062_acuerdo_laboral_verbal",
  "i092_inseguridad_alimentaria",
  "i110_malestar_emocional_frecuente",
  "i135_discriminacion_ultimo_anio",
];
const MIN_JOVENES_RANKING = 2000;

const $ = selector => document.querySelector(selector);
const fmt = (v, d = 1) => v == null ? "—" : v.toLocaleString("es-BO", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v, ind) => v == null ? "—" : `${fmt(v)}${ind?.u ?? "%"}`;
const frase = (ind, v) => ind.frase.replace("{n}", Math.round(v));
const esc = texto => String(texto).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const [datos, topoMun, topoDep] = await Promise.all([
  fetch("datos/resumen.json").then(r => r.json()),
  fetch("datos/municipios_mini.topo.json").then(r => r.json()),
  fetch("datos/departamentos.json").then(r => r.json()),
]);
const porSlug = new Map(datos.indicadores.map(i => [i.slug, i]));
const DEP = datos.departamentos;
const MUN = datos.municipios;
const nombreTema = Object.fromEntries(datos.temas.map(t => [t.id, t.nombre]));

function textoCambio(ind) {
  const c = ind.cambio;
  if (!c) return "";
  if (!c.significativo) return `Sin cambio claro desde ${c.desde}.`;
  const verbo = c.diferencia > 0 ? "Subió" : "Bajó";
  return `${verbo} ${fmt(Math.abs(c.diferencia))} puntos desde ${c.desde}.`;
}

function claseCambio(ind) {
  const c = ind.cambio;
  if (!c?.significativo || !ind.polaridad) return "";
  return c.diferencia * ind.polaridad < 0 ? "sube" : "baja";
}

// ---------- Cifras clave ----------
$("#claves")?.replaceChildren(...CLAVES.map(slug => porSlug.get(slug)).filter(Boolean).map(ind => {
  const div = document.createElement("div");
  div.className = "clave";
  div.innerHTML = `<div class="num ${ind.polaridad < 0 ? "peor" : ""}">${pct(ind.bolivia, ind)}</div>
    <div class="txt">${esc(frase(ind, ind.bolivia))}</div>
    <div class="ten ${claseCambio(ind)}">${esc(textoCambio(ind) || `${ind.fuente}`)}</div>`;
  return div;
}));

// ---------- Mapa ----------
const sel = $("#ind-sel");
const temasOrden = datos.temas.map(t => t.id);
temasOrden.forEach(tema => {
  const grupo = document.createElement("optgroup");
  grupo.label = nombreTema[tema];
  // Las series que solo existen para Bolivia no tienen mapa.
  datos.indicadores.filter(i => i.temas[0] === tema && !i.nacional).forEach(i => grupo.append(new Option(i.nombre, i.slug)));
  if (grupo.children.length) sel.append(grupo);
});

const estado = { slug: "i038_no_estudian_ni_trabajan", nivel: "municipio", seleccion: null, vista: "plano" };
// El enlace recuerda lo elegido: datos.html?ind=…&nivel=departamento&t=4&vista=3d
const pedido = new URLSearchParams(location.search);
{
  const ind = [...porSlug.values()].find(i => !i.nacional && (i.slug === pedido.get("ind") || i.slug.split("_")[0] === pedido.get("ind")));
  if (ind) { estado.slug = ind.slug; estado.nivel = ind.mun ? "municipio" : "departamento"; }
  if (["municipio", "departamento"].includes(pedido.get("nivel"))) estado.nivel = pedido.get("nivel");
  const t = pedido.get("t");
  if (t && (estado.nivel === "municipio" ? MUN[t] : DEP[t])) estado.seleccion = t;
  if (pedido.get("vista") === "3d") estado.vista = "3d";
}
function guardarEnlace() {
  const q = new URLSearchParams({ ind: estado.slug.split("_")[0], nivel: estado.nivel });
  if (estado.seleccion) q.set("t", estado.seleccion);
  if (estado.vista === "3d") q.set("vista", "3d");
  history.replaceState(null, "", `?${q}${location.hash}`);
}
let mapa = null;
const tip = $("#tip");

function valoresActuales(ind, nivel) {
  if (nivel === "municipio") return ind.mun ?? {};
  return Object.fromEntries(Object.entries(ind.dep).map(([c, d]) => [c, d.ok ? d.v : null]));
}

function nombreTerritorio(codigo, nivel) {
  if (nivel === "departamento") return DEP[codigo];
  const m = MUN[codigo];
  return m ? `${m[0]} (${DEP[m[1]]})` : codigo;
}

function peores(ind, nivel, cuantos = 5) {
  const valores = Object.entries(valoresActuales(ind, nivel)).filter(([c, v]) => v != null
    && (nivel === "departamento" || (MUN[c]?.[2] ?? 0) >= MIN_JOVENES_RANKING));
  const signo = ind.polaridad === 1 ? 1 : -1;
  return valores.sort((a, b) => signo * (a[1] - b[1])).slice(0, cuantos);
}

// ---------- Leyenda: histograma con los colores del mapa ----------
// Los colores salen de la misma escala que el mapa (componentes/escala_mapa.js).
const color3 = (v, ind, minimo, maximo) => colorEscala(v, ind.bolivia, ind.polaridad, minimo, maximo);
const TRIANGULO = '<svg class="tri-elegido" viewBox="0 0 10 9" aria-hidden="true"><path d="M5 0 10 9H0z"></path></svg>';

// Resumen en palabras para lectores de pantalla: la mitad central y la posición de Bolivia.
function resumenReparto(lista, ind, corto, nombres) {
  const orden = lista.map(([, v]) => v).sort((a, b) => a - b);
  if (!orden.length) return `Sin datos de ${nombres} para este indicador.`;
  const q = p => orden[Math.min(orden.length - 1, Math.floor(p * orden.length))];
  return `${orden.length} ${nombres}. La mitad tiene valores entre ${corto(q(0.25))} y ${corto(q(0.75))}; `
    + `el más bajo, ${corto(orden[0])}, y el más alto, ${corto(orden.at(-1))}. Bolivia: ${corto(ind.bolivia)}.`;
}

let ultimaLeyenda = null;
function pintarLeyenda(ind, valores, minimo, maximo, corto) {
  ultimaLeyenda = [ind, valores, minimo, maximo, corto];
  // Arriba, una franja para el rótulo de Bolivia; debajo, las barras sobre la línea de base.
  // Con puntos (departamentos) se deja margen para que el primero y el último no se corten.
  const W = 272, H = 70, TECHO = 18, BASE = 58, IZQ = estado.nivel === "municipio" ? 4 : 9, DER = W - IZQ;
  const lista = Object.entries(valores).filter(([, v]) => v != null);
  const x = v => IZQ + Math.max(0, Math.min(1, maximo > minimo ? (v - minimo) / (maximo - minimo) : 0.5)) * (DER - IZQ);
  const color = v => color3(v, ind, minimo, maximo);
  const elegido = estado.seleccion != null ? valores[estado.seleccion] : null;
  const nombres = estado.nivel === "municipio" ? "municipios" : "departamentos";
  let marcas = "", zonas = "";
  if (estado.nivel === "municipio") {
    // Histograma: cada barra junta municipios con valores parecidos.
    const N = 24, ancho = (maximo - minimo) / N || 1;
    const cuentas = Array(N).fill(0);
    lista.forEach(([, v]) => { cuentas[Math.max(0, Math.min(N - 1, Math.floor((v - minimo) / ancho)))] += 1; });
    const tope = Math.max(...cuentas, 1);
    const paso = (DER - IZQ) / N;
    const binElegido = elegido != null ? Math.max(0, Math.min(N - 1, Math.floor((elegido - minimo) / ancho))) : -1;
    cuentas.forEach((n, i) => {
      const desde = minimo + i * ancho, hasta = desde + ancho;
      const bx = IZQ + i * paso + 1, bw = paso - 2; // 2 px de separación entre barras
      // Zona de toque de toda la columna, más grande que la barra.
      zonas += `<rect class="zona" x="${(IZQ + i * paso).toFixed(1)}" y="0" width="${paso.toFixed(1)}" height="${H}" fill="transparent"
        data-texto="${n} ${n === 1 ? "municipio" : "municipios"} entre ${esc(corto(desde))} y ${esc(corto(hasta))}"></rect>`;
      if (!n) return;
      const h = Math.max(2, (n / tope) * (BASE - TECHO));
      const r = Math.min(2, bw / 2, h);
      const y0 = BASE - h;
      // Extremo de datos redondeado arriba; la base queda recta sobre la línea.
      marcas += `<path d="M${bx.toFixed(1)} ${BASE}V${(y0 + r).toFixed(1)}q0 -${r} ${r} -${r}h${(bw - 2 * r).toFixed(1)}q${r} 0 ${r} ${r}V${BASE}z"
        fill="${color(desde + ancho / 2)}" ${i === binElegido ? 'stroke="var(--ink)" stroke-width="1.5"' : ""}></path>`;
    });
  } else {
    // Pocos territorios: un punto por departamento, que se puede tocar o elegir con el teclado.
    marcas = lista.sort((a, b) => a[1] - b[1]).map(([codigo, v], i) => {
      const sel = codigo === estado.seleccion;
      return `<circle class="punto-dep" data-codigo="${codigo}" tabindex="0" role="button"
        aria-label="${esc(DEP[codigo])}: ${esc(corto(v))}. Ver su ficha" data-texto="${esc(DEP[codigo])}: ${esc(corto(v))}"
        cx="${x(v).toFixed(1)}" cy="${(BASE - 10 - (i % 3) * 12).toFixed(1)}" r="6"
        fill="${color(v)}" stroke="${sel ? "var(--ink)" : "var(--background)"}" stroke-width="2"></circle>`;
    }).join("");
  }
  // Línea de referencia de Bolivia: 1,5 px, punteada, en color de texto secundario, con su nombre y valor.
  const xb = x(ind.bolivia);
  const derecha = xb > W * 0.62;
  const referencia = `<line x1="${xb.toFixed(1)}" x2="${xb.toFixed(1)}" y1="${TECHO - 6}" y2="${BASE}" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 3"></line>
    <text x="${(xb + (derecha ? -5 : 5)).toFixed(1)}" y="${TECHO - 7}" text-anchor="${derecha ? "end" : "start"}" font-size="11" fill="var(--ink)">Bolivia ${esc(corto(ind.bolivia))}</text>`;
  const marcaElegido = elegido != null
    ? `<path d="M${x(elegido).toFixed(1)} ${BASE + 2} l-5 8 h10 z" fill="var(--ink)"></path>` : "";
  const nombreElegido = estado.seleccion != null
    ? (estado.nivel === "municipio" ? MUN[estado.seleccion]?.[0] : DEP[estado.seleccion]) : null;
  $("#leyenda").innerHTML = `
    <svg class="histo" viewBox="0 0 ${W} ${H}" role="img" aria-label="Cómo se reparten los ${nombres}. ${esc(resumenReparto(lista, ind, corto, nombres))}">
      <line x1="${IZQ}" x2="${DER}" y1="${BASE + 0.5}" y2="${BASE + 0.5}" stroke="var(--line)"></line>
      ${marcas}${referencia}${marcaElegido}${zonas}
    </svg>
    <div class="leyenda-tip" hidden></div>
    <div class="extremos"><span>${lista.some(([, v]) => v < minimo) ? "≤ " : ""}${corto(minimo)}</span><span>${lista.some(([, v]) => v > maximo) ? "≥ " : ""}${corto(maximo)}</span></div>
    <p class="leyenda-nota${nombreElegido && elegido != null ? "" : " explica"}">${nombreElegido && elegido != null
      ? `${TRIANGULO} ${esc(nombreElegido)}: ${corto(elegido)}`
      : estado.nivel === "municipio" ? "Cada barra junta municipios con valores parecidos: más alta, más municipios. El color compara con Bolivia."
      : "Cada punto es un departamento. Tócalo para ver su ficha."}</p>`;
  const caja = $("#leyenda"), tip = caja.querySelector(".leyenda-tip"), svg = caja.querySelector("svg");
  const mostrarTip = (texto, elemento) => {
    const r = elemento.getBoundingClientRect(), c = caja.getBoundingClientRect();
    tip.textContent = texto;
    tip.hidden = false;
    const izquierda = r.left - c.left + r.width / 2 - tip.offsetWidth / 2;
    tip.style.left = `${Math.max(0, Math.min(c.width - tip.offsetWidth, izquierda))}px`;
  };
  svg.querySelectorAll("[data-texto]").forEach(el => {
    el.addEventListener("pointerenter", () => mostrarTip(el.dataset.texto, el));
    el.addEventListener("focus", () => mostrarTip(el.dataset.texto, el));
    el.addEventListener("blur", () => { tip.hidden = true; });
  });
  svg.addEventListener("pointerleave", () => { tip.hidden = true; });
  caja.querySelectorAll(".punto-dep").forEach(p => {
    p.addEventListener("click", () => elegir(p.dataset.codigo));
    p.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(p.dataset.codigo); } });
  });
}

// El título del mapa habla de Bolivia o, si hay un lugar elegido, de ese lugar.
const BAJADA = $("#mapa-bajada").textContent;
function pintarFrase(ind) {
  const codigo = estado.seleccion, v = codigo ? valoresActuales(ind, estado.nivel)[codigo] : null;
  const f = v == null ? frase(ind, ind.bolivia) : frase(ind, v);
  const nombre = v == null ? "" : (estado.nivel === "municipio" ? MUN[codigo]?.[0] : DEP[codigo]);
  $("#mapa-frase").textContent = v == null ? f : `En ${nombre}, ${f.charAt(0).toLowerCase()}${f.slice(1)}`;
  $("#mapa-bajada").textContent = v == null ? BAJADA : `${pct(v, ind)} frente a ${pct(ind.bolivia, ind)} en Bolivia. Más abajo está la ficha completa de ${nombre}.`;
}

function actualizarMapa() {
  const ind = porSlug.get(estado.slug);
  if (!ind.mun && estado.nivel === "municipio") estado.nivel = "departamento";
  $("#n-mun").disabled = !ind.mun;
  $("#n-mun").setAttribute("aria-pressed", String(estado.nivel === "municipio"));
  $("#n-dep").setAttribute("aria-pressed", String(estado.nivel === "departamento"));
  $("#nota-nivel").textContent = (ind.mun
    ? `${ind.fuente}.`
    : `${ind.fuente}. Las encuestas solo permiten comparar departamentos.`)
    + (ind.registro ? " Registro de atenciones en salud: el municipio es el del establecimiento; no mide cuántos adolescentes viven la situación." : "")
    + (ind.u && ind.u !== "%" ? " Valores por cada 10.000 adolescentes de 15 a 19 años." : "");
  const valores = valoresActuales(ind, estado.nivel);
  const corto = v => ind.u && ind.u !== "%" ? fmt(v) : pct(v, ind);
  const rango = mapa?.pintar({ valores, referencia: ind.bolivia, polaridad: ind.polaridad, nivel: estado.nivel, texto: corto });
  if (estado.seleccion) mapa?.seleccionar(estado.seleccion);
  const numeros = Object.values(valores).filter(v => v != null);
  // Igual que el mapa: del percentil 2 al 98 cuando hay muchos territorios.
  const orden = [...numeros].sort((a, b) => a - b), corte = orden.length >= 30 ? Math.floor(orden.length * 0.02) : 0;
  const minimo = rango?.minimo ?? orden[corte], maximo = rango?.maximo ?? orden[orden.length - 1 - corte];
  pintarLeyenda(ind, valores, minimo, maximo, corto);
  planos?.describir(`Mapa de Bolivia: ${ind.nombre}. ${resumenReparto(Object.entries(valores).filter(([, v]) => v != null), ind, corto, estado.nivel === "municipio" ? "municipios" : "departamentos")}`);
  pintarFrase(ind);
  guardarEnlace();
  const titulo = ind.polaridad ? "Situación más difícil" : "Valores más altos";
  $("#rank-t").textContent = `${titulo}${estado.nivel === "municipio" ? " (municipios con 2.000 jóvenes o más)" : ""}`;
  $("#rank").replaceChildren(...peores(ind, estado.nivel).map(([codigo, v]) => {
    const li = document.createElement("li");
    li.innerHTML = `<button type="button">${esc(nombreTerritorio(codigo, estado.nivel))} <span class="v">${pct(v, ind)}</span></button>`;
    li.querySelector("button").addEventListener("click", () => elegir(codigo));
    return li;
  }));
  if (estado.seleccion) mostrarFicha(estado.seleccion);
}

function filaOtro(slug, codigo, nivel) {
  const ind = porSlug.get(slug);
  if (!ind) return "";
  const v = nivel === "municipio" ? ind.mun?.[codigo] : (ind.dep[codigo]?.ok ? ind.dep[codigo].v : null);
  if (v == null) return "";
  return `<div class="otro"><b>${pct(v, ind)}</b>${esc(ind.nombre)} <span class="v">(Bolivia ${pct(ind.bolivia, ind)})</span></div>`;
}

function mostrarFicha(codigo) {
  const ind = porSlug.get(estado.slug);
  const nivel = estado.nivel;
  const v = valoresActuales(ind, nivel)[codigo];
  const ficha = $("#ficha");
  const nombre = nivel === "municipio" ? MUN[codigo]?.[0] : DEP[codigo];
  const sub = nivel === "municipio"
    ? `Municipio de ${DEP[MUN[codigo]?.[1]]} · ${(MUN[codigo]?.[2] ?? 0).toLocaleString("es-BO")} jóvenes`
    : "Departamento";
  let comparacion = "";
  if (v != null) {
    const dif = v - ind.bolivia;
    comparacion = Math.abs(dif) < 0.5 ? "Casi igual que el promedio de Bolivia" :
      `${fmt(Math.abs(dif))} ${ind.u && ind.u !== "%" ? "por 10.000" : "puntos"} ${dif > 0 ? "más" : "menos"} que el promedio de Bolivia (${pct(ind.bolivia, ind)})`;
    if (nivel === "municipio") {
      const dep = ind.dep[MUN[codigo]?.[1]];
      if (dep?.ok) comparacion += ` y ${v > dep.v ? "más alto" : v < dep.v ? "más bajo" : "igual"} que ${DEP[MUN[codigo][1]]} (${pct(dep.v, ind)})`;
    }
    comparacion += ".";
  }
  const otros = (nivel === "municipio" ? FICHA_MUNICIPIO : FICHA_DEPARTAMENTO)
    .filter(s => s !== ind.slug).map(s => filaOtro(s, codigo, nivel)).join("");
  ficha.innerHTML = `<h3>${esc(nombre ?? codigo)}</h3><p class="sub">${esc(sub)}</p>
    ${v == null ? `<p class="frase">Sin dato suficiente para este indicador.</p>` : `
      <div class="grande">${pct(v, ind)}</div>
      <p class="frase">${esc(`En ${nombre}: ${frase(ind, v).charAt(0).toLowerCase()}${frase(ind, v).slice(1)}`)}</p>
      <p class="compara">${esc(comparacion)}</p>`}
    ${otros ? `<p class="eyebrow" style="margin-top:18px">Otros datos de ${esc(nombre)}</p><div class="otros">${otros}</div>` : ""}
    <p class="ficha-acciones"><a class="ficha-boton" href="reporte.html?nivel=${nivel}&codigo=${codigo}">Descargar el reporte de ${esc(nombre ?? codigo)} (PDF)</a></p>`;
  ficha.hidden = false;
}

function elegir(codigo, opciones = {}) {
  estado.seleccion = codigo;
  mapa?.seleccionar(codigo, opciones);
  guardarEnlace();
  pintarFrase(porSlug.get(estado.slug));
  if (ultimaLeyenda) pintarLeyenda(...ultimaLeyenda);
  mostrarFicha(codigo);
}

const alPasar = (codigo, evento) => {
  if (!codigo) { tip.hidden = true; return; }
  const ind = porSlug.get(estado.slug);
  const v = valoresActuales(ind, estado.nivel)[codigo];
  const rect = $("#lienzo").getBoundingClientRect();
  tip.textContent = `${nombreTerritorio(codigo, estado.nivel)}: ${v == null ? "sin dato suficiente" : pct(v, ind)}`;
  tip.hidden = false;
  tip.style.left = `${Math.max(4, Math.min(evento.clientX - rect.left + 12, rect.width - tip.offsetWidth - 4))}px`;
  tip.style.top = `${Math.min(evento.clientY - rect.top + 14, rect.height - 34)}px`;
};
const opcionesMapa = { topoMunicipios: topoMun, topoDepartamentos: topoDep, nombres: DEP, alSeleccionar: codigo => elegir(codigo), alPasar };
const planos = crearMapa2D($("#plano"), opcionesMapa);
mapa = planos;

// El mapa 3D se descarga solo cuando alguien lo pide.
let tresD = null;
async function usarVista(vista) {
  const en3d = vista === "3d";
  if (en3d && !tresD) {
    $("#sin-3d").hidden = false;
    $("#sin-3d").textContent = "Cargando el mapa en 3D…";
    $("#tresd").hidden = false;
    try {
      const { crearMapa3D } = await import(`./componentes/mapa3d.js${new URL(import.meta.url).search}`);
      tresD = crearMapa3D($("#tresd"), opcionesMapa);
      if (!tresD) throw new Error("sin WebGL");
      tresD.girar(false);
      $("#sin-3d").hidden = true;
    } catch (error) {
      console.error(error);
      $("#tresd").hidden = true;
      $("#sin-3d").textContent = "Este equipo no pudo abrir el mapa en 3D. Sigue con el mapa plano: muestra los mismos datos.";
      setTimeout(() => { $("#sin-3d").hidden = true; }, 6000);
      return usarVista("plano");
    }
  }
  estado.vista = vista;
  mapa = en3d ? tresD : planos;
  $("#tresd").hidden = !en3d;
  $("#plano").hidden = en3d;
  $("#v-plano").setAttribute("aria-pressed", String(!en3d));
  $("#v-3d").setAttribute("aria-pressed", String(en3d));
  $("#b-giro").hidden = !en3d;
  $("#lienzo").classList.toggle("en-3d", en3d);
  $("#nota-3d").hidden = !en3d;
  tip.hidden = true;
  actualizarMapa();
}
$("#v-plano").addEventListener("click", () => usarVista("plano"));
$("#v-3d").addEventListener("click", () => usarVista("3d"));

sel.value = estado.slug;
sel.addEventListener("change", () => { estado.slug = sel.value; actualizarMapa(); });
// Flechas para pasar al indicador anterior o siguiente, como en el atlas urbano.
function pasoIndicador(delta) {
  const opciones = [...sel.options];
  const i = opciones.findIndex(o => o.value === sel.value);
  sel.value = opciones[(i + delta + opciones.length) % opciones.length].value;
  estado.slug = sel.value;
  actualizarMapa();
}
$("#ind-ant").addEventListener("click", () => pasoIndicador(-1));
$("#ind-sig").addEventListener("click", () => pasoIndicador(1));

// En pantallas angostas, el selector y la leyenda flotan sobre el mapa.
const angosta = window.matchMedia("(max-width: 820px)");
function ubicarControl() {
  const control = $("#control");
  if (angosta.matches) {
    control.classList.add("flotante");
    $("#lienzo").append(control);
  } else {
    control.classList.remove("flotante");
    $("#panel").prepend(control);
  }
}
angosta.addEventListener("change", ubicarControl);
ubicarControl();
$("#n-mun").addEventListener("click", () => { estado.nivel = "municipio"; estado.seleccion = null; $("#ficha").hidden = true; actualizarMapa(); });
$("#n-dep").addEventListener("click", () => { estado.nivel = "departamento"; estado.seleccion = null; $("#ficha").hidden = true; actualizarMapa(); });
const bGiro = $("#b-giro");
bGiro.addEventListener("click", () => {
  const activo = bGiro.getAttribute("aria-pressed") !== "true";
  bGiro.setAttribute("aria-pressed", String(activo));
  mapa?.girar(activo);
});
$("#b-todo").addEventListener("click", () => mapa?.vistaInicial());
$("#b-mas").addEventListener("click", () => mapa?.zoom(0.65));
$("#b-menos").addEventListener("click", () => mapa?.zoom(1.55));

const lista = $("#lista-mun");
Object.entries(MUN).sort((a, b) => a[1][0].localeCompare(b[1][0], "es"))
  .forEach(([codigo, m]) => lista.append(new Option(`${m[0]} (${DEP[m[1]]})`, `${m[0]} (${DEP[m[1]]})`)));
$("#busca").addEventListener("change", evento => {
  const texto = evento.target.value;
  const encontrado = Object.entries(MUN).find(([, m]) => `${m[0]} (${DEP[m[1]]})` === texto);
  if (!encontrado) return;
  const ind = porSlug.get(estado.slug);
  if (!ind.mun) {
    estado.slug = "i038_no_estudian_ni_trabajan";
    sel.value = estado.slug;
  }
  estado.nivel = "municipio";
  estado.seleccion = null;
  actualizarMapa();
  elegir(encontrado[0], { acercar: true });
});

await usarVista(estado.vista);
if (estado.seleccion) mapa?.seleccionar(estado.seleccion, { acercar: true });

// ---------- Indicadores en breve ----------
// Tendencia: línea gris, último año destacado, y los dos extremos con su año y valor.
function sparkline(ind) {
  const serie = (ind.serie ?? []).filter(p => p.v != null);
  if (serie.length < 2) return "";
  const xs = serie.map(p => p.anio), vs = serie.map(p => p.v);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const alto = Math.max(Math.max(...vs) - Math.min(...vs), Math.abs(ind.bolivia) * 0.2, 1e-9);
  const v0 = (Math.max(...vs) + Math.min(...vs)) / 2 - alto / 2;
  const x = a => 5 + (a - x0) / Math.max(1, x1 - x0) * 230, y = v => 24 - (v - v0) / alto * 18;
  const [a, b] = [serie[0], serie.at(-1)];
  const color = { sube: "var(--texto-mal)", baja: "var(--texto-bien)" }[claseCambio(ind)] ?? "var(--ink)";
  return `<div class="tendencia"><span>${a.anio}<b>${pct(a.v, ind)}</b></span>
    <svg viewBox="0 0 240 30" preserveAspectRatio="none" aria-hidden="true"><polyline points="${serie.map(p => `${x(p.anio).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--muted)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"></polyline></svg>
    <span style="color:${color}">${b.anio}<b>${pct(b.v, ind)}</b></span></div>`;
}

function textoBrecha(ind) {
  const partes = [];
  const s = ind.brechas?.sexo, a = ind.brechas?.area;
  if (s?.confiable && Math.abs(s.diferencia) >= 2) {
    partes.push(`<li><b>Mujeres y hombres:</b> ${fmt(Math.abs(s.diferencia))} puntos ${s.diferencia > 0 ? "más en mujeres" : "más en hombres"}</li>`);
  }
  if (a?.confiable && Math.abs(a.diferencia) >= 2) {
    partes.push(`<li><b>Campo y ciudad:</b> ${fmt(Math.abs(a.diferencia))} puntos ${a.diferencia > 0 ? "más en el área rural" : "más en el área urbana"}</li>`);
  }
  return partes.join("");
}

// Los nueve departamentos como puntos, con el más desfavorable rotulado.
function tiraTarjeta(ind, peor, etiquetaPeor) {
  const valores = Object.entries(ind.dep ?? {}).filter(([, d]) => d.ok && d.v != null);
  if (ind.nacional || valores.length < 3 || !peor) return "";
  const vs = [...valores.map(([, d]) => d.v), ind.bolivia], a = Math.min(...vs), b = Math.max(...vs);
  const x = v => (b > a ? (v - a) / (b - a) : 0.5);
  const [menor, mayor] = [...valores].sort((p, q) => p[1].v - q[1].v).filter((_, i, l) => i === 0 || i === l.length - 1);
  const punta = ([c, d]) => `<span>${c === peor[0] ? `<i style="background:${color}"></i>` : ""}${esc(DEP[c])} <b>${pct(d.v, ind)}</b></span>`;
  const color = ind.polaridad ? "var(--texto-mal)" : "var(--texto-info)";
  return `<div class="tira-caja">${tira({
    referencia: x(ind.bolivia),
    etiqueta: `Por departamento, de ${pct(a, ind)} a ${pct(b, ind)}. ${etiquetaPeor}: ${DEP[peor[0]]}, ${pct(peor[1], ind)}. Bolivia: ${pct(ind.bolivia, ind)}.`,
    puntos: valores.map(([c, d]) => ({ nombre: DEP[c], x: x(d.v), texto: pct(d.v, ind), resaltado: c === peor[0], color })),
  })}</div>
  <p class="tira-pie">${punta(menor)}${punta(mayor)}</p>`;
}

function tarjeta(ind) {
  const art = document.createElement("article");
  art.className = "tarjeta";
  const [peor] = peores(ind, "departamento", 1);
  const etiquetaPeor = ind.polaridad ? "Situación más difícil" : "Valor más alto";
  art.innerHTML = `
    <div class="fila"><span class="num">${pct(ind.bolivia, ind)}</span><span class="nombre">${esc(ind.nombre)}</span></div>
    <p class="frase">${esc(frase(ind, ind.bolivia))}</p>
    ${tiraTarjeta(ind, peor, etiquetaPeor)}
    <ul>
      ${textoBrecha(ind)}
      ${ind.cambio ? `<li class="${claseCambio(ind)}"><b>Tendencia:</b> ${esc(textoCambio(ind))}</li>` : ""}
    </ul>
    ${sparkline(ind)}
    <div class="acciones">
      ${ind.nacional ? `<a href="catalogo.html#${ind.slug}">Ver la serie completa</a>` : `<button type="button" data-mapa="${ind.slug}">Ver en el mapa</button>`}
      ${ind.nacional ? "" : `<a href="catalogo.html#${ind.slug}">Ficha técnica</a>`}
      <span class="fuente">${esc(ind.fuente)}</span>
    </div>`;
  art.querySelector("[data-mapa]")?.addEventListener("click", () => {
    estado.slug = ind.slug;
    sel.value = ind.slug;
    estado.nivel = ind.mun ? "municipio" : "departamento";
    estado.seleccion = null;
    $("#ficha").hidden = true;
    actualizarMapa();
    $("#mapa").scrollIntoView({ behavior: "smooth" });
  });
  return art;
}

const botonesTema = [["destacados", "Destacados"], ...temasOrden
  .filter(t => datos.indicadores.some(i => i.temas.includes(t)))
  .map(t => [t, nombreTema[t]])];
function mostrarTema(tema) {
  $("#temas").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.tema === tema)));
  const lista = tema === "destacados"
    ? DESTACADOS.map(s => porSlug.get(s)).filter(Boolean)
    : datos.indicadores.filter(i => i.temas.includes(tema))
      .sort((a, b) => (b.polaridad !== 0) - (a.polaridad !== 0));
  const globo = $("#tarjetas > .tira-globo");
  $("#tarjetas").replaceChildren(...lista.map(tarjeta), ...(globo ? [globo] : []));
}
$("#temas").replaceChildren(...botonesTema.map(([id, nombre]) => {
  const b = document.createElement("button");
  b.className = "chip";
  b.dataset.tema = id;
  b.textContent = nombre;
  b.addEventListener("click", () => mostrarTema(id));
  return b;
}));
globoTiras($("#tarjetas"));
mostrarTema("destacados");

// Al cambiar entre modo claro y oscuro, el mapa y la leyenda usan la escala del modo.
new MutationObserver(() => actualizarMapa()).observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });
