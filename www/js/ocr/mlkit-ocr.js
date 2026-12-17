class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (auto-orientación + ajuste fino) ===');
    if (!this.TextRecognition) {
      logger.error('❌ ML Kit TextRecognition no disponible');
      return null;
    }

    const t0 = Date.now();
    const W = imageData.width;
    const H = imageData.height;
    logger.info('Imagen: ' + W + 'x' + H);

    // PASO 1: Detectar orientación base (0, 90, 180, 270)
    const baseAngles = [0, 90, 180, 270];
    let bestBase = 0, bestCount = 0;
    for (const angle of baseAngles) {
      const rotated = angle === 0 ? imageData : this.rotateImage(imageData, angle);
      const blocks = await this.recognizeFullImage(rotated);
      logger.info('  Base ' + angle + '°: ' + blocks.length + ' bloques');
      if (blocks.length > bestCount) {
        bestCount = blocks.length;
        bestBase = angle;
      }
      if (bestCount > 80) break;
    }
    logger.info('  ✅ Base: ' + bestBase + '° (' + bestCount + ' bloques)');

    // PASO 2: Ajustar rejilla según la orientación base
    const origH = grid.hLines.slice().sort((a,b) => a-b);
    const origV = grid.vLines.slice().sort((a,b) => a-b);
    let hLines, vLines;
    if (bestBase === 0) {
      hLines = origH; vLines = origV;
    } else if (bestBase === 180) {
      hLines = origH.map(y => H - y).sort((a,b) => a-b);
      vLines = origV.map(x => W - x).sort((a,b) => a-b);
    } else if (bestBase === 90) {
      hLines = origV.slice();
      vLines = origH.map(y => H - y).sort((a,b) => a-b);
    } else { // 270
      hLines = origV.map(x => W - x).sort((a,b) => a-b);
      vLines = origH.slice();
    }

    const hCount = hLines.length + 1;
    const vCount = vLines.length + 1;
    logger.info('  Matriz: ' + hCount + 'x' + vCount);

    const matrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) row.push('');
      matrix.push(row);
    }

    // PASO 3: Ajuste fino ±3° sobre la orientación base
    const fineAngles = [bestBase - 3, bestBase, bestBase + 3];

    for (const angle of fineAngles) {
      logger.info('  Fina ' + angle + '°...');
      
      const rotated = angle === 0 ? imageData : this.rotateImage(imageData, angle);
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

  rotateImage(imgData, angle) {
    const W = imgData.width;
    const H = imgData.height;
    const rad = angle * Math.PI / 180;
    const absCos = Math.abs(Math.cos(rad));
    const absSin = Math.abs(Math.sin(rad));
    
    const newW = Math.ceil(W * absCos + H * absSin);
    const newH = Math.ceil(W * absSin + H * absCos);
    
    const canvas = document.createElement('canvas');
    canvas.width = newW;
    canvas.height = newH;
    const ctx = canvas.getContext('2d');
    
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, newW, newH);
    
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = W;
    tempCanvas.height = H;
    tempCanvas.getContext('2d').putImageData(imgData, 0, 0);
    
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
