class EchoRadarLuz {
  constructor() {
    this.name = 'Echo Radar (Luz)';
    this.color = '#FF00FF';
    this.seedRatio = 0.10;
    this.bandWidth = 15; // rango de grises a detectar
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar Luz (detecta líneas grises tenues)');
    const t0 = Date.now();

    // Binarización propia: banda de grises (no depende de lineValidator.prepare)
    const w = imageData.width, h = imageData.height;
    const data = imageData.data;
    
    // Calcular brillo promedio
    let gsum = 0;
    for (let i = 0; i < data.length; i += 4) {
      const v = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
      gsum += v;
    }
    const meanGray = gsum / (w * h);
    
    // Banda de grises: detectar líneas tenues (no el fondo blanco)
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
    
    // Detectar candidatos
    const hCand = [];
    for (let y = 0; y < h; y++) {
      if (rowSum[y] < this.seedRatio * w) continue;
      const m = this.measure(bin, y, 'h', w, h);
      if (this.passes(m)) hCand.push({ pos: y, m: m });
    }
    
    const vCand = [];
    for (let x = 0; x < w; x++) {
      if (colSum[x] < this.seedRatio * h) continue;
      const m = this.measure(bin, x, 'v', w, h);
      if (this.passes(m)) vCand.push({ pos: x, m: m });
    }
    
    logger.info('  Rayos aprobados: H=' + hCand.length + ' V=' + vCand.length);
    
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
  
  measure(bin, start, axis, w, h) {
    const len = axis === 'h' ? w : h;
    const lim = axis === 'h' ? h : w;
    let pos = start;
    let hits = 0, run = 0, bestRun = 0, segs = 0, curSeg = 0;
    let drift = 0, end = 0;
    
    for (let i = 0; i < len; i++) {
      const idx = axis === 'h' ? pos * w + i : i * w + pos;
      if (bin[idx]) {
        hits++;
        run++;
        curSeg++;
        if (run > bestRun) bestRun = run;
        end = i;
      } else {
        if (curSeg > 5) segs++;
        curSeg = 0;
        run = 0;
      }
    }
    
    return {
      coverage: hits / len,
      runRatio: bestRun / len,
      segRatio: segs / Math.max(1, hits / 10),
      consecutive: bestRun,
      end: end,
      drift: drift,
      axis: axis
    };
  }
  
  passes(m) {
    // Umbrales permisivos para líneas tenues
    const reqCov = 0.20;
    const reqRun = 0.15;
    const reqSeg = 0.50;
    return m.coverage >= reqCov && m.runRatio >= reqRun && m.segRatio >= reqSeg;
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
      // Borde de la franja blanca (donde el rayo toca la varilla)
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
      if (cand[i].pos - cand[i-1].pos <= 2) grp.push(cand[i]);
      else { flush(); grp = [cand[i]]; }
    }
    flush();
    return out;
  }
}
window.EchoRadarLuz = EchoRadarLuz;
