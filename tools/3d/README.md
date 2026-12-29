# 3D viewer

`viewer.js` is the source for `assets/3d/viewer.js`. It uses three.js (MIT).

    npm install
    npm run build                              # rebuild the viewer
    node optimize.mjs in.glb out.glb [texSize] # compress a model for the site

A page adds a model with an element that has `data-src="…glb"` and `data-view='{…}'`. The view options are camera angle (`view`), `fit`, `frame`, `hidden`, `explode`, `rotor` and `glow`, all read in `viewer.js`. `assets/site.js` shows the still picture first and swaps in the live model when it comes near the screen; bump `?v=` there after a rebuild.

The front page uses `smb-card.glb`, the same board with smaller textures (`node optimize.mjs smb.glb smb-card.glb 1024`).
