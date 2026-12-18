// Variables globales
var canvasManager, runner, selector, smartAnalyzer, ui, ocrUI;
var currentImageData = null, originalImageData = null, currentImageName = "";
var isRunning = false, cancelRequested = false;
var algorithmResults = [], algorithmInstances = {}, currentImageProfile = null;

// Inicialización
function initApp() {
  logger.info('Iniciando aplicación...');
  try {
    canvasManager = new CanvasManager('mainCanvas');
    runner = new AlgorithmRunner();
    selector = new AdaptiveDiagnosis();
    smartAnalyzer = new SmartAnalyzer();
    ui = new AppUI();
    ocrUI = new OcrUI();
    
    algorithmInstances = {
      profile: new ProfileProjection(),
      echo: new EchoRadar(),
      echoLuz: new EchoRadarLuz(),
      enhancer: new LineEnhancer()
    };
    
    Object.values(algorithmInstances).forEach(function(a) {
      runner.registerAlgorithm(a);
    });
    
    ui.bindImageLoad(handleImageLoad);
    logger.info('Aplicación lista. ' + Object.keys(algorithmInstances).length + ' algoritmos registrados.');
  } catch(e) {
    alert('ERROR al inicializar: ' + e.message);
    logger.error('Error: ' + e.message);
  }
}

