import { fitNewsHeadline } from './citywire-performance.mjs';

export const PRESENTER_RECT = Object.freeze({ x: 20, y: 42, width: 512, height: 512 });
export const PRESENTER_ATLAS = Object.freeze({ cell: 384, columns: 5, rows: 2, gutter: 4 });
const paths = new Map();
function shape(ctx, path, color) {
  if (!paths.has(path)) paths.set(path, new Path2D(path));
  ctx.fillStyle = color; ctx.fill(paths.get(path));
}
function stroke(ctx, path, color, width = 1.5) {
  if (!paths.has(path)) paths.set(path, new Path2D(path));
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(paths.get(path));
}

// Original vector portrait of Mira Vex: adult facial proportions, directional
// studio light, asymmetrical bob and tailored jacket. These paths remain editable.
export function drawPresenterPortrait(ctx, mouth = 0, closedEyes = false) {
  const ink = '#061118', shade = '#224956', mid = '#5594a2', skin = '#9bd9df', light = '#c5f0ed';
  const opening = [0, 5, 14, 16, 7][mouth], halfWidth = [24, 26, 23, 14, 24][mouth];
  const jaw = opening * .23;
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Hair behind the shoulders; the black silhouette remains clear on the lit set.
  shape(ctx, 'M102 220 Q82 159 104 87 Q116 25 176 16 Q272 -2 314 58 Q342 118 313 224 L323 288 L251 321 L122 295 Z', ink);
  shape(ctx, 'M119 128 Q97 193 121 257 L161 285 L133 188 Z', '#14303c');
  // Neck, reflected light, and a cast shadow under the jaw.
  shape(ctx, 'M184 235 L185 294 L149 320 L202 354 L270 324 L250 284 L252 232 Z', mid);
  shape(ctx, `M185 241 L238 ${269 + jaw} L250 253 L250 282 L220 313 L185 296 Z`, ink);
  shape(ctx, 'M240 280 L251 283 L269 323 L229 334 L220 313 Z', skin);
  // Shoulder seam, lapels, shirt and lapel microphone, with no neon outline.
  shape(ctx, 'M157 294 L186 300 L215 338 L250 293 L278 306 Q331 317 364 347 L393 400 L27 400 L52 348 Q86 316 157 294 Z', '#0b202c');
  shape(ctx, 'M157 294 L174 306 L156 338 L196 378 L177 400 L96 400 L117 321 Z', '#1c3b4b');
  shape(ctx, 'M250 293 L278 306 L293 332 L252 349 L236 396 L205 400 L219 339 Z', '#2f5866');
  shape(ctx, 'M186 300 L215 335 L250 293 L231 370 L211 389 Z', light);
  shape(ctx, 'M196 318 L215 335 L224 320 L222 350 L210 377 Z', '#132d39');
  stroke(ctx, 'M97 330 Q69 346 58 376 M289 336 L254 353 L238 396', '#659eaa', 1.4);
  shape(ctx, 'M279 336 L284 337 L281 354 L276 353 Z', '#d0eeea');
  shape(ctx, 'M278 339 L285 340 L284 346 L277 345 Z', ink);
  // Ear, helix and unobtrusive broadcast earpiece.
  shape(ctx, 'M296 145 Q319 129 319 154 L312 181 Q302 194 294 181 Z', mid);
  stroke(ctx, 'M302 152 Q315 142 308 169 L301 176', shade, 3);
  shape(ctx, 'M306 174 L314 173 L314 188 L306 190 Z', '#90dce0');
  // The face is a shaped jaw and cheek silhouette, rather than an oval mask.
  shape(ctx, `M140 83 Q153 45 208 42 Q270 40 294 80 Q310 108 302 151 L301 179 Q292 218 272 246 L245 ${270 + jaw} Q226 ${283 + jaw} 206 ${271 + jaw} L179 ${253 + jaw} L150 225 Q132 200 126 167 Q116 125 140 83 Z`, skin);
  shape(ctx, `M151 75 L190 61 L177 113 L193 147 L180 172 L193 190 L178 207 L188 234 L227 ${278 + jaw} L207 ${271 + jaw} L179 ${253 + jaw} L150 225 Q130 195 126 165 L128 127 Z`, shade);
  shape(ctx, 'M151 87 Q159 71 179 66 L167 121 L151 139 L135 151 L129 132 Z', ink);
  shape(ctx, 'M138 170 L165 160 L181 173 L167 194 L148 202 Z', '#70bac5');
  shape(ctx, 'M265 181 L294 171 L285 210 L259 229 L251 213 Z', mid);
  shape(ctx, 'M217 63 Q263 55 288 87 L291 113 L269 101 L231 97 Z', light);
  shape(ctx, 'M245 176 L268 185 L258 206 L239 201 Z', '#b1e6e6');
  // Nose bridge, alar plane, nostril and subtle nasolabial line.
  shape(ctx, 'M226 132 L239 134 L234 162 L248 178 L239 185 L224 182 L220 175 Z', '#6bb0bc');
  shape(ctx, 'M225 148 L222 173 L231 179 L223 184 L212 175 Z', '#234d5c');
  shape(ctx, 'M231 180 Q237 177 241 181 L237 185 L231 184 Z', ink);
  stroke(ctx, 'M247 190 Q253 198 254 207', '#518e9f', 1);
  // Brow planes remain independent of the eyelids.
  shape(ctx, 'M149 132 Q169 118 190 130 L193 136 L173 131 L151 138 Z', ink);
  shape(ctx, 'M237 126 Q260 113 283 125 L280 132 Q261 124 238 133 Z', ink);
  if (closedEyes) {
    stroke(ctx, 'M151 148 Q173 158 190 147 M239 145 Q260 155 280 143', ink, 3);
    stroke(ctx, 'M154 151 Q171 163 187 154 M242 149 Q260 161 275 150', mid, 1.2);
  } else {
    for (const [eye, irisX, irisY] of [
      ['M150 147 Q169 133 191 147 Q173 161 150 147 Z', 173, 146],
      ['M237 143 Q257 129 281 142 Q261 159 237 143 Z', 259, 142],
    ]) {
      ctx.save(); const path = new Path2D(eye); ctx.clip(path);
      ctx.fillStyle = '#d6efea'; ctx.fill(path);
      ctx.fillStyle = '#3b6d79'; ctx.beginPath(); ctx.ellipse(irisX, irisY, 7, 9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(irisX + 1, irisY, 3.5, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2fff6'; ctx.fillRect(irisX - 2, irisY - 4, 2.5, 2.5); ctx.restore();
    }
    stroke(ctx, 'M150 147 Q169 133 191 147 M237 143 Q257 129 281 142', ink, 2.5);
    stroke(ctx, 'M155 158 Q172 166 188 157 M243 154 Q259 164 278 153', '#5c9ba9', 1.3);
  }
  // Restrained age cues and cheekbone highlights, visible in a close-up.
  stroke(ctx, 'M143 149 L138 153 M288 143 L292 147 M191 107 Q210 102 229 107', '#67a9b5', 1.1);
  shape(ctx, 'M253 192 L274 186 L265 197 Z', light);
  // Lips and jaw follow the held viseme instead of a continuously flapping oval.
  const x = 230, y = 218;
  shape(ctx, `M${x - halfWidth} ${y + 2} Q218 ${y - 4} 226 ${y - 1} L231 ${y + 1} L237 ${y - 2} Q247 ${y - 2} ${x + halfWidth} ${y + 1} Q246 ${y + opening + 7} 229 ${y + opening + 8} Q215 ${y + opening + 5} ${x - halfWidth} ${y + 2} Z`, '#39717f');
  const mouthPath = `M${x - halfWidth + 2} ${y + 3} Q230 ${y + 1} ${x + halfWidth - 2} ${y + 2} Q246 ${y + opening + 3} 230 ${y + opening + 4} Q216 ${y + opening + 3} ${x - halfWidth + 2} ${y + 3} Z`;
  shape(ctx, mouthPath, ink);
  if (opening > 0) {
    ctx.save(); ctx.clip(new Path2D(mouthPath));
    ctx.fillStyle = '#d5eee7'; ctx.fillRect(x - halfWidth, y + 2, halfWidth * 2, mouth === 4 ? 6 : 3);
    if (opening > 9) { ctx.fillStyle = '#47818c'; ctx.beginPath(); ctx.ellipse(231, y + opening + 5, halfWidth * .55, 3, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }
  stroke(ctx, `M216 ${y + opening + 8} Q230 ${y + opening + 11} 244 ${y + opening + 7}`, '#afdfe1', 1.5);
  stroke(ctx, `M219 ${251 + jaw} Q233 ${255 + jaw} 245 ${248 + jaw}`, '#72b4bf', 1.2);
  // Side-swept black bob and a silver streak: an original silhouette for Mira.
  shape(ctx, 'M105 132 Q91 68 144 29 Q189 -3 244 14 Q292 17 311 62 L307 107 Q290 91 277 65 Q232 91 198 74 L171 65 Q159 109 130 142 L129 215 L111 238 Q96 189 105 132 Z', ink);
  shape(ctx, 'M133 64 Q174 16 237 28 Q192 27 160 78 L132 113 Z', '#59939f');
  shape(ctx, 'M146 55 Q185 23 220 25 Q181 37 157 75 L137 92 Z', '#a4dce0');
  stroke(ctx, 'M252 27 Q293 34 303 75 M119 143 Q109 187 118 217', '#2c5262', 2.5);
  ctx.restore();
}

export function createPresenterAtlas() {
  const { cell, columns, rows, gutter } = PRESENTER_ATLAS;
  const canvas = document.createElement('canvas'); canvas.width = cell * columns; canvas.height = cell * rows;
  const ctx = canvas.getContext('2d');
  for (let eyes = 0; eyes < rows; eyes++) for (let mouth = 0; mouth < columns; mouth++) {
    ctx.save(); ctx.translate(mouth * cell + gutter, eyes * cell + gutter);
    ctx.scale((cell - gutter * 2) / 400, (cell - gutter * 2) / 400);
    drawPresenterPortrait(ctx, mouth, eyes === 1); ctx.restore();
  }
  return canvas;
}

export function drawCitywireLayout(ctx, canvas, elapsed, story, weather = 'RAIN') {
  ctx.save(); ctx.scale(canvas.width / 1280, canvas.height / 640);
  ctx.fillStyle = '#061119'; ctx.fillRect(0, 0, 1280, 640);
  const studio = ctx.createLinearGradient(0, 0, 590, 0);
  studio.addColorStop(0, '#081923'); studio.addColorStop(.65, '#214c5d'); studio.addColorStop(1, '#102b38');
  ctx.fillStyle = studio; ctx.fillRect(0, 0, 580, 554);
  // A quiet studio window and distant city silhouettes, rather than a wire grid.
  ctx.fillStyle = '#091e2a';
  for (let i = 0; i < 11; i++) {
    const top = 212 + (i * 47 % 128);
    ctx.fillRect(i * 58 - 15, top, 40, 554 - top);
    ctx.fillStyle = '#24414d'; ctx.fillRect(i * 58, top + 20, 2, 34); ctx.fillStyle = '#091e2a';
  }
  ctx.fillStyle = '#73bdc9'; ctx.fillRect(570, 94, 2, 411);
  ctx.fillStyle = '#061119'; ctx.fillRect(0, 0, 1280, 65);
  ctx.fillStyle = '#a6e5e7'; ctx.font = '800 29px Rajdhani, sans-serif'; ctx.fillText('CITYWIRE', 30, 43);
  ctx.fillStyle = '#89a6b2'; ctx.font = '500 17px Rajdhani, sans-serif'; ctx.fillText('NIGHT DESK', 183, 42);
  ctx.textAlign = 'right'; ctx.fillText('NEON MILE / 02', 1248, 42); ctx.textAlign = 'left';
  const accent = story.live ? '#e15e50' : '#87d6d9';
  ctx.fillStyle = accent; ctx.fillRect(620, 104, story.live ? 192 : 181, 29);
  ctx.fillStyle = '#061119'; ctx.font = '800 18px Rajdhani, sans-serif'; ctx.fillText(story.live ? 'BREAKING REPORT' : 'PUBLIC SERVICE', 631, 125);
  ctx.fillStyle = '#8cb2bd'; ctx.font = '600 21px Rajdhani, sans-serif'; ctx.fillText(String(story.district).toUpperCase(), 620, 173, 610);
  ctx.fillStyle = '#e0f2ef'; ctx.font = '700 52px Rajdhani, sans-serif';
  const lines = fitNewsHeadline(story.headline, text => ctx.measureText(text).width, 600, 4);
  lines.forEach((line, i) => ctx.fillText(line, 617, 238 + i * 56));
  ctx.fillStyle = '#487383'; ctx.fillRect(620, 465, 600, 1);
  ctx.fillStyle = '#a2c4cb'; ctx.font = '600 19px Rajdhani, sans-serif';
  ctx.fillText(`${story.category}  /  ${story.state || (story.live ? 'REPORTED' : 'CITY BULLETIN')}`, 620, 498, 600);
  ctx.fillStyle = '#7193a1'; ctx.font = '500 16px Rajdhani, sans-serif'; ctx.fillText(`WEATHER  ${weather}    /    CITY LOOP  RUNNING`, 620, 529);
  // The portrait sits above this strip in its own cached texture.
  ctx.fillStyle = '#a5e1e1'; ctx.fillRect(0, 554, 1280, 42);
  ctx.fillStyle = '#09202c'; ctx.font = '800 23px Rajdhani, sans-serif'; ctx.fillText('MIRA VEX', 31, 584);
  ctx.font = '600 17px Rajdhani, sans-serif'; ctx.fillText('NIGHT ANCHOR', 158, 583);
  ctx.textAlign = 'right'; ctx.fillText(story.live ? 'LIVE / CITY RESPONSE' : 'CITYWIRE / PUBLIC NETWORK', 1248, 583); ctx.textAlign = 'left';
  ctx.fillStyle = '#051017'; ctx.fillRect(0, 596, 1280, 44);
  ctx.fillStyle = accent; ctx.fillRect(0, 596, 151, 44);
  ctx.fillStyle = '#051017'; ctx.font = '800 18px Rajdhani, sans-serif'; ctx.fillText(story.live ? 'LIVE UPDATE' : 'CITY BRIEF', 21, 624);
  ctx.fillStyle = '#c1d8dc'; ctx.font = '600 19px Rajdhani, sans-serif';
  const ticker = `${story.district}  /  ${story.headline}  /  ${story.category}     •     `;
  const span = Math.max(1, ctx.measureText(ticker).width), offset = elapsed * 38 % span;
  ctx.save(); ctx.beginPath(); ctx.rect(172, 596, 1080, 44); ctx.clip();
  for (let x = 172 - offset; x < 1280; x += span) ctx.fillText(ticker, x, 624);
  ctx.restore();
  // Stable, restrained LED texture; no screen-wide glitch flashes.
  ctx.fillStyle = 'rgba(0,0,0,.035)'; for (let y = 3; y < 640; y += 4) ctx.fillRect(0, y, 1280, 1);
  ctx.restore();
}
