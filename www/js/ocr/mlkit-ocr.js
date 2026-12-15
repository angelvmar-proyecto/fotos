class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT ===');
    logger.info('imageData: ' + imageData.width + 'x' + imageData.height);
    logger.info('grid: ' + grid.hLines.length + 'H, ' + grid.vLines.length + 'V');
    
    if (!this.TextRecognition) {
      logger.error('❌ ML Kit TextRecognition no disponible');
      return null;
    }

    logger.info('Iniciando OCR ML Kit (imagen completa, 3 rotaciones: -3°, 0°, +3°)...');
    const t0 = Date.now();

    const hLines = grid.hLines.slice().sort((a,b) => a-b);
    const vLines = grid.vLines.slice().sort((a,b) => a-b);
    const hCount = hLines.length + 1;
    const vCount = vLines.length + 1;
    logger.info('Matriz: ' + hCount + 'x' + vCount);

    // Canvas para rotaciones
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    // Probar 3 rotaciones y elegir la que más texto detecta
    const rotations = [-3, 0, 3];
    let bestRotation = 0;
    let bestBlocks = [];
    let bestTextLen = 0;

    for (const angle of rotations) {
      logger.info('  Probando rotación ' + angle + '°...');
      const rotated = angle === 0 ? imageData : this.rotateImage(imageData, angle, canvas, ctx);
      const blocks = await this.recognizeFullImage(rotated);
      const totalLen = blocks.reduce((s, b) => s + (b.text || '').length, 0);
      
      logger.info('  Rotación ' + angle + '°: ' + totalLen + ' chars, ' + blocks.length + ' bloques');
      
      if (totalLen > bestTextLen) {
        bestTextLen = totalLen;
        bestRotation = angle;
        bestBlocks = blocks;
      }
    }

    logger.info('✅ Mejor rotación: ' + bestRotation + '° (' + bestTextLen + ' chars)');

    // Mapear bloques a celdas usando la rejilla
    const matrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) row.push('');
      matrix.push(row);
    }

    for (const block of bestBlocks) {
      const bbox = block.boundingBox;
      if (!bbox) continue;
      const cx = bbox.left + (bbox.right - bbox.left) / 2;
      const cy = bbox.top + (bbox.bottom - bbox.top) / 2;

      // Buscar fila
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
        const existing = matrix[row][col];
        matrix[row][col] = existing ? existing + ' ' + block.text : block.text;
      }
    }

    const time = Date.now() - t0;
    logger.info('✅ OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    return { matrix, hCount, vCount, rotation: bestRotation, time };
  }

  async recognizeFullImage(imageData) {
    const canvas = document.createElement('canvas');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    canvas.getContext('2d').putImageData(imageData, 0, 0);
    
    const base64 = canvas.toDataURL('image/jpeg', 0.9);
    const { Filesystem } = window.Capacitor.Plugins;
    
    logger.info('  Guardando imagen temporal...');
    await Filesystem.writeFile({
      path: 'temp_ocr.jpg',
      data: base64.split(',')[1],
      directory: 'CACHE',
      recursive: true
    });
    
    const uri = await Filesystem.getUri({ path: 'temp_ocr.jpg', directory: 'CACHE' });
    logger.info('  URI: ' + uri.uri);
    
    const result = await this.TextRecognition.processImage({ path: uri.uri });
    logger.info('  Resultado: ' + (result.blocks || []).length + ' bloques');
    return result.blocks || [];
  }

  rotateImage(imgData, angle, canvas, ctx) {
    canvas.width = imgData.width;
    canvas.height = imgData.height;
    const temp = document.createElement('canvas');
    temp.width = imgData.width; temp.height = imgData.height;
    temp.getContext('2d').putImageData(imgData, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(angle * Math.PI / 180);
    ctx.drawImage(temp, -canvas.width / 2, -canvas.height / 2);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }
}
window.MlkitOcr = MlkitOcr;
