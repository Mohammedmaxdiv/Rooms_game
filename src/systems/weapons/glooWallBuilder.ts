import * as THREE from 'three';
import { GlooWallShape } from '../../shared/types/lobby';
import { GlooSkinDef } from './weaponCatalog';

export interface BuiltGlooWall {
  group: THREE.Group;
  hitMeshes: THREE.Mesh[];
  materials: THREE.Material[];
}

interface ShapeGeoSet {
  body: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  band: THREE.BufferGeometry;
  crest?: THREE.BufferGeometry;
}

const geoCache = new Map<GlooWallShape, ShapeGeoSet>();

function getOrBuildShapeGeos(shape: GlooWallShape): ShapeGeoSet {
  const cached = geoCache.get(shape);
  if (cached) return cached;

  let set: ShapeGeoSet;
  if (shape === 'hex_bunker') {
    const body = new THREE.CylinderGeometry(2.15, 2.25, 2.28, 6, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
    body.translate(0, 1.14, -1.65);
    const trim = new THREE.TorusGeometry(2.2, 0.075, 8, 6, Math.PI * 0.68);
    trim.rotateX(Math.PI / 2);
    trim.rotateY(Math.PI * 0.16);
    trim.translate(0, 2.26, -1.65);
    const band = new THREE.BoxGeometry(3.2, 0.24, 0.22);
    band.translate(0, 1.18, 0.48);
    const crest = new THREE.BoxGeometry(1.1, 0.32, 0.34);
    crest.translate(0, 2.38, 0.42);
    set = { body, trim, band, crest };
  } else if (shape === 'bastion_wings') {
    const body = new THREE.BoxGeometry(2.4, 2.3, 0.32);
    body.translate(0, 1.15, 0.25);
    const trim = new THREE.BoxGeometry(3.6, 0.2, 0.36);
    trim.translate(0, 2.32, 0.25);
    const band = new THREE.BoxGeometry(2.55, 0.28, 0.4);
    band.translate(0, 1.05, 0.28);
    const crest = new THREE.OctahedronGeometry(0.32, 0);
    crest.scale(1.8, 0.85, 0.6);
    crest.translate(0, 2.52, 0.25);
    set = { body, trim, band, crest };
  } else if (shape === 'crystal_spire') {
    const body = new THREE.CylinderGeometry(1.85, 2.15, 2.32, 5, 1, true, -Math.PI * 0.36, Math.PI * 0.72);
    body.translate(0, 1.16, -1.55);
    const trim = new THREE.TorusGeometry(1.9, 0.065, 6, 12, Math.PI * 0.72);
    trim.rotateX(Math.PI / 2);
    trim.rotateY(Math.PI * 0.14);
    trim.translate(0, 2.28, -1.55);
    const band = new THREE.ConeGeometry(0.28, 0.92, 5);
    band.translate(0, 2.62, 0.35);
    const crest = new THREE.ConeGeometry(0.2, 0.64, 5);
    crest.rotateZ(0.28);
    crest.translate(-0.78, 2.48, 0.22);
    set = { body, trim, band, crest };
  } else if (shape === 'dragon_crest') {
    const body = new THREE.CylinderGeometry(2.05, 2.12, 2.28, 12, 1, true, -Math.PI * 0.38, Math.PI * 0.76);
    body.translate(0, 1.14, -1.62);
    const trim = new THREE.TorusGeometry(2.08, 0.09, 10, 20, Math.PI * 0.76);
    trim.rotateX(Math.PI / 2);
    trim.rotateY(Math.PI * 0.12);
    trim.translate(0, 2.26, -1.62);
    const band = new THREE.TorusGeometry(1.98, 0.07, 8, 18, Math.PI * 0.72);
    band.rotateX(Math.PI / 2);
    band.rotateY(Math.PI * 0.14);
    band.translate(0, 1.12, -1.52);
    const crest = new THREE.OctahedronGeometry(0.36, 0);
    crest.scale(1.65, 1.1, 0.55);
    crest.translate(0, 2.44, 0.44);
    set = { body, trim, band, crest };
  } else {
    // curved_tactical (classic curved Free Fire Gloo Wall)
    const body = new THREE.CylinderGeometry(2.08, 2.08, 2.26, 20, 1, true, -Math.PI * 0.34, Math.PI * 0.68);
    body.translate(0, 1.13, -1.6);
    const trim = new THREE.TorusGeometry(2.09, 0.068, 8, 24, Math.PI * 0.68);
    trim.rotateX(Math.PI / 2);
    trim.rotateY(Math.PI * 0.16);
    trim.translate(0, 2.24, -1.6);
    const band = new THREE.TorusGeometry(2.09, 0.055, 8, 24, Math.PI * 0.68);
    band.rotateX(Math.PI / 2);
    band.rotateY(Math.PI * 0.16);
    band.translate(0, 1.08, -1.6);
    set = { body, trim, band };
  }

  geoCache.set(shape, set);
  return set;
}

/**
 * Builds a stylized 3D Gloo Wall using cached geometries per silhouette (zero per-wall geo leaks).
 * Safe to call inside both MatchEngine (world scale) and WeaponPreview3D (scaled cleanly).
 */
export function buildGlooWallGroup(
  skin: GlooSkinDef,
  glooId?: string,
  forPreview = false,
): BuiltGlooWall {
  const shape: GlooWallShape = skin.shape ?? 'curved_tactical';
  const geos = getOrBuildShapeGeos(shape);
  const group = new THREE.Group();
  const hitMeshes: THREE.Mesh[] = [];

  const isObsidian = skin.id === 'gloo_obsidian';
  const isCrystal = shape === 'crystal_spire' || skin.id === 'gloo_diamond_aegis' || skin.id === 'gloo_amethyst_prism';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.primaryHex),
    emissive: new THREE.Color(skin.emissiveHex),
    emissiveIntensity: isObsidian ? 0.06 : isCrystal ? 0.34 : 0.22,
    roughness: isCrystal ? 0.14 : 0.28,
    metalness: isCrystal ? 0.55 : 0.38,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(skin.trimHex),
    emissive: new THREE.Color(skin.trimHex),
    emissiveIntensity: shape === 'dragon_crest' || shape === 'bastion_wings' ? 0.56 : 0.42,
    roughness: 0.2,
    metalness: 0.86,
  });

  const bodyMesh = new THREE.Mesh(geos.body, bodyMat);
  bodyMesh.castShadow = !forPreview;
  bodyMesh.receiveShadow = !forPreview;

  const trimMesh = new THREE.Mesh(geos.trim, trimMat);
  const bandMesh = new THREE.Mesh(geos.band, trimMat);

  group.add(bodyMesh, trimMesh, bandMesh);
  hitMeshes.push(bodyMesh, trimMesh, bandMesh);

  if (geos.crest) {
    const crestMesh = new THREE.Mesh(geos.crest, trimMat);
    group.add(crestMesh);
    hitMeshes.push(crestMesh);
  }

  // Distinct angled side wing shields for bastion_wings & twin crystal flank shards for crystal_spire
  if (shape === 'bastion_wings') {
    const leftWing = new THREE.Mesh(geos.band, bodyMat);
    leftWing.scale.set(0.32, 7.6, 0.72);
    leftWing.position.set(-1.38, 0.25, 0.42);
    leftWing.rotation.y = 0.48;
    const rightWing = leftWing.clone();
    rightWing.position.x = 1.38;
    rightWing.rotation.y = -0.48;
    group.add(leftWing, rightWing);
    hitMeshes.push(leftWing, rightWing);
  } else if (shape === 'crystal_spire' && geos.crest) {
    const rightShard = new THREE.Mesh(geos.crest, trimMat);
    rightShard.position.x = 1.56;
    rightShard.rotation.z = -0.56;
    group.add(rightShard);
    hitMeshes.push(rightShard);
  } else if (shape === 'dragon_crest') {
    const leftHorn = new THREE.Mesh(geos.crest!, trimMat);
    leftHorn.scale.set(0.42, 0.8, 0.55);
    leftHorn.position.set(-1.05, 0.12, -0.08);
    leftHorn.rotation.z = 0.45;
    const rightHorn = leftHorn.clone();
    rightHorn.position.x = 1.05;
    rightHorn.rotation.z = -0.45;
    group.add(leftHorn, rightHorn);
    hitMeshes.push(leftHorn, rightHorn);
  }

  if (glooId) {
    for (const m of hitMeshes) {
      m.userData.glooId = glooId;
    }
  }

  if (forPreview) {
    group.scale.setScalar(0.46);
    group.position.set(0, -0.5, 0);
  }

  return { group, hitMeshes, materials: [bodyMat, trimMat] };
}
