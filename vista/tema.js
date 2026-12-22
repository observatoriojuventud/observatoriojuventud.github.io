// Modo claro o nocturno. Se guarda la elección en el navegador.
// Va en <head> sin defer para aplicar el tema antes de pintar la página.
(function () {
  const CLAVE = "obs-tema";
  const raiz = document.documentElement;
  let guardado = null;
  try { guardado = localStorage.getItem(CLAVE); } catch (e) {}

  function aplicar(tema) {
    if (tema === "claro") raiz.dataset.tema = "claro";
    else delete raiz.dataset.tema;
    document.querySelectorAll("img[data-logo]").forEach(img => {
      img.src = tema === "claro" ? "assets/logo-claro.svg" : "assets/logo-oscuro.svg";
    });
    document.querySelectorAll(".selector-tema button").forEach(boton => {
      boton.setAttribute("aria-pressed", String(boton.dataset.tema === tema));
    });
  }

  const actual = () => (raiz.dataset.tema === "claro" ? "claro" : "nocturno");

  // Si los datos de la página no llegan (sin conexión o archivo dañado), se avisa
  // qué pasó y cómo resolverlo, en vez de dejar la página a medio llenar.
  let avisado = false;
  function avisarFalla(motivo) {
    const texto = String(motivo?.message ?? motivo ?? "");
    // Los módulos opcionales (el mapa 3D, librerías externas) tienen su propio aviso.
    if (avisado || /dynamically imported module|jsdelivr/i.test(texto)) return;
    if (!/fetch|json|network|cargar/i.test(texto + (motivo?.name ?? ""))) return;
    avisado = true;
    const mostrar = () => {
      const caja = document.createElement("div");
      caja.className = "obs-falla";
      caja.setAttribute("role", "alert");
      caja.innerHTML = "<p><strong>No se pudieron cargar los datos de esta página.</strong> "
        + "Suele ser un corte de conexión. Revisa tu internet y vuelve a intentarlo.</p>"
        + '<button type="button" class="boton primario">Volver a cargar</button>';
      caja.querySelector("button").addEventListener("click", () => location.reload());
      (document.querySelector("main") ?? document.body).prepend(caja);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mostrar);
    else mostrar();
  }
  window.addEventListener("unhandledrejection", e => avisarFalla(e.reason));
  window.addEventListener("error", e => avisarFalla(e.error ?? e.message));
  raiz.classList.add("js");
  if (guardado === "claro") raiz.dataset.tema = "claro";

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".obs-marca img").forEach(img => img.setAttribute("data-logo", ""));
    aplicar(actual());

    // Al imprimir o guardar en PDF, los apartados plegados se abren para que no falte nada.
    let plegados = [];
    window.addEventListener("beforeprint", () => {
      plegados = [...document.querySelectorAll("main details:not([open])")];
      plegados.forEach(d => { d.open = true; });
    });
    window.addEventListener("afterprint", () => plegados.forEach(d => { d.open = false; }));

    // Menú del celular: se abre y se cierra con el botón, con Escape o al tocar fuera.
    const menu = document.querySelector(".obs-menu"), pestanas = document.querySelector(".obs-tabs");
    if (menu && pestanas) {
      const abrir = si => { pestanas.classList.toggle("abierto", si); menu.setAttribute("aria-expanded", String(si)); };
      menu.addEventListener("click", () => abrir(!pestanas.classList.contains("abierto")));
      document.addEventListener("keydown", e => {
        if (e.key === "Escape" && pestanas.classList.contains("abierto")) { abrir(false); menu.focus(); }
      });
      document.addEventListener("click", e => { if (!e.target.closest(".obs-barra")) abrir(false); });
    }
    document.querySelectorAll(".selector-tema button").forEach(boton => {
      boton.addEventListener("click", () => {
        try { localStorage.setItem(CLAVE, boton.dataset.tema); } catch (e) {}
        aplicar(boton.dataset.tema);
      });
    });

    // Las cajas con desplazamiento horizontal (tablas anchas) deben poder
    // recorrerse con el teclado: reciben foco y un nombre tomado de su título.
    const SELECTOR_CAJAS = ".caja, .scroll, .cambios-tabla-caja, .table-wrap";
    const usados = new Set();
    function prepararCajas() {
      document.querySelectorAll(SELECTOR_CAJAS).forEach(caja => {
        const desborda = caja.scrollWidth > caja.clientWidth + 1 || caja.scrollHeight > caja.clientHeight + 1;
        if (!desborda || caja.hasAttribute("tabindex")) return;
        caja.tabIndex = 0;
        caja.setAttribute("role", "region");
        if (!caja.hasAttribute("aria-label")) {
          const titulo = caja.querySelector("caption")?.textContent
            || caja.closest("section, .bloque2, .tarjeta2")?.querySelector("h2, h3")?.textContent
            || "Tabla";
          let nombre = `${titulo.trim()} (se desplaza con las flechas)`;
          for (let n = 2; usados.has(nombre); n++) nombre = `${titulo.trim()}, parte ${n} (se desplaza con las flechas)`;
          usados.add(nombre);
          caja.setAttribute("aria-label", nombre);
        }
      });
    }
    let pendiente = 0;
    const programar = () => { clearTimeout(pendiente); pendiente = setTimeout(prepararCajas, 300); };
    new MutationObserver(programar).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", programar);
    programar();
  });
})();
