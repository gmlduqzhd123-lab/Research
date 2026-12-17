/** A location marker the tests look for: a stored photo must not keep it. */
export const gpsMarker = 'GPS-37.5665N-126.9780E';

/**
 * A JPEG with an EXIF block in front of it, as a phone camera writes one: the day it was taken
 * (DateTimeOriginal), a GPS block and a location note. Only for tests; the image itself is made elsewhere.
 */
export function withExif(jpeg: Uint8Array, day: string, littleEndian = true): Uint8Array {
  // Layout: header, IFD0 at 8, Exif IFD at 50, GPS IFD at 68, the date at 86 and the location note at 106.
  const tiff = new Uint8Array(106 + gpsMarker.length + 1);
  const view = new DataView(tiff.buffer);
  const u16 = (at: number, value: number) => view.setUint16(at, value, littleEndian);
  const u32 = (at: number, value: number) => view.setUint32(at, value, littleEndian);
  const entry = (at: number, tag: number, type: number, count: number, value: number) => {
    u16(at, tag);
    u16(at + 2, type);
    u32(at + 4, count);
    u32(at + 8, value);
  };
  tiff.set(littleEndian ? [0x49, 0x49] : [0x4d, 0x4d], 0);
  u16(2, 42);
  u32(4, 8);
  u16(8, 3);
  entry(10, 0x010e, 2, gpsMarker.length + 1, 106);
  entry(22, 0x8769, 4, 1, 50);
  entry(34, 0x8825, 4, 1, 68);
  u32(46, 0);
  u16(50, 1);
  entry(52, 0x9003, 2, 20, 86);
  u32(64, 0);
  u16(68, 1);
  entry(70, 0x0001, 2, 2, 0);
  tiff[78] = 0x4e;
  u32(82, 0);
  const stamp = `${day.replace(/-/g, ':')} 10:20:30`;
  for (let i = 0; i < stamp.length; i += 1) tiff[86 + i] = stamp.charCodeAt(i);
  for (let i = 0; i < gpsMarker.length; i += 1) tiff[106 + i] = gpsMarker.charCodeAt(i);
  const header = [0x45, 0x78, 0x69, 0x66, 0, 0];
  const length = 2 + header.length + tiff.length;
  const segment = new Uint8Array(4 + header.length + tiff.length);
  segment.set([0xff, 0xe1, length >> 8, length & 0xff, ...header], 0);
  segment.set(tiff, 4 + header.length);
  const out = new Uint8Array(jpeg.length + segment.length);
  out.set(jpeg.subarray(0, 2), 0);
  out.set(segment, 2);
  out.set(jpeg.subarray(2), 2 + segment.length);
  return out;
}
