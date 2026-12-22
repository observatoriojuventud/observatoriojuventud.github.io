#!/usr/bin/env python3
"""Inserta la barra común del Observatorio en cada página.

La barra se escribe entre los comentarios <!-- cabecera --> y
<!-- /cabecera -->. Volver a ejecutar el script actualiza todas las páginas.
"""

from pathlib import Path
import re

VISTA = Path(__file__).resolve().parent
PESTANAS = [
    ("index.html", "Inicio"),
    ("datos.html", "Datos y mapa"),
    ("panorama.html", "Por departamento"),
    ("indice.html", "Índice y prioridades"),
    ("evidencia.html", "Evidencia"),
    ("catalogo.html", "Indicadores"),
    ("descargas.html", "Datos abiertos"),
    ("acerca.html", "Metodología"),
]
# Páginas sin pestaña propia que también llevan la barra.
OTRAS = ["reporte.html"]
# Dirección pública del sitio. Si el observatorio pasa a tener dominio propio,
# basta con cambiarla aquí y volver a ejecutar el script.
SITIO = "https://observatoriojuventud.github.io/"
NOMBRE = "Observatorio Plurinacional de la Juventud"
# Descripción de cada página para la vista previa al compartir el enlace
# (WhatsApp, Facebook, Telegram, correo). Si falta, se usa la de Inicio.
DESCRIPCIONES = {
    "index.html": "Datos, mapa y evidencia sobre las juventudes de Bolivia, de 16 a 28 años, por municipio y departamento.",
    "datos.html": "La juventud de Bolivia en cifras: mapa por municipio y departamento, e indicadores explicados en lenguaje simple.",
    "panorama.html": "Cada departamento frente a Bolivia en los principales indicadores de juventud, para priorizar decisiones.",
    "indice.html": "Índice de Progreso de la Juventud 2020 a 2024 por departamento y ocho prioridades de política pública para la juventud de Bolivia.",
    "evidencia.html": "Estudios y evaluaciones sobre qué funciona en políticas de juventud, con su nivel de evidencia.",
    "catalogo.html": "Todos los indicadores del observatorio, con gráficos, series de tiempo, tablas y fichas técnicas.",
    "descargas.html": "Descarga los datos del observatorio: cada indicador en CSV, resúmenes por departamento y municipio, Excel y el paquete completo, con licencia abierta.",
    "acerca.html": "Fuentes, criterios de precisión, calendario de actualización y forma de citar el Observatorio Plurinacional de la Juventud.",
    "reporte.html": "Reporte de situación de la juventud de 16 a 28 años de cada municipio y departamento de Bolivia, listo para imprimir o guardar en PDF.",
}

def compartir(archivo: str, titulo: str) -> str:
    """Etiquetas Open Graph y de X/Twitter: nombre, descripción e imagen al compartir."""
    desc = DESCRIPCIONES.get(archivo, DESCRIPCIONES["index.html"])
    url = SITIO + ("" if archivo == "index.html" else archivo)
    imagen = SITIO + "assets/compartir.png"
    e = lambda s: s.replace("&", "&amp;").replace('"', "&quot;")
    return (
        "<!-- compartir -->\n"
        f'  <meta name="description" content="{e(desc)}">\n'
        f'  <link rel="canonical" href="{url}">\n'
        f'  <meta property="og:site_name" content="{NOMBRE}">\n'
        '  <meta property="og:type" content="website">\n'
        '  <meta property="og:locale" content="es_BO">\n'
        f'  <meta property="og:title" content="{e(titulo)}">\n'
        f'  <meta property="og:description" content="{e(desc)}">\n'
        f'  <meta property="og:url" content="{url}">\n'
        f'  <meta property="og:image" content="{imagen}">\n'
        '  <meta property="og:image:type" content="image/png">\n'
        '  <meta property="og:image:width" content="1200">\n'
        '  <meta property="og:image:height" content="630">\n'
        f'  <meta property="og:image:alt" content="{NOMBRE}, Dirección Plurinacional de la Juventud">\n'
        '  <meta name="twitter:card" content="summary_large_image">\n'
        f'  <meta name="twitter:title" content="{e(titulo)}">\n'
        f'  <meta name="twitter:description" content="{e(desc)}">\n'
        f'  <meta name="twitter:image" content="{imagen}">\n'
        "  <!-- /compartir -->"
    )

# Versión para renovar la caché del navegador de los archivos comunes.
VERSION = "20261222a"
# Fuentes: se piden con <link> en el <head> (en paralelo) y no con @import
# dentro del CSS, que obliga a descargarlas una después de otra.
FUENTES = (
    "<!-- fuentes -->\n"
    '  <link rel="preconnect" href="https://fonts.googleapis.com">\n'
    '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
    '  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;700;800&family=Inter:wght@400;500;600&display=swap">\n'
    "  <!-- /fuentes -->"
)

SOL = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">'
       '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>')
LUNA = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
        '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>')
