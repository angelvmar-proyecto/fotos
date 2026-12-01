// Versión segura para WebView de Android (sin localStorage ni console)
var LearningSystem = (function() {
  var data = { imageTypes: {}, executions: [] };
  var tolerance = 3;

  return {
    extractCoordinates: function(lines) {
      var horizontal = [];
      var vertical = [];
      if (!lines) return { horizontal: horizontal, vertical: vertical };
      
      for (var i = 0; i < lines.length; i++) {
        var line = lines[i];
        var angle = ((line.angle % 180) + 180) % 180;
        if (angle <= 10 || angle >= 170) {
          horizontal.push(Math.round((line.y1 + line.y2) / 2));
        } else if (Math.abs(angle - 90) <= 10) {
          vertical.push(Math.round((line.x1 + line.x2) / 2));
        }
      }
      
      // Eliminar duplicados y ordenar (compatible con JS antiguo)
      var uniqueH = [];
      var uniqueV = [];
      var seenH = {};
      var seenV = {};
      
      for (var j = 0; j < horizontal.length; j++) {
        var val = horizontal[j];
        if (!seenH[val]) { seenH[val] = true; uniqueH.push(val); }
      }
      for (var k = 0; k < vertical.length; k++) {
        var val = vertical[k];
        if (!seenV[val]) { seenV[val] = true; uniqueV.push(val); }
      }
      
      uniqueH.sort(function(a, b) { return a - b; });
      uniqueV.sort(function(a, b) { return a - b; });
      
      return { horizontal: uniqueH, vertical: uniqueV };
    },

    compareWithGroundTruth: function(detectedLines, groundTruth) {
      try {
        var detected = this.extractCoordinates(detectedLines);
        var hMatches = 0, hMissing = 0, hPhantoms = 0, hDrift = 0;
        
        for (var i = 0; i < groundTruth.horizontalLines.length; i++) {
          var gtY = groundTruth.horizontalLines[i];
          var match = detected.horizontal.find(function(detY) { return Math.abs(detY - gtY) <= tolerance; });
          if (match) { hMatches++; hDrift += Math.abs(match - gtY); } 
          else { hMissing++; }
        }
        for (var j = 0; j < detected.horizontal.length; j++) {
          var detY = detected.horizontal[j];
          var hasMatch = groundTruth.horizontalLines.some(function(gtY) { return Math.abs(detY - gtY) <= tolerance; });
          if (!hasMatch) hPhantoms++;
        }
        
        var vMatches = 0, vMissing = 0, vPhantoms = 0, vDrift = 0;
        for (var i = 0; i < groundTruth.verticalLines.length; i++) {
          var gtX = groundTruth.verticalLines[i];
          var match = detected.vertical.find(function(detX) { return Math.abs(detX - gtX) <= tolerance; });
          if (match) { vMatches++; vDrift += Math.abs(match - gtX); } 
          else { vMissing++; }
        }
        for (var j = 0; j < detected.vertical.length; j++) {
          var detX = detected.vertical[j];
          var hasMatch = groundTruth.verticalLines.some(function(gtX) { return Math.abs(detX - gtX) <= tolerance; });
          if (!hasMatch) vPhantoms++;
        }
        
        var totalGT = groundTruth.horizontalLines.length + groundTruth.verticalLines.length;
        var totalMatches = hMatches + vMatches;
        var accuracy = totalGT > 0 ? (totalMatches / totalGT) * 100 : 0;
        var avgDrift = totalMatches > 0 ? (hDrift + vDrift) / totalMatches : 0;
        
        return {
          horizontal: { detected: detected.horizontal.length, groundTruth: groundTruth.horizontalLines.length, matches: hMatches, missing: hMissing, phantoms: hPhantoms, avgDrift: hMatches > 0 ? (hDrift / hMatches).toFixed(2) : 0 },
          vertical: { detected: detected.vertical.length, groundTruth: groundTruth.verticalLines.length, matches: vMatches, missing: vMissing, phantoms: vPhantoms, avgDrift: vMatches > 0 ? (vDrift / vMatches).toFixed(2) : 0 },
          overall: { accuracy: accuracy.toFixed(2), totalMatches: totalMatches, totalMissing: hMissing + vMissing, totalPhantoms: hPhantoms + vPhantoms, avgDrift: avgDrift.toFixed(2) }
        };
      } catch (e) {
        if (typeof logger !== 'undefined') logger.error('Error en compareWithGroundTruth: ' + e.message);
        return null;
      }
    },

    registerExecution: function(imageName, imageType, algorithm, preset, metrics) {
      try {
        if (!metrics) return;
        // Solo guardamos en memoria por ahora para evitar problemas con localStorage
        data.executions.push({ timestamp: Date.now(), imageName: imageName, imageType: imageType, algorithm: algorithm, preset: preset, metrics: metrics });
        
        if (!data.imageTypes[imageType]) {
          data.imageTypes[imageType] = { algorithms: {}, presets: {}, executions: 0 };
        }
        var typeData = data.imageTypes[imageType];
        typeData.executions++;
        
        if (!typeData.algorithms[algorithm]) typeData.algorithms[algorithm] = { executions: 0, totalAccuracy: 0, totalDrift: 0 };
        typeData.algorithms[algorithm].executions++;
        typeData.algorithms[algorithm].totalAccuracy += parseFloat(metrics.overall.accuracy);
        typeData.algorithms[algorithm].totalDrift += parseFloat(metrics.overall.avgDrift);
        
        if (!typeData.presets[preset]) typeData.presets[preset] = { executions: 0, totalAccuracy: 0, totalDrift: 0 };
        typeData.presets[preset].executions++;
        typeData.presets[preset].totalAccuracy += parseFloat(metrics.overall.accuracy);
        typeData.presets[preset].totalDrift += parseFloat(metrics.overall.avgDrift);
        
        if (typeof logger !== 'undefined') {
          logger.info('✅ Aprendizaje registrado: ' + algorithm + ' en ' + imageType + ' (Accuracy: ' + metrics.overall.accuracy + '%)');
        }
      } catch (e) {
        if (typeof logger !== 'undefined') logger.error('Error en registerExecution: ' + e.message);
      }
    },

    getRecommendation: function(imageType) {
      try {
        var typeData = data.imageTypes[imageType];
        if (!typeData || typeData.executions === 0) return null;
        
        var bestAlgorithm = null, bestAccuracy = 0, bestDrift = Infinity;
        for (var algo in typeData.algorithms) {
          var d = typeData.algorithms[algo];
          var avgAccuracy = d.totalAccuracy / d.executions;
          var avgDrift = d.totalDrift / d.executions;
          if (avgAccuracy > bestAccuracy || (avgAccuracy === bestAccuracy && avgDrift < bestDrift)) {
            bestAlgorithm = algo; bestAccuracy = avgAccuracy; bestDrift = avgDrift;
          }
        }
        
        var bestPreset = null, bestPresetAccuracy = 0, bestPresetDrift = Infinity;
        for (var preset in typeData.presets) {
          var d = typeData.presets[preset];
          var avgAccuracy = d.totalAccuracy / d.executions;
          var avgDrift = d.totalDrift / d.executions;
          if (avgAccuracy > bestPresetAccuracy || (avgAccuracy === bestPresetAccuracy && avgDrift < bestPresetDrift)) {
            bestPreset = preset; bestPresetAccuracy = avgAccuracy; bestPresetDrift = avgDrift;
          }
        }
        
        return { algorithm: bestAlgorithm, preset: bestPreset, confidence: bestAccuracy, avgDrift: bestDrift, executions: typeData.executions };
      } catch (e) {
        if (typeof logger !== 'undefined') logger.error('Error en getRecommendation: ' + e.message);
        return null;
      }
    }
  };
})();

window.LearningSystem = LearningSystem;
window.learningSystem = LearningSystem;
