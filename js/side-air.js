/**
 * Slow smoke and small sparks in the empty space on both sides of the page, below
 * the first screen. At the top it rises into the code walls while they fade out
 * (js/code-hero.js), so there is no line between them. The colours are the --air- values of each theme in
 * css/variables.css. It moves by itself and does not react to the mouse.
 * Phones have no empty sides: there it is fainter and drifts behind the whole page.
 */
document.addEventListener("DOMContentLoaded", function () {
  const main = document.getElementById("home");
  const hero = document.getElementById("hero");
  const column = document.querySelector("#about .container");
  if (!main || !hero || !column) return;

  const GAP = 26;     // calm space between the smoke and the words, in pixels
  const NARROW = 70;  // with sides smaller than this it goes behind the page (phones, small windows)
  const FAINT = 0.5;  // its strength there, so the words stay easy to read
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const VERTEX = `#version 300 es
in vec2 spot;
void main() { gl_Position = vec4(spot, 0.0, 1.0); }`;

  const FRAGMENT = `#version 300 es
precision highp float;
precision highp int; // phones use 16 bits without this, and then there is no smoke
uniform vec2 size;
uniform float scale, time, scroll, side, strength, start, melt;
uniform vec3 smoke, spark;
out vec4 colour;

float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334677u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334677u;
  n ^= n >> 15; n *= 2246822519u; n ^= n >> 13;
  return float(n >> 8) / 16777215.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 5; i++) { sum += part * noise(p); p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.03 + 7.1; part *= 0.5; }
  return sum;
}
// Small lights that rise slowly and fade in and out, one in about half of the squares of a grid.
float sparks(vec2 p, float cell, float speed, float radius) {
  p.y += time * speed;
  vec2 square = floor(p / cell);
  float sum = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 at = square + vec2(x, y);
    float h = hash(at + 3.0);
    if (h < 0.45) continue;
    vec2 middle = (at + 0.5 + 0.4 * vec2(sin(time * 0.5 + h * 40.0), cos(time * 0.4 + h * 70.0))) * cell;
    float away = distance(p, middle), big = radius * (0.5 + h);
    sum += (smoothstep(big, big * 0.3, away) + 0.28 * exp(-away * away / (big * big * 14.0))) * (0.45 + 0.55 * sin(time * (1.0 + h * 2.0) + h * 50.0));
  }
  return clamp(sum, 0.0, 1.0);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  float edge = min(p.x, size.x - p.x);
  float fade = smoothstep(1.0, 0.2, edge / side);       // gone before the words begin
  float below = p.y - start;                            // distance to the end of the first screen
  p.y += scroll * 0.5;                                  // half as fast as the page, so it feels further away

  vec2 at = p / 330.0 + vec2(0.0, time * 0.05);
  vec2 bend = vec2(cloud(at * 1.2 + time * 0.02), cloud(at * 1.2 + 5.2));
  float thick = cloud(at * 1.3 + 3.0 * bend);
  float fold = cloud(at * 1.7 + 4.6 * bend.yx + 2.7);
  float crease = smoothstep(0.0, 0.09, abs(fold - 0.47));  // thin dark folds, as in marble
  float cover = mix(0.12, 1.0, smoothstep(0.34, 0.74, thick)) * mix(0.30, 1.0, smoothstep(0.30, 0.66, fold)) * mix(0.55, 1.0, crease);
  vec3 tint = min(smoke * mix(0.78, 1.10, smoothstep(0.35, 0.70, fold)), 1.0);

  // Tongues of smoke reach up into the code instead of starting on a straight line.
  fade *= smoothstep(-melt, melt * 0.05 + 1.0, below + (thick - 0.42) * melt * 1.4) * smoothstep(-melt * 1.15 - 1.0, -melt * 0.6, below);

  float lights = clamp(sparks(p, 74.0, 20.0, 1.9) + 0.7 * sparks(p + 400.0, 118.0, 32.0, 2.6), 0.0, 1.0) * fade;
  cover = clamp(cover * strength * fade, 0.0, 1.0);
  colour = vec4(tint * cover, cover) * (1.0 - lights) + vec4(spark, 1.0) * lights;
}`;

  const layer = document.createElement("div");
  const canvas = document.createElement("canvas");
  layer.className = "side-air";
  layer.setAttribute("aria-hidden", "true");
  layer.append(canvas);

  let gl = null, place = {}, scale = 1, side = 0, behind = false, heroEnd = 0, heroTall = 0, visible = false, asked = 0, last = 0, lastScroll = -1;

  function setUp() {
    gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
    if (!gl) return false; // very old browser: the sides simply stay plain
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (part) {
      const shader = gl.createShader(part[0]);
      gl.shaderSource(shader, part[1]); gl.compileShader(shader); gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    ["size", "scale", "time", "scroll", "side", "strength", "start", "melt", "smoke", "spark"].forEach((key) => { place[key] = gl.getUniformLocation(program, key); });
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const spot = gl.getAttribLocation(program, "spot");
    gl.enableVertexAttribArray(spot);
    gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.SCISSOR_TEST);
    return true;
  }

  /** The theme's colours. */
  function paint() {
    const css = getComputedStyle(document.documentElement);
    ["smoke", "spark"].forEach(function (key) {
      const hex = css.getPropertyValue("--air-" + key).trim().slice(1);
      gl.uniform3f(place[key], ...[0, 2, 4].map((n) => parseInt(hex.slice(n, n + 2), 16) / 255));
    });
    gl.uniform1f(place.strength, parseFloat(css.getPropertyValue("--air-strength")) * (behind ? FAINT : 1));
    draw();
  }

  function measure() {
    const width = document.documentElement.clientWidth, height = window.innerHeight;
    const first = hero.getBoundingClientRect();
    heroEnd = first.bottom + window.scrollY; heroTall = first.height;
    side = column.getBoundingClientRect().left - GAP;
    behind = side < NARROW;
    if (behind) side = width * 0.75; // from both edges, thinner in the middle
    main.classList.toggle("air-behind", behind);
    scale = Math.min(window.devicePixelRatio || 1, 1.5) * (behind ? 0.6 : 0.75); // smoke is soft, so fewer pixels are enough
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(place.size, width, height);
    gl.uniform1f(place.scale, scale);
    gl.uniform1f(place.side, side);
    paint();
    run();
  }

  function draw() {
    if (gl.isContextLost()) return;
    const strip = behind ? canvas.width : Math.ceil(side * scale);
    gl.uniform1f(place.time, still ? 20 : performance.now() / 1000 + 20);
    gl.uniform1f(place.scroll, still ? 0 : window.scrollY);
    gl.uniform1f(place.start, heroEnd - window.scrollY);
    gl.uniform1f(place.melt, Math.min(heroTall * 0.45, still ? heroTall : window.scrollY)); // same as in js/code-hero.js
    (behind ? [0] : [0, canvas.width - strip]).forEach(function (left) { // on wide screens never the middle
      gl.scissor(left, 0, strip, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  function frame(now) {
    asked = 0;
    if (!visible || gl.isContextLost()) return;
    if (window.scrollY !== lastScroll || now - last > 30) { // about 30 pictures a second, more while scrolling
      last = now; lastScroll = window.scrollY;
      draw();
    }
    run();
  }
  function run() { if (!asked && !still && visible) asked = requestAnimationFrame(frame); }

  if (!setUp()) return;
  main.append(layer);
  measure();
  window.addEventListener("resize", measure);
  [column, hero].forEach((box) => new ResizeObserver(measure).observe(box));
  if (still) window.addEventListener("scroll", function () { requestAnimationFrame(draw); }, { passive: true });
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const seen = new Set();
  const watch = new IntersectionObserver(function (entries) { // rests while only the first screen is in view
    entries.forEach((entry) => { seen[entry.isIntersecting ? "add" : "delete"](entry.target); });
    visible = seen.size > 0;
    run();
  });
  main.querySelectorAll(":scope > section:not(.hero)").forEach((section) => watch.observe(section));
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", function () { if (setUp()) measure(); });
});
