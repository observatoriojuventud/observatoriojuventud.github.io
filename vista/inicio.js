import { colorEscala } from "./componentes/escala_mapa.js?v=20261222b";
import { crearMapa2D } from "./componentes/mapa2d.js?v=20261222b";

// Los cuatro datos de la portada. El primero es el que abre el mapa.
const CLAVES = [
  "i038_no_estudian_ni_trabajan",
  "i078_pobreza_ingreso",
  "i062_acuerdo_laboral_verbal",
  "i016_secundaria_concluida_jovenes",
];
const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmt = v => v.toLocaleString("es-BO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const $ = s => document.querySelector(s);

const [resumen, evidencia, topoMun, topoDep] = await Promise.all([
  fetch("datos/resumen.json").then(r => r.json()),
  fetch("datos/evidencia.json").then(r => r.json()).catch(() => null),
  fetch("datos/municipios_mini.topo.json").then(r => r.json()),
  fetch("datos/departamentos.json").then(r => r.json()),
]);
const porSlug = new Map(resumen.indicadores.map(i => [i.slug, i]));
const publicados = (evidencia?.evidencia ?? []).filter(e => e.estado === "publicado");
const DEP = resumen.departamentos, MUN = resumen.municipios;
if (publicados.length) $("#n-estudios").textContent = `Los ${publicados.length}`;

// ---------- Portada: cuatro datos que cambian el mapa ----------
const tip = $("#tip-inicio");
let actual = porSlug.get(CLAVES[0]);
const nivelDe = ind => (ind.mun ? "municipio" : "departamento");
const valoresDe = ind => ind.mun ?? Object.fromEntries(Object.entries(ind.dep).map(([c, d]) => [c, d.ok ? d.v : null]));
const nombreDe = (codigo, nivel) => (nivel === "departamento" ? DEP[codigo] : `${MUN[codigo]?.[0]} (${DEP[MUN[codigo]?.[1]]})`);
const mapa = crearMapa2D($("#mapa-inicio"), {
  topoMunicipios: topoMun, topoDepartamentos: topoDep, nombres: DEP, conZoom: false,
  alSeleccionar: codigo => { location.href = `datos.html?ind=${actual.slug.split("_")[0]}&nivel=${nivelDe(actual)}&t=${codigo}#mapa`; },
  alPasar: (codigo, e) => {
    if (!codigo) { tip.hidden = true; return; }
    const v = valoresDe(actual)[codigo], r = $("#mapa-inicio").getBoundingClientRect();
    tip.textContent = `${nombreDe(codigo, nivelDe(actual))}: ${v == null ? "sin dato suficiente" : `${fmt(v)}%`}`;
    tip.hidden = false;
    tip.style.left = `${Math.max(0, Math.min(e.clientX - r.left + 12, r.width - tip.offsetWidth))}px`;
    tip.style.top = `${e.clientY - r.top + 14}px`;
  },
});

function tendencia(ind) {
  const c = ind.cambio;
  if (!c) return "";
  return c.significativo ? `${c.diferencia > 0 ? "Subió" : "Bajó"} ${fmt(Math.abs(c.diferencia))} puntos desde ${c.desde}` : `Sin cambio claro desde ${c.desde}`;
}
function verDato(ind) {
  actual = ind;
  const nivel = nivelDe(ind), valores = valoresDe(ind);
  const { minimo, maximo } = mapa.pintar({ valores, referencia: ind.bolivia, polaridad: ind.polaridad, nivel, texto: v => `${fmt(v)}%` });
  $("#hallazgo").textContent = ind.frase.replace("{n}", Math.round(ind.bolivia));
  $("#hallazgo-pie").textContent = [tendencia(ind), ind.fuente].filter(Boolean).join(" · ");
  mapa.describir(`Mapa de Bolivia por ${nivel}: ${ind.nombre}. Bolivia: ${fmt(ind.bolivia)}%. Entre ${fmt(minimo)}% y ${fmt(maximo)}%.`);
  // Barra de color: del valor más bajo al más alto, con Bolivia marcada en su lugar.
  const x = Math.max(28, Math.min(72, (ind.bolivia - minimo) / (maximo - minimo) * 100));
  const paso = f => colorEscala(minimo + (maximo - minimo) * f, ind.bolivia, ind.polaridad, minimo, maximo);
  $("#escala").innerHTML = `<div class="escala-barra" style="background:linear-gradient(90deg,${[0, .25, .5, .75, 1].map(paso).join(",")})"><i style="left:${(ind.bolivia - minimo) / (maximo - minimo) * 100}%"></i></div>
    <div class="escala-txt"><span>${fmt(minimo)}%<small>${ind.polaridad > 0 ? "peor" : "mejor"}</small></span><span style="left:${x}%">Bolivia ${fmt(ind.bolivia)}%</span><span>${fmt(maximo)}%<small>${ind.polaridad > 0 ? "mejor" : "peor"}</small></span></div>`;
  $("#abrir-mapa").href = `datos.html?ind=${ind.slug.split("_")[0]}&nivel=${nivel}#mapa`;
  document.querySelectorAll("#claves button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.slug === ind.slug)));
}
$("#claves").innerHTML = CLAVES.map(s => porSlug.get(s)).filter(Boolean).map(ind => `
  <button type="button" data-slug="${ind.slug}" aria-pressed="false"><b>${fmt(ind.bolivia)}%</b><span>${esc(ind.nombre)}<small>${esc(tendencia(ind) || ind.fuente)}</small></span></button>`).join("");
document.querySelectorAll("#claves button").forEach(b => b.addEventListener("click", () => {
  verDato(porSlug.get(b.dataset.slug));
  // En el celular el mapa queda debajo de la lista: se baja hasta él para que se vea el cambio.
  if (window.innerWidth <= 900) $("#hallazgo").scrollIntoView({ block: "start", behavior: "smooth" });
}));
verDato(actual);
new MutationObserver(() => verDato(actual)).observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema"] });

// ---------- Buscador de municipio o departamento ----------
const plano = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const LUGARES = [
  ...Object.entries(DEP).map(([c, n]) => ({ nombre: n, texto: `${n} (departamento)`, url: `panorama.html?depto=${c}` })),
  ...Object.entries(MUN).map(([c, m]) => ({ nombre: m[0], texto: `${m[0]} (municipio de ${DEP[m[1]]})`, url: `datos.html?ind=i038&nivel=municipio&t=${c}#mapa` }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
];
$("#lugares").append(...LUGARES.map(l => new Option(l.texto)));
$("#buscador").addEventListener("submit", e => {
  e.preventDefault();
  const q = plano($("#lugar").value), error = $("#buscador-error");
  error.textContent = "";
  if (!q) { error.textContent = "Escribe el nombre de un municipio o departamento."; $("#lugar").focus(); return; }
  const exacto = LUGARES.find(l => plano(l.texto) === q);
  const iguales = LUGARES.filter(l => plano(l.nombre) === q), parecidos = LUGARES.filter(l => plano(l.nombre).includes(q));
  const unico = exacto ?? (iguales.length === 1 ? iguales[0] : iguales.length ? null : parecidos.length === 1 ? parecidos[0] : null);
  if (unico) { location.href = unico.url; return; }
  const opciones = iguales.length ? iguales : parecidos;
  error.innerHTML = opciones.length
    ? `Hay varios lugares con ese nombre: ${opciones.slice(0, 5).map(l => `<a href="${l.url}">${esc(l.texto)}</a>`).join(", ")}${opciones.length > 5 ? " y otros. Escribe el nombre completo." : "."}`
    : "No encontramos ese lugar. Revisa cómo está escrito o elige uno de la lista.";
});
// Al elegir de la lista desplegable se va directo.
$("#lugar").addEventListener("change", e => {
  const l = LUGARES.find(x => x.texto === e.target.value);
  if (l) location.href = l.url;
});

// ---------- Logo animado del cierre: se arma una sola vez, al llegar ----------
const logo = $("#logo-animado");
if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { logo.classList.add("anim"); o.disconnect(); } }, { threshold: 0.5 }).observe(logo);
}

const institucion = e => e.institucion;
document.getElementById("ultimos").innerHTML = [...publicados]
  .sort((a, b) => b.ingreso.localeCompare(a.ingreso))
  .slice(0, 3)
  .map(e => `<a class="post" href="${e.url ? esc(e.url) : "evidencia.html#estudios"}">
    <span class="lab">${esc(e.anio)} · ${esc(institucion(e))}</span><h3>${esc(e.titulo)}</h3><p>${esc(e.resumen)}</p></a>`)
  .join("");

// ---------- ¿Qué mejora y qué empeora? (inspirado en mauforonda.github.io/precios) ----------
const UMBRAL = 0.5; // cambios menores a medio punto (o 0,5 por 10.000) se tratan como "casi igual"
const fmtCambio = v => v.toLocaleString("es-BO", { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "exceptZero" });
const unidad = ind => (ind.u && ind.u !== "%" ? ind.u.trim() : "%");
const valorTxt = (v, ind) => `${fmt(v)}${unidad(ind) === "%" ? "%" : ""}`;

function filaCambio(ind) {
  const serie = (ind.serie ?? []).filter(p => p.ok !== false && p.v != null);
  if (serie.length < 2) return null;
  const c = ind.cambio;
  const enSerie = anio => serie.find(p => p.anio === anio);
  const antes = (c && enSerie(c.desde)) || serie[0];
  const ahora = (c && enSerie(c.hasta)) || serie[serie.length - 1];
  if (antes.anio === ahora.anio) return null;
  const dif = ahora.v - antes.v;
  let grupo;
  if ((c && !c.significativo) || Math.abs(dif) < UMBRAL) grupo = "igual";
  else if (!ind.polaridad) grupo = "otros";
  else grupo = dif * ind.polaridad > 0 ? "mejora" : "empeora";
  return { ind, serie, antes, ahora, dif, grupo };
}

// Mini serie de tendencia (como en una tarjeta de cifra): la línea va en gris y solo
// el último año lleva el color del grupo. La escala vertical tiene un alto mínimo
// (20% del valor medio) para que un cambio pequeño no parezca un salto grande.
function miniSerie(serie, grupo) {
  const xs = serie.map(p => p.anio), vs = serie.map(p => p.v);
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  const medio = vs.reduce((a, b) => a + b, 0) / vs.length;
  const alto = Math.max(Math.max(...vs) - Math.min(...vs), Math.abs(medio) * 0.2, 1e-9);
  const centro = (Math.max(...vs) + Math.min(...vs)) / 2;
  const v0 = centro - alto / 2;
  const x = a => 4 + (a - x0) / Math.max(1, x1 - x0) * 72;
  const y = v => 18 - (v - v0) / alto * 14;
  const color = { mejora: "var(--texto-bien)", empeora: "var(--texto-mal)", otros: "var(--texto-info)", igual: "var(--soft)" }[grupo];
  const ultimo = serie[serie.length - 1];
  return `<svg class="mini" viewBox="0 0 84 22" aria-hidden="true">
    <polyline points="${serie.map(p => `${x(p.anio).toFixed(1)},${y(p.v).toFixed(1)}`).join(" ")}" fill="none" stroke="var(--soft)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"></polyline>
    <circle cx="${x(ultimo.anio).toFixed(1)}" cy="${y(ultimo.v).toFixed(1)}" r="3.5" fill="${color}" stroke="var(--panel)" stroke-width="1.5"></circle></svg>`;
}

const filasCambio = resumen.indicadores.map(filaCambio).filter(Boolean);
const GRUPOS = [
  ["mejora", "Mejoran"],
  ["empeora", "Empeoran"],
  ["otros", "Otros cambios"],
  ["igual", "Sin cambio claro"],
  ["todos", "Todos"],
];
const vistaCambios = { grupo: "empeora", orden: "cambio", sentido: -1, todos: false };
const MAX_FILAS = 8;

function pintarCambios() {
  const { grupo, orden, sentido } = vistaCambios;
  const clave = {
    nombre: f => f.ind.nombre,
    antes: f => f.antes.v,
    ahora: f => f.ahora.v,
    cambio: f => Math.abs(f.dif),
  }[orden];
  const lista = filasCambio
    .filter(f => grupo === "todos" || f.grupo === grupo)
    .sort((a, b) => {
      const [x, y] = [clave(a), clave(b)];
      return sentido * (typeof x === "string" ? x.localeCompare(y, "es") : x - y);
    });
  const visibles = vistaCambios.todos ? lista : lista.slice(0, MAX_FILAS);
  const flecha = f => (f.dif > 0 ? "↗" : "↘");
  document.querySelector("#cambios-tabla tbody").innerHTML = visibles.map(f => `
    <tr class="g-${f.grupo}">
      <td><a href="catalogo.html#${esc(f.ind.slug)}">${esc(f.ind.nombre)}</a><small>${esc(f.ind.fuente)}</small></td>
      <td class="num">${valorTxt(f.antes.v, f.ind)}<small>${f.antes.anio}</small></td>
      <td class="num">${valorTxt(f.ahora.v, f.ind)}<small>${f.ahora.anio}</small></td>
      <td class="num var">${fmtCambio(f.dif)} ${flecha(f)}<small>${unidad(f.ind) === "%" ? "puntos" : unidad(f.ind)}</small></td>
      <td class="serie-col">${miniSerie(f.serie, f.grupo)}</td>
    </tr>`).join("") || `<tr><td colspan="5" class="vacio">Por ahora ningún indicador cae en este grupo. Elige «Todos» para ver la lista completa.</td></tr>`;
  const mas = document.getElementById("cambios-mas");
  mas.hidden = lista.length <= MAX_FILAS;
  mas.textContent = vistaCambios.todos ? "Mostrar solo los primeros" : `Ver los ${lista.length} indicadores`;
  document.querySelectorAll("#cambios-filtros button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.grupo === grupo)));
  // aria-sort va en la celda de encabezado; la clase "orden" muestra la flecha en el botón.
  document.querySelectorAll("#cambios-tabla th button").forEach(b => {
    const th = b.closest("th"), activo = b.dataset.orden === orden;
    if (activo) th.setAttribute("aria-sort", sentido < 0 ? "descending" : "ascending");
    else th.removeAttribute("aria-sort");
    b.classList.toggle("orden", activo);
  });
}

document.getElementById("cambios-filtros").innerHTML = GRUPOS.map(([id, nombre]) => {
  const n = id === "todos" ? filasCambio.length : filasCambio.filter(f => f.grupo === id).length;
  return `<button type="button" class="filtro f-${id}" data-grupo="${id}">${nombre} <span>${n}</span></button>`;
}).join("");
document.querySelectorAll("#cambios-filtros button").forEach(b => b.addEventListener("click", () => {
  vistaCambios.grupo = b.dataset.grupo;
  vistaCambios.todos = false;
  pintarCambios();
}));
document.querySelectorAll("#cambios-tabla th button").forEach(b => b.addEventListener("click", () => {
  const orden = b.dataset.orden;
  vistaCambios.sentido = vistaCambios.orden === orden ? -vistaCambios.sentido : (orden === "nombre" ? 1 : -1);
  vistaCambios.orden = orden;
  pintarCambios();
}));
document.getElementById("cambios-mas").addEventListener("click", () => {
  vistaCambios.todos = !vistaCambios.todos;
  pintarCambios();
});
pintarCambios();
