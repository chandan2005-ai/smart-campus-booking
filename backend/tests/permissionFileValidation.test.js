const assert = require('assert');
const fs = require('fs/promises');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { inspectPermissionFile } = require('../utils/permissionFileValidation');

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4); length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4); checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function createPng() {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0); header.writeUInt32BE(1, 4);
  header[8] = 8; header[9] = 6; // 8-bit RGBA
  const imageData = zlib.deflateSync(Buffer.from([0, 255, 0, 0, 255]));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header), pngChunk('IDAT', imageData), pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createPdf() {
  const header = Buffer.from('%PDF-1.4\n', 'latin1');
  const object1 = Buffer.from('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n', 'latin1');
  const object2 = Buffer.from('2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\n', 'latin1');
  const offset1 = header.length;
  const offset2 = offset1 + object1.length;
  const xrefOffset = offset2 + object2.length;
  const xref = Buffer.from(`xref\n0 3\n0000000000 65535 f \n${String(offset1).padStart(10, '0')} 00000 n \n${String(offset2).padStart(10, '0')} 00000 n \n`, 'latin1');
  const trailer = Buffer.from(`trailer\n<< /Size 3 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`, 'latin1');
  return Buffer.concat([header, object1, object2, xref, trailer]);
}

function createZip(entries) {
  const localParts = [];
  const centralParts = [];
  let localOffset = 0;
  for (const [fileName, content] of entries) {
    const name = Buffer.from(fileName, 'utf8');
    const data = Buffer.from(content, 'utf8');
    const compressed = zlib.deflateRawSync(data);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28); central.writeUInt32LE(localOffset, 42);
    centralParts.push(central, name);
    localOffset += local.length + name.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirectory.length, 12); eocd.writeUInt32LE(localOffset, 16);
  return Buffer.concat([...localParts, centralDirectory, eocd]);
}

function createDocx() {
  return createZip([
    ['[Content_Types].xml', '<?xml version="1.0"?><Types><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0"?><Relationships><Relationship Type="officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p/></w:body></w:document>'],
  ]);
}

async function run() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'smart-campus-file-test-'));
  const fixtures = new Map([
    ['valid.pdf', createPdf()],
    ['invalid.pdf', Buffer.from('%PDF-1.4\nnot-a-pdf\n%%EOF\n')],
    ['valid.png', createPng()],
    ['invalid.png', Buffer.from([...createPng().subarray(0, -12), 0, 0, 0, 0])],
    ['valid.docx', createDocx()],
    ['invalid.docx', Buffer.from('PK\x03\x04this is not a Word package')],
  ]);
  try {
    for (const [name, bytes] of fixtures) await fs.writeFile(path.join(dir, name), bytes);
    for (const name of ['valid.pdf', 'valid.png', 'valid.docx']) {
      const result = await inspectPermissionFile({ path: path.join(dir, name), originalname: name });
      assert.strictEqual(result.format, name.split('.').pop().toUpperCase());
      assert.strictEqual(result.size, fixtures.get(name).length);
    }
    for (const name of ['invalid.pdf', 'invalid.png', 'invalid.docx']) {
      await assert.rejects(
        inspectPermissionFile({ path: path.join(dir, name), originalname: name }),
        /invalid|corrupted|Word document|ZIP/i,
      );
    }
    await assert.rejects(
      inspectPermissionFile({ path: path.join(dir, 'valid.png'), originalname: 'permission.jpg' }),
      /Only PDF, PNG, and DOCX/,
    );
    console.log('Permission file validation: 7 assertions passed.');
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
}

run().catch((error) => { console.error(error); process.exit(1); });
