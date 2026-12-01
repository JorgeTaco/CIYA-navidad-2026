(function () {
  'use strict';

  const encoder = new TextEncoder();
  const sheetNs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const docRels = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const packageNs = 'http://schemas.openxmlformats.org/package/2006';
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  function xml(value) {
    return String(value ?? '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, '')
      .replace(/_(?=x[\da-f]{4}_)/gi, '_x005F_')
      .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }

  function crc32(bytes) {
    let crc = -1;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
      }
    }
    return (crc ^ -1) >>> 0;
  }

  function zip(entries) {
    const files = [];
    const directory = [];
    let offset = 0;
    let directorySize = 0;
    // XLSX es un paquete ZIP. Las partes se guardan sin compresión.
    for (const [path, content] of Object.entries(entries)) {
      const name = encoder.encode(path);
      const data = encoder.encode(content);
      const checksum = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const localView = new DataView(local.buffer);
      localView.setUint32(0, 0x04034b50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(12, 33, true);
      localView.setUint32(14, checksum, true);
      localView.setUint32(18, data.length, true);
      localView.setUint32(22, data.length, true);
      localView.setUint16(26, name.length, true);
      local.set(name, 30);
      files.push(local, data);

      const record = new Uint8Array(46 + name.length);
      const recordView = new DataView(record.buffer);
      recordView.setUint32(0, 0x02014b50, true);
      recordView.setUint16(4, 20, true);
      recordView.setUint16(6, 20, true);
      recordView.setUint16(14, 33, true);
      recordView.setUint32(16, checksum, true);
      recordView.setUint32(20, data.length, true);
      recordView.setUint32(24, data.length, true);
      recordView.setUint16(28, name.length, true);
      recordView.setUint32(42, offset, true);
      record.set(name, 46);
      directory.push(record);
      directorySize += record.length;
      offset += local.length + data.length;
    }

    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, directory.length, true);
    end.setUint16(10, directory.length, true);
    end.setUint32(12, directorySize, true);
    end.setUint32(16, offset, true);
    return new Blob([...files, ...directory, end.buffer], { type: mime });
  }

  function worksheet(rows, widths) {
    const columns = widths.map(function (width, index) {
      const position = index + 1;
      return `<col min="${position}" max="${position}" width="${width}" customWidth="1"/>`;
    }).join('');
    const data = rows.map(function (row, rowIndex) {
      const number = rowIndex + 1;
      const style = rowIndex ? 2 : 1;
      const cells = row.map(function (value, index) {
        const address = String.fromCharCode(65 + index) + number;
        if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${address}" s="${style}"><v>${value}</v></c>`;
        return `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
      }).join('');
      return `<row r="${number}">${cells}</row>`;
    }).join('');
    return `<worksheet xmlns="${sheetNs}">
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
      <cols>${columns}</cols>
      <sheetData>${data}</sheetData>
      <autoFilter ref="A1:${String.fromCharCode(64 + widths.length)}${rows.length}"/>
    </worksheet>`;
  }

  function workbook(rows, widths, sheetName = 'Inscritos') {
    const sheetLabel = xml(sheetName).replaceAll('"', '&quot;');
    return zip({
      '[Content_Types].xml': `<Types xmlns="${packageNs}/content-types">
        <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
        <Default Extension="xml" ContentType="application/xml"/>
        <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
        <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
        <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
      </Types>`,
      '_rels/.rels': `<Relationships xmlns="${packageNs}/relationships">
        <Relationship Id="rId1" Type="${docRels}/officeDocument" Target="xl/workbook.xml"/>
      </Relationships>`,
      'xl/workbook.xml': `<workbook xmlns="${sheetNs}" xmlns:r="${docRels}">
        <bookViews><workbookView/></bookViews>
        <sheets><sheet name="${sheetLabel}" sheetId="1" r:id="rId1"/></sheets>
      </workbook>`,
      'xl/_rels/workbook.xml.rels': `<Relationships xmlns="${packageNs}/relationships">
        <Relationship Id="rId1" Type="${docRels}/worksheet" Target="worksheets/sheet1.xml"/>
        <Relationship Id="rId2" Type="${docRels}/styles" Target="styles.xml"/>
      </Relationships>`,
      'xl/styles.xml': `<styleSheet xmlns="${sheetNs}">
        <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
        <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
        <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
        <cellStyleXfs count="1"><xf fontId="0" fillId="0" borderId="0" numFmtId="0"/></cellStyleXfs>
        <cellXfs count="3">
          <xf fontId="0" fillId="0" borderId="0" numFmtId="0" xfId="0"/>
          <xf fontId="1" fillId="0" borderId="0" numFmtId="0" xfId="0" applyFont="1"/>
          <xf fontId="0" fillId="0" borderId="0" numFmtId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
        </cellXfs>
        <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
      </styleSheet>`,
      'xl/worksheets/sheet1.xml': worksheet(rows, widths)
    });
  }

  window.CIYA_XLSX = { workbook, mime };
})();
