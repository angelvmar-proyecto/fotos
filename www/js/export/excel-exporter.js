class ExcelExporter {
  async export(matrix, filename) {
    if (!window.XLSX) {
      logger.error('❌ XLSX no cargado');
      return;
    }
    
    logger.info('Exportando Excel: ' + filename + '...');
    const wb = window.XLSX.utils.book_new();
    const ws = window.XLSX.utils.aoa_to_sheet(matrix);
    window.XLSX.utils.book_append_sheet(wb, ws, 'Datos');
    
    const wbout = window.XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const base64 = btoa(String.fromCharCode(...new Uint8Array(wbout)));
    
    const { Filesystem } = window.Capacitor.Plugins;
    const path = filename + '.xlsx';
    
    await Filesystem.writeFile({
      path: path,
      data: base64,
      directory: 'DOCUMENTS',
      recursive: true
    });
    
    const result = await Filesystem.getUri({ path: path, directory: 'DOCUMENTS' });
    logger.info('✅ Excel guardado: ' + result.uri);
    
    const { Share } = window.Capacitor.Plugins;
    await Share.share({
      title: 'Tabla OCR',
      url: result.uri,
      dialogTitle: 'Compartir Excel'
    });
    logger.info('✅ Excel compartido');
  }
}
window.ExcelExporter = ExcelExporter;
