// UI helpers y event listeners
class AppUI {
  constructor() {
    this.imageInput = document.getElementById('imageInput');
    this.runButton = document.getElementById('runButton');
    this.ocrButton = document.getElementById('ocrButton2') || document.getElementById('ocrButton');
    this.imgInfo = document.getElementById('imgInfo');
    this.statusIndicator = document.getElementById('statusIndicator');
    this.diagnosisBox = document.getElementById('diagnosisBox');
    this.analysisBox = document.getElementById('analysisBox');
  }

  bindImageLoad(handler) {
    this.imageInput.addEventListener('change', handler);
  }

  setRunButton(enabled) {
    this.runButton.disabled = !enabled;
  }

  setOcrButton(enabled) {
    this.ocrButton.disabled = !enabled;
  }

  setImgInfo(text) {
    this.imgInfo.textContent = text;
  }

  showStatus(text) {
    this.statusIndicator.textContent = text;
    this.statusIndicator.style.display = 'block';
  }

  hideStatus() {
    this.statusIndicator.style.display = 'none';
  }

  showDiagnosis(html) {
    this.diagnosisBox.innerHTML = html;
    this.diagnosisBox.style.display = 'block';
  }

  showAnalysis(html) {
    this.analysisBox.innerHTML = html;
    this.analysisBox.style.display = 'block';
  }

  hideDiagnosis() {
    this.diagnosisBox.style.display = 'none';
  }

  hideAnalysis() {
    this.analysisBox.style.display = 'none';
  }
}

window.AppUI = AppUI;
