# Efectos de "Faltan 3 días para la PS4" (G-80): suaves, debajo de la voz de Chispa.
# Uso (desde chispa/): python3 herramientas/sonido-sorteo-3-dias.py -> salida/sonido-sorteo-3-dias.wav
import os as _os, sys as _sys
if not _os.path.isdir('assets/voz'): _sys.exit('Corre este script desde la carpeta chispa/')
import math, random, wave, struct, json, re

VOZ = json.load(open('assets/voz/chispa-sorteo-3-dias.json'))
FIN = VOZ['palabras'][-1]['t1']
SR = 44100
DUR = math.ceil((FIN + 1.4) * 10) / 10
SALIDA = 'salida/sonido-sorteo-3-dias.wav'
_os.makedirs('salida', exist_ok=True)
N = int(SR * DUR)
buf = [0.0] * N
random.seed(17)
TAU = 2 * math.pi


def add(t, samples, g=1.0):
    i0 = int(t * SR)
    for k, v in enumerate(samples):
        i = i0 + k
        if 0 <= i < N: buf[i] += v * g


def env(n, a=0.003, d=20.0):
    na = max(1, int(a * SR))
    return [min(1.0, k / na) * math.exp(-(k / SR) * d) for k in range(n)]


def sine_glide(f0, f1, dur, d=30.0, a=0.002, harm=0.0):
    n = int(dur * SR); e = env(n, a, d); out = []; ph = 0.0
    for k in range(n):
        f = f0 * (f1 / f0) ** (k / n)
        ph += TAU * f / SR
        out.append(e[k] * (math.sin(ph) + harm * math.sin(2 * ph)))
    return out


def tone(f, dur, d=12.0, a=0.002):
    return sine_glide(f, f, dur, d, a)


def lp_noise(dur, fc0, fc1, shape):
    n = int(dur * SR); y1 = y2 = 0.0; out = []
    for k in range(n):
        x = k / n
        fc = fc0 + (fc1 - fc0) * math.sin(math.pi * x) ** 1.5
        al = 1 - math.exp(-TAU * fc / SR)
        w = random.uniform(-1, 1)
        y1 += al * (w - y1); y2 += al * (y1 - y2)
        out.append(y2 * shape(x))
    return out


def whoosh(t, dur=.42, g=.5, top=2600):
    add(t, lp_noise(dur, 250, top, lambda x: math.sin(math.pi * x ** .8) ** 2), g * 2.2)


def pop(t, g=.35, f0=950, f1=430): add(t, sine_glide(f0, f1, .1, 38), g)
def ding(t, g=.32):
    add(t, sine_glide(1568, 1568, .12, 26, harm=.25), g)
    add(t + .075, sine_glide(2093, 2093, .22, 16, harm=.2), g * .9)


def coin(t, g=.26):
    add(t, tone(1976, .35, 12), g); add(t + .055, tone(2637, .5, 9), g * 1.1)
    add(t + .055, tone(5274, .25, 20), g * .25)


def tap(t, g=.4):
    add(t, lp_noise(.03, 3000, 6000, lambda x: 1 - x), g * 1.5); add(t, tone(1800, .04, 80), g * .5)


def slam(t, g=.5):
    add(t, sine_glide(150, 52, .2, 16), g); add(t, lp_noise(.07, 900, 2500, lambda x: (1 - x) ** 2), g * 1.4)


def success(t, g=.24):
    for i, f in enumerate([1046.5, 1318.5, 1568, 2093]): add(t + i * .065, sine_glide(f, f, .35, 10, harm=.15), g)


def ting(t, f, g=.22):
    for m, d, a in [(1, 3.2, 1), (2.76, 5, .45), (5.4, 8, .2)]: add(t, tone(f * m, 1.0, d), g * a)


def riser(t, dur=.7, g=.3):
    add(t, lp_noise(dur, 200, 3500, lambda x: x ** 2 * (1 - x) * 4), g * 2)
    add(t, sine_glide(300, 1200, dur, 1.5), g * .25)


