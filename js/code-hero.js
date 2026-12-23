/**
 * First screen: two walls of code that keep flowing out of the depth towards the
 * viewer, clear around the mouse or finger, and the question box.
 */
document.addEventListener("DOMContentLoaded", function () {
  const hero = document.getElementById("hero");
  const back = hero && hero.querySelector(".code-back");
  if (!back) return;

  const canvas = back.querySelector("canvas");
  const stage = hero.querySelector(".hero-stage");
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const CODE = [
    'prompt = "turn ideas into possibilities"', "tokens = tokenizer.encode(prompt)",
    "def attention(q, k, v): scores = q @ k.T / sqrt(k.shape[-1]); return softmax(scores) @ v",
    "for step in range(max_steps): logits = model(tokens); tokens.append(logits[-1].argmax())",
    '#include <stdio.h> int main(void) { printf("hello, world"); return 0; }',
    "class Neuron: def __init__(self, n): self.w = random(n); self.b = 0.0",
    '<section id="projects"> <h2>My Projects</h2> </section>',
    "for epoch in range(epochs): loss = ((model(x) - y) ** 2).mean(); loss.backward(); optimizer.step()",
    "def add(a, b): return a + b", "def subtract(a, b): return a - b",
    "while learning: skills.append(practice(today)); today += 1",
    'if rainfall > limit and soil.moving: warn("landslide risk")',
    "int sum = 0; for (int i = 0; i < n; i++) { sum += a[i]; }",
    "answer = model.generate(prompt, temperature=0.7)", 'git commit -m "keep learning"'
  ];
  const KEYWORD = /\b(def|class|return|for|while|in|if|and|int|void|import)\b|#include|"[^"]*"/g;

  // The last "i" of the name is marked so the Loki theme can crown it.
  const name = hero.querySelector(".hero-name");

  function dressName() {
    const words = name.textContent.trim().split(/\s+/);
    name.replaceChildren();
    words.forEach(function (word, index) {
      const box = document.createElement("span"), dot = word.lastIndexOf("i");
      box.className = "hero-word";
      if (index === words.length - 1 && dot >= 0) {
        const letter = document.createElement("span");
        letter.className = "hero-i";
        letter.textContent = "i";
        box.append(word.slice(0, dot), letter, word.slice(dot + 1));
      } else {
        box.textContent = word;
      }
      if (index) name.append(" ");
      name.append(box);
    });
  }

  /** One tile of code that repeats without a seam. Red is normal text, green is a gold word. */
  function codeTile(size, line) {
    const detail = 1.5, columns = 220, lines = 36;
    const tile = document.createElement("canvas"), g = tile.getContext("2d");
    const font = `${size * detail}px ${getComputedStyle(document.documentElement).getPropertyValue("--font-mono")}`;
    g.font = font;
    const letter = g.measureText("M").width;
    tile.width = Math.round(letter * columns); tile.height = line * lines * detail;
    g.fillStyle = "#000";
    g.fillRect(0, 0, tile.width, tile.height);
    g.font = font;
    g.textBaseline = "middle";
    for (let row = 0; row < lines; row++) {
      let words = "";
      for (let n = 0; n < CODE.length * 2; n++) { // only whole statements, so the ends meet cleanly
        const next = CODE[(row * 4 + n) % CODE.length] + "   ";
        if (words.length + next.length <= columns) words += next;
      }
      const mid = (row + 0.5) * line * detail;
      const shift = ((row * 83) % columns) * letter; // every line starts somewhere else
      [shift, shift - tile.width].forEach(function (start) {
        g.fillStyle = "#f00";
        g.fillText(words, start, mid);
        for (const key of words.matchAll(KEYWORD)) {
          g.fillStyle = "#000";
          g.fillRect(start + key.index * letter, mid - line * detail / 2, key[0].length * letter, line * detail);
          g.fillStyle = "#0f0";
          g.fillText(key[0], start + key.index * letter, mid);
        }
      });
    }
    return { picture: tile, width: tile.width / detail, height: tile.height / detail };
  }

  const VERTEX = `#version 300 es
in vec2 spot;
void main() { gl_Position = vec4(spot, 0.0, 1.0); }`;

  // Every point looks up its place on the left or right wall. "flow" brings the code out of the depth to the viewer.
  const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 size, mouse, lean, tile;
uniform float scale, flow, glow, melt, finger;
uniform vec3 plain, gold;
uniform vec4 quiet[2];
uniform sampler2D code;
out vec4 colour;
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
  float middle = size.x * 0.5 + lean.x;
  bool left = p.x < middle;
  float wide = left ? middle : size.x - middle;
  float edge = left ? p.x : size.x - p.x;
  float near = max(1.0 - edge / wide, 0.05);            // 1 at the edge of the screen, smaller with depth
  float along = wide * 1.1 * (1.0 / near - 1.0) + flow;
  float down = (p.y - size.y * 0.45 - lean.y) / near;
  vec2 at = vec2(left ? along : -along, down) / tile;
  float clear = smoothstep(glow, glow * 0.15, distance(p, mouse));
  vec2 ink = texture(code, at, mix(0.9, -0.5, clear)).rg;
  float show = pow(max(1.0 - edge / (wide * 0.62), 0.0), 1.3) * mix(0.42, 0.95, clear);
  for (int i = 0; i < 2; i++) {                         // calm space behind the words
    vec2 away = max(max(quiet[i].xy - p, p - quiet[i].zw), 0.0);
    show *= smoothstep(6.0, 64.0, length(away));
  }
  show = max(show, clear * finger * 0.6 * smoothstep(0.08, 0.4, near)); // a touch lights up the code behind the words too
  show *= smoothstep(0.0, max(melt * 0.8, 1.0), size.y - p.y); // melts into the smoke below (js/side-air.js)
  float cover = min(ink.r + ink.g, 1.0) * show;
  colour = vec4((plain * ink.r + gold * ink.g) * show, cover);
}`;

  let gl = null, place = {}, width = 0, height = 0;
  let target = null, x = 0, y = 0, leanX = 0, leanY = 0, finger = 0, touching = false, flow = 0, last = 0, running = false, visible = true;

  function setUp() {
    gl = canvas.getContext("webgl2", { premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
    if (!gl) return false; // very old browser: the page simply shows no code walls
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(function (part) {
      const shader = gl.createShader(part[0]);
      gl.shaderSource(shader, part[1]); gl.compileShader(shader); gl.attachShader(program, shader);
    });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    gl.useProgram(program);
    ["size", "mouse", "lean", "tile", "scale", "flow", "glow", "melt", "finger", "plain", "gold", "quiet"].forEach((key) => { place[key] = gl.getUniformLocation(program, key); });

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const spot = gl.getAttribLocation(program, "spot");
    gl.enableVertexAttribArray(spot);
    gl.vertexAttribPointer(spot, 2, gl.FLOAT, false, 0, 0);

    const small = window.innerWidth < 700, tile = codeTile(small ? 13 : 17, small ? 24 : 31);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tile.picture);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharper = gl.getExtension("EXT_texture_filter_anisotropic");
    if (sharper) gl.texParameteri(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(sharper.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    gl.uniform2f(place.tile, tile.width, tile.height);
    return true;
  }

  /** The theme's two colours. */
  function paint() {
    const css = getComputedStyle(document.documentElement);
    [["plain", "--color-text"], ["gold", "--color-gold"]].forEach(function (pair) {
      const hex = css.getPropertyValue(pair[1]).trim().slice(1);
      gl.uniform3f(place[pair[0]], ...[0, 2, 4].map((n) => parseInt(hex.slice(n, n + 2), 16) / 255));
    });
    render();
  }

  /** Sizes, and where the words are. */
  function measure() {
    const top = hero.getBoundingClientRect(), scale = Math.min(window.devicePixelRatio || 1, 1.5);
    const lifted = new DOMMatrix(getComputedStyle(stage).transform).m42; // while scrolled away
    width = hero.clientWidth; height = hero.clientHeight;
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(place.size, width, height);
    gl.uniform1f(place.scale, scale);
    gl.uniform1f(place.glow, window.innerWidth < 700 ? 150 : 240);
    const quiet = [".hero-name, h2", ".ask"].flatMap(function (parts) {
      const boxes = Array.from(stage.querySelectorAll(parts), function (part) {
        const words = document.createRange();
        words.selectNodeContents(part);
        return words.getBoundingClientRect();
      });
      return [
        Math.min(...boxes.map((box) => box.left)) - top.left, Math.min(...boxes.map((box) => box.top)) - top.top - lifted,
        Math.max(...boxes.map((box) => box.right)) - top.left, Math.max(...boxes.map((box) => box.bottom)) - top.top - lifted
      ];
    });
    gl.uniform4fv(place.quiet, quiet);
    if (!target) { x = restX(); y = restY(); }
    render();
  }

  // Where the clear patch of code waits when there is no mouse.
  const restX = () => width * 0.93;
  const restY = () => height * 0.3;

  function render() {
    gl.uniform2f(place.mouse, x, y);
    gl.uniform2f(place.lean, leanX, leanY);
    gl.uniform1f(place.flow, flow);
    gl.uniform1f(place.finger, finger);
    gl.uniform1f(place.melt, Math.min(height * 0.45, still ? height : window.scrollY)); // grows with the first scroll
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    if (!visible || gl.isContextLost()) { running = false; return; }
    const passed = Math.min(now - last, 50) / 1000, ease = 1 - Math.pow(0.00003, passed);
    last = now;
    if (target && !touching && finger > 0 && finger < 0.02) { target = null; finger = 0; } // faded away after a touch
    x += ((target ? target.x : restX()) - x) * ease;
    y += ((target ? target.y : restY()) - y) * ease;
    leanX += ((target ? (0.5 - target.x / width) * 36 : 0) - leanX) * ease * 0.5; // the walls lean a little with the mouse
    leanY += ((target ? (0.5 - target.y / height) * 20 : 0) - leanY) * ease * 0.5;
    finger += ((touching ? 1 : 0) - finger) * ease * 0.6;
    flow += passed * 55; // speed towards the viewer, in pixels a second
    render();
    requestAnimationFrame(frame);
  }
  function run() { if (!running && !still && visible) { running = true; last = performance.now(); requestAnimationFrame(frame); } }

  function startWalls() {
    if (!setUp()) return;
    paint();
    new ResizeObserver(measure).observe(hero);
    new ResizeObserver(measure).observe(stage);
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    new IntersectionObserver(function (entries) { // rests while the first screen is out of view
      visible = entries[entries.length - 1].isIntersecting;
      run();
    }).observe(hero);
    canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
    canvas.addEventListener("webglcontextrestored", function () { if (setUp()) { paint(); measure(); run(); } });
  }

  if (!still) {
    hero.addEventListener("pointermove", function (event) {
      if (event.pointerType === "touch") return;
      const box = hero.getBoundingClientRect();
      target = { x: event.clientX - box.left, y: event.clientY - box.top };
    });
    hero.addEventListener("pointerleave", function (event) { if (event.pointerType !== "touch") target = null; });

    // On a phone the code clears around the finger, also while it scrolls.
    const touch = function (event) {
      const box = hero.getBoundingClientRect(), at = event.touches[0];
      target = { x: at.clientX - box.left, y: at.clientY - box.top };
      if (!touching && finger < 0.1) { x = target.x; y = target.y; } // starts under the finger, not from the side
      touching = true;
    };
    hero.addEventListener("touchstart", touch, { passive: true });
    hero.addEventListener("touchmove", touch, { passive: true });
    ["touchend", "touchcancel"].forEach((name) => hero.addEventListener(name, function () { touching = false; }));

    // Scrolling down lifts the first screen away.
    let waiting = false;
    const lift = function () {
      const gone = Math.min(1, Math.max(0, window.scrollY / hero.clientHeight));
      stage.style.transform = gone ? `translateY(${-gone * 70}px)` : "";
      stage.style.opacity = 1 - gone * 0.8;
      waiting = false;
    };
    window.addEventListener("scroll", function () {
      if (!waiting && (window.scrollY < hero.clientHeight * 1.2 || stage.style.opacity > 0.2)) { waiting = true; requestAnimationFrame(lift); }
    }, { passive: true });
  }

  document.addEventListener("portfolio:name-updated", dressName);

  // Question box: the answers are fixed text taken from this page.
  const QA = [
    ["What are you good at?", "AI prompting is one of my strengths. I'm learning Python, C and HTML alongside it."],
    ["What are you studying?", "Integrated MCA at Amal Jyothi College of Engineering, Kanjirappally."],
    ["What have you worked on?", "I made Money Saving Boxes, a savings tracker in rupees. I also led the team for I2U, an idea for an early landslide warning system."],
    ["What's your goal?", "To keep learning, grow as a person and build a meaningful career in IT."]
  ];
  const ask = hero.querySelector(".ask");
  const question = ask.querySelector(".ask__q"), out = ask.querySelector(".ask__out"), live = ask.querySelector(".ask__live");
  let turn = 0, asked = 0;

  const next = ask.querySelector(".ask__next");
  const choose = function (index) { live.textContent = QA[index][0] + " " + QA[index][1]; answer(index, true); };
  next.addEventListener("click", function () { choose((asked + 1) % QA.length); });

  const buttons = QA.map(function (pair, index) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = pair[0];
    button.addEventListener("click", function (event) {
      choose(index);
      if (!event.detail) next.focus(); // keyboard: the chosen question moves up into the bar
    });
    ask.querySelector(".ask__questions").append(button);
    return button;
  });

  function answer(index, typed) {
    const mine = ++turn, words = QA[index][1].match(/\S+\s*/g);
    question.textContent = QA[index][0];
    asked = index;
    buttons.forEach((button, n) => { button.hidden = n === index; }); // it is in the bar, so never shown twice
    if (!typed || still) { out.textContent = QA[index][1]; return; }
    out.textContent = "";
    (function type(n) {
      if (mine !== turn || n >= words.length) return;
      out.append(words[n]);
      setTimeout(type, 45, n + 1);
    })(0);
  }

  ask.hidden = false;
  answer(0, false);

  dressName();
  startWalls();
});
