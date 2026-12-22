# Cambios

Las versiones usan el formato `AAAA.MM.n`. Cada versión congela los resultados publicados: si una cifra cambia, cambia la versión y se explica aquí.

## 2026.12.3 (18 de diciembre de 2026)

Ninguna cifra de los 160 indicadores anteriores cambia. Se agregan 19 indicadores de fuentes nuevas, casi todos con series de 10 a 25 años, y el sitio acepta series que solo existen para Bolivia en su conjunto.

### Agregado

- **Mapeo de fuentes** en `fuentes_externas/README.md`: qué series de jóvenes publican para Bolivia el Estado (UDAPE, Ministerio de Educación, Ministerio de Salud) y los organismos internacionales (OIT, CEPAL, UNESCO, ONU, Banco Mundial), cuáles se usan y por qué otras quedaron fuera. Las tablas descargadas se guardan en esa carpeta; `externas.py` las lee y `herramientas/descargar_externas.py` las vuelve a descargar. El workflow «Revisar fuentes externas» las compara cada mes con la fuente y abre un issue si cambiaron.
- **Por departamento (UDAPE, datos del Ministerio de Educación):**
  - `i161_abandono_secundaria_departamentos`: abandono en secundaria, 2000–2022, por sexo. Bajó de 8,1% a 2,7%.
  - `i162_termino_secundaria_departamentos`: término de sexto de secundaria a la edad teórica, 2012–2022 (de 29% a 44%); Pando 24%, La Paz 54%.
- **Por municipio (SNIS), adolescentes de 15 a 19 años, 2015–2025:**
  - `i163_hechos_transito_adolescentes`: 34 atenciones por cada 10.000 en 2025.
  - `i164_violencia_sexual_adolescentes`: atenciones por violencia sexual (con mucho subregistro).
  - `i165_anticoncepcion_adolescentes`: nuevas usuarias de anticonceptivos, 989 por cada 10.000 mujeres de esa edad en 2025.
- **Series nacionales:**
  - OIT: `i166_desempleo_juvenil_oit` (15 a 29 años, 2008–2025) e `i167_informalidad_juvenil_oit` (93% del empleo joven es informal).
  - CEPAL: `i168_pobreza_jovenes_cepal` (de 58,8% en 2001 a 34,4% en 2025), `i169_pobreza_extrema_jovenes_cepal`, `i170_no_estudian_ni_ocupados_cepal` (con el motivo y la pertenencia indígena), `i171_anios_estudio_15_24_cepal`, `i172_asistencia_educativa_quintil_cepal`, `i173_aporte_pensiones_jovenes_cepal` (4,2% de los ocupados de 15 a 24 aporta a la jubilación), `i174_sin_ingresos_propios_cepal`, `i175_intencion_migrar_jovenes` (Latinobarómetro: 42% de los jóvenes de 18 a 29 pensó en emigrar en 2024) e `i176_peso_juventud_proyeccion` (los jóvenes de 15 a 29 llegaron a su máximo en 2015, con 28,3% de la población, y bajarán a 22,9% en 2050).
  - UNESCO: `i177_conclusion_secundaria_unesco` (ODS 4.1.2, de 44,7% en 2000 a 86,9% en 2025, con el quintil más pobre y el más rico).
  - ONUSIDA: `i178_nuevas_infecciones_vih_15_24`. Banco Mundial: `i179_cuenta_financiera_jovenes` (Global Findex).
- El catálogo tiene un gráfico nuevo de series largas (`serie_nacional`) con líneas por sexo, área, nivel de ingreso, edad o motivo, y marca los años proyectados. Las series nacionales no aparecen en el mapa; sí en las tarjetas por tema y en la tabla «¿Qué mejora y qué empeora?».
- Las fichas aceptan `nivel: "nacional"`, `fuente_corta`, `unidad_corta`, `credito` y `proyeccion_desde`. Los controles de calidad aceptan años de 1950 a 2100 en las series nacionales y comprueban que cada año tenga la fila de Bolivia.


### Sitio: los datos primero (sin cambios en las cifras)

