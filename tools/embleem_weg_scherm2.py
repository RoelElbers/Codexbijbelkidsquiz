# Haalt het geschilderde embleem (muzieknootje) rechtsboven weg uit de
# voorgrondplaat van scherm 2. Draaien vanuit de hoofdmap van de repo:
#   python tools/embleem_weg_scherm2.py
# Zelfde stap en instellingen als de voorgrond in tools/embleem_weg.py. De
# achtergrond van scherm 2 is startschermzonderwolken.webp; die doet
# embleem_weg.py al. Eén keer draaien, op de plaat mét embleem: elke keer
# opslaan is een extra verliesvolle compressie. Een tweede keer stopt vanzelf.
import io, time
from PIL import Image, ImageDraw

CX, CY = 1585, 55          # middelpunt embleem (pixels in 1672-breed beeld)
R_VOOR = 55                # straal die doorzichtig wordt
PAD = "images/voorgrond_scherm2_transparante_lucht.webp"

def bewaar(img, pad):
    # Via een buffer en met een paar pogingen: op Windows grijpt soms een
    # ander programma (virusscanner) kort naar het bestand.
    buf = io.BytesIO(); img.save(buf, format="WEBP", quality=85)
    for poging in range(5):
        try:
            with open(pad, "wb") as f: f.write(buf.getvalue())
            return
        except OSError:
            time.sleep(1)
    raise OSError("kon " + pad + " niet opslaan")

voor = Image.open(PAD).convert("RGBA")
assert voor.size == (1672, 940), voor.size
assert voor.getpixel((CX, CY))[3] > 0, "het embleem is al weg uit " + PAD
m = Image.new("L", voor.size, 0)
ImageDraw.Draw(m).ellipse((CX-R_VOOR, CY-R_VOOR, CX+R_VOOR, CY+R_VOOR), fill=255)
voor.paste((0, 0, 0, 0), (0, 0), m)
bewaar(voor, PAD)
print("Klaar: embleem weggehaald uit " + PAD + ".")
