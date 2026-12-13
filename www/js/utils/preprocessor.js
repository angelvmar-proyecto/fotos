
// === ALGORITMO UNIVERSAL DE DETECCIÓN DE COLORES (HSV) ===
function hasRelevantColors(imageData) {
  const data = imageData.data;
  const sampleSize = Math.min(50000, Math.floor(data.length / 4));
  let coloredPixels = 0;
  
  for (let i = 0; i < sampleSize * 4; i += 4) {
    const r = data[i], g = data[i+1], b = data[i+2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    
    // Umbral sensible: saturación > 20% y brillo > 40
    if (saturation > 0.20 && max > 40) {
      coloredPixels++;
    }
  }
  
  const colorRatio = coloredPixels / sampleSize;
  if (typeof logger !== 'undefined') {
    logger.info('  Análisis de colores: ' + coloredPixels + '/' + sampleSize + ' píxeles saturados (' + (colorRatio * 100).toFixed(2) + '%)');
  }
  
  // Activar si más del 1% de la muestra tiene color
  return colorRatio > 0.01;
}

function generateColorMask(imageData) {
  const data = imageData.data;
  const w = imageData.width;
  const h = imageData.height;
  const mask = new Uint8Array(w * h);
  let maskPixels = 0;
  
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i+1], b = data[i+2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    const value = max;
    
    // Umbral de máscara: saturación > 15% y brillo > 30
    if (saturation > 0.15 && value > 30) {
      mask[i / 4] = 1;
      maskPixels++;
    }
  }
  
  if (typeof logger !== 'undefined') {
    logger.info('  Máscara de color generada: ' + maskPixels + ' píxeles marcados');
  }
  return mask;
}

class Preprocessor {
  constructor() { this.lastMetrics = {}; }

  adapt(imageData, profile) {
    const t0 = Date.now();
    // Aplicar deskew si el análisis detectó rotación
    if(profile && Math.abs(profile.skewAngle) > 1.5){
      imageData = this.rotateImageData(imageData, profile.skewAngle);
    }
    const type = (profile && profile.imageType) || 'DEFAULT';
    const mean = (profile && typeof profile.meanGray === 'number') ? profile.meanGray : 200;
    const thick = profile ? parseFloat(profile.avgLineThickness) || 1 : 1;

    let contrast = 1.0, bright = 0, reason = 'contraste nativo preservado';

    // === DETECCIÓN AUTOMÁTICA DE COLORES ===
    const hasColors = hasRelevantColors(imageData);
    let colorMask = null;
    
    if (hasColors) {
      colorMask = generateColorMask(imageData);
    } else {
      if (typeof logger !== 'undefined') logger.info('  Detección de colores: no se detectaron colores relevantes (imagen monocromática o gris)');
    }

    // === ALGORITMO DE COLOR 1: Realce de Contraste Local (Solo para PC) ===
    if (type === 'TABLA_PANTALLA_PC') {
      const data = new Uint8ClampedArray(imageData.data);
      const w = imageData.width, h = imageData.height;
      const radius = 7; // Ventana de 15x15 (radio 7)
      
      // Pre-calcular suma para ventana rápida (optimización básica)
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const idx = (y * w + x) * 4;
          
          // Calcular brillo del píxel actual
          const currentGray = 0.299 * data[idx] + 0.587 * data[idx+1] + 0.114 * data[idx+2];
          
          // Calcular promedio local
          let sum = 0, count = 0;
          for (let dy = -radius; dy <= radius; dy++) {
            const ny = y + dy;
            if (ny < 0 || ny >= h) continue;
            for (let dx = -radius; dx <= radius; dx++) {
              const nx = x + dx;
              if (nx < 0 || nx >= w) continue;
              const nIdx = (ny * w + nx) * 4;
              sum += 0.299 * data[nIdx] + 0.587 * data[nIdx+1] + 0.114 * data[nIdx+2];
              count++;
            }
          }
          const localMean = sum / count;
          
          // Realce de contraste local: empujar lejos del promedio local
          // Factor 1.8: hace que las líneas grises se oscurezcan y el fondo se aclare
          const enhanced = localMean + (currentGray - localMean) * 1.8;
          
          data[idx] = enhanced < 0 ? 0 : (enhanced > 255 ? 255 : enhanced);
          data[idx+1] = data[idx];
          data[idx+2] = data[idx];
        }
      }
      
