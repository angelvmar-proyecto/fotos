class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (rotación matemática de píxeles) ===');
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
    logger.info('Datos imagen original: ' + imageData.data.length + ' píxeles, primer pixel: [' + imageData.data[0] + ',' + imageData.data[1] + ',' + imageData.data[2] + ']');

    const matrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) row.push('');
      matrix.push(row);
    }

    const rotations = [-3, 0, 3];

    for (const angle of rotations) {
      logger.info('  Rotación ' + angle + '°...');
      
      let rotatedData, rotW, rotH;
      
      if (angle === 0) {
        rotatedData = imageData;
        rotW = W;
        rotH = H;
      } else {
        const result = this.rotateImageData(imageData, angle);
        rotatedData = result.imageData;
        rotW = result.width;
        rotH = result.height;
      }
      
      const blocks = await this.recognizeFullImage(rotatedData);
      logger.info('    Rotated: ' + rotW + 'x' + rotH + ' (original: ' + W + 'x' + H + ')');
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
            // Transformar coordenadas del sistema rotado al original
            const orig = this.inverseRotateCoords(bbox.left, bbox.top, angle, W, H, rotW, rotH);
            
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

  // Rotación matemática pura de píxeles, sin canvas
  rotateImageData(imgData, angle) {
    const W = imgData.width;
    const H = imgData.height;
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const absCos = Math.abs(cos);
    const absSin = Math.abs(sin);
    
    // Nuevas dimensiones para contener la imagen rotada
    const newW = Math.ceil(W * absCos + H * absSin);
    const newH = Math.ceil(W * absSin + H * absCos);
    
    const rotated = new ImageData(newW, newH);
    const src = imgData.data;
    const dst = rotated.data;
    
    const cx = W / 2;
    const cy = H / 2;
    const cxNew = newW / 2;
    const cyNew = newH / 2;
    
    for (let y = 0; y < newH; y++) {
      for (let x = 0; x < newW; x++) {
        // Transformar (x, y) del sistema rotado al original
        const dx = x - cxNew;
        const dy = y - cyNew;
        
        // Rotación inversa (por -angle)
        const xOrig = dx * cos + dy * sin + cx;
        const yOrig = -dx * sin + dy * cos + cy;
        
        const xOrigInt = Math.floor(xOrig);
        const yOrigInt = Math.floor(yOrig);
        
        if (xOrigInt >= 0 && xOrigInt < W && yOrigInt >= 0 && yOrigInt < H) {
          const srcIdx = (yOrigInt * W + xOrigInt) * 4;
          const dstIdx = (y * newW + x) * 4;
          dst[dstIdx] = src[srcIdx];
          dst[dstIdx + 1] = src[srcIdx + 1];
          dst[dstIdx + 2] = src[srcIdx + 2];
          dst[dstIdx + 3] = src[srcIdx + 3];
        } else {
          // Fuera de bounds, poner blanco
          const dstIdx = (y * newW + x) * 4;
          dst[dstIdx] = 255;
          dst[dstIdx + 1] = 255;
          dst[dstIdx + 2] = 255;
          dst[dstIdx + 3] = 255;
        }
      }
    }
    
    return { imageData: rotated, width: newW, height: newH };
  }

  // Transformar coordenadas del sistema rotado al original
  inverseRotateCoords(xRot, yRot, angle, W, H, rotW, rotH) {
    if (angle === 0) return { x: xRot, y: yRot };
    
    const rad = angle * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    
    const cx = W / 2;
    const cy = H / 2;
    const cxRot = rotW / 2;
    const cyRot = rotH / 2;
    
    // Traslado al centro del rotado
    const dx = xRot - cxRot;
    const dy = yRot - cyRot;
    
    // Rotación inversa (por -angle)
    const xOrig = dx * cos + dy * sin + cx;
    const yOrig = -dx * sin + dy * cos + cy;
    
    return { x: xOrig, y: yOrig };
  }

  async recognizeFullImage(imageData) {
    const canvas = document.createElement('canvas');
    canvas.width = imageData.width;
    canvas.height = imageData.height;
    canvas.getContext('2d').putImageData(imageData, 0, 0);
    const base64 = canvas.toDataURL('image/png');
    const { Filesystem } = window.Capacitor.Plugins;
    await Filesystem.writeFile({ path: 'temp_ocr.png', data: base64.split(',')[1], directory: 'CACHE', recursive: true });
    const uri = await Filesystem.getUri({ path: 'temp_ocr.png', directory: 'CACHE' });
    const result = await this.TextRecognition.processImage({ path: uri.uri });
    return result.blocks || [];
  }
}
window.MlkitOcr = MlkitOcr;
