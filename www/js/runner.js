class AlgorithmRunner {
  constructor() {
    this.algorithms = new Map();
  }

  registerAlgorithm(algorithm) {
    this.algorithms.set(algorithm.name, algorithm);
    logger.info("Registrado: " + algorithm.name);
  }

  _logCoordinates(result) {
    try {
      if (!result || !result.lines || result.lines.length === 0) return;
      var horizontal = [], vertical = [];
      for (var i = 0; i < result.lines.length; i++) {
        var line = result.lines[i];
        var angle = ((line.angle % 180) + 180) % 180;
        if (angle <= 10 || angle >= 170) horizontal.push(Math.round((line.y1 + line.y2) / 2));
        else if (Math.abs(angle - 90) <= 10) vertical.push(Math.round((line.x1 + line.x2) / 2));
      }
      var uniqueH = [], seenH = {};
      for (var j = 0; j < horizontal.length; j++) { if (!seenH[horizontal[j]]) { seenH[horizontal[j]] = true; uniqueH.push(horizontal[j]); } }
      var uniqueV = [], seenV = {};
      for (var k = 0; k < vertical.length; k++) { if (!seenV[vertical[k]]) { seenV[vertical[k]] = true; uniqueV.push(vertical[k]); } }
      uniqueH.sort(function(a, b) { return a - b; });
      uniqueV.sort(function(a, b) { return a - b; });
      logger.info('  [COORDS] ' + result.algorithm + ': H(' + uniqueH.length + ') V(' + uniqueV.length + ')');
    } catch (e) {}
  }

  _validate(result, profileName) {
    try {
      var ls = window.learningSystem, gt = window.GroundTruth, name = window.currentImageName;
      if (!ls || !gt || !name || !gt[name] || !result || !result.lines) return null;
      var m = ls.compareWithGroundTruth(result.lines, gt[name]);
      if (!m) return null;
      var tot = m.horizontal.groundTruth + m.vertical.groundTruth;
      logger.info('    [GT-' + profileName + '] Accuracy: ' + m.overall.accuracy + '% | Aciertos: ' + m.overall.totalMatches + '/' + tot + ' | Fantasmas: ' + m.overall.totalPhantoms + ' | Desfase: ' + m.overall.avgDrift + 'px');
      return parseFloat(m.overall.accuracy);
    } catch (e) { return null; }
  }

  async runAlgorithm(name, imageData) {
    const algo = this.algorithms.get(name);
    if (!algo) throw new Error("Algoritmo no encontrado: " + name);

    if (name === "Cell Detector" && algo.setEchoRadarLines) {
      const echoRadar = this.algorithms.get("Echo Radar");
      if (echoRadar && echoRadar.lastResult && echoRadar.lastResult.lines) {
        algo.setEchoRadarLines(echoRadar.lastResult.lines);
      }
    }

    logger.info("Evaluando " + name + " con 4 perfiles de preprocesamiento...");
    
    var profiles = ['NATIVO', 'SAUVOLA', 'MORFOLOGICO', 'AGRESIVO'];
    var gt = window.GroundTruth, imgName = window.currentImageName;
    var hasGT = (gt && imgName && gt[imgName]);
    
    var bestResult = null, bestAccuracy = -1, bestProfile = 'NATIVO';
    var smartProfile = (window.smartAnalyzer && window.smartAnalyzer.imageProfile) ? window.smartAnalyzer.imageProfile : null;

    for (var p = 0; p < profiles.length; p++) {
      var profName = profiles[p];
      
      // 1. Aplicar preprocesamiento
      var prep = preprocessor.applyLineProfile(imageData, profName, smartProfile);
      if (p === 0) logger.info('  ' + prep.desc + ' (tiempo: ' + prep.time + 'ms)');
      
      // 2. Ejecutar algoritmo sobre la imagen preprocesada
      // NOTA: Para que esto funcione, el algoritmo debe respetar la imagen de entrada. 
      // Si el algoritmo fuerza su propia binarización interna, el perfil NATIVO, MORFOLOGICO y AGRESIVO 
      // le entregarán la imagen en escala de grises modificada, y SAUVOLA le entregará binario directo.
      var result = await algo.detect(prep.imageData);
      
      // 3. Loguear coordenadas solo una vez (para no saturar el log)
      if (p === 0) this._logCoordinates(result);
      
      // 4. Validar contra Ground Truth
      if (hasGT) {
        var acc = this._validate(result, profName);
        if (acc !== null && acc > bestAccuracy) {
          bestAccuracy = acc;
          bestResult = result;
          bestResult.imageData = prep.imageData;
          bestProfile = profName;
        }
      } else {
        bestResult = result;
        bestResult.imageData = prep.imageData;
      }
    }

    if (hasGT) {
      logger.info('  🏆 MEJOR PREPROCESAMIENTO para ' + name + ': ' + bestProfile + ' (Accuracy: ' + bestAccuracy + '%)');
    } else {
      logger.info('  (Sin Ground Truth para esta imagen, se usó el último perfil evaluado)');
    }

    // Guardar el mejor resultado para que Cell Detector pueda usarlo como evidencia si es necesario
    if (name === "Echo Radar") algo.lastResult = bestResult;

    return bestResult;
  }

  async runSelected(selectedNames, imageData) {
    const results = [];
    let executionOrder = [...selectedNames];
    if (executionOrder.includes("Cell Detector") && executionOrder.includes("Echo Radar")) {
      executionOrder = executionOrder.filter(n => n !== "Echo Radar");
      executionOrder.unshift("Echo Radar");
      logger.info("⚙️ Reordenando: Echo Radar antes que Cell Detector");
    }
    for (const name of executionOrder) {
      try { results.push(await this.runAlgorithm(name, imageData)); } 
      catch (e) { logger.error("Fallo en " + name + ": " + e.message); }
    }
    return results;
  }
}
window.AlgorithmRunner = AlgorithmRunner;
