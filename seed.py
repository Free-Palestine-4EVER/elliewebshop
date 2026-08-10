#!/usr/bin/env python3
"""Seed Saint Fetch / Ellie store: demo catalog + drawn SVG product images + logo.

⚠️  DANGER — READ BEFORE RUNNING  ⚠️

This script writes the OLD 14-product local demo catalog into data/*.json. That
was fine when the store's real data lived in this folder. It no longer does.

Current architecture (as of the Ellie rebrand, Aug 2026):
  - The REAL client catalog (~240 products, Maryam's actual inventory) lives in
    Firestore. See firestore_store.py for the sync layer.
  - data/products.json / data/categories.json here are only a local MIRROR of
    that Firestore data, used as a cache/fallback by server.py.
  - Running this script overwrites that mirror with 14 fake drawn-SVG demo
    products (collars, mouse toys, etc.) and REAL SETTINGS FIELDS like
    storeName/cliqAlias with demo placeholders ("Saint Fetch", "SAINTFETCH").

If you run this without understanding that, it will look exactly like you just
destroyed the client's catalog — because from server.py's point of view (which
reads data/products.json as its local view), you did. The Firestore source of
truth is untouched, but nothing in this repo will show it until someone
re-syncs from Firestore.

You almost certainly do NOT want to run this. It exists only for local
development / testing against a small predictable dataset (e.g. driving
test_api.py / test_e2e.cjs against a known catalog shape) on a throwaway copy
of the data, or for bootstrapping a brand-new store that has no Firestore data
yet. If that's not your situation, stop here.

Refuses to run unless invoked with --force:
    python3 seed.py --force
"""
import json, os, sys

if "--force" not in sys.argv:
    print(__doc__)
    print("Refusing to run without --force. Re-read the warning above first.")
    sys.exit(1)

print("--force given: proceeding to overwrite data/*.json with the 14-product demo catalog.\n")

ROOT = os.path.dirname(os.path.abspath(__file__))
UP = os.path.join(ROOT, "uploads")
DATA = os.path.join(ROOT, "data")
ASSETS = os.path.join(ROOT, "public", "assets")
os.makedirs(UP, exist_ok=True)
os.makedirs(DATA, exist_ok=True)
os.makedirs(ASSETS, exist_ok=True)

