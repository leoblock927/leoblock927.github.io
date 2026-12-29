# 3D viewer

`viewer.js` is the source for `assets/3d/viewer.js`. It uses three.js (MIT).

    npm install
    npm run build                              # rebuild the viewer
    node optimize.mjs in.glb out.glb [texSize] # compress a model for the site

A page adds a model with `<figure class="m3" data-src="…glb" data-view='{…}'>`. The view options are camera angle (`view`), `fit`, `hidden`, `explode`, `rotor` and `glow`, all read in `viewer.js`. `assets/site.js` shows the still picture first and loads the viewer on click; bump `?v=` there after a rebuild.
