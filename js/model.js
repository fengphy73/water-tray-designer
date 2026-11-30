/** Parameters and the derived fit between shell, lid, catch box and drawer. Units: mm. */

export const DRAWER_MIN_INTERIOR = 25;

export const LIMITS = {
  H: { min: 40, max: 200, step: 1, def: 100, label: '總高度 H' },
  W: { min: 100, max: 240, step: 1, def: 160, label: '寬度 W' },
  D: { min: 100, max: 240, step: 1, def: 140, label: '深度 D' },
  wall: { min: 2, max: 5, step: 0.5, def: 3, label: '壁厚' },
  catchDepth: { min: 15, max: 40, step: 1, def: 25, label: '集水盒深度' },
  lidT: { min: 3, max: 6, step: 0.5, def: 6, label: '格柵蓋厚' },
  slotW: { min: 2, max: 6, step: 0.5, def: 3, label: '格柵槽寬' },
  ribW: { min: 2, max: 6, step: 0.5, def: 3, label: '格柵肋寬' },
  clearance: { min: 0.2, max: 1, step: 0.1, def: 0.4, label: '滑動間隙（每側）' },
  lidClearance: { min: 0.3, max: 2, step: 0.1, def: 0.8, label: '蓋子間隙（每側）' },
  bedX: { min: 80, max: 600, step: 1, def: 250, label: '列印平台寬' },
  bedY: { min: 80, max: 600, step: 1, def: 250, label: '列印平台深' },
  shellR: { min: 0, max: 8, step: 0.5, def: 5, label: '外殼圓角半徑' }
};

/** Leave this much wall at the front edge of each side wall after the outer fillet. */
export const SHELL_FILLET_MIN_REMAIN = 1;

/** Largest outer-corner radius that does not enter the cavity or leave a knife edge. */
export function maxShellR(wall) {
  const t = Number(wall);
  if (!Number.isFinite(t) || t <= 0) return 0;
  return Math.max(0, t - SHELL_FILLET_MIN_REMAIN);
}

export function effectiveShellR(wall, requested) {
  const r = Number(requested);
  const want = Number.isFinite(r) && r > 0 ? r : 0;
  return Math.min(want, maxShellR(wall));
}

/** Bottom perimeter chamfer on the grille lid. 45°, mm. */
export const LID_CHAMFER = 0.8;
/** Width of each flush transverse beam on the lid. mm. */
export const LID_BEAM_W = 8;
const LID_OVERLAP_MIN = 1.5;

/**
 * Hook and a closed inward finger pocket. The pocket opening matches the
 * hook attachment so the front wall stays a single face (watertight weld).
 * Drawer: hook reaches 20 mm forward, lip 10 mm, pocket about 16 mm deep.
 * Catch box is short, so the hook is 10 mm forward with an 8 mm lip, and
 * the pocket uses the full hook opening with a 15 mm reach if it fits.
 */
export const POCKET_WALL = 2;
export const PULL_TARGET = {
  drawer: { pullOut: 20, lipH: 10, wantW: 90, pocketDepth: 16 },
  catch: { pullOut: 10, lipH: 8, wantW: 90, pocketDepth: 15 }
};

export function defaultParams() {
  const params = {};
  for (const [key, lim] of Object.entries(LIMITS)) params[key] = lim.def;
  return params;
}

function num(value, fallback) {
  const n = typeof value === 'number' ? value : parseFloat(value);
  return Number.isFinite(n) ? n : fallback;
}

export function sanitizeParams(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const params = {};
  const clamped = [];
  for (const [key, lim] of Object.entries(LIMITS)) {
    const before = num(src[key], lim.def);
    const next = Math.min(lim.max, Math.max(lim.min, before));
    params[key] = next;
    if (src[key] !== undefined && Math.abs(before - next) > 1e-9) clamped.push(key);
  }
  return { params, clamped };
}

/**
 * Front hook plus a closed inward finger pocket.
 * The hook's first layer is fully backed by the front wall; the pocket
 * opening starts just above that, so the hook can print at 45° without
 * supports and still leave a cavity behind the lip.
 */
