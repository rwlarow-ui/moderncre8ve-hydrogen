#!/usr/bin/env python3
"""Write a STEP (AP214) assembly and an STL from a Furniture Studio box list.

Input is the JSON that `toAssemblyJson` in app/utils/furniture-build-pack.js
writes (also returned by the furniture-studio MCP tool `export_3d`):

    {"name": "...", "units": "mm",
     "boxes": [{"name": "A_top", "material": "ply",
                "x": 0, "y": 0, "z": 740.95, "w": 1066.8, "d": 431.8, "h": 19.05}, ...]}

All values in mm; X left to right, Y front to back, Z up; x/y/z is the box's
minimum corner. A box may carry "frustum": {"foot": [cx, cy, sx, sy], "top":
[...]}, the horizontal rectangles at z and z + h of a splayed, tapered leg;
it is written as a ruled loft between them, not as its bounding box. Needs CadQuery (`pip install cadquery`), so it runs on a
workstation, never on Oxygen.

Usage:
    python3 scripts/furniture-studio-export-step.py assembly.json out.step [out.stl]
"""

import json
import sys

COLORS = {
    "ply": (0.84, 0.71, 0.55),
    "solid": (0.71, 0.61, 0.47),
    "luan": (0.63, 0.45, 0.33),
    "slide": (0.55, 0.57, 0.6),
}


def rect(end, z, cq):
    """Closed horizontal rectangle wire: [centre x, centre y, size x, size y] at z."""
    cx, cy, sx, sy = (float(v) for v in end)
    corners = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    return cq.Wire.makePolygon(
        [cq.Vector(cx + u * sx / 2, cy + v * sy / 2, z) for u, v in corners], close=True
    )


def main(argv):
    if len(argv) < 3:
        print(__doc__.strip().splitlines()[-1].strip(), file=sys.stderr)
        return 2
    try:
        import cadquery as cq
        from OCP.Interface import Interface_Static
    except ImportError:
        print("CadQuery is not installed. Run: pip install cadquery", file=sys.stderr)
        return 3

    src, step_path = argv[1], argv[2]
    stl_path = argv[3] if len(argv) > 3 else None
    with open(src, encoding="utf-8") as fh:
        data = json.load(fh)
    boxes = data["boxes"] if isinstance(data, dict) else data
    if not boxes:
        print("No boxes in the input.", file=sys.stderr)
        return 4

    assembly = cq.Assembly(name=str(data.get("name", "assembly")) if isinstance(data, dict) else "assembly")
    solids = []
    names = set()
    for b in boxes:
        w, d, h = float(b["w"]), float(b["d"]), float(b["h"])
        if min(w, d, h) <= 0:
            raise ValueError(f"{b['name']}: sizes must be positive")
        if "frustum" in b:
            z = float(b["z"])
            wires = [rect(b["frustum"]["foot"], z, cq), rect(b["frustum"]["top"], z + h, cq)]
            solid = cq.Workplane("XY").add(cq.Solid.makeLoft(wires, True))
        else:
            solid = (
                cq.Workplane("XY")
                .box(w, d, h, centered=(False, False, False))
                .translate((float(b["x"]), float(b["y"]), float(b["z"])))
            )
        name = str(b["name"])
        base, n = name, 2
        while name in names:  # assembly children need unique names
            name = f"{base}_{n}"
            n += 1
        names.add(name)
        rgb = COLORS.get(b.get("material"), (0.8, 0.8, 0.8))
        assembly.add(solid, name=name, color=cq.Color(*rgb))
        solids.append(solid.val())

    Interface_Static.SetCVal_s("write.step.schema", "AP214IS")
    # Assembly.export replaced Assembly.save in CadQuery 2.5.
    write = getattr(assembly, "export", None) or assembly.save
    write(step_path, exportType="STEP")
    if stl_path:
        cq.exporters.export(cq.Compound.makeCompound(solids), stl_path, exportType="STL")

    bb = cq.Compound.makeCompound(solids).BoundingBox()
    print(
        json.dumps(
            {
                "step": step_path,
                "stl": stl_path,
                "solids": len(solids),
                "boundingBoxMm": [round(bb.xlen, 3), round(bb.ylen, 3), round(bb.zlen, 3)],
            }
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
