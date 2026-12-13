class EchoRadarLuz {
  constructor() {
    this.name = 'Echo Radar (Luz)';
    this.color = '#FF00FF';
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar Luz (deteccion de valles de luminancia, sin binarizar)');
    const t0 = Date.now();
    const w = imageData.width, h = imageData.height, data = imageData.data;

    // Luminancia cruda (sin umbral, sin banda)
    const gray = new Float32Array(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }

    const delta = 6; // contraste minimo de un valle local

    // --- VERTICALES: valle local horizontal (la columna cae respecto a sus vecinas) ---
    const countV = new Int32Array(w);
    for (let x = 2; x < w - 2; x++) {
      for (let y = 1; y < h - 1; y++) {
        const idx = y * w + x;
        const left = (gray[idx - 2] + gray[idx - 1]) * 0.5;
        const right = (gray[idx + 1] + gray[idx + 2]) * 0.5;
        if (gray[idx] < left - delta && gray[idx] < right - delta) countV[x]++;
      }
    }
    const vMax = Math.max(...countV);
    const vTh = vMax * 0.30;
    const vLines = [];
    for (let x = 2; x < w - 2; x++) {
      if (countV[x] > vTh && countV[x] >= countV[x - 1] && countV[x] >= countV[x + 1]) {
        let close = false;
        for (const l of vLines) { if (Math.abs(l.x1 - x) < 8) { close = true; break; } }
        if (!close) vLines.push({ x1: x, y1: 0, x2: x, y2: h - 1, angle: 90, length: h });
      }
    }

    // --- HORIZONTALES: valle local vertical (la fila cae respecto a sus vecinas) ---
    const countH = new Int32Array(h);
    for (let y = 2; y < h - 2; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const up = (gray[idx - 2 * w] + gray[idx - w]) * 0.5;
        const down = (gray[idx + w] + gray[idx + 2 * w]) * 0.5;
        if (gray[idx] < up - delta && gray[idx] < down - delta) countH[y]++;
      }
    }
    const hMax = Math.max(...countH);
    const hTh = hMax * 0.30;
    const hLines = [];
    for (let y = 2; y < h - 2; y++) {
      if (countH[y] > hTh && countH[y] >= countH[y - 1] && countH[y] >= countH[y + 1]) {
        let close = false;
        for (const l of hLines) { if (Math.abs(l.y1 - y) < 8) { close = true; break; } }
        if (!close) hLines.push({ x1: 0, y1: y, x2: w - 1, y2: y, angle: 0, length: w });
      }
    }

    const lines = hLines.concat(vLines);
    const time = Date.now() - t0;
    logger.info('Echo Radar Luz (valles) completado en ' + time + 'ms. H=' + hLines.length + ' V=' + vLines.length + ' (vMax=' + vMax + ' hMax=' + hMax + ')');

    return {
      algorithm: this.name, color: this.color, lines: lines,
      metrics: { totalLines: lines.length, executionTime: time, hLines: hLines.length, vLines: vLines.length }
    };
  }
}
window.EchoRadarLuz = EchoRadarLuz;
