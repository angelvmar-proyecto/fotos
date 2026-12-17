class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (mapeo directo por coordenadas) ===');
    if (!this.TextRecognition) {
      logger.error('❌ ML Kit TextRecognition no disponible');
      return null;
    }

    const t0 = Date.now();
    const hLines = grid.hLines.slice().sort((a,b) => a-b);
    const vLines = grid.vLines.slice().sort((a,b) => a-b);
    const hCount = hLines.length + 1;
    const vCount = vLines.length + 1;
    logger.info('Matriz: ' + hCount + 'x' + vCount);

    const matrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) row.push('');
      matrix.push(row);
    }

    logger.info('Procesando imagen completa...');
    const blocks = await this.recognizeFullImage(imageData);
    logger.info('  -> ' + blocks.length + ' bloques');

    let wordCount = 0;
    for (const block of blocks) {
      if (!block.lines) continue;
      for (const line of block.lines) {
        if (!line.elements) continue;
        for (const elem of line.elements) {
          if (!elem.boundingBox || !(elem.text || '').trim()) continue;
          wordCount++;

          const bbox = elem.boundingBox;
          // Usar la esquina superior izquierda directamente. Sin centroides.
          const x = bbox.left;
          const y = bbox.top;

          // Buscar fila (Y)
          let row = 0;
          for (let i = 0; i < hLines.length; i++) {
            if (y > hLines[i]) row = i + 1;
          }
          // Buscar columna (X)
          let col = 0;
          for (let i = 0; i < vLines.length; i++) {
            if (x > vLines[i]) col = i + 1;
          }

          if (row >= 0 && row < hCount && col >= 0 && col < vCount) {
            const cur = matrix[row][col];
            const txt = elem.text.trim();
            matrix[row][col] = cur ? cur + ' ' + txt : txt;
          }
        }
      }
    }
    logger.info('  -> ' + wordCount + ' palabras mapeadas');

    const time = Date.now() - t0;
    logger.info('✅ OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    return { matrix, hCount, vCount, time };
  }

  async recognizeFullImage(imageData) {
    const canvas = document.createElement('canvas');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    canvas.getContext('2d').putImageData(imageData, 0, 0);
    const base64 = canvas.toDataURL('image/jpeg', 0.9);
    const { Filesystem } = window.Capacitor.Plugins;
    await Filesystem.writeFile({ path: 'temp_ocr.jpg', data: base64.split(',')[1], directory: 'CACHE', recursive: true });
    const uri = await Filesystem.getUri({ path: 'temp_ocr.jpg', directory: 'CACHE' });
    const result = await this.TextRecognition.processImage({ path: uri.uri });
    return result.blocks || [];
  }
}
window.MlkitOcr = MlkitOcr;
