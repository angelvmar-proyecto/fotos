class LearningSystem {
  constructor() {
    this.learningData = { imageTypes: {}, executions: [] };
    this.tolerance = 3; // Tolerancia de 3px para considerar una línea como "acertada"
    this._loadLearningData();
  }

  _loadLearningData() {
    try {
      if (typeof localStorage !== 'undefined') {
        const data = localStorage.getItem('learningData');
        if (data) this.learningData = JSON.parse(data);
      }
    } catch (e) {
      console.warn('No se pudo cargar localStorage, usando datos en memoria:', e);
    }
  }

  _saveLearningData() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('learningData', JSON.stringify(this.learningData));
      }
    } catch (e) {
      console.warn('No se pudo guardar en localStorage:', e);
    }
  }

  // Extraer coordenadas de las líneas detectadas
  extractCoordinates(lines) {
    const horizontal = [];
    const vertical = [];
    if (!lines) return { horizontal, vertical };
    
    lines.forEach(line => {
      const angle = ((line.angle % 180) + 180) % 180;
      if (angle <= 10 || angle >= 170) {
        horizontal.push(Math.round((line.y1 + line.y2) / 2));
      } else if (Math.abs(angle - 90) <= 10) {
        vertical.push(Math.round((line.x1 + line.x2) / 2));
      }
    });
    
    return {
      horizontal: [...new Set(horizontal)].sort((a, b) => a - b),
      vertical: [...new Set(vertical)].sort((a, b) => a - b)
    };
  }

  // Comparar con Ground Truth
  compareWithGroundTruth(detectedLines, groundTruth) {
    try {
      const detected = this.extractCoordinates(detectedLines);
      let hMatches = 0, hMissing = 0, hPhantoms = 0, hDrift = 0;
      
      groundTruth.horizontalLines.forEach(gtY => {
        const match = detected.horizontal.find(detY => Math.abs(detY - gtY) <= this.tolerance);
        if (match) { hMatches++; hDrift += Math.abs(match - gtY); } 
        else { hMissing++; }
      });
      detected.horizontal.forEach(detY => {
        if (!groundTruth.horizontalLines.find(gtY => Math.abs(detY - gtY) <= this.tolerance)) hPhantoms++;
      });
      
      let vMatches = 0, vMissing = 0, vPhantoms = 0, vDrift = 0;
      groundTruth.verticalLines.forEach(gtX => {
        const match = detected.vertical.find(detX => Math.abs(detX - gtX) <= this.tolerance);
        if (match) { vMatches++; vDrift += Math.abs(match - gtX); } 
        else { vMissing++; }
      });
      detected.vertical.forEach(detX => {
        if (!groundTruth.verticalLines.find(gtX => Math.abs(detX - gtX) <= this.tolerance)) vPhantoms++;
      });
      
      const totalGT = groundTruth.horizontalLines.length + groundTruth.verticalLines.length;
      const totalMatches = hMatches + vMatches;
      const accuracy = totalGT > 0 ? (totalMatches / totalGT) * 100 : 0;
      const avgDrift = totalMatches > 0 ? (hDrift + vDrift) / totalMatches : 0;
      
      return {
        horizontal: { detected: detected.horizontal.length, groundTruth: groundTruth.horizontalLines.length, matches: hMatches, missing: hMissing, phantoms: hPhantoms, avgDrift: hMatches > 0 ? (hDrift / hMatches).toFixed(2) : 0 },
        vertical: { detected: detected.vertical.length, groundTruth: groundTruth.verticalLines.length, matches: vMatches, missing: vMissing, phantoms: vPhantoms, avgDrift: vMatches > 0 ? (vDrift / vMatches).toFixed(2) : 0 },
        overall: { accuracy: accuracy.toFixed(2), totalMatches, totalMissing: hMissing + vMissing, totalPhantoms: hPhantoms + vPhantoms, avgDrift: avgDrift.toFixed(2) }
      };
    } catch (e) {
      console.error('Error en compareWithGroundTruth:', e);
      return null;
    }
  }

  // Registrar ejecución para aprendizaje futuro
  registerExecution(imageName, imageType, algorithm, preset, metrics) {
    try {
      if (!metrics) return;
      const execution = { timestamp: Date.now(), imageName, imageType, algorithm, preset, metrics };
      this.learningData.executions.push(execution);
      
      if (!this.learningData.imageTypes[imageType]) {
        this.learningData.imageTypes[imageType] = { algorithms: {}, presets: {}, executions: 0 };
      }
      const typeData = this.learningData.imageTypes[imageType];
      typeData.executions++;
      
      if (!typeData.algorithms[algorithm]) typeData.algorithms[algorithm] = { executions: 0, totalAccuracy: 0, totalDrift: 0 };
      typeData.algorithms[algorithm].executions++;
      typeData.algorithms[algorithm].totalAccuracy += parseFloat(metrics.overall.accuracy);
      typeData.algorithms[algorithm].totalDrift += parseFloat(metrics.overall.avgDrift);
      
      if (!typeData.presets[preset]) typeData.presets[preset] = { executions: 0, totalAccuracy: 0, totalDrift: 0 };
      typeData.presets[preset].executions++;
      typeData.presets[preset].totalAccuracy += parseFloat(metrics.overall.accuracy);
      typeData.presets[preset].totalDrift += parseFloat(metrics.overall.avgDrift);
      
      this._saveLearningData();
    } catch (e) {
      console.error('Error en registerExecution:', e);
    }
  }

  // Obtener recomendación basada en lo aprendido
  getRecommendation(imageType) {
    try {
      const typeData = this.learningData.imageTypes[imageType];
      if (!typeData || typeData.executions === 0) return null;
      
      let bestAlgorithm = null, bestAccuracy = 0, bestDrift = Infinity;
      Object.entries(typeData.algorithms).forEach(([algo, data]) => {
        const avgAccuracy = data.totalAccuracy / data.executions;
        const avgDrift = data.totalDrift / data.executions;
        if (avgAccuracy > bestAccuracy || (avgAccuracy === bestAccuracy && avgDrift < bestDrift)) {
          bestAlgorithm = algo; bestAccuracy = avgAccuracy; bestDrift = avgDrift;
        }
      });
      
      let bestPreset = null, bestPresetAccuracy = 0, bestPresetDrift = Infinity;
      Object.entries(typeData.presets).forEach(([preset, data]) => {
        const avgAccuracy = data.totalAccuracy / data.executions;
        const avgDrift = data.totalDrift / data.executions;
        if (avgAccuracy > bestPresetAccuracy || (avgAccuracy === bestPresetAccuracy && avgDrift < bestPresetDrift)) {
          bestPreset = preset; bestPresetAccuracy = avgAccuracy; bestPresetDrift = avgDrift;
        }
      });
      
      return { algorithm: bestAlgorithm, preset: bestPreset, confidence: bestAccuracy, avgDrift: bestDrift, executions: typeData.executions };
    } catch (e) {
      console.error('Error en getRecommendation:', e);
      return null;
    }
  }
}

const learningSystem = new LearningSystem();
window.LearningSystem = LearningSystem;
window.learningSystem = learningSystem;
