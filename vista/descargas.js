// Página "Datos abiertos": lee datos/abiertos/catalogo.json, que genera
// construir_abiertos.py en cada publicación.
const $ = s => document.querySelector(s);
const esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const sinTilde = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

const cat = await fetch("datos/abiertos/catalogo.json").then(r => r.json());
const v = cat.version;
$("#version").textContent = `Versión de los datos ${v.version}, del ${v.fecha_datos_texto}. Última actualización del sitio: ${v.fecha_sitio_texto}.`;
$("#cita").textContent = `Dirección Plurinacional de la Juventud y Foronda, M. (2026). Observatorio Plurinacional de la Juventud: indicadores de personas de 16 a 28 años (versión ${v.version}). Datos del INE: Censo 2024, EDSA 2023, EH 2021–2025 y ECE 4T 2021–2025. Consultado el [fecha].`;

$("#paquetes").innerHTML = cat.paquetes.map(p => `<div class="paquete" id="${p.id}">
  <h3>${esc(p.titulo)}</h3><p>${esc(p.detalle)}</p>
  <a class="boton${p.id === "zip" ? " primario" : ""}" href="${esc(p.archivo)}" download>Descargar ${esc(p.formato)} · ${esc(p.tamano)}</a></div>`).join("");

const temas = [...new Set(cat.indicadores.map(i => i.tema).filter(Boolean))];
$("#tema").innerHTML += temas.map(t => `<option>${esc(t)}</option>`).join("");
// La lista completa tiene 179 filas: se muestran las primeras y un botón para ver el resto.
const PRIMEROS = 20;
let todos = false;
function pintar() {
  const q = sinTilde($("#q").value.trim()), t = $("#tema").value;
  const filas = cat.indicadores.filter(i => (!t || i.tema === t) && (!q || sinTilde(`${i.codigo} ${i.nombre} ${i.definicion}`).includes(q)));
  $("#cuenta").textContent = `${filas.length} de ${cat.indicadores.length} indicadores.`;
  $("#tabla").innerHTML = `<thead><tr><th>Código</th><th>Indicador</th><th>Fuente</th><th>Descargar</th><th>Gráficos (PNG)</th></tr></thead><tbody>` +
    (todos ? filas : filas.slice(0, PRIMEROS)).map(i => `<tr><td>${esc(i.codigo)}</td><td><a href="catalogo.html#${esc(i.slug)}">${esc(i.nombre)}</a><small>${esc(i.tema)}</small></td><td>${esc(i.fuente)}</td>
      <td><a href="${esc(i.csv)}" download>CSV · ${esc(i.tamano)}</a><br><a href="${esc(i.ficha)}" download>Ficha (JSON)</a></td>
      <td>${(i.graficos ?? []).map(g => `<a href="${esc(g.archivo)}" target="_blank" rel="noopener">${esc(g.tipo)}</a>`).join("<br>") || "—"}</td></tr>`).join("")
    + (filas.length ? "" : `<tr><td colspan="5">Ningún indicador coincide. Prueba con otra palabra o elige todos los temas.</td></tr>`)
    + "</tbody>";
  const boton = $("#ver-todos");
  boton.hidden = filas.length <= PRIMEROS;
  boton.textContent = todos ? `Mostrar solo los primeros ${PRIMEROS}` : `Ver los ${filas.length} indicadores`;
}
$("#q").addEventListener("input", () => { todos = false; pintar(); });
$("#tema").addEventListener("change", () => { todos = false; pintar(); });
$("#ver-todos").addEventListener("click", () => { todos = !todos; pintar(); });
pintar();
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
