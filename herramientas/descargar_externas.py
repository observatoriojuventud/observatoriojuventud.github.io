#!/usr/bin/env python3
"""Vuelve a descargar las series de fuentes externas de `fuentes_externas/`.

Cada archivo guarda una tabla ancha (una fila por serie, una columna por año)
tal como la publica la fuente, filtrada a Bolivia y a las desagregaciones que
usa el Observatorio. Este programa documenta de dónde sale cada archivo y lo
reconstruye. Necesita salida a internet (en GitHub Actions la tiene):

    python herramientas/descargar_externas.py            # descarga y reescribe
    python herramientas/descargar_externas.py --revisar  # solo dice qué cambió

Fuentes:
- OIT, ILOSTAT (rplumber.ilo.org): desocupación, fuerza de trabajo, empleo
  informal y empleo, por sexo y tramo de edad de cinco años.
- CEPAL, CEPALSTAT (api-cepalstat.cepal.org): pobreza, jóvenes que no estudian
  ni están ocupados, años de estudio, asistencia, aportes a pensiones, ingresos
  propios, intención de migrar (Latinobarómetro) y población por edad.
- UNESCO, Instituto de Estadística (api.uis.unesco.org): conclusión de la
  secundaria superior (ODS 4.1.2).
- Naciones Unidas, base mundial de los ODS (unstats.un.org): cuenta
  financiera (Global Findex) y nuevas infecciones por VIH (ONUSIDA).
- UDAPE, Dossier de Estadísticas Sociales y Económicas 2023 (udape.gob.bo):
  abandono, matrícula y término de secundaria por departamento.
"""

from __future__ import annotations

import argparse
import io
import json
import urllib.request
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path

import pandas as pd

BASE = Path(__file__).resolve().parent.parent
SALIDA = BASE / "fuentes_externas"
AGENTE = {"User-Agent": "observatorio-juventud-bolivia (github.com/observatoriojuventud/observatoriojuventud.github.io)"}


def traer(url: str) -> bytes:
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=120) as r:
        return r.read()


def ancho(datos: dict[str, dict[str, object]], pie: str = "") -> str:
    """{serie: {año: valor}} → texto CSV ancho con los años ordenados."""
    anios = sorted({a for v in datos.values() for a in v})
    lineas = ["serie," + ",".join(map(str, anios))]
    for clave in sorted(datos):
        lineas.append(clave + "," + ",".join("" if datos[clave].get(a) in (None, "") else str(datos[clave][a]) for a in anios))
    return "\n".join(lineas) + "\n" + (pie + "\n" if pie else "")


# ---------------------------------------------------------------- OIT

def oit(indicador: str) -> str:
    texto = traer(f"https://rplumber.ilo.org/data/indicator/?id={indicador}&ref_area=BOL&format=.csv").decode("utf-8")
    t = pd.read_csv(io.StringIO(texto), dtype=str)
    t = t[t["note_source"].fillna("").str.contains("R1:3513")]  # microdatos armonizados por la OIT
    t = t[t["classif1"].str.fullmatch(r"AGE_5YRBANDS_(Y15-19|Y20-24|Y25-29|YGE15)")]
    elegido: dict[tuple, tuple[str, str]] = {}
    for r in t.itertuples():
        clave = (r.sex.replace("SEX_", ""), r.classif1.replace("AGE_5YRBANDS_", ""), int(r.time))
        if clave not in elegido or r.source.startswith("BA"):
            elegido[clave] = (r.source, r.obs_value)
    datos: dict[str, dict[int, str]] = defaultdict(dict)
    for (sexo, banda, anio), (_, valor) in elegido.items():
        datos[f"{sexo}|{banda}"][anio] = valor
    fuentes = " ".join(f"{a}:{elegido.get(('T', 'YGE15', a), ('-',))[0]}" for a in sorted({k[2] for k in elegido}))
    return ancho(datos, "#fuentes " + fuentes)


# ---------------------------------------------------------------- CEPAL

CORTO = {"Ambos sexos": "T", "Hombres": "M", "Mujeres": "F", "Nacional": "N", "Urbana": "U", "Rural": "R"}


