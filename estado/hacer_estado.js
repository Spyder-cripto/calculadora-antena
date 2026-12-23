// Imagen de estado de WhatsApp (1080×1920) de la calculadora de antena.
// Uso: NODE_PATH=C:\Proyectos\_herramientas\pw\node_modules node estado\hacer_estado.js
// Saca el dibujo de verdad de la web (ejemplo del montaje nuevo de la clienta) y lo mete en la imagen.
// Todo acaba antes de y≈1500: la franja del enlace de WhatsApp tapa la parte de abajo.
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');

const RAIZ = path.join(__dirname, '..');
const SALIDAS = [
  path.join(RAIZ, 'estado_whatsapp_calculadora_antena.png'),
  'C:/Users/usuario/Contacts/Downloads/CLAUDE/estado_whatsapp_calculadora_antena.png'
];

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p.goto('file:///' + path.join(RAIZ, 'index.html').replace(/\\/g, '/'));
  const svg = await p.evaluate(() => {
    const ins = ejemploClientaNuevo();
    // Sin la caja de la bajada, para que quepa: la antena da lo que llegaba al final de la bajada.
    ins.raiz.nombre = 'Antena';
    const amp = ins.raiz.hijos[0].hijos[0];
    ins.raiz.hijos[0] = amp;
    ins.raiz.p.nivel = [50.4, 48.1];
    amp.nombre = 'Amplificador';
    amp.p.salidas[2].nombre = 'Salida TV';
    amp.hijos.forEach((c, i) => { c.nombre = 'Cable'; c.hijos[0].nombre = ['Salón', 'Dormitorio', 'Cocina'][i]; });
    return svgEsquema(ins, calcular(ins, E.bib));
  });
  const html = fs.readFileSync(path.join(__dirname, 'estado.html'), 'utf8').replace('<!--DIBUJO-->', svg);
  await p.setContent(html, { waitUntil: 'load' });
  const alto = await p.evaluate(() => Math.round(document.querySelector('.pastilla').getBoundingClientRect().bottom));
  console.log('La pastilla acaba en y =', alto, alto <= 1500 ? '(bien)' : '(¡DEMASIADO ABAJO!)');
  for (const s of SALIDAS) { await p.screenshot({ path: s }); console.log('Guardada:', s); }
  await b.close();
})();
