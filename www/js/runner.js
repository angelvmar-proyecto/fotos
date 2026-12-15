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
  async runAlgorithm(name, imageData) {
    const algo = this.algorithms.get(name);
    if (!algo) throw new Error("Algoritmo no encontrado: " + name);
    logger.info("Evaluando " + name + " con 4 perfiles de preprocesamiento...");
    
    var profiles = ['CRUDO', 'NATIVO', 'SAUVOLA', 'MORFOLOGICO', 'AGRESIVO', 'ULTRA'];
    var bestHResult = null, bestHScore = -1, bestHReal = 0, bestHProfile = 'NATIVO';
    var bestVResult = null, bestVScore = -1, bestVReal = 0, bestVProfile = 'NATIVO';
    var smartProfile = (window.smartAnalyzer && window.smartAnalyzer.imageProfile) ? window.smartAnalyzer.imageProfile : null;

    for (var p = 0; p < profiles.length; p++) {
      var profName = profiles[p];

      // 1. Aplicar preprocesamiento
      var prep = preprocessor.applyLineProfile(imageData, profName, smartProfile);
      if (p === 0) logger.info('  ' + prep.desc + ' (tiempo: ' + prep.time + 'ms)');

      // 2. Ejecutar algoritmo
      var result = await algo.detect(prep.imageData);

      // 3. Loguear coordenadas solo una vez
      if (p === 0) this._logCoordinates(result);

      // 4. Evaluar calidad INTRÍNSECA (sin Ground Truth)
      // filterResult ya eliminó líneas basura. Usamos cantidad de líneas válidas,
      // penalizando excesos masivos (>150) que indican ruido no filtrado.
      var lines = result.lines || [];
      var hLines = lines.filter(l => l.angle === 0);
      var vLines = lines.filter(l => l.angle === 90);
      var hScore = hLines.length;
      var vScore = vLines.length;
      if (hScore > 150) hScore = 150 - (hScore - 150);
      if (vScore > 150) vScore = 150 - (vScore - 150);
      // Sanity de densidad: spacing mediano anormalmente pequeno = texto, no rejilla
      var vxs = vLines.map(l => l.x1).sort((a,b) => a-b);
      var vg = vxs.length > 1 ? vxs.slice(1).map((v,i) => v - vxs[i]).sort((a,b) => a-b)[Math.floor((vxs.length-1)/2)] : 999;
      if (vg < 25) vScore = Math.floor(vScore * 0.2);
      var hys = hLines.map(l => l.y1).sort((a,b) => a-b);
      var hg = hys.length > 1 ? hys.slice(1).map((v,i) => v - hys[i]).sort((a,b) => a-b)[Math.floor((hys.length-1)/2)] : 999;
      if (hg < 12) hScore = Math.floor(hScore * 0.2);

      var pen = {CRUDO:0, NATIVO:0, SAUVOLA:2, MORFOLOGICO:5, AGRESIVO:8, ULTRA:10}[profName] || 0;
      if (hScore - pen > bestHScore) {
        bestHScore = hScore - pen;
        bestHReal = hScore;
        bestHResult = result;
        bestHResult.imageData = prep.imageData;
        bestHProfile = profName;
      }
      if (vScore - pen > bestVScore) {
        bestVScore = vScore - pen;
        bestVReal = vScore;
        bestVResult = result;
        bestVResult.imageData = prep.imageData;
        bestVProfile = profName;
      }
    }

    logger.info('  🏆 MEJOR PREPROCESAMIENTO para ' + name + ': H=' + bestHProfile + ' (H=' + bestHReal + ') V=' + bestVProfile + ' (V=' + bestVReal + ')');

    // Combinar H del mejor perfil H con V del mejor perfil V
    var combinedLines = [];
    if (bestHResult) combinedLines = combinedLines.concat((bestHResult.lines || []).filter(l => l.angle === 0));
    if (bestVResult) combinedLines = combinedLines.concat((bestVResult.lines || []).filter(l => l.angle === 90));
    var combinedResult = bestHResult || bestVResult;
    combinedResult.lines = combinedLines;
    combinedResult.metrics = combinedResult.metrics || {};
    combinedResult.metrics.totalLines = combinedLines.length;
    combinedResult.metrics.hLines = combinedLines.filter(l => l.angle === 0).length;
    combinedResult.metrics.vLines = combinedLines.filter(l => l.angle === 90).length;

        if (name === "Echo Radar") algo.lastResult = combinedResult;


    // === OCR AUTOMATICO + EXCEL ===
    if (window.MlkitOcr && window.ExcelExporter && combinedResult.lines.length > 0) {
      try {
        const grid = {
          hLines: combinedLines.filter(l => l.angle === 0).map(l => l.y1),
          vLines: combinedLines.filter(l => l.angle === 90).map(l => l.x1),
          width: imageData.width,
          height: imageData.height
        };
        const ocr = new MlkitOcr();
        const ocrResult = await ocr.process(imageData, grid);
        const exporter = new ExcelExporter();
        await exporter.export(ocrResult.matrix, 'tabla_' + Date.now());
      } catch (e) {
        logger.error('Error OCR/Excel: ' + e.message);
      }
    }


    // Guardar para OCR manual
    window.lastGrid = {
      hLines: combinedLines.filter(l => l.angle === 0).map(l => l.y1),
      vLines: combinedLines.filter(l => l.angle === 90).map(l => l.x1),
      width: imageData.width,
      height: imageData.height
    };
    window.lastImageData = imageData;
    
    // Habilitar botón OCR
    const ocrBtn = document.getElementById('ocrButton');
    if (ocrBtn) ocrBtn.disabled = false;

    return combinedResult;
  }

  async runSelected(selectedNames, imageData) {
    const results = [];
    let executionOrder = [...selectedNames];
        for (const name of executionOrder) {
      try { results.push(await this.runAlgorithm(name, imageData)); } 
      catch (e) { logger.error("Fallo en " + name + ": " + e.message); }
    }
    return results;
  }
}
window.AlgorithmRunner = AlgorithmRunner;
