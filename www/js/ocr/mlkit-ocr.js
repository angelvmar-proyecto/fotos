class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (3 rotaciones complementarias por celda) ===');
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

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rotations = [-3, 0, 3];
    const matrices = [];

    // 1) Procesar cada rotación y mapear a celdas
    for (const angle of rotations) {
      logger.info('  Rotación ' + angle + '°...');
      const rotated = angle === 0 ? imageData : this.rotateImage(imageData, angle, canvas, ctx);
      const blocks = await this.recognizeFullImage(rotated);
      logger.info('    -> ' + blocks.length + ' bloques detectados');

      const matrix = [];
      for (let r = 0; r < hCount; r++) {
        const row = [];
        for (let c = 0; c < vCount; c++) row.push('');
        matrix.push(row);
      }

      for (const b of blocks) {
        if (!b.boundingBox || !(b.text || '').trim()) continue;
        const bbox = b.boundingBox;
        const cx = bbox.left + (bbox.right - bbox.left) / 2;
        const cy = bbox.top + (bbox.bottom - bbox.top) / 2;
        let row = 0;
        for (let i = 0; i < hLines.length; i++) if (cy > hLines[i]) row = i + 1;
        let col = 0;
        for (let i = 0; i < vLines.length; i++) if (cx > vLines[i]) col = i + 1;
        if (row >= 0 && row < hCount && col >= 0 && col < vCount) {
          const existing = matrix[row][col];
          matrix[row][col] = existing ? existing + ' ' + b.text : b.text;
        }
      }
      matrices.push(matrix);
    }

    // 2) Combinar las 3 matrices celda por celda
    const finalMatrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) {
        const texts = matrices.map(m => m[r][c]).filter(t => t && t.trim());
        row.push(this.getBestText(texts));
      }
      finalMatrix.push(row);
    }

    const time = Date.now() - t0;
    logger.info('✅ OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    return { matrix: finalMatrix, hCount, vCount, time };
  }

  // Elige el texto más completo/largo (corrige símbolos raros por letras)
  getBestText(texts) {
    if (!texts.length) return '';
    if (texts.length === 1) return texts[0];
    const unique = [...new Set(texts)];
    if (unique.length === 1) return unique[0];
    let best = unique[0];
    for (let i = 1; i < unique.length; i++) {
      if (unique[i].length > best.length) best = unique[i];
    }
    return best;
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