function pullFor(boxW, boxH, t, kind) {
  const roof = 2;
  const frame = POCKET_WALL;
  const starter = 0;
  const zLo = t + 0.6;
  const zHi = boxH - roof;
  const avail = zHi - zLo;
  if (!(avail >= 6)) return null;
  const target = PULL_TARGET[kind] || PULL_TARGET.catch;
  let pullOut = target.pullOut;
  let lipH = target.lipH;
  let pocketDepth = target.pocketDepth;
  const hookH0 = lipH + pullOut;
  const reduced = [];
  if (hookH0 > avail) {
    if (kind === 'catch') {
      lipH = Math.min(lipH, Math.max(5, avail * 0.35));
      pullOut = Math.max(4, avail - lipH);
    } else {
      const scale = avail / hookH0;
      pullOut *= scale;
      lipH *= scale;
    }
    reduced.push('hook');
  } else if (kind === 'catch' && hookH0 < avail) {
    pullOut += Math.min(avail - hookH0, Math.max(0, 20 + starter - pullOut));
  }
  const height = lipH + pullOut;
  let pz0, pz1, pzLip;
  if (kind === 'catch') {
    pz1 = zHi;
    pzLip = pz1 - lipH;
    pz0 = pzLip - pullOut;
  } else {
    pz0 = zLo + (avail - height) / 2;
    pz1 = pz0 + height;
    pzLip = pz1 - lipH;
  }
  if (pz0 < zLo - 1e-9) {
    const shift = zLo - pz0;
    pz0 += shift;
    pzLip += shift;
    pz1 += shift;
  }
  const pockZ0 = pz0 + starter;
  let pocketH = Math.max(0, pzLip - pockZ0);
  if (kind === 'drawer' && pocketH > 20) pocketH = 20;
  const pockZ1 = pockZ0 + pocketH;
  const yInnerClear = Math.max(0, pocketH - 2);
  const maxDepth = t + yInnerClear;
  if (pocketDepth > maxDepth) {
    pocketDepth = maxDepth;
    reduced.push('pocketDepth');
  }
  const hasPocket = pocketH >= 6 && pocketDepth >= t + 4;
  if (!hasPocket) pocketDepth = 0;
  const maxW = boxW - 2 * t - 2 * frame - 2;
  const pullW = Math.min(target.wantW, Math.max(16, maxW));
  const px0 = (boxW - pullW) / 2;
  const px1 = px0 + pullW;
  const pocketW = hasPocket ? Math.max(16, pullW - 2 * frame) : 0;
  const qx0 = (boxW - pocketW) / 2;
  const qx1 = qx0 + pocketW;
  const zBack = hasPocket ? pockZ1 - Math.max(0, pocketDepth - t) : pockZ1;
  return {
    kind, pullOut, lipH, pullW, px0, px1, pz0, pzLip, pz1,
    hasPocket, pocketH, pocketDepth, pocketW, qx0, qx1, pockZ0, pockZ1, zBack,
    starter, frame, reduced, target, roof
  };
}

function pocketIntrusionMl(pull, t, boxH) {
  if (!pull || !pull.hasPocket) return 0;
  const tw = POCKET_WALL;
  const depthIn = Math.max(0, pull.pocketDepth - t) + tw;
  const width = pull.pocketW + 2 * tw;
  const floorZ = Math.max(t, pull.pz0 - tw);
  const cap = Math.min(boxH, pull.pz1 + tw);
  const height = Math.max(0, cap - floorZ);
  return width * depthIn * height / 1000;
}

