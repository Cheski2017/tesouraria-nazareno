"""Gera os ícones do aplicativo e da aba a partir do LOGO.png, sobre fundo branco. Uso: python scripts/gerar-icones.py"""
from pathlib import Path
from PIL import Image

raiz = Path(__file__).resolve().parents[1]
logo = Image.open(raiz.parent / "LOGO.png").convert("RGBA")
logo = logo.crop(logo.getchannel("A").getbbox())
saida = raiz / "public" / "icones"

def icone(lado, ocupa):
    """Quadrado branco com o logo centralizado, ocupando `ocupa` da largura."""
    larg = round(lado * ocupa)
    alt = round(larg * logo.height / logo.width)
    fundo = Image.new("RGBA", (lado, lado), "white")
    fundo.alpha_composite(logo.resize((larg, alt), Image.LANCZOS), ((lado - larg) // 2, (lado - alt) // 2))
    return fundo.convert("RGB")

icone(192, 0.84).save(saida / "icone-192.png", optimize=True)
icone(512, 0.84).save(saida / "icone-512.png", optimize=True)
icone(180, 0.80).save(saida / "apple-touch-icon.png", optimize=True)
# O Android recorta em círculo: o logo precisa caber na área segura (80% do centro).
icone(512, 0.62).save(saida / "icone-512-recorte.png", optimize=True)
icone(48, 0.96).save(raiz / "public" / "favicon.ico", append_images=[icone(16, 1), icone(32, 0.96)], sizes=[(16, 16), (32, 32), (48, 48)])
