#!/usr/bin/env python3
"""Resume la calidad estadística de cada indicador para la vista.

Para cada indicador de encuesta calcula valores agregados (Bolivia,
departamento, área, sexo y tramo de edad) con un coeficiente de variación
aproximado, y marca los valores poco confiables. Para todos los indicadores
detecta valores en techo o piso y pares redundantes.

Los resultados publicados solo traen el coeficiente de variación (cv) de cada
celda fina (departamento × área × edad × sexo). El cv de un agregado no se
puede obtener exactamente sin los microdatos, así que se aproxima con un
efecto de diseño:

    deff = mediana de (cv² · p²) / (p · (1 − p) / n) en las celdas,
    con un mínimo de 2 para reflejar el muestreo por conglomerados.

    cv_agregado ≈ √(deff · p · (1 − p) / n) / p

Cuando el pipeline se ejecute con microdatos, `cv` se reemplaza por el valor
exacto calculado con el diseño muestral (ver encuestas.py).
"""

from __future__ import annotations

import csv
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd

BASE = Path(__file__).resolve().parent.parent
INDICADORES = BASE / "indicadores"
SALIDA = Path(__file__).resolve().parent / "datos" / "calidad.json"
SALIDA_PANORAMA = Path(__file__).resolve().parent / "datos" / "panorama.json"
LECTURA = BASE / "diccionarios" / "lectura.csv"
MUNICIPIOS = BASE / "diccionarios" / "municipios.csv"

DEFF_MINIMO = 2.5  # percentil 75 del efecto de diseño observado en los agregados exactos de EH y ECE
CV_CONFIABLE = 0.15
CV_PRECAUCION = 0.30
N_MINIMO = 30
DESCRIPTIVOS = {"i005_distribucion_territorial"}
TRAMOS = {"16-18": (16, 18), "19-24": (19, 24), "25-28": (25, 28), "16-24": (16, 24)}
CATEGORICAS_EXCLUIDAS = {
    "gestion", "codigo_departamento", "codigo_municipio", "area", "edad", "sexo",
    "observaciones", "numerador", "denominador", "valor", "cv",
}


def coma(x: float, decimales: int) -> str:
    return f"{x:.{decimales}f}".replace(".", ",")


def nivel(cv: float | None, n: float) -> str:
    if n < N_MINIMO:
        return "insuficiente"
    if cv is None or not math.isfinite(cv):
        return "sin_cv"
    if cv <= CV_CONFIABLE:
        return "confiable"
    if cv <= CV_PRECAUCION:
        return "precaucion"
    return "no_confiable"


def deff_indicador(datos: pd.DataFrame) -> float:
    p = datos["valor"] / 100
    n = datos["observaciones"]
    validas = (p > 0) & (p < 1) & datos["cv"].notna() & (n >= 5)
    if validas.sum() < 10:
        return DEFF_MINIMO
    deff = ((datos["cv"] * p) ** 2 / (p * (1 - p) / n))[validas]
    return float(max(DEFF_MINIMO, deff.median()))


def agregar(grupo: pd.DataFrame, deff: float) -> dict:
    num = grupo["numerador"].sum()
    den = grupo["denominador"].sum()
    n = float(grupo["observaciones"].sum())
    if den <= 0:
        return {"valor": None, "cv": None, "n": n, "nivel": "insuficiente"}
    p = num / den
    cv = math.sqrt(deff * p * (1 - p) / n) / p if 0 < p and n > 0 else None
    return {
        "valor": round(100 * p, 2),
        "cv": None if cv is None else round(cv, 3),
        "n": int(n),
        "nivel": nivel(cv, n) if p < 1 else ("confiable" if n >= N_MINIMO else "insuficiente"),
    }


