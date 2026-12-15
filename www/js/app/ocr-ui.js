// UI del OCR y visualización
class OcrUI {
  constructor() {
    this.ocrPanel = document.getElementById('ocrPanel');
    this.ocrCanvas = document.getElementById('ocrCanvas');
  }

  showPanel() {
    this.ocrPanel.style.display = 'block';
  }

  hidePanel() {
    this.ocrPanel.style.display = 'none';
  }

  drawMatrix(matrix) {
    const canvas = this.ocrCanvas;
    const ctx = canvas.getContext('2d');
    const rows = matrix.length;
    const cols = matrix[0].length;

    // Ajustar tamaño del canvas
    const cellW = 80;
    const cellH = 30;
    canvas.width = cols * cellW;
    canvas.height = rows * cellH;

    // Fondo
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Dibujar celdas
    ctx.strokeStyle = '#ccc';
    ctx.fillStyle = '#000';
    ctx.font = '10px sans-serif';

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cellW;
        const y = r * cellH;
        ctx.strokeRect(x, y, cellW, cellH);

        const text = matrix[r][c] || '';
        if (text) {
          ctx.fillText(text.substring(0, 10), x + 2, y + 12);
        }
      }
    }
  }
}

window.OcrUI = OcrUI;