      // Reemplazar los datos de la imagen con la versión realzada
      imageData = new ImageData(data, w, h);
      reason = 'realce de contraste local aplicado para líneas grises';
    }

    if (type.indexOf('OSCURA') >= 0) {
      contrast = 1.25; bright = 12; reason = 'imagen oscura: recuperar contraste';
    } else if (type === 'TABLA_DENSA_FINA') {
      contrast = 1.05; bright = 0; reason = 'linea fina: realce minimo';
    } else {
      contrast = 1.0; bright = 0; reason = 'sin ajustes necesarios';
    }

    const win = Math.max(9, Math.round(Math.min(imageData.width, imageData.height) / (lineValidator.windowDivisor || 12)));
    const ratio = win / Math.max(1, thick);
    if (thick >= 6) {
      logger.info('  AVISO grosor=' + thick + 'px ventanaBradley=' + win + 'px ratio=' + ratio.toFixed(1) +
                  (ratio < 5 ? ' (<5: Bradley puede binarizar solo los BORDES de la linea)' : ' (OK)'));
    }

    this.lastMetrics = { type: type, meanGray: mean, contrast: contrast, bright: bright, bradleyWin: win, thickness: thick };

    if (contrast === 1.0 && bright === 0) {
      logger.info('  Preproceso ' + type + ': intacta (' + reason + ') en ' + (Date.now() - t0) + 'ms');
      return imageData;
    }

    const data = new Uint8ClampedArray(imageData.data);

    
    
    // Ajuste de contraste/brillo
    if (contrast !== 1.0 || bright !== 0) {
      for (let i = 0; i < data.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          let v = data[i + c] + bright;
          v = (v - 128) * contrast + 128;
          data[i + c] = v < 0 ? 0 : (v > 255 ? 255 : v);
        }
      }
    }

    // Filtro Anti-Moiré para PC (Gaussiano 3x3 muy suave)
    if (false && type === 'TABLA_PANTALLA_PC') { // DESACTIVADO: El gaussiano difumina y destruye verticales gruesas
      logger.info('  Aplicando filtro anti-moire (Gaussiano 3x3) para captura PC');
      const temp = new Uint8ClampedArray(data);
      const w = imageData.width, h = imageData.height;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) {
            const sum = 
              temp[idx - w*4 + c] * 1 + temp[idx - w*4 + 4 + c] * 2 + temp[idx - w*4 + 8 + c] * 1 +
              temp[idx + c] * 2 +       temp[idx + 4 + c] * 4 +       temp[idx + 8 + c] * 2 +
              temp[idx + w*4 + c] * 1 + temp[idx + w*4 + 4 + c] * 2 + temp[idx + w*4 + 8 + c] * 1;
            data[idx + c] = Math.round(sum / 16);
          }
        }
      }
    }

    logger.info('  Preproceso ' + type + ': contraste=' + contrast + 'x brillo=+' + bright + ' (' + reason + ') en ' + (Date.now() - t0) + 'ms');
    return new ImageData(data, imageData.width, imageData.height);
  }

  process(imageData) {
    logger.info('Preprocesando imagen (Sauvola optimizado + deskew)...');
    const start = Date.now();
    const gray = this.toGrayscale(imageData);
    const binary = this.sauvolaThresholdOptimized(gray, 15, 0.5);
    const inverted = this.needsInversion(binary);
    const finalBinary = inverted ? this.invert(binary) : binary;
    if (inverted) logger.info('  Imagen invertida (fondo oscuro detectado)');
    const skewAngle = this.detectSkew(finalBinary);
    logger.info('  Angulo de inclinacion: ' + skewAngle.toFixed(2) + ' grados');
    let result = finalBinary;
    if (Math.abs(skewAngle) > 0.3) {
      result = this.deskew(finalBinary, skewAngle);
      logger.info('  Deskew aplicado: ' + skewAngle.toFixed(2) + ' grados');
    }
    this.lastMetrics.skewAngle = skewAngle;
    this.lastMetrics.inverted = inverted;
    this.lastMetrics.preprocessingTime = Date.now() - start;
    logger.info('Preprocesamiento completado en ' + (Date.now() - start) + 'ms');
    return result;
  }

  toGrayscale(imageData) {
    const data = imageData.data, w = imageData.width, h = imageData.height;
    const gray = new Uint8ClampedArray(w * h);
    for (let i = 0, j = 0; i < data.length; i += 4, j++) {
      gray[j] = 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
    }
    return { data: gray, width: w, height: h };
  }

  sauvolaThresholdOptimized(gray, windowSize, k) {
    const data = gray.data, width = gray.width, height = gray.height;
    const binary = new Uint8Array(width * height);
    
    // Calcular media global para adaptar k
    let globalSum = 0;
    for (let i = 0; i < data.length; i++) globalSum += data[i];
    const globalMean = globalSum / data.length;
    
    // k adaptativo: imágenes claras necesitan k más bajo para detectar líneas tenues
    // Transición suave: k=0.5 para mean<180, k=0.1 para mean>230
    const adaptiveK = globalMean > 180 ? k * Math.max(0.2, 1 - (globalMean - 180) / 100) : k;
    
    // WindowSize mínimo 25 para capturar contexto de líneas de tabla
    const adaptiveWin = Math.max(windowSize, 25);
    const half = Math.floor(adaptiveWin / 2), R = 128;
    
    const integral = new Float64Array((width + 1) * (height + 1));
    const integralSq = new Float64Array((width + 1) * (height + 1));
    for (let y = 0; y < height; y++) {
      let rowSum = 0, rowSumSq = 0;
      for (let x = 0; x < width; x++) {
        const val = data[y * width + x];
        rowSum += val; rowSumSq += val * val;
        const idx = (y + 1) * (width + 1) + (x + 1);
        integral[idx] = rowSum + integral[y * (width + 1) + (x + 1)];
        integralSq[idx] = rowSumSq + integralSq[y * (width + 1) + (x + 1)];
      }
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const x1 = Math.max(0, x - half), y1 = Math.max(0, y - half);
        const x2 = Math.min(width - 1, x + half), y2 = Math.min(height - 1, y + half);
        const count = (x2 - x1 + 1) * (y2 - y1 + 1);
        const i1 = y1 * (width + 1) + x1, i2 = y1 * (width + 1) + (x2 + 1);
        const i3 = (y2 + 1) * (width + 1) + x1, i4 = (y2 + 1) * (width + 1) + (x2 + 1);
        const sum = integral[i4] - integral[i2] - integral[i3] + integral[i1];
        const sumSq = integralSq[i4] - integralSq[i2] - integralSq[i3] + integralSq[i1];
        const m = sum / count;
        const std = Math.sqrt(Math.max(0, (sumSq / count) - (m * m)));
        const threshold = m * (1 + adaptiveK * (std / R - 1));
        binary[y * width + x] = data[y * width + x] < threshold ? 1 : 0;
      }
    }
    return { data: binary, width, height };
  }

  needsInversion(binary) {
    let blackCount = 0;
    for (let i = 0; i < binary.data.length; i++) if (binary.data[i] === 1) blackCount++;
    return blackCount > binary.data.length / 2;
  }

  invert(binary) {
    const inverted = new Uint8Array(binary.data.length);
    for (let i = 0; i < binary.data.length; i++) inverted[i] = binary.data[i] === 1 ? 0 : 1;
    return { data: inverted, width: binary.width, height: binary.height };
  }

  detectSkew(binary) {
    const step = 4; let bestAngle = 0, bestScore = -Infinity;
    for (let angle = -3; angle <= 3; angle += 0.5) {
      const score = this.evaluateAngleFast(binary, angle, step);
      if (score > bestScore) { bestScore = score; bestAngle = angle; }
    }
    for (let angle = Math.max(-3, bestAngle - 0.5); angle <= Math.min(3, bestAngle + 0.5); angle += 0.1) {
      const score = this.evaluateAngleFast(binary, angle, step);
      if (score > bestScore) { bestScore = score; bestAngle = angle; }
    }
    return bestAngle;
  }

  evaluateAngleFast(binary, angle, step) {
    const data = binary.data, width = binary.width, height = binary.height;
    if (Math.abs(angle) < 0.01) return this.horizontalProjectionScoreFast(data, width, height, step);
    const rad = angle * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const cx = width / 2, cy = height / 2;
    const projection = new Array(Math.ceil(height / step)).fill(0);
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        if (data[y * width + x] === 1) {
          const srcY = Math.round(-(x - cx) * sin + (y - cy) * cos + cy);
          const projIdx = Math.floor(srcY / step);
          if (projIdx >= 0 && projIdx < projection.length) projection[projIdx]++;
        }
      }
    }
    const m = projection.reduce(function(a,b){return a+b;}, 0) / projection.length;
    let v = 0;
    for (let i = 0; i < projection.length; i++) v += Math.pow(projection[i] - m, 2);
    return v / projection.length;
  }

  horizontalProjectionScoreFast(data, width, height, step) {
    const projection = new Array(Math.ceil(height / step)).fill(0);
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        if (data[y * width + x] === 1) projection[Math.floor(y/step)]++;
      }
    }
    const m = projection.reduce(function(a,b){return a+b;}, 0) / projection.length;
    let v = 0;
    for (let i = 0; i < projection.length; i++) v += Math.pow(projection[i] - m, 2);
    return v / projection.length;
  }

  deskew(binary, angle) { return this.rotateBinary(binary, angle); }

  rotateBinary(binary, angleDeg) {
    const data = binary.data, width = binary.width, height = binary.height;
    const rotated = new Uint8Array(width * height);
    const rad = angleDeg * Math.PI / 180, cos = Math.cos(rad), sin = Math.sin(rad);
    const cx = width / 2, cy = height / 2;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = x - cx, dy = y - cy;
        const srcX = Math.round(dx * cos + dy * sin + cx);
        const srcY = Math.round(-dx * sin + dy * cos + cy);
        if (srcX >= 0 && srcX < width && srcY >= 0 && srcY < height) {
          rotated[y * width + x] = data[srcY * width + srcX];
        }
      }
    }
    return { data: rotated, width, height };
  }

  _gray(imageData) {
    const d = imageData.data, w = imageData.width, h = imageData.height;
    const g = new Uint8ClampedArray(w * h);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      g[j] = 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
    }
    return { data: g, width: w, height: h };
  }

  _grayToRGBA(gray) {
    const n = gray.width * gray.height;
    const rgba = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) {
      const v = gray.data[i];
      rgba[i*4] = v; rgba[i*4+1] = v; rgba[i*4+2] = v; rgba[i*4+3] = 255;
    }
    return new ImageData(rgba, gray.width, gray.height);
  }


  rotateImageData(imageData, angleDeg){
    if(Math.abs(angleDeg)<0.01) return imageData;
    const t0=Date.now();
    const w=imageData.width, h=imageData.height;
    const src=imageData.data;
    const dst=new Uint8ClampedArray(src.length);
    const rad=-angleDeg*Math.PI/180;
    const cos=Math.cos(rad), sin=Math.sin(rad);
    const cx=w/2, cy=h/2;
    // Calcular bounding box para no perder contenido
    const corners=[[0,0],[w,0],[0,h],[w,h]];
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const [x,y] of corners){
      const dx=x-cx, dy=y-cy;
      const nx=dx*cos-dy*sin+cx, ny=dx*sin+dy*cos+cy;
      if(nx<minX)minX=nx; if(nx>maxX)maxX=nx;
      if(ny<minY)minY=ny; if(ny>maxY)maxY=ny;
    }
    const offX=Math.round(cx-minX), offY=Math.round(cy-minY);
    const nw=Math.round(maxX-minX), nh=Math.round(maxY-minY);
    const out=new Uint8ClampedArray(nw*nh*4);
    for(let y=0;y<nh;y++){
      for(let x=0;x<nw;x++){
        const dx=x-offX, dy=y-offY;
        const srcX=Math.round(dx*cos+dy*sin+cx);
        const srcY=Math.round(-dx*sin+dy*cos+cy);
        const di=(y*nw+x)*4;
        if(srcX>=0 && srcX<w && srcY>=0 && srcY<h){
          const si=(srcY*w+srcX)*4;
          out[di]=src[si]; out[di+1]=src[si+1]; out[di+2]=src[si+2]; out[di+3]=src[si+3];
        } else {
          out[di]=255; out[di+1]=255; out[di+2]=255; out[di+3]=255;
        }
      }
    }
    logger.info('  Deskew aplicado: '+angleDeg.toFixed(2)+'° ('+(Date.now()-t0)+'ms, '+nw+'x'+nh+')');
    return new ImageData(out,nw,nh);
  }

  applyLineProfile(imageData, profileName) {
    const t0 = Date.now();
    let out = imageData, desc = "";

    if (profileName === "SAUVOLA") {
      desc = "Sauvola local (k=0.5, win=15) + deskew";
      const g = this._gray(imageData);
      let bin = this.sauvolaThresholdOptimized(g, 15, 0.5);
      if (this.needsInversion(bin)) bin = this.invert(bin);
      const ang = this.detectSkew(bin);
      if (Math.abs(ang) > 0.3) bin = this.deskew(bin, ang);
      const n = bin.width * bin.height;
      const rgba = new Uint8ClampedArray(n * 4);
      for (let i = 0; i < n; i++) {
        const v = bin.data[i] === 1 ? 0 : 255;
        rgba[i*4] = v; rgba[i*4+1] = v; rgba[i*4+2] = v; rgba[i*4+3] = 255;
      }
      out = new ImageData(rgba, bin.width, bin.height);

    } else if (profileName === "MORFOLOGICO") {
      desc = "Cierre morfologico 3x3 en grises (une lineas cortadas)";
      const g = this._gray(imageData);
      const w = g.width, h = g.height;
      const dil = new Uint8ClampedArray(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let mn = 255;
          for (let dy = -1; dy <= 1; dy++) {
            const yy = y + dy; if (yy < 0 || yy >= h) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx; if (xx < 0 || xx >= w) continue;
              const v = g.data[yy*w + xx]; if (v < mn) mn = v;
            }
          }
          dil[y*w + x] = mn;
        }
      }
      const ero = new Uint8ClampedArray(w * h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let mx = 0;
          for (let dy = -1; dy <= 1; dy++) {
            const yy = y + dy; if (yy < 0 || yy >= h) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const xx = x + dx; if (xx < 0 || xx >= w) continue;
              const v = dil[yy*w + xx]; if (v > mx) mx = v;
            }
          }
          ero[y*w + x] = mx;
        }
      }
      out = this._grayToRGBA({ data: ero, width: w, height: h });


    } else if (profileName === "ULTRA") {
      desc = "Contraste 2.0x + brillo +25 (lineas muy tenues)";
      const d = new Uint8ClampedArray(imageData.data);
      for (let i = 0; i < d.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          let v = (d[i+c] + 25 - 128) * 2.0 + 128;
          d[i+c] = v < 0 ? 0 : (v > 255 ? 255 : v);
        }
      }
      out = new ImageData(d, imageData.width, imageData.height);

    } else if (profileName === "AGRESIVO") {
      desc = "Contraste 1.5x + brillo +15 (lineas debiles)";
      const d = new Uint8ClampedArray(imageData.data);
      for (let i = 0; i < d.length; i += 4) {
        for (let c = 0; c < 3; c++) {
          let v = (d[i+c] + 15 - 128) * 1.5 + 128;
          d[i+c] = v < 0 ? 0 : (v > 255 ? 255 : v);
        }
      }
      out = new ImageData(d, imageData.width, imageData.height);

    } else {
      desc = "Nativo (imagen tal cual, Bradley interno del algoritmo)";
    }

    return { imageData: out, profile: profileName, desc: desc, time: Date.now() - t0 };
  }

  getMetrics() { return this.lastMetrics; }
}
const preprocessor = new Preprocessor();
window.Preprocessor = Preprocessor;
window.preprocessor = preprocessor;
