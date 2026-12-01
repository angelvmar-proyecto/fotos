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
      
      var horizontal = [];
      var vertical = [];
      
      for (var i = 0; i < result.lines.length; i++) {
        var line = result.lines[i];
        var angle = ((line.angle % 180) + 180) % 180;
        
        if (angle <= 10 || angle >= 170) {
          // Horizontal
          var y = Math.round((line.y1 + line.y2) / 2);
          horizontal.push(y);
        } else if (Math.abs(angle - 90) <= 10) {
          // Vertical
          var x = Math.round((line.x1 + line.x2) / 2);
          vertical.push(x);
        }
      }
      
      // Eliminar duplicados
      var uniqueH = [];
      var seenH = {};
      for (var j = 0; j < horizontal.length; j++) {
        var val = horizontal[j];
        if (!seenH[val]) { seenH[val] = true; uniqueH.push(val); }
      }
      
      var uniqueV = [];
      var seenV = {};
      for (var k = 0; k < vertical.length; k++) {
        var val = vertical[k];
        if (!seenV[val]) { seenV[val] = true; uniqueV.push(val); }
      }
      
      uniqueH.sort(function(a, b) { return a - b; });
      uniqueV.sort(function(a, b) { return a - b; });
      
      logger.info('  [COORDS] ' + result.algorithm + ':');
      logger.info('    H (' + uniqueH.length + '): [' + uniqueH.join(', ') + ']');
      logger.info('    V (' + uniqueV.length + '): [' + uniqueV.join(', ') + ']');
    } catch (e) {
      try { logger.error('  [COORDS] error: ' + e.message); } catch (e2) {}
    }
  }

  _validate(result) {
    try {
      var ls = window.learningSystem;
      var gt = window.GroundTruth;
      var name = window.currentImageName;
      if (!ls || !gt || !name || !gt[name]) return;
      if (!result || !result.lines) return;

      var m = ls.compareWithGroundTruth(result.lines, gt[name]);
      if (!m) return;

      var tot = m.horizontal.groundTruth + m.vertical.groundTruth;
      logger.info('  [GT] ' + result.algorithm + ': ' + m.overall.accuracy + '% (' +
                  m.overall.totalMatches + '/' + tot + ') fantasmas=' + m.overall.totalPhantoms +
                  ' desfase=' + m.overall.avgDrift + 'px');
      logger.info('  [GT] H=' + m.horizontal.matches + '/' + m.horizontal.groundTruth +
                  ' (faltan ' + m.horizontal.missing + ', sobran ' + m.horizontal.phantoms + ')' +
                  ' V=' + m.vertical.matches + '/' + m.vertical.groundTruth +
                  ' (faltan ' + m.vertical.missing + ', sobran ' + m.vertical.phantoms + ')');

      var tipo = 'DESCONOCIDO';
      try {
        if (window.smartAnalyzer && window.smartAnalyzer.imageProfile) {
          tipo = window.smartAnalyzer.imageProfile.imageType;
        }
      } catch (e) {}

      var preset = window.currentPresetName || 'DEFAULT';
      ls.registerExecution(name, tipo, result.algorithm, preset, m);
    } catch (e) {
      try { logger.error('  [GT] error: ' + e.message); } catch (e2) {}
    }
  }

  async runAlgorithm(name, imageData) {
    const algo = this.algorithms.get(name);
    if (!algo) throw new Error("Algoritmo no encontrado: " + name);

    if (name === "Cell Detector" && algo.setEchoRadarLines) {
      const echoRadar = this.algorithms.get("Echo Radar");
      if (echoRadar && echoRadar.lastResult && echoRadar.lastResult.lines) {
        algo.setEchoRadarLines(echoRadar.lastResult.lines);
        logger.info("  Cell Detector usando líneas de Echo Radar como evidencia");
      } else {
        logger.info("  Cell Detector: Sin líneas previas de Echo Radar (ejecución normal)");
      }
    }

    logger.info("Iniciando " + name + "...");
    const result = await algo.detect(imageData);

    if (name === "Echo Radar") {
      algo.lastResult = result;
    }

    this._logCoordinates(result);
    this._validate(result);

    return result;
  }

  async runSelected(selectedNames, imageData) {
    const results = [];
    let executionOrder = [...selectedNames];
    const hasCell = executionOrder.includes("Cell Detector");
    const hasEcho = executionOrder.includes("Echo Radar");

    if (hasCell && hasEcho) {
      executionOrder = executionOrder.filter(n => n !== "Echo Radar");
      executionOrder.unshift("Echo Radar");
      logger.info("⚙️ Reordenando ejecución: Echo Radar correrá antes que Cell Detector");
    }

    for (const name of executionOrder) {
      try {
        results.push(await this.runAlgorithm(name, imageData));
      } catch (e) {
        logger.error("Fallo en " + name + ": " + e.message);
      }
    }
    return results;
  }
}
window.AlgorithmRunner = AlgorithmRunner;
