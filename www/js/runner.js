class AlgorithmRunner {
  constructor() {
    this.algorithms = new Map();
  }

  registerAlgorithm(algorithm) {
    this.algorithms.set(algorithm.name, algorithm);
    logger.info("Registrado: " + algorithm.name);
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
