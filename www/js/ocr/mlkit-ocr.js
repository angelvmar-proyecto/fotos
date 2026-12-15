class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
  }

  async process(imageData, grid) {
    if (!this.TextRecognition) {
      logger.error('ML Kit TextRecognition no disponible');
      return null;
    }

    logger.info('Iniciando OCR ML Kit celda por celda (-3°, 0°, +3°)...');
    const t0 = Date.now();

    const hLines = grid.hLines.slice().sort((a,b) => a-b);
    const vLines = grid.vLines.slice().sort((a,b) => a-b);
    const hCount = hLines.length + 1;
    const vCount = vLines.length + 1;
    const matrix = [];

    // Guardar imagen completa en archivo temporal
    const canvas = document.createElement('canvas');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    canvas.getContext('2d').putImageData(imageData, 0, 0);
    const fullImageBase64 = canvas.toDataURL('image/jpeg', 0.9);
    
    const Filesystem = window.Capacitor.Plugins.Filesystem;
    const Directory = Filesystem.Directory;
    const tempPath = 'temp_ocr.jpg';
    await Filesystem.writeFile({
      path: tempPath,
      data: fullImageBase64.split(',')[1],
      directory: Directory.Cache,
      recursive: true
    });
    const tempUri = await Filesystem.getUri({ path: tempPath, directory: Directory.Cache });

    // Canvas temporal para rotaciones
    const rotCanvas = document.createElement('canvas');
    const rotCtx = rotCanvas.getContext('2d', { willReadFrequently: true });

    for (let r = 0; r < hCount; r++) {
      const rowTexts = [];
      const y1 = r === 0 ? 0 : hLines[r - 1];
      const y2 = r === hCount - 1 ? imageData.height : hLines[r];
      const cellH = y2 - y1;

      for (let c = 0; c < vCount; c++) {
        const x1 = c === 0 ? 0 : vLines[c - 1];
        const x2 = c === vCount - 1 ? imageData.width : vLines[c];
        const cellW = x2 - x1;

        // Recortar celda
        const cellImg = this.cropImage(imageData, x1, y1, cellW, cellH);
        
        let bestText = '';
        let bestLen = 0;

        // Probar 3 rotaciones: -3, 0, +3
        for (const angle of [-3, 0, 3]) {
          const rotated = angle === 0 ? cellImg : this.rotateImage(cellImg, angle, rotCanvas, rotCtx);
          
          // Guardar celda rotada en archivo temporal
          const cellCanvas = document.createElement('canvas');
          cellCanvas.width = rotated.width;
          cellCanvas.height = rotated.height;
          cellCanvas.getContext('2d').putImageData(rotated, 0, 0);
          const cellBase64 = cellCanvas.toDataURL('image/jpeg', 0.9);
          
          const cellPath = `cell_${r}_${c}_${angle}.jpg`;
          await Filesystem.writeFile({
            path: cellPath,
            data: cellBase64.split(',')[1],
            directory: Directory.Cache,
            recursive: true
          });
          const cellUri = await Filesystem.getUri({ path: cellPath, directory: Directory.Cache });

          try {
            const result = await this.TextRecognition.processImage({ path: cellUri.uri });
            const text = result.text || '';
            if (text.length > bestLen) {
              bestLen = text.length;
              bestText = text.trim();
            }
          } catch (e) {
            // Celda vacía o error
          }
        }
        rowTexts.push(bestText);
      }
      matrix.push(rowTexts);
    }

    const time = Date.now() - t0;
    logger.info('OCR ML Kit completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    return { matrix, hCount, vCount, time };
  }

  cropImage(imgData, x, y, w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    const temp = document.createElement('canvas');
    temp.width = imgData.width; temp.height = imgData.height;
    temp.getContext('2d').putImageData(imgData, 0, 0);
    ctx.drawImage(temp, x, y, w, h, 0, 0, w, h);
    return ctx.getImageData(0, 0, w, h);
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
