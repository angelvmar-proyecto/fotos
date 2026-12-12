class EchoRadarFusion {
  constructor() {
    this.name = 'Echo Radar Fusion';
    this.color = '#9B59B6';
    this.snapRadius = 6; // si una linea de luz esta a <=6px de una oscura, es duplicada
  }

  async detect(imageData) {
    logger.info('Iniciando Echo Radar Fusion (oscuro prioritario + luz complementario)');
    const t0 = Date.now();

    const echoOscuro = new EchoRadar();
    const resultOscuro = await echoOscuro.detect(imageData);
    logger.info('  Echo Radar oscuro: ' + resultOscuro.lines.length + ' lineas');

    const echoLuz = new EchoRadarLuz();
    const resultLuz = await echoLuz.detect(imageData);
    logger.info('  Echo Radar luz: ' + resultLuz.lines.length + ' lineas');

    // Fusion inteligente: todas las oscuras + solo las luces que caigan en huecos reales
    const mergedLines = this.smartMerge(resultOscuro.lines, resultLuz.lines);

    logger.info('  Fusionadas: ' + mergedLines.length +
      ' (oscuras:' + resultOscuro.lines.length +
      ' + luces nuevas:' + (mergedLines.length - resultOscuro.lines.length) + ')');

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

  smartMerge(oscuras, luces) {
    const out = oscuras.slice(); // el oscuro manda, va completo

    for (const luz of luces) {
      const isH = this.isHorizontal(luz);
      const posLuz = isH ? (luz.y1 + luz.y2) / 2 : (luz.x1 + luz.x2) / 2;

      // buscar si alguna oscura del MISMO eje esta cerca
      let cerca = false;
      for (const osc of oscuras) {
        if (this.isHorizontal(osc) !== isH) continue; // ejes distintos no cuentan
        const posOsc = isH ? (osc.y1 + osc.y2) / 2 : (osc.x1 + osc.x2) / 2;
        if (Math.abs(posOsc - posLuz) <= this.snapRadius) { cerca = true; break; }
      }

      if (!cerca) out.push(luz); // hueco real -> el oscuro no la vio, la aportamos
    }
    return out;
  }

  isHorizontal(l) {
    const a = ((l.angle % 180) + 180) % 180;
    return a <= 10 || a >= 170;
  }
}
window.EchoRadarFusion = EchoRadarFusion;
