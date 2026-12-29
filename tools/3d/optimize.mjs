// node opt.mjs in.glb out.glb [texSize]
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {weld,dedup,prune,meshopt,textureCompress,normals} from '@gltf-transform/functions';import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';import sharp from 'sharp';import fs from 'fs';
await MeshoptEncoder.ready;await MeshoptDecoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const d=await io.read(process.argv[2]);const sz=+process.argv[4]||0;
await d.transform(dedup(),weld(),prune({keepLeaves:true}),...(sz?[textureCompress({encoder:sharp,targetFormat:'webp',resize:[sz,sz],quality:88})]:[]),meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:14,quantizeNormal:8}));
await io.write(process.argv[3],d);console.log(process.argv[3],fs.statSync(process.argv[3]).size,d.getRoot().listNodes().map(n=>n.getName()).join(','));
