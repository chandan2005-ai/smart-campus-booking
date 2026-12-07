const fs = require('fs/promises');
const path = require('path');
const zlib = require('zlib');

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.docx']);
const MAX_UPLOAD_BYTES = Number(process.env.PERMISSION_UPLOAD_MAX_BYTES) || 10 * 1024 * 1024;
const fail = (status, message) => { const err = new Error(message); err.status = status; throw err; };

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function validatePng(buffer) {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buffer.length < 45 || !buffer.subarray(0, 8).equals(signature)) return false;
  let offset = 8;
  let seenHeader = false;
  let seenData = false;
  let seenEnd = false;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const chunkEnd = dataEnd + 4;
    if (chunkEnd > buffer.length) return false;
    const checksum = buffer.readUInt32BE(dataEnd);
    if (crc32(buffer.subarray(offset + 4, dataEnd)) !== checksum) return false;
    if (!seenHeader) {
      if (type !== 'IHDR' || length !== 13 || buffer.readUInt32BE(dataStart) === 0 || buffer.readUInt32BE(dataStart + 4) === 0) return false;
      seenHeader = true;
    } else if (type === 'IHDR') return false;
    if (type === 'IDAT') seenData = true;
    if (type === 'IEND') {
      if (length !== 0 || !seenData || chunkEnd !== buffer.length) return false;
      seenEnd = true;
      break;
    }
    offset = chunkEnd;
  }
  return seenHeader && seenData && seenEnd;
}

function findZipEndRecord(buffer) {
  const signature = Buffer.from([0x50, 0x4b, 0x05, 0x06]);
  const minimum = Math.max(0, buffer.length - 22 - 0xffff);
  for (let offset = buffer.length - 22; offset >= minimum; offset -= 1) {
    if (buffer.subarray(offset, offset + 4).equals(signature)) return offset;
  }
  return -1;
}

function readDocxPackage(buffer) {
  const eocd = findZipEndRecord(buffer);
  if (eocd < 0 || eocd + 22 > buffer.length) fail(400, 'The uploaded DOCX document is invalid or corrupted.');

  const diskNumber = buffer.readUInt16LE(eocd + 4);
  const centralDirectoryDisk = buffer.readUInt16LE(eocd + 6);
  const entriesOnDisk = buffer.readUInt16LE(eocd + 8);
  const entryCount = buffer.readUInt16LE(eocd + 10);
  const centralSize = buffer.readUInt32LE(eocd + 12);
  const centralOffset = buffer.readUInt32LE(eocd + 16);
  const commentLength = buffer.readUInt16LE(eocd + 20);
  if (diskNumber !== 0 || centralDirectoryDisk !== 0 || entriesOnDisk !== entryCount || entryCount === 0xffff ||
      entryCount > 5000 || centralOffset + centralSize > eocd || eocd + 22 + commentLength > buffer.length) {
    fail(400, 'The uploaded DOCX document has an unsupported or invalid ZIP structure.');
  }

  const wanted = new Set(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
  const parts = new Map();
  let offset = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > eocd || buffer.readUInt32LE(offset) !== 0x02014b50) {
      fail(400, 'The uploaded DOCX document has an invalid ZIP directory.');
    }
    const flags = buffer.readUInt16LE(offset + 8);
    const compression = buffer.readUInt16LE(offset + 10);
    const expectedCrc = buffer.readUInt32LE(offset + 16);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const entryCommentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const recordEnd = offset + 46 + fileNameLength + extraLength + entryCommentLength;
    if (recordEnd > eocd) fail(400, 'The uploaded DOCX document has an invalid ZIP directory.');
    const fileName = buffer.subarray(offset + 46, offset + 46 + fileNameLength).toString('utf8');

    if (wanted.has(fileName)) {
      if ((flags & 0x0001) !== 0 || ![0, 8].includes(compression) || uncompressedSize > 5 * 1024 * 1024 ||
          compressedSize > buffer.length || localHeaderOffset + 30 > centralOffset) {
        fail(400, 'The uploaded DOCX document contains an unsupported or invalid Office XML part.');
      }
      if (buffer.readUInt32LE(localHeaderOffset) !== 0x04034b50) fail(400, 'The uploaded DOCX document has an invalid local ZIP header.');
      const localNameLength = buffer.readUInt16LE(localHeaderOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localHeaderOffset + 28);
      const dataStart = localHeaderOffset + 30 + localNameLength + localExtraLength;
      const dataEnd = dataStart + compressedSize;
      if (dataEnd > centralOffset || dataStart > dataEnd) fail(400, 'The uploaded DOCX document has a truncated ZIP entry.');
      const compressed = buffer.subarray(dataStart, dataEnd);
      let xml;
      try { xml = compression === 0 ? Buffer.from(compressed) : zlib.inflateRawSync(compressed, { maxOutputLength: 5 * 1024 * 1024 }); }
      catch { fail(400, 'The uploaded DOCX document contains a corrupted Office XML part.'); }
      if (xml.length !== uncompressedSize || crc32(xml) !== expectedCrc) fail(400, 'The uploaded DOCX document contains an inconsistent ZIP entry.');
      parts.set(fileName, xml.toString('utf8'));
    }
    offset = recordEnd;
  }
  if (offset !== centralOffset + centralSize) fail(400, 'The uploaded DOCX document has an inconsistent ZIP directory size.');

  const types = parts.get('[Content_Types].xml') || '';
  const relationships = parts.get('_rels/.rels') || '';
  const document = parts.get('word/document.xml') || '';
  if (!types.includes('application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml') ||
      !relationships.includes('officeDocument') || !/<(?:[A-Za-z0-9_-]+:)?document\b/.test(document)) {
    fail(400, 'The uploaded DOCX file is not a valid Word document package.');
  }
}

async function inspectPermissionFile(file) {
  if (!file) return null;
  const extension = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension)) fail(400, 'Only PDF, PNG, and DOCX permission letters are accepted.');
  const buffer = await fs.readFile(file.path);
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) fail(400, `Permission letters must be greater than 0 bytes and no larger than ${Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))} MB.`);
  let format;
  let mime;
  if (extension === '.pdf') {
    const source = buffer.toString('latin1');
    const tail = source.slice(-4096);
    const startXref = tail.match(/startxref\s+(\d+)\s+%%EOF\s*$/);
    const xrefOffset = startXref ? Number(startXref[1]) : -1;
    const xrefPreview = xrefOffset >= 0 && xrefOffset < buffer.length
      ? buffer.subarray(xrefOffset, Math.min(buffer.length, xrefOffset + 32)).toString('latin1').trimStart()
      : '';
    const hasValidXref = xrefPreview.startsWith('xref') || /\/Type\s*\/XRef\b/.test(tail);
    if (buffer.length < 40 || buffer.subarray(0, 5).toString('latin1') !== '%PDF-' ||
        !startXref || !hasValidXref || !/\/Root\s+\d+\s+\d+\s+R\b/.test(tail)) {
      fail(400, 'The uploaded PDF is invalid or corrupted.');
    }
    format = 'PDF'; mime = 'application/pdf';
  } else if (extension === '.png') {
    if (!validatePng(buffer)) {
      fail(400, 'The uploaded PNG image is invalid or corrupted.');
    }
    format = 'PNG'; mime = 'image/png';
  } else {
    readDocxPackage(buffer);
    format = 'DOCX'; mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  return { format, mime, size: buffer.length };
}

module.exports = { inspectPermissionFile };
