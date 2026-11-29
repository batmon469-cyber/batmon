# Aligera el GLB sin pérdida visible: normales y pesos en 8 bits y fuera las pistas de animación que no se mueven.
import json, struct, os
AQUI = os.path.dirname(os.path.abspath(__file__))
ENTRADA = os.path.join(AQUI, 'murcielago-v2.glb')
SALIDA = os.path.join(AQUI, '..', 'public', 'bat', 'murcielago.glb')
FMT = {5120: 'b', 5121: 'B', 5122: 'h', 5123: 'H', 5125: 'I', 5126: 'f'}
NUM = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

d = open(ENTRADA, 'rb').read()
n = struct.unpack('<I', d[12:16])[0]
g = json.loads(d[20:20 + n]); binario = d[28 + n:]

def leer(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    k, f = NUM[a['type']], FMT[a['componentType']]
    paso = v.get('byteStride') or k * struct.calcsize(f)
    base = v.get('byteOffset', 0) + a.get('byteOffset', 0)
    return [struct.unpack_from('<' + f * k, binario, base + j * paso) for j in range(a['count'])]

datos = {i: leer(i) for i in range(len(g['accessors']))}

# pistas constantes e iguales al valor en reposo
quitadas = 0
for anim in g['animations']:
    canales = []
    for c in anim['channels']:
        s = anim['samplers'][c['sampler']]; vals = datos[s['output']]
        nodo = g['nodes'][c['target']['node']]; ruta = c['target']['path']
        reposo = nodo.get(ruta, {'translation': [0, 0, 0], 'rotation': [0, 0, 0, 1], 'scale': [1, 1, 1]}[ruta])
        if all(abs(x - y) < 1e-4 for fila in vals for x, y in zip(fila, reposo)): quitadas += 1
        else: canales.append(c)
    usados = sorted({c['sampler'] for c in canales})
    for c in canales: c['sampler'] = usados.index(c['sampler'])
    anim['samplers'] = [anim['samplers'][i] for i in usados]; anim['channels'] = canales

prim = g['meshes'][0]['primitives'][0]
for atributo, tipo in (('NORMAL', 5120), ('WEIGHTS_0', 5121)):
    i = prim['attributes'][atributo]; a = g['accessors'][i]
    if atributo == 'NORMAL':
        datos[i] = [tuple(max(-127, min(127, round(x * 127))) for x in f) for f in datos[i]]
    else:
        filas = []
        for f in datos[i]:
            q = [round(x * 255) for x in f]; q[q.index(max(q))] += 255 - sum(q); filas.append(tuple(q))
        datos[i] = filas
    a['componentType'] = tipo; a['normalized'] = True; a.pop('min', None); a.pop('max', None)

usados = set()
for m in g['meshes']:
    for p in m['primitives']: usados.update(p['attributes'].values()); usados.add(p['indices'])
for s in g.get('skins', []): usados.add(s['inverseBindMatrices'])
for anim in g['animations']:
    for s in anim['samplers']: usados.update((s['input'], s['output']))
orden = sorted(usados); nuevo = {v: k for k, v in enumerate(orden)}

salida, vistas, accesores, repetidos = bytearray(), [], [], {}
for i in orden:
    a = dict(g['accessors'][i]); k, f = NUM[a['type']], FMT[a['componentType']]
    tam = k * struct.calcsize(f); paso = (tam + 3) // 4 * 4
    es_vertice = i in prim['attributes'].values()
    bruto = b''.join(struct.pack('<' + f * k, *fila) + (b'\0' * (paso - tam) if es_vertice else b'') for fila in datos[i])
    clave = (bruto, es_vertice)
    if clave not in repetidos:
        while len(salida) % 4: salida.append(0)
        vista = {'buffer': 0, 'byteOffset': len(salida), 'byteLength': len(bruto)}
        if es_vertice: vista['byteStride'] = paso; vista['target'] = 34962
        elif i == prim['indices']: vista['target'] = 34963
        salida += bruto; repetidos[clave] = len(vistas); vistas.append(vista)
    a['bufferView'] = repetidos[clave]; a.pop('byteOffset', None); accesores.append(a)

for m in g['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: nuevo[v] for k, v in p['attributes'].items()}; p['indices'] = nuevo[p['indices']]
for s in g.get('skins', []): s['inverseBindMatrices'] = nuevo[s['inverseBindMatrices']]
for anim in g['animations']:
    for s in anim['samplers']: s['input'], s['output'] = nuevo[s['input']], nuevo[s['output']]
g['accessors'], g['bufferViews'], g['buffers'] = accesores, vistas, [{'byteLength': len(salida)}]
g['extensionsUsed'] = sorted(set(g.get('extensionsUsed', []) + ['KHR_mesh_quantization']))
g['extensionsRequired'] = sorted(set(g.get('extensionsRequired', []) + ['KHR_mesh_quantization']))
j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); salida += b'\0' * (-len(salida) % 4)
with open(SALIDA, 'wb') as o:
    o.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(salida)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(salida), 0x004E4942) + bytes(salida))
print('pistas quitadas', quitadas, '·', len(d) // 1024, 'KB ->', os.path.getsize(SALIDA) // 1024, 'KB')
