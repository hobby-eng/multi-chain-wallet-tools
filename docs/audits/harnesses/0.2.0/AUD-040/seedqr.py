"""Produce public zero-entropy controls and a mixed-mode equivalent using libqrencode."""
import ctypes as c
import pathlib
import struct
import zlib


class QR(c.Structure):
    _fields_ = [('version', c.c_int), ('width', c.c_int), ('data', c.POINTER(c.c_ubyte))]


def chunk(name, body):
    return struct.pack('>I', len(body)) + name + body + struct.pack('>I', zlib.crc32(name + body))


lib = c.CDLL("libqrencode.so.4")
lib.QRinput_new2.restype = c.c_void_p
lib.QRinput_append.argtypes = [c.c_void_p, c.c_int, c.c_int, c.c_char_p]
lib.QRcode_encodeInput.argtypes = [c.c_void_p]
lib.QRcode_encodeInput.restype = c.POINTER(QR)
lib.QRinput_free.argtypes = [c.c_void_p]
lib.QRcode_free.argtypes = [c.POINTER(QR)]
digits = b'0' * 47 + b'3'
for name, segments in [('numeric', [(0, digits)]), ('mixed', [(0, digits[:32]), (2, digits[32:])]),
                       ('compact', [(2, bytes(16))])]:
    src = lib.QRinput_new2(0, 0)
    assert src
    for mode, data in segments:
        assert lib.QRinput_append(src, mode, len(data), data) == 0
    qr = lib.QRcode_encodeInput(src)
    width = qr.contents.width
    n = (width + 8) * 6
    rows = bytearray()
    for i in range(-4, width + 4):
        row = bytearray([0])
        for j in range(-4, width + 4):
            black = 0 <= i < width and 0 <= j < width and qr.contents.data[i * width + j] & 1
            row.extend(bytes([0 if black else 255]) * 6)
        rows.extend(row * 6)
    png = bytes.fromhex('89504e470d0a1a0a') + chunk(b'IHDR', struct.pack('>2I5B', n, n, 8, 0, 0, 0, 0))
    pathlib.Path(__file__).with_name(name + '.png').write_bytes(png + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))
    lib.QRcode_free(qr)
    lib.QRinput_free(src)