SELECTOR_TEMA = (
    '<div class="selector-tema obs-tema" role="group" aria-label="Apariencia de la página">'
    f'<button type="button" data-tema="claro" aria-pressed="false" title="Modo claro">{SOL}<span>Claro</span></button>'
    f'<button type="button" data-tema="nocturno" aria-pressed="true" title="Modo oscuro">{LUNA}<span>Oscuro</span></button>'
    "</div>"
)


def cabecera(actual: str) -> str:
    enlaces = "".join(
        f'<a href="{archivo}"{" aria-current=\"page\"" if archivo == actual else ""}>{nombre}</a>'
        for archivo, nombre in PESTANAS
    )
    # En el celular la barra muestra dónde estás y un botón de menú con las ocho secciones.
    aqui = dict(PESTANAS).get(actual, "Reporte")
    return (
        "<!-- cabecera -->\n"
        '<a class="saltar" href="#contenido">Saltar al contenido</a>\n'
        '<header class="obs-barra"><div class="obs-wrap">'
        '<a class="obs-marca" href="index.html"><img src="assets/logo-oscuro.svg" '
        'alt="Dirección Plurinacional de la Juventud"><span>Observatorio Plurinacional de la Juventud</span></a>'
        f'<button type="button" class="obs-menu" aria-expanded="false" aria-controls="obs-tabs"><span>{aqui}</span> Menú</button><nav class="obs-tabs" id="obs-tabs" aria-label="Secciones del observatorio">{enlaces}</nav>'
        f"{SELECTOR_TEMA}"
        '</div><div class="obs-tri"></div></header>\n'
        '<aside class="obs-actualizado" id="obs-actualizado" aria-label="Versión de los datos"></aside>'
        f'<script src="actualizacion.js?v={VERSION}" defer></script>\n'
        "<!-- /cabecera -->"
    )


for archivo in [a for a, _ in PESTANAS] + OTRAS:
    ruta = VISTA / archivo
    texto = ruta.read_text(encoding="utf-8")
    bloque = cabecera(archivo)
    if "<!-- cabecera -->" in texto:
        texto = re.sub(r"<!-- cabecera -->.*?<!-- /cabecera -->", lambda _: bloque, texto, flags=re.S)
    else:
        texto = re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + "\n" + bloque, texto, count=1)
    if 'href="tema.css' not in texto:
        texto = texto.replace("</head>", '  <link rel="stylesheet" href="tema.css">\n</head>', 1)
    # Fuentes en el <head>, antes de las hojas de estilo.
    texto = re.sub(r'\s*<link rel="preconnect" href="https://fonts\.googleapis\.com">\s*<link href="https://fonts\.googleapis\.com[^>]*>', "", texto)
    if "<!-- fuentes -->" in texto:
        texto = re.sub(r"<!-- fuentes -->.*?<!-- /fuentes -->", lambda _: FUENTES, texto, flags=re.S)
    else:
        texto = re.sub(r"(<meta name=\"viewport\"[^>]*>)", lambda m: m.group(1) + "\n  " + FUENTES, texto, count=1)
    # Vista previa al compartir: reemplaza la descripción suelta por el bloque completo.
    titulo = re.search(r"<title>(.*?)</title>", texto).group(1)
    titulo_compartir = NOMBRE if archivo == "index.html" else titulo
    texto = re.sub(r'\n\s*<meta name="description"[^>]*>', "", texto)
    if "<!-- compartir -->" in texto:
        texto = re.sub(r"<!-- compartir -->.*?<!-- /compartir -->", lambda _: compartir(archivo, titulo_compartir), texto, flags=re.S)
    else:
        texto = re.sub(r"(\s*)(<title>)", lambda m: m.group(1) + compartir(archivo, titulo_compartir) + m.group(1) + m.group(2), texto, count=1)
    # El tema se aplica en <head>, antes de pintar, en todas las páginas.
    texto = re.sub(r'\s*<script src="tema\.js[^"]*"></script>', "", texto)
    texto = texto.replace("</head>", f'  <script src="tema.js?v={VERSION}"></script>\n</head>', 1)
    # El selector de cada página se reemplaza por el de la barra común.
    texto = re.sub(r'\n\s*<div class="selector-tema" role="group" aria-label="Apariencia">.*?</div>', "", texto, flags=re.S)
    texto = re.sub(r'\?v=2026\d{4}[a-z]?', f"?v={VERSION}", texto)
    ruta.write_text(texto, encoding="utf-8")
    print("cabecera en", archivo)

# Los módulos que importan la escala de color del mapa llevan la misma versión.
for modulo in ["portada.js", "inicio.js", "panorama.html", "componentes/mapa3d.js", "componentes/mapa2d.js"]:
    ruta = VISTA / modulo
    texto = re.sub(r'(escala_mapa|topo|mapa2d|tira)\.js\?v=[0-9a-z]+', lambda m: f"{m.group(1)}.js?v={VERSION}", ruta.read_text(encoding="utf-8"))
    ruta.write_text(texto, encoding="utf-8")
