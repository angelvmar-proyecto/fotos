const fs = require('fs');

// Leer imagen como buffer (necesitamos decodificarla)
// Usaremos un enfoque simple: leer el log de Cell Detector que ya tiene las coordenadas

const log = fs.readFileSync('/dev/stdin', 'utf8');

// Extraer coordenadas de Cell Detector SAUVOLA
const cellMatch = log.match(/\[AUD-Cell-V\] X primero=\d+ ultimo=\d+.*?primeras X=\[([^\]]+)\].*?ultimas X=\[([^\]]+)\]/s);

if (cellMatch) {
  const primeras = cellMatch[1].split(',').map(x => parseInt(x.trim()));
  const ultimas = cellMatch[2].split(',').map(x => parseInt(x.trim()));
  console.log('Verticales detectadas por Cell Detector SAUVOLA:');
  console.log('Primeras:', primeras);
  console.log('Últimas:', ultimas);
  console.log('Total detectadas:', nuevas Set([...primeras, ...ultimas]).size);
}

// Extraer coordenadas de Profile Projection SAUVOLA
const profileMatch = log.match(/\[AUD-V\] X primero=\d+ ultimo=\d+.*?primeras=\[([^\]]+)\]/s);
if (profileMatch) {
  const primeras = profileMatch[1].split(',').map(x => parseInt(x.trim()));
  console.log('\nVerticales detectadas por Profile Projection SAUVOLA:');
  console.log('Primeras:', primeras);
}