- **Portada:** abre con un buscador de municipio o departamento y cuatro cifras que cambian el mapa. El logo animado pasa al cierre de la página y se arma una sola vez.
- **Mapa plano por defecto** (`componentes/mapa2d.js`), con los nombres y valores de cada departamento a la vista. El mapa 3D sigue disponible y su librería se descarga solo cuando alguien lo abre.
- **Por departamento** es ahora un gráfico: cada fila pone a los nueve departamentos según su distancia al promedio de Bolivia. La tabla completa queda como opción.
- **Margen de error:** en «Por departamento», una diferencia solo se llama «peor» o «mejor» si pasa de un punto y, en encuestas, del margen de error al 95%. `panorama.json` incluye el campo `margen`, estimado con el coeficiente de variación de cada departamento.
- **Enlaces que recuerdan lo elegido:** `datos.html?ind=i078&nivel=departamento&t=4` y `panorama.html?depto=4&tema=…&vista=tabla`.
- **Celular:** menú con las ocho secciones; Evidencia, Datos abiertos e Índice muestran lo principal y el resto se abre con un botón. Al imprimir, los apartados plegados se abren solos.
- **Color con significado:** se quitaron las franjas de color, los degradados y los halos decorativos.
- **Letra más formal:** Source Serif 4 en títulos y cifras, Source Sans 3 en el texto. Se define una sola vez en `vista/tema.css` y los archivos están en `vista/assets/letras`, con su licencia libre; el sitio ya no pide letras a Google.

### Sitio: accesibilidad, diseño y textos (sin cambios en las cifras)

Revisión con las reglas de Impeccable (auditoría, unificar, simplificar y aclarar) y de la skill de visualización de datos.

- **Accesibilidad:** las 9 páginas pasan sin errores la revisión automática axe-core (WCAG 2.1 AA), en modo claro y oscuro, en computadora y celular. Se agregó un enlace «Saltar al contenido», la región principal (`main`) en todas las páginas, nombres para los selectores, tablas anchas que se recorren con el teclado, un solo título principal por página y foco visible del mismo estilo en todo el sitio.
- **Contraste:** las cifras grandes ya no van en amarillo sobre blanco en modo claro; los textos de estado (mejora, empeora, precisión) usan colores con contraste de al menos 4,5:1 en cada modo.
- **Diseño unificado:** `tema.css` define los colores de texto por función y un solo estilo de botones, chips y foco para todas las páginas. Evidencia usa la hoja de Inicio en vez de una copia propia de 160 líneas. Las fuentes se cargan en paralelo desde el `<head>`.
- **Gráfico de series nacionales:** paleta categórica validada para daltonismo en ambos modos, guía vertical con los valores de todas las líneas al pasar el cursor o con las flechas del teclado, tabla de datos desplegable, rejilla continua y etiquetas en color de texto.
- **Metodología:** lo esencial primero, en cuatro puntos con enlaces; los detalles técnicos quedan en desplegables al final. La versión y la fecha se leen de los datos publicados, así no quedan desactualizadas.
- **Ficha técnica:** una sola lista, de lo general (qué mide, a quiénes cubre, fuente) a lo técnico (definición y cálculo), sin desplegables dentro de desplegables.
- **Mapa y su leyenda:** una sola escala de color (`componentes/escala_mapa.js`) para el mapa 3D y el histograma, validada para daltonismo en los dos modos. El punto medio («como Bolivia») es gris; en modo oscuro la escala se ajusta al fondo y se repinta al cambiar de modo. El histograma tiene 2 px entre barras, la línea de Bolivia con su nombre y valor, un globo al pasar el cursor, un resumen en palabras para lectores de pantalla, y los puntos de los departamentos se eligen también con el teclado.
- **Tendencias de la tabla de Inicio:** la línea va en gris y solo el último año lleva el color del grupo; la escala vertical tiene un alto mínimo para que un cambio pequeño no parezca un salto.
- **Textos:** los mensajes de error dicen qué falló y cómo resolverlo, y las listas vacías sugieren el siguiente paso. Si los datos de una página no cargan, aparece un aviso con un botón para volver a cargar.

## 2026.12.2 (17 de diciembre de 2026)

Ninguna cifra de los indicadores anteriores cambia. Se agregan 2 indicadores y datos de participación política.

### Agregado

