/*
 * OPPO Watch S enginewf container codec, derived from congduan/andagent EngineWf.kt.
 * Copyright 2026 congduan. Licensed under the Apache License, Version 2.0.
 * https://www.apache.org/licenses/LICENSE-2.0
 * Changes: browser JS port, bounded binary validation, RGBA pixel buffers,
 * order-preserving repacking, embedded-name inspection. See licenses/NOTICE-engine.txt.
 * Never load or evaluate JavaScript from an imported watch face.
 */
(function (root) {
  'use strict';

  const MiB = 1024 * 1024;
  // Editor limits to bound memory use on phones. These are not firmware limits.
  const LIMIT = Object.freeze({
    bytes: 32 * MiB, blocks: 32, entries: 4096, frames: 4096,
    imageSide: 2048, pngBytes: 8 * MiB, pngChunks: 4096
  });
  const HEADER = 32, RECORD = 74;
  const utf8 = new TextEncoder();
  const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
  const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (d, i) => d.getUint16(i, true);
  const u32 = (d, i) => d.getUint32(i, true);
  const put16 = (d, i, v) => d.setUint16(i, v, true);
  const put32 = (d, i, v) => d.setUint32(i, v, true);

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }
  function bytes(input, max = LIMIT.bytes) {
    check(ArrayBuffer.isView(input) && input.BYTES_PER_ELEMENT === 1 &&
      (Object.prototype.toString.call(input) === '[object Uint8Array]' ||
       Object.prototype.toString.call(input) === '[object Uint8ClampedArray]'), '需要字节数组');
    check(input.byteLength <= max, '文件超过编辑器处理上限');
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  function imageSize(w, h) {
    check(Number.isInteger(w) && w > 0 && w <= LIMIT.imageSide &&
          Number.isInteger(h) && h > 0 && h <= LIMIT.imageSide, '图片尺寸无效或过大');
  }
  function startsAt(data, p, signature) {
    if (p < 0 || p + signature.length > data.length) return false;
    for (let i = 0; i < signature.length; i++) if (data[p + i] !== signature[i]) return false;
    return true;
  }

  const table16 = new Uint16Array(256), table32 = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let a = i << 8, b = i;
    for (let bit = 0; bit < 8; bit++) {
      a = (a << 1) ^ ((a & 0x8000) ? 0x1021 : 0);
      b = (b >>> 1) ^ ((b & 1) ? 0xedb88320 : 0);
    }
    table16[i] = a;
    table32[i] = b;
  }
  function crc16(data, start = 0, end = data.length) {
    let c = 0xffff;
    for (let i = start; i < end; i++) c = ((c << 8) & 0xffff) ^ table16[(c >>> 8) ^ data[i]];
    return c;
  }
  function crc32(data, start = 0, end = data.length) {
    let c = 0xffffffff;
    for (let i = start; i < end; i++) c = (c >>> 8) ^ table32[(c ^ data[i]) & 255];
    return (c ^ 0xffffffff) >>> 0;
  }

  const MAGIC = utf8.encode('oppo');
  function checkName(name, names) {
    check(typeof name === 'string' && name.length > 0 && name.length <= 64 &&
      !/[\u0000-\u001f\u007f\\:]/.test(name) &&
      name.split('/').every(s => s && s !== '.' && s !== '..'), '包内资源路径无效');
    const encoded = utf8.encode(name);
    check(encoded.length <= 64 && decoder.decode(encoded) === name, '包内资源名超长或字符无效');
    check(!names.has(name), '包内资源名重复');
    names.add(name);
    return encoded;
  }

  function parse(input) {
    const data = bytes(input), d = view(data);
    const blocks = [], names = new Set();
    check(data.length >= HEADER, '表盘包为空或文件头不完整');
    let pos = 0;
    while (pos < data.length) {
      check(blocks.length < LIMIT.blocks, '表盘数据块过多');
      check(pos + HEADER <= data.length && startsAt(data, pos, MAGIC), '无法识别 OPPO 表盘文件头');
      const version = d.getUint32(pos + 4, false); // version alone is big-endian
      const base = pos + HEADER, end = base + u32(d, pos + 8), count = u32(d, pos + 12);
      check(end <= data.length && count > 0 && names.size + count <= LIMIT.entries &&
        base + count * RECORD <= end, '数据块或资源目录越界');
      check(crc16(data, base, end) === u16(d, pos + 16), '数据块 CRC 校验失败');
      const entries = [];
      let cursor = base + count * RECORD;
      for (let i = 0; i < count; i++) {
        const r = base + i * RECORD;
        const key = data.subarray(r, r + 64);
        const zero = key.indexOf(0);
        if (zero >= 0) check(key.subarray(zero).every(x => x === 0), '资源名填充异常');
        const name = decoder.decode(zero < 0 ? key : key.subarray(0, zero));
        checkName(name, names);
        const offset = pos + u32(d, r + 64), size = u32(d, r + 68);
        // Canonical enginewf payloads are contiguous in directory order. Reject
        // overlaps before checking an entry CRC or allocating a copy.
        check(offset === cursor && offset + size <= end, '资源偏移、顺序或长度不合法');
        check(crc16(data, offset, offset + size) === u16(d, r + 72), '资源 CRC 校验失败');
        entries.push({name, data: data.slice(offset, offset + size)});
        cursor += size;
      }
      check(cursor === end, '数据块含目录之外的数据');
      blocks.push({version, entries});
      pos = end;
    }
    return blocks;
  }

  function pack(blocks) {
    check(Array.isArray(blocks) && blocks.length && blocks.length <= LIMIT.blocks, '数据块数量无效');
    const names = new Set();
    let total = 0;
    const plan = blocks.map(({version = 1, entries}) => {
      check(Number.isInteger(version) && version >= 0 && version <= 0xffffffff, '版本号无效');
      check(Array.isArray(entries) && entries.length && names.size + entries.length <= LIMIT.entries,
        '资源条目数量无效');
      const start = total;
      total += HEADER + entries.length * RECORD;
      const items = entries.map(entry => {
        const name = checkName(entry.name, names);
        const data = bytes(entry.data);
        const offset = total;
        total += data.length;
        check(total <= LIMIT.bytes, '表盘包超过 32 MiB 编辑上限');
        return {name, data, offset};
      });
      return {version, start, end: total, items};
    });
    const out = new Uint8Array(total), d = view(out);
    for (const {version, start, end, items} of plan) {
      out.set(MAGIC, start);
      d.setUint32(start + 4, version, false);
      put32(d, start + 8, end - start - HEADER);
      put32(d, start + 12, items.length);
      let r = start + HEADER;
      for (const {name, data, offset} of items) {
        out.set(name, r);
        put32(d, r + 64, offset - start);
        put32(d, r + 68, data.length);
        put16(d, r + 72, crc16(data));
        out.set(data, offset);
        r += RECORD;
      }
      put16(d, start + 16, crc16(out, start + HEADER, end));
    }
    return out;
  }

  function find(blocks, name) {
    for (const block of blocks) for (const entry of block.entries) {
      if (entry.name === name) return entry.data;
    }
    return null;
  }

  // Check PNG framing and dimensions before feeding pixels to a browser decoder.
  // CRC validates the encoded chunks, not the semantics of compressed image data.
  const PNG = Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10);
  function pngSize(input) {
    const data = bytes(input, LIMIT.pngBytes), d = view(data);
    check(data.length >= 45 && startsAt(data, 0, PNG), '图片不是完整的 PNG');
    let i = 8, width, height, hasData = false, chunks = 0;
    while (i < data.length) {
      check(++chunks <= LIMIT.pngChunks && i + 12 <= data.length, 'PNG 分块目录无效');
      const size = d.getUint32(i), type = d.getUint32(i + 4), end = i + size + 12;
      check(end <= data.length, 'PNG 分块长度越界');
      check(crc32(data, i + 4, end - 4) === d.getUint32(end - 4), 'PNG 分块 CRC 校验失败');
      if (i === 8) {
        check(type === 0x49484452 && size === 13, 'PNG 缺少图像头');
        width = d.getUint32(i + 8);
        height = d.getUint32(i + 12);
        imageSize(width, height);
      } else if (type === 0x49454e44) {
        check(size === 0 && hasData && end === data.length, 'PNG 结尾异常');
        return {width, height};
      } else {
        check(type !== 0x49484452 && type !== 0x6163544c, '不支持多图头或动态 PNG');
        if (type === 0x49444154 && size) hasData = true;
      }
      i = end;
    }
    throw new Error('PNG 未正常结束');
  }

  // pic.bin = 8-byte header followed by records {offset,w,h,reserved,size}
  // in frame ID order. The leading record carries the nominal canvas dimensions.
  function parseAtlas(input) {
    const data = bytes(input), d = view(data);
    check(data.length >= 24 && u32(d, 0) === data.length, '图集大小与声明不符');
    const count = u32(d, 4);
    let offset = 8 + 16 * count;
    check(count && count <= LIMIT.frames && offset <= data.length, '图集帧数或目录无效');
    const frames = [];
    for (let i = 0; i < count; i++) {
      const p = 8 + i * 16, size = u32(d, p + 12);
      const w = u16(d, p + 4), h = u16(d, p + 6);
      imageSize(w, h);
      check(u32(d, p) === offset && size > 0 && size <= LIMIT.pngBytes &&
        offset + size <= data.length, '图集帧偏移、长度或顺序无效');
      const frame = data.subarray(offset, offset + size);
      const dim = pngSize(frame);
      check(i === 0 || (dim.width === w && dim.height === h), 'PNG 尺寸与图集记录不一致');
      frames.push(frame.slice());
      offset += size;
    }
    check(offset === data.length, '图集含未引用的数据');
    return frames;
  }

  function packAtlas(pngs, width = 468, height = 468) {
    check(Array.isArray(pngs) && pngs.length > 0 && pngs.length <= LIMIT.frames, '图集帧数无效');
    imageSize(width, height);
    const start = 8 + pngs.length * 16;
    let total = start;
    const plan = pngs.map(png => {
      const data = bytes(png, LIMIT.pngBytes);
      total += data.length;
      check(total <= LIMIT.bytes, '图集超过 32 MiB 编辑上限');
      return {data, ...pngSize(data)};
    });
    const out = new Uint8Array(total), d = view(out);
    put32(d, 0, total);
    put32(d, 4, plan.length);
    let offset = start;
    plan.forEach((item, index) => {
      const p = 8 + index * 16;
      put32(d, p, offset);
      put16(d, p + 4, index === 0 ? width : item.width);
      put16(d, p + 6, index === 0 ? height : item.height);
      put32(d, p + 12, item.data.length);
      out.set(item.data, offset);
      offset += item.data.length;
    });
    return out;
  }

  const SETTING = Uint8Array.of(79, 80, 80, 79, 95, 87, 70, 0, 0, 0, 0, 0, 0x78, 0x56, 0x34, 0x12);
  const PACKAGE_PREFIX = 'com.heytap.wearable.enginewf.';
  const CUSTOM = PACKAGE_PREFIX + 'CUSTOM_';
  const PACKAGE_BYTES = utf8.encode(PACKAGE_PREFIX);

  function identity(suffix10) {
    check(typeof suffix10 === 'string' && /^[\da-f]{10}$/i.test(suffix10), '表盘编号需要十位十六进制字符');
    const packageName = CUSTOM + suffix10.toUpperCase();
    return {packageName, id: packageId(packageName)};
  }
  function makeSetting(uuid) {
    check(typeof uuid === 'string' && /^[\da-f]{32}$/i.test(uuid), '表盘 ID 格式错误');
    const out = new Uint8Array(256), d = view(out);
    out.set(SETTING);
    out.set(utf8.encode(uuid.toLowerCase()), 16);
    put32(d, 48, 10000);
    out.set([1, 3, 0, 1], 52);
    put32(d, 184, 1);
    return out;
  }
  function makeFontDescriptor(name, index, kind, fallback = ' -:0123456789') {
    check(typeof name === 'string' && name.length <= 256 && !name.includes('\0') &&
      typeof fallback === 'string' && fallback.length <= 1024, '字体或表盘名称无效');
    check(Number.isInteger(index) && index >= 0 && index <= 0xffffffff &&
      (kind === 1 || kind === 2), '字体编号或类别无效');
    const title = utf8.encode(name), fb = utf8.encode(kind === 2 ? fallback : '');
    const out = new Uint8Array(40 + title.length + fb.length), d = view(out);
    put32(d, 0, 0x12345678);
    put32(d, 4, index);
    put32(d, 8, kind);
    put32(d, 24, title.length);
    put32(d, 28, 40);
    if (kind === 2) {
      put32(d, 32, fb.length);
      put32(d, 36, 40 + title.length);
      out.set(fb, 40 + title.length);
    }
    out.set(title, 40);
    return out;
  }

  // The script resources in S-series faces have two UTF-8 records. Their
  // directory is 56 bytes, unlike the compact 40-byte font_*.bin directory.
  function scriptStrings(title, index) {
    const label = utf8.encode(title), digits = utf8.encode('0123456789');
    const out = new Uint8Array(56 + label.length + digits.length), d = view(out);
    put32(d, 0, 0x12345678);
    put32(d, 4, index);
    put32(d, 8, 2);
    put32(d, 24, label.length);
    put32(d, 28, 56);
    put32(d, 40, digits.length);
    put32(d, 44, 56 + label.length);
    put32(d, 48, 1);
    out.set(label, 56);
    out.set(digits, 56 + label.length);
    return out;
  }

  function titleEntries(title) {
    const entries = [];
    for (const dir of ['bin/', 'bin/aod/']) {
      for (const [i, lang] of ['cn0','cn1','cn2','en'].entries()) {
        entries.push({name:dir+'font_'+lang+'.bin', data:makeFontDescriptor(title,i,2)});
      }
      for (const [i, lang] of ['cn','hk','tw','en'].entries()) {
        entries.push({name:dir+'res/string/js_font_'+lang+'.bin', data:scriptStrings(title,i)});
      }
    }
    return entries;
  }

  // Read the Chinese label without requiring third-party faces to use our
  // complete layout. Only byte-identical Timeplate descriptors qualify for
  // adding the missing four entries, never mixed translations or partial sets.
  function readTitle(blocks) {
    const b = find(blocks, 'bin/font_cn0.bin');
    if (!b || b.length < 40) return '';
    const d = view(b), len = u32(d,24), at = u32(d,28);
    if (u32(d,0) !== 0x12345678 || !len || len > 128 || at < 40 || at + len > b.length) return '';
    try {
      return decoder.decode(b.subarray(at,at+len)).replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,40);
    } catch (_) { return ''; }
  }
  function titleLayout(blocks, title) {
    if (!title) return '';
    let complete = true, legacy = true;
    for (const {name, data} of titleEntries(title)) {
      const got = find(blocks, name);
      const match = expected => got && got.length === expected.length && startsAt(got, 0, expected);
      if (!match(data)) complete = false;
      if (name.startsWith('bin/res/string/')) {
        if (got) legacy = false;
      } else if (name.startsWith('bin/aod/res/string/')) {
        if (!match(makeFontDescriptor(title, u32(view(data),4), 1))) legacy = false;
      } else if (!match(data)) return '';
    }
    return complete ? 'complete' : legacy ? 'legacy' : '';
  }

  function makePreview(input) {
    const png = bytes(input, LIMIT.pngBytes);
    pngSize(png);
    const out = new Uint8Array(12 + png.length), d = view(out);
    put16(d, 0, 288);
    put16(d, 2, 280);
    put32(d, 8, png.length);
    out.set(png, 12);
    return out;
  }
  function makeViewImg(rgba, width = 480, height = 468) {
    const pixels = bytes(rgba);
    imageSize(width, height);
    check(pixels.length === width * height * 4, 'RGBA 图像长度与宽高不匹配');
    const out = new Uint8Array(pixels.length + 16), d = view(out);
    put16(d, 0, width);
    put16(d, 2, height);
    put32(d, 4, 1);
    put32(d, 8, pixels.length + 4);
    out.set(pixels, 12);
    put32(d, 12 + pixels.length, crc32(pixels));
    return out;
  }
  function validateView(data) {
    check(data.length >= 16, '表盘视图头不完整');
    const d = view(data), w = u16(d, 0), h = u16(d, 2);
    imageSize(w, h);
    check(data.length === w * h * 4 + 16 && u32(d, 4) === 1 &&
      u32(d, 8) === data.length - 12, '表盘视图尺寸或格式无效');
    check(crc32(data, 12, data.length - 4) === u32(d, data.length - 4), '表盘视图 CRC 校验失败');
  }
  function previewFrom(blocks) {
    for (const name of ['bin/preview.bin', 'images/preview.png']) {
      const raw = find(blocks, name);
      if (!raw) continue;
      let png = raw;
      if (!startsAt(raw, 0, PNG)) {
        const d = view(raw);
        check(raw.length >= 12 && u32(d, 8) === raw.length - 12, '预览图长度无效');
        imageSize(u16(d, 0), u16(d, 2));
        png = raw.subarray(12);
      }
      pngSize(png);
      return png;
    }
    return null;
  }
  function previewPng(input) {
    return previewFrom(parse(input));
  }

  function settingId(data, offset = 0) {
    if (!data || data.length < offset + 48 || !startsAt(data, offset, SETTING)) return '';
    const s = String.fromCharCode(...data.subarray(offset + 16, offset + 48));
    return /^[\da-f]{32}$/i.test(s) ? s.toLowerCase() : '';
  }
  function firstId(data) {
    for (let i = data.indexOf(SETTING[0]); i >= 0; i = data.indexOf(SETTING[0], i + 1)) {
      const id = settingId(data, i);
      if (id) return id;
    }
    return '';
  }
  function embeddedPackage(data) {
    // Match the first on-wire ASCII name, as in OronBox's OPlus package reader.
    for (let p = data.indexOf(PACKAGE_BYTES[0]); p >= 0; p = data.indexOf(PACKAGE_BYTES[0], p + 1)) {
      if (!startsAt(data, p, PACKAGE_BYTES)) continue;
      let end = p + PACKAGE_BYTES.length;
      while (end < data.length) {
        const c = data[end];
        if (!(c === 95 || (c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122))) break;
        check(end - p < 255, '内嵌表盘包名过长');
        end++;
      }
      if (end > p + PACKAGE_BYTES.length) return decoder.decode(data.subarray(p, end));
    }
    return '';
  }

  function inspect(input) {
    const result = {id: '', packageName: '', title: '', titleLayout: '', hasScript: false, oronReady: false, issues: []};
    try {
      const data = bytes(input), blocks = parse(data);
      result.title = readTitle(blocks);
      result.titleLayout = titleLayout(blocks, result.title);
      const id = result.id = settingId(find(blocks, 'bin/setting.bin'));
      const embedded = embeddedPackage(data);
      // The legacy inferred name is only a hint. It cannot demonstrate that an
      // importer which searches the package bytes will recognize the face.
      result.packageName = embedded || (id ? CUSTOM + id.slice(0, 10).toUpperCase() : '');
      const liveScript = find(blocks, 'bin/script/main.js');
      result.hasScript = !!(liveScript && liveScript.length);
      const aod = find(blocks, 'bin/aod/setting.bin');
      if (!id) result.issues.push('缺少有效的表盘 ID');
      if (aod && (!id || settingId(aod) !== id)) result.issues.push('息屏与亮屏的表盘 ID 不一致');
      if (result.hasScript && (blocks.length !== 1 ||
          find(blocks, 'bin/style0.bin') || find(blocks, 'bin/aod/style0.bin'))) {
        result.issues.push('脚本包必须为单块且不能混入 style0.bin');
      }
      if (id && firstId(data) !== id) result.issues.push('文件中的首个表盘 ID 与亮屏 ID 不一致');
      if (id && /^com\.heytap\.wearable\.enginewf\.CUSTOM_[\da-f]{10}$/i.test(embedded) &&
          packageId(embedded) !== id && embedded !== CUSTOM + id.slice(0, 10).toUpperCase()) {
        result.issues.push('内嵌包名与表盘 ID 不匹配');
      }
      for (const path of ['bin/res/drawable/pic.bin', 'bin/aod/res/drawable/pic.bin']) {
        const atlas = find(blocks, path);
        if (atlas) parseAtlas(atlas);
      }
      previewFrom(blocks);
      const image = find(blocks, 'bin/view_img.bin');
      if (image) validateView(image);
      result.oronReady = !!(id && embedded && !result.issues.length);
    } catch (error) {
      result.issues.push(error.message || '表盘包检查失败');
    }
    return result;
  }

  root.Engine = Object.freeze({
    parse, pack, find, parseAtlas, packAtlas, makePreview, makeViewImg,
    makeFontDescriptor, titleEntries, makeSetting, previewPng, inspect, identity
  });

  // The watch face format derives its ID from an ASCII package name. This
  // private helper is for interoperability only. It is not authentication.
  function packageId(asciiName) {
    return rstr2hex(rstrMD5(asciiName));
  }

