import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { detectResumeType, extractResumeBatch, extractText, MAX_CONCURRENT_PARSERS, PARSER_TIMEOUT_MS } from './parser.js';

const pdfMime = 'application/pdf';
const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [filename, content] of Object.entries(entries)) {
    const name = Buffer.from(filename);
    const data = Buffer.from(content);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(entries).length, 8);
  end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function validDocx() {
  return makeZip({
    '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    'word/document.xml': '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Synthetic DOCX resume content for parser verification.</w:t></w:r></w:p><w:sectPr/></w:body></w:document>'
  });
}

test('detects PDF and DOCX signatures and rejects disguised or unsupported content', () => {
  const pdf = { originalname: 'resume.pdf', mimetype: pdfMime, buffer: Buffer.from('%PDF-1.4 sample') };
  const docx = { originalname: 'resume.docx', mimetype: docxMime, buffer: validDocx() };
  assert.deepEqual(detectResumeType(pdf), { type: 'pdf' });
  assert.deepEqual(detectResumeType(docx), { type: 'docx' });
  assert.match(detectResumeType({ ...pdf, originalname: 'resume.docx' }).error, /does not match its \.docx extension/);
  assert.match(detectResumeType({ ...pdf, buffer: Buffer.from('not actually a PDF') }).error, /content is not a supported/);
  assert.match(detectResumeType({ ...docx, mimetype: pdfMime }).error, /declared file type/);
});

test('parses actual synthetic PDF and a structurally valid DOCX', async () => {
  const pdfBuffer = await readFile(new URL('../test-resumes/synthetic-priya-sharma.pdf', import.meta.url));
  const files = [
    { originalname: 'synthetic.pdf', mimetype: pdfMime, buffer: pdfBuffer },
    { originalname: 'synthetic.docx', mimetype: docxMime, buffer: validDocx() }
  ];
  const results = await extractResumeBatch(files);
  assert.match(results[0].text, /Priya Sharma/);
  assert.match(results[1].text, /Synthetic DOCX resume content/);
  assert.ok(results.every(result => !result.error));
});

test('isolates corrupt and invalid files in a mixed-success batch', async () => {
  const pdfBuffer = await readFile(new URL('../test-resumes/synthetic-ananya-rao.pdf', import.meta.url));
  const results = await extractResumeBatch([
    { originalname: 'good.pdf', mimetype: pdfMime, buffer: pdfBuffer },
    { originalname: 'corrupt.pdf', mimetype: pdfMime, buffer: Buffer.from('%PDF-1.4 broken document') },
    { originalname: 'disguised.pdf', mimetype: pdfMime, buffer: Buffer.from('plain text pretending to be a PDF') },
    { originalname: 'corrupt.docx', mimetype: docxMime, buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00, 0x01]) },
    { originalname: 'good.docx', mimetype: docxMime, buffer: validDocx() }
  ]);
  assert.match(results[0].text, /Ananya Rao/);
  assert.match(results[1].error, /valid, text-based PDF/);
  assert.match(results[2].error, /supported PDF or DOCX/);
  assert.match(results[3].error, /valid Word document/);
  assert.match(results[4].text, /Synthetic DOCX resume content/);
});

test('times out an individual parser without rejecting its batch and enforces bounded parsing', async () => {
  const pdfBuffer = await readFile(new URL('../test-resumes/synthetic-rahul-mehta.pdf', import.meta.url));
  const file = { originalname: 'timeout.pdf', mimetype: pdfMime, buffer: pdfBuffer };
  await assert.rejects(extractText(file, { timeoutMs: 1 }), /took too long/);
  const result = await extractResumeBatch([file], { concurrency: 1, timeoutMs: 1 });
  assert.match(result[0].error, /took too long/);
  assert.equal(MAX_CONCURRENT_PARSERS, 2);
  assert.equal(PARSER_TIMEOUT_MS, 15_000);
});
