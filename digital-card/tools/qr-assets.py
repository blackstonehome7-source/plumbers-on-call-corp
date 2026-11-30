"""pip install qrcode pillow zxing-cpp reportlab opencv-python-headless
Run with --physical PATH to inspect the supplied physical card. No artwork edits.
"""
import argparse
import json
from pathlib import Path
import qrcode
import zxingcpp
from PIL import Image, ImageOps, ImageFilter
from reportlab.pdfgen import canvas
from reportlab.lib.units import mm

ROOT = Path(__file__).resolve().parents[1]
TARGET = "https://plumbersoncallcorp.com/card/antonio"
OUT = ROOT / "qr"
OUT.mkdir(exist_ok=True)
qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_H, border=4, box_size=40)
qr.add_data(TARGET)
qr.make(fit=True)
matrix = qr.get_matrix()
n = len(matrix)
png = OUT / "antonio-qr-high-resolution.png"
qr.make_image(fill_color="black", back_color="white").convert("RGB").save(png, dpi=(1200,1200))
# Explicit opaque white background is part of both deliverables, including quiet zone.
rects = ''.join(f'<path d="M{x} {y}h1v1h-1z"/>' for y,row in enumerate(matrix) for x,dark in enumerate(row) if dark)
(OUT / "antonio-qr.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="35mm" height="35mm" viewBox="0 0 {n} {n}"><title>Antonio Abdallah digital business card</title><path fill="white" d="M0 0h{n}v{n}H0z"/><g fill="black">{rects}</g></svg>', encoding="utf-8")
# Standalone 35 mm square vector artwork. Black is device CMYK K=100, white is opaque.
pdf = OUT / "antonio-qr-print-35mm.pdf"
size = 35 * mm
c = canvas.Canvas(str(pdf), pagesize=(size,size), pageCompression=1)
c.setTitle("Antonio Abdallah - 35 mm QR artwork")
c.setFillColorCMYK(0,0,0,0); c.rect(0,0,size,size,stroke=0,fill=1)
c.setFillColorCMYK(0,0,0,1)
modules = c.beginPath()
for y,row in enumerate(matrix):
    for x,dark in enumerate(row):
        if dark: modules.rect(x*size/n,(n-y-1)*size/n,size/n,size/n)
c.drawPath(modules,stroke=0,fill=1)
c.showPage(); c.save()

checks=[]
for pixels in [n*40, n*12, n*6, n*4, n*3]:
    im=Image.open(png).resize((pixels,pixels),Image.Resampling.NEAREST)
    found=zxingcpp.read_barcodes(im)
    assert len(found)==1 and found[0].text==TARGET
    checks.append({"pixels":pixels,"decoder":"ZXing-C++","decoded":found[0].text})
try:
    import cv2
    found=cv2.QRCodeDetector().detectAndDecode(cv2.imread(str(png)))[0]
    assert found==TARGET
    checks.append({"decoder":"OpenCV","decoded":found})
except ImportError:
    pass

parser=argparse.ArgumentParser(); parser.add_argument('--physical'); args=parser.parse_args()
physical={"source":args.physical,"attempts":[],"destinations":[]}
if args.physical:
    original=Image.open(args.physical).convert("RGB")
    # Entire image and measured QR-only region plus surrounding white padding.
    crop=original.crop((750,210,951,410))
    for region,image in [("full",original),("QR crop",crop)]:
        for invert in [False,True]:
            base=ImageOps.invert(image) if invert else image
            for scale in [1,2,4]:
                enlarged=base.resize((base.width*scale,base.height*scale),Image.Resampling.NEAREST)
                gray=ImageOps.grayscale(enlarged)
                variants=[("original",enlarged),("grayscale",gray),("contrast",ImageOps.autocontrast(gray)),("threshold",gray.point(lambda p:255 if p>128 else 0)),("sharp",gray.filter(ImageFilter.UnsharpMask()))]
                for variant,im in variants:
                    im=ImageOps.expand(im,border=40,fill="white")
                    decoded=[r.text for r in zxingcpp.read_barcodes(im)]
                    physical["attempts"].append({"region":region,"inverted":invert,"scale":scale,"variant":variant,"decoded":decoded})
                    physical["destinations"].extend(decoded)
    physical["destinations"]=sorted(set(physical["destinations"]))
    try:
        import cv2
        for region,image in [("full",original),("QR crop",crop)]:
            import numpy as np
            array=cv2.cvtColor(np.array(image),cv2.COLOR_RGB2BGR)
            for invert in [False,True]:
                result=cv2.QRCodeDetector().detectAndDecode(255-array if invert else array)
                physical["attempts"].append({"decoder":"OpenCV","region":region,"inverted":invert,"detected":result[1] is not None,"decoded":result[0]})
                if result[0]: physical["destinations"].append(result[0])
    except ImportError:
        pass

report={"target":TARGET,"version":qr.version,"error_correction":"H","quiet_zone_modules":4,"modules_including_quiet_zone":n,"png_pixels":[n*40,n*40],"print_mm":[35,35],"module_mm":35/n,"checks":checks,"supplied_physical_card":physical}
(OUT / "verification.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
print(json.dumps({k:v for k,v in report.items() if k!='supplied_physical_card'},indent=2))
print("Physical QR attempts:",len(physical['attempts']),"destinations:",physical['destinations'])
