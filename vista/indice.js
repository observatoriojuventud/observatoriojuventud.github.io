// Página "Índice y prioridades": Índice de Progreso de la Juventud 2020–2024
// (Save the Children e IISEC-UCB) y las ocho prioridades de política.
const $ = s => document.querySelector(s);
const num = (v, d = 1) => v == null ? "—" : v.toLocaleString("es-BO", { minimumFractionDigits: d, maximumFractionDigits: d });
const sg = v => (v > 0 ? "+" : v < 0 ? "−" : "") + num(Math.abs(v));
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const [I, PR, indice, PART] = await Promise.all([
  fetch("datos/ipj.json").then(r => r.json()),
  fetch("datos/prioridades.json").then(r => r.json()),
  fetch("indice.json").then(r => r.json()).catch(() => null),
  fetch("datos/participacion.json").then(r => r.json()).catch(() => null),
]);
const DEP = I.departamentos, N = I.nac;
const nombreInd = slug => indice?.indicadores?.[slug]?.nombre ?? indice?.[slug]?.nombre ?? slug.replace(/^i\d+_/, "").replaceAll("_", " ");
const porClave = Object.fromEntries(I.indicadores.map(x => [x.k, x]));

// Bolivia
$("#ipj-n").innerHTML = `${num(N.ipj[1])}<small>de 100</small>`;
$("#ipj-s").textContent = `En 2020 el puntaje era ${num(N.ipj[0])}: perdió ${num(N.ipj[0] - N.ipj[1])} puntos en cinco años.`;
$("#ipj-dims").innerHTML = I.dimn.map((d, j) =>
  `<div><span>${d}</span><span class="num"><small>${num(N.dim[j][0])} →</small> <b>${num(N.dim[j][1])}</b></span></div>`).join("");

const barra = (nombre, d, max, texto) => `<div class="dvr"><span>${esc(nombre)}</span><div class="tr"><span class="${d >= 0 ? "up" : "dn"}" style="${d >= 0 ? "left:50%" : "right:50%"};width:${Math.abs(d) / max * 50}%"></span></div><span class="v num">${texto}</span></div>`;
const cambios = I.comp.map((c, j) => [c, N.comp[j][1] - N.comp[j][0]]).sort((a, b) => b[1] - a[1]);
const maxC = Math.max(...cambios.map(c => Math.abs(c[1])));
$("#ipj-comp").innerHTML = cambios.map(c => barra(c[0], c[1], maxC, sg(c[1]))).join("");

// Departamentos
const orden = DEP.map((_, i) => i).sort((a, b) => I.dep.ipj[b][1] - I.dep.ipj[a][1]);
const pos = v => (v - 40) / 36 * 100;
const primero = orden[0], ultimo = orden[orden.length - 1];
$("#dep-titulo").textContent = `${num(I.dep.ipj[primero][1] - I.dep.ipj[ultimo][1], 0)} puntos separan a ${DEP[primero]} de ${DEP[ultimo]}`;
const cont = $("#ipj-dep");
function perfil(i) {
  [...cont.children].forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.i === i)));
  const p = I.dep.ipj[i];
  const g = I.comp.map((c, j) => [c, I.dep.comp[i][j] - N.comp[j][1]]).sort((a, b) => b[1] - a[1]);
  const m = Math.max(40, ...g.map(x => Math.abs(x[1])));
  const dif = p[1] - p[0];
  $("#ipj-pt").textContent = `${DEP[i]} frente a Bolivia, 2024`;
  $("#ipj-pd").innerHTML = `<b>${num(p[1])} puntos</b>, puesto ${orden.indexOf(i) + 1} de 9. Desde 2020 ${Math.abs(dif) < 0.5 ? "casi no cambió" : (dif > 0 ? "ganó " : "perdió ") + num(Math.abs(dif)) + " puntos"}. Las barras muestran cuántos puntos está por encima o por debajo del país en cada componente.`;
  $("#ipj-perfil").innerHTML = g.map(x => barra(x[0], x[1], m, sg(x[1]))).join("");
  $("#ipj-acc").innerHTML = `<a class="boton" href="reporte.html?nivel=departamento&codigo=${i + 1}">Reporte de ${esc(DEP[i])}</a><a class="boton" href="panorama.html">${esc(DEP[i])} en el panorama por departamento</a>`;
}
orden.forEach(i => {
  const p = I.dep.ipj[i], a = Math.min(...p), z = Math.max(...p);
  const b = document.createElement("button");
  b.className = "db"; b.dataset.i = i; b.type = "button";
  b.innerHTML = `<span>${DEP[i]}</span><div class="tr"><em style="left:${pos(N.ipj[1])}%"></em><i class="${p[1] >= p[0] ? "up" : "dn"}" style="left:${pos(a)}%;width:${pos(z) - pos(a)}%"></i><b class="a" style="left:${pos(p[0])}%"></b><b class="z" style="left:${pos(p[1])}%"></b></div><span class="v num">${num(p[1])} <small>(${sg(p[1] - p[0])})</small></span>`;
  b.addEventListener("click", () => perfil(i));
  cont.appendChild(b);
});
const pedido = Number(new URLSearchParams(location.search).get("departamento"));
perfil(pedido >= 1 && pedido <= 9 ? pedido - 1 : ultimo);

