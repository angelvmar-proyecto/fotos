const fs = require('fs');
const path = require('path');

// Datos base de los logs anteriores (scores actuales)
const baselineScores = {
  '20261114_210211.jpg': { score: 0.855, type: 'TABLA_PANTALLA_PC', lines: 44 },
  '1000165701.jpg': { score: 0.841, type: 'TABLA_COMPLEJA', lines: 41 },
  'imagen_03_sep1.jpg': { score: 0.978, type: 'TABLA_DENSA_FINA', lines: 88 },
  'imagen_04_sep23.jpg': { score: 0.984, type: 'TABLA_DENSA_FINA', lines: 85 }
};

// Parámetros a variar para cada algoritmo
const algorithmParams = {
  LCE: {
    radius: [5, 7, 10, 15],
    factor: [1.3, 1.5, 1.8, 2.0]
  },
  DeltaL: {
    threshold: [10, 15, 20, 25]
  },
  HSV: {
    satThreshold: [25, 30, 35, 40],
    valThreshold: [30, 40, 50, 60],
    activationPct: [1, 2, 3, 5]
  }
};

// Función para generar combinaciones aleatorias
function generateCombinations(numCombinations) {
  const combinations = [];
  
  for (let i = 0; i < numCombinations; i++) {
    const combo = {
      id: i + 1,
      algorithm: ['LCE', 'DeltaL', 'HSV'][Math.floor(Math.random() * 3)],
      params: {}
    };
    
    if (combo.algorithm === 'LCE') {
      combo.params.radius = algorithmParams.LCE.radius[Math.floor(Math.random() * 4)];
      combo.params.factor = algorithmParams.LCE.factor[Math.floor(Math.random() * 4)];
    } else if (combo.algorithm === 'DeltaL') {
      combo.params.threshold = algorithmParams.DeltaL.threshold[Math.floor(Math.random() * 4)];
    } else {
      combo.params.satThreshold = algorithmParams.HSV.satThreshold[Math.floor(Math.random() * 4)];
      combo.params.valThreshold = algorithmParams.HSV.valThreshold[Math.floor(Math.random() * 4)];
      combo.params.activationPct = algorithmParams.HSV.activationPct[Math.floor(Math.random() * 4)];
    }
    
    combinations.push(combo);
  }
  
  return combinations;
}

// Función para simular el efecto de un algoritmo (modelo simplificado)
function simulateAlgorithm(imageType, algorithm, params) {
  // Modelo basado en observaciones de los logs anteriores
  let scoreChange = 0;
  
  if (imageType === 'TABLA_PANTALLA_PC') {
    // PC tiene líneas grises tenues - LCE ayuda mucho
    if (algorithm === 'LCE') {
      scoreChange = 0.02 + (params.factor - 1.3) * 0.03;
      if (params.radius > 10) scoreChange -= 0.01; // Ventana muy grande reduce precisión
    } else if (algorithm === 'DeltaL') {
      scoreChange = 0.01 + (25 - params.threshold) * 0.002;
    } else {
      scoreChange = -0.05; // HSV no ayuda en PC (no hay colores saturados)
    }
  } else if (imageType === 'TABLA_COMPLEJA') {
    // Tabla compleja con colores - HSV puede ayudar
    if (algorithm === 'HSV') {
      scoreChange = 0.01 + (params.satThreshold < 35 ? 0.02 : 0);
      if (params.activationPct > 3) scoreChange -= 0.01; // Demasiados píxeles = ruido
    } else if (algorithm === 'LCE') {
      scoreChange = 0.005;
    } else {
      scoreChange = 0.008;
    }
  } else if (imageType === 'TABLA_DENSA_FINA') {
    // Tablas densas finas - ya funcionan bien, cuidado con romperlas
    if (algorithm === 'HSV') {
      scoreChange = -0.02; // Riesgo de detectar fondos de celdas como líneas
    } else if (algorithm === 'LCE') {
      scoreChange = -0.01; // Puede difuminar líneas finas
    } else {
      scoreChange = -0.005; // DeltaL es más seguro
    }
  }
  
  return scoreChange;
}

// Generar 100 combinaciones
console.log('=== SIMULACIÓN DE 100 COMBINACIONES ===\n');
const combinations = generateCombinations(100);

// Evaluar cada combinación
const results = combinations.map(combo => {
  const imageResults = {};
  let totalScore = 0;
  let minScore = 1.0;
  let maxDegradation = 0;
  
  for (const [image, baseline] of Object.entries(baselineScores)) {
    const change = simulateAlgorithm(baseline.type, combo.algorithm, combo.params);
    const newScore = Math.max(0, Math.min(1, baseline.score + change));
    const degradation = baseline.score - newScore;
    
    imageResults[image] = {
      before: baseline.score,
      after: newScore,
      change: change
    };
    
    totalScore += newScore;
    minScore = Math.min(minScore, newScore);
    maxDegradation = Math.max(maxDegradation, degradation);
  }
  
  const avgScore = totalScore / Object.keys(baselineScores).length;
  
  return {
    combo,
    avgScore,
    minScore,
    maxDegradation,
    imageResults
  };
});

// Ordenar por score promedio (descendente)
results.sort((a, b) => b.avgScore - a.avgScore);

// Mostrar top 10
console.log('TOP 10 COMBINACIONES:\n');
results.slice(0, 10).forEach((result, idx) => {
  console.log(`#${idx + 1}: ${result.combo.algorithm} - ${JSON.stringify(result.combo.params)}`);
  console.log(`   Score promedio: ${result.avgScore.toFixed(4)}`);
  console.log(`   Score mínimo: ${result.minScore.toFixed(4)}`);
  console.log(`   Degradación máxima: ${(result.maxDegradation * 100).toFixed(2)}%`);
  console.log('   Resultados por imagen:');
  for (const [image, data] of Object.entries(result.imageResults)) {
    const arrow = data.change >= 0 ? '↑' : '↓';
    console.log(`     ${image}: ${data.before.toFixed(3)} → ${data.after.toFixed(3)} (${arrow}${Math.abs(data.change).toFixed(3)})`);
  }
  console.log('');
});

// Mostrar peor combinación
console.log('\nPEOR COMBINACIÓN:');
const worst = results[results.length - 1];
console.log(`${worst.combo.algorithm} - ${JSON.stringify(worst.combo.params)}`);
console.log(`Score promedio: ${worst.avgScore.toFixed(4)}`);
console.log(`Degradación máxima: ${(worst.maxDegradation * 100).toFixed(2)}%`);

// Recomendar la mejor combinación que no degrade ninguna imagen más del 2%
const safeResults = results.filter(r => r.maxDegradation <= 0.02);
if (safeResults.length > 0) {
  console.log('\n=== RECOMENDACIÓN SEGURA ===');
  console.log('Mejor combinación que no degrada ninguna imagen más del 2%:');
  const best = safeResults[0];
  console.log(`${best.combo.algorithm} - ${JSON.stringify(best.combo.params)}`);
  console.log(`Score promedio: ${best.avgScore.toFixed(4)}`);
} else {
  console.log('\n⚠️  No hay combinaciones seguras (todas degradan al menos una imagen >2%)');
}
