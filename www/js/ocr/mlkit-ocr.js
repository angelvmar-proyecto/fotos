class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (3 rotaciones + upscaling adaptativo) ===');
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

    const density = hCount / H;
    logger.info('Densidad: ' + density.toFixed(4) + ' filas/px');

    const scale = density > 0.04 ? 2 : 1;
    let processedData = imageData;
    let procW = W, procH = H;

    if (scale > 1) {
      logger.info('Densidad alta detectada, aplicando upscaling 2x...');
      processedData = this.upscale(imageData, scale);
      procW = W * scale;
      procH = H * scale;
      logger.info('Imagen escalada: ' + procW + 'x' + procH);
    } else {
      logger.info('Densidad adecuada, usando imagen original');
    }

    const matrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) row.push('');
      matrix.push(row);
    }

    const rotations = [-3, 0, 3];

    for (const angle of rotations) {
      logger.info('  Rotación ' + angle + '°...');
      const rotated = angle === 0 ? processedData : this.rotateImage(processedData, angle);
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
            const orig = this.inverseRotateCoords(bbox.left / scale, bbox.top / scale, angle, W, H, rotated.width / scale, rotated.height / scale);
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

    const totalCells = hCount * vCount;
    let filledCells = 0;
    for (let r = 0; r < hCount; r++) {
      for (let c = 0; c < vCount; c++) {
        if (matrix[r][c] && matrix[r][c].trim().length > 0) filledCells++;
      }
    }
    const coverage = filledCells / totalCells;
    logger.info('Cobertura primaria: ' + filledCells + '/' + totalCells + ' (' + (coverage*100).toFixed(1) + '%)');

    const FALLBACK_THRESHOLD = 0.10;
    if (coverage < FALLBACK_THRESHOLD) {
      logger.info('⚠️ Cobertura baja (' + (coverage*100).toFixed(1) + '% < ' + (FALLBACK_THRESHOLD*100) + '%). Activando FALLBACK celda-por-celda...');
      await this.fallbackCellByCell(imageData, grid, matrix);
    }

    const time = Date.now() - t0;
    logger.info('✅ OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    return { matrix, hCount, vCount, time };
  }

  async fallbackCellByCell(imageData, grid, matrix) {
    const t0 = Date.now();
    const hLines = grid.hLines.slice().sort((a,b) => a-b);
    const vLines = grid.vLines.slice().sort((a,b) => a-b);
    const W = imageData.width;
    const H = imageData.height;
    const hCount = hLines.length + 1;
    const vCount = vLines.length + 1;

    logger.info('=== FALLBACK CELDA POR CELDA ===');
    logger.info('Dimensiones: ' + hCount + 'x' + vCount + ' = ' + (hCount * vCount) + ' celdas');

    let filled = 0, skippedEmpty = 0, alreadyFilled = 0, failed = 0;
    const total = hCount * vCount;
    let processed = 0;

    for (let r = 0; r < hCount; r++) {
      const y1 = r === 0 ? 0 : hLines[r-1];
      const y2 = r === hCount - 1 ? H : hLines[r];
      for (let c = 0; c < vCount; c++) {
        const x1 = c === 0 ? 0 : vLines[c-1];
        const x2 = c === vCount - 1 ? W : vLines[c];
        processed++;

        if (matrix[r][c] && matrix[r][c].trim().length > 0) {
          alreadyFilled++;
          continue;
        }

        if (this.isCellEmpty(imageData, x1, y1, x2, y2)) {
          skippedEmpty++;
          continue;
        }

        try {
          const text = await this.ocrCell(imageData, x1, y1, x2, y2);
          if (text && text.trim().length > 0) {
            matrix[r][c] = text.trim();
            filled++;
          } else {
            failed++;
          }
        } catch(e) {
          logger.error('Error en celda (' + r + ',' + c + '): ' + e.message);
          failed++;
        }

        if (processed % 50 === 0) {
          logger.info('  Progreso: ' + processed + '/' + total + ' | nuevas:' + filled + ' | vacías:' + skippedEmpty + ' | fallos:' + failed);
        }
      }
    }

    logger.info('Fallback resultado: ' + filled + ' nuevas | ' + alreadyFilled + ' ya tenían texto | ' + skippedEmpty + ' vacías | ' + failed + ' fallos');
    logger.info('Fallback tiempo: ' + (Date.now() - t0) + 'ms');
  }

  isCellEmpty(imageData, x1, y1, x2, y2) {
    const INSET = 2;
    const xa = x1 + INSET, xb = x2 - INSET;
    const ya = y1 + INSET, yb = y2 - INSET;
    const w = xb - xa, h = yb - ya;
    if (w < 5 || h < 5) return false;
    const data = imageData.data;
    const imgW = imageData.width;
    let sum = 0, sumSq = 0, n = 0;
    for (let y = ya; y < yb; y += 2) {
      for (let x = xa; x < xb; x += 2) {
        const idx = (y * imgW + x) * 4;
        const lum = 0.299*data[idx] + 0.587*data[idx+1] + 0.114*data[idx+2];
        sum += lum;
        sumSq += lum * lum;
        n++;
      }
    }
    if (n < 4) return false;
    const mean = sum / n;
    const variance = sumSq / n - mean * mean;
    const std = Math.sqrt(Math.max(0, variance));
    return std < 15;
  }

  async ocrCell(imageData, x1, y1, x2, y2) {
    const INSET = 2;
    const cropX1 = x1 + INSET;
    const cropY1 = y1 + INSET;
    const cropX2 = x2 - INSET;
    const cropY2 = y2 - INSET;
    const cw = Math.max(1, cropX2 - cropX1);
    const ch = Math.max(1, cropY2 - cropY1);
    const PADDING = 15;
    const UPSCALE = 3;
    const outW = (cw + 2*PADDING) * UPSCALE;
    const outH = (ch + 2*PADDING) * UPSCALE;

    const srcCanvas = document.createElement('canvas');
    srcCanvas.width = imageData.width;
    srcCanvas.height = imageData.height;
    srcCanvas.getContext('2d').putImageData(imageData, 0, 0);

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(srcCanvas, cropX1, cropY1, cw, ch,
                  PADDING*UPSCALE, PADDING*UPSCALE, cw*UPSCALE, ch*UPSCALE);

    const cellImageData = ctx.getImageData(0, 0, outW, outH);

    for (const angle of [0, -3, 3]) {
      const toProcess = angle === 0 ? cellImageData : this.rotateImage(cellImageData, angle);
      const blocks = await this.recognizeFullImage(toProcess);
      let text = '';
      for (const block of blocks) {
        if (!block.lines) continue;
        for (const line of block.lines) {
          if (!line.elements) continue;
          for (const el of line.elements) {
            const t = (el.text || '').trim();
            if (t) text += (text ? ' ' : '') + t;
          }
        }
      }
      if (text && text.length >= 1) return text;
    }
    return '';
  }

  upscale(imgData, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = imgData.width * scale;
    canvas.height = imgData.height * scale;
    const ctx = canvas.getContext('2d');
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = imgData.width;
    tempCanvas.height = imgData.height;
    tempCanvas.getContext('2d').putImageData(imgData, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(tempCanvas, 0, 0, canvas.width, canvas.height);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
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
    const base64 = canvas.toDataURL('image/png').split(',')[1];
    const { Filesystem } = window.Capacitor.Plugins;
    await Filesystem.writeFile({ path: 'temp_ocr.png', data: base64, directory: 'CACHE', recursive: true });
    const uri = await Filesystem.getUri({ path: 'temp_ocr.png', directory: 'CACHE' });
    const result = await this.TextRecognition.processImage({ path: uri.uri });
    return result.blocks || [];
  }
}
window.MlkitOcr = MlkitOcr;