def cepal(indicador: int) -> list[dict]:
    """Filas de Bolivia con las dimensiones decodificadas (nombre de dimensión → nombre del miembro)."""
    j = json.loads(traer(f"https://api-cepalstat.cepal.org/cepalstat/api/v1/indicator/{indicador}/data?lang=es&format=json&in=1"))
    b = j["body"]
    dims = {}
    for d in b["dimensions"]:
        nombres = {m["id"]: m["name"] for m in d.get("members", [])}
        padres = {m["id"]: m.get("parent") for m in d.get("members", [])}
        nombre = d["name"].split("__")[0]
        for sufijo in ("_SAE", "_EH"):
            nombre = nombre.removesuffix(sufijo)
        dims[f"dim_{d['id']}"] = (nombre, nombres, padres)
    filas = []
    for r in b["data"]:
        fila, es_bolivia = {"v": r["value"]}, False
        for k, v in r.items():
            if k in dims:
                nombre, nombres, padres = dims[k]
                fila[nombre] = nombres.get(v, v)
                if str(fila[nombre]).startswith("Bolivia") or str(nombres.get(padres.get(v), "")).startswith("Bolivia"):
                    es_bolivia = True
        if es_bolivia:
            filas.append(fila)
    return filas


def cepal_ancho(filas: list[dict], clave) -> str:
    datos: dict[str, dict[str, object]] = defaultdict(dict)
    for f in filas:
        k = clave(f)
        if k:
            datos[k][f["Años"]] = f["v"]
    return ancho(datos)


def combo(f: dict, area: str = "Área geográfica") -> str | None:
    s, a = CORTO.get(f.get("Sexo")), CORTO.get(f.get(area))
    return f"{s}|{a}" if (s == "T" or a == "N") else None


def cepal_archivos() -> dict[str, str]:
    salida = {}
    f = cepal(3341)
    grupos = {"15 a 24 años": "15 a 24", "25 a 34 años": "25 a 34", "Población total": "total"}
    salida["cepal/3341_pobreza_edad.csv"] = cepal_ancho(f, lambda x: (
        f"{'P' if x['Pobreza extrema y pobreza'] == 'Pobreza' else 'PE'}|{grupos[x['Grupo de edad de la población']]}|{combo(x)}"
        if x["Grupo de edad de la población"] in grupos and combo(x) else None))
    motivos = {"Total jóvenes que no estudian ni están ocupados": "total",
               "Está desempleado (cesante) o busca trabajo por primera vez": "desempleo",
               "Se dedica al trabajo de cuidados no remunerados en el hogar": "cuidados", "Otras razones": "otras"}

    def clave_nini(x):
        e = x["edad_nini"].replace(" años", "").replace("Total (15 a 24)", "15 a 24")
        m = motivos[x["Motivo para no estar ocupado o estudiando"]]
        if not combo(x) or (e != "15 a 24" and m != "total"):
            return None
        return f"{e}|{m}|{combo(x)}"
    salida["cepal/3469_nini_motivo.csv"] = cepal_ancho(cepal(3469), clave_nini)
    etnia = {"Indígena": "indigena", "No indígena ni afrodescendiente": "no_indigena", "Total": "total"}
    salida["cepal/5699_nini_etnia.csv"] = cepal_ancho(cepal(5699), lambda x: f"{etnia[x['Tipo de etnia']]}|{combo(x)}" if combo(x) else None)
    salida["cepal/1219_anios_estudio_15_24.csv"] = cepal_ancho(cepal(1219), combo)

    def clave_asistencia(x):
        g = x["Grandes grupos de edad"]
        if g not in ("13 a 19 años", "20 a 24 años"):
            return None
        q = x["Quintil"].replace("Total quintiles", "total").replace("Quintil ", "Q")
        a = CORTO[x["Área geográfica"]]
        return None if (a != "N" and q != "total") else f"{g.replace(' años', '')}|{q}|{a}"
    salida["cepal/143_asistencia_quintil.csv"] = cepal_ancho(cepal(143), clave_asistencia)
    f = cepal(5338)
    salida["cepal/5338_aporta_prevision.csv"] = cepal_ancho(f, lambda x: (
        f"{grupos[x['Grupo de edad de la población']]}|{combo(x)}" if x["Grupo de edad de la población"] in grupos and combo(x) else None))
    grupos_pea = {"15 a 24 años": "15 a 24", "25 a 34 años": "25 a 34", "Total (15 años y más)": "total"}
    salida["cepal/3343_sin_ingresos.csv"] = cepal_ancho(cepal(3343), lambda x: (
        f"{grupos_pea[x['Grupo edad para participación en la PEA']]}|{combo(x)}"
        if x["Grupo edad para participación en la PEA"] in grupos_pea and combo(x) else None))
    salida["cepal/3267_pensado_migrar.csv"] = cepal_ancho(cepal(3267), lambda x: (
        x["Grupo de edad"].replace(" años de edad", "").replace("Todas las edades", "total")))
    salida["cepal/4789_poblacion_quinquenal.csv"] = cepal_ancho(cepal(4789), lambda x: (
        x["Grupos quinquenales de edad"] if x["Sexo"] == "Ambos sexos" else None))
    return salida


