class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (sin rotación, por líneas) ===');
    if (!this.TextRecognition) {
      logger.error('❌ ML Kit TextRecognition no disponible');
      return null;
    }

    const t0 = Date.now();
    const hLines = grid.hLines.slice().sort((a,b) => a-b);
    const vLines = grid.vLines.slice().sort((a,b) => a-b);
    const hCount = hLines.length + 1;
    const vCount = vLines.length + 1;
    const W = imageData.width;
    const H = imageData.height;
    logger.info('Matriz: ' + hCount + 'x' + vCount + ' Imagen: ' + W + 'x' + H);

    // Inicializar matriz vacía
    const matrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) row.push('');
      matrix.push(row);
    }

    // Una sola pasada sin rotación
    logger.info('Procesando imagen...');
    const blocks = await this.recognizeFullImage(imageData);
    logger.info('  -> ' + blocks.length + ' bloques');

    // Usar LÍNEAS en vez de bloques (cada línea tiene su propio bbox)
    let totalLines = 0;
    for (const block of blocks) {
      if (!block.lines) continue;
      for (const line of block.lines) {
        if (!line.boundingBox || !(line.text || '').trim()) continue;
        totalLines++;

        const bbox = line.boundingBox;
        // Centroide de la línea
        const cx = bbox.left + (bbox.right - bbox.left) / 2;
        const cy = bbox.top + (bbox.bottom - bbox.top) / 2;

        if (cx < 0 || cx >= W || cy < 0 || cy >= H) continue;

        // Buscar fila: la línea horizontal más cercana por debajo del centroide
        let row = 0;
        for (let i = 0; i < hLines.length; i++) {
          if (cy > hLines[i]) row = i + 1;
        }
        // Buscar columna
        let col = 0;
        for (let i = 0; i < vLines.length; i++) {
          if (cx > vLines[i]) col = i + 1;
        }

        if (row >= 0 && row < hCount && col >= 0 && col < vCount) {
          const cur = matrix[row][col];
          const txt = line.text.trim();
          if (!cur) {
            matrix[row][col] = txt;
          } else if (txt.length > cur.length) {
            // Si ya hay texto, quedarse con el más largo (mejor lectura)
            matrix[row][col] = txt;
          }
        }
      }
    }
    logger.info('  -> ' + totalLines + ' líneas de texto procesadas');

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
