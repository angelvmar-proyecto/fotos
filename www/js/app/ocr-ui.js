class OcrUI {
  constructor() {
    this.ocrPanel = document.getElementById('ocrPanel');
    this.wrap = document.getElementById('ocrTableWrap');
    this.matrix = null;
    this.grid = null;
  }

  showPanel() { this.ocrPanel.style.display = 'block'; }
  hidePanel() { this.ocrPanel.style.display = 'none'; }

  buildMatrix(matrix, grid) {
    this.matrix = matrix;
    this.grid = grid;
    const rows = matrix.length;
    const cols = matrix[0] ? matrix[0].length : 0;
    if (!rows || !cols) { this.wrap.innerHTML = '<p style="color:#000;padding:10px;">Sin datos</p>'; return; }

    const W = grid.width;
    const H = grid.height;
    const hLines = grid.hLines.slice().sort((a,b) => a-b);
    const vLines = grid.vLines.slice().sort((a,b) => a-b);

    // Calcular ancho de cada columna basado en las líneas verticales
    const colWidths = [];
    for (let c = 0; c < cols; c++) {
      const x1 = c === 0 ? 0 : vLines[c - 1];
      const x2 = c === cols - 1 ? W : vLines[c];
      colWidths.push(x2 - x1);
    }

    // Calcular alto de cada fila basado en las líneas horizontales
    const rowHeights = [];
    for (let r = 0; r < rows; r++) {
      const y1 = r === 0 ? 0 : hLines[r - 1];
      const y2 = r === rows - 1 ? H : hLines[r];
      rowHeights.push(y2 - y1);
    }

    // Escalar proporcionalmente para que quepa en pantalla
    // Ancho máximo visible ~ 900px, alto máximo ~ 60vh
    const maxVisibleWidth = 900;
    const totalWidth = colWidths.reduce((s, w) => s + w, 0);
    const scale = Math.min(1, maxVisibleWidth / totalWidth);

    // HTML de la tabla
    let html = '<table id="ocrTable"><colgroup>';
    for (let c = 0; c < cols; c++) {
      html += '<col style="width:' + (colWidths[c] * scale) + 'px">';
    }
    html += '</colgroup><thead><tr>';
    for (let c = 0; c < cols; c++) {
      html += '<th data-col="' + c + '" style="height:20px;">' + c + '<span class="col-resize"></span></th>';
    }
    html += '</tr></thead><tbody>';
    for (let r = 0; r < rows; r++) {
      const rowH = rowHeights[r] * scale;
      html += '<tr style="height:' + rowH + 'px;">';
      for (let c = 0; c < cols; c++) {
        const t = (matrix[r][c] || '').replace(/</g, '&lt;');
        html += '<td contenteditable="true" data-r="' + r + '" data-c="' + c + '">' + t + '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table>';
    this.wrap.innerHTML = html;

    const table = this.wrap.querySelector('#ocrTable');
    table.style.width = (totalWidth * scale) + 'px';

    // Resize de columnas con pointer events
    const colEls = Array.from(table.querySelectorAll('col'));
    let resizing = null;
    table.querySelectorAll('.col-resize').forEach(handle => {
      handle.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        const idx = +handle.parentElement.dataset.col;
        const th = handle.parentElement;
        resizing = { idx, startX: e.clientX, startW: th.offsetWidth };
        handle.classList.add('active');
        handle.setPointerCapture(e.pointerId);
      });
      handle.addEventListener('pointermove', e => {
        if (!resizing) return;
        const newW = Math.max(24, resizing.startW + (e.clientX - resizing.startX));
        colEls[resizing.idx].style.width = newW + 'px';
        let total = 0; colEls.forEach(col => total += parseFloat(col.style.width));
        table.style.width = total + 'px';
      });
      const end = e => { if (resizing) { resizing = null; handle.classList.remove('active'); } };
      handle.addEventListener('pointerup', end);
      handle.addEventListener('pointercancel', end);
    });
    logger.info('📋 Tabla OCR: ' + rows + 'x' + cols + ' (proporciones reales de la imagen)');
  }

  getEditedMatrix() {
    const table = this.wrap.querySelector('#ocrTable');
    if (!table) return this.matrix;
    const out = [];
    table.querySelectorAll('tbody tr').forEach(tr => {
      const row = [];
      tr.querySelectorAll('td').forEach(td => row.push(td.innerText.trim()));
      out.push(row);
    });
    return out;
  }

  autoFitColumns() {
    const table = this.wrap.querySelector('#ocrTable');
    if (!table) return;
    const colEls = Array.from(table.querySelectorAll('col'));
    const rows = table.querySelectorAll('tbody tr');
    const cols = colEls.length;
    for (let c = 0; c < cols; c++) {
      let maxLen = 4;
      rows.forEach(tr => {
        const td = tr.children[c];
        if (td) maxLen = Math.max(maxLen, td.innerText.trim().length);
      });
      colEls[c].style.width = Math.min(260, Math.max(30, maxLen * 7 + 12)) + 'px';
    }
    let total = 0; colEls.forEach(col => total += parseFloat(col.style.width));
    table.style.width = total + 'px';
  }

  zoomColumns(factor) {
    const table = this.wrap.querySelector('#ocrTable');
    if (!table) return;
    const colEls = Array.from(table.querySelectorAll('col'));
    let total = 0;
    colEls.forEach(col => {
      let w = parseFloat(col.style.width) * factor;
      w = Math.max(24, Math.min(400, w));
      col.style.width = w + 'px';
      total += w;
    });
    table.style.width = total + 'px';
  }
}
window.OcrUI = OcrUI;
