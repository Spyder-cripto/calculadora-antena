// Pruebas de la calculadora de antena: 3 casos resueltos a mano.
// Uso:  node pruebas.js
// Saca el motor de index.html (entre las marcas MOTOR INICIO / MOTOR FIN) y lo ejecuta aparte.
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const a = html.indexOf('// ===== MOTOR INICIO ====='), b = html.indexOf('// ===== MOTOR FIN =====');
if (a < 0 || b < 0) throw new Error('No encuentro las marcas del motor en index.html');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(html.slice(a, b) + `
;this.M = { NORMA, num, interp, atenCable, bibliotecaTipica, calcular, diagnosticar, estadoNivel, N, tomaFinal,
            ejemploClientaAntiguo, ejemploClientaNuevo, buscarNodo, recorrer };`, ctx);
const M = ctx.M;

let ok = 0, mal = 0;
function cerca(etq, real, esperado, tol = 0.005) {
  if (Math.abs(real - esperado) <= tol) { ok++; }
  else { mal++; console.log(`  ✗ ${etq}: sale ${real}, a mano ${esperado}`); }
}
function igual(etq, real, esperado) {
  if (JSON.stringify(real) === JSON.stringify(esperado)) { ok++; }
  else { mal++; console.log(`  ✗ ${etq}: sale ${JSON.stringify(real)}, a mano ${JSON.stringify(esperado)}`); }
}
const bib = M.bibliotecaTipica();
const T = (n) => n; // azúcar
const inst = (raiz, medidas) => ({ id: 'x', nombre: 'prueba', frec: [470, 694], raiz, medidas: medidas || {} });
const toma = (res, nombre) => res.tomas.find(t => t.nombre === nombre);

// ---------------------------------------------------------------
console.log('Normativa e interpolación');
igual('Límites TDT (RD 346/2011, Anexo I, 4.5)', [M.NORMA.min, M.NORMA.max, M.NORMA.merMin], [47, 70, 21]);
// T100: 0,16 dB/m a 694 y 0,18 a 862 → a 778 MHz (mitad): 0,17. A 582 (mitad de 470–694): (0,13+0,16)/2 = 0,145
cerca('T100 a 778 MHz', M.atenCable(bib, 't100', 778), 0.17);
cerca('T100 a 582 MHz', M.atenCable(bib, 't100', 582), 0.145);
igual('Semáforo 46,9 / 48 / 60 / 68 / 70,1', [46.9, 48, 60, 68, 70.1].map(v => M.estadoNivel(v, bib)), ['rojo', 'ambar', 'verde', 'ambar', 'rojo']);

