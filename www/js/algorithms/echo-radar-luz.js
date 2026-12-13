class EchoRadarLuz {
  constructor() {
    this.name = 'Echo Radar (Luz)';
    this.color = '#FF00FF';
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar Luz (valles + relleno por periodicidad validado)');
    const t0 = Date.now();
    const w = imageData.width, h = imageData.height, data = imageData.data;

    const gray = new Float32Array(w * h);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      gray[p] = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
    const delta = 6;

    // --- VALLES VERTICALES ---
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
    const isPeakV = (x) => countV[x] > 0 && countV[x] >= countV[x - 1] && countV[x] >= countV[x + 1];

    // 1) FUERTES (lineas oscuras/continuas)
    let strong = [];
    for (let x = 2; x < w - 2; x++) if (isPeakV(x) && countV[x] > vMax * 0.5) strong.push(x);
    if (strong.length < 3) { // fallback si la tabla es toda tenue
      for (let x = 2; x < w - 2; x++) if (isPeakV(x) && countV[x] > vMax * 0.15) strong.push(x);
    }
    strong.sort((a, b) => a - b);
    const dedup = (arr, min) => { const o = []; for (const v of arr) { if (!o.length || v - o[o.length - 1] >= min) o.push(v); } return o; };
    strong = dedup(strong, 8);

    // 2) TEST DE UNIFORMIDAD sobre las fuertes
    const gaps = strong.slice(1).map((v, i) => v - strong[i]);
    let cv = 1;
    if (gaps.length >= 2) {
      const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) * (b - mean), 0) / gaps.length);
      cv = mean > 0 ? sd / mean : 1;
    }
    const uniform = cv < 0.30 && strong.length >= 3;
    const medGap = gaps.length ? gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : 0;

    // 3) RELLENO: interpolar huecos anomalos, validar con valle debil
    const vThWeak = vMax * 0.03;
    let accepted = 0, rejected = 0;
    const filled = [];
    if (uniform && medGap > 0) {
      for (let i = 1; i < strong.length; i++) {
        const gap = strong[i] - strong[i - 1];
        if (gap > medGap * 1.6) {
          const k = Math.round(gap / medGap) - 1;
          for (let j = 1; j <= k; j++) {
            const px = Math.round(strong[i - 1] + (gap * j) / (k + 1));
            let valley = 0;
            for (let d = -4; d <= 4; d++) if (countV[px + d] > valley) valley = countV[px + d];
            if (valley > vThWeak) { filled.push(px); accepted++; } else rejected++;
          }
        }
      }
    }

    const vPos = dedup(strong.concat(filled).sort((a, b) => a - b), 8);
    const vLines = vPos.map(x => ({ x1: x, y1: 0, x2: x, y2: h - 1, angle: 90, length: h }));

    // --- HORIZONTALES (valles, igual que antes) ---
    const countH = new Int32Array(h);
    for (let y = 2; y < h - 2; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const up = (gray[idx - 2 * w] + gray[idx - w]) * 0.5;
        const down = (gray[idx + w] + gray[idx + 2 * w]) * 0.5;
        if (gray[idx] < up - delta && gray[idx] < down - delta) countH[y]++;
      }
    }
    const hMax = Math.max(...countH), hTh = hMax * 0.30;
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
    logger.info('  [REJILLA V] fuertes=' + strong.length + ' cv=' + cv.toFixed(2) + ' uniform=' + uniform + ' -> relleno aceptadas=' + accepted + ' rechazadas=' + rejected);
    logger.info('Echo Radar Luz completado en ' + time + 'ms. H=' + hLines.length + ' V=' + vLines.length);

    return {
      algorithm: this.name, color: this.color, lines: lines,
      metrics: { totalLines: lines.length, executionTime: time, hLines: hLines.length, vLines: vLines.length }
    };
  }
}
window.EchoRadarLuz = EchoRadarLuz;
