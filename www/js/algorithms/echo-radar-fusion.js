class EchoRadarFusion {
  constructor() {
    this.name = 'Echo Radar Fusion';
    this.color = '#9B59B6';
    this.mergeDistance = 8; // píxeles para considerar duplicados
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar Fusion (combina oscuro + luz)');
    const t0 = Date.now();
    
    // 1. Ejecutar Echo Radar normal (oscuro)
    const echoOscuro = new EchoRadar();
    const resultOscuro = await echoOscuro.detect(imageData);
    logger.info('  Echo Radar oscuro: ' + resultOscuro.lines.length + ' líneas');
    
    // 2. Ejecutar Echo Radar Luz
    const echoLuz = new EchoRadarLuz();
    const resultLuz = await echoLuz.detect(imageData);
    logger.info('  Echo Radar luz: ' + resultLuz.lines.length + ' líneas');
    
    // 3. Combinar líneas eliminando duplicados
    const allLines = [...resultOscuro.lines, ...resultLuz.lines];
    const mergedLines = this.mergeLines(allLines);
    
    logger.info('  Líneas fusionadas: ' + mergedLines.length + ' (de ' + allLines.length + ')');
    
    const time = Date.now() - t0;
    logger.info('Echo Radar Fusion completado en ' + time + 'ms. Lineas: ' + mergedLines.length);
    
    const rawResult = {
      algorithm: this.name,
      color: this.color,
      lines: mergedLines,
      metrics: { 
        totalLines: mergedLines.length,
        oscuroLines: resultOscuro.lines.length,
        luzLines: resultLuz.lines.length
      }
    };
    
    const filtered = lineValidator.filterResult(rawResult);
    filtered.metrics.executionTime = time;
    return filtered;
  }

  mergeLines(lines) {
    if (lines.length === 0) return [];
    
    // Separar horizontales y verticales
    const horizontals = lines.filter(l => l.angle === 0 || Math.abs(l.angle - 180) < 10);
    const verticals = lines.filter(l => Math.abs(l.angle - 90) < 10);
    
    // Fusionar horizontales
    const mergedH = this.mergeAxis(horizontals, 'y');
    // Fusionar verticales
    const mergedV = this.mergeAxis(verticals, 'x');
    
    return [...mergedH, ...mergedV];
  }

  mergeAxis(lines, axis) {
    if (lines.length === 0) return [];
    
    // Ordenar por posición
    lines.sort((a, b) => {
      const posA = axis === 'y' ? (a.y1 + a.y2) / 2 : (a.x1 + a.x2) / 2;
      const posB = axis === 'y' ? (b.y1 + b.y2) / 2 : (b.x1 + b.x2) / 2;
      return posA - posB;
    });
    
    const merged = [];
    let current = lines[0];
    
    for (let i = 1; i < lines.length; i++) {
      const posCurrent = axis === 'y' ? (current.y1 + current.y2) / 2 : (current.x1 + current.x2) / 2;
      const posNext = axis === 'y' ? (lines[i].y1 + lines[i].y2) / 2 : (lines[i].x1 + lines[i].x2) / 2;
      
      if (Math.abs(posNext - posCurrent) <= this.mergeDistance) {
        // Fusionar: promediar posiciones
        if (axis === 'y') {
          current.y1 = Math.round((current.y1 + lines[i].y1) / 2);
          current.y2 = Math.round((current.y2 + lines[i].y2) / 2);
        } else {
          current.x1 = Math.round((current.x1 + lines[i].x1) / 2);
          current.x2 = Math.round((current.x2 + lines[i].x2) / 2);
        }
      } else {
        merged.push(current);
        current = lines[i];
      }
    }
    merged.push(current);
    
    return merged;
  }
}

window.EchoRadarFusion = EchoRadarFusion;