// ---------------------------------------------------------------
// CASO 1 — Casa con repartidor de 3 (una salida libre).
// Antena 62 / 57 dBµV → 10 m T100 → amplificador 20 dB con regulador 2 (gana 18) → 20 m T100 → repartidor 3 (−6,5)
//   salida 1 → 5 m T100 → toma final (−1)          «Salón»
//   salida 2 → 80 m RG-59 → toma final (−1)        «Garaje»
//   salida 3 → libre (aviso de carga 75 Ω)
// A MANO, 470 MHz:
//   62 − 10·0,13 (1,30) = 60,70 → +18 = 78,70 → − 20·0,13 (2,60) = 76,10 (entrada repartidor) → −6,5 = 69,60
//   Salón:  69,60 − 5·0,13 (0,65) − 1 = 67,95  → ámbar (pasa de 67)
//   Garaje: 69,60 − 80·0,20 (16,0) − 1 = 52,60 → verde
// A MANO, 694 MHz:
//   57 − 10·0,16 (1,60) = 55,40 → +18 = 73,40 → − 20·0,16 (3,20) = 70,20 → −6,5 = 63,70
//   Salón:  63,70 − 0,80 − 1 = 61,90 → verde      ⇒ Salón: ÁMBAR
//   Garaje: 63,70 − 80·0,25 (20,0) − 1 = 42,70 → ROJO (menos de 47)  ⇒ Garaje: ROJO
console.log('Caso 1: repartidor de 3, cable largo y salida libre');
{
  const salon = M.tomaFinal('Salón'), garaje = M.tomaFinal('Garaje');
  const rep = M.N('repartidor', 'Rep 3', { n: 3, perdida: '' }, [
    M.N('cable', 'c5', { metros: 5, tipo: 't100' }, [salon]),
    M.N('cable', 'c80', { metros: 80, tipo: 'rg59' }, [garaje]),
    null]);
  const raiz = M.N('antena', 'Antena', { nivel: [62, 57] }, [
    M.N('cable', 'Bajada', { metros: 10, tipo: 't100' }, [
      M.N('amplificador', 'Amp', { salidas: [{ nombre: 'S1', ganancia: 20 }], regulador: 2, maxSalida: 113 }, [
        M.N('cable', 'c20', { metros: 20, tipo: 't100' }, [rep])])])]);
  const I = inst(raiz);
  const r = M.calcular(I, bib);
  cerca('entrada del repartidor 470', r.nodos[rep.id].entrada[0], 76.10);
  cerca('entrada del repartidor 694', r.nodos[rep.id].entrada[1], 70.20);
  cerca('Salón 470', toma(r, 'Salón').niveles[0], 67.95);
  cerca('Salón 694', toma(r, 'Salón').niveles[1], 61.90);
  cerca('Garaje 470', toma(r, 'Garaje').niveles[0], 52.60);
  cerca('Garaje 694', toma(r, 'Garaje').niveles[1], 42.70);
  igual('estados', [toma(r, 'Salón').estado, toma(r, 'Garaje').estado], ['ambar', 'rojo']);
  igual('avisos', r.avisos.map(x => x.tipo), ['libre']);

  // Diagnóstico sobre el caso 1: el cable de 80 m del garaje está mojado y pierde un 50 % más
  // (8 dB más a 470 y 10 dB más a 694, porque 80·0,25·0,5 = 10). El salón mide lo calculado.
  // A mano: la única pieza cuya pérdida extra crece con la frecuencia en la proporción 10/8 = 1,25
  // (0,25/0,20) es ese cable → «cable dañado», x = 8,0 a 470 y 10,0 a 694, sin nada más que explicar.
  I.medidas[salon.id] = { v: [67.95, 61.9] };
  I.medidas[garaje.id] = { v: [44.6, 32.7] };
  const d = M.diagnosticar(I, bib);
  igual('caso 1, diagnóstico: estado', d.estado, 'averia');
  igual('caso 1, diagnóstico: una avería y una sola pieza', [d.pasos.length, d.pasos[0].piezas.length], [1, 1]);
  igual('caso 1, diagnóstico: es el cable de 80 m por frecuencia', [d.pasos[0].piezas[0].nombre, d.pasos[0].piezas[0].modo], ['c80', 'cableFrec']);
  cerca('caso 1, diagnóstico: x a 470', d.pasos[0].xF[0], 8.0, 0.01);
  cerca('caso 1, diagnóstico: x a 694', d.pasos[0].xF[1], 10.0, 0.01);
}

