class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (3 rotaciones + ecualización adaptativa) ===');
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

    // Ecualización adaptativa: solo si el contraste es bajo
    const contrast = this.calculateContrast(imageData);
    logger.info('Contraste (desv. estándar): ' + contrast.toFixed(2));
    
    let processedData = imageData;
    if (contrast < 40) {
      logger.info('Contraste bajo detectado, aplicando ecualización...');
      processedData = this.equalizeHistogram(imageData);
      logger.info('Imagen ecualizada');
    } else {
      logger.info('Contraste adecuado, usando imagen original');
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

  // Calcular desviación estándar del histograma (medida de contraste)
  calculateContrast(imgData) {
    const data = imgData.data;
    const histogram = new Array(256).fill(0);
    
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2]);
      histogram[gray]++;
    }
    
    const totalPixels = imgData.width * imgData.height;
    let mean = 0;
    for (let i = 0; i < 256; i++) {
      mean += i * histogram[i];
    }
    mean /= totalPixels;
    
    let variance = 0;
    for (let i = 0; i < 256; i++) {
      variance += histogram[i] * Math.pow(i - mean, 2);
    }
    variance /= totalPixels;
    
    return Math.sqrt(variance);
  }

  // Ecualización de histograma: mejora contraste manteniendo color
  equalizeHistogram(imgData) {
    const data = imgData.data;
    const histogram = new Array(256).fill(0);
    
    // Calcular histograma de luminancia
    for (let i = 0; i < data.length; i += 4) {
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2]);
      histogram[gray]++;
    }
    
    // Calcular CDF
    const cdf = new Array(256).fill(0);
    cdf[0] = histogram[0];
    for (let i = 1; i < 256; i++) {
      cdf[i] = cdf[i-1] + histogram[i];
    }
    
    // Normalizar CDF
    const totalPixels = imgData.width * imgData.height;
    const cdfMin = cdf.find(v => v > 0);
    const lookup = new Array(256);
    for (let i = 0; i < 256; i++) {
      lookup[i] = Math.round(((cdf[i] - cdfMin) / (totalPixels - cdfMin)) * 255);
    }
    
    // Aplicar transformación manteniendo proporción de colores
    const enhanced = new Uint8ClampedArray(data);
    for (let i = 0; i < enhanced.length; i += 4) {
      const gray = Math.round(0.299 * enhanced[i] + 0.587 * enhanced[i+1] + 0.114 * enhanced[i+2]);
      const newGray = lookup[gray];
      const ratio = newGray / (gray > 0 ? gray : 1);
      
      enhanced[i] = Math.min(255, Math.round(enhanced[i] * ratio));
      enhanced[i+1] = Math.min(255, Math.round(enhanced[i+1] * ratio));
      enhanced[i+2] = Math.min(255, Math.round(enhanced[i+2] * ratio));
      enhanced[i+3] = 255;
    }
    
    return new ImageData(enhanced, imgData.width, imgData.height);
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
