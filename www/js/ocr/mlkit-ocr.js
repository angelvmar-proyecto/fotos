class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (3 rotaciones con binarización) ===');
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
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) row.push('');
      matrix.push(row);
    }

    // Binarizar imagen primero
    logger.info('Binarizando imagen...');
    const binaryData = this.binarize(imageData);
    logger.info('Imagen binarizada');

    const rotations = [-3, 0, 3];

    for (const angle of rotations) {
      logger.info('  Rotación ' + angle + '°...');
      
      const rotated = angle === 0 ? binaryData : this.rotateBinary(binaryData, angle);
      logger.info('    Imagen rotada: ' + rotated.width + 'x' + rotated.height + ', píxeles: ' + rotated.data.length);
      // Verificar que no esté toda en blanco
      let nonWhitePixels = 0;
      for (let i = 0; i < rotated.data.length; i += 4) {
        if (rotated.data[i] < 255 || rotated.data[i+1] < 255 || rotated.data[i+2] < 255) {
          nonWhitePixels++;
          if (nonWhitePixels >= 100) break;
        }
      }
      logger.info('    Píxeles no blancos (muestra): ' + nonWhitePixels);
      const blocks = await this.recognizeFullImage(rotated);
      logger.info('    -> ' + blocks.length + ' bloques');

      let wordCount = 0;
      for (const block of blocks) {
        if (!block.lines) continue;
        for (const line of block.lines) {
          if (!line.elements) continue;
          for (const elem of line.elements) {
            if (!elem.boundingBox || !(elem.text || '').trim()) continue;
            wordCount++;

            const bbox = elem.boundingBox;
            const orig = this.inverseRotateCoords(bbox.left, bbox.top, angle, W, H, rotated.width, rotated.height);
            
            const x = orig.x;
            const y = orig.y;

            let row = 0;
            for (let i = 0; i < hLines.length; i++) {
              if (y > hLines[i]) row = i + 1;
            }
            let col = 0;
            for (let i = 0; i < vLines.length; i++) {
              if (x > vLines[i]) col = i + 1;
            }

            if (row >= 0 && row < hCount && col >= 0 && col < vCount) {
              const cur = matrix[row][col];
              const txt = elem.text.trim();
              if (!cur || txt.length > cur.length) {
                matrix[row][col] = txt;
              } else if (cur && txt.length > 0) {
                if (!cur.includes(txt) && txt.length > 2) {
                  matrix[row][col] = cur + ' ' + txt;
                }
              }
            }
          }
        }
      }
      logger.info('    -> ' + wordCount + ' palabras');
    }

    const time = Date.now() - t0;
    logger.info('✅ OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    return { matrix, hCount, vCount, time };
  }

  // Binarización simple: umbral en 128
  binarize(imgData) {
    const data = new Uint8ClampedArray(imgData.data);
    for (let i = 0; i < data.length; i += 4) {
      const gray = (data[i] + data[i + 1] + data[i + 2]) / 3;
      const val = gray < 128 ? 0 : 255;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }
    return new ImageData(data, imgData.width, imgData.height);
  }

  // Rotación de imagen binaria usando canvas (optimizado)
  rotateBinary(imgData, angle) {
    const W = imgData.width;
    const H = imgData.height;
    const rad = angle * Math.PI / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    
    const newW = Math.ceil(W * absCos + H * absSin);
    const newH = Math.ceil(W * absSin + H * absCos);
    
    // Crear canvas con fondo blanco
    const canvas = document.createElement('canvas');
    canvas.width = newW;
    canvas.height = newH;
    const ctx = canvas.getContext('2d');
    
    // Fondo blanco
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, newW, newH);
    
    // Dibujar imagen original
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = W;
    tempCanvas.height = H;
    tempCanvas.getContext('2d').putImageData(imgData, 0, 0);
    
    // Rotar alrededor del centro
    ctx.translate(newW / 2, newH / 2);
    ctx.rotate(rad);
    ctx.drawImage(tempCanvas, -W / 2, -H / 2);
    
    return ctx.getImageData(0, 0, newW, newH);
  }

  inverseRotateCoords(xRot, yRot, angle, W, H, rotW, rotH) {
    if (angle === 0) return { x: xRot, y: yRot };
    
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    
    const cx = W / 2;
    const cy = H / 2;
    const cxRot = rotW / 2;
    const cyRot = rotH / 2;
    
    const dx = xRot - cxRot;
    const dy = yRot - cyRot;
    
    const xOrig = dx * cos + dy * sin + cx;
    const yOrig = -dx * sin + dy * cos + cy;
    
    return { x: xOrig, y: yOrig };
  }

  async recognizeFullImage(imageData) {
    const canvas = document.createElement('canvas');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    canvas.getContext('2d').putImageData(imageData, 0, 0);
    const base64 = canvas.toDataURL('image/jpeg', 0.95);
    const { Filesystem } = window.Capacitor.Plugins;
    await Filesystem.writeFile({ path: 'temp_ocr.jpg', data: base64.split(',')[1], directory: 'CACHE', recursive: true });
    const uri = await Filesystem.getUri({ path: 'temp_ocr.jpg', directory: 'CACHE' });
    const result = await this.TextRecognition.processImage({ path: uri.uri });
    return result.blocks || [];
  }
}
window.MlkitOcr = MlkitOcr;
