class OcrUI {
  constructor() {
    this.ocrPanel = document.getElementById('ocrPanel');
    this.wrap = document.getElementById('ocrTableWrap');
    this.matrix = null;
  }

  showPanel() { this.ocrPanel.style.display = 'block'; }
  hidePanel() { this.ocrPanel.style.display = 'none'; }

  buildMatrix(matrix) {
    this.matrix = matrix;
    const rows = matrix.length;
    const cols = matrix[0] ? matrix[0].length : 0;
    if (!rows || !cols) { this.wrap.innerHTML = '<p style="color:#000;padding:10px;">Sin datos</p>'; return; }

    const defW = 90;
    let html = '<table id="ocrTable"><colgroup>';
    for (let c = 0; c < cols; c++) html += '<col style="width:' + defW + 'px">';
    html += '</colgroup><thead><tr>';
    for (let c = 0; c < cols; c++) html += '<th data-col="' + c + '">' + c + '<span class="col-resize"></span></th>';
    html += '</tr></thead><tbody>';
    for (let r = 0; r < rows; r++) {
      html += '<tr>';
      for (let c = 0; c < cols; c++) {
        const t = (matrix[r][c] || '').replace(/</g, '&lt;');
        html += '<td contenteditable="true" data-r="' + r + '" data-c="' + c + '">' + t + '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table>';
    this.wrap.innerHTML = html;

    const table = this.wrap.querySelector('#ocrTable');
    table.style.width = (cols * defW) + 'px';

    // Resize de columnas con pointer events (dedo + mouse)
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
    logger.info('📋 Tabla OCR: ' + rows + 'x' + cols + ' (arrastrá los bordes de las columnas)');
  }

  // Lee la matriz actual del DOM (incluye ediciones)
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
    logger.info('🔧 Anchos ajustados al contenido');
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