norm = lambda w: re.sub(r'[^a-z0-9áéíóúñü]', '', w.lower())
def D(w, desde=0.0):
    p = next((q for q in VOZ['palabras'] if norm(q['w']) == norm(w) and q['t0'] >= desde - .001), None)
    if not p: raise RuntimeError(f'falta {w}')
    return p['t0']


T = {}
T['atencion'] = D('atención'); T['tres'] = D('tres'); T['chance'] = D('chance')
T['las'] = D('las'); T['manana'] = D('mañana'); T['como'] = D('cómo')
T['comprando'] = D('comprando'); T['cinco'] = D('cinco', T['comprando']); T['cincuenta'] = D('cincuenta')
T['cien'] = D('cien'); T['diez'] = D('diez'); T['resena'] = D('reseña'); T['aprobada'] = D('aprobada')
T['sin'] = D('sin', T['aprobada']); T['amigos'] = D('amigos'); T['invitaste'] = D('invitaste')
T['mandales'] = D('mándales'); T['whatsapp'] = D('whatsapp'); T['domingo'] = D('domingo')
T['siete'] = D('siete'); T['vivo'] = D('vivo'); T['entra'] = D('entra'); T['electro'] = D('electroshopve'); T['puede'] = D('puede')

G = 0.52

# 0. Gancho
slam(T['atencion'], .38 * G); pop(T['atencion'], .34 * G, 800, 1250)
pop(T['tres'], .28 * G, 860, 1300)
ding(T['chance'], .28 * G)

# 1. Cierre mañana viernes 18
whoosh(T['las'] - .2, .4, .4 * G)
slam(T['manana'], .3 * G)

# 2. Giro azul + teléfono
whoosh(T['como'] - .2, .45, .44 * G, 2400)
riser(T['como'], .6, .22 * G)
whoosh(T['comprando'] - .25, .4, .38 * G)
pop(T['cinco'] - .04, .3 * G, 800, 1200); coin(T['cinco'], .24 * G)
pop(T['cincuenta'] - .04, .32 * G, 900, 1350); coin(T['cincuenta'], .26 * G)
pop(T['cien'] - .04, .34 * G, 1000, 1500); coin(T['diez'], .3 * G); success(T['diez'], .22 * G)

# 3. Reseñas
whoosh(T['resena'] - .25, .38, .32 * G)
pop(T['aprobada'], .28 * G); ding(T['aprobada'], .28 * G)

# 4. Amigos + WhatsApp tap
whoosh(T['amigos'] - .25, .38, .32 * G)
pop(T['amigos'], .26 * G)
whoosh(T['invitaste'] - .2, .35, .36 * G, 2800)
pop(T['mandales'], .28 * G)
tap(T['whatsapp'], .46 * G); ding(T['whatsapp'] + .15, .26 * G)

# 5. Live Domingo 20 · 7:30 p. m.
whoosh(T['domingo'] - .25, .48, .44 * G, 2600)
pop(T['siete'] - .05, .32 * G, 880, 1340)
slam(T['vivo'], .38 * G); success(T['vivo'] + .04, .28 * G)

# 6. CTA final
whoosh(T['entra'] - .2, .42, .4 * G)
pop(T['electro'] - .04, .32 * G, 860, 1280)
ting(T['puede'] - .05, 1046.5, .24 * G); success(T['puede'], .26 * G)

pk = max(abs(v) for v in buf) or 1.0
scale = (0.5 / pk) if pk > 0.5 else 1.0
with wave.open(SALIDA, 'wb') as f:
    f.setnchannels(2); f.setsampwidth(2); f.setframerate(SR)
    f.writeframes(b''.join(struct.pack('<hh', int(max(-1, min(1, v * scale)) * 32767), int(max(-1, min(1, v * scale)) * 32767)) for v in buf))
print(SALIDA, DUR, 's, pico', round(pk, 3))