# ---------------- SVG art ----------------
def svg(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">{body}</svg>'

PAW = '<ellipse cx="0" cy="3" rx="6" ry="5"/><circle cx="-7" cy="-3" r="2.4"/><circle cx="-2" cy="-6" r="2.4"/><circle cx="2.5" cy="-6" r="2.4"/><circle cx="7" cy="-3" r="2.4"/>'

def collar(color, buckle="#FFC531"):
    return svg(200, 200, f'''
<circle cx="100" cy="92" r="58" fill="none" stroke="{color}" stroke-width="22"/>
<rect x="88" y="142" width="24" height="18" rx="4" fill="#1D2921"/>
<circle cx="100" cy="172" r="11" fill="{buckle}" stroke="#1D2921" stroke-width="3"/>
<g transform="translate(100,172) scale(.55)" fill="#1D2921">{PAW}</g>''')

def food_bag(main, dark, label_animal):
    ear = ('<path d="M78 62 Q 70 44 84 50 Z" fill="%s"/><path d="M122 62 Q 130 44 116 50 Z" fill="%s"/>' % (dark, dark)) if label_animal == "dog" else \
          ('<path d="M80 60 L74 42 L90 52 Z" fill="%s"/><path d="M120 60 L126 42 L110 52 Z" fill="%s"/>' % (dark, dark))
    return svg(200, 220, f'''
<path d="M40 48 h120 v140 a16 16 0 0 1 -16 16 h-88 a16 16 0 0 1 -16 -16 Z" fill="{main}"/>
<path d="M40 48 l12 -26 h96 l12 26 Z" fill="{dark}"/>
<rect x="86" y="12" width="8" height="16" rx="4" fill="{dark}"/><rect x="106" y="12" width="8" height="16" rx="4" fill="{dark}"/>
<ellipse cx="100" cy="120" rx="44" ry="38" fill="#FFFFFF"/>
{ear}
<circle cx="100" cy="118" r="30" fill="#F4E3CE"/>
<circle cx="90" cy="112" r="4" fill="#1D2921"/><circle cx="110" cy="112" r="4" fill="#1D2921"/>
<ellipse cx="100" cy="124" rx="6" ry="4.6" fill="#1D2921"/>
<path d="M92 134 q 8 6 16 0" stroke="#1D2921" stroke-width="3" fill="none" stroke-linecap="round"/>
<rect x="62" y="164" width="76" height="18" rx="9" fill="{dark}"/>''')

MOUSE = svg(220, 160, '''
<ellipse cx="95" cy="92" rx="56" ry="38" fill="#9BB3C9"/>
<circle cx="150" cy="80" r="23" fill="#9BB3C9"/>
<circle cx="143" cy="72" r="4.6" fill="#1D2921"/>
<path d="M169 76 q 16 -4 12 8 q -12 4 -12 -8" fill="#F5842A"/>
<circle cx="152" cy="56" r="10" fill="#7d92a8"/>
<path d="M40 96 q -26 -8 -18 -32" stroke="#9BB3C9" stroke-width="9" fill="none" stroke-linecap="round"/>
<path d="M76 128 l8 16 M108 128 l-4 16" stroke="#7d92a8" stroke-width="8" stroke-linecap="round"/>''')

def hoodie(color, dark, pawfill="#FFFFFF"):
    return svg(200, 220, f'''
<path d="M60 44 L100 26 L140 44 L168 72 L150 94 L140 84 V196 H60 V84 L50 94 L32 72 Z" fill="{color}"/>
<path d="M78 26 a22 22 0 0 1 44 0 l-9 14 h-26 Z" fill="{dark}"/>
<path d="M60 120 h80" stroke="{dark}" stroke-width="5" stroke-dasharray="3 8" stroke-linecap="round"/>
<g transform="translate(100,96) scale(1.7)" fill="{pawfill}">{PAW}</g>''')

BED = svg(240, 160, '''
<ellipse cx="120" cy="104" rx="96" ry="44" fill="#C9A24B"/>
<ellipse cx="120" cy="94" rx="96" ry="44" fill="#E0BC6B"/>
<ellipse cx="120" cy="98" rx="66" ry="28" fill="#8a6f33"/>
<ellipse cx="120" cy="94" rx="66" ry="26" fill="#F4E3CE"/>
<path d="M96 88 q 10 -14 22 0 q 12 -14 22 0" stroke="#d9c1a1" stroke-width="4" fill="none" stroke-linecap="round"/>''')

LITTER = svg(220, 170, '''
<path d="M30 60 L190 60 L176 150 a12 12 0 0 1 -12 10 H56 a12 12 0 0 1 -12 -10 Z" fill="#5FA8D3"/>
<path d="M22 44 h176 v22 h-176 Z" fill="#3f88b5" rx="8"/>
<ellipse cx="110" cy="105" rx="52" ry="26" fill="#EFE6D8"/>
<circle cx="92" cy="100" r="5" fill="#d9c9ae"/><circle cx="122" cy="110" r="6" fill="#d9c9ae"/><circle cx="132" cy="96" r="4" fill="#d9c9ae"/>
<g transform="translate(108,104) scale(.9)" fill="#c3b193">%s</g>''' % PAW)

SEEDS = svg(200, 220, '''
<path d="M46 52 h108 v130 a14 14 0 0 1 -14 14 h-80 a14 14 0 0 1 -14 -14 Z" fill="#F2B33D"/>
<path d="M46 52 l10 -22 h88 l10 22 Z" fill="#d99a24"/>
<ellipse cx="100" cy="122" rx="42" ry="36" fill="#fff"/>
<circle cx="100" cy="118" r="26" fill="#7FB069"/>
<circle cx="92" cy="112" r="4" fill="#1D2921"/>
<path d="M112 116 l14 -4 -14 -4 Z" fill="#F5842A"/>
<path d="M86 132 q 14 10 28 0" stroke="#1D2921" stroke-width="3" fill="none" stroke-linecap="round"/>
<circle cx="70" cy="168" r="4" fill="#d99a24"/><circle cx="86" cy="176" r="4" fill="#d99a24"/><circle cx="104" cy="170" r="4" fill="#d99a24"/><circle cx="122" cy="176" r="4" fill="#d99a24"/><circle cx="134" cy="168" r="4" fill="#d99a24"/>''')

CHEW = svg(220, 160, '''
<rect x="30" y="66" width="160" height="26" rx="13" fill="#C98F5A" transform="rotate(-8 110 80)"/>
<rect x="30" y="96" width="160" height="26" rx="13" fill="#B37A44" transform="rotate(6 110 108)"/>
<rect x="52" y="60" width="10" height="38" rx="5" fill="#8a5a30" transform="rotate(-8 110 80)"/>
<rect x="150" y="60" width="10" height="38" rx="5" fill="#8a5a30" transform="rotate(-8 110 80)"/>''')

LEASH = svg(200, 200, '''
<circle cx="100" cy="92" r="62" fill="none" stroke="#2F5D48" stroke-width="16"/>
<circle cx="100" cy="92" r="34" fill="none" stroke="#264132" stroke-width="10"/>
<path d="M100 154 q 4 22 22 30" stroke="#2F5D48" stroke-width="14" fill="none" stroke-linecap="round"/>
<path d="M124 186 l16 6 -6 -16" fill="#8f8781" stroke="#8f8781" stroke-width="8" stroke-linejoin="round"/>''')

SHAMPOO = svg(180, 220, '''
<rect x="56" y="60" width="68" height="130" rx="16" fill="#7FB069"/>
<rect x="70" y="34" width="40" height="30" rx="6" fill="#5d8a4a"/>
<rect x="76" y="20" width="28" height="18" rx="5" fill="#4a7038"/>
<rect x="64" y="96" width="52" height="58" rx="10" fill="#fff"/>
<g transform="translate(90,124) scale(1.1)" fill="#7FB069">%s</g>
<circle cx="132" cy="52" r="7" fill="#BFE3F2"/><circle cx="144" cy="34" r="5" fill="#BFE3F2"/><circle cx="128" cy="24" r="4" fill="#BFE3F2"/>''' % PAW)

TREATS = svg(220, 180, '''
<path d="M40 60 a20 20 0 0 1 20 -20 h100 a20 20 0 0 1 20 20 v80 a20 20 0 0 1 -20 20 h-100 a20 20 0 0 1 -20 -20 Z" fill="#F5842A"/>
<path d="M40 60 h140 v22 h-140 Z" fill="#d96f1c"/>
<g fill="#FFE8CC">
<path d="M78 116 h30 v10 h-30 Z" rx="5"/><circle cx="78" cy="121" r="8"/><circle cx="108" cy="121" r="8"/>
<path d="M120 138 h26 v9 h-26 Z"/><circle cx="120" cy="142" r="7"/><circle cx="146" cy="142" r="7"/>
</g>
<circle cx="110" cy="70" r="10" fill="#FFC531"/>''')

def tee(color, dark):
    return svg(200, 200, f'''
<path d="M58 44 L100 32 L142 44 L166 66 L148 86 L140 78 V176 H60 V78 L52 86 L34 66 Z" fill="{color}"/>
<path d="M82 32 a18 14 0 0 0 36 0" fill="none" stroke="{dark}" stroke-width="7"/>
<g transform="translate(100,96) scale(1.35)" fill="{dark}"><path d="M-12 8 L0 -10 L12 8 Q 0 16 -12 8 Z"/><circle cx="-7" cy="-6" r="5"/><circle cx="7" cy="-6" r="5"/></g>
<path d="M74 132 q 26 12 52 0" stroke="{dark}" stroke-width="4" fill="none" stroke-linecap="round"/>''')

TOWER = svg(200, 240, '''
<rect x="40" y="212" width="120" height="16" rx="8" fill="#8a6f33"/>
<rect x="88" y="96" width="24" height="120" fill="#E0BC6B"/>
<path d="M88 96 h24 v120 h-24 Z" fill="none" stroke="#c9a24b" stroke-width="4" stroke-dasharray="4 8"/>
<ellipse cx="100" cy="88" rx="56" ry="20" fill="#C9A24B"/>
<ellipse cx="100" cy="82" rx="56" ry="20" fill="#E0BC6B"/>
<circle cx="100" cy="46" r="24" fill="#8f8781"/>
<path d="M82 32 L76 16 L90 24 Z" fill="#77706b"/><path d="M118 32 L124 16 L110 24 Z" fill="#77706b"/>
<circle cx="93" cy="43" r="3.4" fill="#1D2921"/><circle cx="107" cy="43" r="3.4" fill="#1D2921"/>
<path d="M96 52 q 4 3 8 0" stroke="#1D2921" stroke-width="2.4" fill="none" stroke-linecap="round"/>''')

HERO = svg(220, 200, '''
<path d="M50 60 h120 v110 a14 14 0 0 1 -14 14 h-92 a14 14 0 0 1 -14 -14 Z" fill="#2F5D48"/>
<path d="M50 60 l12 -22 h96 l12 22 Z" fill="#264132"/>
<ellipse cx="110" cy="122" rx="42" ry="34" fill="#fff"/>
<g fill="#1D2921"><ellipse cx="110" cy="130" rx="13" ry="9"/><circle cx="95" cy="114" r="6"/><circle cx="110" cy="109" r="6"/><circle cx="125" cy="114" r="6"/></g>
<rect x="86" y="34" width="10" height="26" rx="5" fill="#F5842A"/><rect x="124" y="34" width="10" height="26" rx="5" fill="#F5842A"/>''')

ART = {
    "collar-red.svg": collar("#E4572E"), "collar-blue.svg": collar("#41597E"), "collar-black.svg": collar("#2A2A2A"),
    "dogfood.svg": food_bag("#2F5D48", "#264132", "dog"),
    "catfood.svg": food_bag("#F5842A", "#d96f1c", "cat"),
    "mouse.svg": MOUSE,
    "hoodie.svg": hoodie("#E4572E", "#b83f1d"),
    "bed.svg": BED, "litter.svg": LITTER, "seeds.svg": SEEDS, "chew.svg": CHEW,
    "leash.svg": LEASH, "shampoo.svg": SHAMPOO, "treats.svg": TREATS,
    "tee.svg": tee("#41597E", "#FBF6EE"), "tower.svg": TOWER, "hero-bag.svg": HERO,
}
for name, content in ART.items():
    with open(os.path.join(UP, name), "w") as f:
        f.write(content)

# logo (store mark)
logo = svg(120, 120, f'''
<rect width="120" height="120" rx="30" fill="#DCEDDA"/>
<g transform="translate(60,64) scale(3.4)" fill="#264132">{PAW}</g>''')
with open(os.path.join(ASSETS, "logo.svg"), "w") as f:
    f.write(logo)

# ---------------- catalog ----------------
cats = [
    {"id": "c-dogs",   "name_en": "Dogs",          "name_ar": "كلاب",          "emoji": "🐶", "order": 1},
    {"id": "c-cats",   "name_en": "Cats",          "name_ar": "قطط",           "emoji": "🐱", "order": 2},
    {"id": "c-birds",  "name_en": "Birds",         "name_ar": "طيور",          "emoji": "🐦", "order": 3},
    {"id": "c-small",  "name_en": "Small pets",    "name_ar": "حيوانات صغيرة", "emoji": "🐹", "order": 4},
    {"id": "c-care",   "name_en": "Litter & care", "name_ar": "رمل وعناية",    "emoji": "🧻", "order": 5},
    {"id": "c-human",  "name_en": "For humans",    "name_ar": "للبشر",         "emoji": "🧍", "order": 6},
]

def variants_for(sku, sizes, colors=None, price=15, stock=8):
    out = []
    for s in sizes:
        for c in (colors or [None]):
            opts = {"Size": s}
            img = ""
            vsku = f"{sku}-{s}"
            if c:
                opts["Color"] = c
                vsku += "-" + c.upper()
                img = "/uploads/collar-%s.svg" % c.lower()
            out.append({"id": "v-" + vsku.lower().replace(" ", ""), "sku": vsku, "options": opts,
                        "price": price, "salePrice": None, "stock": stock, "image": img})
    return out

products = [
    {"id": "p-collar", "name_en": "The Saint Fetch Collar", "name_ar": "طوق سينت فيتش",
     "sku": "SF-COLLAR", "categoryId": "c-dogs", "brand": "Saint Fetch",
     "desc_en": "Our signature collar in soft leather and tough nylon. Gold paw-tag included, sized for everything from tiny terriers to big softies.\n\n• Soft padded inside\n• Rust-proof buckle\n• Free engraving on the paw tag",
     "desc_ar": "طوقنا المميز من الجلد الطري والنايلون المتين، مع تعليقة كف ذهبية. مقاسات لكل الأحجام.",
     "price": 15, "salePrice": None, "stock": 0, "images": ["/uploads/collar-red.svg", "/uploads/collar-blue.svg", "/uploads/collar-black.svg"],
     "status": "active", "featured": True, "badge": "Bestseller", "tags": ["collar", "walk", "signature"],
     "type": "variable",
     "attributes": [{"name": "Size", "values": ["S", "M", "L"]}, {"name": "Color", "values": ["Red", "Blue", "Black"]}],
     "variants": variants_for("SF-COLLAR", ["S", "M", "L"], ["Red", "Blue", "Black"], 15, 8)},

    {"id": "p-dogfood", "name_en": "Happy Bowl Dry Food 10kg", "name_ar": "طعام هابي بول الجاف ١٠ كغم",
     "sku": "SF-FOOD-CHK-10", "categoryId": "c-dogs", "brand": "Happy Bowl",
     "desc_en": "Chicken & rice recipe for adult dogs. No fillers, no drama — just a clean bowl every time.",
     "desc_ar": "دجاج وأرز للكلاب البالغة. بدون إضافات — صحن نظيف كل مرة.",
     "price": 24, "salePrice": 18, "stock": 32, "images": ["/uploads/dogfood.svg"],
     "status": "active", "featured": True, "badge": "", "tags": ["food", "dry food", "chicken"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-mouse", "name_en": "Chase Mouse Toy", "name_ar": "لعبة الفأر تشيس",
     "sku": "SF-TOY-MOUSE", "categoryId": "c-cats", "brand": "Saint Fetch",
     "desc_en": "Catnip-filled, machine washable, suspiciously realistic. Your cat's new arch-enemy.",
     "desc_ar": "محشية بالنعناع البري وقابلة للغسيل. عدو قطتك الجديد.",
     "price": 4, "salePrice": None, "stock": 45, "images": ["/uploads/mouse.svg"],
     "status": "active", "featured": True, "badge": "New", "tags": ["toy", "catnip"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-hoodie", "name_en": "\"Dog Parent\" Hoodie", "name_ar": "هودي \"أهل الكلب\"",
     "sku": "SF-HOOD", "categoryId": "c-human", "brand": "Saint Fetch",
     "desc_en": "For the other end of the leash. Heavy cotton, embroidered paw, matches the Saint Fetch collar colors.",
     "desc_ar": "للطرف الثاني من الرباط. قطن ثقيل وتطريز كف — بيلبق مع ألوان الأطواق.",
     "price": 18, "salePrice": None, "stock": 0, "images": ["/uploads/hoodie.svg"],
     "status": "active", "featured": True, "badge": "For humans", "tags": ["hoodie", "humans", "matching"],
     "type": "variable",
     "attributes": [{"name": "Size", "values": ["S", "M", "L", "XL", "XXL"]}],
     "variants": variants_for("SF-HOOD", ["S", "M", "L", "XL", "XXL"], None, 18, 6)},

    {"id": "p-bed", "name_en": "Cozy Cloud Pet Bed", "name_ar": "سرير كوزي كلاود",
     "sku": "SF-BED", "categoryId": "c-dogs", "brand": "Cozy Cloud",
     "desc_en": "Plush donut bed with a washable cover. Scientifically proven* to cause instant naps. (*by our own dog)",
     "desc_ar": "سرير دائري مريح بغطاء قابل للغسيل. نوم فوري مضمون.",
     "price": 28, "salePrice": None, "stock": 12, "images": ["/uploads/bed.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["bed", "sleep"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-catfood", "name_en": "Whisker Feast Cat Food 2kg", "name_ar": "طعام ويسكر فيست ٢ كغم",
     "sku": "SF-CATFOOD-2", "categoryId": "c-cats", "brand": "Whisker Feast",
     "desc_en": "Tuna & salmon mix that ends hunger strikes. Approved by the pickiest committee members.",
     "desc_ar": "تونة وسلمون تنهي إضراب القطط عن الأكل.",
     "price": 9, "salePrice": None, "stock": 26, "images": ["/uploads/catfood.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["food", "cat"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-litter", "name_en": "Crystal Cat Litter 10L", "name_ar": "رمل كريستال ١٠ لتر",
     "sku": "SF-LITTER-10", "categoryId": "c-care", "brand": "PureCrystal",
     "desc_en": "Low-dust silica crystals that lock smells away. Your living room stays a living room.",
     "desc_ar": "كريستال سيليكا قليل الغبار يحبس الروائح.",
     "price": 7, "salePrice": None, "stock": 40, "images": ["/uploads/litter.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["litter", "cat"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-seeds", "name_en": "Tweety Seed Mix 1kg", "name_ar": "خلطة بذور تويتي ١ كغم",
     "sku": "SF-SEED-1", "categoryId": "c-birds", "brand": "Tweety",
     "desc_en": "Millet, sunflower and canary seed — the concert fuel. Loud mornings guaranteed.",
     "desc_ar": "دخن ودوار شمس وبذور كناري — وقود الحفلات الصباحية.",
     "price": 3.5, "salePrice": None, "stock": 30, "images": ["/uploads/seeds.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["birds", "seeds"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-chew", "name_en": "Hamster Chew Sticks (6-pack)", "name_ar": "أعواد قضم للهامستر (٦ قطع)",
     "sku": "SF-CHEW-6", "categoryId": "c-small", "brand": "Nibbles",
     "desc_en": "Natural apple-wood sticks that keep little teeth busy and cage bars safe.",
     "desc_ar": "أعواد خشب تفاح طبيعية تشغل الأسنان الصغيرة.",
     "price": 2.5, "salePrice": None, "stock": 50, "images": ["/uploads/chew.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["hamster", "chew"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-leash", "name_en": "Walk Easy Leash 2m", "name_ar": "رباط ووك إيزي ٢ متر",
     "sku": "SF-LEASH-2", "categoryId": "c-dogs", "brand": "Saint Fetch",
     "desc_en": "Soft-grip handle, strong clip, 2 meters of freedom. Matches the signature collars.",
     "desc_ar": "مقبض مريح ومشبك قوي — مترين من الحرية.",
     "price": 8, "salePrice": None, "stock": 22, "images": ["/uploads/leash.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["leash", "walk"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-shampoo", "name_en": "Shiny Coat Shampoo 500ml", "name_ar": "شامبو شايني كوت ٥٠٠ مل",
     "sku": "SF-SHMP-500", "categoryId": "c-care", "brand": "Shiny Coat",
     "desc_en": "Oatmeal & aloe formula for sensitive skin. Smells like a spa day, works like one too.",
     "desc_ar": "شوفان وألوفيرا للبشرة الحساسة — ريحة سبا حقيقية.",
     "price": 6, "salePrice": 5, "stock": 18, "images": ["/uploads/shampoo.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["shampoo", "grooming"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-treats", "name_en": "Crunchy Chicken Treats 200g", "name_ar": "مكافآت الدجاج المقرمشة ٢٠٠ غم",
     "sku": "SF-TREAT-CHK", "categoryId": "c-dogs", "brand": "Happy Bowl",
     "desc_en": "Oven-baked, single-ingredient chicken bites. The fastest way to become the favorite human.",
     "desc_ar": "قطع دجاج مخبوزة — أسرع طريقة تصير إنسانهم المفضل.",
     "price": 4, "salePrice": None, "stock": 3, "images": ["/uploads/treats.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["treats", "training"],
     "type": "simple", "attributes": [], "variants": []},

    {"id": "p-tee", "name_en": "\"Cat Person\" Tee", "name_ar": "تيشيرت \"أهل القطط\"",
     "sku": "SF-TEE-CAT", "categoryId": "c-human", "brand": "Saint Fetch",
     "desc_en": "Soft cotton tee with an embroidered cat. Wear your allegiance proudly.",
     "desc_ar": "تيشيرت قطن ناعم بتطريز قطة — أعلنها بفخر.",
     "price": 12, "salePrice": None, "stock": 0, "images": ["/uploads/tee.svg"],
     "status": "active", "featured": False, "badge": "For humans", "tags": ["tee", "humans"],
     "type": "variable",
     "attributes": [{"name": "Size", "values": ["S", "M", "L", "XL"]}],
     "variants": variants_for("SF-TEE-CAT", ["S", "M", "L", "XL"], None, 12, 7)},

    {"id": "p-tower", "name_en": "Scratch & Perch Tower", "name_ar": "برج الخربشة والتسلق",
     "sku": "SF-TOWER", "categoryId": "c-cats", "brand": "Cozy Cloud",
     "desc_en": "Sisal scratching post with a padded lookout on top. Saves your sofa, flatters their ego.",
     "desc_ar": "عمود خربشة مع منصة مراقبة — بينقذ كنبتك وبيرضي غرورهم.",
     "price": 26, "salePrice": None, "stock": 9, "images": ["/uploads/tower.svg"],
     "status": "active", "featured": False, "badge": "", "tags": ["scratcher", "tower", "cat"],
     "type": "simple", "attributes": [], "variants": []},
]

settings = {
    "storeName": "Saint Fetch",
    "announcement": "🚚 Free delivery in Amman over 25 JD · Cash on delivery & CliQ · Same-day before 2 PM",
    "announcement_ar": "🚚 توصيل مجاني بعمّان فوق ٢٥ دينار · كاش عند التوصيل وكليك · بنفس اليوم قبل ٢ الظهر",
    "phone": "07 9000 0000",
    "whatsapp": "962790000000",
    "instagram": "https://instagram.com/saintfetch",
    "currency": "JD",
    "deliveryFee": 2,
    "freeDeliveryOver": 25,
    "payments": {"cod": True, "cliq": True, "cliqAlias": "SAINTFETCH"},
    "adminPasscode": "maryam",
    "hero": {
        "kicker": "This week only", "kicker_ar": "هالأسبوع بس",
        "title": "Stock up.\nTails up.", "title_ar": "خزّن الأكل.\nوخلّي الذيل مبسوط.",
        "sub": "Up to 30% off food & litter bundles — the boring stuff, cheaper, delivered before dinner.",
        "sub_ar": "لغاية ٣٠٪ خصم على الأكل والرمل — الأغراض المملة، أرخص، وبتوصل قبل العشا.",
        "ctaText": "Shop the deals", "ctaText_ar": "تسوّق العروض",
        "ctaLink": "/shop.html?sale=1",
        "image": "/uploads/hero-bag.svg",
        "sideCards": [
            {"title": "New kitten? Starter kit −20%", "title_ar": "قطة جديدة؟ طقم البداية −٢٠٪",
             "sub": "Litter box, food, first toys", "sub_ar": "صندوق رمل، أكل، وأول ألعاب",
             "emoji": "🐱", "bg": "#F3EBDD", "color": "#5f5744", "link": "/shop.html?cat=c-cats"},
            {"title": "Match your dog — human hoodies", "title_ar": "لبّس حالك متل كلبك",
             "sub": "The twinning line", "sub_ar": "تشكيلة التوأمة",
             "emoji": "🧍", "bg": "#E4F0E1", "color": "#3f5a4a", "link": "/shop.html?cat=c-human"},
        ],
    },
    "saleStrip": {
        "title": "Questions? We're one message away.",
        "title_ar": "عندك سؤال؟ إحنا رسالة وبس.",
        "desc": "WhatsApp us anytime — real humans, fast answers, honest advice.",
        "desc_ar": "واتساب بأي وقت — ناس حقيقيين وردّ سريع ونصيحة صادقة.",
    },
}

def write(name, obj):
    with open(os.path.join(DATA, name), "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)

write("settings.json", settings)
write("categories.json", cats)
write("products.json", products)
if not os.path.exists(os.path.join(DATA, "orders.json")):
    write("orders.json", [])

print("Seeded: %d categories, %d products, %d images, logo.svg" % (len(cats), len(products), len(ART)))