# ---------------------------------------------------------------- UNESCO y ONU

def unesco() -> str:
    codigos = ["CR.3", "CR.3.F", "CR.3.M", "CR.3.RUR", "CR.3.URB", "CR.3.Q1", "CR.3.Q5"]
    url = ("https://api.uis.unesco.org/api/public/data/indicators?" + "&".join(f"indicator={c}" for c in codigos)
           + "&geoUnit=BOL&indicatorMetadata=false&footnotes=false")
    j = json.loads(traer(url))
    datos: dict[str, dict[int, float]] = defaultdict(dict)
    for r in j.get("records", j):
        if r["year"] >= 2000:
            datos[r["indicatorId"]][r["year"]] = round(r["value"], 2)
    return ancho(datos)


def ods(serie: str, filtro, pie: str) -> str:
    j = json.loads(traer(f"https://unstats.un.org/sdgapi/v1/sdg/Series/Data?seriesCode={serie}&areaCode=68&pageSize=2000"))
    datos: dict[str, dict[int, float]] = defaultdict(dict)
    for x in j["data"]:
        clave = f"{x['dimensions'].get('Age')}|{x['dimensions'].get('Sex')}"
        if filtro(clave):
            datos[clave][int(x["timePeriodStart"])] = x["value"]
    return ancho(datos, pie)


# ---------------------------------------------------------------- UDAPE

DEPARTAMENTOS = ["Chuquisaca", "La Paz", "Cochabamba", "Oruro", "Potosí", "Tarija", "Santa Cruz", "Beni", "Pando"]
NIVELES = ["Inicial", "Primaria", "Secundaria", "Total"]


class _Celdas(HTMLParser):
    """Filas de una tabla HTML como listas de textos de celda (sin expandir rowspan ni colspan)."""

    def __init__(self) -> None:
        super().__init__()
        self.filas: list[list[str]] = []
        self._celda: list[str] | None = None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.filas.append([])
        elif tag in ("td", "th"):
            self._celda = []

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self._celda is not None:
            self.filas[-1].append(" ".join("".join(self._celda).split()))
            self._celda = None

    def handle_data(self, data):
        if self._celda is not None:
            self._celda.append(data)