function slotsFor(lidW, lidD, slotW, ribW, borderX, borderFront, borderBack) {
  const y0 = borderFront;
  const y1 = lidD - borderBack;
  const x0 = borderX;
  const x1 = lidW - borderX;
  const regionW = x1 - x0;
  const regionD = y1 - y0;
  if (regionW < slotW || regionD < 8) return { n: 0, slots: [], y0, y1 };
  const pitch = slotW + ribW;
  let n = Math.floor((regionW - ribW) / pitch);
  if (n < 1 && regionW >= slotW + 2) n = 1;
  if (n < 1) return { n: 0, slots: [], y0, y1 };
  const used = n * slotW + (n + 1) * ribW;
  const slots = [];
  if (used <= regionW + 1e-6) {
    let x = x0 + (regionW - used) / 2;
    for (let i = 0; i < n; i++) {
      x += ribW;
      slots.push({ x0: x, x1: x + slotW });
      x += slotW;
    }
  } else {
    const side = (regionW - slotW) / 2;
    if (side < 1) return { n: 0, slots: [], y0, y1 };
    slots.push({ x0: x0 + side, x1: x1 - side });
  }
  return { n: slots.length, slots, y0, y1 };
}

function fitsBed(sizeX, sizeY, bedX, bedY) {
  const direct = sizeX <= bedX + 0.05 && sizeY <= bedY + 0.05;
  const turned = sizeX <= bedY + 0.05 && sizeY <= bedX + 0.05;
  return { direct, turned, ok: direct || turned };
}

