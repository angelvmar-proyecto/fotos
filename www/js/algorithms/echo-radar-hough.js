class EchoRadarHough {
  constructor() {
    this.name = 'Echo Radar + Hough';
    this.color = '#FF6B6B';
    this.seedRatio = 0.10;
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar + Hough (detección rápida + refinamiento matemático)');
    const t0 = Date.now();
    
    // Fase 1: Echo Radar rápido para detectar regiones prometedoras
    lineValidator.prepare(imageData);
    const w = lineValidator.w, h = lineValidator.h;
    const bin = lineValidator.bin;
    
    // Detectar candidatos con Echo Radar
    const candidates = this.echoRadarScan(bin, w, h);
    
    // Fase 2: Hough Transform ponderado en regiones prometedoras
    const lines = this.houghRefinement(bin, w, h, candidates);
    
    logger.info('Echo Radar + Hough completado en ' + (Date.now() - t0) + 'ms. Lineas: ' + lines.length);
    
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
    
    // Detectar filas prometedoras
    for (let y = 0; y < h; y++) {
      if (rowSum[y] > this.seedRatio * w) {
        candidates.horizontal.push({ y: y, strength: rowSum[y] });
      }
    }
    
    // Detectar columnas prometedoras
    for (let x = 0; x < w; x++) {
      if (colSum[x] > this.seedRatio * h) {
        candidates.vertical.push({ x: x, strength: colSum[x] });
      }
    }
    
    return candidates;
  }

  houghRefinement(bin, w, h, candidates) {
    const lines = [];
    const thetaResolution = 1; // 1 grado
    const rhoResolution = 1;
    const maxTheta = 180;
    const maxRho = Math.sqrt(w * w + h * h);
    
    // Crear acumulador de Hough
    const accumulator = [];
    for (let theta = 0; theta < maxTheta; theta += thetaResolution) {
      accumulator[theta] = new Array(Math.ceil(maxRho * 2 / rhoResolution)).fill(0);
    }
    
    // Solo votar en regiones prometedoras
    const voteRadius = 20; // píxeles alrededor del candidato
    
    // Votar para líneas horizontales
    for (const cand of candidates.horizontal) {
      for (let dy = -voteRadius; dy <= voteRadius; dy++) {
        const y = cand.y + dy;
        if (y < 0 || y >= h) continue;
        
        for (let x = 0; x < w; x++) {
          if (bin[y * w + x]) {
            // Votar para líneas casi horizontales (theta cerca de 90°)
            for (let theta = 80; theta <= 100; theta += thetaResolution) {
              const thetaRad = theta * Math.PI / 180;
              const rho = x * Math.cos(thetaRad) + y * Math.sin(thetaRad);
              const rhoIdx = Math.floor((rho + maxRho) / rhoResolution);
              if (rhoIdx >= 0 && rhoIdx < accumulator[theta].length) {
                accumulator[theta][rhoIdx]++;
              }
            }
          }
        }
      }
    }
    
    // Votar para líneas verticales
    for (const cand of candidates.vertical) {
      for (let dx = -voteRadius; dx <= voteRadius; dx++) {
        const x = cand.x + dx;
        if (x < 0 || x >= w) continue;
        
        for (let y = 0; y < h; y++) {
          if (bin[y * w + x]) {
            // Votar para líneas casi verticales (theta cerca de 0° o 180°)
            for (let theta = 0; theta <= 20; theta += thetaResolution) {
              const thetaRad = theta * Math.PI / 180;
              const rho = x * Math.cos(thetaRad) + y * Math.sin(thetaRad);
              const rhoIdx = Math.floor((rho + maxRho) / rhoResolution);
              if (rhoIdx >= 0 && rhoIdx < accumulator[theta].length) {
                accumulator[theta][rhoIdx]++;
              }
            }
            for (let theta = 160; theta <= 180; theta += thetaResolution) {
              const thetaRad = theta * Math.PI / 180;
              const rho = x * Math.cos(thetaRad) + y * Math.sin(thetaRad);
              const rhoIdx = Math.floor((rho + maxRho) / rhoResolution);
              if (rhoIdx >= 0 && rhoIdx < accumulator[theta].length) {
                accumulator[theta][rhoIdx]++;
              }
            }
          }
        }
      }
    }
    
    // Encontrar picos en el acumulador
    const threshold = Math.max(w, h) * 0.3;
    
    for (let theta = 0; theta < maxTheta; theta += thetaResolution) {
      for (let rhoIdx = 0; rhoIdx < accumulator[theta].length; rhoIdx++) {
        if (accumulator[theta][rhoIdx] > threshold) {
          const rho = rhoIdx * rhoResolution - maxRho;
          const thetaRad = theta * Math.PI / 180;
          
          // Convertir de Hough a línea (x1, y1, x2, y2)
          const line = this.houghToLine(thetaRad, rho, w, h);
          if (line) {
            line.confidence = accumulator[theta][rhoIdx] / (w + h);
            lines.push(line);
          }
        }
      }
    }
    
    return this.removeDuplicates(lines);
  }

  houghToLine(theta, rho, w, h) {
    const cosTheta = Math.cos(theta);
    const sinTheta = Math.sin(theta);
    
    // Línea casi horizontal
    if (Math.abs(sinTheta) > 0.7) {
      const y = rho / sinTheta;
      if (y >= 0 && y < h) {
        return { x1: 0, y1: y, x2: w - 1, y2: y, angle: 0, length: w };
      }
    }
    
    // Línea casi vertical
    if (Math.abs(cosTheta) > 0.7) {
      const x = rho / cosTheta;
      if (x >= 0 && x < w) {
        return { x1: x, y1: 0, x2: x, y2: h - 1, angle: 90, length: h };
      }
    }
    
    return null;
  }

  removeDuplicates(lines) {
    const tolerance = 5;
    const unique = [];
    
    for (const line of lines) {
      let isDuplicate = false;
      
      for (const existing of unique) {
        const angleDiff = Math.abs(line.angle - existing.angle);
        const posDiff = Math.abs((line.x1 + line.x2) / 2 - (existing.x1 + existing.x2) / 2) +
                        Math.abs((line.y1 + line.y2) / 2 - (existing.y1 + existing.y2) / 2);
        
        if (angleDiff < 10 && posDiff < tolerance * 2) {
          if (line.confidence > existing.confidence) {
            unique[unique.indexOf(existing)] = line;
          }
          isDuplicate = true;
          break;
        }
      }
      
      if (!isDuplicate) {
        unique.push(line);
      }
    }
    
    return unique;
  }
}

window.EchoRadarHough = EchoRadarHough;
