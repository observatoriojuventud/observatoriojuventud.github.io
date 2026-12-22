// Mapa 3D de Bolivia por municipio o departamento.
// La altura de cada territorio es el valor del indicador; el color lo compara
// con el promedio de Bolivia. Depende de three.js, que se carga con el
// importmap de la página.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { colorEscala } from "./escala_mapa.js?v=20261222c";
import { poligonos } from "./topo.js?v=20261222c";

// ---------- Colores ----------
// La escala vive en escala_mapa.js y la comparte la leyenda (portada.js).
function colorPara(valor, referencia, polaridad, minimo, maximo) {
  return new THREE.Color(colorEscala(valor, referencia, polaridad, minimo, maximo));
}

// ---------- Mapa ----------
export function crearMapa3D(contenedor, { topoMunicipios, topoDepartamentos, alSeleccionar, alPasar }) {
  const ancho = () => contenedor.clientWidth || 600;
  const alto = () => contenedor.clientHeight || 480;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(ancho(), alto());
  contenedor.append(renderer.domElement);

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(38, ancho() / alto(), 0.1, 200);
  // En pantallas angostas la cámara se aleja para que entre todo el país.
  const posicionInicial = () => {
    const factor = Math.max(1, Math.pow(1.25 / (ancho() / alto()), 0.9));
    return new THREE.Vector3(0, 15.5 * factor, 12.5 * factor);
  };
  camara.position.copy(posicionInicial());
  escena.add(new THREE.HemisphereLight(0xffffff, 0x8890a8, 1.6));
  const sol = new THREE.DirectionalLight(0xffffff, 1.4);
  sol.position.set(-8, 20, 10);
  escena.add(sol);

  const controles = new OrbitControls(camara, renderer.domElement);
  controles.enableDamping = true;
  controles.autoRotate = true;
  controles.autoRotateSpeed = 0.6;
  controles.minDistance = 8;
  controles.maxDistance = 45;
  controles.maxPolarAngle = Math.PI * 0.47;
  controles.target.set(0, 0, 0);

  // Proyección: longitud y latitud a un plano centrado en Bolivia.
  const LON0 = -64.7, LAT0 = -16.7, K = 1.05, COS = Math.cos(LAT0 * Math.PI / 180);
  const proyectar = ([lon, lat]) => new THREE.Vector2((lon - LON0) * COS * K, (lat - LAT0) * K);

  function construirCapa(lista) {
    const grupo = new THREE.Group();
    grupo.rotation.x = -Math.PI / 2;
    const mallas = new Map();
    lista.forEach(({ codigo, partes }) => {
      const formas = partes.map(([exterior, ...huecos]) => {
        const forma = new THREE.Shape(exterior.map(proyectar));
        huecos.forEach(h => forma.holes.push(new THREE.Path(h.map(proyectar))));
        return forma;
      });
      if (!formas.length) return;
      const geometria = new THREE.ExtrudeGeometry(formas, { depth: 1, bevelEnabled: false });
      const material = new THREE.MeshLambertMaterial({ color: colorPara(null) });
      const malla = new THREE.Mesh(geometria, material);
      malla.scale.z = 0.05;
      malla.userData = { codigo, objetivo: 0.05 };
      const bordes = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometria, 30),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 }),
      );
      malla.add(bordes);
      grupo.add(malla);
      mallas.set(codigo, malla);
    });
    escena.add(grupo);
    return { grupo, mallas };
  }

  const capas = {
    municipio: construirCapa(poligonos(topoMunicipios, "codigo")),
    departamento: construirCapa(poligonos(topoDepartamentos, "departamento")),
  };
  let nivel = "departamento";
  capas.municipio.grupo.visible = false;
  let seleccion = null;

  function pintar({ valores, referencia, polaridad, nivel: nuevoNivel }) {
    nivel = nuevoNivel;
    capas.municipio.grupo.visible = nivel === "municipio";
    capas.departamento.grupo.visible = nivel === "departamento";
    const capa = capas[nivel];
    const numeros = Object.values(valores).filter(v => v != null).sort((a, b) => a - b);
    // Con muchos territorios, la escala va del percentil 2 al 98: un municipio extremo
    // (por ejemplo, uno pequeño con un hospital que atiende a toda la región) no aplana el resto.
    const recorte = numeros.length >= 30 ? Math.floor(numeros.length * 0.02) : 0;
    const minimo = numeros[recorte] ?? 0, maximo = numeros[numeros.length - 1 - recorte] ?? 0;
    capa.mallas.forEach((malla, codigo) => {
      const valor = valores[codigo];
      malla.material.color.copy(colorPara(valor, referencia, polaridad, minimo, maximo));
      malla.userData.base = malla.material.color.clone();
      malla.userData.valor = valor;
      malla.userData.objetivo = valor == null ? 0.04 : 0.08 + 2.6 * (maximo > 0 ? Math.min(valor, maximo) / maximo : 0);
    });
    if (seleccion && !capa.mallas.has(seleccion)) seleccion = null;
    resaltar();
    return { minimo, maximo };
  }

  function resaltar() {
    capas[nivel].mallas.forEach((malla, codigo) => {
      const elegido = codigo === seleccion;
      malla.material.color.copy(elegido ? new THREE.Color("#3d405b") : (malla.userData.base ?? malla.material.color));
      malla.children[0].material.color.set(elegido ? 0x111111 : 0xffffff);
      malla.children[0].material.opacity = elegido ? 1 : 0.55;
    });
  }

  function seleccionar(codigo) {
    seleccion = codigo;
    resaltar();
  }

  // Interacción
  const rayo = new THREE.Raycaster();
  const puntero = new THREE.Vector2();
  let arrastre = 0, inicio = null;
  function territorioEn(evento) {
    const rect = renderer.domElement.getBoundingClientRect();
    puntero.set(((evento.clientX - rect.left) / rect.width) * 2 - 1, -((evento.clientY - rect.top) / rect.height) * 2 + 1);
    rayo.setFromCamera(puntero, camara);
    const impacto = rayo.intersectObjects([...capas[nivel].mallas.values()], false)[0];
    return impacto?.object.userData.codigo ?? null;
  }
  renderer.domElement.addEventListener("pointerdown", e => { inicio = [e.clientX, e.clientY]; arrastre = 0; });
  renderer.domElement.addEventListener("pointermove", e => {
    if (inicio) arrastre = Math.hypot(e.clientX - inicio[0], e.clientY - inicio[1]);
    if (e.pointerType === "mouse") alPasar?.(territorioEn(e), e);
  });
  renderer.domElement.addEventListener("pointerleave", () => alPasar?.(null));
  renderer.domElement.addEventListener("pointerup", e => {
    if (arrastre < 6) {
      const codigo = territorioEn(e);
      if (codigo) { seleccionar(codigo); alSeleccionar?.(codigo); }
    }
    inicio = null;
  });

  new ResizeObserver(() => {
    renderer.setSize(ancho(), alto());
    camara.aspect = ancho() / alto();
    camara.updateProjectionMatrix();
  }).observe(contenedor);

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(contenedor);
  renderer.setAnimationLoop(() => {
    if (!visible) return;
    capas[nivel].mallas.forEach(malla => {
      malla.scale.z += (malla.userData.objetivo - malla.scale.z) * 0.12;
    });
    controles.update();
    renderer.render(escena, camara);
  });

  return {
    pintar,
    seleccionar,
    girar(activo) { controles.autoRotate = activo; },
    desdeArriba() {
      controles.autoRotate = false;
      camara.position.set(0.01, 30, 0.6);
      controles.target.set(0, 0, 0);
    },
    vistaInicial() { camara.position.copy(posicionInicial()); controles.target.set(0, 0, 0); },
    zoom(factor) {
      const dir = camara.position.clone().sub(controles.target).multiplyScalar(factor);
      const d = Math.min(controles.maxDistance, Math.max(controles.minDistance, dir.length()));
      camara.position.copy(controles.target.clone().add(dir.setLength(d)));
    },
  };
}
