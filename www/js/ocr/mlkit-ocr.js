class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (celda por celda) ===');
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

    const matrix = [];
    let cellCount = 0;
    let skippedCells = 0;

    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) {
        const y1 = r === 0 ? 0 : hLines[r - 1];
        const y2 = r === hCount - 1 ? H : hLines[r];
        const x1 = c === 0 ? 0 : vLines[c - 1];
        const x2 = c === vCount - 1 ? W : vLines[c];

        if ((y2 - y1) <= 0 || (x2 - x1) <= 0) { row.push(''); skippedCells++; continue; }
        // Recortar celda
        const cellImg = this.cropImage(imageData, x1, y1, x2 - x1, y2 - y1);
        
        // OCR de la celda
        const text = await this.recognizeCell(cellImg);
        row.push(text);
        cellCount++;
        
        if (cellCount % 100 === 0) {
          logger.info('  Progreso: ' + cellCount + '/' + (hCount * vCount) + ' celdas');
        }
      }
      matrix.push(row);
    }

    if (skippedCells > 0) logger.info('⚠️ Celdas degeneradas omitidas (fila/col de grosor 0): ' + skippedCells);
    const time = Date.now() - t0;
    logger.info('✅ OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    return { matrix, hCount, vCount, time };
  }

  cropImage(imgData, x, y, w, h) {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const temp = document.createElement('canvas');
    temp.width = imgData.width;
    temp.height = imgData.height;
    temp.getContext('2d').putImageData(imgData, 0, 0);
    ctx.drawImage(temp, x, y, w, h, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h);
  }

  async recognizeCell(cellImg) {
    const canvas = document.createElement('canvas');
    canvas.width = cellImg.width;
    canvas.height = cellImg.height;
    canvas.getContext('2d').putImageData(cellImg, 0, 0);
    
    const base64 = canvas.toDataURL('image/jpeg', 0.9);
    const { Filesystem } = window.Capacitor.Plugins;
    
    await Filesystem.writeFile({
      path: 'temp_cell.jpg',
      data: base64.split(',')[1],
      directory: 'CACHE',
      recursive: true
    });
    
    const uri = await Filesystem.getUri({ path: 'temp_cell.jpg', directory: 'CACHE' });
    const result = await this.TextRecognition.processImage({ path: uri.uri });
    
    // Concatenar todo el texto de la celda
    let text = '';
    if (result.blocks) {
      for (const block of result.blocks) {
        if (block.text) text += block.text + ' ';
      }
    }
    return text.trim();
  }
}
window.MlkitOcr = MlkitOcr;
