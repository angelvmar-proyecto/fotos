class EchoRadarGradientRansac {
  constructor() {
    this.name = 'Echo Radar + Gradient + RANSAC';
    this.color = '#4ECDC4';
    this.seedRatio = 0.10;
    this.ransacIterations = 100;
    this.ransacThreshold = 3;
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar + Gradient + RANSAC (detección + refinamiento + ajuste matemático)');
    const t0 = Date.now();
    
    lineValidator.prepare(imageData);
    const w = lineValidator.w, h = lineValidator.h;
    const bin = lineValidator.bin;
    const data = imageData.data;
    
    // Fase 1: Echo Radar rápido
    const candidates = this.echoRadarScan(bin, w, h);
    
    // Fase 2: Gradient Flow para refinar píxeles
    const refinedPoints = this.gradientFlow(data, bin, w, h, candidates);
    
    // Fase 3: RANSAC para ajustar líneas matemáticas
    const lines = this.ransacFit(refinedPoints, w, h);
    
    logger.info('Echo Radar + Gradient + RANSAC completado en ' + (Date.now() - t0) + 'ms. Lineas: ' + lines.length);
    
    const rawResult = {
      algorithm: this.name,
      color: this.color,
      lines: lines,
      metrics: { totalLines: lines.length }
    };
    
    return lineValidator.filterResult(rawResult);
  }

  echoRadarScan(bin, w, h) {
    const candidates = { horizontal: [], vertical: [] };
    const rowSum = new Array(h).fill(0);
    const colSum = new Array(w).fill(0);
    
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (bin[y * w + x]) {
          rowSum[y]++;
          colSum[x]++;
        }
      }
    }
    
    for (let y = 0; y < h; y++) {
      if (rowSum[y] > this.seedRatio * w) {
        candidates.horizontal.push({ y: y, strength: rowSum[y] });
      }
    }
    
    for (let x = 0; x < w; x++) {
      if (colSum[x] > this.seedRatio * h) {
        candidates.vertical.push({ x: x, strength: colSum[x] });
      }
    }
    
    return candidates;
  }

  gradientFlow(data, bin, w, h, candidates) {
    const points = { horizontal: [], vertical: [] };
    const searchRadius = 15;
    
    // Para cada candidato horizontal, seguir el gradiente
    for (const cand of candidates.horizontal) {
      const linePoints = [];
      
      for (let x = 0; x < w; x += 5) { // Muestrear cada 5 píxeles
        // Buscar el píxel más oscuro en la vecindad vertical
        let bestY = cand.y;
        let minIntensity = 255;
        
        for (let dy = -searchRadius; dy <= searchRadius; dy++) {
          const y = cand.y + dy;
          if (y < 0 || y >= h) continue;
          
          const idx = (y * w + x) * 4;
          const intensity = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          
          if (intensity < minIntensity) {
            minIntensity = intensity;
            bestY = y;
          }
        }
        
        if (minIntensity < 150) { // Solo si es suficientemente oscuro
          linePoints.push({ x: x, y: bestY });
        }
      }
      
      if (linePoints.length > 10) {
        points.horizontal.push(linePoints);
      }
    }
    
    // Para cada candidato vertical, seguir el gradiente
    for (const cand of candidates.vertical) {
      const linePoints = [];
      
      for (let y = 0; y < h; y += 5) {
        let bestX = cand.x;
        let minIntensity = 255;
        
        for (let dx = -searchRadius; dx <= searchRadius; dx++) {
          const x = cand.x + dx;
          if (x < 0 || x >= w) continue;
          
          const idx = (y * w + x) * 4;
          const intensity = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
          
          if (intensity < minIntensity) {
            minIntensity = intensity;
            bestX = x;
          }
        }
        
        if (minIntensity < 150) {
          linePoints.push({ x: bestX, y: y });
        }
      }
      
      if (linePoints.length > 10) {
        points.vertical.push(linePoints);
      }
    }
    
    return points;
  }

  ransacFit(points, w, h) {
    const lines = [];
    
    // Ajustar líneas horizontales
    for (const linePoints of points.horizontal) {
      const line = this.fitLineRANSAC(linePoints, 'horizontal');
      if (line) {
        line.length = w;
        lines.push(line);
      }
    }
    
    // Ajustar líneas verticales
    for (const linePoints of points.vertical) {
      const line = this.fitLineRANSAC(linePoints, 'vertical');
      if (line) {
        line.length = h;
        lines.push(line);
      }
    }
    
    return lines;
  }

  fitLineRANSAC(points, orientation) {
    if (points.length < 3) return null;
    
    let bestLine = null;
    let bestInliers = 0;
    
    for (let i = 0; i < this.ransacIterations; i++) {
      // Seleccionar 2 puntos aleatorios
      const idx1 = Math.floor(Math.random() * points.length);
      const idx2 = Math.floor(Math.random() * points.length);
      if (idx1 === idx2) continue;
      
      const p1 = points[idx1];
      const p2 = points[idx2];
      
      // Ajustar línea
      let line;
      if (orientation === 'horizontal') {
        const y = (p1.y + p2.y) / 2;
        line = { x1: 0, y1: y, x2: points.reduce((max, p) => Math.max(max, p.x), 0), y2: y, angle: 0 };
      } else {
        const x = (p1.x + p2.x) / 2;
        line = { x1: x, y1: 0, x2: x, y2: points.reduce((max, p) => Math.max(max, p.y), 0), angle: 90 };
      }
      
      // Contar inliers
      let inliers = 0;
      for (const p of points) {
        const dist = orientation === 'horizontal' ? Math.abs(p.y - line.y1) : Math.abs(p.x - line.x1);
        if (dist < this.ransacThreshold) {
          inliers++;
        }
      }
      
      if (inliers > bestInliers) {
        bestInliers = inliers;
        bestLine = line;
      }
    }
    
    if (bestLine && bestInliers > points.length * 0.5) {
      bestLine.confidence = bestInliers / points.length;
      return bestLine;
    }
    
    return null;
  }
}

window.EchoRadarGradientRansac = EchoRadarGradientRansac;
