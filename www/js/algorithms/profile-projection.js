class ProfileProjection {
  constructor() {
    this.name = 'Profile Projection';
    this.color = '#FFFF00';
  }

  async detect(imageData) {
    logger.info('Iniciando Profile Projection (independiente, sin lineValidator)');
    const t0 = Date.now();

    // Binarización propia: umbral adaptativo basado en brillo promedio
    const w = imageData.width, h = imageData.height;
    const data = imageData.data;
    
    let gsum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const v = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
      gsum += v;
    }
    const meanGray = gsum / (w * h);
    
    // Binarización multi-pasada propia (3 umbrales)
    this.bin = new Uint8Array(w * h);
    const thresholds = [meanGray - 30, meanGray - 20, meanGray - 10];
    for (let t = 0; t < thresholds.length; t++) {
      const th = thresholds[t];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          const v = 0.299 * data[idx] + 0.587 * data[idx+1] + 0.114 * data[idx+2];
          if (v < th) this.bin[y * w + x] = 1;
        }
      }
    }
    
    logger.info('  Binarización multi-pasada propia (umbrales: ' + thresholds.map(t => Math.round(t)).join(', ') + ', meanGray=' + Math.round(meanGray) + ')');

    // Proyección horizontal
    const hProj = new Array(h).fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) { if (this.bin[y * w + x]) hProj[y]++; }
    }
    const hTh = Math.max(...hProj) * 0.35;
    const hLines = [];
    for (let y = 0; y < h; y++) {
      const prev = (y > 0) ? hProj[y - 1] : -1;
      const next = (y < h - 1) ? hProj[y + 1] : -1;
      if (hProj[y] > hTh && hProj[y] >= prev && hProj[y] >= next) {
        let close = false;
        for (const l of hLines) { if (Math.abs(l.y1 - y) < 8) { close = true; break; } }
        if (!close) hLines.push({ x1: 0, y1: y, x2: w - 1, y2: y, angle: 0, length: w });
      }
    }

    // Proyección vertical
    const vProj = new Array(w).fill(0);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) { if (this.bin[y * w + x]) vProj[x]++; }
    }
    const vTh = Math.max(...vProj) * 0.25;
    const vLines = [];
    for (let x = 0; x < w; x++) {
      const prev = (x > 0) ? vProj[x - 1] : -1;
      const next = (x < w - 1) ? vProj[x + 1] : -1;
      if (vProj[x] > vTh && vProj[x] >= prev && vProj[x] >= next) {
        let close = false;
        for (const l of vLines) { if (Math.abs(l.x1 - x) < 8) { close = true; break; } }
        if (!close) vLines.push({ x1: x, y1: 0, x2: x, y2: h - 1, angle: 90, length: h });
      }
    }

    // Filtrado propio (sin lineValidator)
    const keptH = this.filterLines(hLines, 'h', w, h);
    const keptV = this.filterLines(vLines, 'v', w, h);
    const lines = keptH.concat(keptV);

    this.audit(lines, w, h);
    const time = Date.now() - t0;
    logger.info('Profile Projection completado en ' + time + 'ms. Lineas: ' + lines.length + ' (H=' + keptH.length + ' V=' + keptV.length + ')');

    const result = {
      algorithm: this.name, color: this.color, lines: lines,
      metrics: { totalLines: lines.length, executionTime: time, hLines: keptH.length, vLines: keptV.length }
    };

    return window.linePostProcessor ? linePostProcessor.process(result, currentImageProfile) : result;
  }

  // Método de filtrado propio con umbrales permisivos
  filterLines(lines, axis, w, h) {
    if (lines.length === 0) return [];
    
    const len = axis === 'h' ? w : h;
    
    // Umbrales permisivos para Profile Projection
    const reqCov = axis === 'h' ? 0.30 : 0.15;
    const reqRun = axis === 'h' ? 0.40 : 0.10;
    
    const filtered = [];
    for (const line of lines) {
      const pos = axis === 'h' ? line.y1 : line.x1;
      let hits = 0, run = 0, bestRun = 0;
      
      for (let i = 0; i < len; i++) {
        const idx = axis === 'h' ? pos * w + i : i * w + pos;
        if (this.bin[idx]) {
          hits++;
          run++;
          if (run > bestRun) bestRun = run;
        } else {
          run = 0;
        }
      }
      
      const coverage = hits / len;
      const runRatio = bestRun / len;
      
      if (coverage >= reqCov && runRatio >= reqRun) {
        filtered.push(line);
      }
    }
    
    return filtered;
  }

  audit(lines, w, h) {
    const hs = lines.filter(l => l.angle === 0).map(l => l.y1).sort((a, b) => a - b);
    const vs = lines.filter(l => l.angle === 90).map(l => l.x1).sort((a, b) => a - b);
    const gaps = a => a.slice(1).map((v, i) => v - a[i]);
    const fmt = a => a.length ? a.join(', ') : 'ninguna';
    if (hs.length > 1) {
      const g = gaps(hs);
      logger.info('  [AUD-H] Y primero=' + hs[0] + ' ultimo=' + hs[hs.length-1] + ' (alto=' + h + ') primeras=[' + fmt(hs.slice(0,4)) + '] gaps min=' + Math.min(...g) + ' max=' + Math.max(...g));
    }
    if (vs.length > 1) {
      const g = gaps(vs);
      logger.info('  [AUD-V] X primero=' + vs[0] + ' ultimo=' + vs[vs.length-1] + ' (ancho=' + w + ') primeras=[' + fmt(vs.slice(0,4)) + '] gaps min=' + Math.min(...g) + ' max=' + Math.max(...g));
    }
  }
}
window.ProfileProjection = ProfileProjection;