def dato_exacto(fila: pd.Series) -> dict:
    n = float(fila["observaciones"])
    valor = None if pd.isna(fila["valor"]) else float(fila["valor"])
    cv = None if pd.isna(fila["cv"]) else float(fila["cv"])
    return {
        "valor": None if valor is None else round(valor, 2),
        "cv": None if cv is None else round(cv, 3),
        "n": int(n),
        "nivel": nivel(cv, n) if valor not in (None, 100.0) else ("confiable" if n >= N_MINIMO else "insuficiente"),
        "exacto": True,
    }


def bloques_exactos(agregados: pd.DataFrame, categoria: str | None) -> dict:
    """Arma, por gestión y categoría, los agregados calculados con el diseño muestral."""

    salida: dict = {}
    for (gestion, *resto), grupo in agregados.groupby(["gestion", *([categoria] if categoria else [])]):
        clave = str(resto[0]) if categoria else "_"
        bloque = {"bolivia": None, "departamento": {}, "area": {}, "sexo": {}}
        for _, fila in grupo.iterrows():
            dato = dato_exacto(fila)
            if fila["nivel"] == "bolivia":
                bloque["bolivia"] = dato
            else:
                codigo = str(fila["clave"]).removesuffix(".0")
                bloque[fila["nivel"]][codigo] = dato
        salida.setdefault(clave, {})[str(int(gestion))] = bloque
    return salida


def resumir_encuesta(datos: pd.DataFrame, categoria: str | None) -> dict:
    deff = deff_indicador(datos)
    salida = {"deff": round(deff, 2), "categoria": categoria, "grupos": {}}
    categorias = [None] if not categoria else sorted(datos[categoria].dropna().astype(str).unique())
    for valor_cat in categorias:
        sub = datos if valor_cat is None else datos[datos[categoria].astype(str) == valor_cat]
        clave = valor_cat or "_"
        bloque = {"bolivia": agregar(sub, deff), "departamento": {}, "area": {}, "sexo": {}, "edad": {}}
        for codigo, g in sub.groupby("codigo_departamento"):
            bloque["departamento"][str(int(codigo))] = agregar(g, deff)
        for dim in ("area", "sexo"):
            for valor, g in sub.groupby(dim):
                bloque[dim][str(valor)] = agregar(g, deff)
        if "edad" in sub:
            for tramo, (a, b) in TRAMOS.items():
                g = sub[sub["edad"].between(a, b)]
                if len(g):
                    bloque["edad"][tramo] = agregar(g, deff)
        salida["grupos"][clave] = bloque
    return salida


def serie_encuesta(todos: pd.DataFrame, categoria: str | None) -> dict:
    """Valor de Bolivia y de cada departamento por gestión, con su precisión."""

    serie: dict = {}
    for gestion, datos in todos.groupby("gestion"):
        deff = deff_indicador(datos)
        categorias = [None] if not categoria else sorted(datos[categoria].dropna().astype(str).unique())
        for valor_cat in categorias:
            sub = datos if valor_cat is None else datos[datos[categoria].astype(str) == valor_cat]
            bloque = serie.setdefault(valor_cat or "_", {})
            bloque[str(int(gestion))] = {
                "bolivia": agregar(sub, deff),
                "departamento": {
                    str(int(codigo)): agregar(g, deff)
                    for codigo, g in sub.groupby("codigo_departamento")
                },
            }
    return serie


def cambio(serie: dict, clave=None) -> dict | None:
    """Compara la primera y la última gestión con una prueba al 95%."""

    anios = sorted(a for a in serie if (serie[a].get("bolivia") or {}).get("nivel") != "insuficiente")
    if len(anios) < 2:
        return None
    a = serie[anios[0]] if clave is None else serie[anios[0]]["departamento"].get(clave)
    b = serie[anios[-1]] if clave is None else serie[anios[-1]]["departamento"].get(clave)
    if clave is None:
        a, b = a["bolivia"], b["bolivia"]
    if not a or not b or a.get("valor") is None or b.get("valor") is None:
        return None
    if a.get("cv") is None or b.get("cv") is None:
        return None
    se = math.sqrt((a["cv"] * a["valor"]) ** 2 + (b["cv"] * b["valor"]) ** 2)
    diferencia = b["valor"] - a["valor"]
    return {
        "desde": int(anios[0]),
        "hasta": int(anios[-1]),
        "diferencia": round(diferencia, 1),
        "significativo": bool(se and abs(diferencia) > 1.96 * se),
    }


