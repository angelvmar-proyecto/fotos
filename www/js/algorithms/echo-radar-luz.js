class EchoRadarLuz {
  constructor() {
    this.name = 'Echo Radar (Luz)';
    this.color = '#FF00FF';
    this.seedRatio = 0.10;
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar Luz (detecta líneas grises tenues)');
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
    
    // Banda: detectar grises tenues (no fondo blanco)
    const lo = meanGray - 10;
    const hi = meanGray + 8;
    
    const bin = new Uint8Array(w * h);
    const rowSum = new Int32Array(h);
    const colSum = new Int32Array(w);
    
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const v = 0.299 * data[idx] + 0.587 * data[idx+1] + 0.114 * data[idx+2];
        if (v > lo && v < hi) {
          bin[y * w + x] = 1;
          rowSum[y]++;
          colSum[x]++;
        }
      }
    }
    
    logger.info('  Binarización banda [' + Math.round(lo) + '-' + Math.round(hi) + '] (meanGray=' + Math.round(meanGray) + ')');
    
    // Usar lineValidator para measurement y validation (código probado)
    lineValidator.bin = bin;
    lineValidator.rowSum = rowSum;
    lineValidator.colSum = colSum;
    lineValidator.w = w;
    lineValidator.h = h;
    lineValidator.thickness = 1;
    
    // Umbrales permisivos para líneas tenues
    const luzThresholds = {reqCov: 0.20, reqRun: 0.15, reqSeg: 0.50};
    
    const hCand = [];
    for (let y = 0; y < h; y++) {
      if (rowSum[y] < this.seedRatio * w) continue;
      const m = lineValidator.measure(y, 'h');
      if (this.passesH(m)) hCand.push({ pos: y, m: m });
    }
    
    const vCand = [];
    let vSeedPass = 0, vPass = 0;
    const seedV = 0.04;
    for (let x = 0; x < w; x++) {
      if (colSum[x] < seedV * h) continue;
      vSeedPass++;
      const m = lineValidator.measure(x, 'v');
      if (this.passesV(m)) { vCand.push({ pos: x, m: m }); vPass++; }
    }
    
    logger.info('  Rayos aprobados: H=' + hCand.length + ' V=' + vCand.length);
    logger.info('  [DIAG V] seedPass=' + vSeedPass + ' passes=' + vPass);
    
    const lines = [].concat(this.group(hCand, 'h', w, h), this.group(vCand, 'v', w, h));
    
    let thick = 0, medium = 0, thin = 0;
    for (const l of lines) {
      if (l.thickness >= 3) thick++; else if (l.thickness === 2) medium++; else thin++;
    }
    const time = Date.now() - t0;
    logger.info('  Grosor -> gruesas:' + thick + ' medias:' + medium + ' finas:' + thin);
    logger.info('Echo Radar Luz completado en ' + time + 'ms. Lineas: ' + lines.length);
    
    return {
      algorithm: this.name,
      color: this.color,
      lines: lines,
      metrics: { totalLines: lines.length, executionTime: time }
    };
  }
  
  passesH(m) {
    return m.coverage >= 0.20 && m.runRatio >= 0.15 && m.segRatio >= 0.40;
  }

  passesV(m) {
    const ok = m.coverage >= 0.05 && m.runRatio >= 0.05 && m.segRatio >= 0.00;
    if (!ok && !this._vFailLog) this._vFailLog = 0;
    if (!ok && this._vFailLog < 3) {
      const r = [];
      if (m.coverage < 0.15) r.push("cov(" + m.coverage.toFixed(2) + "<0.15)");
      if (m.runRatio < 0.10) r.push("run(" + m.runRatio.toFixed(2) + "<0.10)");
      if (m.segRatio < 0.25) r.push("seg(" + m.segRatio.toFixed(2) + "<0.25)");
      logger.info("  [AUTOPSIA V] rechazada: " + r.join(", "));
      this._vFailLog++;
    }
    return ok;
  }

  group(cand, axis, w, h) {
    if (cand.length === 0) return [];
    cand.sort((a, b) => a.pos - b.pos);
    const out = [];
    let grp = [cand[0]];
    
    const flush = () => {
      let best = grp[0];
      for (const c of grp) {
        if (c.m.coverage * c.m.runRatio > best.m.coverage * best.m.runRatio) best = c;
      }
      const th = grp.length;
      const p = grp[0].pos;
      const m = best.m;
      
      let l;
      if (axis === 'h') {
        if (Math.abs(m.drift) <= 3) l = { x1: 0, y1: p, x2: w - 1, y2: p, angle: 0, length: w };
        else l = { x1: 0, y1: p, x2: w - 1, y2: m.end, angle: 0, length: w };
      } else {
        if (Math.abs(m.drift) <= 3) l = { x1: p, y1: 0, x2: p, y2: h - 1, angle: 90, length: h };
        else l = { x1: p, y1: 0, x2: m.end, y2: h - 1, angle: 90, length: h };
      }
      l.thickness = th;
      l.coverage = m.coverage;
      l.runRatio = m.runRatio;
      l.segRatio = m.segRatio;
      out.push(l);
    };
    
    for (let i = 1; i < cand.length; i++) {
      const gap = axis === "v" ? 8 : 2;
      if (cand[i].pos - cand[i-1].pos <= gap) grp.push(cand[i]);
      else { flush(); grp = [cand[i]]; }
    }
    flush();
    return out;
  }
}
window.EchoRadarLuz = EchoRadarLuz;
