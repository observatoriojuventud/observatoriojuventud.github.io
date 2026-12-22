// Lectura mínima de TopoJSON, compartida por el mapa plano y el mapa 3D.
function decodificarArcos(topo) {
  const [sx, sy] = topo.transform?.scale ?? [1, 1];
  const [tx, ty] = topo.transform?.translate ?? [0, 0];
  return topo.arcs.map(arco => {
    let x = 0, y = 0;
    return arco.map(([dx, dy]) => {
      x += dx; y += dy;
      return topo.transform ? [x * sx + tx, y * sy + ty] : [dx, dy];
    });
  });
}

function anillo(arcos, indices) {
  const puntos = [];
  indices.forEach(i => {
    const arco = i < 0 ? arcos[~i].slice().reverse() : arcos[i];
    arco.forEach((p, k) => { if (k > 0 || !puntos.length) puntos.push(p); });
  });
  return puntos;
}

// Lista de { codigo, partes }, con cada parte como [exterior, ...huecos] en longitud y latitud.
export function poligonos(topo, propiedad) {
  const arcos = decodificarArcos(topo);
  return topo.objects[Object.keys(topo.objects)[0]].geometries.map(g => {
    const partes = g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : [];
    return {
      codigo: String(Number(g.properties[propiedad])),
      partes: partes.map(p => p.map(idx => anillo(arcos, idx))),
    };
  });
}
