# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy"]
# ///
"""Measure digital mesh drift between a master and the exact Web export from the same build."""
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
import sys
import json
import numpy as np
from scipy.spatial import cKDTree

read_geometry = """
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import draco from 'draco3dgltf';
import fs from 'node:fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
  'draco3d.decoder': await draco.createDecoderModule(),
});
for (const [id, file] of process.argv.slice(2).entries()) {
  const root = (await io.read(file)).getRoot(), desc = [], pos = [];
  for (const n of root.listNodes()) {
    for (const [pi, p] of (n.getMesh()?.listPrimitives() ?? []).entries()) {
      const a = p.getAttribute('POSITION').getArray();
      desc.push([n.getName(), p.getMaterial()?.getName(), pi, n.getWorldMatrix(), a.length / 3]);
      pos.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength));
    }
  }
  fs.writeFileSync(id+'.json', JSON.stringify(desc));
  fs.writeFileSync(id+'.xyz', Buffer.concat(pos));
}
"""

def positions(directory, index):
    meta = json.loads((directory / f'{index}.json').read_text())
    vertices = np.fromfile(directory / f'{index}.xyz', dtype='<f4').reshape(-1, 3)
    start = 0
    for name, material, part, world, count in meta:
        mat = np.array(world).reshape(4, 4).T
        yield (name, material, part, world), vertices[start:start + count] @ mat[:3, :3].T + mat[:3, 3]
        start += count
    assert start == len(vertices)

def compare(master, web):
    with TemporaryDirectory(prefix='huayuan-positions-') as work:
        temp = Path(work)
        (temp / 'node_modules').symlink_to(Path(__file__).resolve().parents[1] / 'node_modules', target_is_directory=True)
        (temp / 'read.mjs').write_text(read_geometry)
        run(['node', 'read.mjs', master, web], cwd=work, check=True)
        distances = []
        for (a, raw), (b, decoded) in zip(positions(temp, 0), positions(temp, 1), strict=True):
            if a != b:
                raise ValueError(f'Unmatched primitive {a[:3]} / {b[:3]}')
            distances.append(cKDTree(decoded).query(raw)[0] * 1000)
        mm = np.concatenate(distances)
        return dict(primitives=len(distances), vertices=len(mm), median_mm=float(np.median(mm)),
                    p95_mm=float(np.percentile(mm, 95)), max_mm=float(np.max(mm)))

if __name__ == '__main__':
    print(json.dumps(compare(*[Path(p).resolve() for p in sys.argv[1:]]), indent=2))
