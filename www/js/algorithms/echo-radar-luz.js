class EchoRadarLuz {
  constructor() {
    this.name = 'Echo Radar (Luz)';
    this.color = '#FF00FF';
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar Luz (proyección de picos en banda de grises)');
    const t0 = Date.now();

    // Binarización propia: banda de grises
    const w = imageData.width, h = imageData.height;
    const data = imageData.data;
    
    let gsum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const v = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
      gsum += v;
    }
    const meanGray = gsum / (w * h);
    const lo = meanGray - 10;
    const hi = meanGray + 8;
    
    const bin = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const v = 0.299 * data[idx] + 0.587 * data[idx+1] + 0.114 * data[idx+2];
        if (v > lo && v < hi) bin[y * w + x] = 1;
      }
    }
    
    logger.info('  Binarización banda [' + Math.round(lo) + '-' + Math.round(hi) + '] (meanGray=' + Math.round(meanGray) + ')');
    
    // Proyección horizontal
    const hProj = new Array(h).fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) { if (bin[y * w + x]) hProj[y]++; }
    }
    const hMax = Math.max(...hProj);
    const hTh = hMax * 0.35;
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
      for (let y = 0; y < h; y++) { if (bin[y * w + x]) vProj[x]++; }
    }
    const vMax = Math.max(...vProj);
    const vTh = vMax * 0.35;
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
    
    const lines = hLines.concat(vLines);
    const time = Date.now() - t0;
    logger.info('Echo Radar Luz completado en ' + time + 'ms. Lineas: H=' + hLines.length + ' V=' + vLines.length);
    
    return {
      algorithm: this.name,
      color: this.color,
      lines: lines,
      metrics: { totalLines: lines.length, executionTime: time }
    };
  }
}
window.EchoRadarLuz = EchoRadarLuz;