// Tendencias de los indicadores del índice
const unidad = x => x.u === "%" ? "%" : "";
function cambio(x) {
  if (!x.pol) return ["eq", "Sin valoración"];
  const d = x.nac - x.base, rel = x.u !== "%" && x.u !== "puntos";
  if (rel ? Math.abs(d) / Math.abs(x.base || 1) < 0.05 : Math.abs(d) < 1.5) return ["eq", "Similar"];
  return (d > 0) === (x.pol > 0) ? ["up", "Mejoró"] : ["dn", "Empeoró"];
}
// Los 12 primeros y un botón para ver el resto: la lista completa ocupa varias pantallas.
const PRIMEROS = 12;
const verTend = todos => {
  $("#ipj-tend").querySelectorAll("tbody tr").forEach((tr, i) => { tr.hidden = !todos && i >= PRIMEROS; });
  const b = $("#ipj-tend-mas");
  b.hidden = I.indicadores.length <= PRIMEROS;
  b.dataset.todos = todos ? "si" : "";
  b.textContent = todos ? "Mostrar solo los primeros" : `Ver los ${I.indicadores.length} indicadores`;
};
$("#ipj-tend").innerHTML = `<thead><tr><th>Indicador</th><th class="n">Año base</th><th class="n">Valor base</th><th class="n">2024</th><th>Cambio</th></tr></thead><tbody>` +
  I.indicadores.map(x => {
    const c = cambio(x), d = x.u === "%" || x.u === "puntos" ? 1 : 2;
    return `<tr><td>${esc(x.n)}<small>${esc(x.u === "%" ? x.fuente : `${x.u} · ${x.fuente}`)}</small></td><td class="n">${x.anio_base}</td><td class="n">${num(x.base, d)}${unidad(x)}</td><td class="n">${num(x.nac, d)}${unidad(x)}</td><td><span class="tag ${c[0]}">${c[1]}</span></td></tr>`;
  }).join("") + "</tbody>";
$("#ipj-tend-mas").addEventListener("click", e => verTend(!e.currentTarget.dataset.todos));
verTend(false);

// Prioridades
$("#pindice").innerHTML = PR.map((p, i) => `<li><a href="#p${i + 1}"><span>${i + 1}</span>${esc(p.t)}</a></li>`).join("");
$("#prios").innerHTML = PR.map((p, i) => {
  const tend = p.ipj.map(k => porClave[k]).filter(Boolean).map(x => {
    const c = cambio(x), d = x.u === "%" ? 1 : 2;
    return `<li>${esc(x.n)}: ${num(x.base, d)}${unidad(x)} (${x.anio_base}) → ${num(x.nac, d)}${unidad(x)} (2024)<span class="tag ${c[0]}">${c[1]}</span></li>`;
  });
  if (p.ipj_comp != null) {
    const c = N.comp[p.ipj_comp];
    tend.unshift(`<li>Puntaje de ${esc(I.comp[p.ipj_comp])} en el índice: ${num(c[0])} (2020) → ${num(c[1])} (2024)<span class="tag ${c[1] - c[0] >= 1.5 ? "up" : c[1] - c[0] <= -1.5 ? "dn" : "eq"}">${c[1] - c[0] >= 1.5 ? "Mejoró" : c[1] - c[0] <= -1.5 ? "Empeoró" : "Similar"}</span></li>`);
  }
  if (p.participacion && PART) {
    const c = PART.candidaturas, e = PART.electos_2025;
    tend.push(...Object.entries(c).map(([anio, x]) => `<li>Candidaturas titulares a la Asamblea ${anio}: ${num(x.pct_18_28)}% tenían de 18 a 28 años (${x.jovenes_18_28} de ${x.total})</li>`));
    tend.push(`<li>Electos en 2025: ${e.jovenes_18_28} de ${e.total} titulares (${num(e.pct_18_28)}%) tienen de 18 a 28 años; ${num(e.mujeres_pct_entre_jovenes, 0)}% de ellos son mujeres</li>`);
  }
  const enlaces = p.ind.map(s => `<a href="catalogo.html#${s}">${esc(nombreInd(s))}</a>`).join(" · ");
  return `<article class="prio" id="p${i + 1}">
    <p class="eyebrow">Prioridad ${i + 1} de ${PR.length}</p>
    <h3>${esc(p.t)}</h3>
    <p class="bajada">${esc(p.b)}</p>
    <div class="stats4">${p.s.map(s => `<div><b class="num">${esc(s[0])}</b><span>${esc(s[1])}</span></div>`).join("")}</div>
    <details class="mas-prio"><summary>Qué dice la norma, a quién le toca y cómo cambió</summary>
    <div class="dos">
      <div>
        <h4>Qué dice la norma</h4>
        <dl>${p.ley.map(l => `<div><dt>${esc(l[0])}</dt><dd>${esc(l[1])}</dd></div>`).join("")}</dl>
      </div>
      <div>
        <h4>A quién le toca</h4>
        <dl>${p.toca.map(t => `<div><dt>${esc(t[0])}</dt><dd>${esc(t[1])}</dd></div>`).join("")}</dl>
        ${tend.length ? `<h4>${p.participacion ? "Cómo cambió" : "Cómo cambió (Índice de Progreso de la Juventud)"}</h4><ul>${tend.join("")}</ul>` : ""}
      </div>
    </div>
    </details>
    ${enlaces ? `<p class="nota">Ver los indicadores: ${enlaces}</p>` : ""}
    <p class="nota">Fuente: ${p.f.startsWith("padrón") ? esc(p.f) : "Observatorio Plurinacional de la Juventud, con datos del INE: " + esc(p.f)}.</p>
  </article>`;
}).join("");

$("#fuente-ipj").textContent = `Índice de Progreso de la Juventud: ${I.fuente}`;
if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