def escala(ficha: dict) -> int:
    """100 para porcentajes; 10.000 para tasas por 10.000 (registros administrativos)."""
    return int(ficha.get("escala", 100))


def valor_nacional_censo(datos: pd.DataFrame, factor: int = 100) -> float | None:
    if {"numerador", "denominador"} <= set(datos.columns) and len(datos.columns) <= 9:
        den = datos["denominador"].sum()
        return round(factor * datos["numerador"].sum() / den, 2) if den else None
    return None


def serie_registro(todos: pd.DataFrame, factor: int) -> dict:
    """Serie anual de Bolivia y cada departamento para registros administrativos (sin margen de error)."""
    serie = {}
    for gestion, datos in todos.groupby("gestion"):
        dep = (datos["codigo_departamento"].astype(int) if "codigo_departamento" in datos
               else datos["codigo_municipio"].astype(int) // 10000)
        g = datos.assign(_d=dep).groupby("_d")[["numerador", "denominador"]].sum()
        den = datos["denominador"].sum()
        serie[str(int(gestion))] = {
            "bolivia": {"valor": round(factor * datos["numerador"].sum() / den, 2) if den else None,
                        "n": int(datos["numerador"].sum()), "nivel": None},
            "departamento": {str(int(c)): {"valor": round(factor * f.numerador / f.denominador, 2), "n": int(f.numerador), "nivel": None}
                             for c, f in g.iterrows() if f.denominador > 0},
        }
    return {"_": serie}


MEDIDAS = {"gestion", "numerador", "denominador", "valor"}


def es_nacional(ficha: dict) -> bool:
    """Series que solo existen para Bolivia (organismos internacionales): una fila por año y desagregación."""
    return ficha.get("nivel") == "nacional"


def totales_nacionales(todos: pd.DataFrame, ficha: dict) -> pd.Series:
    """Valor de Bolivia por año (la fila con todas las desagregaciones en «total»), sin los años proyectados."""
    dims = [c for c in todos.columns if c not in MEDIDAS]
    tot = todos[(todos[dims].astype(str) == "total").all(axis=1)] if dims else todos
    serie = tot.set_index("gestion")["valor"].sort_index()
    if ficha.get("proyeccion_desde"):
        serie = serie[serie.index < int(ficha["proyeccion_desde"])]
    return serie


def brechas_nacionales(todos: pd.DataFrame, anio: int) -> dict:
    """Diferencia mujer − hombre y rural − urbana en el último año, con las demás desagregaciones en total."""
    dims = [c for c in todos.columns if c not in MEDIDAS]
    datos = todos[todos["gestion"] == anio]
    salida = {}
    for dim, (a, b) in {"area": ("rural", "urbana"), "sexo": ("mujer", "hombre")}.items():
        if dim not in dims:
            continue
        otras = [c for c in dims if c != dim]
        sub = datos[(datos[otras].astype(str) == "total").all(axis=1)] if otras else datos
        va, vb = sub.loc[sub[dim] == a, "valor"], sub.loc[sub[dim] == b, "valor"]
        if len(va) and len(vb):
            salida[dim] = {"diferencia": round(float(va.iloc[0] - vb.iloc[0]), 1), "confiable": True}
    return salida


def perfil_departamental(datos: pd.DataFrame, factor: int = 100) -> pd.Series | None:
    if not {"numerador", "denominador"} <= set(datos.columns):
        return None
    if [c for c in datos.columns if c not in CATEGORICAS_EXCLUIDAS]:
        return None
    if "codigo_departamento" in datos:
        clave = datos["codigo_departamento"].astype(int)
    elif "codigo_municipio" in datos:
        clave = datos["codigo_municipio"].astype(int) // 10000
    else:
        return None
    g = datos.assign(_d=clave).groupby("_d")[["numerador", "denominador"]].sum()
    return factor * g["numerador"] / g["denominador"]


def tabla_simple(datos: pd.DataFrame) -> bool:
    return {"numerador", "denominador"} <= set(datos.columns) and not [
        c for c in datos.columns if c not in CATEGORICAS_EXCLUIDAS
    ]


def construir_panorama(calidad: dict, nombres: dict) -> dict:
    """Una fila por indicador con lo que necesita una autoridad para priorizar."""

    lectura = pd.read_csv(LECTURA).set_index("slug")
    filas = []
    for carpeta in sorted(INDICADORES.glob("i*_*")):
        slug = carpeta.name
        if slug not in lectura.index:
            continue
        datos = pd.read_csv(carpeta / "resultados.csv")
        ficha = json.loads((carpeta / "ficha.json").read_text(encoding="utf-8"))
        extras_ficha = {k: ficha[k] for k in ("fuente_corta", "unidad_corta", "credito", "unidad_medida") if ficha.get(k)}
        if es_nacional(ficha):
            serie_bo = totales_nacionales(datos, ficha)
            ultimo = int(serie_bo.index.max())
            filas.append({
                "slug": slug,
                "nombre": lectura.loc[slug, "nombre_corto"],
                "polaridad": int(lectura.loc[slug, "polaridad"]),
                "temas": ficha.get("temas", []),
                "fuente": ficha["fuente"],
                "gestion": ultimo,
                "encuesta": False,
                "escala": 100,
                "registro": False,
                "nacional": True,
                "bolivia": round(float(serie_bo.iloc[-1]), 2),
                "personas": None,
                "departamentos": {},
                "brechas": brechas_nacionales(datos, ultimo),
                "avisos": [],
                "cambio": None,
                **extras_ficha,
            })
            continue
        if not tabla_simple(datos):
            continue
        datos = datos[datos["gestion"] == datos["gestion"].max()].copy()
        serie = calidad[slug].get("serie", {}).get("_")
        if "codigo_departamento" in datos:
            datos["_d"] = datos["codigo_departamento"].astype(int)
        else:
            datos["_d"] = datos["codigo_municipio"].astype(int) // 10000
        encuesta = calidad[slug].get("encuesta", {}).get("grupos", {}).get("_")
        factor = escala(ficha)

        def valor(sub: pd.DataFrame) -> float | None:
            den = sub["denominador"].sum()
            return round(factor * sub["numerador"].sum() / den, 2) if den else None

        departamentos = {}
        for codigo, g in datos.groupby("_d"):
            dato = {"valor": valor(g)}
            if encuesta:
                celda = encuesta["departamento"].get(str(codigo), {})
                dato["nivel"] = celda.get("nivel")
                # Margen de error al 95%, en puntos: sirve para no llamar «peor» o «mejor»
                # a una diferencia que puede deberse solo a la muestra.
                if celda.get("cv") is not None and dato["valor"] is not None:
                    dato["margen"] = round(1.96 * celda["cv"] * dato["valor"], 1)
            if serie:
                dato["cambio"] = cambio(serie, str(codigo))
            departamentos[str(codigo)] = dato
        brechas = {}
        for dim, (a, b) in {"area": ("rural", "urbana"), "sexo": ("mujer", "hombre")}.items():
            if dim not in datos:
                continue
            va, vb = valor(datos[datos[dim] == a]), valor(datos[datos[dim] == b])
            if va is not None and vb is not None:
                nivel_a = encuesta[dim].get(a, {}).get("nivel") if encuesta else "confiable"
                nivel_b = encuesta[dim].get(b, {}).get("nivel") if encuesta else "confiable"
                brechas[dim] = {
                    "diferencia": round(va - vb, 1),
                    "confiable": nivel_a in ("confiable", "precaucion") and nivel_b in ("confiable", "precaucion"),
                }
        filas.append({
            "slug": slug,
            "nombre": lectura.loc[slug, "nombre_corto"],
            "polaridad": int(lectura.loc[slug, "polaridad"]),
            "temas": ficha.get("temas", []),
            "fuente": ficha["fuente"],
            "gestion": int(datos["gestion"].max()),
            "encuesta": bool(encuesta),
            "escala": factor,
            "registro": "SNIS" in ficha["fuente"],
            "bolivia": valor(datos),
            "personas": None if encuesta else int(datos["numerador"].sum()),
            "departamentos": departamentos,
            "brechas": brechas,
            "avisos": [a["tipo"] for a in calidad[slug]["avisos"]],
            "cambio": cambio(serie) if serie else None,
            **extras_ficha,
        })
    return {"indicadores": filas}


def main() -> None:
    calidad: dict[str, dict] = {}
    perfiles: dict[str, pd.Series] = {}
    nombres: dict[str, str] = {}
    temas: dict[str, set] = {}
    for carpeta in sorted(INDICADORES.glob("i*_*")):
        ficha = json.loads((carpeta / "ficha.json").read_text(encoding="utf-8"))
        todos = pd.read_csv(carpeta / "resultados.csv")
        datos = todos[todos["gestion"] == todos["gestion"].max()].copy()
        slug = carpeta.name
        nombres[slug] = ficha["nombre"]
        temas[slug] = set(ficha.get("temas", []))
        entrada: dict = {"gestiones": sorted(int(g) for g in todos["gestion"].unique())}
        if escala(ficha) != 100:
            entrada["escala"] = escala(ficha)
        if es_nacional(ficha):
            serie_bo = totales_nacionales(todos, ficha)
            entrada["nacional"] = True
            if len(serie_bo) > 1:
                entrada["serie"] = {"_": {str(int(g)): {"bolivia": {"valor": round(float(v), 2), "n": None, "nivel": None},
                                                       "departamento": {}} for g, v in serie_bo.items()}}
            entrada["avisos"] = []
            calidad[slug] = entrada
            continue
        es_encuesta = {"observaciones", "numerador", "denominador", "cv"} <= set(datos.columns)
        if es_encuesta:
            extras = [c for c in datos.columns if c not in CATEGORICAS_EXCLUIDAS]
            categoria = extras[0] if extras else None
            entrada["encuesta"] = resumir_encuesta(datos, categoria)
            if todos["gestion"].nunique() > 1:
                entrada["serie"] = serie_encuesta(todos, categoria)
            ruta_agregados = carpeta / "agregados.csv"
            if ruta_agregados.exists():
                agregados = pd.read_csv(ruta_agregados)
                columnas_estandar = {"gestion", "nivel", "clave", "observaciones", "numerador",
                                     "denominador", "valor", "cv", *([categoria] if categoria else [])}
                if set(agregados.columns) == columnas_estandar:
                    exactos = bloques_exactos(agregados, categoria)
                    ultima = str(int(todos["gestion"].max()))
                    for clave, por_anio in exactos.items():
                        actual = entrada["encuesta"]["grupos"].get(clave)
                        if actual and ultima in por_anio:
                            # La edad por tramos sigue siendo aproximada.
                            actual.update({k: v for k, v in por_anio[ultima].items() if v})
                    entrada["encuesta"]["exacto"] = True
                    if len(next(iter(exactos.values()))) > 1:
                        entrada["serie"] = {
                            clave: {anio: {"bolivia": b["bolivia"], "departamento": b["departamento"]}
                                    for anio, b in por_anio.items()}
                            for clave, por_anio in exactos.items()
                        }
            nacional = entrada["encuesta"]["grupos"].get("_", {}).get("bolivia", {}).get("valor")
            celdas = datos.dropna(subset=["cv"])
            entrada["celdas"] = {
                "total": int(len(datos)),
                "cv_mayor_30": int((celdas["cv"] > CV_PRECAUCION).sum()),
                "sin_cv": int(datos["cv"].isna().sum()),
            }
        else:
            nacional = valor_nacional_censo(datos, escala(ficha))
            if todos["gestion"].nunique() > 1 and tabla_simple(todos) and ({"codigo_municipio", "codigo_departamento"} & set(todos)):
                entrada["serie"] = serie_registro(todos, escala(ficha))
        avisos = []
        perfil = perfil_departamental(datos, escala(ficha))
        rango = None if perfil is None else float(perfil.max() - perfil.min())
        if (
            nacional is not None
            and escala(ficha) == 100
            and rango is not None
            and ((nacional >= 95 and rango < 5) or (nacional <= 5 and rango < 2))
        ):
            avisos.append({
                "tipo": "techo" if nacional >= 95 else "piso",
                "texto": (
                    f"El valor nacional es {coma(nacional, 1)}% y entre departamentos la diferencia "
                    f"máxima es de {coma(rango, 1)} puntos. Sirve como dato nacional, pero distingue "
                    "poco entre territorios."
                ),
            })
        if slug in DESCRIPTIVOS:
            avisos = []
        if {"numerador", "denominador"} <= set(datos.columns):
            con_base = datos[datos["denominador"] > 0]
            if len(con_base) and (
                (con_base["numerador"] >= con_base["denominador"]).all()
                or (con_base["numerador"] == 0).all()
            ):
                avisos = [a for a in avisos if a["tipo"] not in ("techo", "piso")]
                avisos.append({
                    "tipo": "revisar_calculo",
                    "texto": "Todas las celdas valen "
                             + ("100%" if (con_base["numerador"] > 0).any() else "0%")
                             + ": el numerador coincide con el denominador o es cero en todos los casos. "
                             "Probablemente hay un error en el filtro del cálculo y el resultado no debe usarse.",
                })
        entrada["avisos"] = avisos
        if perfil is not None and len(perfil) == 9:
            perfiles[slug] = perfil
        calidad[slug] = entrada

    # Pares redundantes: mismos temas y perfil departamental casi idéntico.
    slugs = list(perfiles)
    matriz = pd.DataFrame(perfiles)
    correl = matriz.corr()
    for i, a in enumerate(slugs):
        for b in slugs[i + 1:]:
            r = correl.loc[a, b]
            if r >= 0.97 and temas[a] & temas[b]:
                diferencia = float((matriz[a] - matriz[b]).abs().mean())
                if diferencia < 10:
                    for x, y in ((a, b), (b, a)):
                        calidad[x]["avisos"].append({
                            "tipo": "redundante",
                            "con": y,
                            "texto": f"Ordena a los departamentos casi igual que «{nombres[y]}» "
                                     f"(correlación {coma(r, 2)}). Para comparar territorios aportan casi la misma información.",
                        })

    SALIDA.parent.mkdir(exist_ok=True)
    SALIDA_PANORAMA.write_text(json.dumps(construir_panorama(calidad, nombres), ensure_ascii=False,
                                          separators=(",", ":")), encoding="utf-8")
    SALIDA.write_text(json.dumps({
        "criterios": {
            "cv_confiable": CV_CONFIABLE,
            "cv_precaucion": CV_PRECAUCION,
            "n_minimo": N_MINIMO,
            "deff_minimo": DEFF_MINIMO,
        },
        "indicadores": calidad,
    }, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    n_avisos = sum(len(v["avisos"]) for v in calidad.values())
    print(f"{len(calidad)} indicadores; {n_avisos} avisos; escrito {SALIDA}")


if __name__ == "__main__":
    main()
