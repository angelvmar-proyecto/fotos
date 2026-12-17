class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (3 rotaciones, mejor palabra por celda) ===');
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

    const rotations = [-3, 0, 3];

    for (const angle of rotations) {
      logger.info('  Rotación ' + angle + '°...');
      
      let rotatedData, offsetX = 0, offsetY = 0;
      
      if (angle === 0) {
        rotatedData = imageData;
      } else {
        const result = this.rotateImage(imageData, angle);
        rotatedData = result.imageData;
        offsetX = result.offsetX;
        offsetY = result.offsetY;
      }
      
      const blocks = await this.recognizeFullImage(rotatedData);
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
            // Ajustar coordenadas al sistema original (restar offset del canvas más grande)
            const adjustedBbox = {
              left: bbox.left - offsetX,
              top: bbox.top - offsetY,
              right: bbox.right - offsetX,
              bottom: bbox.bottom - offsetY
            };
            
            const orig = this.inverseRotate(adjustedBbox, angle, W / 2, H / 2);
            
            const x = orig.left;
            const y = orig.top;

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

  inverseRotate(box, angle, cx, cy) {
    if (angle === 0) return box;
    const rad = -angle * Math.PI / 180;
    const cos = Math.cos(rad), sin = Math.sin(rad);
    
    const corners = [
      [box.left, box.top],
      [box.right, box.top],
      [box.right, box.bottom],
      [box.left, box.bottom]
    ];
    
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of corners) {
      const nx = cx + (x - cx) * cos - (y - cy) * sin;
      const ny = cy + (x - cx) * sin + (y - cy) * cos;
      if (nx < minX) minX = nx;
      if (ny < minY) minY = ny;
      if (nx > maxX) maxX = nx;
      if (ny > maxY) maxY = ny;
    }
    
    return { left: minX, top: minY, right: maxX, bottom: maxY };
  }

  rotateImage(imgData, angle) {
    const W = imgData.width;
    const H = imgData.height;
    const rad = angle * Math.PI / 180;
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    
    // Tamaño del canvas necesario para contener la imagen rotada completa
    const newW = Math.ceil(W * cos + H * sin);
    const newH = Math.ceil(W * sin + H * cos);
    
    const canvas = document.createElement('canvas');
    canvas.width = newW;
    canvas.height = newH;
    const ctx = canvas.getContext('2d');
    
    const temp = document.createElement('canvas');
    temp.width = W;
    temp.height = H;
    temp.getContext('2d').putImageData(imgData, 0, 0);
    
    // Centrar la imagen rotada en el canvas más grande
    ctx.translate(newW / 2, newH / 2);
    ctx.rotate(rad);
    ctx.drawImage(temp, -W / 2, -H / 2);
    
    // Offset para ajustar coordenadas de vuelta al sistema original
    const offsetX = (newW - W) / 2;
    const offsetY = (newH - H) / 2;
    
    return {
      imageData: ctx.getImageData(0, 0, newW, newH),
      offsetX: offsetX,
      offsetY: offsetY
    };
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
}
window.MlkitOcr = MlkitOcr;
