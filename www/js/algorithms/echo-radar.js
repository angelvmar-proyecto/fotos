class EchoRadar {
  constructor() {
    this.name = 'Echo Radar';
    this.color = '#00BFFF';
    this.seedRatio = 0.10;
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar (ecolocalizacion: barrido completo, sin cruz local)');
    const t0 = Date.now();
    lineValidator.prepare(imageData);
    const w = lineValidator.w, h = lineValidator.h;
    const rowSum = lineValidator.rowSum, colSum = lineValidator.colSum;

    const hCand = [];
    for (let y = 0; y < h; y++) {
      if (rowSum[y] < this.seedRatio * w) continue;
      const m = lineValidator.measure(y, 'h');
      if (lineValidator.passes(m)) hCand.push({ pos: y, m: m });
    }
    const vCand = [];
    for (let x = 0; x < w; x++) {
      if (colSum[x] < this.seedRatio * h) continue;
      const left = x > 5 ? colSum.slice(x-5, x).reduce((a,b) => a+b, 0) / 5 : colSum[x];
      const right = x < w-5 ? colSum.slice(x+1, x+6).reduce((a,b) => a+b, 0) / 5 : colSum[x];
      const contrast = Math.abs(colSum[x] - (left + right) / 2);
      if (contrast < 50) continue;
      const m = lineValidator.measure(x, 'v');
      if (lineValidator.passes(m)) vCand.push({ pos: x, m: m });
    }
    logger.info('  Rayos aprobados: H=' + hCand.length + ' V=' + vCand.length);

    const hLines = this.group(hCand, 'h', w, h);
    let vLines = this.group(vCand, 'v', w, h);
    const vBefore = vLines.length;

    // === GAP DETECTION ===
    // Si hay huecos anchos entre verticales, buscar sub-líneas con filtros más permisivos
    if (vLines.length >= 3) {
      const sorted = vLines.map(l => l.x1).sort((a,b) => a-b);
      const gaps = [{start: 0, end: sorted[0], size: sorted[0]}];
      for (let i = 1; i < sorted.length; i++) {
        gaps.push({start: sorted[i-1], end: sorted[i], size: sorted[i] - sorted[i-1]});
      }
      gaps.push({start: sorted[sorted.length-1], end: w, size: w - sorted[sorted.length-1]});

      const sizes = gaps.map(g => g.size).sort((a,b) => a-b);
      const median = sizes[Math.floor(sizes.length / 2)];
      const threshold = Math.max(median * 1.5, 60);

      let addedTotal = 0;
      for (const gap of gaps) {
        if (gap.size <= threshold) continue;
        const subCand = [];
        for (let x = gap.start + 4; x < gap.end - 4; x++) {
          if (colSum[x] < 0.05 * h) continue;
          const left = x > 2 ? (colSum[x-2] + colSum[x-1]) / 2 : colSum[x];
          const right = x < w-2 ? (colSum[x+1] + colSum[x+2]) / 2 : colSum[x];
          const contrast = Math.abs(colSum[x] - (left + right) / 2);
          if (contrast < 15) continue;
          const m = lineValidator.measure(x, 'v');
          if (lineValidator.passes(m)) subCand.push({pos: x, m: m});
        }
        if (subCand.length > 0) {
          const newV = this.group(subCand, 'v', w, h);
          if (newV.length > 0) {
            logger.info('  Gap [' + gap.start + '..' + gap.end + '] (' + gap.size + 'px): +' + newV.length + ' V');
            vLines = vLines.concat(newV);
            addedTotal += newV.length;
          }
        }
      }
      if (addedTotal > 0) {
        logger.info('  Gap detection: +' + addedTotal + ' V (total ' + vBefore + ' -> ' + vLines.length + ')');
      }
    }

    const lines = [].concat(hLines, vLines);
    let thick = 0, medium = 0, thin = 0, cov = 0, rr = 0;
    for (const l of lines) {
      if (l.thickness >= 3) thick++; else if (l.thickness === 2) medium++; else thin++;
      cov += l.coverage; rr += l.runRatio;
    }
    const n = Math.max(1, lines.length);
    const time = Date.now() - t0;
    logger.info('  Grosor -> gruesas:' + thick + ' medias:' + medium + ' finas:' + thin);
    logger.info('Echo Radar completado en ' + time + 'ms. Lineas: ' + lines.length);
    const rawResult = {
      algorithm: this.name,
      color: this.color,
      lines: lines,
      metrics: { totalLines: lines.length }
    };
    const filtered = lineValidator.filterResult(rawResult);
    filtered.metrics.executionTime = Date.now() - t0;
    return filtered;
  }

  group(cand, axis, w, h) {
    if (cand.length === 0) return [];
    cand.sort((a, b) => a.pos - b.pos);
    const out = [];
    let grp = [cand[0]];
    const flush = () => {
      let best = grp[0];
      for (const c of grp) if (c.m.coverage * c.m.runRatio > best.m.coverage * best.m.runRatio) best = c;
      const th = grp.length;
      const p = best.pos, m = best.m;
      let l;
      if (axis === 'h') {
        if (Math.abs(m.drift) <= 3) l = { x1: 0, y1: p, x2: w - 1, y2: p, angle: 0, length: w };
        else l = { x1: 0, y1: p, x2: w - 1, y2: m.end, angle: 0, length: w };
      } else {
        if (Math.abs(m.drift) <= 3) l = { x1: p, y1: 0, x2: p, y2: h - 1, angle: 90, length: h };
        else l = { x1: p, y1: 0, x2: m.end, y2: h - 1, angle: 90, length: h };
      }
      l.thickness = th; l.coverage = m.coverage; l.runRatio = m.runRatio; l.segRatio = m.segRatio;
      out.push(l);
    };
    for (let i = 1; i < cand.length; i++) {
      if (cand[i].pos - cand[i-1].pos <= 2) grp.push(cand[i]);
      else { flush(); grp = [cand[i]]; }
    }
    flush();
    return out;
  }
}
window.EchoRadar = EchoRadar;
