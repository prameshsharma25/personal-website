// Painted enamel artwork. Layout uses the physical panel aspect ratio so
// lettering keeps its proportions when a shared atlas is mapped to the mesh.
export function paintSign(
  ctx,
  { title, subtitle = '', glyph = '', color = '#d2b998', width, height }
) {
  const w = 768,
    h = (w * height) / width;
  ctx.save();
  ctx.scale(ctx.canvas.width / w, ctx.canvas.height / h);
  const surface = ctx.createLinearGradient(0, 0, 0, h);
  surface.addColorStop(0, '#263b3d');
  surface.addColorStop(0.48, '#152a2d');
  surface.addColorStop(1, '#102024');
  ctx.fillStyle = surface;
  ctx.fillRect(0, 0, w, h);
  const inset = Math.min(18, h * 0.07);
  ctx.strokeStyle = '#81918b';
  ctx.lineWidth = 2;
  ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
  ctx.fillStyle = color;
  ctx.fillRect(inset + 6, inset + 6, 5, h - inset * 2 - 12);
  // Restrained edge chips and brushed grain stay outside the lettering area.
  let seed = [...title].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = i % 2 ? '#d0d6c30b' : '#00000014';
    const y = random() < 0.5 ? random() * inset : h - random() * inset;
    ctx.fillRect(random() * w, y, 3 + random() * 24, 0.6 + random());
  }
  for (const x of [inset * 0.65, w - inset * 0.65])
    for (const y of [inset * 0.65, h - inset * 0.65]) {
      const r = Math.max(2, Math.min(4.5, h * 0.018));
      ctx.fillStyle = '#0a1518';
      ctx.beginPath();
      ctx.arc(x, y + 1, r + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a0aaa3';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3d4849';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.6, y);
      ctx.lineTo(x + r * 0.6, y);
      ctx.stroke();
    }
  function text(
    value,
    x,
    y,
    maxWidth,
    size,
    weight = 700,
    fill = '#eee9d9',
    align = 'left'
  ) {
    ctx.font = `${weight} ${size}px Arial, sans-serif`;
    while (ctx.measureText(value).width > maxWidth && size > 8)
      ctx.font = `${weight} ${--size}px Arial, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = fill;
    ctx.fillText(value, x, y);
  }
  if (width / height >= 1.6) {
    const badge = glyph ? Math.min(h * 0.68, 114) : 0;
    const x = inset + 28 + (badge ? badge + 23 : 0),
      available = w - x - inset - 23;
    if (badge) {
      ctx.fillStyle = color;
      ctx.fillRect(inset + 25, (h - badge) / 2, badge, badge);
      text(
        glyph,
        inset + 25 + badge / 2,
        h / 2,
        badge * 0.82,
        badge * 0.52,
        700,
        '#1b2d2e',
        'center'
      );
    }
    text(
      title,
      x,
      h * (subtitle ? 0.43 : 0.5),
      available,
      Math.min(74, h * 0.37)
    );
    if (subtitle)
      text(
        subtitle,
        x,
        h * 0.73,
        available,
        Math.min(29, h * 0.15),
        500,
        '#c7cec1'
      );
  } else {
    if (glyph)
      text(
        glyph,
        w / 2,
        h * 0.22,
        w * 0.78,
        Math.min(w * 0.55, h * 0.19),
        700,
        color,
        'center'
      );
    const words = title.split(' '),
      lines = [];
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > 12 && line) {
        lines.push(line);
        line = word;
      } else line = candidate;
    }
    if (line) lines.push(line);
    lines.forEach((value, i) =>
      text(
        value,
        w / 2,
        h * (0.47 + i * 0.085),
        w * 0.83,
        Math.min(100, h * 0.07),
        700,
        '#eee9d9',
        'center'
      )
    );
    if (subtitle)
      text(
        subtitle,
        w / 2,
        h * 0.83,
        w * 0.82,
        Math.min(48, h * 0.045),
        500,
        '#c7cec1',
        'center'
      );
  }
  ctx.restore();
}