// ---------------------------------------------------------------
// CASO 2 — Bloque pequeño con derivadores y toma de paso.
// Antena 55 / 55 → 5 m T100 → amplificador 45 dB, nivel máximo 99 dBµV → 15 m T100 → derivador de 2 (paso 2; derivación 20, puesta a mano en vez de los 16 de biblioteca)
//   paso → 3 m T100 → derivador de 4 (paso 3, derivación 18): paso → carga; derivación 1 → 10 m → toma final «4.º A»; derivaciones 2, 3 y 4 libres
//   derivación 1 → 12 m → toma de paso «1.º A salón» (a la tele −14, paso −1,5) → 6 m → toma final «1.º A dormitorio»
//   derivación 2 → carga 75 Ω
// A MANO, 470 MHz:
//   55 − 0,65 = 54,35 → +45 = 99,35 (> 99: AVISO) → −1,95 = 97,40 (entrada derivador 2)
//   derivación 1: 97,40 − 20 = 77,40 → −1,56 (12 m) = 75,84 → salón: 75,84 − 14 = 61,84 (verde)
//                 paso de la toma: 75,84 − 1,5 = 74,34 → −0,78 (6 m) = 73,56 → dormitorio: −1 = 72,56 (ROJO)
//   paso: 97,40 − 2 = 95,40 → −0,39 = 95,01 → derivación de 4: −18 = 77,01 → −1,30 = 75,71 → 4.º A: −1 = 74,71 (ROJO)
// A MANO, 694 MHz:
//   55 − 0,80 = 54,20 → +45 = 99,20 (> 99) → −2,40 = 96,80
//   derivación 1: 76,80 → −1,92 = 74,88 → salón 60,88; paso 73,38 → −0,96 = 72,42 → dormitorio 71,42
//   paso: 94,80 → −0,48 = 94,32 → −18 = 76,32 → −1,60 = 74,72 → 4.º A 73,72
// Avisos: 1 de saturación + 3 derivaciones libres en el derivador de 4 = 4.
console.log('Caso 2: derivadores, toma de paso y amplificador saturado');
{
  const der4 = M.N('derivador', 'Der 4', { n: 4, paso: '', deriv: '' }, [
    M.N('carga', 'Carga', {}, []),
    M.N('cable', 'c10', { metros: 10, tipo: 't100' }, [M.tomaFinal('4.º A')]),
    null, null, null]);
  const tpaso = M.N('toma', '1.º A salón', { clase: 'paso', perdida: '', paso: '', deriv: '' }, [
    M.N('cable', 'c6', { metros: 6, tipo: 't100' }, [M.tomaFinal('1.º A dormitorio')])]);
  const raiz = M.N('antena', 'Antena', { nivel: [55, 55] }, [
    M.N('cable', 'c5', { metros: 5, tipo: 't100' }, [
      M.N('amplificador', 'Amp', { salidas: [{ nombre: 'S1', ganancia: 45 }], regulador: 0, maxSalida: 99 }, [
        M.N('cable', 'c15', { metros: 15, tipo: 't100' }, [
          M.N('derivador', 'Der 2', { n: 2, paso: '', deriv: '20' }, [
            M.N('cable', 'c3', { metros: 3, tipo: 't100' }, [der4]),
            M.N('cable', 'c12', { metros: 12, tipo: 't100' }, [tpaso]),
            M.N('carga', 'Carga', {}, [])])])])])]);
  const r = M.calcular(inst(raiz), bib);
  cerca('1.º A salón 470', toma(r, '1.º A salón').niveles[0], 61.84);
  cerca('1.º A salón 694', toma(r, '1.º A salón').niveles[1], 60.88);
  cerca('1.º A dormitorio 470', toma(r, '1.º A dormitorio').niveles[0], 72.56);
  cerca('1.º A dormitorio 694', toma(r, '1.º A dormitorio').niveles[1], 71.42);
  cerca('4.º A 470', toma(r, '4.º A').niveles[0], 74.71);
  cerca('4.º A 694', toma(r, '4.º A').niveles[1], 73.72);
  cerca('entrada derivador de 4, 470', r.nodos[der4.id].entrada[0], 95.01);
  igual('estados', ['1.º A salón', '1.º A dormitorio', '4.º A'].map(n => toma(r, n).estado), ['verde', 'rojo', 'rojo']);
  igual('avisos', r.avisos.map(x => x.tipo).sort(), ['libre', 'libre', 'libre', 'saturacion']);
  igual('sin medidas → sin datos', M.diagnosticar(inst(raiz), bib).estado, 'sin-datos');
}

