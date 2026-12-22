# Pictures

Every vegetable on the site is a 3D model described in `veg.py` and `pile.py`, rendered with Blender. No stock photos.

```bash
pip install bpy==5.3.1 pillow
python spin.py tomato 36 800 960 28 out/spin/tomato     # one full turn, played by scrolling
python pour.py 900 1100 24 out/pour <38 frame numbers>  # a crate tipping into another, with real physics
python tile.py tomato 720 900 36 out/tiles/tomato.png "#f1b8ab"
python still.py onion 720 900 36 out/tiles/onion.png "#f2c6d3"  # round crops, arranged by hand
python full.py tomato 900 1125 30 out/crops/tomato.png  # a frame filled with one crop
python stall.py 2000 1200 40 out/stall.png              # the market table
python to_webp.py                                       # writes the web sizes to ../public
```

The frame numbers for the crate are 38 even steps from 48 to 141.
