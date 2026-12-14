class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
  }

  async process(imageData, grid) {
    logger.info('Iniciando OCR ML Kit con rotación +3/0/-3...');
    const t0 = Date.now();
    
    const { hLines, vLines, width, height } = grid;
    const hCount = hLines.length + 1;
    const vCount = vLines.length + 1;
    
    const rotations = [0, 3, -3];
    let bestRotation = 0;
    let bestTextCount = 0;
    let bestResult = null;
    
    for (const rot of rotations) {
      const rotated = this.rotateImage(imageData, rot);
      const result = await this.recognize(rotated);
      const textCount = result.text ? result.text.length : 0;
      
      if (textCount > bestTextCount) {
        bestTextCount = textCount;
        bestRotation = rot;
        bestResult = result;
      }
    }
    
    logger.info('Mejor rotación: ' + bestRotation + '° (' + bestTextCount + ' caracteres)');
    
    const rotated = this.rotateImage(imageData, bestRotation);
    const matrix = [];
    
    for (let row = 0; row < hCount; row++) {
      const rowData = [];
      for (let col = 0; col < vCount; col++) {
        const y1 = row === 0 ? 0 : hLines[row - 1];
        const y2 = row === hCount - 1 ? height : hLines[row];
        const x1 = col === 0 ? 0 : vLines[col - 1];
        const x2 = col === vCount - 1 ? width : vLines[col];
        
        const cellImage = this.cropImage(rotated, x1, y1, x2, y2);
        const cellResult = await this.recognize(cellImage);
        rowData.push(cellResult.text ? cellResult.text.trim() : '');
      }
      matrix.push(rowData);
    }
    
    const time = Date.now() - t0;
    logger.info('OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    
    return { matrix, hCount, vCount, rotation: bestRotation, time };
  }

  async recognize(imageData) {
    const { TextRecognizer } = await import('@capacitor-mlkit/text-recognition');
    const result = await TextRecognizer.recognize({
      image: imageData.toDataURL()
    });
    return result;
  }

  rotateImage(imageData, angle) {
    if (angle === 0) return imageData;
    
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

  cropImage(imageData, x1, y1, x2, y2) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = x2 - x1;
    canvas.height = y2 - y1;
    
    const tempCanvas = document.createElement('canvas');
    const tempCtx = tempCanvas.getContext('2d');
    tempCanvas.width = imageData.width;
    tempCanvas.height = imageData.height;
    tempCtx.putImageData(imageData, 0, 0);
    
    ctx.drawImage(tempCanvas, x1, y1, x2 - x1, y2 - y1, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }
}

window.MlkitOcr = MlkitOcr;
