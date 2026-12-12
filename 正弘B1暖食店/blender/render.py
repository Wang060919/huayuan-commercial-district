"""Render selected shop cameras to PNG files, leaving the scene on disk untouched."""

import bpy, os, sys, math, time
from pathlib import Path


def device():
    p = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            p.compute_device_type = kind
            p.refresh_devices()
            if any(d.type == kind for d in p.devices):
                for d in p.devices:
                    d.use = d.type == kind
                bpy.context.scene.cycles.device = "GPU"
                return kind
        except Exception as exc:
            print("Device", exc)
    bpy.context.scene.cycles.device = "CPU"
    return "CPU"


if __name__ == "__main__":
    s = bpy.context.scene
    print("Device", device(), flush=True)
    s.cycles.samples = int(os.environ.get("SPP", "64"))
    s.cycles.adaptive_threshold = 0.009
    s.render.use_persistent_data = True
    s.render.resolution_x = int(os.environ.get("WIDTH", "2560"))
    s.render.resolution_y = round(s.render.resolution_x * 9 / 16)
    if "EXP" in os.environ:
        s.view_settings.exposure = float(os.environ["EXP"])
    where = Path(os.environ.get("RENDERS", Path(__file__).resolve().parents[1] / "效果预览"))
    where.mkdir(parents=True, exist_ok=True)
    for num in os.environ.get("VIEWS", "01 02 03 04 05 06").split():
        s.camera = next(ob for ob in s.objects if ob.type == "CAMERA" and ob.name.startswith(num + " "))
        if num == "19":
            for o in s.objects:
                if o.type == "MESH" and int(o.get("part", "00")[:2]) in (2, 3, 4, 5, 6, 7, 8, 12, 13, 20):
                    o.hide_render = True
            for o in s.objects:
                if o.type == "LIGHT" and o.location.y < 0:
                    o.hide_render = True
            key = bpy.data.lights.new("剖面日光", "AREA")
            key.energy = 1360
            key.shape = "DISK"
            key.size = 7.5
            sun = bpy.data.objects.new(key.name, key)
            s.collection.objects.link(sun)
            sun.location = (4.46, 1.37, 9.71)
            background = s.world.node_tree.nodes.get("Background").inputs[1]
            strength = background.default_value
            background.default_value = 0.65
            s.render.film_transparent = True
            s.render.image_settings.color_mode = "RGBA"
        s.render.filepath = str(where / (num + ".png"))
        bpy.ops.render.render(write_still=True)
        if num == "19":
            for o in s.objects:
                if o.type in ("MESH", "LIGHT"):
                    o.hide_render = False
            bpy.data.objects.remove(sun, do_unlink=True)
            background.default_value = strength
            s.render.film_transparent = False
            s.render.image_settings.color_mode = "RGB"
        print("S03_FRAME_OK", s.camera.name, flush=True)