def udape(cuadro: str, nivel: str | None) -> str:
    """Cuadros del capítulo VII del Dossier 2023 (por departamento, bloques Total / Hombres / Mujeres).

    La fila de Bolivia se llama «Total» dentro de cada bloque.
    """
    html = traer(f"https://www.udape.gob.bo/portales_html/dossierweb2023/htms/CAP07/{cuadro}.htm").decode("windows-1252")
    lector = _Celdas()
    lector.feed(html)
    filas = [f for f in lector.filas if f]
    cab = next(f for f in filas if sum(x[:4].isdigit() and x.startswith("20") for x in f) >= 2)
    i_anio = next(i for i, x in enumerate(cab) if x[:4].isdigit())
    anios = [x[:4] for x in cab[i_anio:]]
    numero = lambda x: x.replace(",", "").replace(".", "", 1).isdigit()
    datos: dict[str, dict[str, str]] = defaultdict(dict)
    bloque, departamento = "", ""
    for f in filas:
        llenos = [x for x in f if x]
        if len(llenos) == 1 and f[0] not in DEPARTAMENTOS:
            bloque = f[0]
            continue
        if f[0] in DEPARTAMENTOS or (f[0] == "Total" and len(llenos) > 1 and (i_anio == 1 or f[1] in NIVELES)):
            departamento = "Bolivia" if f[0] == "Total" else f[0]
            niv, valores = (f[1], f[2:]) if i_anio == 2 else ("-", f[1:])
        elif i_anio == 2 and f[0] in NIVELES:
            niv, valores = f[0], f[1:]
        else:
            continue
        if not any(numero(v) for v in valores) or (nivel and niv != nivel):
            continue
        for a, v in zip(anios, valores):
            if numero(v):
                datos[f"{bloque}|{departamento}"][a] = v.replace(",", "")
    return ancho(datos)


def todos() -> dict[str, str]:
    archivos = {f"oit/{i}.csv": oit(i) for i in ("UNE_TUNE_SEX_AGE_NB_A", "EAP_TEAP_SEX_AGE_NB_A",
                                               "EMP_NIFL_SEX_AGE_NB_A", "EMP_TEMP_SEX_AGE_NB_A")}
    archivos.update(cepal_archivos())
    archivos["unesco/conclusion_secundaria_superior.csv"] = unesco()
    archivos["onu/FB_BNK_ACCSS.csv"] = ods("FB_BNK_ACCSS", lambda k: k in ("15-24|BOTHSEX", "25+|BOTHSEX"),
                                           "#fuente The World Bank (2025), Global Findex Database, vía base de datos mundial de los ODS (indicador 8.10.2)")
    archivos["onu/SH_HIV_INCD.csv"] = ods("SH_HIV_INCD", lambda k: k.startswith("15-24|") or k == "ALLAGE|BOTHSEX",
                                          "#fuente UNAIDS 2025 HIV estimates, vía base de datos mundial de los ODS (indicador 3.3.1), nuevas infecciones por 1.000 personas no infectadas")
    archivos["udape/c070304_abandono_secundaria.csv"] = udape("c070304", "Secundaria")
    archivos["udape/c070302_matricula_secundaria.csv"] = udape("c070302", "Secundaria")
    archivos["udape/c070314_termino_neta_6to_secundaria.csv"] = udape("c070314", None)
    return archivos


def comparar(ruta: Path, nuevo: str) -> str:
    """Compara valores (no texto): la fuente puede escribir 4.0 o 4."""
    if not ruta.exists():
        return "nuevo"
    leer = lambda x: pd.read_csv(x, comment="#", index_col=0).sort_index().round(4)
    viejo, actual = leer(ruta), leer(io.StringIO(nuevo))
    if viejo.shape == actual.shape and viejo.index.equals(actual.index) and viejo.columns.equals(actual.columns) \
            and ((viejo.fillna(-1) - actual.fillna(-1)).abs() < 1e-6).all().all():
        return "igual"
    return f"cambió ({viejo.shape} → {actual.shape})"


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--revisar", action="store_true", help="no escribe: solo informa qué archivos cambiarían")
    a = p.parse_args()
    cambios = 0
    for relativa, texto in todos().items():
        ruta = SALIDA / relativa
        estado = comparar(ruta, texto)
        print(f"{estado:>10}  {relativa}")
        if estado != "igual":
            cambios += 1
            if not a.revisar:
                ruta.parent.mkdir(parents=True, exist_ok=True)
                ruta.write_text(texto, encoding="utf-8")
    print(f"{cambios} archivos {'cambiarían' if a.revisar else 'actualizados'}.")


if __name__ == "__main__":
    main()