// ---------------------------------------------------------------
// CASO 3 — La clienta (11-dic-2026), montaje antiguo, tal como viene de ejemplo en la web.
// Antena 52 / 50 → bajada 12 m T100 → Alcad AI-200 (2 salidas de 16 dB, supuestas)
//   salida 1 → 3 m → Toma 1 (cuarto de la caja)
//   salida 2 → repartidor 2 (−4) → 10 m → Toma 2 ;  → 15 m → Toma 3
// Calculado a mano:
//   entrada del AI-200: 52 − 1,56 = 50,44 | 50 − 1,92 = 48,08 ; sale 66,44 | 64,08
//   Toma 1: 66,44 − 0,39 − 1 = 65,05 | 64,08 − 0,48 − 1 = 62,60
//   Toma 2: 66,44 − 4 − 1,30 − 1 = 60,14 | 64,08 − 4 − 1,60 − 1 = 57,48
//   Toma 3: 66,44 − 4 − 1,95 − 1 = 59,49 | 64,08 − 4 − 2,40 − 1 = 56,68
// Medidas de ejemplo: entrada AI-200 50,4 / 48,1 (la antena está bien); Toma 1 49,1 / 46,6; Toma 2 44,1 / 41,5; Toma 3 37,5 / 34,7.
// Diferencias (medido − calculado): AI-200 −0,04 / +0,02; T1 −15,95 / −16,00; T2 −16,04 / −15,98; T3 −21,99 / −21,98.
// A mano: a las 3 tomas les faltan ~16 dB y la entrada del amplificador está bien → el AI-200 no amplifica.
//   Pérdida del amplificador = media de T1 y T2 = (15,95 + 16,00 + 16,04 + 15,98) / 4 = 15,9925 dB.
//   A la Toma 3 le faltan ~6 dB más: (21,99 + 21,98) / 2 − 15,9925 = 5,9925 dB, y eso cabe en 3 sitios que no se distinguen
//   con estas medidas: la salida 2 del repartidor (la de la malla deshilachada), el cable de la toma 3 o la propia toma 3.
console.log('Caso 3: la clienta (amplificador averiado y salida del repartidor mala)');
{
  const I = M.ejemploClientaAntiguo();
  const r = M.calcular(I, bib);
  cerca('Toma 1 470', toma(r, 'Toma 1 · cuarto de la caja').niveles[0], 65.05);
  cerca('Toma 1 694', toma(r, 'Toma 1 · cuarto de la caja').niveles[1], 62.60);
  cerca('Toma 2 470', toma(r, 'Toma 2').niveles[0], 60.14);
  cerca('Toma 2 694', toma(r, 'Toma 2').niveles[1], 57.48);
  cerca('Toma 3 470', toma(r, 'Toma 3').niveles[0], 59.49);
  cerca('Toma 3 694', toma(r, 'Toma 3').niveles[1], 56.68);
  const d = M.diagnosticar(I, bib);
  igual('estado', d.estado, 'averia');
  igual('número de averías', d.pasos.length, 2);
  igual('avería 1: solo el amplificador', d.pasos[0].piezas.map(p => [p.tipo, p.modo]), [['amplificador', 'pieza']]);
  cerca('avería 1: dB que faltan', d.pasos[0].x, 15.9925, 0.001);
  igual('avería 2: salida 2 del repartidor, cable o toma 3',
    d.pasos[1].piezas.map(p => p.tipo + ':' + p.modo + (p.k !== undefined ? ':' + p.k : '')).sort(),
    ['cable:pieza', 'repartidor:salida:1', 'toma:pieza']);
  cerca('avería 2: dB de más', d.pasos[1].x, 5.9925, 0.001);
  igual('nada grande sin explicar', d.maxResto < 0.1, true);

  // El montaje nuevo con el Televés 552220 (regulador −6): todas las tomas en verde.
  const n = M.calcular(M.ejemploClientaNuevo(), bib);
  // A mano: salida TV 12 − 6 = 6 → Toma 1: 50,44 + 6 − 0,39 − 1 = 55,05 | 48,08 + 6 − 0,48 − 1 = 52,60
  cerca('nuevo: Toma 1 470', toma(n, 'Toma 1 · cuarto de la caja').niveles[0], 55.05);
  cerca('nuevo: Toma 1 694', toma(n, 'Toma 1 · cuarto de la caja').niveles[1], 52.60);
  igual('nuevo: todas en verde', n.tomas.map(t => t.estado), ['verde', 'verde', 'verde']);
}

console.log(`\n${mal ? '❌' : '✅'} ${ok} comprobaciones bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