// Cargar imagen
function handleImageLoad(ev) {
  var file = ev.target.files[0];
  if (!file) return;
  currentImageName = file.name;
  logger.info('Cargando: ' + file.name);
  
  var reader = new FileReader();
  reader.onload = function(e) {
    var img = new Image();
    img.onload = function() {
      var c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      var ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      originalImageData = ctx.getImageData(0, 0, c.width, c.height);
      currentImageData = ctx.getImageData(0, 0, c.width, c.height);
      
      canvasManager.clearLayers();
      document.getElementById('layerControls').innerHTML = '';
      ui.hideDiagnosis();
      ui.hideAnalysis();
      ocrUI.hidePanel();
      
      setTimeout(function() {
        canvasManager.loadImage(currentImageData);
        ui.setRunButton(true);
        try { ui.setOcrButton(true); } catch(e) {}
        ui.setImgInfo(img.width + 'x' + img.height);
        logger.info('Imagen cargada: ' + img.width + 'x' + img.height);
      }, 80);
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

// Ejecutar algoritmos
async function runAlgorithms() {
  if (!currentImageData || isRunning) return;
  
  var sel = Array.from(document.querySelectorAll('.checkbox-item input[type="checkbox"]:checked'))
    .map(function(cb) { return cb.value; });
  
  if (!sel.length) {
    logger.error('No hay algoritmos seleccionados');
    return;
  }
  
  isRunning = true;
  cancelRequested = false;
  algorithmResults = [];
  canvasManager.clearLayers();
  document.getElementById('layerControls').innerHTML = '';
  ui.hideDiagnosis();
  ui.setRunButton(false);
  document.getElementById('cancelButton').style.display = 'inline-block';
  logger.info('Algoritmos a ejecutar: ' + sel.join(', '));
  
  for (var i = 0; i < sel.length; i++) {
    if (cancelRequested) {
      logger.info('Ejecución cancelada');
      break;
    }
    var name = sel[i];
    ui.showStatus('Procesando ' + name + '... (' + (i+1) + '/' + sel.length + ')');
    await new Promise(function(r) { setTimeout(r, 20); });
    
    try {
      var res = await runner.runAlgorithm(name, currentImageData);
      algorithmResults.push(res);
      drawLayer(res.algorithm, res.lines, res.color);
      logger.info(res.algorithm + ': ' + res.metrics.totalLines + ' líneas en ' + res.metrics.executionTime + 'ms');
    } catch(e) {
      logger.error('Error en ' + name + ': ' + e.message);
    }
    await new Promise(function(r) { setTimeout(r, 0); });
  }
  
  ui.hideStatus();
  
  if (algorithmResults.length && !cancelRequested) {
    try {
      var dg = selector.analyze(algorithmResults);
      showDiagnosis(dg);
      buildCombined(dg);
      updateLayerControls();
      
            // Guardar rejilla: H unión + V con gap-filter (Radar base + relleno solo en gaps anchos)
      var best = dg.ranking[0];

      // H: unión de todos los algoritmos (dedup 6px)
      var hLines = [];
      var orderedForH = [best].concat(algorithmResults.filter(function(r) {
        return r && r.algorithm !== best.algorithm && r.algorithm !== "Combinado";
      }));
      orderedForH.forEach(function(r) {
        if (!r || !r.lines) return;
        r.lines.forEach(function(l) {
          if (l.angle !== 0) return;
          var y = l.y1;
          var dup = hLines.some(function(ex) { return Math.abs(ex - y) < 6; });
          if (!dup) hLines.push(y);
        });
      });

      // V: base Radar + relleno de otros solo en gaps anchos
      var vBase = [];
      var vOthers = [];
      algorithmResults.forEach(function(r) {
        if (!r || !r.lines) return;
        if (r.algorithm === "Combinado") return;
        var isBase = (r.algorithm === "Echo Radar");
        r.lines.forEach(function(l) {
          if (l.angle !== 90) return;
          if (isBase) vBase.push(l.x1);
          else vOthers.push(l.x1);
        });
      });
      if (vBase.length === 0 && best && best.lines) {
        vBase = best.lines.filter(function(l) { return l.angle === 90; }).map(function(l) { return l.x1; });
      }
      vBase.sort(function(a, b) { return a - b; });
      var vLines = [];
      vBase.forEach(function(x) {
        if (vLines.length === 0 || x - vLines[vLines.length - 1] > 6) vLines.push(x);
      });

      // Detectar gaps anchos en la base
      var wideGaps = [];
      if (vLines.length >= 3) {
        var gaps = [];
        for (var gi = 1; gi < vLines.length; gi++) gaps.push(vLines[gi] - vLines[gi - 1]);
        var sortedGaps = gaps.slice().sort(function(a, b) { return a - b; });
        var medianGap = sortedGaps[Math.floor(sortedGaps.length / 2)];
        var gapThreshold = Math.max(medianGap * 1.5, 60);
        for (var gi2 = 0; gi2 < vLines.length - 1; gi2++) {
          var gapSize = vLines[gi2 + 1] - vLines[gi2];
          if (gapSize > gapThreshold) wideGaps.push({ from: vLines[gi2], to: vLines[gi2 + 1] });
        }
      }

      // Agregar de otros solo si caen en gap ancho
      var addedCount = 0;
      if (wideGaps.length > 0) {
        vOthers.sort(function(a, b) { return a - b; });
        vOthers.forEach(function(x) {
          var dup = vLines.some(function(ex) { return Math.abs(ex - x) < 6; });
          if (dup) return;
          var inWideGap = wideGaps.some(function(g) { return x > g.from && x < g.to; });
          if (!inWideGap) return;
          vLines.push(x);
          addedCount++;
        });
      }
      if (addedCount > 0) {
        logger.info("V-lines fusionadas: +" + addedCount + " (solo en gaps anchos)");
      } else if (vOthers.length > 0) {
        logger.info("V-lines de otros rechazadas (sin gaps anchos que llenar)");
      }

      hLines.sort(function(a, b) { return a - b; });
      vLines.sort(function(a, b) { return a - b; });

      // Log de líneas duplicadas
      var hDupes = 0, vDupes = 0;
      for (var i = 1; i < hLines.length; i++) if (hLines[i] === hLines[i-1]) hDupes++;
      for (var i = 1; i < vLines.length; i++) if (vLines[i] === vLines[i-1]) vDupes++;
      if (hDupes > 0 || vDupes > 0) {
        logger.info('⚠️ Líneas duplicadas: H=' + hDupes + ' V=' + vDupes);
      }

      window.lastGrid = {
        hLines: hLines,
        vLines: vLines,
        width: currentImageData.width,
        height: currentImageData.height
      };
      window.lastImageData = originalImageData;
      
      logger.info('✅ Rejilla guardada: ' + hLines.length + 'H, ' + vLines.length + 'V');
      ui.setOcrButton(true);
    } catch(e) {
      logger.error('Error en diagnóstico: ' + e.message);
    }
  }
  
  isRunning = false;
  ui.setRunButton(true);
  document.getElementById('cancelButton').style.display = 'none';
}

// OCR
async function runOcr() {
  logger.info('=== BOTÓN OCR CLICKEADO ===');
  logger.info('lastGrid: ' + (window.lastGrid ? 'OK' : 'NULL'));
  logger.info('lastImageData: ' + (window.lastImageData ? 'OK' : 'NULL'));
  logger.info('MlkitOcr: ' + (window.MlkitOcr ? 'OK' : 'NULL'));
  
  if (!window.lastGrid || !window.lastImageData) {
    logger.error('⚠️ No hay rejilla. Primero tocá 🚀 Ejecutar (diagnóstico).');
    return;
  }
  
  if (!window.MlkitOcr) {
    logger.error('⚠️ Módulo OCR no cargado');
    return;
  }
  
  var ocrBtn = document.getElementById('ocrButton2');
  ocrBtn.disabled = true;
  ocrBtn.textContent = '⏳ OCR en progreso...';
  
  try {
    var ocr = new MlkitOcr();
    var result = await ocr.process(window.lastImageData, window.lastGrid);
    
    if (result) {
      window.lastOcrResult = result;
      ocrUI.showPanel(); showTab('ocr');
      ocrUI.buildMatrix(result.matrix, window.lastGrid);
      
      // No exporta solo: el usuario toca "Descargar Excel" cuando quiera
    } else {
      logger.error('❌ OCR devolvió null');
    }
  } catch(e) {
    logger.error('❌ Error OCR: ' + e.message);
  } finally {
    ocrBtn.disabled = false;
    ocrBtn.textContent = '🔍 Ejecutar OCR';
  }
}

// Helpers
function drawLayer(name, lines, color) {
  canvasManager.addLayer(name, function(ctx) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    lines.forEach(function(l) {
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();
    });
  });
}

function buildCombined(dg) {
  if (!dg || !dg.bestLines || !dg.bestLines.length) return;
  var bestName = dg.ranking.filter(function(r) { return r.algorithm !== "Lattice Radar"; })[0];
  var lat = algorithmResults.find(function(r) { return r.algorithm === "Lattice Radar"; });
  if (!bestName || !lat) return;
  
  var merged = bestName.lines.map(function(l) {
    return {x1:l.x1, y1:l.y1, x2:l.x2, y2:l.y2, angle:l.angle};
  });
  var added = 0;
  (lat.lines || []).forEach(function(v) {
    var x = (v.x1 + v.x2) / 2;
    var dup = merged.some(function(l) {
      return Math.abs(l.x1 - l.x2) < 3 && Math.abs((l.x1 + l.x2) / 2 - x) < 6;
    });
    if (!dup) {
      merged.push({x1:v.x1, y1:v.y1, x2:v.x2, y2:v.y2, angle:90});
      added++;
    }
  });
  
  if (added > 0) {
    var combinedResult = {
      algorithm: "Combinado",
      color: "#00FF9C",
      lines: merged,
      metrics: {totalLines: merged.length, executionTime: 0, ghosts: 0}
    };
    algorithmResults.push(combinedResult);
    drawLayer(combinedResult.algorithm, merged, combinedResult.color);
    logger.info("Capa Combinada: " + merged.length + " líneas (+" + added + " verticales)");
  }
}

function showDiagnosis(d) {
  var h = '<strong style="color:#FFD700;">🏆 ' + d.best + '</strong><br>';
  h += d.reasons.map(function(r) { return '• ' + r; }).join('<br>');
  if (d.ranking && d.ranking.length > 1) {
    h += '<br><br><strong>Ranking:</strong><br>';
    h += d.ranking.map(function(r, i) {
      return (i+1) + '. ' + r.algorithm + ' — ' + r.score.toFixed(3);
    }).join('<br>');
  }
  ui.showDiagnosis(h);
  logger.info('Mejor algoritmo: ' + d.best);
}

function updateLayerControls() {
  var c = document.getElementById('layerControls');
  c.innerHTML = '<strong>Capas:</strong><br>';
  algorithmResults.forEach(function(r) {
    var t = document.createElement('div');
    t.className = 'layer-toggle';
    t.innerHTML = '<span class="color-dot" style="background:' + r.color + ';"></span>' + r.algorithm;
    t.onclick = function() {
      canvasManager.toggleLayer(r.algorithm);
      t.classList.toggle('inactive');
    };
    c.appendChild(t);
  });
}

function selectAll() {
  document.querySelectorAll('.checkbox-item input[type="checkbox"]').forEach(function(cb) {
    cb.checked = true;
  });
}

function deselectAll() {
  document.querySelectorAll('.checkbox-item input[type="checkbox"]').forEach(function(cb) {
    cb.checked = false;
  });
}

function applySmartSelection() {
  logger.info('🧠 Selección Inteligente');
}

function optimizeAlgorithm(key) {
  logger.info('Optimizar: ' + key);
}

function optimizeSelected() {
  logger.info('Ajustar seleccionados');
}

function resetLearning() {
  localStorage.removeItem('tableDetector_v2');
  logger.info('Aprendizaje borrado');
}

function cancelExecution() {
  cancelRequested = true;
  logger.info('Cancelación solicitada...');
}

function copyLog() {
  navigator.clipboard.writeText(logger.getLogsText()).then(function() {
    alert('Log copiado');
  });
}

function clearLog() {
  logger.logs = [];
  logger.startTime = Date.now();
}

function downloadExcel() {
  if (!window.lastOcrResult || !ocrUI) {
    logger.error('No hay resultado OCR');
    return;
  }
  var data = ocrUI.getEditedMatrix();
  logger.info('📥 Exportando ' + data.length + ' filas (incluye tus ediciones)...');
  new ExcelExporter().export(data, 'tabla_' + Date.now());
}

function copyToClipboard() {
  if (!window.lastOcrResult) {
    logger.error('No hay resultado OCR');
    return;
  }
  var text = ocrUI.getEditedMatrix().map(function(row) {
    return row.join('\t');
  }).join('\n');
  navigator.clipboard.writeText(text).then(function() {
    logger.info('Texto copiado al portapapeles');
  });
}

// Iniciar
window.addEventListener('load', initApp);

// Render de log (faltaba en el refactor)
function updateLog() {
  var el = document.getElementById('logContainer');
  if (!el) return;
  el.innerHTML = logger.getLogs().map(function(l) {
    return '[' + l.timestamp + 'ms] [' + l.level + '] ' + l.message;
  }).join('<br>');
  el.scrollTop = el.scrollHeight;
}
setInterval(updateLog, 400);

function showTab(name) {
  document.querySelectorAll('.tab-content').forEach(function(t){ t.classList.remove('active'); });
  document.querySelectorAll('.tab-btn').forEach(function(b){ b.classList.remove('active'); });
  var tab = document.getElementById('tab-' + name);
  if (tab) tab.classList.add('active');
  var btns = document.querySelectorAll('.tab-btn');
  if (name === 'diag' && btns[0]) btns[0].classList.add('active');
  if (name === 'ocr' && btns[1]) btns[1].classList.add('active');
}