- `i159_primaria_completa_15_24_censos`: personas de 15 a 24 años con primaria completa en los Censos 2012 y 2024, por municipio. Es la primera comparación entre censos del Observatorio. Fuente: indicadores ODS del INE recopilados por M. Foronda ([mauforonda/ods-cpv](https://github.com/mauforonda/ods-cpv)); `ods_cpv.py` los lee. Del mismo repositorio se descartó «mujeres de 20 a 24 años con su primer hijo antes de los 20»: vale 0 en todos los municipios en 2012 y tiene valores inverosímiles en 2024.
- `i160_abandono_secundaria_unidades`: abandono escolar en colegios de secundaria por municipio, gestión 2026 (preliminar), con datos del Ministerio de Educación recopilados por M. Foronda ([mauforonda/unidades_educativas_bolivia](https://github.com/mauforonda/unidades_educativas_bolivia)). `rue.py` ubica cada colegio en su municipio por sus coordenadas.
- `herramientas/participacion.py` y `vista/datos/participacion.json`: edad de las candidaturas titulares a la Asamblea Legislativa en 2014, 2019 y 2025 y de los electos en 2025 ([mauforonda/elecciones2025](https://github.com/mauforonda/elecciones2025)). La prioridad «Participación que decide» usa estas cifras: 6,7% de las candidaturas de 2025 tenían de 18 a 28 años (9,9% en 2019) y 8 de 163 legisladores titulares electos.
- `herramientas/vigilar_ine.py` y el workflow «Vigilar publicaciones del INE»: cada lunes revisan el catálogo de documentos del INE ([mauforonda/catalogo-ine](https://github.com/mauforonda/catalogo-ine)) y el Archivo Nacional de Datos (ANDA), y abren un issue en GitHub si hay datos nuevos de la Encuesta de Hogares, la Encuesta Continua de Empleo, la EDSA, los censos o la pobreza.

## 2026.12.1 (17 de diciembre de 2026)

Ninguna cifra de los 152 indicadores anteriores cambia. Se agregan 6 indicadores de una fuente nueva.

### Agregado

- **Nueva fuente: registros del Sistema Nacional de Información en Salud (SNIS)** del Ministerio de Salud y Deportes, ordenados por Mauricio Foronda en [mauforonda/snis](https://github.com/mauforonda/snis). `snis.py` los lee desde una copia local o los descarga de ese repositorio. Son registros administrativos: cuentan atenciones en establecimientos de salud, no prevalencias, y el municipio es el del establecimiento.
- **Embarazo adolescente, por municipio:**
  - `i153_embarazo_adolescente_control_prenatal`: embarazadas menores de 20 años entre las que inician control prenatal, 2015 a 2025. Bajó de 21,3% a 12,7%.
  - `i154_partos_adolescentes`: partos de madres menores de 20 años, 2024 y 2025 (12,6% en 2025).
- **Salud mental de adolescentes de 15 a 19 años, tasas por 10.000, por municipio y sexo:**
  - `i155_depresion_adolescentes` e `i156_ansiedad_adolescentes`: casos nuevos atendidos, 2020 a 2025. Los años 2015 a 2018 del SNIS tienen saltos inverosímiles en esta edad y no se usan.
  - `i157_lesiones_autoinfligidas_adolescentes` e `i158_consumo_sustancias_adolescentes`: 2024 y 2025.
- El sitio, los reportes, los gráficos y el catálogo aceptan tasas por 10.000 (`"escala": 10000` en la ficha) y series anuales de registros administrativos.

## 2026.12.0 (17 de diciembre de 2026)

Ninguna cifra de los indicadores cambia respecto de 2026.11.0.

### Agregado

- **Índice y prioridades:** nueva pestaña con el Índice de Progreso de la Juventud 2020 y 2024 (Save the Children Bolivia e IISEC-UCB) para Bolivia y cada departamento, sus dimensiones, componentes e indicadores, y las ocho prioridades de política pública. Datos en `vista/datos/ipj.json` y `vista/datos/prioridades.json`.
- **Reporte por territorio:** `reporte.html` arma el reporte de situación de cualquier municipio o departamento, listo para imprimir o guardar en PDF, con la descarga de sus datos en CSV. Se abre desde la ficha de cada territorio en el mapa.
- **Datos abiertos:** nueva pestaña para descargar cada indicador (CSV y ficha), los resúmenes por departamento y por municipio, un libro de Excel y el paquete completo en ZIP, con licencia CC BY 4.0. `vista/construir_abiertos.py` los genera en cada publicación.
- **Controles de calidad:** `validar.py` revisa en cada publicación las fichas, los códigos, las filas repetidas, la coherencia de porcentajes, numeradores y denominadores, la población del Censo 2024 y los datos del sitio. También impide publicar cifras que cambiaron sin subir la versión, comparándolas con las huellas guardadas en `cifras_congeladas.json`. Si un control falla, la publicación se detiene. La página de Metodología muestra el resultado de la última revisión.
- **Gráficos para informes:** `herramientas/graficos.py` genera gráficos en PNG o SVG con el estilo de los reportes de la Dirección (por departamento, brechas por sexo y área, evolución 2021–2025 con su margen de error y mapa municipal), a partir de los mismos datos del sitio. Se publican en Datos abiertos, uno por gráfico y en un ZIP.
- **Fecha de actualización:** todas las páginas muestran la versión de los datos y la fecha de la última actualización (`vista/datos/version.json`). La página de Metodología incluye el calendario de actualización de cada fuente (`vista/datos/calendario.json`).

## 2026.11.0 (30 de noviembre de 2026)

### Agregado

- **Series de tiempo 2021–2025** para los 28 indicadores de la Encuesta de Hogares y los de la Encuesta Continua de Empleo (cuarto trimestre), con los factores de expansión reajustados por el INE (revisión 2025). Antes de agregar años anteriores, el código recalcula 2025 y solo continúa si reproduce exactamente la cifra publicada. Ver `docs/series.md`.
- `armonizacion_eh.py` y `armonizacion_ece.py`: equivalencias de preguntas y códigos entre años. `series.py`: cálculo y validación de las series.
- La página muestra la evolución de cada indicador con su rango probable y dice si el cambio supera el margen de error. El panorama por departamento incluye el cambio entre el primer y el último año.
- `agregados.py` y `agregados.csv`: estimaciones de Bolivia, departamento, área y sexo con el coeficiente de variación exacto del diseño muestral, para la EH y la ECE de 2021 a 2025.
- Precisión de las encuestas en la página: cada indicador de encuesta muestra el valor de Bolivia, de cada departamento, área, sexo y tramo de edad con su rango probable al 95% y una etiqueta de confiabilidad (confiable, usar con cautela, no confiable, muestra insuficiente). En la tabla de resultados, los cv mayores a 0,30 se marcan en rojo.
- Selector de edad (16–28, 16–24, 25–28, 16–18, 19–24) para los gráficos de todos los indicadores que tienen la edad desagregada. El tramo 16–24 permite comparar con la definición de Naciones Unidas (15–24), salvo por la edad 15, que los cálculos actuales no incluyen.
- Avisos automáticos por indicador: valores en techo o piso, pares redundantes y posibles errores de cálculo.
- Página "Panorama para decidir": por departamento, los indicadores ordenados según cuánto se alejan del promedio de Bolivia, con brechas rural–urbana y mujeres–hombres.
- Página "Fuentes, versión y cita", `CITATION.cff` y este registro de cambios.
- `docs/fuentes_y_bases.md`: periodo, población y totales de cada fuente, y cómo combinarlas.
- El repositorio de datos se declara en `vista/index.html` (`<meta name="repositorio">`), para que una copia institucional lea sus propios archivos.

### Corregido

- `i140_victimizacion_delictiva` excluía "otros hechos delictivos" (código 7) aunque su definición los incluye, e incluía la violencia familiar, que solo se pregunta desde 2025. Ahora cuenta los códigos 1 a 5 y 7. Bolivia 2025: de 14,5% a 14,3%.

### Problemas detectados (sin corregir todavía)

- `i101_falta_atencion_problema_salud` vale 100% en todas las celdas: el numerador coincide con el denominador. El filtro de `HS03_0035_V` debe revisarse con los microdatos de la EDSA 2023. Hasta entonces, la página lo marca como "Revisar cálculo" y el panorama lo excluye.