export function derive(raw) {
  const { params, clamped } = sanitizeParams(raw);
  const { H, W, D, wall: t, catchDepth, lidT, slotW, ribW, clearance: c, lidClearance: lidCReq, bedX, bedY, shellR: shellRReq } = params;
  const warnings = [];
  if (clamped.length) warnings.push({ level: 'info', text: '有參數超出允許範圍，已調整到最接近的可用值。' });

  const shellRMax = maxShellR(t);
  const shellR = effectiveShellR(t, shellRReq);
  if (shellRReq > shellR + 1e-9) {
    warnings.push({
      level: 'info',
      text: `外殼圓角半徑 ${fmt(shellRReq)} mm 會切到內腔或讓前緣過薄，已改用 ${fmt(shellR)} mm（壁厚 ${fmt(t)} mm 時，上限是壁厚減 ${fmt(SHELL_FILLET_MIN_REMAIN)} mm）。`
    });
  }

  const ledgeW = Math.max(4, t, c + 2.5);
  // H = drawer interior + catch interior + lid + 4 walls (bottom, divider, catch floor, and the two clearances' walls)
  // more directly: bottom + drawer compartment + divider + catch compartment + lid
  // drawer compartment = interior + floor + 2 clearances; catch compartment = interior + floor + 2 clearances
  const nominalDrawerInterior = H - catchDepth - lidT - 4 * t - 4 * c;
  const hasDrawer = nominalDrawerInterior >= DRAWER_MIN_INTERIOR - 1e-9;
  const drawerMinH = DRAWER_MIN_INTERIOR + catchDepth + lidT + 4 * t + 4 * c;

  const compW = W - 2 * t;
  const compD = D - t;
  const boxW = compW - 2 * c;
  const boxD = compD - 2 * c;

  let catchCompH;
  let drawerCompH = 0;
  let drawerInterior = 0;
  let catchInterior = catchDepth;
  let catchBoxH = catchDepth + t;
  let catchReduced = false;
  let zDiv0 = null;
  let zDiv1 = null;
  const zFloor = t;
  const zLid = H - lidT;

  if (hasDrawer) {
    catchCompH = catchDepth + t + 2 * c;
    drawerInterior = nominalDrawerInterior;
    drawerCompH = drawerInterior + t + 2 * c;
    zDiv0 = t + drawerCompH;
    zDiv1 = zDiv0 + t;
    catchBoxH = catchCompH - 2 * c;
    catchInterior = catchBoxH - t;
  } else {
    catchCompH = H - t - lidT;
    const maxOuter = catchCompH - 2 * c;
    const requested = catchDepth + t;
    if (requested > maxOuter + 1e-6) {
      catchBoxH = maxOuter;
      catchInterior = catchBoxH - t;
      catchReduced = true;
      warnings.push({
        level: 'warn',
        text: `集水盒盛水深度 ${fmt(catchDepth)} mm 放不進這個高度的外殼，已縮為 ${fmt(catchInterior)} mm。`
      });
    }
    warnings.push({
      level: 'info',
      text: `以目前參數，抽屜內部高度只有 ${fmt(nominalDrawerInterior)} mm，低於 ${DRAWER_MIN_INTERIOR} mm，因此省略收納抽屜與下層隔間。若要保留抽屜，總高度至少要 ${fmt(Math.ceil(drawerMinH * 10) / 10)} mm。`
    });
  }

  const recessW = compW;
  const recessD = compD;
  let lidC = lidCReq;
  if (ledgeW - lidC < LID_OVERLAP_MIN) {
    lidC = Math.max(LIMITS.lidClearance.min, ledgeW - LID_OVERLAP_MIN);
    warnings.push({
      level: 'info',
      text: `蓋子間隙 ${fmt(lidCReq, 2)} mm 會讓凸緣重疊太少，已改用 ${fmt(lidC, 2)} mm。`
    });
  }
  const lidW = recessW - 2 * lidC;
  const lidD = recessD - lidC;
  const openingW = W - 2 * t - 2 * ledgeW;
  const openingD = D - t - ledgeW;
  const overlap = ledgeW - lidC;
  const lidChamfer = Math.min(LID_CHAMFER, Math.max(0, lidT - 0.8));
  const borderX = overlap + 1.2;
  const borderBack = overlap + 1.2;
  const borderFront = Math.max(3, ribW);
  const slotPlan = slotsFor(lidW, lidD, slotW, ribW, borderX, borderFront, borderBack);
  const slotSpan = slotPlan.y1 - slotPlan.y0;
  const beams = [];
  if (slotPlan.n > 0 && slotSpan >= LID_BEAM_W * 2 + 16) {
    for (const frac of [1 / 3, 2 / 3]) {
      const mid = slotPlan.y0 + frac * slotSpan;
      beams.push({ y0: mid - LID_BEAM_W / 2, y1: mid + LID_BEAM_W / 2 });
    }
  }
  slotPlan.beams = beams;
  if (slotPlan.n === 0) {
    warnings.push({
      level: 'warn',
      text: '寬度或深度不足以切開排水槽，格柵蓋會先做成實心板。請加大寬度，或縮小槽寬、肋寬與壁厚。'
    });
  }

  const catchPull = pullFor(boxW, catchBoxH, t, 'catch');
  const drawerBoxH = hasDrawer ? drawerCompH - 2 * c : 0;
  const drawerPull = hasDrawer ? pullFor(boxW, drawerBoxH, t, 'drawer') : null;
  if (catchPull && catchPull.hasPocket && (catchPull.pocketH < 20 - 1e-6 || catchPull.pocketDepth < 15 - 1e-6)) {
    const needAvail = 20 + (PULL_TARGET.catch.lipH || 8);
    const needBoxH = needAvail + catchPull.roof + t + 0.6;
    const extra = Math.max(0, needBoxH - catchBoxH);
    warnings.push({
      level: 'info',
      text: extra > 0.05
        ? `集水盒高度有限，手指口袋做成 ${fmt(catchPull.pocketW)} × ${fmt(catchPull.pocketDepth)} × ${fmt(catchPull.pocketH)} mm（寬×深×開口高），小於理想的 80–90 × 15–20 × 20 mm。若要做滿 20 mm 開口高，盛水深度大約還要再加 ${fmt(extra, 1)} mm。`
        : `集水盒手指口袋做成 ${fmt(catchPull.pocketW)} × ${fmt(catchPull.pocketDepth)} × ${fmt(catchPull.pocketH)} mm（寬×深×開口高），小於理想的 80–90 × 15–20 × 20 mm。`
    });
  }
  const catchZ = hasDrawer ? zDiv1 + c : t + c;
  const drawerZ = t + c;

  const innerW = boxW - 2 * t;
  const innerD = boxD - 2 * t;
  const catchRectMl = innerW * innerD * catchInterior / 1000;
  const catchPocketMl = pocketIntrusionMl(catchPull, t, catchBoxH);
  const drawerPocketMl = hasDrawer ? pocketIntrusionMl(drawerPull, t, drawerBoxH) : 0;
  const catchInner = {
    w: innerW, d: innerD, h: catchInterior,
    mL: catchRectMl,
    mLNet: Math.max(0, catchRectMl - catchPocketMl),
    pocketMl: catchPocketMl
  };
  const drawerInner = hasDrawer ? {
    w: innerW, d: innerD, h: drawerInterior,
    pocketMl: drawerPocketMl
  } : null;

  const hookOutside = (pull) => {
    if (!pull) return true;
    const yFront = c - pull.pullOut;
    return yFront < -0.05;
  };
  if (!hookOutside(catchPull) || (hasDrawer && !hookOutside(drawerPull))) {
    warnings.push({ level: 'warn', text: '把手前伸不足，可能縮進外殼前方開口內。' });
  }

  const footprints = {
    shell: { x: W, y: H, z: D },
    lid: { x: lidW, y: lidD, z: lidT },
    catch: { x: boxW, y: boxD + (catchPull ? catchPull.pullOut : 0), z: catchBoxH },
    drawer: hasDrawer ? { x: boxW, y: boxD + (drawerPull ? drawerPull.pullOut : 0), z: drawerBoxH } : null
  };

  const bedNotes = [];
  const noteFit = (name, fp) => {
    if (!fp) return;
    const fit = fitsBed(fp.x, fp.y, bedX, bedY);
    if (!fit.ok) bedNotes.push(`${name}佔床 ${fmt(fp.x)} × ${fmt(fp.y)} mm，超過列印平台 ${fmt(bedX)} × ${fmt(bedY)} mm`);
    else if (!fit.direct && fit.turned) bedNotes.push(`${name}佔床 ${fmt(fp.x)} × ${fmt(fp.y)} mm，需在平台上轉 90° 才放得下`);
  };
  noteFit('外殼', footprints.shell);
  noteFit('格柵蓋', footprints.lid);
  noteFit('集水盒', footprints.catch);
  noteFit('收納抽屜', footprints.drawer);
  if (bedNotes.length) warnings.push({ level: 'warn', text: `${bedNotes.join('。')}。` });

  const xLL = t + ledgeW;
  const xRR = W - t - ledgeW;
  const yBL = D - t - ledgeW;
  const yB = D - t;
  const planesOk = boxW > 2 * t + 4 && boxD > 2 * t + 4 && lidW > 12 && lidD > 12
    && openingW > 8 && openingD > 8 && zLid > zFloor + 4
    && xLL + 4 < xRR && yBL > 2 && yBL + 0.5 < yB
    && catchBoxH > t + 2 && catchInner.h > 1 && catchInner.w > 4 && catchInner.d > 4
    && (!hasDrawer || (zDiv0 > zFloor + 1 && zDiv1 + 1 < zLid && drawerBoxH > t + 2));

  if (!planesOk) {
    warnings.push({ level: 'warn', text: '參數組合讓內部空間過窄。請加大寬度、深度或高度，或減小壁厚。' });
  }

  return {
    params, warnings, hasDrawer, nominalDrawerInterior, drawerMinH, planesOk,
    W, D, H, t, c, lidC, lidT, lidChamfer, ledgeW, slotW, ribW, bedX, bedY,
    shellRReq, shellR, shellRMax,
    catchInterior, catchReduced, catchDepth,
    zFloor, zDiv0, zDiv1, zLid, catchZ, drawerZ,
    compW, compD, catchCompH, drawerCompH, drawerInterior,
    boxW, boxD, catchBoxH, drawerBoxH,
    catchPull, drawerPull,
    recessW, recessD, openingW, openingD, lidW, lidD, overlap,
    borderX, borderBack, borderFront, slotPlan,
    catchInner, drawerInner, footprints
  };
}

export function fmt(n, digits = 1) {
  if (!Number.isFinite(n)) return '—';
  const p = 10 ** digits;
  const r = Math.round((n + Number.EPSILON) * p) / p;
  if (Math.abs(r - Math.round(r)) < 1e-9) return String(Math.round(r));
  return r.toFixed(digits);
}
