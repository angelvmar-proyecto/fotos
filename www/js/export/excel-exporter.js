class ExcelExporter {
  constructor() {
    this.name = 'Excel Exporter';
  }

  async export(matrix, filename) {
    logger.info('Exportando a Excel: ' + filename + '...');
    const t0 = Date.now();
    
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(matrix);
    
    XLSX.utils.book_append_sheet(wb, ws, 'Datos');
    const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    
    const base64 = btoa(String.fromCharCode(...new Uint8Array(wbout)));
    const path = filename + '.xlsx';
    
    await Filesystem.writeFile({
      path: path,
      data: base64,
      directory: Directory.Documents,
      recursive: true
    });
    
    const result = await Filesystem.getUri({ path: path, directory: Directory.Documents });
    
    await Share.share({
      title: 'Tabla Excel',
      url: result.uri,
      dialogTitle: 'Compartir Excel'
    });
    
    const time = Date.now() - t0;
    logger.info('Excel exportado en ' + time + 'ms: ' + result.uri);
    
    return result.uri;
  }
}

window.ExcelExporter = ExcelExporter;
