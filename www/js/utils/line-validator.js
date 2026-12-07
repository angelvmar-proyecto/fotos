class LineValidator {
  constructor() {
    this.minCoverage = 0.50;
    this.minRunRatio = 0.55;
    this.minSegRatio = 0.60;
    this.gapTolerance = 4;
    this.segments = 12;
    this.segMin = 0.35;
    this.profileType = 'DEFAULT';
    this.bin = null; this.w = 0; this.h = 0;
    this.rowSum = null; this.colSum = null;
    this.inverted = false; this._failLogCount = 0;
  }

  setProfile(imageType) {
    this.profileType = imageType || 'DEFAULT';
    // La binarización usa umbral global adaptativo (meanGray - 25).
  }

  invalidate() {
    this.bin = null; this.rowSum = null; this.colSum = null;
  }

  prepare(imageData) {
    this._startTime = Date.now();
    if (!imageData || !imageData.data) {
      logger.error('  prepare: imageData inválido');
      return this;
    }
    const w = imageData.width, h = imageData.height;
    const data = imageData.data;

    // Calcular brillo promedio
    let gsum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const v = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
      gsum += v;
    }
    const meanGray = gsum / (w * h);

    // === MULTI-PASADA: 3 umbrales diferentes ===
    const thresholds = [
      meanGray - 30,  // Pasada 1: líneas fuertes/oscuras
      meanGray - 15,  // Pasada 2: líneas intermedias
      meanGray - 5    // Pasada 3: líneas tenues/claras
    ];

    // Combinar resultados de las 3 pasadas
    const bin = new Uint8Array(w * h);
    
    for (let t = 0; t < thresholds.length; t++) {
      const threshold = thresholds[t];
      
      // Binarizar con este umbral
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const v = 0.299 * data[idx] + 0.587 * data[idx+1] + 0.114 * data[idx+2];
          if (v < threshold) {
            bin[y * w + x] = 1;  // Marcar como línea
          }
        }
      }
    }

    // Calcular proyecciones
    const rowSum = new Array(h).fill(0);
    const colSum = new Array(w).fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (bin[y * w + x] === 1) {
          rowSum[y]++;
          colSum[x]++;
        }
      }
    }

    this.w = w;
    this.h = h;
    this.bin = bin;
    this.rowSum = rowSum;
    this.colSum = colSum;
    this.inverted = (gsum / (w * h)) < 110;

    // Calcular grosor promedio
    let totalThickness = 0, lineCount = 0;
    for (let y = 0; y < h; y++) {
      let run = 0;
      for (let x = 0; x < w; x++) {
        if (bin[y * w + x]) { run++; }
        else if (run > 2) { totalThickness += run; lineCount++; run = 0; }
        else { run = 0; }
      }
      if (run > 2) { totalThickness += run; lineCount++; }
    }
    let totalThicknessV = 0, lineCountV = 0;
    for (let x = 0; x < w; x++) {
      let run = 0;
      for (let y = 0; y < h; y++) {
        if (bin[y * w + x]) { run++; }
        else if (run > 2) { totalThicknessV += run; lineCountV++; run = 0; }
        else { run = 0; }
      }
      if (run > 2) { totalThicknessV += run; lineCountV++; }
    }
    this.thickness = lineCount + lineCountV > 0 
      ? Math.round((totalThickness / Math.max(1, lineCount) + totalThicknessV / Math.max(1, lineCountV)) / 2)
      : 1;
    if (this.thickness < 1) this.thickness = 1;

    logger.info('  Binarización multi-pasada (3 umbrales: ' + 
      Math.round(thresholds[0]) + ', ' + Math.round(thresholds[1]) + ', ' + Math.round(thresholds[2]) + 
      ') en ' + (Date.now() - this._startTime) + 'ms');
    
    return this;
  }
    const w = imageData.width, h = imageData.height;
    
    // Forzar reinicialización si falta algo o las dimensiones cambiaron
    if (!this.bin || this._lastImage !== imageData || !this.rowSum || !this.colSum) {
      const t0 = Date.now();
      const d = imageData.data;

      const bin = new Uint8Array(w * h);
      const rowSum = new Int32Array(h), colSum = new Int32Array(w);
      let gsum = 0;

      // 1. Calcular media global
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const v = 0.299 * d[idx] + 0.587 * d[idx+1] + 0.114 * d[idx+2];
          gsum += v;
        }
      }
      const meanGray = gsum / (w * h);
      const threshold = meanGray - 15;
      // 2. Binarizar con umbral adaptativo
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const v = 0.299 * d[idx] + 0.587 * d[idx+1] + 0.114 * d[idx+2];
          bin[y * w + x] = v < threshold ? 1 : 0;
        }
      }

      
      // Calcular grosor promedio de líneas (para umbral adaptativo de fusión)
      let totalThickness = 0, lineCount = 0;
      for (let y = 0; y < h; y++) {
        let run = 0;
        for (let x = 0; x < w; x++) {
          if (bin[y * w + x]) { run++; }
          else if (run > 2) { totalThickness += run; lineCount++; run = 0; }
          else { run = 0; }
        }
        if (run > 2) { totalThickness += run; lineCount++; }
      }
      // Hacer lo mismo en vertical y promediar
      let totalThicknessV = 0, lineCountV = 0;
      for (let x = 0; x < w; x++) {
        let run = 0;
        for (let y = 0; y < h; y++) {
          if (bin[y * w + x]) { run++; }
          else if (run > 2) { totalThicknessV += run; lineCountV++; run = 0; }
          else { run = 0; }
        }
        if (run > 2) { totalThicknessV += run; lineCountV++; }
      }
      this.thickness = lineCount + lineCountV > 0 
        ? Math.round((totalThickness / Math.max(1, lineCount) + totalThicknessV / Math.max(1, lineCountV)) / 2)
        : 1;
      if (this.thickness < 1) this.thickness = 1;

      // 2. Detección y corrección de inversión (fondo oscuro, líneas claras)
      this.inverted = (gsum / (w * h)) < 110;
      if (this.inverted) {
        for (let i = 0; i < bin.length; i++) {
          bin[i] = bin[i] === 1 ? 0 : 1;
        }
      }

      this.bin = bin; this.w = w; this.h = h;
      
      // 3. Calcular proyecciones
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (bin[y * w + x] === 1) {
            rowSum[y]++;
            colSum[x]++;
          }
        }
      }

      this.rowSum = rowSum; this.colSum = colSum;
      this._lastImage = imageData;
    logger.info('  Evidencia lista (Umbral global simple' + (this.inverted ? ', invertido' : '') + ') en ' + (Date.now() - t0) + 'ms');
    }
    return this;
  }

  measure(start, axis, gapTolerance) {
    if (!this.bin) return { coverage: 0, runRatio: 0, segRatio: 0, consecutive: 0, end: 0, drift: 0, axis: 'h' };
    let gt = Number(gapTolerance);
    if (!isFinite(gt) || gt < 0) gt = this.gapTolerance;
    const w = this.w, h = this.h, bin = this.bin, S = this.segments;
    const len = axis === 'h' ? w : h;
    const lim = axis === 'h' ? h : w;
    let pos = start, drift = 0;
    const maxDrift = Math.min(60, Math.round(lim * 0.06));
    let hits = 0, run = 0, best = 0, gap = 0;
    const segHit = new Float64Array(S), segLen = new Float64Array(S);

    for (let t = 0; t < len; t++) {
      const s = Math.min(S - 1, Math.floor(t * S / len)); segLen[s]++;
      const idx = axis === 'h' ? pos * w + t : t * w + pos;
      let found = bin[idx] === 1;
      if (!found) {
        if (pos > 0 && drift > -maxDrift) {
          const i2 = axis === 'h' ? (pos-1)*w + t : t*w + (pos-1);
          if (bin[i2] === 1) { pos--; drift--; found = true; }
        }
        if (!found && pos < lim - 1 && drift < maxDrift) {
          const i3 = axis === 'h' ? (pos+1)*w + t : t*w + (pos+1);
          if (bin[i3] === 1) { pos++; drift++; found = true; }
        }
      }
      if (found) {
        hits++; segHit[s]++;
        if (gap > 0) { run += gap; gap = 0; }
        run++; if (run > best) best = run;
      } else {
        gap++;
        if (gap > gt) { if (run > best) best = run; run = 0; }
      }
    }
    if (run > best) best = run;

    let ok = 0, maxCon = 0, curCon = 0;
    for (let s = 0; s < S; s++) {
      const good = segLen[s] > 0 && segHit[s] / segLen[s] >= this.segMin;
      if (good) { ok++; curCon++; if (curCon > maxCon) maxCon = curCon; }
      else curCon = 0;
    }

    return {
      coverage: hits / len, runRatio: best / len, segRatio: ok / S,
      consecutive: maxCon, end: pos, drift: drift, axis: axis
    };
  }

  measureLine(line) {
    if (!this.bin) return { coverage: 0, runRatio: 0, segRatio: 0, consecutive: 0, end: 0, drift: 0, axis: 'h' };
    const a = ((line.angle % 180) + 180) % 180;

    if (a <= 3 || a >= 177) return this.measure(Math.round((line.y1 + line.y2) / 2), 'h');
    if (Math.abs(a - 90) <= 3) return this.measure(Math.round((line.x1 + line.x2) / 2), 'v');

    const dx = line.x2 - line.x1, dy = line.y2 - line.y1;
    const n = Math.max(2, Math.round(Math.sqrt(dx*dx + dy*dy)));
    let hits = 0, run = 0, best = 0, gap = 0;
    for (let i = 0; i <= n; i++) {
      const x = Math.round(line.x1 + dx * i / n), y = Math.round(line.y1 + dy * i / n);
      let found = false;
      for (let oy = -1; oy <= 1 && !found; oy++)
        for (let ox = -1; ox <= 1 && !found; ox++) {
          const xx = x + ox, yy = y + oy;
          if (xx >= 0 && xx < this.w && yy >= 0 && yy < this.h && this.bin[yy*this.w + xx] === 1) found = true;
        }
      if (found) { hits++; if (gap > 0) { run += gap; gap = 0; } run++; if (run > best) best = run; }
      else { gap++; if (gap > this.gapTolerance) { if (run > best) best = run; run = 0; } }
    }
    if (run > best) best = run;
    return { coverage: hits/(n+1), runRatio: best/(n+1), segRatio: 1, consecutive: 1, end: 0, drift: 0, axis: 'd' };
  }

  passes(m) {
    const isVertical = (m.axis === 'v');
    
    // Obtener grosor REAL del smart-analyzer (calculado correctamente)
    // El grosor interno (this.thickness) solo mide bordes binarizados y es incorrecto
    let realThickness = this.thickness;
    if (typeof window !== 'undefined' && window.smartAnalyzer && window.smartAnalyzer.imageStats) {
      realThickness = window.smartAnalyzer.imageStats.thick || this.thickness;
    }
    
    // Umbrales base
    let reqCoverage = isVertical ? 0.30 : this.minCoverage;
    let reqRunRatio = isVertical ? 0.35 : this.minRunRatio;
    let reqSegRatio = this.minSegRatio;
    
    // Para líneas gruesas (>15px), la binarización solo captura bordes.
    // Relajamos los umbrales proporcionalmente al grosor REAL detectado.
    if (realThickness > 15) {
      const factor = Math.min(0.6, realThickness / 50); // 0.3 a 0.6
      reqCoverage = Math.min(reqCoverage, 0.30 + (1 - factor) * 0.20);
      reqRunRatio = Math.min(reqRunRatio, 0.30 + (1 - factor) * 0.25);
      reqSegRatio = Math.min(reqSegRatio, 0.40 + (1 - factor) * 0.20);
    }
    
    const ok = m.coverage >= reqCoverage && 
               m.runRatio >= reqRunRatio && 
               m.segRatio >= reqSegRatio;
    
    // Log de autopsia (limitado)
    if (!ok && !this._failLogCount) this._failLogCount = 0;
    if (!ok && this._failLogCount < 5) {
      const reason = [];
      if (m.coverage < reqCoverage) reason.push('cov(' + m.coverage.toFixed(2) + '<' + reqCoverage.toFixed(2) + ')');
      if (m.runRatio < reqRunRatio) reason.push('run(' + m.runRatio.toFixed(2) + '<' + reqRunRatio.toFixed(2) + ')');
      if (m.segRatio < reqSegRatio) reason.push('seg(' + m.segRatio.toFixed(2) + '<' + reqSegRatio.toFixed(2) + ')');
      logger.info('  [AUTOPSIA] Línea ' + m.axis + ' rechazada por: ' + reason.join(', ') + ' (realThickness=' + realThickness + ')');
      this._failLogCount++;
    }
    
    return ok;
  }

  filterResult(result) {
    if (!this.bin || !result || !result.lines) return result; // Safeguard contra null
    const kept = []; let rejected = 0;
    let hAcc = 0, hRej = 0, vAcc = 0, vRej = 0;

    for (const l of result.lines) {
      const m = this.measureLine(l);
      if (this.passes(m)) {
        l.coverage = m.coverage; l.runRatio = m.runRatio; l.segRatio = m.segRatio;
        kept.push(l);
        if (m.axis === 'h') hAcc++; else if (m.axis === 'v') vAcc++;
      } else {
        rejected++;
        if (m.axis === 'h') hRej++; else if (m.axis === 'v') vRej++;
      }
    }

    result.lines = kept;
    result.metrics.totalLines = kept.length;
    result.metrics.rejectedByEvidence = rejected;
    logger.info('  Validacion: H=' + hAcc + '/' + (hAcc+hRej) + ' V=' + vAcc + '/' + (vAcc+vRej) + ' (descartadas: ' + rejected + ')');
    
    // Fusionar líneas paralelas cercanas (< 15px)
    result.lines = this.mergeCloseLines(result.lines, 15);
    result.metrics.totalLines = result.lines.length;
    
    return result;
  }

  mergeCloseLines(lines, maxDistance) {
    const threshold = maxDistance !== undefined ? maxDistance : Math.max(10, Math.round(this.thickness * 1.0));
    if (lines.length < 2) return lines;
    
    const merged = [];
    const used = new Array(lines.length).fill(false);
    
    for (let i = 0; i < lines.length; i++) {
      if (used[i]) continue;
      
      const line = lines[i];
      const group = [line];
      used[i] = true;
      
      // Buscar líneas paralelas cercanas
      for (let j = i + 1; j < lines.length; j++) {
        if (used[j]) continue;
        
        const other = lines[j];
        if (line.angle !== other.angle) continue;
        
        // Calcular distancia entre líneas paralelas
        let dist;
        if (line.angle === 0) {
          // Horizontales: distancia en Y
          dist = Math.abs((line.y1 + line.y2) / 2 - (other.y1 + other.y2) / 2);
        } else {
          // Verticales: distancia en X
          dist = Math.abs((line.x1 + line.x2) / 2 - (other.x1 + other.x2) / 2);
        }
        
        if (dist < threshold) {
          group.push(other);
          used[j] = true;
        }
      }
      
      // Fusionar líneas del grupo
      if (group.length === 1) {
        merged.push(line);
      } else {
        const mergedLine = { ...line };
        
        if (line.angle === 0) {
          // Horizontales: promediar Y, mantener X mínimo y máximo
          const avgY = group.reduce((sum, l) => sum + (l.y1 + l.y2) / 2, 0) / group.length;
          const minX = Math.min(...group.map(l => l.x1));
          const maxX = Math.max(...group.map(l => l.x2));
          mergedLine.y1 = Math.round(avgY);
          mergedLine.y2 = Math.round(avgY);
          mergedLine.x1 = minX;
          mergedLine.x2 = maxX;
        } else {
          // Verticales: promediar X, mantener Y mínimo y máximo
          const avgX = group.reduce((sum, l) => sum + (l.x1 + l.x2) / 2, 0) / group.length;
          const minY = Math.min(...group.map(l => l.y1));
          const maxY = Math.max(...group.map(l => l.y2));
          mergedLine.x1 = Math.round(avgX);
          mergedLine.x2 = Math.round(avgX);
          mergedLine.y1 = minY;
          mergedLine.y2 = maxY;
        }
        
        merged.push(mergedLine);
      }
    }
    
    return merged;
  }
}
const lineValidator = new LineValidator();


window.LineValidator = LineValidator;
window.lineValidator = lineValidator;