/*
 * JavaScript MD5
 * https://github.com/blueimp/JavaScript-MD5
 *
 * Copyright 2011, Sebastian Tschan
 * https://blueimp.net
 *
 * Licensed under the MIT license:
 * https://opensource.org/licenses/MIT
 *
 * Based on
 * A JavaScript implementation of the RSA Data Security, Inc. MD5 Message
 * Digest Algorithm, as defined in RFC 1321.
 * Version 2.2 Copyright (C) Paul Johnston 1999 - 2009
 * Other contributors: Greg Holt, Andrew Kepert, Ydnar, Lostinet
 * Distributed under the BSD License
 * See http://pajhome.org.uk/crypt/md5 for more info.
 */
  /**
   * Add integers, wrapping at 2^32.
   * This uses 16-bit operations internally to work around bugs in interpreters.
   *
   * @param {number} x First integer
   * @param {number} y Second integer
   * @returns {number} Sum
   */
  function safeAdd(x, y) {
    var lsw = (x & 0xffff) + (y & 0xffff)
    var msw = (x >> 16) + (y >> 16) + (lsw >> 16)
    return (msw << 16) | (lsw & 0xffff)
  }

  /**
   * Bitwise rotate a 32-bit number to the left.
   *
   * @param {number} num 32-bit number
   * @param {number} cnt Rotation count
   * @returns {number} Rotated number
   */
  function bitRotateLeft(num, cnt) {
    return (num << cnt) | (num >>> (32 - cnt))
  }

  /**
   * Basic operation the algorithm uses.
   *
   * @param {number} q q
   * @param {number} a a
   * @param {number} b b
   * @param {number} x x
   * @param {number} s s
   * @param {number} t t
   * @returns {number} Result
   */
  function md5cmn(q, a, b, x, s, t) {
    return safeAdd(bitRotateLeft(safeAdd(safeAdd(a, q), safeAdd(x, t)), s), b)
  }
  /**
   * Basic operation the algorithm uses.
   *
   * @param {number} a a
   * @param {number} b b
   * @param {number} c c
   * @param {number} d d
   * @param {number} x x
   * @param {number} s s
   * @param {number} t t
   * @returns {number} Result
   */
  function md5ff(a, b, c, d, x, s, t) {
    return md5cmn((b & c) | (~b & d), a, b, x, s, t)
  }
  /**
   * Basic operation the algorithm uses.
   *
   * @param {number} a a
   * @param {number} b b
   * @param {number} c c
   * @param {number} d d
   * @param {number} x x
   * @param {number} s s
   * @param {number} t t
   * @returns {number} Result
   */
  function md5gg(a, b, c, d, x, s, t) {
    return md5cmn((b & d) | (c & ~d), a, b, x, s, t)
  }
  /**
   * Basic operation the algorithm uses.
   *
   * @param {number} a a
   * @param {number} b b
   * @param {number} c c
   * @param {number} d d
   * @param {number} x x
   * @param {number} s s
   * @param {number} t t
   * @returns {number} Result
   */
  function md5hh(a, b, c, d, x, s, t) {
    return md5cmn(b ^ c ^ d, a, b, x, s, t)
  }
  /**
   * Basic operation the algorithm uses.
   *
   * @param {number} a a
   * @param {number} b b
   * @param {number} c c
   * @param {number} d d
   * @param {number} x x
   * @param {number} s s
   * @param {number} t t
   * @returns {number} Result
   */
  function md5ii(a, b, c, d, x, s, t) {
    return md5cmn(c ^ (b | ~d), a, b, x, s, t)
  }

  /**
   * Calculate the MD5 of an array of little-endian words, and a bit length.
   *
   * @param {Array} x Array of little-endian words
   * @param {number} len Bit length
   * @returns {Array<number>} MD5 Array
   */
  function binlMD5(x, len) {
    /* append padding */
    x[len >> 5] |= 0x80 << len % 32
    x[(((len + 64) >>> 9) << 4) + 14] = len

    var i
    var olda
    var oldb
    var oldc
    var oldd
    var a = 1732584193
    var b = -271733879
    var c = -1732584194
    var d = 271733878

    for (i = 0; i < x.length; i += 16) {
      olda = a
      oldb = b
      oldc = c
      oldd = d

      a = md5ff(a, b, c, d, x[i], 7, -680876936)
      d = md5ff(d, a, b, c, x[i + 1], 12, -389564586)
      c = md5ff(c, d, a, b, x[i + 2], 17, 606105819)
      b = md5ff(b, c, d, a, x[i + 3], 22, -1044525330)
      a = md5ff(a, b, c, d, x[i + 4], 7, -176418897)
      d = md5ff(d, a, b, c, x[i + 5], 12, 1200080426)
      c = md5ff(c, d, a, b, x[i + 6], 17, -1473231341)
      b = md5ff(b, c, d, a, x[i + 7], 22, -45705983)
      a = md5ff(a, b, c, d, x[i + 8], 7, 1770035416)
      d = md5ff(d, a, b, c, x[i + 9], 12, -1958414417)
      c = md5ff(c, d, a, b, x[i + 10], 17, -42063)
      b = md5ff(b, c, d, a, x[i + 11], 22, -1990404162)
      a = md5ff(a, b, c, d, x[i + 12], 7, 1804603682)
      d = md5ff(d, a, b, c, x[i + 13], 12, -40341101)
      c = md5ff(c, d, a, b, x[i + 14], 17, -1502002290)
      b = md5ff(b, c, d, a, x[i + 15], 22, 1236535329)

      a = md5gg(a, b, c, d, x[i + 1], 5, -165796510)
      d = md5gg(d, a, b, c, x[i + 6], 9, -1069501632)
      c = md5gg(c, d, a, b, x[i + 11], 14, 643717713)
      b = md5gg(b, c, d, a, x[i], 20, -373897302)
      a = md5gg(a, b, c, d, x[i + 5], 5, -701558691)
      d = md5gg(d, a, b, c, x[i + 10], 9, 38016083)
      c = md5gg(c, d, a, b, x[i + 15], 14, -660478335)
      b = md5gg(b, c, d, a, x[i + 4], 20, -405537848)
      a = md5gg(a, b, c, d, x[i + 9], 5, 568446438)
      d = md5gg(d, a, b, c, x[i + 14], 9, -1019803690)
      c = md5gg(c, d, a, b, x[i + 3], 14, -187363961)
      b = md5gg(b, c, d, a, x[i + 8], 20, 1163531501)
      a = md5gg(a, b, c, d, x[i + 13], 5, -1444681467)
      d = md5gg(d, a, b, c, x[i + 2], 9, -51403784)
      c = md5gg(c, d, a, b, x[i + 7], 14, 1735328473)
      b = md5gg(b, c, d, a, x[i + 12], 20, -1926607734)

      a = md5hh(a, b, c, d, x[i + 5], 4, -378558)
      d = md5hh(d, a, b, c, x[i + 8], 11, -2022574463)
      c = md5hh(c, d, a, b, x[i + 11], 16, 1839030562)
      b = md5hh(b, c, d, a, x[i + 14], 23, -35309556)
      a = md5hh(a, b, c, d, x[i + 1], 4, -1530992060)
      d = md5hh(d, a, b, c, x[i + 4], 11, 1272893353)
      c = md5hh(c, d, a, b, x[i + 7], 16, -155497632)
      b = md5hh(b, c, d, a, x[i + 10], 23, -1094730640)
      a = md5hh(a, b, c, d, x[i + 13], 4, 681279174)
      d = md5hh(d, a, b, c, x[i], 11, -358537222)
      c = md5hh(c, d, a, b, x[i + 3], 16, -722521979)
      b = md5hh(b, c, d, a, x[i + 6], 23, 76029189)
      a = md5hh(a, b, c, d, x[i + 9], 4, -640364487)
      d = md5hh(d, a, b, c, x[i + 12], 11, -421815835)
      c = md5hh(c, d, a, b, x[i + 15], 16, 530742520)
      b = md5hh(b, c, d, a, x[i + 2], 23, -995338651)

      a = md5ii(a, b, c, d, x[i], 6, -198630844)
      d = md5ii(d, a, b, c, x[i + 7], 10, 1126891415)
      c = md5ii(c, d, a, b, x[i + 14], 15, -1416354905)
      b = md5ii(b, c, d, a, x[i + 5], 21, -57434055)
      a = md5ii(a, b, c, d, x[i + 12], 6, 1700485571)
      d = md5ii(d, a, b, c, x[i + 3], 10, -1894986606)
      c = md5ii(c, d, a, b, x[i + 10], 15, -1051523)
      b = md5ii(b, c, d, a, x[i + 1], 21, -2054922799)
      a = md5ii(a, b, c, d, x[i + 8], 6, 1873313359)
      d = md5ii(d, a, b, c, x[i + 15], 10, -30611744)
      c = md5ii(c, d, a, b, x[i + 6], 15, -1560198380)
      b = md5ii(b, c, d, a, x[i + 13], 21, 1309151649)
      a = md5ii(a, b, c, d, x[i + 4], 6, -145523070)
      d = md5ii(d, a, b, c, x[i + 11], 10, -1120210379)
      c = md5ii(c, d, a, b, x[i + 2], 15, 718787259)
      b = md5ii(b, c, d, a, x[i + 9], 21, -343485551)

      a = safeAdd(a, olda)
      b = safeAdd(b, oldb)
      c = safeAdd(c, oldc)
      d = safeAdd(d, oldd)
    }
    return [a, b, c, d]
  }

  /**
   * Convert an array of little-endian words to a string
   *
   * @param {Array<number>} input MD5 Array
   * @returns {string} MD5 string
   */
  function binl2rstr(input) {
    var i
    var output = ''
    var length32 = input.length * 32
    for (i = 0; i < length32; i += 8) {
      output += String.fromCharCode((input[i >> 5] >>> i % 32) & 0xff)
    }
    return output
  }

  /**
   * Convert a raw string to an array of little-endian words
   * Characters >255 have their high-byte silently ignored.
   *
   * @param {string} input Raw input string
   * @returns {Array<number>} Array of little-endian words
   */
  function rstr2binl(input) {
    var i
    var output = []
    output[(input.length >> 2) - 1] = undefined
    for (i = 0; i < output.length; i += 1) {
      output[i] = 0
    }
    var length8 = input.length * 8
    for (i = 0; i < length8; i += 8) {
      output[i >> 5] |= (input.charCodeAt(i / 8) & 0xff) << i % 32
    }
    return output
  }

  /**
   * Calculate the MD5 of a raw string
   *
   * @param {string} s Input string
   * @returns {string} Raw MD5 string
   */
  function rstrMD5(s) {
    return binl2rstr(binlMD5(rstr2binl(s), s.length * 8))
  }
  /**
   * Convert a raw string to a hex string
   *
   * @param {string} input Raw input string
   * @returns {string} Hex encoded string
   */
  function rstr2hex(input) {
    var hexTab = '0123456789abcdef'
    var output = ''
    var x
    var i
    for (i = 0; i < input.length; i += 1) {
      x = input.charCodeAt(i)
      output += hexTab.charAt((x >>> 4) & 0x0f) + hexTab.charAt(x & 0x0f)
    }
    return output
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
