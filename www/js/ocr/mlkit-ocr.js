class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
  }

  async process(imageData, grid) {
    logger.info('Iniciando OCR ML Kit (imagen completa + mapeo por coordenadas)...');
    const t0 = Date.now();

    const hLines = grid.hLines.slice().sort((a,b) => a-b);
    const vLines = grid.vLines.slice().sort((a,b) => a-b);
    const hCount = hLines.length + 1;
    const vCount = vLines.length + 1;

    // Probar rotaciones +3, 0, -3 y elegir la que más texto detecta
    const rotations = [0, 3, -3];
    let bestRotation = 0;
    let bestBlocks = [];
    let bestTextLen = 0;

    for (const rot of rotations) {
      const rotated = rot === 0 ? imageData : this.rotateImage(imageData, rot);
      const blocks = await this.recognize(rotated);
      const totalLen = blocks.reduce((s, b) => s + (b.text || '').length, 0);
      if (totalLen > bestTextLen) {
        bestTextLen = totalLen;
        bestRotation = rot;
        bestBlocks = blocks;
      }
    }

    logger.info('Mejor rotacion: ' + bestRotation + '° (' + bestTextLen + ' chars)');

    // Mapear bloques a celdas usando la rejilla
    const matrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) {
        row.push('');
      }
      matrix.push(row);
    }

    for (const block of bestBlocks) {
      const bbox = block.boundingBox;
      if (!bbox) continue;
      const cx = bbox.left + bbox.width / 2;
      const cy = bbox.top + bbox.height / 2;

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
    logger.info('OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);

    return { matrix, hCount, vCount, rotation: bestRotation, time };
  }

  async recognize(imageData) {
    const { TextRecognizer } = await import('@capacitor-mlkit/text-recognition');
    const canvas = document.createElement('canvas');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const ctx = canvas.getContext('2d');
    ctx.putImageData(imageData, 0, 0);
    const result = await TextRecognizer.recognize({ image: canvas.toDataURL('image/jpeg', 0.9) });
    return result.blocks || [];
  }

  rotateImage(imageData, angle) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');
    tempCanvas.width = imageData.width;
    tempCanvas.height = imageData.height;
    tempCtx.putImageData(imageData, 0, 0);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(angle * Math.PI / 180);
    ctx.drawImage(tempCanvas, -canvas.width / 2, -canvas.height / 2);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }
}

window.MlkitOcr = MlkitOcr;
