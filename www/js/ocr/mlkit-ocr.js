class MlkitOcr {
  constructor() {
    this.name = 'ML Kit OCR';
    this.TextRecognition = window.Capacitor?.Plugins?.TextRecognition;
    logger.info('ML Kit OCR constructor: TextRecognition=' + (this.TextRecognition ? 'OK' : 'NULL'));
  }

  async process(imageData, grid) {
    logger.info('=== INICIO OCR ML KIT (3 rotaciones complementarias) ===');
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

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const rotations = [-3, 0, 3];
    const matrices = [];

    for (const angle of rotations) {
      logger.info('  Rotación ' + angle + '°...');
      const rotated = angle === 0 ? imageData : this.rotateImage(imageData, angle, canvas, ctx);
      const blocks = await this.recognizeFullImage(rotated);
      logger.info('    -> ' + blocks.length + ' bloques');

      const matrix = [];
      for (let r = 0; r < hCount; r++) {
        const row = [];
        for (let c = 0; c < vCount; c++) row.push('');
        matrix.push(row);
      }

      // Transformar coordenadas de bloques del sistema rotado al original
      for (const b of blocks) {
        if (!b.boundingBox || !(b.text || '').trim()) continue;
        const orig = this.inverseRotateBox(b.boundingBox, angle, W, H);
        const cx = orig.left + (orig.right - orig.left) / 2;
        const cy = orig.top + (orig.bottom - orig.top) / 2;

        if (cx < 0 || cx >= W || cy < 0 || cy >= H) continue;

        let row = 0;
        for (let i = 0; i < hLines.length; i++) if (cy > hLines[i]) row = i + 1;
        let col = 0;
        for (let i = 0; i < vLines.length; i++) if (cx > vLines[i]) col = i + 1;

        if (row >= 0 && row < hCount && col >= 0 && col < vCount) {
          // NO concatenar: elegir el más largo por celda
          const cur = matrix[row][col];
          if (!cur || b.text.length > cur.length) {
            matrix[row][col] = b.text.trim();
          }
        }
      }
      matrices.push(matrix);
    }

    // Combinar: para cada celda, elegir el texto más largo de las 3 rotaciones
    const finalMatrix = [];
    for (let r = 0; r < hCount; r++) {
      const row = [];
      for (let c = 0; c < vCount; c++) {
        const texts = matrices.map(m => m[r][c]).filter(t => t && t.trim());
        let best = '';
        for (const t of texts) if (t.length > best.length) best = t;
        row.push(best);
      }
      finalMatrix.push(row);
    }

    const time = Date.now() - t0;
    logger.info('✅ OCR completado en ' + time + 'ms. Matriz: ' + hCount + 'x' + vCount);
    return { matrix: finalMatrix, hCount, vCount, time };
  }

  // Transforma un bounding box del sistema rotado al original (rotación inversa)
  inverseRotateBox(box, angle, W, H) {
    if (angle === 0) return box;
    const cx = W / 2, cy = H / 2;
    const rad = -angle * Math.PI / 180; // rotación inversa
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
