"""Place the verified QR onto the supplied 1050 × 600 physical card artwork."""

import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
import pymupdf
from reportlab.lib.colors import CMYKColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
import zxingcpp


ROOT = Path(__file__).resolve().parents[1]
TARGET = 'https://plumbersoncallcorp.com/card/antonio'
TRIM = (1050, 600)
QR_LEFT, QR_TOP, QR_SIZE = 754, 213, 198
PLATE_RGB = (250, 245, 235)
BLEED_IN = 0.125
DPI = 600


def decode(image):
    rgb = np.array(image.convert('RGB'))
    zx = [code.text for code in zxingcpp.read_barcodes(image)]
    cv = cv2.QRCodeDetector().detectAndDecode(rgb)[0]
    assert zx == [TARGET] and cv == TARGET, (zx, cv, image.size)
    return {'pixels': image.size, 'ZXing-C++': zx[0], 'OpenCV': cv}


def main(source):
    files = ROOT / 'physical-card'
    files.mkdir(exist_ok=True)
    art = Image.open(source).convert('RGB')
    assert art.size == TRIM, 'Use the exact supplied 3.5 × 2 in physical-card image.'

    qr_png = Image.open(ROOT / 'qr/antonio-qr-high-resolution.png').convert('L')
    assert qr_png.size == (1800, 1800)
    grid = np.asarray(qr_png)[20::40, 20::40] < 128
    assert grid.shape == (45, 45)
    assert not np.any(grid[:4]) and not np.any(grid[-4:])
    assert not np.any(grid[:, :4]) and not np.any(grid[:, -4:])
    plate = Image.fromarray(np.where(grid[:, :, None], (0, 0, 0), PLATE_RGB).astype('uint8'))

    trim = art.copy()
    trim.paste(plate.resize((QR_SIZE, QR_SIZE), Image.Resampling.NEAREST), (QR_LEFT, QR_TOP))
    outside = np.any(np.asarray(trim) != np.asarray(art), axis=2)
    outside[QR_TOP:QR_TOP + QR_SIZE, QR_LEFT:QR_LEFT + QR_SIZE] = False
    assert not np.any(outside)
    trim.save(files / 'antonio-card-trim.png', dpi=(300, 300))

    # Extend just the raster artwork at the edges to create the bleed. Compose the QR
    # independently at the actual output resolution, without filtering its matrix.
    bleed = round(BLEED_IN * DPI)
    enlarged = art.resize((TRIM[0] * 2, TRIM[1] * 2), Image.Resampling.LANCZOS)
    extended = np.pad(np.asarray(enlarged), ((bleed, bleed), (bleed, bleed), (0, 0)), mode='reflect')
    page = Image.fromarray(extended)
    full_png = page.copy()
    full_png.paste(plate.resize((QR_SIZE * 2, QR_SIZE * 2), Image.Resampling.NEAREST),
                   (bleed + QR_LEFT * 2, bleed + QR_TOP * 2))
    full_png.save(files / 'antonio-card-with-bleed-600dpi.png', dpi=(DPI, DPI))

    pdf = files / 'antonio-card-print-proof.pdf'
    width, height = 270, 162  # 3.75 × 2.25 inches, with trim 3.50 × 2.00 inches.
    pdf_page = canvas.Canvas(str(pdf), pagesize=(width, height), pageCompression=1)
    pdf_page.setTitle('Plumbers on Call CORP - Antonio Abdallah - Business card')
    pdf_page.setBleedBox((0, 0, width, height))
    pdf_page.setTrimBox((9, 9, width - 9, height - 9))
    pdf_page.drawImage(ImageReader(page), 0, 0, width, height)
    left = 9 + QR_LEFT * 72 / 300
    bottom = height - 9 - (QR_TOP + QR_SIZE) * 72 / 300
    side = QR_SIZE * 72 / 300
    pdf_page.setFillColorRGB(*(channel / 255 for channel in PLATE_RGB))
    pdf_page.rect(left, bottom, side, side, stroke=0, fill=1)
    pdf_page.setFillColor(CMYKColor(0, 0, 0, 1))
    shape = pdf_page.beginPath()
    module = side / len(grid)
    for row, col in np.argwhere(grid):
        shape.rect(left + col * module, bottom + (44 - row) * module, module, module)
    pdf_page.drawPath(shape, stroke=0, fill=1)
    pdf_page.showPage()
    pdf_page.save()

    with pymupdf.open(pdf) as doc:
        print_page = doc[0]
        assert tuple(print_page.trimbox) == (9, 9, 261, 153)
        assert tuple(print_page.bleedbox) == (0, 0, 270, 162)
        checks = {}
        for resolution in (600, 300, 150):
            raster = print_page.get_pixmap(dpi=resolution, clip=print_page.trimbox)
            image = Image.frombytes('RGB', (raster.width, raster.height), raster.samples)
            checks[str(resolution)] = decode(image)
            if resolution == 300:
                image.save(ROOT / 'evidence/physical-card-pdf-render.png')

    report = {
        'source_sha256': hashlib.sha256(source.read_bytes()).hexdigest(),
        'source_pixels': TRIM, 'source_effective_dpi': 300, 'trim_inches': [3.5, 2],
        'bleed_inches_each_edge': BLEED_IN, 'physical_proof_scanned': False,
        'pixels_outside_QR_plate_changed_at_original_trim': int(outside.sum()),
        'qr_plate_trim_box_px': [QR_LEFT, QR_TOP, QR_SIZE, QR_SIZE],
        'qr_plate_inches': QR_SIZE / 300, 'qr_module_mm': QR_SIZE / 300 / 45 * 25.4,
        'qr_plate_rgb': PLATE_RGB, 'qr_quiet_zone_modules': 4, 'error_correction': 'H',
        'complete_trim_png': decode(trim), 'complete_bleed_png': decode(full_png),
        'complete_pdf_at_trim_dpi': checks,
    }
    (ROOT / 'evidence/physical-card-qr-verification.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('source', type=Path)
    main(parser.parse_args().source)
