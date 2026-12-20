// Um Milhão de Facas — piloto
// Cate as facas da cama, derreta na fornalha, vire barras de aço, compre upgrades.
// Uma noite só: derreta 1 milhão de facas antes do Giobozo deitar.
// Ele NUNCA deita na cama suja: vai chegando mais perto conforme você progride, só pra dar medo.

const TEST = new URLSearchParams(location.search).has("teste");   // ?teste = save separado (nunca mexe no save de verdade)
const KEY = TEST ? "facas-teste" : "facas-save", BED_KEY = TEST ? "facas-teste-bed" : "facas-bed", BEDV_KEY = BED_KEY + "-v";
const GOAL = 1_000_000;                        // a montanha inteira
const BED = { w: 80, l: 116, top: 18 };          // colchão: largura (x), comprimento (z), altura do topo
const FURNACE_POS = new BABYLON.Vector3(BED.w / 2 + 16, 0, -BED.l / 2 + 10);   // no chão do quarto
const ROPE_Z = -BED.l / 2 + 24;                // corda de lençol pendurada na lateral da cama
const ROOM = { x1: -BED.w / 2,          /* cama encostada na parede do armário */ x2: BED.w / 2 + 134, z1: -BED.l / 2 - 150, z2: BED.l / 2 };      // cabeceira da cama encostada na parede de trás
const GIO_SCALE = 18;                          // Giobozo gigante (~232 de altura; o teto tem 300; você tem 1)
const DOOR_POS = new BABYLON.Vector3(84, 0, -BED.l / 2 - 140);   // entra pela porta marrom, longe do guarda-roupa (ele tem ~170 de largura)
const BEDSIDE_POS = new BABYLON.Vector3(84, 0, -BED.l / 2 - 38);  // para no pé da cama (do lado direito, sem encostar no armário)
const CELL = 0.75, LAYER = 0.33;               // grade da pilha e altura de cada camada
const FIM_FACAS = 30;                           // com menos que isso na cama, ela conta como limpa (uma faca perdida não trava o final)
const GIO_SPEED = 0.04, GIO_STRIDE = 0.07;    // quanto do caminho ele anda por segundo (quando tem pra onde ir) e o tamanho de cada passo

// ---------- estado ----------
// loja do PC: separada por categorias (Pá, Ímã e Aspirador ainda são ideias, aparecem trancadas)
const UPGRADES = {
  eu:       { title: "Eu",       icon: "🏃", items: {
    speed:    { name: "Tênis", icon: "👟",   base: 8,  growth: 1.55, info: l => `velocidade ${fmt(stat("speed"))}` },
  }},
  mochila:  { title: "Mochila",  icon: "🎒", items: {
    capacity: { name: "Mochila maior", icon: '🎒<b class="badge plus">+</b>', base: 5, growth: 1.6, info: l => `carrega ${fmt(stat("capacity"))} faca${stat("capacity") > 1 ? "s" : ""}` },
  }},
  subida:   { title: "Subida",   icon: "🪜", items: {
    // uma linha por item: comprados ficam na lista com ✔ (preços provisórios)
    climb1: { step: 1, name: "Escada",         icon: "🪜", price: 40,    info: () => "sobe bem mais rápido que a corda de lençol" },
    climb2: { step: 2, name: "Elevador",       icon: "🛗", price: 160,   info: () => "aperta E e ele sobe sozinho" },
    climb3: { step: 3, name: "Trampolim",      icon: "🤸", price: 2560,  info: () => "pula nele e é arremessado até a cama" },
    climb4: { step: 4, name: "Teletransporte", icon: "🌀", price: 10240, info: () => "E na plataforma e você aparece na cama na hora" },
  }},
  mao:      { title: "Mão",      icon: "✋", items: {
    // toda ferramenta terá estes 2 upgrades separados: quantas pega por vez e alcance
    radius:   { name: "Mão cheia", icon: '<span class="fan"><i>🔪</i><i>🔪</i><i>🔪</i></span><b class="badge">×3</b>', base: 15, growth: 1.7, info: l => `pega ${fmt(stat("grab"))} faca${stat("grab") > 1 ? "s" : ""} por vez` },
    hp:       { name: "Mão calejada", icon: "❤️", base: 20, growth: 1.6, info: l => `a mão aguenta ${fmt(stat("handHp"))} de vida (${Math.floor(stat("handHp") / CUT)} pegadas)` },
    heal:     { name: "Curativo rápido", icon: "🩹", base: 12, growth: 1.6, info: l => `cura a mão em ${(handMax() / stat("heal")).toFixed(1)}s` },
    glove:    { name: "Luva anti-corte", icon: "🧤", base: 5000, growth: 1, max: 1, info: l => l > 0 ? "nunca mais se corta" : "nunca mais se corta (valor provisório)" },
    reach:    { name: "Braço longo", icon: '<span class="reachIc">🤚<i></i></span>', base: 10, growth: 1.6, info: l => `alcance ${stat("reach").toFixed(1)}` },
  }},
  telefone: { title: "Telefone", icon: "📞", items: {
    // preço simbólico até a economia ser balanceada
    debt:     { name: "Quitar a dívida", icon: "💸", base: 25, growth: 1, max: 1, info: l => l > 0 ? "dívida paga: o cobrador nunca mais liga" : "o telefone para de tocar pra sempre (valor simbólico)" },
  }},
  jetpack:  { title: "Jetpack",  icon: "🚀", items: {
    // upgrade do personagem (não faz parte da subida); preços provisórios até a economia ser balanceada
    jet:      { name: "Jetpack", icon: "🚀", base: 640, growth: 1, max: 1, info: l => l > 0 ? "nas suas costas: no ar, segura Espaço pra voar" : "pula e segura Espaço no ar pra voar, em qualquer lugar" },
    fuel:     { name: "Combustível", icon: "⛽", hideUntil: () => S.lv.jet >= 1, base: 150, growth: 1.8, info: l => `voa por ${stat("fuel").toFixed(1).replace(".", ",")} s` },
    thrust:   { name: "Turbina", icon: "💨", hideUntil: () => S.lv.jet >= 1, base: 200, growth: 1.8, info: l => `sobe a ${stat("thrust").toFixed(1).replace(".", ",")} de velocidade` },
  }},
  pa:       { title: "Pá",       icon: "🪏", locked: true, items: {} },
  ima:      { title: "Ímã",      icon: "🧲", locked: true, items: {} },
  aspirador:{ title: "Aspirador", icon: "🌀", locked: true, items: {} },
  fornalha: { title: "Fornalha", icon: "🔥", items: {
    melt:     { name: "Fogo mais forte", icon: "🔥", base: 10, growth: 1.6, info: l => `${fmt(stat("melt"))} facas/s` },
    yield:    { name: "Molde melhor", icon: "🧪",    base: 30, growth: 1.35, info: l => `cada faca vale ${stat("yield").toFixed(2).replace(".", ",")} barra (+10% por nível)` },
    dump:     { name: "Despejo rápido", icon: "⏩",  base: 12, growth: 1.6, info: l => `joga ${fmt(stat("dump"))} facas/s na fornalha` },
  }},
};
const BAR = '<span class="coin"></span>';    // ícone do dinheiro: moeda amarela com cifrão (nome e símbolo ainda vão ser pensados)
const STEEL = '<span class="ingot"></span>';  // ícone de barra de aço

const defaultState = () => ({
  bars: 0, trayN: 0, trayV: 0, steelN: 0, steelV: 0, total: 0, elapsed: 0, over: false, carrying: 0, bagT: [], queue: 0, queueT: [], meltAcc: 0, packs: 0, handHp: 10,
  climbV: 2,                       // 2 = subida sem a jetpack (escada, elevador, trampolim, teletransporte)
  lv: { jet: 0, fuel: 0, thrust: 0, climb: 0, speed: 0, capacity: 0, radius: 0, reach: 0, glove: 0, heal: 0, hp: 0, melt: 0, yield: 0, dump: 0, debt: 0 },
  perk: { jet: 1, fuel: 1, thrust: 1, debt: 1, climb: 1, speed: 1, capacity: 1, radius: 1, reach: 1, glove: 1, heal: 1, hp: 1, melt: 1, yield: 1, dump: 1 },
  savedAt: Date.now(),
});
let S = load();

function stat(k) {
  const key = k === "grab" ? "radius" : k, l = S.lv[key], m = S.perk[key];
  switch (k) {
    case "speed":    return 6 * Math.pow(1.15, l) * m;
    case "capacity": return Math.floor((1 + 3 * l * Math.pow(1.3, l)) * m);
    case "grab":     return Math.max(1, Math.floor((l === 0 ? 1 : 2 * Math.pow(1.5, l - 1)) * m));   // facas por pegada
    case "reach":    return (2.6 + l * 0.35) * m;                 // alcance da mão/ferramenta
    case "radius":   return l;
    case "melt":     return 0.5 * Math.pow(1.4, l) * m;
    case "yield":    return Math.pow(1.1, l) * m;                           // +10% composto por nível
    case "heal":     return stat("handHp") / 8 * Math.pow(1.35, l) * m;     // vida por segundo no kit (cura completa ~8s no nível 0)
    case "handHp":   return Math.floor(10 + S.lv.hp * 4 * S.perk.hp);        // vida máxima da mão: 10, 14, 18...
    case "dump":     return 2 * Math.pow(1.35, l) * m;                       // facas/s jogadas na fornalha
    case "fuel":     return 4 * Math.pow(1.25, l) * m;                       // segundos de voo do jetpack (base 4 s: dá pra chegar na cama, sobrando pouco)
    case "thrust":   return 6 * Math.pow(1.2, l) * m;                        // velocidade de subida do jetpack
  }
}
const upCost = (def, l) => Math.ceil(def.base * Math.pow(def.growth, l));
const packCost = () => Math.ceil(50 * Math.pow(1.5, S.packs));

function fmt(n) {
  if (n < 1000) return (Math.round(n * 10) / 10).toLocaleString("pt-BR");
  const u = [["", 1], ["K", 1e3], ["M", 1e6], ["B", 1e9], ["T", 1e12]];
  let i = u.length - 1; while (n < u[i][1]) i--;
  return (n / u[i][1]).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + u[i][0];
}

// dinheiro (barras) com 2 casas, porque a faca vale mais que 1 com os upgrades; arredonda pra baixo pra nunca mostrar mais do que você tem
function fmtMoney(n) {
  n = Math.floor(n * 100 + 1e-6) / 100;
  if (n < 1000) return n.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const u = [["K", 1e3], ["KK", 1e6], ["BI", 1e9], ["T", 1e12]];      // abreviado usa ponto: 1.23K · 2.5KK · 3BI · 4T (abaixo de mil: vírgula, 13,31)
  let i = u.length - 1; while (n < u[i][1]) i--;
  return (Math.floor(n / u[i][1] * 100) / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + u[i][0];
}

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (!s) return defaultState();
    const d = defaultState();
    const st = { ...d, ...s, lv: { ...d.lv, ...s.lv }, perk: { ...d.perk, ...s.perk } };
    if (s.climbV !== 2) {            // save antigo: a jetpack era o 3º item da subida; vira compra separada (ninguém perde nada)
      if ((st.lv.climb || 0) >= 3) { st.lv.jet = 1; st.lv.climb -= 1; }
      st.climbV = 2;
    }
    // fornalha continua derretendo enquanto você está fora
    const away = Math.min((Date.now() - (s.savedAt || Date.now())) / 1000, 8 * 3600);
    st.__away = away;
    return st;
  } catch { return defaultState(); }
}
function saveProgress() { if (resetting) return; S.savedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(S)); }
function save() { if (resetting) return; saveProgress(); if (typeof saveBed === "function" && bedReady) { saveBed(); bedDirty = false; } }
var bedReady = false;

// ---------- cena ----------
const canvas = document.getElementById("game");
const engine = new BABYLON.Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true });
const scene = new BABYLON.Scene(engine);
scene.clearColor = new BABYLON.Color4(0.1, 0.08, 0.16, 1);

const mat = (hex, emissive) => {
  const m = new BABYLON.StandardMaterial("m" + hex, scene);
  m.diffuseColor = BABYLON.Color3.FromHexString(hex);
  m.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
  if (emissive) m.emissiveColor = BABYLON.Color3.FromHexString(emissive);
  return m;
};

const hemi = new BABYLON.HemisphericLight("h", new BABYLON.Vector3(0.2, 1, 0.1), scene);
hemi.intensity = 0.75;
hemi.groundColor = new BABYLON.Color3(0.25, 0.2, 0.35);
const sun = new BABYLON.DirectionalLight("d", new BABYLON.Vector3(-0.5, -1, 0.4), scene);
sun.position = new BABYLON.Vector3(20, 40, -20);
sun.intensity = 0.6;
const shadows = new BABYLON.ShadowGenerator(1024, sun);
shadows.usePercentageCloserFiltering = true;

// ---------- quarto do Giobozo (baseado nas fotos) ----------
const RW = ROOM.x2 - ROOM.x1, RL = ROOM.z2 - ROOM.z1, RCX = (ROOM.x1 + ROOM.x2) / 2, RCZ = (ROOM.z1 + ROOM.z2) / 2;
const WALL_H = 300;                              // teto mais alto: o Giobozo (232) cabe e o guarda-roupa é maior que ele
const floor = BABYLON.MeshBuilder.CreateGround("floor", { width: RW + 4, height: RL + 4 }, scene);
floor.position.set(RCX, 0, RCZ); floor.material = mat("#bdb9b1"); floor.receiveShadows = true;
const wallMat = mat("#dfe2e7");
const wall = (w, d, x, z) => { const m = BABYLON.MeshBuilder.CreateBox("wall", { width: w, height: WALL_H, depth: d }, scene); m.position.set(x, WALL_H / 2, z); m.material = wallMat; m.receiveShadows = true; return m; };
wall(RW + 4, 2, RCX, ROOM.z2 + 1); wall(RW + 4, 2, RCX, ROOM.z1 - 1);
wall(2, RL + 4, ROOM.x1 - 1, RCZ); wall(2, RL + 4, ROOM.x2 + 1, RCZ);
const box = (name, w, h, d, x, y, z, m, cast = true) => {
  const b = BABYLON.MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
  b.position.set(x, y, z); b.material = m; b.receiveShadows = true; if (cast) shadows.addShadowCaster(b); return b;
};
// porta branca com maçaneta
const whiteMat = mat("#f2f2f0"), metalMat = mat("#9aa0a6");
const doorBrown = mat("#6b4423"); doorBrown.specularColor = new BABYLON.Color3(0.08, 0.06, 0.04);
box("door", 150, 270, 2.5, DOOR_POS.x, 135, ROOM.z1 + 0.3, doorBrown, false);                 // porta marrom, atrás do Giobozo
box("doorFrame", 160, 278, 1.5, DOOR_POS.x, 139, ROOM.z1 + 0.1, whiteMat, false);
box("knob", 10, 3, 6, DOOR_POS.x - 62, 130, ROOM.z1 + 4, metalMat, false);

// objetos sólidos no chão (o jogador não atravessa)
const solids = [];
const solid = (x1, x2, z1, z2, on, top, y0) => solids.push({ x1, x2, z1, z2, on, top, y0 });   // on(): só bloqueia quando esse objeto existe · top/y0: altura do topo e da base (sem top = vai até o teto)
// um sólido bloqueia quem está com os pés abaixo do topo dele (e a cabeça acima da base); com top definido, dá pra ficar em cima
const blocks = (o, feet) => !(o.on && !o.on()) && feet < (o.top === undefined ? Infinity : o.top) - 0.05 && feet + 1.7 > (o.y0 || 0);
let onTop = null;            // sólido em cima do qual o jogador está (criado-mudo, telefone...)

// cortina preta atrás da cama (janela)
const curtainMat = mat("#1a1a1f"); curtainMat.specularColor = new BABYLON.Color3(0.15, 0.15, 0.18);
for (let x = -46; x <= 46; x += 4) {
  const f = BABYLON.MeshBuilder.CreateCylinder("fold", { diameter: 4.6, height: WALL_H - 40, tessellation: 8 }, scene);
  f.scaling.z = 0.35; f.position.set(x, (WALL_H - 40) / 2 + 20, ROOM.z2 - 0.9); f.material = curtainMat;
}

// guarda-roupa de madeira listrada (canto da frente, à esquerda), uma porta aberta com roupas
const woodTex = new BABYLON.DynamicTexture("woodTex", { width: 256, height: 512 }, scene);
{ const g = woodTex.getContext(); g.fillStyle = "#a9773f"; g.fillRect(0, 0, 256, 512);
  for (let i = 0; i < 70; i++) { g.strokeStyle = Math.random() < 0.5 ? "rgba(70,40,15,.55)" : "rgba(200,150,90,.4)"; g.lineWidth = 1 + Math.random() * 3; const x = Math.random() * 256;
    g.beginPath(); g.moveTo(x, 0); for (let y = 0; y <= 512; y += 32) g.lineTo(x + Math.sin(y / 60 + i) * 4, y); g.stroke(); }
  woodTex.update(); }
const wardWood = new BABYLON.StandardMaterial("wardWood", scene); wardWood.diffuseTexture = woodTex; wardWood.specularColor = new BABYLON.Color3(0.1, 0.1, 0.1);
// Tudo no armário cresce junto: o modelo original tinha 78 de altura, 56 de largura e 22 de fundo.
const WH = WALL_H, WW = 130, WD = 36;                     // vai até o teto, bem mais largo e mais fundo
const WZ = ROOM.z1 + 4 + WW / 2, WX = ROOM.x1 + WD / 2;   // encostado na parede esquerda, no canto da porta
const SH = WH / 78, SZ = WW / 56, SX = WD / 22;           // quanto cada medida original foi esticada
box("wardBack", 2, WH, WW, ROOM.x1 + 1, WH / 2, WZ, wardWood);
box("wardTop", WD, 3, WW, WX, WH, WZ, wardWood);
box("wardSideA", WD, WH, 3, WX, WH / 2, WZ - WW / 2, wardWood);
box("wardSideB", WD, WH, 3, WX, WH / 2, WZ + WW / 2, wardWood);
box("wardDoor", 2, WH - 3, WW / 2, ROOM.x1 + WD, WH / 2, WZ - WW / 4, wardWood);       // porta de madeira fechada (metade)
box("wardHandle", 2.5, 22, 3, ROOM.x1 + WD + 1.5, WH * 0.5, WZ - 6, metalMat, false);
box("wardDrawer1", WD - 3, 7 * SH, WW / 2 - 3, WX, 5 * SH, WZ + WW / 4, whiteMat);     // gavetas brancas, esticadas junto
box("wardDrawer2", WD - 3, 7 * SH, WW / 2 - 3, WX, 13 * SH, WZ + WW / 4, whiteMat);
box("wardShelf", WD - 3, 1.5 * SH, WW / 2 - 3, WX, 17 * SH, WZ + WW / 4, whiteMat, false);
box("wardRod", 1.5, 1.5, WW / 2 - 3, WX, WH - 8 * SH, WZ + WW / 4, metalMat, false);   // a barra das roupas lá no alto
const clothes = ["#f4f4f2", "#9a9a9e", "#c0272d", "#f1c40f", "#2e5fa8", "#ffffff", "#15151a", "#2b3a55", "#1f2b44", "#3c5a82", "#20232b"];
clothes.forEach((c, i) => {
  const len = (30 + Math.random() * 22) * SH, z = WZ + 2 * SZ + i * (WW / 2 - 6 * SZ) / clothes.length;
  box("cloth", 14 * SX, len, 1.6 * SZ, WX, WH - 9 * SH - len / 2, z, mat(c));       // roupas penduradas da barra, mais compridas
});
solid(ROOM.x1, ROOM.x1 + WD, WZ - WW / 2 - 1, WZ + WW / 2 + 1);

// escrivaninha de tampo de vidro preto, parede da direita
const DX = ROOM.x2 - 13, DZ = 22, DTOP = 25;
const glassMat = mat("#0d0e12"); glassMat.specularColor = new BABYLON.Color3(0.9, 0.9, 0.9); glassMat.specularPower = 90;
const deskWood = mat("#8a5a2b");
box("deskTop", 26, 1.2, 64, DX, DTOP, DZ, glassMat);
box("deskEdge", 26.6, 1, 64.6, DX, DTOP - 1, DZ, deskWood);
for (const [ox, oz] of [[-11, -30], [11, -30], [-11, 30], [11, 30]]) box("deskLeg", 1.5, DTOP - 1.5, 1.5, DX + ox, (DTOP - 1.5) / 2, DZ + oz, deskWood);
// dois monitores
const screenTex = new BABYLON.DynamicTexture("screenTex", { width: 256, height: 160 }, scene);
{ const g = screenTex.getContext(); g.fillStyle = "#23202e"; g.fillRect(0, 0, 256, 160); g.fillStyle = "#53fc18"; g.fillRect(8, 8, 40, 10);
  for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(255,255,255,${0.15 + Math.random() * 0.3})`; g.fillRect(8, 26 + i * 9, 60 + Math.random() * 150, 4); } screenTex.update(); }
const screenMat = new BABYLON.StandardMaterial("screenMat", scene); screenMat.diffuseTexture = screenTex; screenMat.emissiveTexture = screenTex;
screenMat.backFaceCulling = false;         // as telas ficavam invisíveis de frente (só o preto da moldura aparecia)
const blackMat = mat("#121216");
// o monitor menor mostra a imagem do Giobozo (tela-giobozo.webp); se o arquivo for animado, o desenho refaz o quadro a cada instante
// O GIF do Giobozo (convertido pra vídeo curto em loop, 320 de largura e 12 quadros por segundo, bem leve) vira textura de vídeo: a placa de vídeo troca o quadro sozinha, sem copiar por canvas
let gioTex = new BABYLON.DynamicTexture("gioTex", { width: 64, height: 36 }, scene);   // reserva (cinza) até o vídeo carregar
{ const g0 = gioTex.getContext(); g0.fillStyle = "#23202e"; g0.fillRect(0, 0, 64, 36); gioTex.update(); }
const gioScreenMat = new BABYLON.StandardMaterial("gioScreenMat", scene); gioScreenMat.diffuseTexture = gioTex; gioScreenMat.emissiveTexture = gioTex; gioScreenMat.emissiveColor = new BABYLON.Color3(1, 1, 1); gioScreenMat.specularColor = new BABYLON.Color3(0, 0, 0); gioScreenMat.backFaceCulling = false;
// cada monitor toca um vídeo em loop (textura de vídeo direto na placa de vídeo); vScale corta um pouco de cima/baixo pra encher a tela
function monitorVideo(name, srcs, mat, vScale) {
  const vt = new BABYLON.VideoTexture(name, srcs, scene, false, false, BABYLON.Texture.TRILINEAR_SAMPLINGMODE, { autoPlay: true, loop: true, muted: true, autoUpdateTexture: true });
  vt.vScale = vScale; vt.vOffset = (1 - vScale) / 2;
  vt.video.style.cssText = "position:fixed;left:-9999px;top:0;width:8px;height:8px"; document.body.appendChild(vt.video);   // no DOM, o navegador trata como vídeo normal (não segura o quadro)
  vt.video.playsInline = true; vt.video.setAttribute("playsinline", ""); const go = () => { vt.video.play().catch(() => {}); }; vt.video.addEventListener("canplay", go); go();
  addEventListener("pointerdown", go, { once: true }); addEventListener("keydown", go, { once: true });
  mat.diffuseTexture = vt; mat.emissiveTexture = vt; return vt;
}
monitorVideo("gioVideo", ["tela-giobozo-leve.mp4", "tela-giobozo-leve.webm"], gioScreenMat, 0.9);      // monitor menor: o GIF do Giobozo (1,62:1 numa tela 1,8:1)
const mainScreenMat = new BABYLON.StandardMaterial("mainScreenMat", scene); mainScreenMat.emissiveColor = new BABYLON.Color3(1, 1, 1); mainScreenMat.specularColor = new BABYLON.Color3(0, 0, 0); mainScreenMat.backFaceCulling = false;
{ // monitor principal (o grande, da loja): uma lista de vídeos 16:9 (numa tela 1,8:1) que se alternam: quando um acaba, começa o próximo, e depois da lista volta ao primeiro
  const PLAYLIST = [["tela-principal.mp4", "tela-principal.webm"], ["tela-principal-2.mp4", "tela-principal-2.webm"]];
  const vt = monitorVideo("mainVideo", PLAYLIST[0], mainScreenMat, 0.94); let idx = 0; vt.video.loop = false;
  const pick = (pair) => (vt.video.canPlayType("video/mp4") ? pair[0] : pair[1]);
  vt.video.addEventListener("ended", () => { idx = (idx + 1) % PLAYLIST.length; vt.video.src = pick(PLAYLIST[idx]); vt.video.load(); vt.video.play().catch(() => {}); });
  vt.video.addEventListener("error", () => { if (vt.video.error && PLAYLIST[idx][1] && vt.video.currentSrc.endsWith(".mp4")) { vt.video.src = PLAYLIST[idx][1]; vt.video.load(); vt.video.play().catch(() => {}); } });
  window.__mainPlaylist = () => ({ idx, src: vt.video.currentSrc.split("/").pop(), t: vt.video.currentTime, dur: vt.video.duration });
}
for (const [oz, w] of [[-16, 26], [12, 30]]) {
  box("monStand", 4, 1, 6, DX + 4, DTOP + 1, DZ + oz, blackMat);
  box("monNeck", 1.2, 6, 1.2, DX + 5, DTOP + 4, DZ + oz, blackMat);
  box("monFrame", 1.2, w * 0.58, w, DX + 4, DTOP + 7 + w * 0.29, DZ + oz, blackMat);
  const s = BABYLON.MeshBuilder.CreatePlane("screen", { width: w - 1.4, height: w * 0.58 - 1.4 }, scene);
  s.position.set(DX + 3.3, DTOP + 7 + w * 0.29, DZ + oz); s.rotation.y = Math.PI / 2; s.material = oz < 0 ? gioScreenMat : mainScreenMat;
}
box("keyboard", 6, 0.8, 18, DX - 6, DTOP + 1, DZ + 6, blackMat);
const keyGlow = mat("#7a1fff", "#5a0fd0"); box("keyGlow", 6.2, 0.2, 18.2, DX - 6, DTOP + 0.6, DZ + 6, keyGlow, false);
const mic = BABYLON.MeshBuilder.CreateCylinder("mic", { diameter: 2.4, height: 7 }, scene); mic.position.set(DX - 2, DTOP + 4.5, DZ - 2); mic.material = blackMat;
box("micBase", 4, 0.6, 4, DX - 2, DTOP + 0.9, DZ - 2, blackMat);
const pad = BABYLON.MeshBuilder.CreateSphere("pad", { diameter: 5, segments: 8 }, scene); pad.scaling.set(0.7, 0.35, 1); pad.position.set(DX - 6, DTOP + 1.4, DZ - 14); pad.material = whiteMat;
const bowl = BABYLON.MeshBuilder.CreateCylinder("bowl", { diameterTop: 7, diameterBottom: 4, height: 2.5 }, scene); bowl.position.set(DX - 2, DTOP + 1.9, DZ + 28); bowl.material = mat("#3fae3a");
solid(DX - 13, ROOM.x2, DZ - 32, DZ + 32);
// gabinete gamer no chão, do lado da escrivaninha: é aqui que se compra upgrade
const PC_POS = new BABYLON.Vector3(ROOM.x2 - 8, 0, DZ - 42);
box("pcCase", 11, 22, 18, PC_POS.x, 11, PC_POS.z, blackMat);
const rgbMat = mat("#a855f7", "#a855f7"), rgbMat2 = mat("#22d3ee", "#22d3ee");
box("pcGlass", 0.3, 18, 14, PC_POS.x - 5.6, 11.5, PC_POS.z, mat("#1d1530", "#140c26"), false);
box("pcStripA", 0.4, 18, 0.5, PC_POS.x - 5.7, 11.5, PC_POS.z - 7, rgbMat, false);
box("pcStripB", 0.4, 18, 0.5, PC_POS.x - 5.7, 11.5, PC_POS.z + 7, rgbMat2, false);
for (const y of [6, 12, 18]) {
  const fan = BABYLON.MeshBuilder.CreateTorus("pcFan", { diameter: 4.5, thickness: 0.5, tessellation: 24 }, scene);
  fan.rotation.z = Math.PI / 2; fan.position.set(PC_POS.x - 5.8, y, PC_POS.z - 2.5); fan.material = y === 12 ? rgbMat2 : rgbMat;
}
box("pcPower", 0.4, 0.8, 0.8, PC_POS.x - 5.7, 21, PC_POS.z + 5, mat("#4ade80", "#4ade80"), false);
solid(PC_POS.x - 5.5, ROOM.x2, PC_POS.z - 9, PC_POS.z + 9);

// cadeira gamer preta (sem marca)
const chairMat = mat("#17171b"); chairMat.specularColor = new BABYLON.Color3(0.3, 0.3, 0.3);
const CX = DX - 26, CZ = DZ + 4;
box("chairSeat", 18, 4, 18, CX, 16, CZ, chairMat);
box("chairBack", 4, 34, 18, CX - 9, 34, CZ, chairMat).rotation.z = -0.12;
box("chairHead", 4, 8, 12, CX - 11, 54, CZ, chairMat).rotation.z = -0.12;
for (const oz of [-10, 10]) box("chairArm", 12, 2, 3, CX + 1, 23, CZ + oz, chairMat);
const pole = BABYLON.MeshBuilder.CreateCylinder("pole", { diameter: 2.5, height: 12 }, scene); pole.position.set(CX, 8, CZ); pole.material = metalMat;
for (let a = 0; a < 5; a++) { const leg = box("chairFoot", 12, 1.2, 1.6, CX + Math.cos(a * 1.257) * 6, 1.5, CZ + Math.sin(a * 1.257) * 6, chairMat); leg.rotation.y = -a * 1.257; }
solid(CX - 12, CX + 10, CZ - 11, CZ + 11);

// criado-mudo de madeira com gavetas, ao lado da cabeceira
const NX = BED.w / 2 + 8.6, NZ = ROOM.z2 - 7;      // colado na cama (só uma frestinha), encostado na parede de trás      // encostado na parede de trás
const NIGHT_TOP = 18.5;      // na altura do colchão: dá pra pular da cama pro criado-mudo
box("night", 16, NIGHT_TOP - 1, 14, NX, (NIGHT_TOP - 1) / 2, NZ, deskWood);
box("nightTop", 16.4, 1, 14.4, NX, NIGHT_TOP - 0.5, NZ, glassMat);
box("nightDrawer", 12, 7, 0.6, NX, 12.6, NZ - 7.2, mat("#a36d38"));      // gavetas viradas pra frente do quarto
box("nightDrawer2", 12, 7, 0.6, NX, 4.6, NZ - 7.2, mat("#a36d38"));
solid(NX - 8, NX + 8, NZ - 7, NZ + 7, undefined, NIGHT_TOP);      // dá pra ficar em cima do tampo
const NIGHT_SOLID = solids[solids.length - 1];
// ---------- pilha de bagunça do lado do criado-mudo (oposto à cama): roupa suja, lata de batata, pacotes de salgadinho e garrafa de refri ----------
// é uma rampa macia: dá pra ir escalando do chão até o tampo do criado-mudo (sem marcas de verdade, só embalagens parecidas)
const HEAP = { x0: NX + 8, x1: NX + 36, z0: NZ - 11, z1: ROOM.z2, top: NIGHT_TOP };      // encostado no criado-mudo a pilha fica exatamente na altura do tampo
const HEAP_MESHES = new Set();
const _heapRay = new BABYLON.Ray(BABYLON.Vector3.Zero(), new BABYLON.Vector3(0, -1, 0), 60);
const _heapPred = m => HEAP_MESHES.has(m);
const HEAP_PTS = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5], [1.1, 0], [-1.1, 0], [0, 1.1], [0, -1.1]];   // olha um pouco à frente: começa a subir antes de chegar no objeto
function heapGround(x, z) {         // chão da pilha: rampa lisa da base (ponta baixa) até o tampo do criado-mudo; fora dela, 0
  if (x < HEAP.x0 - 0.5 || x > HEAP.x1 || z < HEAP.z0 + 2 || z > HEAP.z1) return 0;
  const L = HEAP.x1 - HEAP.x0;            // rampa que passa por cima das quinas de todos os degraus (a câmera nunca entra neles)
  return Math.min(HEAP.top, HEAP.top * (HEAP.x1 - x + L / HEAP_N) / L + 0.4);
}
const heapEyeLift = g => 1.2 * Math.sin(Math.PI * BABYLON.Scalar.Clamp(g / HEAP.top, 0, 1));   // na subida a câmera fica mais alta (some no chão e no topo)
let floorBase = 0;                   // altura do chão sob o jogador no modo "floor" (0 = piso; sobe na pilha suavemente)
// degraus da pilha (como a foto de referência): 7 degraus descendo do tampo do criado-mudo até o chão; o miolo é escuro e as roupas caem por cima das beiradas
const HEAP_N = 14, HEAP_STEP = (HEAP.x1 - HEAP.x0) / HEAP_N, HEAP_FRONT = HEAP.z0 + 2.5;
function heapH(x, z) {               // altura do degrau (sem a roupa) num ponto
  if (x < HEAP.x0 || x >= HEAP.x1 || z < HEAP_FRONT || z >= HEAP.z1) return 0;
  const i = Math.floor((x - HEAP.x0) / HEAP_STEP);
  return HEAP.top * (HEAP_N - i) / HEAP_N;
}
(() => {
  const coreMat = mat("#1b1c20"); coreMat.specularColor = BABYLON.Color3.Black();
  for (let i = 0; i < HEAP_N; i++) {               // miolo: um bloco escuro por degrau (some embaixo da roupa)
    const h = HEAP.top * (HEAP_N - i) / HEAP_N, w = HEAP_STEP + 0.02;
    const c = BABYLON.MeshBuilder.CreateBox("heapCore", { width: w, height: h - 0.2, depth: HEAP.z1 - HEAP_FRONT }, scene);
    c.position.set(HEAP.x0 + (i + 0.5) * HEAP_STEP, (h - 0.2) / 2, (HEAP_FRONT + HEAP.z1) / 2); c.material = coreMat; c.receiveShadows = true; HEAP_MESHES.add(c);
  }
  // roupas: panos de verdade (malha) que deitam no degrau e despencam pelas beiradas, em camadas
  const cols = ["#1e2024", "#1e2024", "#2b2d33", "#3c5578", "#5b7aa3", "#8b8e94", "#d9d6cf", "#6e1f2c", "#a3262b", "#d8b22e", "#5c2f86", "#b8bcc3"];
  const clothMats = cols.map((c, i) => { const m = mat(c); m.specularColor = new BABYLON.Color3(0.02, 0.02, 0.02); m.backFaceCulling = false; return m; });
  const groups = clothMats.map(() => []);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rawTop = (x, z) => { let y = heapH(x, z); if (y === 0 && z < HEAP_FRONT && x > HEAP.x0 && x < HEAP.x1) y = Math.max(0, heapH(x, HEAP_FRONT + 0.1) - (HEAP_FRONT - z) * 3); return y; };
  const surfTop = (x, z) => { let t = 0, n = 0; for (const ox of [-1.6, -0.8, 0, 0.8, 1.6]) for (const oz of [-1.2, 0, 1.2]) { t += rawTop(x + ox, z + oz); n++; } return Math.max(t / n, rawTop(x, z) - 0.6); };   // pano assenta suave por cima das quinas
  const piece = (cx, cz, w, d, rot, lift, amp, ci) => {
    const g = BABYLON.MeshBuilder.CreateGround("heapCloth", { width: w, height: d, subdivisions: 12, updatable: true }, scene);
    const pos = g.getVerticesData(BABYLON.VertexBuffer.PositionKind), cr = Math.cos(rot), sr = Math.sin(rot), ph = rnd() * 6;
    for (let v = 0; v < pos.length; v += 3) {
      const lx = pos[v], lz = pos[v + 2], wx = cx + lx * cr - lz * sr, wz = cz + lx * sr + lz * cr;
      const edge = Math.min(1, (w / 2 - Math.abs(lx)) * 0.8, (d / 2 - Math.abs(lz)) * 0.8);       // borda do pano cai um pouquinho
      pos[v] = wx - cx; pos[v + 1] = surfTop(wx, wz) + lift + amp * Math.sin(lx * 1.5 + ph) * Math.cos(lz * 1.2 - ph) - (1 - Math.max(0, edge)) * 0.25; pos[v + 2] = wz - cz;
    }
    g.updateVerticesData(BABYLON.VertexBuffer.PositionKind, pos);
    const nr = []; BABYLON.VertexData.ComputeNormals(pos, g.getIndices(), nr); g.updateVerticesData(BABYLON.VertexBuffer.NormalKind, nr);
    g.position.set(cx, 0, cz); groups[ci].push(g);
  };
  // camada de baixo: retalhos em xadrez (vizinhos em alturas diferentes, nada pisca), cobrindo degraus e a frente
  const CW = 4.6, CD = 3.8;
  for (let ix = 0; HEAP.x0 + ix * CW < HEAP.x1 + 1; ix++) for (let iz = 0; HEAP.z0 + iz * CD < HEAP.z1; iz++) {
    const cx = HEAP.x0 + (ix + 0.5) * CW + (rnd() - 0.5) * 0.6, cz = HEAP.z0 + (iz + 0.5) * CD + (rnd() - 0.5) * 0.5;
    piece(cx, cz, CW * 1.3, CD * 1.3, (rnd() - 0.5) * 0.35, (ix + iz) % 2 ? 0.45 : 0.15, 0.07, Math.floor(rnd() * cols.length));
  }
  // por cima: peças penduradas nas quinas dos degraus (perna de calça, manga), como na foto
  for (let i = 0; i < 9; i++) {
    const st = Math.floor(rnd() * HEAP_N), cx = HEAP.x0 + (st + 1) * HEAP_STEP - 0.2, cz = HEAP.z0 + 3 + rnd() * (HEAP.z1 - HEAP.z0 - 5);
    piece(cx, cz, 3.2, 2.2 + rnd() * 1.5, (rnd() - 0.5) * 0.4, 0.5, 0.05, [3, 4, 6, 8, 11][Math.floor(rnd() * 5)]);
  }
  groups.forEach((g, i) => { if (!g.length) return; const m = BABYLON.Mesh.MergeMeshes(g, true, true); m.name = "heapClothes"; m.material = clothMats[i]; m.receiveShadows = true; shadows.addShadowCaster(m); HEAP_MESHES.add(m); });
  // embalagens em pé nos degraus (parecidas com as de verdade, sem marca): são sólidas, você contorna
  const tex = (w, h, draw) => { const t = new BABYLON.DynamicTexture("heapTex", { width: w, height: h }, scene, true); draw(t.getContext(), w, h); t.update(); const m = new BABYLON.StandardMaterial("heapTexMat", scene); m.diffuseTexture = t; m.specularColor = new BABYLON.Color3(0.08, 0.08, 0.08); return m; };
  const canMat = tex(256, 256, (c, w, h) => { c.fillStyle = "#c8161d"; c.fillRect(0, 0, w, h); c.fillStyle = "#f3e7cf"; c.beginPath(); c.ellipse(w * 0.25, h * 0.42, 34, 44, 0, 0, 7); c.fill(); c.ellipse(w * 0.75, h * 0.42, 34, 44, 0, 0, 7); c.fill(); c.fillStyle = "#e9b54a"; c.fillRect(0, h * 0.78, w, 18); });
  const bagMat = tex(256, 256, (c, w, h) => { c.fillStyle = "#1f5fbf"; c.fillRect(0, 0, w, h); c.fillStyle = "#ffd21f"; c.beginPath(); c.arc(w / 2, h * 0.6, 62, 0, 7); c.fill(); c.fillStyle = "#ff8a1f"; c.fillRect(30, 40, w - 60, 46); c.fillStyle = "#ffffff"; c.fillRect(0, h - 16, w, 16); });
  const colaMat = mat("#24110c"), capMat = mat("#c41d1d");
  const labelMat = tex(512, 128, (c, w, h) => { c.fillStyle = "#c41d1d"; c.fillRect(0, 0, w, h); c.strokeStyle = "#ffffff"; c.lineWidth = 12; c.fillStyle = "#ffffff";
    for (const ox of [128, 384]) { c.beginPath(); c.moveTo(ox - 70, 64); c.lineTo(ox + 40, 64); c.stroke(); c.beginPath(); c.moveTo(ox + 70, 64); c.lineTo(ox + 30, 34); c.lineTo(ox + 30, 94); c.fill(); } });
  const lidMat = mat("#e8e2d4");
  const place = (m, x, z) => { m.receiveShadows = true; shadows.addShadowCaster(m); return m; };
  const can = (x, z) => { const b = heapH(x, z) + 0.15;
    const body = place(BABYLON.MeshBuilder.CreateCylinder("chipsCan", { diameter: 3, height: 10, tessellation: 18 }, scene)); body.material = canMat; body.position.set(x, b + 5, z);
    const lid = place(BABYLON.MeshBuilder.CreateCylinder("chipsLid", { diameter: 3.08, height: 0.35, tessellation: 18 }, scene)); lid.material = lidMat; lid.position.set(x, b + 10.1, z);
    solid(x - 1.5, x + 1.5, z - 1.5, z + 1.5, undefined, b + 10.3, b); };
  const bag = (x, z, ry) => { const b = heapH(x, z) + 0.15;
    const m = place(BABYLON.MeshBuilder.CreateBox("snackBag", { width: 6.5, height: 8.5, depth: 1.6 }, scene)); m.material = bagMat; m.position.set(x, b + 4.2, z); m.rotation.set(-0.12, ry, 0); m.scaling.set(1, 1, 1);
    solid(x - 3.3, x + 3.3, z - 1.3, z + 1.3, undefined, b + 8.5, b); };
  const bottle = (x, z) => { const b = heapH(x, z) + 0.15;
    const body = place(BABYLON.MeshBuilder.CreateCylinder("sodaBody", { diameter: 4.2, height: 8.6, tessellation: 18 }, scene)); body.material = colaMat; body.position.set(x, b + 4.3, z);
    const lab = place(BABYLON.MeshBuilder.CreateCylinder("sodaLabel", { diameter: 4.28, height: 3, tessellation: 18 }, scene)); lab.material = labelMat; lab.position.set(x, b + 4.6, z);
    const nk = place(BABYLON.MeshBuilder.CreateCylinder("sodaNeck", { diameterTop: 1.3, diameterBottom: 4.2, height: 3, tessellation: 18 }, scene)); nk.material = colaMat; nk.position.set(x, b + 10.1, z);
    const cap = place(BABYLON.MeshBuilder.CreateCylinder("sodaCap", { diameter: 1.5, height: 0.8, tessellation: 12 }, scene)); cap.material = capMat; cap.position.set(x, b + 12, z);
    solid(x - 2.1, x + 2.1, z - 2.1, z + 2.1, undefined, b + 12.4, b); };
  const sx = i => HEAP.x0 + (i + 0.5) * (HEAP.x1 - HEAP.x0) / 7;       // posição ao longo da pilha (0 = perto do criado-mudo, 6 = base)
  // encostados na parede de trás e na frente: o meio (o caminho) fica livre
  bottle(sx(1), 55.6); bag(sx(3), 56.2, 0.1); can(sx(5), 56.3);      // encostados na parede, nos degraus
  bag(sx(4), 42.2, 0.2); can(HEAP.x1 + 2, 42.5); bottle(HEAP.x1 + 2.5, 56);   // na frente e no chão, só nas pontas: o caminho do meio fica livre
})();
// kit de primeiros socorros no chão, encostado no criado-mudo: E cura a mão
const KIT_POS = new BABYLON.Vector3(NX - 2, 0, NZ - 8.2);
box("kit", 2.2, 1.5, 1.1, KIT_POS.x, 0.75, KIT_POS.z, mat("#f4f4f4"));
box("kitCrossA", 0.9, 0.28, 0.05, KIT_POS.x, 0.78, KIT_POS.z - 0.57, mat("#e11d2a", "#7a0a10"), false);
box("kitCrossB", 0.28, 0.9, 0.05, KIT_POS.x, 0.78, KIT_POS.z - 0.57, mat("#e11d2a", "#7a0a10"), false);
box("kitHandle", 0.9, 0.15, 0.2, KIT_POS.x, 1.6, KIT_POS.z, mat("#999"), false);
box("bandaid", 0.9, 0.05, 0.3, KIT_POS.x + 1.8, 0.03, KIT_POS.z - 0.3, mat("#e7b98a"), false);
solid(KIT_POS.x - 1.1, KIT_POS.x + 1.1, KIT_POS.z - 0.55, KIT_POS.z + 0.55);


// cama: lençol preto (faca prateada aparece muito mais), travesseiros listrados, cobertor marrom
const bedBlack = mat("#1b1c21"); bedBlack.specularColor = new BABYLON.Color3(0.08, 0.08, 0.1);
// estrutura do mesmo tamanho do colchão: não sobra beirada pra parecer que dá pra pisar, e a corda não atravessa
const frame = box("frame", BED.w, 5, BED.l, 0, BED.top - 5.5, 0, mat("#141418"));
const legMat = mat("#141418");
const LEG_X = BED.w / 2 - 2.5, LEG_Z = BED.l / 2 - 2.5;
for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box("leg", 3, BED.top - 8, 3, x * LEG_X, (BED.top - 8) / 2, z * LEG_Z, legMat);
let fallV = 0, jumpH = 0, jumpV = 0, fallSide = "x";
const FALL_G = 52;      // gravidade da queda (era 40; um pouco mais rápida)
// topo da fornalha é chão de verdade: quem cai da cama em cima dela fica lá em cima (e pode andar e pular)
const FURN_TOP = 7, FURN_HX = 4.2, FURN_HZ = 3.2;
let onFurnace = false;
const overFurnace = (x, z, m = 0) => Math.abs(x - FURNACE_POS.x) < FURN_HX + m && Math.abs(z - FURNACE_POS.z) < FURN_HZ + m;
// colisão da fornalha em qualquer altura (caindo, pulando, voando de jetpack): o corpo da fornalha até o topo e a chaminé até a ponta
const CHIM_X = 2, CHIM_Z = 1.5, CHIM_R = 1.3, CHIM_TOP = FURN_TOP + 9;
function furnaceCollide() {
  if (onFurnace) return;
  const feet = player.position.y - 0.55;
  if (feet < FURN_TOP - 0.05) {
    const fdx = player.position.x - FURNACE_POS.x, fdz = player.position.z - FURNACE_POS.z;
    if (Math.abs(fdx) < 4.6 && Math.abs(fdz) < 3.6) { if (4.6 - Math.abs(fdx) < 3.6 - Math.abs(fdz)) player.position.x = FURNACE_POS.x + Math.sign(fdx || 1) * 4.6; else player.position.z = FURNACE_POS.z + Math.sign(fdz || 1) * 3.6; }
  }
  if (feet < CHIM_TOP) {
    const cx = player.position.x - (FURNACE_POS.x + CHIM_X), cz = player.position.z - (FURNACE_POS.z + CHIM_Z), cd = Math.hypot(cx, cz);
    if (cd < CHIM_R) { const ux = cd > 1e-3 ? cx / cd : 1, uz = cd > 1e-3 ? cz / cd : 0; player.position.x = FURNACE_POS.x + CHIM_X + ux * CHIM_R; player.position.z = FURNACE_POS.z + CHIM_Z + uz * CHIM_R; }
  }
}
for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) solid(x * LEG_X - 1.5, x * LEG_X + 1.5, z * LEG_Z - 1.5, z * LEG_Z + 1.5);   // pés da cama
const mattress = box("mattress", BED.w, 3, BED.l, 0, BED.top - 1.5, 0, bedBlack, false);
const pillowTex = new BABYLON.DynamicTexture("pillowTex", { width: 512, height: 256 }, scene);
{ const g = pillowTex.getContext(); g.fillStyle = "#ece6d6"; g.fillRect(0, 0, 512, 256);
  for (let i = -10; i < 30; i++) for (let k = 0; k < 8; k++) { g.strokeStyle = (i + k) % 3 ? "#5f7a8c" : "#b39f84"; g.lineWidth = 5;
    const x0 = i * 26 + (k % 2) * 8, y0 = k * 32; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + 14, y0 + 22); g.stroke(); }
  pillowTex.update(); }
const pillowMat = new BABYLON.StandardMaterial("pillowMat", scene); pillowMat.diffuseTexture = pillowTex; pillowMat.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
const PILLOWS = [];        // travesseiros têm volume: dá pra subir neles (não atravessa)
[[-BED.w / 4, 0.15], [BED.w / 4 - 2, -0.2]].forEach(([x, r]) => {
  PILLOWS.push({ x, z: BED.l / 2 - 7.5, r, rx: (BED.w / 2 - 4) / 2, ry: 4.5 / 2, rz: 13 / 2, cy: BED.top + 1.8 });
  const p = BABYLON.MeshBuilder.CreateSphere("pillow", { diameter: 1, segments: 16 }, scene);
  p.scaling.set(BED.w / 2 - 4, 4.5, 13); p.rotation.y = r; p.position.set(x, BED.top + 1.8, BED.l / 2 - 7.5); p.material = pillowMat;
  p.receiveShadows = true; shadows.addShadowCaster(p);
});
// altura do jogador em pé em cima da cama num ponto: colchão, monte de facas (olhando as casas vizinhas) e travesseiros
function bedGroundY(x, z) {
  const pc = cellAt(x, z);
  let top = colTop(pc);
  if (pc >= 0) for (const n of neighbors(pc)) if (n >= 0) top = Math.max(top, colTop(n) - 0.2);
  return Math.max(BED.top, top, pillowTop(x, z) - 0.25) + 0.55;      // -0.25: afunda um pouquinho no travesseiro (é macio)
}
// altura da superfície dos travesseiros num ponto (0 se não tem travesseiro ali)
function pillowTop(x, z) {
  let h = 0;
  for (const p of PILLOWS) {
    const dx = x - p.x, dz = z - p.z, c = Math.cos(p.r), s = Math.sin(p.r);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;          // no referencial do travesseiro (girado)
    const q = 1 - (lx / p.rx) ** 2 - (lz / p.rz) ** 2;
    if (q > 0) h = Math.max(h, p.cy + p.ry * Math.sqrt(q));
  }
  return h;
}

// fornalha no chão do quarto (boca virada pra cama)
const furnace = BABYLON.MeshBuilder.CreateBox("furnace", { width: 8, height: 7, depth: 6 }, scene);
furnace.position.set(FURNACE_POS.x, 3.5, FURNACE_POS.z); furnace.material = mat("#3a3a40");
const mouthMat = mat("#ff5a1f", "#ff5a1f");
const mouth = BABYLON.MeshBuilder.CreateBox("mouth", { width: 0.1, height: 2.6, depth: 3.6 }, scene);
mouth.position.set(FURNACE_POS.x - 4.05, 2.4, FURNACE_POS.z); mouth.material = mouthMat;
const chimney = BABYLON.MeshBuilder.CreateCylinder("chim", { diameter: 1.8, height: 9 }, scene);
chimney.position.set(FURNACE_POS.x + 2, 11.5, FURNACE_POS.z + 1.5); chimney.material = furnace.material;
const zone = BABYLON.MeshBuilder.CreateDisc("zone", { radius: 2.6, tessellation: 40 }, scene);
zone.rotation.x = Math.PI / 2; zone.position.set(FURNACE_POS.x - 7, 0.03, FURNACE_POS.z);
const zoneMat = mat("#ff8a3d", "#ff8a3d"); zoneMat.alpha = 0.3; zone.material = zoneMat;
shadows.addShadowCaster(furnace);

// corda feita de lençol, amarrada na lateral da cama
const ropeMat = mat("#dfe7f5"); ropeMat.backFaceCulling = false;
const rope = BABYLON.MeshBuilder.CreateBox("rope", { width: 0.25, height: BED.top + 0.6, depth: 1.6 }, scene);
rope.position.set(BED.w / 2 + 0.6, (BED.top + 0.6) / 2, ROPE_Z); rope.material = ropeMat;
for (let y = 3; y < BED.top; y += 3) {          // nós do lençol
  const k = BABYLON.MeshBuilder.CreateSphere("knot", { diameter: 0.9, segments: 6 }, scene);
  k.scaling.set(0.8, 0.6, 1.4); k.position.set(BED.w / 2 + 0.6, y, ROPE_Z); k.material = ropeMat;
}
const ropeTie = BABYLON.MeshBuilder.CreateBox("tie", { width: 2.5, height: 0.5, depth: 2 }, scene);
ropeTie.position.set(BED.w / 2 - 0.8, BED.top + 0.1, ROPE_Z); ropeTie.material = ropeMat;

// ---------- subida: corda → escada → elevador → jetpack → trampolim → teletransporte ----------
const CLIMB = [
  { name: "Corda de lençol", icon: "🧵", desc: "segura W pra subir" },
  { name: "Escada",          icon: "🪜", desc: "sobe bem mais rápido que a corda" },
  { name: "Elevador",        icon: "🛗", desc: "aperta E e ele sobe sozinho" },
  { name: "Jetpack",         icon: "🚀", desc: "pula e segura Espaço no ar pra voar em qualquer lugar (gasta combustível)" },
  { name: "Trampolim",       icon: "🤸", desc: "pula nele e é arremessado até a cama, no ponto de saída" },
  { name: "Teletransporte",  icon: "🌀", desc: "E e você aparece na hora na cama, no ponto de saída" },
];
const ropeParts = scene.meshes.filter(m => m.name === "rope" || m.name === "knot" || m.name === "tie");
// escada
const ladderMat = mat("#b07a3f");
const ladderParts = [];
for (const dz of [-0.9, 0.9]) { const r = box("ladRail", 0.25, BED.top + 0.6, 0.25, BED.w / 2 + 0.7, (BED.top + 0.6) / 2, ROPE_Z + dz, ladderMat); ladderParts.push(r); }
for (let y = 1; y < BED.top; y += 1.2) ladderParts.push(box("ladRung", 0.2, 0.15, 1.8, BED.w / 2 + 0.7, y, ROPE_Z, ladderMat, false));
// elevador: 4 trilhos e uma plataforma que sobe e desce
const ELEV_X = BED.w / 2 + 2.2, elevMat = mat("#9aa3ad"), elevParts = [];
for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) elevParts.push(box("elevRail", 0.25, BED.top + 1, 0.25, ELEV_X + dx, (BED.top + 1) / 2, ROPE_Z + dz, elevMat, false));
const elevPlat = box("elevPlat", 3.2, 0.3, 3.2, ELEV_X, 0.15, ROPE_Z, mat("#f2c84b"));
const elevBtn = box("elevBtn", 0.1, 0.4, 0.4, ELEV_X - 1.7, 1.2, ROPE_Z + 1.2, mat("#ef4444", "#ef4444"), false);
elevParts.push(elevPlat, elevBtn);
const elev = { y: 0, target: 0, ride: false };
// trampolim
const TRAMP_POS = new BABYLON.Vector3(BED.w / 2 + 7.5, 0, ROPE_Z + 9);
const trampParts = [];
{ const ring = BABYLON.MeshBuilder.CreateTorus("trampRing", { diameter: 4.4, thickness: 0.35, tessellation: 32 }, scene);
  ring.position.set(TRAMP_POS.x, 0.9, TRAMP_POS.z); ring.material = mat("#2563eb"); trampParts.push(ring);
  const matt = BABYLON.MeshBuilder.CreateCylinder("trampMat", { diameter: 4, height: 0.08, tessellation: 32 }, scene);
  matt.position.set(TRAMP_POS.x, 0.85, TRAMP_POS.z); matt.material = mat("#111"); trampParts.push(matt);
  for (let a = 0; a < 4; a++) { const lg = box("trampLeg", 0.2, 0.9, 0.2, TRAMP_POS.x + Math.cos(a * 1.57 + 0.78) * 2, 0.45, TRAMP_POS.z + Math.sin(a * 1.57 + 0.78) * 2, mat("#666"), false); trampParts.push(lg); } }
// teletransporte: plataforma do lado da fornalha
const TELE_POS = new BABYLON.Vector3(FURNACE_POS.x - 7, 0, FURNACE_POS.z + 10);
const teleMat = mat("#a855f7", "#7c3aed");
const telePad = BABYLON.MeshBuilder.CreateCylinder("telePad", { diameter: 3.6, height: 0.25, tessellation: 32 }, scene);
telePad.position.set(TELE_POS.x, 0.12, TELE_POS.z); telePad.material = teleMat;
const teleRing = BABYLON.MeshBuilder.CreateTorus("teleRing", { diameter: 3.4, thickness: 0.15, tessellation: 32 }, scene);
teleRing.position.set(TELE_POS.x, 1, TELE_POS.z); teleRing.material = teleMat;
const teleParts = [telePad, teleRing];
// chamas da jetpack (aparecem embaixo da visão enquanto voa)
const jetFlames = [];
function makeFlames() { for (const dx of [-0.25, 0.25]) { const f = BABYLON.MeshBuilder.CreateCylinder("flame", { diameterTop: 0.02, diameterBottom: 0.12, height: 0.35, tessellation: 8 }, scene);
  f.material = mat("#ff9a2f", "#ff6a00"); f.parent = camera; f.position.set(dx, -0.55, 0.55); f.rotation.x = Math.PI; f.isVisible = false; jetFlames.push(f); } }
// física: corda, escada e trilhos do elevador são sólidos (não dá pra atravessar)
// quais peças de subida estão no quarto: no jogo, só a mais nova (comprou a próxima, a anterior some; a jetpack é upgrade do personagem, fora da subida);
// no ?teste, todas as já compradas ficam (pra testar cada uma). Corda e escada ocupam o mesmo lugar: a escada substitui a corda sempre.
const climbHas = {
  rope:   () => S.lv.climb === 0,
  ladder: () => TEST ? S.lv.climb >= 1 : S.lv.climb === 1,
  elev:   () => TEST ? S.lv.climb >= 2 : S.lv.climb === 2,
  tramp:  () => TEST ? S.lv.climb >= 3 : S.lv.climb === 3,
  tele:   () => S.lv.climb >= 4,
};
const ropeUsable = () => climbHas.rope() || climbHas.ladder();
solid(BED.w / 2 + 0.45, BED.w / 2 + 0.75, ROPE_Z - 0.8, ROPE_Z + 0.8, climbHas.rope);
solid(BED.w / 2 + 0.55, BED.w / 2 + 0.85, ROPE_Z - 1.05, ROPE_Z + 1.05, climbHas.ladder);
for (const [dx, dz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) solid(ELEV_X + dx - 0.15, ELEV_X + dx + 0.15, ROPE_Z + dz - 0.15, ROPE_Z + dz + 0.15, climbHas.elev);
function applyClimbVisuals() {
  ropeParts.forEach(m => m.setEnabled(climbHas.rope()));
  ladderParts.forEach(m => m.setEnabled(climbHas.ladder()));
  elevParts.forEach(m => m.setEnabled(climbHas.elev()));
  trampParts.forEach(m => m.setEnabled(climbHas.tramp()));
  teleParts.forEach(m => m.setEnabled(climbHas.tele()));
}

// jogador (bonequinho)
const player = BABYLON.MeshBuilder.CreateCapsule("player", { height: 1.1, radius: 0.3 }, scene);
player.material = mat("#38bdf8");
player.position.set(BED.w / 2 - 4, BED.top + 0.55, ROPE_Z + 3);
const cap = BABYLON.MeshBuilder.CreateCylinder("cap", { diameter: 0.5, height: 0.15 }, scene);
cap.parent = player; cap.position.y = 0.5; cap.material = mat("#f43f5e");
const bag = BABYLON.MeshBuilder.CreateBox("bag", { width: 0.4, height: 0.45, depth: 0.25 }, scene);
bag.parent = player; bag.position.set(0, 0.05, -0.3); bag.material = mat("#a16207");
shadows.addShadowCaster(player);
const radiusRing = BABYLON.MeshBuilder.CreateTorus("ring", { diameter: 2, thickness: 0.04, tessellation: 48 }, scene);
radiusRing.material = mat("#facc15", "#facc15");

// Giobozo (baseado nas fotos): cabelo bagunçado, barba, headset rosa, camisa vermelha de futebol americano
// "AMÉRICA Grandes Corredores" 63 (brincadeira, sem escudo nem patrocinador), bermuda azul-marinho
const gio = new BABYLON.TransformNode("gio", scene);
const skin = mat("#e2b393"), red = mat("#c8191f"), navy = mat("#1a2238"), dark = mat("#17171a");
const hairMat = mat("#2a1c14"), beardMat = mat("#2f2018"), pink = mat("#ff4f9a"), shirtWhite = mat("#f5f5f2");
const part = (mesh, x, y, z, m) => { mesh.parent = gio; mesh.position.set(x, y, z); mesh.material = m; shadows.addShadowCaster(mesh); return mesh; };
// camisa: textura com frente e costas
const shirtTex = new BABYLON.DynamicTexture("shirtTex", { width: 1024, height: 512 }, scene);
{
  const g = shirtTex.getContext();
  g.fillStyle = "#c8191f"; g.fillRect(0, 0, 1024, 512);
  const num = (x, y, size) => {
    g.font = `900 ${size}px "Arial Black", Impact, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineJoin = "round"; g.lineWidth = size * 0.1; g.strokeStyle = "#ffffff"; g.strokeText("63", x, y);
    g.fillStyle = "#ffffff"; g.fillText("63", x, y);
    g.lineWidth = size * 0.025; g.strokeStyle = "#c8191f"; g.strokeText("63", x, y);
  };
  // frente (metade esquerda da textura)
  g.fillStyle = "#ffffff"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = '900 34px "Arial Black", sans-serif'; g.fillText("AMÉRICA", 256, 190);
  g.font = 'italic 900 50px "Trebuchet MS", "Arial Black", sans-serif'; g.fillText("Grandes Corredores", 256, 236);
  num(256, 375, 190);
  // costas (metade direita)
  g.fillStyle = "#ffffff"; g.font = '900 52px "Arial Black", sans-serif'; g.fillText("GIOBOZO", 768, 110);
  num(768, 300, 270);
  shirtTex.update();
}
const shirtMat = new BABYLON.StandardMaterial("shirtMat", scene); shirtMat.diffuseTexture = shirtTex; shirtMat.specularColor = new BABYLON.Color3(0.15, 0.15, 0.15);
// faceUV: 0 = frente (+z, pra onde ele olha), 1 = costas, resto vermelho liso
const RED_UV = new BABYLON.Vector4(0.49, 0.9, 0.51, 0.95);
const torso = BABYLON.MeshBuilder.CreateBox("torso", { width: 5.4, height: 5.6, depth: 3.8, faceUV: [
  new BABYLON.Vector4(0.5, 1, 0, 0), new BABYLON.Vector4(1, 1, 0.5, 0), RED_UV, RED_UV, RED_UV, RED_UV] }, scene);
part(torso, 0, 6.8, 0, shirtMat);
// gola V branca + camiseta preta por baixo
part(BABYLON.MeshBuilder.CreateBox("under", { width: 1.8, height: 0.9, depth: 0.2 }, scene), 0, 9.05, 1.82, dark);
for (const s of [-1, 1]) part(BABYLON.MeshBuilder.CreateBox("collar", { width: 0.45, height: 1.9, depth: 0.25 }, scene), s * 0.55, 8.85, 1.92, shirtWhite).rotation.z = s * -0.55;
part(BABYLON.MeshBuilder.CreateCylinder("neck", { diameter: 1.9, height: 0.8 }, scene), 0, 9.8, 0.1, dark);
// ombros e braços: manga vermelha, manga preta por baixo, antebraço, mão
for (const s of [-1, 1]) {
  part(BABYLON.MeshBuilder.CreateSphere("shoulder", { diameter: 2.6, segments: 10 }, scene), s * 2.8, 8.6, 0, red);
  part(BABYLON.MeshBuilder.CreateCylinder("sleeve", { diameter: 2.2, height: 2 }, scene), s * 3.3, 7.6, 0, red).rotation.z = s * 0.25;
  part(BABYLON.MeshBuilder.CreateCylinder("sleeveB", { diameter: 1.7, height: 1.4 }, scene), s * 3.65, 6.2, 0, dark).rotation.z = s * 0.2;
  part(BABYLON.MeshBuilder.CreateCylinder("arm", { diameter: 1.35, height: 2.8 }, scene), s * 3.95, 4.3, 0.2, skin).rotation.z = s * 0.12;
  part(BABYLON.MeshBuilder.CreateSphere("hand", { diameter: 1.4, segments: 8 }, scene), s * 4.1, 2.7, 0.3, skin);
}
// bermuda, pernas, tênis
part(BABYLON.MeshBuilder.CreateBox("hips", { width: 5, height: 1.4, depth: 3.4 }, scene), 0, 3.8, 0, navy);
for (const s of [-1, 1]) {
  part(BABYLON.MeshBuilder.CreateCylinder("short", { diameter: 2.3, height: 1.9 }, scene), s * 1.2, 2.6, 0, navy);
  part(BABYLON.MeshBuilder.CreateCylinder("calf", { diameter: 1.4, height: 1.6 }, scene), s * 1.2, 1, 0, skin);
  part(BABYLON.MeshBuilder.CreateBox("shoe", { width: 1.5, height: 0.6, depth: 2.4 }, scene), s * 1.2, 0.3, 0.3, dark);
}
// cabeça, barba cheia, cabelo bagunçado
const head = part(BABYLON.MeshBuilder.CreateSphere("head", { diameter: 3.1, segments: 16 }, scene), 0, 11.6, 0.1, skin);
head.scaling.set(1, 1.08, 0.98);
part(BABYLON.MeshBuilder.CreateSphere("beard", { diameter: 3.25, segments: 14 }, scene), 0, 10.55, 0.15, beardMat).scaling.set(1.02, 0.55, 1.02);
part(BABYLON.MeshBuilder.CreateBox("lips", { width: 0.9, height: 0.28, depth: 0.2 }, scene), 0, 10.75, 1.66, mat("#b9756a"));
part(BABYLON.MeshBuilder.CreateSphere("nose", { diameter: 0.6, segments: 8 }, scene), 0, 11.55, 1.6, skin).scaling.set(1, 1.1, 0.8);
for (const s of [-1, 1]) {
  part(BABYLON.MeshBuilder.CreateBox("eye", { width: 0.5, height: 0.16, depth: 0.1 }, scene), s * 0.58, 11.9, 1.5, dark);        // olho meio fechado
  part(BABYLON.MeshBuilder.CreateBox("brow", { width: 0.65, height: 0.14, depth: 0.1 }, scene), s * 0.6, 12.2, 1.47, hairMat).rotation.z = s * -0.1;
}
part(BABYLON.MeshBuilder.CreateSphere("hairCap", { diameter: 3.25, segments: 14, slice: 0.5 }, scene), 0, 12.25, -0.1, hairMat);
for (let i = 0; i < 10; i++) {
  const a = i * 0.63, r = 0.4 + (i % 3) * 0.45;
  part(BABYLON.MeshBuilder.CreateSphere("curl", { diameter: 0.9 + (i % 2) * 0.4, segments: 6 }, scene), Math.cos(a) * r, 13.35 + (i % 2) * 0.2, Math.sin(a) * r * 0.8 + 0.2, hairMat);
}
part(BABYLON.MeshBuilder.CreateSphere("fringe", { diameter: 1.2, segments: 6 }, scene), 0.3, 12.9, 1.15, hairMat).scaling.set(1.3, 0.6, 0.7);
// headset rosa
const arc = []; for (let k = 0; k <= 20; k++) { const t = Math.PI * k / 20; arc.push(new BABYLON.Vector3(Math.cos(t) * 1.78, 11.8 + Math.sin(t) * 1.9, -0.1)); }
part(BABYLON.MeshBuilder.CreateTube("headband", { path: arc, radius: 0.2, tessellation: 8 }, scene), 0, 0, 0, pink);
for (const s of [-1, 1]) part(BABYLON.MeshBuilder.CreateCylinder("earcup", { diameter: 1.5, height: 0.7 }, scene), s * 1.75, 11.6, 0, pink).rotation.z = Math.PI / 2;
gio.position.copyFrom(DOOR_POS); gio.scaling.setAll(GIO_SCALE);
const belly = new BABYLON.TransformNode("belly", scene); belly.parent = gio; belly.position.set(0, 5.8, 2.0);   // ponto da barriga (pra cena final)

// sombra do Giobozo chegando: mancha escura comprida à frente dele, e o quarto escurece quando ele está perto
const gioShadowMat = mat("#000000"); gioShadowMat.alpha = 0.5; gioShadowMat.disableLighting = true;
const gioShadow = BABYLON.MeshBuilder.CreateDisc("gioShadow", { radius: 1, tessellation: 48 }, scene);
gioShadow.rotation.x = Math.PI / 2; gioShadow.material = gioShadowMat;
const BASE_HEMI = 0.75, BASE_SUN = 0.6;
function updateGioShadow() {
  const dir = BEDSIDE_POS.subtract(DOOR_POS); dir.y = 0; dir.normalize();
  const len = 45 + gioWalk * 95;                                   // a sombra vai esticando pela cama conforme ele chega
  gioShadow.position.set(gio.position.x + dir.x * len * 0.7, 0.12, gio.position.z + dir.z * len * 0.7);
  gioShadow.rotation.y = Math.atan2(dir.x, dir.z);
  gioShadow.scaling.set(46, len, 1);   // depois do rotation.x, o eixo y do disco vira o comprimento no chão
  gioShadowMat.alpha = 0.4 + 0.3 * gioWalk;                         // e vai ficando mais escura
  const dark = 1 - 0.5 * gioWalk;
  hemi.intensity = BASE_HEMI * dark; sun.intensity = BASE_SUN * dark;
}

// faca (modelo base). A montanha usa "thin instances": milhares de facas num desenho só.
// faca de cozinha: lâmina com ponta, guarda de metal, cabo redondo com rebites
const steel = mat("#dfe5ec", "#4a525c"); steel.specularColor = new BABYLON.Color3(1, 1, 1); steel.specularPower = 64;
const guardMat = mat("#7b8591", "#2a2f36");
const handleMat = mat("#e11d48", "#4a0716");
const rivetMat = mat("#f5d37a", "#6b5210");
function buildKnife(name, bladeM, handleM, rivetM) {
  const blade = BABYLON.MeshBuilder.CreateBox("blade", { width: 0.13, height: 0.022, depth: 0.52 }, scene);
  blade.position.set(0.008, 0, 0.17); blade.material = bladeM;
  const tip = BABYLON.MeshBuilder.CreateCylinder("tip", { diameter: 0.26, height: 0.022, tessellation: 3 }, scene);
  tip.rotation.y = Math.PI / 2; tip.scaling.set(1, 1, 0.5); tip.position.set(0.03, 0, 0.47); tip.material = bladeM;
  const spine = BABYLON.MeshBuilder.CreateBox("spine", { width: 0.018, height: 0.03, depth: 0.5 }, scene);
  spine.position.set(-0.058, 0, 0.17); spine.material = guardMat;
  const guard = BABYLON.MeshBuilder.CreateBox("guard", { width: 0.16, height: 0.06, depth: 0.04 }, scene);
  guard.position.z = -0.1; guard.material = guardMat;
  const handle = BABYLON.MeshBuilder.CreateCylinder("handle", { diameterTop: 0.07, diameterBottom: 0.085, height: 0.32, tessellation: 6 }, scene);
  handle.rotation.x = Math.PI / 2; handle.scaling.set(1.15, 1, 0.75); handle.position.z = -0.27; handle.material = handleM;
  const rivets = [-0.2, -0.29, -0.37].map(z => { const r = BABYLON.MeshBuilder.CreateBox("rv", { size: 0.028 }, scene); r.position.set(0, 0.03, z); r.material = rivetM; return r; });
  const m = BABYLON.Mesh.MergeMeshes([blade, tip, spine, guard, handle, ...rivets], true, true, undefined, false, true);
  m.name = name; m.alwaysSelectAsActiveMesh = true;
  return m;
}
// tipos de faca: valor (x), chance, visual. A dourada brilha um pouco no meio da pilha.
const goldMat = mat("#f5c542", "#5a4106"); goldMat.specularColor = new BABYLON.Color3(1, 0.9, 0.5); goldMat.specularPower = 48;
const blueMat = mat("#2563eb", "#0b1e4a"), purpleMat = mat("#9333ea", "#2e0a4d"), goldHandleMat = mat("#111114", "#000000");
const KTYPES = [
  { name: "comum",   mult: 1, chance: 0,      mesh: buildKnife("knife",  steel,   handleMat, rivetMat) },
  { name: "azul",    mult: 2, chance: 0.04,   mesh: buildKnife("knifeB", steel,   blueMat, rivetMat) },
  { name: "roxa",    mult: 3, chance: 0.01,   mesh: buildKnife("knifeP", steel,   purpleMat, rivetMat) },
  { name: "dourada", mult: 5, chance: 0.002,  mesh: buildKnife("knifeG", goldMat, goldHandleMat, goldMat) },
];
// ---- SKINS DE FACA: o visual da faca fica todo aqui. Pra trocar pela faca final, é só mexer/adicionar uma skin. ----
// d = cor, e = brilho próprio, s = brilho de reflexo (0 = fosco), sp = dureza do reflexo
const KNIFE_SKINS = {
  cores: {   // visual original, colorido
    steel: { d: "#dfe5ec", e: "#4a525c", s: 1, sp: 64 }, guard: { d: "#7b8591", e: "#2a2f36", s: 0.1 },
    handle: { d: "#e11d48", e: "#4a0716", s: 0.1 }, rivet: { d: "#f5d37a", e: "#6b5210", s: 0.1 },
    blue: { d: "#2563eb", e: "#0b1e4a", s: 0.1 }, purple: { d: "#9333ea", e: "#2e0a4d", s: 0.1 },
    gold: { d: "#f5c542", e: "#735208", s: 1, sp: 48 }, goldHandle: { d: "#111114", e: "#000000", s: 0.1 },
  },
  leve: {    // pra live: fosco, tons sóbrios e pouco contraste (o encoder gasta bem menos bitrate)
    steel: { d: "#8b929b", e: "#2a2e34", s: 0 }, guard: { d: "#646c76", e: "#20242a", s: 0 },
    handle: { d: "#6a4a50", e: "#1c1216", s: 0 }, rivet: { d: "#7a6a60", e: "#1c1814", s: 0 },
    blue: { d: "#46689f", e: "#121c32", s: 0 }, purple: { d: "#71509c", e: "#1f1431", s: 0 },
    gold: { d: "#c2a04a", e: "#3a2e10", s: 0 }, goldHandle: { d: "#2b2b30", e: "#0a0a0c", s: 0 },
  },
};
const KNIFE_MATS = { steel, guard: guardMat, handle: handleMat, rivet: rivetMat, blue: blueMat, purple: purpleMat, gold: goldMat, goldHandle: goldHandleMat };
let knifeSkin = "";
function applyKnifeSkin(name) {
  if (name === knifeSkin || !KNIFE_SKINS[name]) return; knifeSkin = name;
  for (const [k, m] of Object.entries(KNIFE_MATS)) {
    const c = KNIFE_SKINS[name][k];
    m.diffuseColor = BABYLON.Color3.FromHexString(c.d); m.emissiveColor = BABYLON.Color3.FromHexString(c.e);
    m.specularColor = new BABYLON.Color3(c.s, c.s, c.s); if (c.sp) m.specularPower = c.sp;
  }
}
const SKIN_ATUAL = "leve";            // skin usada por todo mundo, o tempo todo (troque aqui por "cores" ou pela skin final)
applyKnifeSkin(SKIN_ATUAL);
const knifeBase = KTYPES[0].mesh;
const flyBase = knifeBase.clone("fly"); flyBase.isVisible = false;   // facas voando até você
const flyBases = KTYPES.map((t, i) => { if (i === 0) return flyBase; const f = t.mesh.clone("fly" + i); f.isVisible = false; return f; });
// tipo de cada faca: sorteado pela posição dela na cama (sempre o mesmo pra mesma posição)
function rollType(c, k, f = 1) {
  let h = (c * 73856093) ^ (k * 19349663) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); h ^= h >>> 15;
  const u = (h >>> 0) / 4294967296;
  const c3 = KTYPES[3].chance * f, c2 = KTYPES[2].chance * f, c1 = KTYPES[1].chance * f;
  if (u < c3) return 3;
  if (u < c3 + c2) return 2;
  if (u < c3 + c2 + c1) return 1;
  return 0;
}

// câmera
// primeira pessoa, na altura de uma formiga: a cama vira um continente
const KNIFE_SCALE = 1.5;     // tamanho das facas da pilha e das que voam (era 1.6; só um pouquinho menor)
const EYE = 1.5;
const BED_UNDER = BED.top - 8;     // altura de baixo da estrutura da cama (o vão embaixo dela vai do chão até aqui)    // olho a 1,2 do colchão: bichinho pequeno numa cama gigante
const camera = new BABYLON.UniversalCamera("cam", player.position.add(new BABYLON.Vector3(0, EYE, 0)), scene);
camera.setTarget(new BABYLON.Vector3(0, BED.top + 6, 6));
camera.fov = 1.15; camera.minZ = 0.03;
camera.angularSensibility = 2500;
camera.inputs.removeByType("FreeCameraKeyboardMoveInput");
camera.inputs.removeByType("FreeCameraTouchInput");
camera.inputs.removeByType("FreeCameraMouseInput");
camera.attachControl(canvas, true);
// mexeu o mouse, a câmera vira (travado ou não). Clique pega faca.
const OPT = Object.assign({ sens: 1, vol: 0.8 }, (() => { try { return JSON.parse(localStorage.getItem("facas-opcoes")) || {}; } catch { return {}; } })());
const SENS = () => 0.0025 * OPT.sens;
window.addEventListener("mousemove", e => {
  const locked = document.pointerLockElement === canvas;
  if (!locked && e.target !== canvas) return;            // em cima da loja não vira
  if (menu) return;
  camera.rotation.y += e.movementX * SENS();
  camera.rotation.x = BABYLON.Scalar.Clamp(camera.rotation.x + e.movementY * SENS(), -1.3, 1.3);
});
let mouseHeld = false;
canvas.addEventListener("mousedown", () => { if (menu) return; mouseHeld = true; grabCd = Math.max(grabCd, grabCdNow()); });
window.addEventListener("mouseup", () => { mouseHeld = false; });
function lockMouse() { if (document.pointerLockElement !== canvas) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch {} } }
canvas.addEventListener("click", () => {
  if (menu) return;
  if (document.pointerLockElement !== canvas) { lockMouse(); return; }   // clique só volta o mouse, não pega faca
  handGrab();
});
// o próprio corpo não aparece pra câmera
for (const m of [player, cap, bag]) m.isVisible = false;

// ---------- mão em primeira pessoa ----------
const skinMat = mat("#e0a878"), sleeveMat = mat("#2563eb");
// ---- corpo: duas pernas simples que aparecem quando você olha pra baixo (dá noção de altura e de escala) ----
const BODY_ON = true, BODY_FWD = 0.0;     // BODY_FWD: o quanto as pernas ficam à frente do olho (0 = bem embaixo de você)
const bodyRoot = new BABYLON.TransformNode("body", scene);
const pantsMat = mat("#34425e"), shoeMat = mat("#1d1d22");
const legs = [-1, 1].map(sx => {
  const hip = new BABYLON.TransformNode("hip", scene); hip.parent = bodyRoot; hip.position.set(sx * 0.2, 0.74, 0);
  const leg = BABYLON.MeshBuilder.CreateBox("leg", { width: 0.15, height: 0.74, depth: 0.17 }, scene); leg.parent = hip; leg.position.y = -0.37; leg.material = pantsMat;
  const foot = BABYLON.MeshBuilder.CreateBox("foot", { width: 0.17, height: 0.1, depth: 0.32 }, scene); foot.parent = hip; foot.position.set(0, -0.68, 0.07); foot.material = shoeMat;
  for (const m of [leg, foot]) { m.isPickable = false; m.alwaysSelectAsActiveMesh = true; }
  return hip;
});
let bodyPhase = 0, bodyLast = new BABYLON.Vector3();
function updateBody(dt) {
  const ver = BODY_ON && started && !S.over && pmode !== "rope" && pmode !== "elev" && pmode !== "jet" && pmode !== "fly" && !menu;
  bodyRoot.setEnabled(ver); if (!ver) return;
  const yaw = camera.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
  bodyRoot.position.set(player.position.x + fx * BODY_FWD, player.position.y - 0.55 + 0.04, player.position.z + fz * BODY_FWD);
  bodyRoot.rotation.y = yaw;
  const sp = Math.hypot(player.position.x - bodyLast.x, player.position.z - bodyLast.z) / Math.max(dt, 1e-4); bodyLast.copyFrom(player.position);
  const mov = Math.min(1, sp / 6); bodyPhase += Math.min(sp, 30) * dt * 0.9;
  legs[0].rotation.x = Math.sin(bodyPhase) * 0.55 * mov; legs[1].rotation.x = -Math.sin(bodyPhase) * 0.55 * mov;
}
const hand = new BABYLON.TransformNode("hand", scene); hand.parent = camera;
const HAND_REST = new BABYLON.Vector3(0.34, -0.3, 0.75);
hand.position.copyFrom(HAND_REST); hand.rotation.set(0.3, -0.35, 0);
const handParts = [];
const hp = (m, x, y, z, mt) => { m.parent = hand; m.position.set(x, y, z); m.material = mt; m.renderingGroupId = 1; handParts.push(m); return m; };
hp(BABYLON.MeshBuilder.CreateBox("palm", { width: 0.13, height: 0.045, depth: 0.14 }, scene), 0, 0, 0, skinMat);
for (let i = 0; i < 4; i++) hp(BABYLON.MeshBuilder.CreateBox("fing", { width: 0.026, height: 0.03, depth: 0.09 }, scene), -0.048 + i * 0.032, 0.005, 0.11, skinMat).rotation.x = 0.5;
hp(BABYLON.MeshBuilder.CreateBox("thumb", { width: 0.03, height: 0.03, depth: 0.07 }, scene), -0.08, 0, 0.03, skinMat).rotation.y = 0.7;
hp(BABYLON.MeshBuilder.CreateCylinder("sleeve", { diameter: 0.1, height: 0.5 }, scene), 0, -0.01, -0.3, sleeveMat).rotation.x = Math.PI / 2;
const heldKnife = flyBase.createInstance("held"); heldKnife.parent = hand; heldKnife.isVisible = true;
heldKnife.position.set(0, 0.04, 0.12); heldKnife.rotation.set(0, 0.2, 0.15); heldKnife.scaling.setAll(0.45);
heldKnife.renderingGroupId = 1;
scene.setRenderingAutoClearDepthStencil(1, true);   // a mão é desenhada por cima de tudo
let handAnim = 0, handTarget = new BABYLON.Vector3(), handBob = 0;
function reachTo(worldPos) {
  BABYLON.Vector3.TransformCoordinatesToRef(worldPos, camera.getViewMatrix(), handTarget);
  const len = handTarget.length(); if (len > 1.3) handTarget.scaleInPlace(1.3 / len);   // estica até onde dá
  handAnim = 0.001;
}
function updateHand(dt) {
  heldKnife.isVisible = handAnim >= 0.5 && handAnim < 1.2;   // só na mão enquanto pega; depois vai pra mochila
  handBob += dt * (keys.w || keys.a || keys.s || keys.d ? 9 : 2);
  const bob = new BABYLON.Vector3(Math.sin(handBob) * 0.012, Math.abs(Math.cos(handBob)) * 0.015, 0);
  if (handAnim > 0) {
    handAnim += dt / 0.3;
    if (handAnim < 1) {                                   // estica até a faca e volta
      const t = handAnim < 0.5 ? handAnim * 2 : (1 - handAnim) * 2;
      BABYLON.Vector3.LerpToRef(HAND_REST, handTarget, Math.max(0, t), hand.position);
    } else {                                              // desce pra guardar na mochila
      const t = Math.sin(Math.min(1, (handAnim - 1) / 0.45) * Math.PI);
      hand.position.set(HAND_REST.x + t * 0.1, HAND_REST.y - t * 0.45, HAND_REST.z - t * 0.25);
    }
    if (handAnim >= 1.45) handAnim = 0;
  } else hand.position.copyFrom(HAND_REST.add(bob));
}

// som metálico "shing" ao pegar faca, e "fsss" na fornalha
function shing(pitch = 1) {
  try {
    audio = audio || new AudioContext();
    const t = audio.currentTime;
    for (const f of [2400, 3600, 5200]) {
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = "triangle"; o.frequency.setValueAtTime(f * pitch, t);
      g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(outNode()); o.start(t); o.stop(t + 0.35);
    }
  } catch {}
}
function sizzle() {
  try {
    audio = audio || new AudioContext();
    const t = audio.currentTime, len = audio.sampleRate * 0.6, buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const n = audio.createBufferSource(), f = audio.createBiquadFilter(), g = audio.createGain();
    f.type = "highpass"; f.frequency.value = 1500; g.gain.value = 0.04;   // era 0.15: fornalha mais baixinha
    n.buffer = buf; n.connect(f).connect(g).connect(outNode()); n.start(t);
  } catch {}
}
let hintT = 0;
function pop(text) {
  const el = document.getElementById("pop"); el.textContent = text;
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
}
const nearFurnace = () => pmode === "floor" && Math.hypot(player.position.x - zone.position.x, player.position.z - zone.position.z) < 3.2;
// despejo: E começa a jogar as facas da mochila na fornalha, uma por uma (só para se sair de perto)
let dumping = false, dumpAcc = 0, sizzleT = 0;
const toFurnace = [];
// mochila que aparece no chão, na sua frente, enquanto despeja
const dropBag = new BABYLON.TransformNode("dropBag", scene);
{
  const bagMat = mat("#a16207"), strapMat = mat("#5c3a0a"), inside = mat("#2a1a05");
  const add = (m, x, y, z, mt) => { m.parent = dropBag; m.position.set(x, y, z); m.material = mt; shadows.addShadowCaster(m); return m; };
  add(BABYLON.MeshBuilder.CreateBox("bagBody", { width: 0.7, height: 0.8, depth: 0.45 }, scene), 0, 0.4, 0, bagMat);
  add(BABYLON.MeshBuilder.CreateBox("bagHole", { width: 0.55, height: 0.02, depth: 0.32 }, scene), 0, 0.81, 0, inside);
  add(BABYLON.MeshBuilder.CreateBox("bagFlap", { width: 0.7, height: 0.06, depth: 0.4 }, scene), 0, 0.85, -0.38, bagMat).rotation.x = -1.1;   // tampa aberta
  add(BABYLON.MeshBuilder.CreateBox("bagPocket", { width: 0.45, height: 0.3, depth: 0.1 }, scene), 0, 0.3, 0.27, strapMat);
  for (const x of [-0.22, 0.22]) add(BABYLON.MeshBuilder.CreateBox("bagStrap", { width: 0.08, height: 0.7, depth: 0.05 }, scene), x, 0.42, -0.25, strapMat);
  dropBag.setEnabled(false); dropBag.scaling.setAll(1.4);   // mochila no chão (fornalha e rato): estava pequenininha
}
const bagTop = new BABYLON.Vector3();
const MOUTH_POS = new BABYLON.Vector3(FURNACE_POS.x - 4.3, 2.4, FURNACE_POS.z);
function depositFurnace() {
  if (dumping || phoneBusy()) return;                       // E não pausa: só sair de perto para
  if (S.carrying <= 0) { if (hintT <= 0) { toast("🎒 Mochila vazia — vai catar faca na cama", ""); hintT = 1.5; } return; }
  dumping = true; dumpAcc = 1;   // a primeira sai na hora
}
function updateDump(dt) {
  sizzleT -= dt;
  if (dumping && (!nearFurnace() || S.carrying <= 0)) {
    if (S.carrying <= 0) toast("🔥 Mochila vazia — tudo na fornalha", "good");
    dumping = false;
  }
  dropBag.setEnabled(dumping);
  if (dumping) {
    // mochila no chão, entre você e a boca da fornalha
    const dx = MOUTH_POS.x - player.position.x, dz = MOUTH_POS.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    dropBag.position.set(player.position.x + dx / d * 2.0, 0, player.position.z + dz / d * 2.0);
    dropBag.rotation.y = Math.atan2(dx, dz);
    bagTop.set(dropBag.position.x, 1.0, dropBag.position.z);
    dumpAcc += stat("dump") * dt;
    while (dumpAcc >= 1 && S.carrying > 0) {
      dumpAcc -= 1;
      const n = Math.min(1, S.carrying), t = S.bagT.pop() ?? 0, v = KTYPES[t].mult * n;
      S.carrying -= n; S.queue += n; S.queueT.push(t);    // fila da fornalha, na ordem em que entrou
      if (toFurnace.length < 40) {
        const f = flyBase.createInstance("tf"); f.isVisible = true; f.scaling.setAll(KNIFE_SCALE);
        f.position.copyFrom(bagTop);
        f.rotation.set(Math.random() * 6, Math.random() * 6, 0); f.t = 0; f.from = f.position.clone();
        toFurnace.push(f);
      }
      reachTo(bagTop);
    }
  }
  for (let i = toFurnace.length - 1; i >= 0; i--) {
    const f = toFurnace[i]; f.t += dt * 2.2;
    const t = Math.min(1, f.t);
    BABYLON.Vector3.LerpToRef(f.from, MOUTH_POS, t, f.position);
    f.position.y += Math.sin(t * Math.PI) * 2.5;          // arco no ar
    f.rotation.x += dt * 12;
    if (t >= 1) { f.dispose(); toFurnace.splice(i, 1); if (sizzleT <= 0) { sizzle(); sizzleT = 0.25; } }
  }
}
const nearPC = () => pmode === "floor" && player.position.x > DX - 26 && player.position.x < DX - 12 && Math.abs(player.position.z - DZ) < 33;
// zoom no monitor grande antes de abrir a loja
const MON_SCREEN = new BABYLON.Vector3(DX + 3.3, DTOP + 7 + 30 * 0.29, DZ + 12);
let zoomT = -1, zoomFrom = null, zoomRot = null;
function zoomToMonitor() {
  zoomT = 0; zoomFrom = camera.position.clone(); zoomRot = camera.rotation.clone();
  menu = "zoom"; releaseKeys(); mouseHeld = false; dumping = false;
}
scene.onBeforeRenderObservable.add(() => {
  if (zoomT < 0) return;
  zoomT += engine.getDeltaTime() / 1000;
  const t = Math.min(1, zoomT / 0.6), e = t * t * (3 - 2 * t);
  const end = MON_SCREEN.add(new BABYLON.Vector3(-17, 0, 0));
  BABYLON.Vector3.LerpToRef(zoomFrom, end, e, camera.position);
  const look = BABYLON.Vector3.Lerp(zoomFrom.add(camera.getDirection(BABYLON.Axis.Z)), MON_SCREEN, e);
  camera.setTarget(look);
  if (t >= 1) { zoomT = -1; menu = null; openMenu("shop"); }
});
// ---------- celular caído embaixo da cama: é a loja de upgrades (o PC agora é só cenário, com os vídeos) ----------
// esquecido ali, em pé apoiado na parede da cabeceira (a outra parede, não a do rato): topo encostado na parede, base no chão, tela pro quarto
const CELULAR = { x: -8, z: ROOM.z2, rot: 0.08, lean: 0.38 };    // lean = inclinação a partir da vertical (rad)
const cellRoot = new BABYLON.TransformNode("cellRoot", scene); cellRoot.position.set(CELULAR.x, 0, CELULAR.z); cellRoot.rotation.y = CELULAR.rot;
const cellMeshes = new Set();
(() => {
  const body = mat("#202227"), rim = mat("#8a8f98"), glass = mat("#0b0d12");
  const add = (m, x, y, z, mt, sh = true) => { m.parent = cellRoot; m.position.set(x, y, z); m.material = mt; m.receiveShadows = true; if (sh) shadows.addShadowCaster(m); cellMeshes.add(m); return m; };
  const B = (n, w, h, d, x, y, z, mt, sh) => add(BABYLON.MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene), x, y, z, mt, sh);
  B("cellRim", 2.95, 0.26, 5.75, 0, 0.13, 0, rim);                 // aro metálico
  B("cellBody", 2.85, 0.3, 5.65, 0, 0.15, 0, body);                // corpo
  B("cellGlass", 2.75, 0.02, 5.55, 0, 0.31, 0, glass, false);      // vidro da frente
  // tela acesa (fica visível no escuro embaixo da cama)
  const dt = new BABYLON.DynamicTexture("cellTex", { width: 256, height: 448 }, scene, true);
  const c = dt.getContext(); const g = c.createLinearGradient(0, 0, 0, 448); g.addColorStop(0, "#1b3a6b"); g.addColorStop(1, "#0d1a33");
  c.fillStyle = g; c.fillRect(0, 0, 256, 448);
  c.fillStyle = "#ffffff"; c.textAlign = "center"; c.font = "bold 38px sans-serif"; c.fillText("GioShop", 128, 150);
  c.font = "90px sans-serif"; c.fillText("🛒", 128, 270); c.font = "26px sans-serif"; c.fillStyle = "#cfe0ff"; c.fillText("upgrades", 128, 320); dt.update();
  const sm = new BABYLON.StandardMaterial("cellScreenMat", scene); sm.diffuseTexture = dt; sm.emissiveTexture = dt; sm.emissiveColor = new BABYLON.Color3(0.85, 0.85, 0.85); sm.specularColor = BABYLON.Color3.Black();
  const scr = BABYLON.MeshBuilder.CreatePlane("cellScreen", { width: 2.45, height: 4.35 }, scene); scr.rotation.x = Math.PI / 2; add(scr, 0, 0.325, -0.05, sm, false);
  B("cellHome", 0.75, 0.03, 0.28, 0, 0.33, 2.45, mat("#30333a"), false);       // botão de início
  B("cellEar", 0.6, 0.03, 0.08, 0, 0.33, -2.5, mat("#050506"), false);        // alto-falante de cima
  const cam = BABYLON.MeshBuilder.CreateCylinder("cellCam", { diameter: 0.16, height: 0.03, tessellation: 12 }, scene); add(cam, 0.55, 0.33, -2.5, mat("#050506"), false);
  // inclina: tela virada pro quarto, topo (alto-falante) pra cima encostado na parede; depois encaixa base no chão e topo na parede
  for (const sg of [1, -1]) {
    cellRoot.rotation.set(sg * (Math.PI / 2 - CELULAR.lean), CELULAR.rot, 0); cellRoot.position.set(CELULAR.x, 10, CELULAR.z - 5);
    cellRoot.computeWorldMatrix(true); const ear = BABYLON.Vector3.TransformCoordinates(new BABYLON.Vector3(0, 0, -2.5), cellRoot.getWorldMatrix());
    if (ear.y > 10 && ear.z > CELULAR.z - 5) break;
  }
  let minY = Infinity, maxZ = -Infinity, minZ = Infinity;
  for (const m of cellMeshes) { m.computeWorldMatrix(true); const b = m.getBoundingInfo().boundingBox; minY = Math.min(minY, b.minimumWorld.y); maxZ = Math.max(maxZ, b.maximumWorld.z); minZ = Math.min(minZ, b.minimumWorld.z); }
  cellRoot.position.y -= minY; cellRoot.position.z -= maxZ - (CELULAR.z - 0.03);
  solid(CELULAR.x - 1.6, CELULAR.x + 1.6, CELULAR.z - (maxZ - minZ) - 0.1, CELULAR.z);   // não dá pra atravessar o aparelho
})();
let cellAimT = -1, cellAimV = false;
function aimingCell() {         // só mirando no celular, a até 7 de distância
  const now = performance.now(); if (now - cellAimT < 40) return cellAimV;
  cellAimT = now; cellAimV = false;
  if (pmode !== "floor") return false;
  const hit = scene.pickWithRay(new BABYLON.Ray(camera.position, camera.getDirection(BABYLON.Axis.Z), 7), m => cellMeshes.has(m));
  cellAimV = !!(hit && hit.hit); return cellAimV;
}
const nearCell = () => pmode === "floor" && aimingCell();
function openCellShop() { releaseKeys(); mouseHeld = false; dumping = false; openMenu("shop"); }
// ---------- telefone (a cobrança por engano) ----------
// toca de vez em quando (chance por pegada) e trava tudo até atender e ouvir a ligação inteira
const PH = { x: NX, z: NZ - 1, y: NIGHT_TOP };              // em cima do criado-mudo (no tampo de vidro)
const PH_SCALE = 1.6;                                   // um pouco maior que antes
const PHONE_CHANCE = 0.01, PHONE_CALL = 20, PHONE_CONT = 2;   // 1% por pegada · ligação de 20 s · ferramenta contínua rola a cada 2 s
const PHONE_TXT = "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.";
const phone = { st: "idle", t: 0, ringT: 0, syl: 0, cont: 0 };
const phoneBusy = () => phone.st !== "idle";
// atende só em cima do criado-mudo, perto do telefone e mirando nele
let phAimT = -1, phAimV = false;
function aimingPhone() {
  const now = performance.now(); if (now - phAimT < 40) return phAimV;
  phAimT = now; phAimV = false;
  const hit = scene.pickWithRay(new BABYLON.Ray(camera.position, camera.getDirection(BABYLON.Axis.Z), 6), m => { for (let q = m.parent; q; q = q.parent) if (q === phoneRoot) return true; return false; });
  phAimV = !!(hit && hit.hit); return phAimV;
}
const nearPhone = () => pmode === "floor" && onTop === NIGHT_SOLID && Math.hypot(player.position.x - PH.x, player.position.z - PH.z) < 7 && aimingPhone();
solid(PH.x - 1.6, PH.x + 1.6, PH.z - 1.3, PH.z + 1.3, undefined, PH.y + 1.9, PH.y);   // o telefone é sólido em cima do criado-mudo
const phoneRoot = new BABYLON.TransformNode("phoneRoot", scene); phoneRoot.position.set(PH.x, PH.y, PH.z); phoneRoot.scaling.setAll(PH_SCALE); phoneRoot.rotation.y = -Math.PI / 2;   // teclado virado pro quarto, igual às gavetas
const phoneLamp = mat("#3a0a0a");
let phoneHandset;
(() => {
  const red = mat("#b3121a"), blk = mat("#15151a"), cream = mat("#e8e2d0");
  const add = (m, x, y, z, mt) => { m.parent = phoneRoot; m.position.set(x, y, z); m.material = mt; m.receiveShadows = true; shadows.addShadowCaster(m); return m; };
  const B = (w, h, d, x, y, z, mt) => add(BABYLON.MeshBuilder.CreateBox("ph", { width: w, height: h, depth: d }, scene), x, y, z, mt);
  B(1.5, 0.7, 1.9, 0, 0.35, 0, red);                                     // base
  B(0.9, 0.12, 1.0, -0.2, 0.74, 0, blk).rotation.z = 0.25;                // plaquinha do teclado
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) B(0.14, 0.05, 0.16, -0.32 - i * 0.0, 0.83, -0.4 + j * 0.27, cream).position.x = -0.5 + i * 0.22;
  const hs = new BABYLON.TransformNode("phoneHandset", scene); hs.parent = phoneRoot; hs.position.set(0.38, 0.95, 0); phoneHandset = hs;
  const part = (m, x, y, z) => { m.parent = hs; m.position.set(x, y, z); m.material = blk; shadows.addShadowCaster(m); return m; };
  part(BABYLON.MeshBuilder.CreateBox("phg", { width: 0.28, height: 0.2, depth: 1.5 }, scene), 0, 0.12, 0);
  part(BABYLON.MeshBuilder.CreateBox("phe1", { width: 0.4, height: 0.5, depth: 0.5 }, scene), 0, 0, 0.78);
  part(BABYLON.MeshBuilder.CreateBox("phe2", { width: 0.4, height: 0.5, depth: 0.5 }, scene), 0, 0, -0.78);
  const lamp = BABYLON.MeshBuilder.CreateSphere("phLamp", { diameter: 0.2, segments: 8 }, scene); add(lamp, -0.55, 0.78, 0.8, phoneLamp);
})();
// avisos na tela: faixa em cima do alerta, balão de texto embaixo, 📞 flutuando em cima do aparelho
const phoneTag = document.createElement("div"); phoneTag.id = "phoneTag"; document.getElementById("statusCol").appendChild(phoneTag);
const phoneMark = document.createElement("div"); phoneMark.id = "phoneMark"; phoneMark.textContent = "📞"; document.body.appendChild(phoneMark);
const phoneBubble = document.createElement("div"); phoneBubble.id = "phoneBubble";
phoneBubble.innerHTML = `<div class="who">📞 Alô?</div><div class="txt"></div><div class="bar"><i></i></div>`; document.body.appendChild(phoneBubble);
const phoneTxt = phoneBubble.querySelector(".txt"), phoneBar = phoneBubble.querySelector(".bar i");
const PHONE_MARK_POS = new BABYLON.Vector3(PH.x, PH.y + 4.5, PH.z);
function phoneCtx() { audio = audio || new AudioContext(); return audio; }
function phoneBell() {                                  // "trrrrring": dois tons alternando rápido
  try {
    const a = phoneCtx(), t = a.currentTime, d = Math.hypot(player.position.x - PH.x, player.position.z - PH.z);
    const v = Math.max(0.3, Math.min(1, 1.4 - d / 140)) * 0.16;
    const o = a.createOscillator(), g = a.createGain(); o.type = "square";
    for (let i = 0; i < 18; i++) o.frequency.setValueAtTime(i % 2 ? 1250 : 950, t + i * 0.045);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.setValueAtTime(v, t + 0.78); g.gain.linearRampToValueAtTime(0.0001, t + 0.84);
    const f = a.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2600;
    o.connect(f).connect(g).connect(outNode()); o.start(t); o.stop(t + 0.86);
  } catch {}
}
const VOWELS = [[700, 1100], [500, 1500], [350, 2300], [450, 800], [600, 1700]];
function phoneBla() {                                   // uma "sílaba" de murmúrio: blá, blé, blu...
  try {
    const a = phoneCtx(), t = a.currentTime, dur = 0.11 + Math.random() * 0.12, f0 = 105 + Math.random() * 55;
    const o = a.createOscillator(); o.type = "sawtooth"; o.frequency.setValueAtTime(f0 * 1.12, t); o.frequency.linearRampToValueAtTime(f0, t + dur);
    const g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.025); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const [f1, f2] = VOWELS[Math.floor(Math.random() * VOWELS.length)];
    for (const [fc, q, gn] of [[f1, 5, 1], [f2, 7, 0.55]]) {
      const b = a.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = fc; b.Q.value = q;
      const gg = a.createGain(); gg.gain.value = gn; o.connect(b).connect(gg).connect(g);
    }
    const out = a.createGain(); out.gain.value = 0.55; g.connect(out).connect(outNode()); o.start(t); o.stop(t + dur + 0.02);
  } catch {}
}
function phoneRing(force = false) {          // force: só o botão de teste (ignora dívida paga)
  if ((S.lv.debt > 0 && !force) || phone.st !== "idle" || S.over || gioPhase !== "away") return;
  phone.st = "ring"; phone.t = 0; phone.ringT = 0;
  dumping = false; healing = false; mouseHeld = false; selling = false; taking = false;     // larga tudo o que estava fazendo
  toast("📞 O telefone tá tocando! Vai atender, ele fica em cima do criado-mudo", "bad");
}
const phoneRoll = () => { if (Math.random() < PHONE_CHANCE) phoneRing(); };
function phoneContinuous(sec) { phone.cont += sec; while (phone.cont >= PHONE_CONT) { phone.cont -= PHONE_CONT; phoneRoll(); } }   // ímã/aspirador: uma chance a cada 2 s puxando faca
function phoneAnswer() { phone.st = "call"; phone.t = 0; phone.syl = 0; toast("📞 Alô?", "good"); }
function phoneHangUp() { phone.st = "idle"; phone.t = 0; toast("📞 Chamada encerrada. Pode voltar ao trabalho", "good"); }
function updatePhone(dt) {
  const ring = phone.st === "ring", call = phone.st === "call";
  phoneTag.classList.toggle("on", ring || call);
  if (ring) phoneTag.textContent = nearPhone() ? "📞 Tocando! Aperta E pra atender" : "📞 Telefone tocando! Vai atender (em cima do criado-mudo)";
  else if (call) phoneTag.textContent = `📞 Na ligação... ${Math.max(0, Math.ceil(PHONE_CALL - phone.t))}s`;
  phoneBubble.classList.toggle("on", call);
  let wob = 0;
  if (ring) {
    phone.t += dt; phone.ringT -= dt;
    if (phone.ringT <= 0) { phone.ringT = 1.7; phoneBell(); }
    wob = Math.sin(phone.t * 48);
    phoneLamp.emissiveColor.set(Math.sin(phone.t * 9) > 0 ? 1 : 0.1, 0.05, 0.05);
  } else {
    phoneLamp.emissiveColor.set(call ? 0.1 : 0, call ? 0.9 : 0, call ? 0.2 : 0);
    if (call) {
      phone.t += dt; phone.syl -= dt;
      if (phone.syl <= 0) { phone.syl = 0.16 + Math.random() * 0.28; phoneBla(); }
      const w = PHONE_TXT.split(" "), n = Math.ceil(w.length * Math.min(1, phone.t / (PHONE_CALL * 0.9)));
      phoneTxt.textContent = w.slice(0, n).join(" "); phoneBar.style.width = Math.min(100, phone.t / PHONE_CALL * 100) + "%";
      if (phone.t >= PHONE_CALL) phoneHangUp();
    }
  }
  phoneRoot.rotation.z = wob * 0.035; phoneRoot.position.y = PH.y + Math.abs(wob) * 0.05;
  phoneHandset.position.y = 0.95 + (ring ? Math.abs(Math.sin(phone.t * 48 + 1)) * 0.07 : call ? 0.25 : 0);
  const mp = ring ? projectTo(PHONE_MARK_POS) : null;
  phoneMark.style.display = mp && !mp.behind ? "block" : "none";
  if (mp) { phoneMark.style.left = mp.x + "px"; phoneMark.style.top = mp.y + Math.sin(performance.now() / 120) * 6 + "px"; }
}

// ---------- barras de aço e o rato mafioso (a fornalha entrega barras, o rato troca por dinheiro) ----------
const RAT_RATE = 1;             // 1 de valor de barra = 1 de dinheiro (o Raphael ainda vai balancear a economia)
const TRAY_POS = new BABYLON.Vector3(FURNACE_POS.x - 0.5, 0, FURNACE_POS.z + 6);     // bandeja na porta do lado esquerdo da fornalha
const RAT_X = ROOM.x1;          // o buraco fica na parede do armário, embaixo da cama
const steelMat = mat("#aab4c0"); steelMat.specularColor = new BABYLON.Color3(0.7, 0.7, 0.75);
const woodMat = mat("#8a5a2b"), woodDark = mat("#5e3b1a");
let trayPlate;
{ // porta de saída da fornalha (lado esquerdo, olhando de frente pra boca) + bandeja
  box("outDoor", 3.2, 3.2, 0.25, FURNACE_POS.x - 0.5, 2.2, FURNACE_POS.z + 3.05, mat("#17171b"), false);
  box("outSlit", 2.2, 0.35, 0.3, FURNACE_POS.x - 0.5, 1.2, FURNACE_POS.z + 3.1, mat("#ff7a2a", "#ff5a1f"), false);
  trayPlate = box("outTray", 4.4, 0.35, 3.2, TRAY_POS.x, 0.18, TRAY_POS.z, mat("#5b6068"));
}
const trayBars = [];
const BARS_PER_VISUAL = 50, TRAY_MAX = 96;     // cada barra desenhada na bandeja vale 50 barras de verdade (arredonda pra cima: com 1 já aparece 1)
for (let i = 0; i < TRAY_MAX; i++) {
  const col = i % 4, row = Math.floor(i / 4) % 2, layer = Math.floor(i / 8);
  const b = box("trayBar", 0.85, 0.3, 1.35, TRAY_POS.x + (col - 1.5) * 1.0, 0.5 + layer * 0.32, TRAY_POS.z + (row - 0.5) * 1.55, steelMat, false);
  b.isVisible = false; trayBars.push(b);
}
solid(TRAY_POS.x - 2.5, TRAY_POS.x + 2.5, TRAY_POS.z - 1.9, TRAY_POS.z + 1.9);     // a bandeja e a pilha de barras são físicas: não dá pra atravessar
// buraco em semicírculo na parede, embaixo da cama, com o rato atrás da mesa
const ratRim = BABYLON.MeshBuilder.CreateDisc("ratRim", { radius: 7.2, arc: 0.5, tessellation: 40 }, scene);
ratRim.rotation.y = Math.PI / 2; ratRim.position.set(RAT_X + 0.08, 0.01, 0); ratRim.material = mat("#5a4332"); ratRim.material.backFaceCulling = false;
const ratHole = BABYLON.MeshBuilder.CreateDisc("ratHole", { radius: 6.3, arc: 0.5, tessellation: 40 }, scene);
ratHole.rotation.y = Math.PI / 2; ratHole.position.set(RAT_X + 0.14, 0.02, 0); ratHole.material = mat("#0a0709", "#120a0d"); ratHole.material.backFaceCulling = false;
const ratRoot = new BABYLON.TransformNode("ratRoot", scene); ratRoot.position.set(RAT_X + 3.3, 0, 0); ratRoot.scaling.setAll(0.5);   // rato do tamanho certo pra mesa baixa (o jogador é minúsculo)
{ // o rato: sobretudo, gravata, chapéu de mafioso, óculos escuros e charuto (olha pra +x, pro jogador)
  const fur = mat("#8f8c96"), pink = mat("#e9a3b4"), coat = mat("#23232b"), white = mat("#f2f2f0"), blk = mat("#0b0b0e"), hatM = mat("#17171c"), band = mat("#7a1f1f");
  const put = (m, x, y, z, mt) => { m.parent = ratRoot; m.position.set(x, y, z); m.material = mt; shadows.addShadowCaster(m); return m; };
  const cyl = (d1, d2, h, x, y, z, mt) => put(BABYLON.MeshBuilder.CreateCylinder("rat", { diameterTop: d1, diameterBottom: d2, height: h, tessellation: 20 }, scene), x, y, z, mt);
  const sph = (d, sx, sy, sz, x, y, z, mt) => { const m = put(BABYLON.MeshBuilder.CreateSphere("rat", { diameter: d, segments: 12 }, scene), x, y, z, mt); m.scaling.set(sx, sy, sz); return m; };
  const bx = (w, h, d, x, y, z, mt) => put(BABYLON.MeshBuilder.CreateBox("rat", { width: w, height: h, depth: d }, scene), x, y, z, mt);
  cyl(2.6, 3.8, 4.6, 0, 2.3, 0, coat);                       // sobretudo
  bx(0.14, 2.5, 0.95, 1.42, 3.35, 0, white);                  // camisa
  bx(0.2, 1.9, 0.3, 1.46, 3.05, 0, band);                     // gravata vermelha
  for (const z of [-0.75, 0.75]) bx(0.16, 2.4, 0.6, 1.4, 3.4, z, mat("#34343f")).rotation.x = z > 0 ? -0.18 : 0.18;   // lapelas
  sph(2.7, 1.1, 1, 0.95, 0, 5.7, 0, fur);                      // cabeça
  const sn = cyl(0.2, 1.2, 1.6, 1.85, 5.55, 0, fur); sn.rotation.z = -Math.PI / 2;     // focinho
  sph(0.5, 1, 1, 1, 2.65, 5.55, 0, pink);                      // nariz
  for (const z of [-1.15, 1.15]) { sph(1.5, 0.35, 1, 1, -0.1, 6.9, z, fur); sph(1.0, 0.3, 0.8, 0.8, 0.05, 6.9, z, pink); }   // orelhas
  bx(0.25, 0.5, 2.1, 1.45, 6.05, 0, blk);                      // óculos escuros
  for (const z of [-0.6, 0.6]) bx(0.3, 0.6, 0.8, 1.48, 6.0, z, blk);
  cyl(3.9, 3.9, 0.14, 0, 6.85, 0, hatM);                       // aba do chapéu
  cyl(2.2, 2.5, 1.25, 0, 7.5, 0, hatM);                        // copa
  cyl(2.55, 2.55, 0.3, 0, 7.0, 0, band);                       // fita
  const cg = cyl(0.28, 0.28, 1.5, 2.3, 5.1, 0.45, mat("#6b4423")); cg.rotation.z = -Math.PI / 2 + 0.25;   // charuto
  sph(0.32, 1, 1, 1, 3.05, 5.3, 0.45, mat("#ff4d1f", "#ff4d1f"));   // brasa
  for (const z of [-1.5, 1.5]) { const a = cyl(0.7, 0.8, 2.6, 1.8, 3.5, z, coat); a.rotation.z = -1.4; sph(0.8, 1, 0.8, 1, 3.05, 3.4, z, pink); }   // braços e patinhas na mesa
  const tail = cyl(0.25, 0.4, 3.2, -1.6, 0.5, 1.7, pink); tail.rotation.x = 1.4;     // rabo
}
// mesa de madeira comprida na frente do rato, com pilhas de barras de aço
const RAT_TABLE_X = RAT_X + 5.1;
const TABLE_TOP = 1.7;       // baixinha, pra quem tem 1,7 de altura enxergar as barras em cima
box("ratTable", 2.4, 0.3, 13, RAT_TABLE_X, TABLE_TOP - 0.15, 0, woodMat);
for (const [dx, dz] of [[-0.95, -6.1], [0.95, -6.1], [-0.95, 6.1], [0.95, 6.1]]) box("ratTableLeg", 0.3, TABLE_TOP - 0.3, 0.3, RAT_TABLE_X + dx, (TABLE_TOP - 0.3) / 2, dz, woodDark);
box("ratTableFront", 0.12, TABLE_TOP - 0.3, 13, RAT_TABLE_X + 1.15, (TABLE_TOP - 0.3) / 2 + 0.15, 0, woodDark);   // tábua da frente: esconde as pernas do rato
[3, 2, 3, 3, 2, 3].forEach((h, k) => { for (let l = 0; l < h; l++) for (const dz of [-0.28, 0.28]) box("tableBar", 0.85, 0.24, 0.5, RAT_TABLE_X + (k % 2 ? 0.25 : -0.25), TABLE_TOP + 0.12 + l * 0.25, -5.75 + k * 2.3 + dz, steelMat, false); });
solid(RAT_TABLE_X - 1.4, RAT_TABLE_X + 1.4, -6.8, 6.8);
const ratLamp = new BABYLON.PointLight("ratLamp", new BABYLON.Vector3(RAT_X + 8, 8, 0), scene);
ratLamp.diffuse = new BABYLON.Color3(1, 0.82, 0.55); ratLamp.intensity = 0.9; ratLamp.range = 46;
let trayAimT = -1, trayAimV = false;
const OCCLUDERS = new Set(["furnace", "outDoor", "outSlit", "chim"]);
function aimingTray() {         // só vale mirando na bandeja ou numa barra dela, a até 7 de distância (a porta e a fornalha tapam a mira)
  const now = performance.now(); if (now - trayAimT < 40) return trayAimV;
  trayAimT = now; trayAimV = false;
  if (pmode !== "floor") return false;
  const hit = scene.pickWithRay(new BABYLON.Ray(camera.position, camera.getDirection(BABYLON.Axis.Z), 7),
    m => m === trayPlate || (m.name === "trayBar" && m.isVisible) || OCCLUDERS.has(m.name));
  trayAimV = !!(hit && hit.hit && hit.pickedMesh && (hit.pickedMesh === trayPlate || hit.pickedMesh.name === "trayBar")); return trayAimV;
}
// pegar as barras: só mirando na bandeja ou numa barra dela. Na porta da fornalha (de onde elas saem) e na boca não pega.
const nearTray = () => pmode === "floor" && !nearFurnace() && aimingTray();
const nearRat = () => pmode === "floor" && player.position.x > RAT_TABLE_X + 1.4 && player.position.x < RAT_TABLE_X + 9 && Math.abs(player.position.z) < 7;
const sellBag = dropBag.clone("sellBag"); sellBag.setEnabled(false);       // a mochila vai pro chão, entre você e a mesa do rato, igual na fornalha
const steelFlyBase = BABYLON.MeshBuilder.CreateBox("steelFly", { width: 0.85, height: 0.3, depth: 1.35 }, scene); steelFlyBase.material = steelMat; steelFlyBase.isVisible = false;
const toRat = [], sellTop = new BABYLON.Vector3(), ratTarget = new BABYLON.Vector3();
const SELL_MIN_RATE = 20, SELL_MAX_TIME = 6;      // barras/s no mínimo; e nenhuma venda passa de 6 s, por mais barras que você leve
let sellRate = SELL_MIN_RATE;
let selling = false, sellAcc = 0, sellGain = 0, sellPopT = 0, sellSnd = 0, ratT = 0;
const TAKE_MIN_RATE = 25, TAKE_MAX_TIME = 6;     // barras/s no mínimo; e nenhuma retirada passa de 6 s, por maior que seja a bandeja
let taking = false, takeAcc = 0, takeGot = 0, takePopT = 0, takeSnd = 0, takeRate = TAKE_MIN_RATE;
const TRAY_TOP = new BABYLON.Vector3(TRAY_POS.x, 0.9, TRAY_POS.z);
function takeSteel() {            // E na bandeja: vai pegando as barras prontas aos poucos (fica perto da bandeja)
  if (taking) return;
  if (S.trayN <= 0) { if (hintT <= 0) { toast("🔩 Nenhuma barra pronta — derrete facas na fornalha", ""); hintT = 1.5; } return; }
  taking = true; takeAcc = 1; takeGot = 0; takePopT = 0;
  takeRate = Math.max(TAKE_MIN_RATE, S.trayN / TAKE_MAX_TIME);      // velocidade constante durante a retirada, calculada pelo tamanho da pilha na hora
}
function updateTaking(dt) {
  if (taking && (!nearTray() || S.trayN <= 0)) {
    if (S.trayN <= 0 && takeGot > 0) pop(`+${fmt(takeGot)} 🔩`);
    taking = false; takeGot = 0;
  }
  if (!taking) return;
  takeAcc += takeRate * dt; takeSnd -= dt; takePopT -= dt;
  let any = false;
  while (takeAcc >= 1 && S.trayN > 0) {
    takeAcc -= 1; any = true;
    const v = S.trayV / S.trayN; S.trayN -= 1; S.trayV = S.trayN > 0 ? S.trayV - v : 0;
    S.steelN += 1; S.steelV += v; takeGot += 1;
  }
  if (any) reachTo(TRAY_TOP);
  if (takeSnd <= 0) { takeSnd = 0.15; shing(0.5 + Math.random() * 0.2); }
  if (takePopT <= 0 && takeGot > 0) { takePopT = 0.6; pop(`+${fmt(takeGot)} 🔩`); }
}
function startSelling() {         // E no rato: despeja as barras na mesa dele, uma por uma, como na fornalha
  if (selling) return;
  if (S.steelN <= 0) { if (hintT <= 0) { toast("🐀 Traz barras de aço! Elas saem pela porta do lado da fornalha", ""); hintT = 1.8; } return; }
  selling = true; sellAcc = 1; sellGain = 0; sellPopT = 0;
  sellRate = Math.max(SELL_MIN_RATE, S.steelN / SELL_MAX_TIME);      // velocidade constante durante a venda, calculada pelo que você leva na hora
}
function updateSelling(dt) {
  ratT += dt;
  const shown = Math.min(TRAY_MAX, Math.ceil(S.trayN / BARS_PER_VISUAL)); trayBars.forEach((b, i) => b.isVisible = i < shown);
  if (selling && (!nearRat() || S.steelN <= 0)) {
    if (S.steelN <= 0 && sellGain > 0) toast(`🐀 Vendido! +${fmtMoney(sellGain)} de dinheiro`, "good");
    selling = false; sellGain = 0;
  }
  ratRoot.position.y = selling ? Math.abs(Math.sin(ratT * 12)) * 0.12 : 0;
  ratRoot.rotation.z = selling ? Math.sin(ratT * 6) * 0.03 : 0;
  sellBag.setEnabled(selling);
  if (selling) {
    ratTarget.set(RAT_TABLE_X + 0.4, TABLE_TOP + 0.35, BABYLON.Scalar.Clamp(player.position.z, -4.6, 4.6));
    const dx = ratTarget.x - player.position.x, dz = ratTarget.z - player.position.z, d = Math.hypot(dx, dz) || 1;
    sellBag.position.set(player.position.x + dx / d * 2.0, 0, player.position.z + dz / d * 2.0); sellBag.rotation.y = Math.atan2(dx, dz);
    sellTop.set(sellBag.position.x, 1.0, sellBag.position.z);
  }
  for (let i = toRat.length - 1; i >= 0; i--) {       // barras voando em arco da mochila até a mesa do rato
    const f = toRat[i]; f.t += dt * 2.4; const t = Math.min(1, f.t);
    BABYLON.Vector3.LerpToRef(f.from, f.to, t, f.position); f.position.y += Math.sin(t * Math.PI) * 2.2; f.rotation.z += dt * 9;
    if (t >= 1) { f.dispose(); toRat.splice(i, 1); }
  }
  if (!selling) return;
  sellAcc += sellRate * dt; sellSnd -= dt; sellPopT -= dt;
  while (sellAcc >= 1 && S.steelN > 0) {
    sellAcc -= 1;
    const v = S.steelV / S.steelN; S.steelN -= 1; S.steelV = S.steelN > 0 ? S.steelV - v : 0;
    S.bars += v * RAT_RATE; sellGain += v * RAT_RATE;
    if (toRat.length < 40) {
      const f = steelFlyBase.createInstance("sf"); f.isVisible = true; f.scaling.setAll(0.6); f.position.copyFrom(sellTop); f.from = sellTop.clone();
      f.to = ratTarget.clone(); f.to.z += (Math.random() - 0.5) * 1.6; f.rotation.set(0, Math.random() * 3, 0); f.t = 0; toRat.push(f);
    }
    reachTo(sellTop);
  }
  if (sellSnd <= 0) { sellSnd = 0.12; shing(1.7 + Math.random() * 0.6); }
  if (sellPopT <= 0 && sellGain > 0) { sellPopT = 0.5; pop(`+${fmtMoney(sellGain)} 💰`); }
}

// ---------- vida da mão (cortes) ----------
const handMax = () => stat("handHp");
const CUT = 1;                   // cada uso da mão (pegada) tira 1 de vida, pegue 1 ou várias facas. Vida da mão: stat("handHp") (10 no início). Cura: ~8s no kit
         // cada faca pega = um cortezinho (50 facas zeram a mão)
const nearKit = () => pmode === "floor" && Math.hypot(player.position.x - KIT_POS.x, player.position.z - (KIT_POS.z - 1.6)) < 3;
let healing = false;
const hasGlove = () => S.lv.glove > 0;
function updateHandLook() {
  if (hasGlove()) { skinMat.diffuseColor = BABYLON.Color3.FromHexString("#3b4a5c"); return; }
  const hurt = 1 - S.handHp / handMax();
  skinMat.diffuseColor = BABYLON.Color3.Lerp(BABYLON.Color3.FromHexString("#e0a878"), BABYLON.Color3.FromHexString("#b8363a"), hurt * 0.75);
}
function cutHand(n) {
  if (hasGlove() || n <= 0) return;
  S.handHp = Math.max(0, S.handHp - CUT * n);
  updateHandLook();
  const f = $("cutFlash"); f.classList.remove("show"); void f.offsetWidth; f.classList.add("show");
  if (S.handHp <= 0) toast("🩸 Mão toda cortada! Desce e vai no kit do criado-mudo 🩹", "bad");
}
function updateHeal(dt) {
  if (!healing) return;
  if (!nearKit() || S.handHp >= handMax()) {
    if (S.handHp >= handMax()) toast("🩹 Mão curada!", "good");
    healing = false; return;
  }
  S.handHp = Math.min(handMax(), S.handHp + stat("heal") * dt);
  updateHandLook();
}

function handGrab() {
  if (S.over || menu) return;
  if (pmode === "plat") { elev.ride = true; elev.wantUp = false; elev.pending = false; elev.target = 0; pmode = "elev"; grabCd = 9; return; }   // na plataforma lá em cima: E desce de novo
  if (climbHas.elev() && (nearRopeTop() || nearRopeBottom())) { callElevator(nearRopeBottom()); grabCd = 9; return; }
  if (nearTele()) { teleport(); grabCd = 9; return; }
  if (phoneBusy()) {            // telefone tocando/na ligação: nada de trabalhar
    if (phone.st === "ring" && nearPhone()) { phoneAnswer(); grabCd = 1; }
    else if (phone.st === "ring" && hintT <= 0) { toast("📞 Atende o telefone primeiro! Ele fica em cima do criado-mudo", "bad"); hintT = 1.5; }
    return;
  }
  if (nearTray()) { takeSteel(); grabCd = 9; return; }
  if (nearRat()) { startSelling(); grabCd = 9; return; }
  if (nearKit() && !hasGlove()) { if (S.handHp < handMax()) healing = true; else if (hintT <= 0) { toast("✋ A mão tá inteira", ""); hintT = 1.5; } grabCd = 9; return; }
  if (nearCell()) { openCellShop(); return; }
  if (nearFurnace()) { depositFurnace(); grabCd = 9; return; }   // E na fornalha entrega (segurar não repete)
  if (S.carrying >= stat("capacity")) { if (hintT <= 0) { toast("🎒 Mochila cheia! Leva pra fornalha 🔥", "bad"); hintT = 1.5; } return; }
  if (!hasGlove() && S.handHp <= 0) { if (hintT <= 0 && aimedColumn(stat("reach"))) { toast("🩸 Mão sem vida! Vai no kit do criado-mudo se curar 🩹", "bad"); hintT = 1.5; } return; }   // o aviso só aparece mirando numa faca
  const got = grabKnives(stat("grab"), stat("reach"), true);
  cutHand(got > 0 ? 1 : 0);                      // o corte é por uso da mão, não por faca
  if (got > 0) { reachTo(lastGrab); shing(0.9 + Math.random() * 0.2); setTimeout(() => pop(`+${fmt(got)} 🔪`), 120); phoneRoll(); }
  else if (hintT <= 0 && pmode === "bed") { toast("Nenhuma faca no alcance — mira numa faca e chega mais perto", ""); hintT = 1.5; }
}

// ---------- indicador da fornalha (painel flutuante + fumaça) ----------
const ftag = document.createElement("div"); ftag.id = "furnaceTag";
ftag.innerHTML = `<div class="ft-n"></div><div class="ft-bar"><i></i></div>`;
document.body.appendChild(ftag);
const ftN = ftag.querySelector(".ft-n"), ftFill = ftag.querySelector(".ft-bar i");
const FTAG_POS = new BABYLON.Vector3(FURNACE_POS.x, 16, FURNACE_POS.z);
function projectTo(pos) {
  const p = BABYLON.Vector3.Project(pos, BABYLON.Matrix.Identity(), scene.getTransformMatrix(), camera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight()));
  const r = canvas.getBoundingClientRect(), k = r.width / engine.getRenderWidth();
  return { x: r.left + p.x * k, y: r.top + p.y * k, behind: p.z < 0 || p.z > 1 };
}
const puffs = [];
const puffMat = (() => { const m = mat("#9a9aa3"); m.alpha = 0.5; return m; })();
let puffT = 0;
function updateFurnaceTag(dt) {
  const q = Math.ceil(S.queue), p = projectTo(FTAG_POS);
  ftag.style.display = p.behind ? "none" : "block";
  ftag.style.left = p.x + "px"; ftag.style.top = p.y + "px";
  ftag.classList.toggle("on", q > 0);
  ftN.textContent = (q > 0 ? `🔥 ${fmt(q)} faca${q > 1 ? "s" : ""} derretendo` : "Fornalha vazia") + (S.trayN > 0 ? ` · 🔩 ${fmt(S.trayN)} pronta${S.trayN > 1 ? "s" : ""}` : "");
  ftFill.style.width = (q > 0 ? Math.min(1, S.meltAcc) * 100 : 0) + "%";
  // fumaça na chaminé enquanto queima
  if (q > 0 && (puffT -= dt) <= 0 && puffs.length < 14) {
    puffT = 0.35;
    const s = BABYLON.MeshBuilder.CreateSphere("puff", { diameter: 1.4, segments: 6 }, scene);
    s.material = puffMat; s.position.set(chimney.position.x, chimney.position.y + 4.5, chimney.position.z); s.life = 0;
    puffs.push(s);
  }
  for (let i = puffs.length - 1; i >= 0; i--) {
    const s = puffs[i]; s.life += dt;
    s.position.y += dt * 3; s.position.x += dt * 0.6; s.scaling.setAll(1 + s.life * 1.2);
    s.visibility = Math.max(0, 1 - s.life / 3);
    if (s.life > 3) { s.dispose(); puffs.splice(i, 1); }
  }
}
function furnacePop(text, t = 0) {
  const p = projectTo(FTAG_POS); if (p.behind) return;
  const el = document.createElement("div"); el.className = "furnacePop" + (t ? " fr" + t : ""); el.innerHTML = text;
  el.style.left = p.x + "px"; el.style.top = (p.y - 30) + "px";
  document.body.appendChild(el); setTimeout(() => el.remove(), 1200);
}
function hiss() {   // "tsss" baixinho quando uma faca vira barra
  try {
    audio = audio || new AudioContext();
    const t = audio.currentTime, len = audio.sampleRate * 0.3, buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const n = audio.createBufferSource(), g = audio.createGain(), f = audio.createBiquadFilter();
    f.type = "highpass"; f.frequency.value = 3000; g.gain.value = 0.015;   // era 0.05
    n.buffer = buf; n.connect(f).connect(g).connect(outNode()); n.start(t);
  } catch {}
}

// ---------- jogo ----------
let gioPhase = "away";
let phaseT = 0, stepT = 0, shake = 0, gioWalk = 0, gioStepAcc = 0, grabAcc = 0;
const keys = {};
const RUN_MULT = 1.7;
let BASE_FOV = 0;

// ---------- a cama: 1 milhão de facas de verdade, cada uma conta 1 ----------
// cnt[c] = quantas facas tem na coluna c da grade. Só a casca é desenhada: as camadas de cima e as
// paredes expostas. O miolo fica escondido debaixo das outras, com um núcleo de aço escuro por baixo.
const KPL = 3;                 // facas por camada em cada ponto da grade
const TOPL = 5;                // camadas de cima sempre desenhadas
const SLOPE = 3;               // diferença máxima de camadas entre vizinhos antes de escorregar
const GX = Math.floor((BED.w - 1) / CELL), GZ = Math.floor((BED.l - 1) / CELL), NC = GX * GZ;
const cnt = new Uint16Array(NC);
const recs = Array.from({ length: NC }, () => []);
const kt = Array.from({ length: NC }, () => []);     // tipo de cada faca da coluna, de baixo pra cima (fica fixo, vai junto quando a faca se mexe)   // facas desenhadas de cada coluna, de baixo pra cima: { i, k }
const visStart = new Int32Array(NC);                 // facas com k < visStart estão no miolo (não desenhadas)
const cellX = c => -BED.w / 2 + 0.5 + (c % GX + 0.5) * CELL;
const cellZ = c => -BED.l / 2 + 0.5 + (Math.floor(c / GX) + 0.5) * CELL;
const cellAt = (x, z) => {
  const i = Math.floor((x + BED.w / 2 - 0.5) / CELL), j = Math.floor((z + BED.l / 2 - 0.5) / CELL);
  return i < 0 || j < 0 || i >= GX || j >= GZ ? -1 : j * GX + i;
};
const layersOf = c => Math.ceil(cnt[c] / KPL);
const layerY = l => BED.top + 0.15 + l * LAYER;
const kY = k => layerY(Math.floor(k / KPL));
const colTop = c => c < 0 ? BED.top : BED.top + 0.15 + layersOf(c) * LAYER;
const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function neighbors(c) {
  const i = c % GX, j = Math.floor(c / GX), out = [];
  for (const [di, dj] of NB) { const ni = i + di, nj = j + dj; out.push(ni < 0 || nj < 0 || ni >= GX || nj >= GZ ? -1 : nj * GX + ni); }
  return out;
}

// buffers das facas desenhadas (cresce se precisar)
let bedDirty = false;
// um conjunto de buffers por tipo de faca (cada tipo é uma malha com milhares de cópias)
const P = KTYPES.map(t => ({ mesh: t.mesh, mat: null, col: null, max: 0, hi: 0, free: [], bd: false, cd: false }));
let coreDirty = false;
function allocBuffers(p, n) {
  const m = new Float32Array(n * 16), col = new Float32Array(n * 4);
  if (p.mat) { m.set(p.mat); col.set(p.col); }
  p.mat = m; p.col = col; p.max = n;
  p.mesh.thinInstanceSetBuffer("matrix", p.mat, 16, false);
  p.mesh.thinInstanceSetBuffer("color", p.col, 4, false);
  p.mesh.thinInstanceCount = p.hi;
  p.mesh.isVisible = p.hi > 0;   // sem nenhuma cópia, a malha-modelo apareceria sozinha no chão (embaixo da cama)
}
function allocIdx(p) {
  if (p.free.length) return p.free.pop();
  if (p.hi >= p.max) allocBuffers(p, Math.ceil(p.max * 1.4) + 500);
  p.mesh.thinInstanceCount = p.hi + 1; p.mesh.isVisible = true;
  return p.hi++;
}
const MB = r => P[r.t].mat;                 // buffer de posição da faca r
const _m = new BABYLON.Matrix(), _q = new BABYLON.Quaternion(), _sc = new BABYLON.Vector3(KNIFE_SCALE, KNIFE_SCALE, KNIFE_SCALE), _t = new BABYLON.Vector3();
function setPose(r, c, y) {
  _t.set(cellX(c) + (Math.random() - 0.5) * CELL, y, cellZ(c) + (Math.random() - 0.5) * CELL);
  BABYLON.Quaternion.FromEulerAnglesToRef((Math.random() - 0.5) * 0.9, Math.random() * 6.28, (Math.random() - 0.5) * 0.9, _q);
  BABYLON.Matrix.ComposeToRef(_sc, _q, _t, _m); _m.copyToArray(MB(r), r.i * 16); P[r.t].bd = true;
}
function newRec(c, k, startY) {
  const t = kt[c][k] ?? 0;
  const r = { i: allocIdx(P[t]), k, v: 0, t };
  setPose(r, c, startY ?? kY(k));
  return r;
}
function freeRec(r) {
  const p = P[r.t];
  BABYLON.Matrix.ScalingToRef(0, 0, 0, _m); _m.copyToArray(p.mat, r.i * 16);
  p.free.push(r.i); falling.delete(r); p.bd = true;
}

// qual parte da coluna precisa estar desenhada: as camadas de cima + o que aparece na parede
function needStart(c) {
  const L = layersOf(c); if (!L) return 0;
  let minNb = L;
  for (const n of neighbors(c)) minNb = Math.min(minNb, n < 0 ? 0 : layersOf(n));
  return Math.min(Math.max(0, L - TOPL), minNb) * KPL;
}
function refreshCol(c) {
  if (c < 0) return;
  const s = needStart(c);
  if (s < visStart[c]) {                     // revela facas que estavam no miolo (elas já estavam ali)
    const add = [];
    for (let k = s; k < visStart[c]; k++) add.push(newRec(c, k));
    recs[c] = add.concat(recs[c]); visStart[c] = s; coreDirty = true;
  }
  shadeCol(c);
}
// sombreamento: quanto mais funda a faca na pilha, mais escura
function shadeCol(c) {
  const L = layersOf(c);
  for (const r of recs[c]) {
    const depth = L - 1 - Math.floor(r.k / KPL);
    const f = Math.max(r.t === 3 ? 0.75 : 0.3, 1 - depth * 0.14), o = r.i * 4, cb = P[r.t].col;
    cb[o] = f; cb[o + 1] = f; cb[o + 2] = f * 1.03; cb[o + 3] = 1;
    P[r.t].cd = true;
  }
}
function touch(c) { bedDirty = true; refreshCol(c); for (const n of neighbors(c)) refreshCol(n); }

// física: faca sem base cai; pilha íngreme escorrega pro vizinho mais baixo
const falling = new Set();
function dropTo(r) { falling.add(r); }
function updateFalling(dt) {
  if (!falling.size) return;
  for (const r of falling) {
    const o = r.i * 16 + 13, target = kY(r.k), mb = MB(r);
    r.v += 30 * dt;
    mb[o] = Math.max(target, mb[o] - r.v * dt);
    if (mb[o] <= target + 0.001) { mb[o] = target; r.v = 0; falling.delete(r); }
    P[r.t].bd = true;
  }
}
function moveTop(from, to, lift = 0) {      // a faca de cima de "from" vai pro topo de "to"
  const r = recs[from].pop(); if (!r) return false;
  cnt[from]--; kt[to].push(kt[from].pop());
  const mb = MB(r), y = mb[r.i * 16 + 13];
  r.k = cnt[to]; cnt[to]++; recs[to].push(r);
  const o = r.i * 16;
  mb[o + 12] = cellX(to) + (Math.random() - 0.5) * CELL; mb[o + 14] = cellZ(to) + (Math.random() - 0.5) * CELL;
  mb[o + 13] = Math.max(y, kY(r.k)) + lift;
  dropTo(r); P[r.t].bd = true;
  return true;
}
function avalanche(start) {
  // começa pelo buraco e pelos vizinhos: quem ficou alto do lado (inclusive encostado na parede) desaba pra dentro
  const queue = [start, ...neighbors(start).filter(n => n >= 0)], touched = new Set(); let ops = 0;
  while (queue.length && ops < 600) {
    const c = queue.shift(); touched.add(c);
    let best = -1, bl = layersOf(c) - SLOPE;
    for (const n of neighbors(c)) if (n >= 0 && layersOf(n) < bl) { bl = layersOf(n); best = n; }
    if (best < 0) continue;
    moveTop(c, best); ops++; touched.add(best);
    queue.push(c, best); for (const n of neighbors(c)) if (n >= 0) queue.push(n);   // quem estava apoiado em c pode cair também
  }
  for (const c of touched) touch(c);
}

// montes pela cama: o difícil fica pro final.
// Saída da corda (canto direito, perto do pé da cama) = montinhos; quanto mais pro fundo (travesseiros), maior.
const MOUNDS = [
  // perto da saída da corda: pequenos
  { x: 22, z: -40, r: 5, h: 0.10 }, { x: 8, z: -44, r: 5, h: 0.09 }, { x: 26, z: -24, r: 5.5, h: 0.12 },
  // meio da cama: médios
  { x: 4, z: -22, r: 8, h: 0.30 }, { x: -22, z: -36, r: 8, h: 0.28 }, { x: 22, z: -4, r: 9, h: 0.35 },
  // fundo: grandes, e o gigante colado nos travesseiros
  { x: -16, z: 4, r: 13, h: 0.80 }, { x: 18, z: 26, r: 12, h: 0.75 }, { x: -24, z: 26, r: 20, h: 1.00 },
];
function moundWeight(c) {
  const x = cellX(c), z = cellZ(c);
  if (z < -BED.l / 2 + 9 || z > BED.l / 2 - 16) return 0;   // pé da cama livre e travesseiros livres
  if (x > BED.w / 2 - 8 && Math.abs(z - ROPE_Z) < 8) return 0;   // deixa livre a saída da corda
  let w = 0.015;                                                  // um pouco de faca espalhada por tudo
  for (const m of MOUNDS) { const d2 = ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r); if (d2 < 1) w += m.h * (1 - d2) ** 1.6; }
  return w;
}
// distância (em células) até a beirada da cama
const edgeDist = c => { const i = c % GX, j = Math.floor(c / GX); return Math.min(j, GX - 1 - i, GZ - 1 - j); };   // lado da parede (x−) não conta: o monte pode se apoiar nela
// perto da beirada o monte vai baixando em rampa (nada de parede reta no limite da cama)
// (e nenhum ponto passa de 400 facas: conserta pico que tenha ficado salvo)
const edgeCap = c => Math.min(400, KPL * (1 + edgeDist(c) * 2));
// deixa a pilha estável: nenhum vizinho com mais de SLOPE camadas de diferença (senão aparece o miolo cinza).
// withTypes leva junto o tipo de cada faca; nunca empurra faca pra cima do limite da beirada.
function settleCounts(withTypes = false) {
  const lim = SLOPE * KPL; let total = 0;
  const mv = (c, n, m) => { cnt[c] -= m; cnt[n] += m; if (withTypes) for (let i = 0; i < m; i++) kt[n].push(kt[c].pop()); };
  for (let pass = 0; pass < 400; pass++) {
    let moved = 0;
    for (let c = 0; c < NC; c++) for (const n of neighbors(c)) {
      if (n < 0) continue;
      const d = cnt[c] - cnt[n], room = edgeCap(n) - cnt[n];
      if (d > lim && room > 0) { const m = Math.min(Math.ceil((d - lim) / 2), room); mv(c, n, m); moved += m; }
    }
    total += moved;
    if (!moved) break;
  }
  return total;
}
// tira o excesso da beirada e devolve pros montes como uma camada por igual (não muda o formato dos montes).
// Mesma quantidade de facas e, com withTypes, os mesmos tipos (vão pro fundo, escondidas).
function rampEdges(withTypes = false) {
  let pool = 0; const poolT = [];
  for (let c = 0; c < NC; c++) {
    const m = cnt[c] - edgeCap(c); if (m <= 0) continue;
    cnt[c] -= m; pool += m; if (withTypes) for (let k = 0; k < m; k++) poolT.push(kt[c].pop());
  }
  if (!pool) return false;
  const add = (c, m) => { cnt[c] += m; pool -= m; if (withTypes) kt[c].unshift(...poolT.splice(poolT.length - m, m)); };
  for (let round = 0; round < 200 && pool > 0; round++) {
    let open = 0; for (let c = 0; c < NC; c++) if (cnt[c] > 0 && cnt[c] < edgeCap(c)) open++;
    if (!open) break;
    const each = Math.max(1, Math.floor(pool / open));
    for (let c = 0; c < NC && pool > 0; c++) if (cnt[c] > 0 && cnt[c] < edgeCap(c)) add(c, Math.min(each, pool, edgeCap(c) - cnt[c]));
  }
  return true;
}
function buildBed(remaining, saved) {
  if (saved) cnt.set(saved.cnt);
  else {
    const w = Array.from({ length: NC }, (_, c) => moundWeight(c)), wsum = w.reduce((a, b) => a + b, 0);
    let placed = 0;
    for (let c = 0; c < NC; c++) { const n = Math.floor(w[c] / wsum * remaining); cnt[c] = n; placed += n; }
    while (placed < remaining) { const c = Math.floor(Math.random() * NC); if (w[c] > 0) { cnt[c]++; placed++; } }
    settleCounts(); rampEdges(); settleCounts();
  }
  // tipos: vêm do save; cama nova (ou save antigo) sorteia uma vez e depois ficam fixos.
  // No sorteio, as raras só vão pro miolo dos montes (escondidas): no começo nenhuma fica à mostra.
  let pos = 0, hidden = 0, all = 0;
  for (let c = 0; c < NC; c++) { const h = needStart(c); hidden += h; all += cnt[c]; }
  const f = hidden > 0 ? all / hidden : 1;          // mantém a mesma quantidade total de raras
  for (let c = 0; c < NC; c++) {
    const a = kt[c] = new Array(cnt[c]), h = needStart(c);
    for (let k = 0; k < cnt[c]; k++, pos++) a[k] = saved && saved.types ? (saved.types[pos >> 2] >> ((pos & 3) * 2)) & 3 : k < h ? rollType(c, k, f) : 0;
  }
  if (saved) {                                       // cama salva com paredão na beirada: vira rampa (mesmas facas, mesmos tipos)
    const r = rampEdges(true);
    if (settleCounts(true) > 0 || r) bedDirty = true;   // conserta degrau/miolo à mostra (inclusive de versão anterior)
  }
  let visible = 0; bedTotal = 0;
  for (let c = 0; c < NC; c++) { bedTotal += cnt[c]; visStart[c] = needStart(c); visible += cnt[c] - visStart[c]; }
  allocBuffers(P[0], Math.ceil(visible * 1.2) + 2000);
  for (let t = 1; t < P.length; t++) allocBuffers(P[t], Math.ceil(visible * KTYPES[t].chance * 1.6) + 300);
  for (let c = 0; c < NC; c++) {
    recs[c] = [];
    for (let k = visStart[c]; k < cnt[c]; k++) recs[c].push(newRec(c, k));
    shadeCol(c);
  }
  for (const p of P) { p.mesh.thinInstanceBufferUpdated("matrix"); p.mesh.thinInstanceBufferUpdated("color"); p.bd = p.cd = false; }
  coreDirty = true; updateCore();
}

// núcleo de aço escuro: fica embaixo da casca, pra nenhuma fresta mostrar o lençol
const CORE_X0 = -BED.w / 2 + 0.5, CORE_Z0 = -BED.l / 2 + 0.5;
const core = BABYLON.MeshBuilder.CreateGround("core", { width: GX * CELL, height: GZ * CELL, subdivisionsX: GX, subdivisionsY: GZ, updatable: true }, scene);
core.position.set(CORE_X0 + GX * CELL / 2, 0, CORE_Z0 + GZ * CELL / 2);
const coreMat = mat("#34363d"); coreMat.specularColor = new BABYLON.Color3(0.25, 0.25, 0.28); core.material = coreMat; core.receiveShadows = true;
const corePos = core.getVerticesData(BABYLON.VertexBuffer.PositionKind);
const coreCells = [];                        // células vizinhas de cada vértice
for (let v = 0; v < corePos.length / 3; v++) {
  const ix = Math.round((corePos[v * 3] + GX * CELL / 2) / CELL), iz = Math.round((corePos[v * 3 + 2] + GZ * CELL / 2) / CELL);
  const list = [];
  for (const [a, b] of [[ix - 1, iz - 1], [ix, iz - 1], [ix - 1, iz], [ix, iz]]) list.push(a < 0 || b < 0 || a >= GX || b >= GZ ? -1 : b * GX + a);
  coreCells.push(list);
}
function updateCore() {
  if (!coreDirty) return; coreDirty = false;
  const low = BED.top - 0.3;
  for (let v = 0; v < coreCells.length; v++) {
    let y = Infinity;
    for (const c of coreCells[v]) {
      const hl = c < 0 ? 0 : Math.floor(visStart[c] / KPL);
      y = Math.min(y, hl > 0 ? layerY(hl) - 0.12 : low);
    }
    corePos[v * 3 + 1] = y;
  }
  core.updateVerticesData(BABYLON.VertexBuffer.PositionKind, corePos);
  const nrm = []; BABYLON.VertexData.ComputeNormals(corePos, core.getIndices(), nrm);
  core.updateVerticesData(BABYLON.VertexBuffer.NormalKind, nrm);
}

// salvar a cama do jeito que você deixou
function toB64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); }
function fromB64(str) { const b = atob(str), u8 = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u8[i] = b.charCodeAt(i); return u8; }
function saveBed() {
  let total = 0; for (let c = 0; c < NC; c++) total += cnt[c];
  const types = new Uint8Array(Math.ceil(total / 4)); let pos = 0;
  for (let c = 0; c < NC; c++) { const a = kt[c]; for (let k = 0; k < cnt[c]; k++, pos++) if (a[k]) types[pos >> 2] |= a[k] << ((pos & 3) * 2); }
  localStorage.setItem(BED_KEY, toB64(new Uint8Array(cnt.buffer)));
  localStorage.setItem(BED_KEY + "-tipos", toB64(types));
  localStorage.setItem(BEDV_KEY, "4");
}
function loadBed() {
  try {
    const v = localStorage.getItem(BEDV_KEY); if (v !== "2" && v !== "3" && v !== "4") return null;
    const s = localStorage.getItem(BED_KEY); if (!s) return null;
    const u8 = fromB64(s); if (u8.length !== NC * 2) return null;
    const c16 = new Uint16Array(u8.buffer);
    let types = null;
    if (v === "4") { const t = localStorage.getItem(BED_KEY + "-tipos"); if (t) types = fromB64(t); }
    let total = 0; for (let c = 0; c < NC; c++) total += c16[c];
    if (types && types.length !== Math.ceil(total / 4)) types = null;
    return { cnt: c16, types };
  } catch { return null; }
}

let bedTotal = 0;
const knivesOnBed = () => Math.max(0, bedTotal);

// pegar facas: a faca pra onde você está mirando (dentro do alcance). As de cima caem.
const flying = [];
let lastGrab = new BABYLON.Vector3();
function aimedColumn(reach) {
  const o = camera.position, d = camera.getDirection(BABYLON.Axis.Z);
  for (let t = 0.3; t <= reach + 1.5; t += 0.2) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
    const c = cellAt(x, z);
    if (c >= 0 && cnt[c] && y <= colTop(c)) return { c, y };
  }
  return null;
}
function nearestColumn(reach) {
  let best = -1, bd = Infinity;
  const r = Math.ceil(reach / CELL), pc = cellAt(player.position.x, player.position.z);
  if (pc < 0) return null;
  const pi = pc % GX, pj = Math.floor(pc / GX);
  for (let j = Math.max(0, pj - r); j <= Math.min(GZ - 1, pj + r); j++)
    for (let i = Math.max(0, pi - r); i <= Math.min(GX - 1, pi + r); i++) {
      const c = j * GX + i; if (!cnt[c]) continue;
      const dx = cellX(c) - player.position.x, dz = cellZ(c) - player.position.z, dy = colTop(c) - player.position.y;
      const dd = dx * dx + dz * dz + dy * dy * 0.3;
      if (dd < reach * reach && dd < bd) { bd = dd; best = c; }
    }
  return best < 0 ? null : { c: best, y: colTop(best) };
}
function foundRare(t) {
  const kt = KTYPES[t];
  // sem pop-up de raridade (pedido do Raphael); fica só o brilho da faca e o som da dourada
  if (t === 3) { shing(1.6); setTimeout(() => shing(2), 90); }
}
function grabKnives(n, reach, manual = false) {
  let got = 0;
  const cap = stat("capacity");
  if (pmode !== "bed" || phoneBusy()) return 0;
  while (got < n && S.carrying < cap) {
    const hit = manual ? aimedColumn(reach) : nearestColumn(reach);   // com a mão: só a faca que você mira (nada de pegar as de baixo dos pés)
    if (!hit || !recs[hit.c].length) break;
    const c = hit.c, list = recs[c];
    // a faca mais de cima na camada mirada
    const l = Math.floor((hit.y - BED.top - 0.15) / LAYER);
    let j = list.length - 1;
    while (j > 0 && Math.floor(list[j].k / KPL) > l) j--;
    const r = list.splice(j, 1)[0];
    const mb = MB(r); lastGrab.set(mb[r.i * 16 + 12], mb[r.i * 16 + 13], mb[r.i * 16 + 14]);
    S.bagT.push(r.t); if (r.t > 0) foundRare(r.t);
    freeRec(r); kt[c].splice(r.k, 1); cnt[c]--; bedTotal--;
    // as de cima descem uma posição; quem muda de camada cai
    for (let q = j; q < list.length; q++) { const o = list[q]; const before = Math.floor(o.k / KPL); o.k--; if (Math.floor(o.k / KPL) !== before) dropTo(o); }
    S.carrying += 1; got += 1; S.lastDig = [player.position.x, player.position.z];
    touch(c); avalanche(c);
    if (flying.length < 25) {
      const f = flyBases[r.t].createInstance("f"); f.isVisible = true; f.scaling.setAll(KNIFE_SCALE);
      f.position.copyFrom(lastGrab); f.rotation.y = Math.random() * 6;
      flying.push(f);
    }
  }
  return got;
}

// volume geral (opções)
let master = null;
function outNode() { if (!master) { master = audio.createGain(); master.connect(audio.destination); } master.gain.value = OPT.vol; return master; }
// som de pisada gerado na hora (sem arquivo de áudio)
let audio;
function stomp(vol) {
  try {
    audio = audio || new AudioContext();
    const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.35);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    o.connect(g).connect(outNode()); o.start(t); o.stop(t + 0.6);
    const len = audio.sampleRate * 0.25, buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const n = audio.createBufferSource(), ng = audio.createGain(), f = audio.createBiquadFilter();
    f.type = "lowpass"; f.frequency.value = 300; ng.gain.value = vol * 0.8;
    n.buffer = buf; n.connect(f).connect(ng).connect(outNode()); n.start(t);
  } catch {}
}

function endGame(won) {
  S.over = true;
  if (engine.isPointerLock) engine.exitPointerlock();
  const el = document.createElement("div"); el.id = "endScreen";
  el.innerHTML = won === "twist"
    ? `<h1>🔪 ...ESQUECERAM UMA FACA</h1><p>Você limpou a cama inteira. O Giobozo deitou feliz da vida,<br>mas ficou uma faca esquecida bem na barriga dele.</p><button>Jogar de novo</button>`
    : won
    ? `<h1>😴 O GIOBOZO DORMIU EM PAZ</h1><p>Você derreteu 1 milhão de facas a tempo. Lenda.</p><button>Jogar de novo</button>`
    : `<h1>🩸 AAAAAI!</h1><p>O Giobozo deitou em ${fmt(knivesOnBed())} facas.<br>Você derreteu ${Math.floor(S.total).toLocaleString("pt-BR")} de 1.000.000.</p><p><small>Os bônus das Caixas Perdidas ficam com você.</small></p><button>Tentar de novo</button>`;
  el.querySelector("button").onclick = newRun;
  document.body.appendChild(el);
}
function newRun() {                 // nova noite: zera tudo, menos os bônus das caixas
  const keep = { perk: S.perk, packs: S.packs };
  S = { ...defaultState(), ...keep };
  save(); resetting = true; localStorage.removeItem(BED_KEY); location.reload();
}

// ---------- chuva de facas (recompensa da Kick): devolve 5% de 1 milhão pra cama ----------
// Devolve pra cama até ela voltar a 1.000.000 (o limite é só a cama) e desconta do "derretidas" (sem ficar negativo).
// Caem só facas comuns, espalhadas pela cama toda (mais onde já tinha monte); as de cima caem do teto de verdade.
const RAIN_PCT = 0.05;
function rainKnives(user = "chat") {
  const room = GOAL - knivesOnBed();          // o limite é só a cama: ela nunca passa de 1.000.000 (o que está na mochila ou na fornalha não conta)
  const want = Math.max(0, Math.min(Math.floor(GOAL * RAIN_PCT), room));
  if (want <= 0) { toast(`☔ ${user} resgatou Chuva de facas — mas a cama já está cheia!`, "chat"); return 0; }
  const w = new Float64Array(NC); let wsum = 0;
  for (let c = 0; c < NC; c++) { const m = moundWeight(c); w[c] = m > 0 && cnt[c] < edgeCap(c) ? 0.08 + m : 0; wsum += w[c]; }
  const add = new Int32Array(NC); let left = want;
  for (let round = 0; round < 30 && left > 0 && wsum > 0; round++) {        // reparte pelo peso, respeitando o limite de cada coluna
    let placed = 0;
    for (let c = 0; c < NC; c++) {
      if (!w[c]) continue;
      const room = edgeCap(c) - cnt[c] - add[c]; if (room <= 0) { wsum -= w[c]; w[c] = 0; continue; }
      const m = Math.min(room, Math.round(w[c] / wsum * left)); add[c] += m; placed += m;
    }
    left -= placed;
    if (!placed) { for (let c = 0; c < NC && left > 0; c++) if (w[c] && edgeCap(c) - cnt[c] - add[c] > 0) { add[c]++; left--; } }
  }
  const got = want - Math.max(0, left);
  if (got <= 0) return 0;
  const old = new Int32Array(NC);
  for (let c = 0; c < NC; c++) { old[c] = cnt[c]; if (add[c]) { cnt[c] += add[c]; for (let i = 0; i < add[c]; i++) kt[c].push(0); } }
  for (let c = 0; c < NC; c++) {
    if (!add[c]) continue;
    const s0 = needStart(c);
    if (s0 > visStart[c]) {                                   // o que ficou soterrado vira miolo (não precisa mais ser desenhado)
      const keep = [];
      for (const r of recs[c]) { if (r.k < s0) freeRec(r); else keep.push(r); }
      recs[c] = keep; visStart[c] = s0;
    }
    for (let k = Math.max(old[c], visStart[c]); k < cnt[c]; k++) {   // as novas, do teto pra baixo
      const r = newRec(c, k, colTop(c) + 18 + Math.random() * 45); recs[c].push(r); dropTo(r);
    }
  }
  for (let c = 0; c < NC; c++) if (add[c]) { shadeCol(c); for (const n of neighbors(c)) if (n >= 0) shadeCol(n); }
  bedTotal += got; S.total = Math.max(0, S.total - got); bedDirty = true; coreDirty = true; updateCore();
  for (let i = 0; i < 14; i++) setTimeout(() => shing(0.7 + Math.random() * 0.9), 300 + i * 160 + Math.random() * 120);
  toast(`☔ ${user} resgatou Chuva de facas! +${got.toLocaleString("pt-BR")} facas na cama`, "chat");
  saveProgress();
  return got;
}
// chat (simulado por enquanto; depois liga no chat da Kick)
// comandos do chat: por enquanto só !lentidão (o boneco fica lento por um tempo)
const SLOW_TIME = 10, SLOW_MULT = 0.4;
let slowT = 0, slowBy = "";
function chatCommand(cmd, user = "chat") {
  if (S.over) return;
  if (cmd === "manstre") { canQueue.push(user); return; }
  if (cmd === "chuva") { rainKnives(user); return; }
  if (cmd === "lentidao") {
    slowT = SLOW_TIME; slowBy = user;
    toast(`🐢 ${user} resgatou Lentidão — você ficou lento por ${SLOW_TIME}s!`, "chat");
  }
}
// ---------- lata Manstre (boost raro): atravessou, pegou ----------
const BOOST_TIME = 20, BOOST_MULT = 2;            // 2× velocidade de andar/correr, de voar de jetpack e 2× ritmo de coleta
let boostT = 0, boostBy = "";
const cans = [], canQueue = [];            // latas no jogo e resgates do chat esperando um lugar livre perto de você
const grabCdNow = () => GRAB_CD / (boostT > 0 ? BOOST_MULT : 1);
// A lata é um modelo 3D feito a partir da referência (lata prateada "Manstre Energy Ultra"): o rótulo é desenhado em volta dos 360°,
// com prata escovada, linhas onduladas, gotas de condensação, os textos, o rosto na frente e a tabela nutricional atrás.
// Só o rosto vem recortado da referência (lata.webp); todo o resto é desenhado aqui.
const CAN_TOP_PX = 170;                     // margem de cima da textura (ombro da lata); o corpo reto usa os 1024 px seguintes
const canTex = new BABYLON.DynamicTexture("canTex", { width: 2048, height: 1280 }, scene);   // 1024 de corpo + o ombro em cima e a curva do fundo embaixo
const canBump = new BABYLON.DynamicTexture("canBump", { width: 1024, height: 512 }, scene);
function drawCanWrap(faceImg) {
  const g = canTex.getContext(), TW = 2048, TH = 1024, TOP = CAN_TOP_PX; g.setTransform(-1, 0, 0, 1, TW, 0);   // desenhado espelhado: o cilindro desvira
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // prata escovada
  g.fillStyle = "#cdd0d4"; g.fillRect(0, 0, TW, 1280);
  for (let k = 0; k < 2600; k++) { g.strokeStyle = rnd() < 0.5 ? "rgba(255,255,255,0.07)" : "rgba(60,66,74,0.05)"; g.lineWidth = 1 + rnd() * 2; const x = rnd() * TW; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (rnd() - 0.5) * 6, 1280); g.stroke(); }
  g.translate(0, TOP);                                  // daqui pra baixo, y 0..1024 = corpo reto da lata (o rótulo continua pelo ombro e pela curva do fundo)
  // linhas onduladas brancas (o desenho em "raios" do fundo da lata)
  g.lineCap = "round";
  for (let k = 0; k < 9; k++) { const x0 = (k + 0.5) * TW / 9, amp = 40 + rnd() * 40, ph = rnd() * 6; g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 5 + rnd() * 4; g.beginPath(); for (let y = -TOP; y <= 1280 - TOP; y += 12) { const x = x0 + Math.sin(y / 120 + ph) * amp; y === -TOP ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
  // textos (frente = x 512, costas = x 1536)
  const bolt = (cx, cy, k) => { g.fillStyle = "#19c6dc"; g.beginPath(); g.moveTo(cx + 12 * k, cy - 34 * k); g.lineTo(cx - 20 * k, cy + 4 * k); g.lineTo(cx - 2 * k, cy + 4 * k); g.lineTo(cx - 12 * k, cy + 34 * k); g.lineTo(cx + 20 * k, cy - 6 * k); g.lineTo(cx + 2 * k, cy - 6 * k); g.closePath(); g.fill(); };
  const spaced = (txt, cx, y, sp) => { let w = 0; for (const ch of txt) w += g.measureText(ch).width + sp; let x = cx - (w - sp) / 2; g.textAlign = "left"; for (const ch of txt) { g.fillText(ch, x, y); x += g.measureText(ch).width + sp; } };
  g.textBaseline = "middle";
  for (const cx of [512, 1536]) {
    g.fillStyle = "#15171b"; g.font = "italic 34px Georgia, serif";
    g.textAlign = "right"; g.fillText("TAURINA", cx - 32, 78); g.textAlign = "left"; g.fillText("GUARANÁ", cx + 32, 78); bolt(cx, 78, 0.85);
  }
  // frente: MANSTRE ENERGY ULTRA
  g.fillStyle = "#101216"; g.font = "bold 108px 'Trebuchet MS', Impact, sans-serif"; spaced("MANSTRE", 512, 735, 4);
  g.fillStyle = "#1ec7d0"; g.font = "bold 46px 'Trebuchet MS', sans-serif"; spaced("ENERGY", 512, 815, 22);
  g.fillStyle = "#101216"; g.font = "bold 54px 'Trebuchet MS', sans-serif"; spaced("ULTRA", 512, 880, 14);
  g.font = "13px sans-serif"; g.fillStyle = "#2a2d33"; g.textAlign = "left"; g.fillText("473 mL", 512 - 215, 960); g.textAlign = "right"; g.fillText("473 mL", 512 + 215, 960);
  g.textAlign = "center"; g.font = "11px sans-serif"; g.fillText("COMPOSTO LÍQUIDO PRONTO PARA CONSUMO À BASE DE TAURINA,", 512, 950); g.fillText("CAFEÍNA, GUARANÁ, GLUCURONOLACTONA E SUPLEMENTOS ALIMENTARES.", 512, 966);
  // costas: textinhos miúdos e tabela nutricional
  const bx = 1536; g.fillStyle = "#1b1d21"; g.textAlign = "left";
  const lorem = ["COMPOSTO LÍQUIDO PRONTO PARA CONSUMO À BASE DE TAURINA, CAFEÍNA, GUARANÁ,", "GLUCURONOLACTONA E SUPLEMENTOS ALIMENTARES. NÃO CONTÉM GLÚTEN.", "CONSUMA COM MODERAÇÃO. NÃO RECOMENDADO PARA CRIANÇAS, GESTANTES E LACTANTES.", "NÃO MISTURE COM ÁLCOOL. AGITE ANTES DE ABRIR. LATA PRESSURIZADA.", "SERVIR GELADO. RECICLE A LATA. MANTER LONGE DO FOGO E DE FACAS.", "CONTÉM: AÇÚCARES, VITAMINAS DO COMPLEXO B (B3, B5, B6, B12) E SORTE."];
  g.font = "14px sans-serif"; lorem.forEach((t, k) => g.fillText(t, bx - 300, 150 + k * 22));
  const tx = bx - 190, ty = 310, tw = 380, th = 520, rows = [["INFORMAÇÃO NUTRICIONAL", ""], ["Porção de 250 mL (1 copo)", ""], ["Valor energético", "112 kcal"], ["Carboidratos", "28 g"], ["  Açúcares totais", "27 g"], ["Proteínas", "0 g"], ["Gorduras totais", "0 g"], ["Sódio", "200 mg"], ["Taurina", "1000 mg"], ["Cafeína", "80 mg"], ["Guaraná", "50 mg"], ["Vitamina B6", "2 mg"], ["Vitamina B12", "2 µg"], ["Facas", "0 (ainda)"]];
  g.fillStyle = "#f4f4f2"; g.fillRect(tx, ty, tw, th); g.strokeStyle = "#1b1d21"; g.lineWidth = 4; g.strokeRect(tx, ty, tw, th);
  const rh = th / rows.length;
  rows.forEach(([a, b], k) => { const y = ty + k * rh + rh / 2; g.fillStyle = "#1b1d21"; g.font = (k === 0 ? "bold 22px" : "19px") + " sans-serif"; g.textAlign = "left"; g.fillText(a, tx + 12, y); g.textAlign = "right"; g.fillText(b, tx + tw - 12, y); if (k > 0) { g.lineWidth = k === 1 ? 6 : 1.5; g.beginPath(); g.moveTo(tx, ty + k * rh); g.lineTo(tx + tw, ty + k * rh); g.stroke(); } });
  g.font = "12px sans-serif"; g.textAlign = "left"; g.fillStyle = "#1b1d21"; g.fillText("Valores diários de referência com base em uma dieta de 2.000 kcal. Brincadeira de stream.", bx - 300, ty + th + 34); g.fillText("Fabricado por Manstre Energy Ltda · Lote 0001 · Val.: 12 meses · Indústria brasileira.", bx - 300, ty + th + 56);
  // rosto da referência, recortado com borda suave e encaixado na curva da lata
  if (faceImg) {
    const fw = 420, fh = 500, oc = document.createElement("canvas"); oc.width = fw; oc.height = fh; const o = oc.getContext("2d");
    const W0 = faceImg.naturalWidth, H0 = faceImg.naturalHeight;
    o.drawImage(faceImg, W0 * 0.176, H0 * 0.184, W0 * 0.605, H0 * 0.408, 0, 0, fw, fh);
    o.globalCompositeOperation = "destination-in"; const m = o.createRadialGradient(fw / 2, fh / 2, fh * 0.28, fw / 2, fh / 2, fh * 0.5); m.addColorStop(0, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,0)"); o.fillStyle = m; o.fillRect(0, 0, fw, fh);
    g.drawImage(oc, 512 - fw / 2, 110, fw, fh);
  }
  // gotas de condensação por cima de tudo
  for (let k = 0; k < 260; k++) { const x = rnd() * TW, y = -TOP + 20 + rnd() * 1240, r = 3 + rnd() * rnd() * 11; const d = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); d.addColorStop(0, "rgba(255,255,255,0.95)"); d.addColorStop(0.6, "rgba(215,220,226,0.35)"); d.addColorStop(1, "rgba(70,78,90,0.45)"); g.fillStyle = d; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); }
  canTex.update();
  // relevo: as gotas ficam levemente em alto-relevo
  const b = canBump.getContext(); b.fillStyle = "#808080"; b.fillRect(0, 0, 1024, 512); seed = 7;
  for (let k = 0; k < 220; k++) { const x = rnd() * 1024, y = rnd() * 512, r = 2 + rnd() * rnd() * 6; const d = b.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, "#fff"); d.addColorStop(1, "#808080"); b.fillStyle = d; b.beginPath(); b.arc(x, y, r, 0, 2 * Math.PI); b.fill(); }
  canBump.update();
}
drawCanWrap(null);
{ const img = new Image(); img.onload = () => drawCanWrap(img); img.src = "lata.webp"; }
const canMat = new BABYLON.StandardMaterial("canMat", scene); canMat.diffuseTexture = canTex; canMat.bumpTexture = canBump; canMat.bumpTexture.level = 0.35; canMat.emissiveColor = new BABYLON.Color3(0.12, 0.12, 0.13); canMat.specularColor = new BABYLON.Color3(0.85, 0.85, 0.85); canMat.specularPower = 48;
const canMetal = new BABYLON.StandardMaterial("canMetal", scene); canMetal.diffuseColor = new BABYLON.Color3(0.62, 0.64, 0.67); canMetal.emissiveColor = new BABYLON.Color3(0.1, 0.1, 0.11); canMetal.specularColor = new BABYLON.Color3(0.95, 0.95, 0.95); canMetal.specularPower = 64;
// UV da parte impressa: em volta = ângulo (igual ao cilindro de antes), na altura = posição real, então o corpo reto usa os 1024 px do meio
// e o ombro/fundo usam as margens de cima e de baixo da textura
function canWrapUV(m) {
  const pos = m.getVerticesData(BABYLON.VertexBuffer.PositionKind), uv = m.getVerticesData(BABYLON.VertexBuffer.UVKind), out = new Float32Array(uv.length);
  // descobre qual componente do UV original gira em volta da lata (o que muda entre vértices de mesma altura)
  let du = 0, dv = 0; for (let k = 1; k < pos.length / 3; k++) if (Math.abs(pos[k * 3 + 1] - pos[1]) < 1e-4) { du += Math.abs(uv[k * 2] - uv[0]); dv += Math.abs(uv[k * 2 + 1] - uv[1]); }
  const around = du > dv ? 0 : 1;
  for (let k = 0; k < pos.length / 3; k++) {
    const y = pos[k * 3 + 1], px = CAN_TOP_PX + (5.4 - y) / 4.8 * 1024;
    out[k * 2] = 1 - uv[k * 2 + around]; out[k * 2 + 1] = 1 - px / 1280;
  }
  m.setVerticesData(BABYLON.VertexBuffer.UVKind, out);
}
function makeCan() {
  // lata de alumínio de 473 mL: fundo côncavo com borda, corpo reto impresso, ombro que afina, gargalo, aro, tampa afundada e abre-lata
  const n = new BABYLON.TransformNode("can", scene);
  const lathe = (name, pts) => { const m = BABYLON.MeshBuilder.CreateLathe(name, { shape: pts.map(([r, y]) => new BABYLON.Vector3(r, y, 0)), tessellation: 40, sideOrientation: BABYLON.Mesh.DOUBLESIDE }, scene); m.parent = n; m.material = canMetal; m.isPickable = false; return m; };
  // parte impressa: da curva do fundo até o gargalo, numa peça só (o rótulo cobre a altura toda)
  const body = lathe("canBody", [[1.36, 0.16], [1.46, 0.38], [1.5, 0.6], [1.5, 5.4], [1.46, 5.62], [1.32, 5.9], [1.16, 6.1]]); body.material = canMat;
  canWrapUV(body);
  lathe("canBottom", [[0, 0.25], [1.0, 0.25], [1.1, 0.0], [1.3, 0.04], [1.36, 0.16]]);
  lathe("canTop", [[1.16, 6.1], [1.1, 6.28], [1.2, 6.33], [1.2, 6.42], [1.02, 6.42], [1.0, 6.2], [0.0, 6.2]]);
  const tab = BABYLON.MeshBuilder.CreateBox("canTab", { width: 1.0, height: 0.07, depth: 0.6 }, scene); tab.parent = n; tab.position.set(0.05, 6.27, 0); tab.material = canMetal; tab.isPickable = false;
  const ring = BABYLON.MeshBuilder.CreateTorus("canRing", { diameter: 0.5, thickness: 0.1, tessellation: 18 }, scene); ring.parent = n; ring.position.set(0.36, 6.3, 0); ring.material = canMetal; ring.isPickable = false;
  n.scaling.setAll(0.18);                      // do tamanho do jogador (~1,2 de altura)
  return n;
}
// ponto onde um jogador consegue chegar: em cima da cama (qualquer lugar) ou no chão livre do quarto.
// Nunca em cima de móvel (escrivaninha, PC, armário, mesa de cabeceira, fornalha, pés da cama) nem em área bloqueada.
// A lata nasce na MESMA altura que você: em cima da cama se você está na cama; no chão (inclusive debaixo da cama) se está embaixo.
function canSpot(x, z, naCama) {
  if (naCama) {
    if (!(Math.abs(x) <= BED.w / 2 - 1.5 && x >= -BED.w / 2 + 1.5 && Math.abs(z) <= BED.l / 2 - 1.5)) return null;
    const cell = cellAt(x, z); if (cell < 0) return null;
    return Math.max(BED.top, colTop(cell));
  }
  if (x < ROOM.x1 + 2 || x > ROOM.x2 - 2 || z < ROOM.z1 + 2 || z > ROOM.z2 - 2) return null;
  for (const o of solids) if (x > o.x1 - 2 && x < o.x2 + 2 && z > o.z1 - 2 && z < o.z2 + 2) return null;    // móveis e pés da cama (com folga)
  if (Math.abs(x - FURNACE_POS.x) < 7 && Math.abs(z - FURNACE_POS.z) < 6) return null;                     // fornalha
  return 0;
}
function spawnCan(by) {
  const naCama = player.position.y > BED.top - 2;
  for (let t = 0; t < 80; t++) {
    const a = Math.random() * Math.PI * 2, d = 12 + Math.random() * 20;       // de 12 a 32 de distância de você
    const x = player.position.x + Math.cos(a) * d, z = player.position.z + Math.sin(a) * d;
    const y = canSpot(x, z, naCama); if (y === null) continue;
    const n = makeCan(); n.position.set(x, y, z); n.baseY = y; n.life = 120; n.by = by || ""; cans.push(n);
    if (by) toast(`🥤 ${by} abriu lata Manstre`, "chat");
    return true;
  }
  return false;
}
const canSound = new Audio("giobozo-make-some-noise.mp3"); canSound.preload = "auto"; canSound.volume = 0.9;   // "Giobozo, make some noise": toca toda vez que pega uma lata
function collectCan(n) {
  n.dispose(); cans.splice(cans.indexOf(n), 1); boostT = BOOST_TIME; boostBy = n.by || "";
  toast(`${n.by ? n.by + " " : ""}brigado pera lata 🤝🍐🥤`, "good");     // texto exato pedido: "fulano brigado pera lata 🤝🍐🥤"
  try { hiss(); setTimeout(() => shing(1.8), 120); } catch {}
  try { canSound.currentTime = 0; canSound.play().catch(() => {}); } catch {}
}
function updateEnergy(dt) {
  if (boostT > 0) { boostT -= dt; if (boostT <= 0) { boostT = 0; toast("🥤 Manstre acabou", ""); } }
  const bt = $("boostTag"); if (bt) { bt.classList.toggle("on", boostT > 0); if (boostT > 0) bt.textContent = `⚡ Velocidade ${BOOST_MULT}x · ${Math.ceil(boostT)}s${boostBy ? " · " + boostBy : ""}`; }
  // resgates do chat esperando: nascem assim que achar um lugar livre (se falhar, tenta de novo no próximo quadro)
  if (canQueue.length && started && !S.over && spawnCan(canQueue[0])) canQueue.shift();
  for (let q = cans.length - 1; q >= 0; q--) {
    const n = cans[q]; n.life -= dt; n.rotation.y += dt * 1.6; n.position.y = n.baseY + 0.12 + Math.sin(performance.now() / 350 + q) * 0.07;
    const dx = player.position.x - n.position.x, dz = player.position.z - n.position.z, dy = (player.position.y - (player.__jh || 0) - 0.55) - n.baseY;
    if (Math.hypot(dx, dz) < 1.4 && Math.abs(dy) < 2.2) { collectCan(n); break; }
    if (n.life <= 0) { n.dispose(); cans.splice(q, 1); toast("🥤 A lata de Manstre sumiu...", ""); }
  }
}
let magnetPulse = 0;

window.addEventListener("keydown", e => {
  if (e.key === "Tab") { e.preventDefault(); if (e.repeat) return; if (menu === "view") closeMenu(); else if (!menu) openMenu("view"); return; }
  // 1º Esc fecha o que está aberto; Esc sem nada aberto abre a pausa
  if (e.key === "Escape") { if (menu === "start") return; if (menu) { closeMenu(false); escClosedAt = performance.now(); } else if (started && !S.over) openMenu("pause"); return; }
  if (menu) return;
  keys[e.key.toLowerCase()] = true;
  if (e.key.toLowerCase() === "e" && !e.repeat) { grabCd = grabCdNow(); handGrab(); }
  if (e.key === " " && !e.repeat) { jetArm = ((pmode === "floor" || pmode === "bed" || pmode === "plat") && jumpH > 0.05) || pmode === "fall"; toggleRope(); }
  if (TEST && e.key === "1") chatCommand("lentidao");
  if (TEST && e.key === "3") phoneRing(true);
  if (TEST && e.key === "4") chatCommand("chuva", "teste");   // teste: chuva de facas   // teste: faz o telefone tocar
  if (TEST && e.key === "2") spawnCan("teste");   // teste: faz a lata aparecer já   // atalho só no teste
});
window.addEventListener("keyup", e => { keys[e.key.toLowerCase()] = false; if (e.key === " ") { jetArm = false; jetLock = false; } });
// se o jogo perde o foco (Esc, clique fora, alt-tab), solta todas as teclas pra ele não andar sozinho
const releaseKeys = () => { for (const k in keys) keys[k] = false; };
window.addEventListener("blur", releaseKeys);
document.addEventListener("visibilitychange", releaseKeys);
document.addEventListener("pointerlockchange", releaseKeys);
document.addEventListener("mouseleave", releaseKeys);
document.addEventListener("pointerlockerror", () => toast("Esse navegador não deixou travar o mouse — abre o jogo no Chrome ou Edge", "bad"));
document.querySelectorAll("#chatSim button").forEach(b => b.onclick = () => chatCommand(b.dataset.cmd));

const tmp = new BABYLON.Vector3();
let pmode = "bed";                 // bed | rope | floor
const GRAB_CD = 0.4; let grabCd = 0;
const nearRopeTop = () => pmode === "bed" && player.position.x > BED.w / 2 - 3 && Math.abs(player.position.z - ROPE_Z) < 3;
const nearRopeBottom = () => pmode === "floor" && Math.hypot(player.position.x - (BED.w / 2 + 2), player.position.z - ROPE_Z) < 3;
// Espaço longe da corda = pulo
function jump() { if ((pmode === "bed" || pmode === "floor" || pmode === "plat") && jumpH <= 0.01) { jumpV = 7; jumpH = 0.001; } }
function updateJump(dt) {
  if (jumpH <= 0 && jumpV <= 0) return;
  jumpV -= 22 * dt; jumpH = Math.max(0, jumpH + jumpV * dt);
  if (jumpH <= 0) jumpV = 0;
}
// destino do trampolim/teletransporte: onde você estava cavando (ou perto da corda)
function digTarget() {
  const [x, z] = S.lastDig || [BED.w / 2 - 4, ROPE_Z];
  const cx = BABYLON.Scalar.Clamp(x, -BED.w / 2 + 1.5, BED.w / 2 - 1.5), cz = BABYLON.Scalar.Clamp(z, -BED.l / 2 + 1.5, BED.l / 2 - 1.5);
  return new BABYLON.Vector3(cx, Math.max(BED.top, colTop(cellAt(cx, cz))) + 0.55, cz);
}
const nearTramp = () => pmode === "floor" && climbHas.tramp() && Math.hypot(player.position.x - TRAMP_POS.x, player.position.z - TRAMP_POS.z) < 2;
const nearTele = () => pmode === "floor" && climbHas.tele() && Math.hypot(player.position.x - TELE_POS.x, player.position.z - TELE_POS.z) < 2.2;
const nearBedSide = () => pmode === "floor" && (Math.abs(player.position.x) > BED.w / 2 || Math.abs(player.position.z) > BED.l / 2) && Math.abs(player.position.x) < BED.w / 2 + 3.5 && Math.abs(player.position.z) < BED.l / 2 + 3.5;
let fly = null, jetHold = 0, jetSnd = 0, jetArm = false, jetLock = false, jetUnder = false;   // jetUnder: começou o voo embaixo da cama      // jetLock: acabou o combustível segurando Espaço, só volta a ligar depois de soltar
let jetFuel = 1;               // 0..1: gasta voando e recarrega sozinho na MESMA velocidade (o tempo de recarga é igual ao tempo de voo)
const JET_MIN_START = 0.12;
const jetBar = document.createElement("div");
jetBar.style.cssText = "position:fixed;left:50%;bottom:150px;transform:translateX(-50%);width:230px;height:16px;border:2px solid #0d0d12;border-radius:9px;background:rgba(0,0,0,.55);overflow:hidden;display:none;z-index:6;pointer-events:none";
jetBar.innerHTML = '<div id="jetFill" style="height:100%;width:100%;background:linear-gradient(90deg,#ff6a00,#ffd23f)"></div><span style="position:absolute;left:0;right:0;top:-1px;text-align:center;font:700 11px sans-serif;color:#fff;text-shadow:0 1px 2px #000">🚀 COMBUSTÍVEL</span>';
document.body.appendChild(jetBar);
const jetFill = jetBar.firstChild;
function launch(to, dur) {             // voo em arco até a cama (trampolim)
  fly = { from: player.position.clone(), to, t: 0, dur }; pmode = "fly"; jumpH = 0; jumpV = 0; player.__jh = 0; dumping = false; healing = false;
}
function teleport() {
  const to = new BABYLON.Vector3(BED.w / 2 - 1.5, BED.top + 0.55, ROPE_Z); player.position.copyFrom(to); pmode = "bed"; jumpH = 0; jumpV = 0; player.__jh = 0;   // mesmo ponto de saída
  const f = $("cutFlash"); f.style.boxShadow = "inset 0 0 200px rgba(168,85,247,.9)"; f.classList.remove("show"); void f.offsetWidth; f.classList.add("show");
  setTimeout(() => f.style.boxShadow = "", 400); shing(2.2);
}
function boing() {
  try { audio = audio || new AudioContext(); const t = audio.currentTime, o = audio.createOscillator(), g = audio.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(520, t + 0.3);
    g.gain.setValueAtTime(0.3, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45); o.connect(g).connect(outNode()); o.start(t); o.stop(t + 0.5); } catch {}
}
function callElevator(up) {           // up = subir pra cama; senão descer
  elev.ride = false; elev.wantUp = up;
  elev.target = up ? 0 : BED.top;       // primeiro a plataforma vem até você
  elev.pending = true;
}
function updateClimb(dt) {
  const l = S.lv.climb;
  if (!jetFlames.length) makeFlames();
  // elevador
  if (climbHas.elev()) {
    const sp = 16 * dt;
    elev.y += Math.sign(elev.target - elev.y) * Math.min(sp, Math.abs(elev.target - elev.y));
    elevPlat.position.y = elev.y + 0.15;
    if (Math.abs(elev.y - elev.target) < 0.01) {
      if (elev.pending) { elev.pending = false;
        // só embarca quem ainda está esperando do lado da plataforma (quem desistiu e saiu andando fica onde está)
        if (elev.wantUp ? nearRopeBottom() : nearRopeTop()) { elev.ride = true; pmode = "elev"; elev.target = elev.wantUp ? BED.top : 0; } }
      else if (elev.ride) { elev.ride = false;
        if (elev.wantUp) { pmode = "plat"; jumpH = 0; jumpV = 0; player.__jh = 0; player.position.set(ELEV_X, elev.y + 0.85, ROPE_Z); }   // chegou: fica em pé na plataforma e anda até a cama
        else { pmode = "floor"; player.position.set(ELEV_X + 2.4, 0.55, ROPE_Z); } }
    }
    if (pmode === "elev") player.position.set(ELEV_X, elev.y + 0.85, ROPE_Z);
    else if (!elev.ride && !elev.pending && pmode !== "plat") elev.target = 0;   // ninguém nele: volta sozinho pra baixo e fica esperando no chão
  }
  // jetpack: segura Espaço do lado da cama
  const jetting = pmode === "jet";
  // o jetpack já vem instalado nas costas: pula (Espaço) e, no ar, aperta Espaço de novo e segura pra subir
  if (pmode !== "jet" && jetFuel < 1) jetFuel = Math.min(1, jetFuel + dt / (stat("fuel") * 2));      // recarrega na metade da velocidade do gasto       // recarrega sozinho quando não está voando
  // sem estar numa superfície (caindo, ou no ar depois de um pulo + novo aperto) e segurando Espaço: jetpack
  if (S.lv.jet >= 1 && keys[" "] && !jetLock && jetFuel >= JET_MIN_START && phone.st !== "call" &&      /* tocando pode voar (subir na cama não trava); só durante a ligação não */ ((pmode === "floor" || pmode === "bed" || pmode === "plat") ? (jetArm && jumpH > 0.05) : pmode === "fall")) {
    jetUnder = Math.abs(player.position.x) < BED.w / 2 && Math.abs(player.position.z) < BED.l / 2 && player.position.y < BED.top - 1;
    pmode = "jet"; jumpH = 0; jumpV = 0; fallV = 0; player.__jh = 0; player.position.y = Math.max(player.position.y, 1.1); jetArm = false; boing();
  }
  if (pmode === "jet") {
    jetFuel = Math.max(0, jetFuel - dt / stat("fuel"));
    if (!keys[" "] || jetFuel <= 0) { if (jetFuel <= 0 && keys[" "]) jetLock = true; pmode = "fall"; fallV = 0; fallSide = Math.abs(player.position.x) - BED.w / 2 > Math.abs(player.position.z) - BED.l / 2 ? "x" : "z"; }
    else {
      const prevY = player.position.y, prevX = player.position.x, prevZ = player.position.z;
      player.position.y += stat("thrust") * (boostT > 0 ? BOOST_MULT : 1) * dt;   // lata do Manstre: 2× também no voo
      if ((jetSnd -= dt) <= 0) { jetSnd = 0.25; hiss(); }
      // voo livre: anda pro lado com WASD (um pouco mais devagar que a caminhada)
      let hx = 0, hz = 0;
      if (keys.w || keys.arrowup) hz += 1; if (keys.s || keys.arrowdown) hz -= 1;
      if (keys.a || keys.arrowleft) hx -= 1; if (keys.d || keys.arrowright) hx += 1;
      if (phone.st === "call") { hx = 0; hz = 0; }
      if (hx || hz) {
        const fwd = camera.getDirection(BABYLON.Axis.Z); fwd.y = 0; fwd.normalize();
        const right = new BABYLON.Vector3(fwd.z, 0, -fwd.x);
        player.position.addInPlace(fwd.scale(hz).add(right.scale(hx)).normalize().scale(stat("speed") * 0.8 * (slowT > 0 ? SLOW_MULT : 1) * (boostT > 0 ? BOOST_MULT : 1) * dt));
      }
      // móveis e pés da cama continuam sólidos em qualquer altura; a sala tem limites
      for (const o of solids) {
        if (!blocks(o, prevY - 0.55)) continue;
        const qx = player.position.x, qz = player.position.z;
        if (qx > o.x1 - 0.4 && qx < o.x2 + 0.4 && qz > o.z1 - 0.4 && qz < o.z2 + 0.4) {
          const dl = qx - (o.x1 - 0.4), dr = o.x2 + 0.4 - qx, dn = qz - (o.z1 - 0.4), df = o.z2 + 0.4 - qz, m = Math.min(dl, dr, dn, df);
          if (m === dl) player.position.x = o.x1 - 0.4; else if (m === dr) player.position.x = o.x2 + 0.4; else if (m === dn) player.position.z = o.z1 - 0.4; else player.position.z = o.z2 + 0.4;
        }
      }
      player.position.x = BABYLON.Scalar.Clamp(player.position.x, ROOM.x1 + 0.5, ROOM.x2 - 0.5);
      player.position.z = BABYLON.Scalar.Clamp(player.position.z, ROOM.z1 + 0.5, ROOM.z2 - 0.5);
      furnaceCollide();
      player.position.y = Math.min(Math.max(player.position.y, heapGround(player.position.x, player.position.z) + 0.55), WALL_H - 4);
      // cama: estrutura + colchão ocupam a faixa de altura BED_UNDER..BED.top. Por baixo você bate a cabeça; pela lateral, nessa faixa, bate na beirada
      const inBed = Math.abs(player.position.x) < BED.w / 2 && Math.abs(player.position.z) < BED.l / 2;
      const feet = player.position.y - 0.55, head = player.position.y + EYE + 0.2;
      if (inBed && head > BED_UNDER && feet < BED.top) {
        const wasIn = Math.abs(prevX) < BED.w / 2 && Math.abs(prevZ) < BED.l / 2;
        if (!wasIn) { player.position.x = prevX; player.position.z = prevZ; }                      // bateu na lateral da cama
        else if (prevY + EYE + 0.2 <= BED_UNDER + 0.05) { player.position.y = BED_UNDER - EYE - 0.2; }   // bateu a cabeça embaixo do colchão
        else player.position.y = BED.top + 0.55;                                                  // já estava por cima
      }
      if (inBed && player.position.y - 0.55 >= BED.top - 0.05) {      // por cima da cama: o monte de facas e os travesseiros são chão, não atravessa
        const g = bedGroundY(player.position.x, player.position.z);
        if (player.position.y < g) player.position.y = g;
      }
    }
  }
  jetBar.style.display = (pmode === "jet" || jetFuel < 1) && S.lv.jet >= 1 && !S.over ? "" : "none"; jetFill.style.width = (jetFuel * 100) + "%";
  jetFlames.forEach(f => { f.isVisible = pmode === "jet"; if (f.isVisible) f.scaling.y = 0.8 + Math.random() * 0.5; });
  // trampolim: pisou, voou
  if (nearTramp() && !fly) { boing(); launch(new BABYLON.Vector3(BED.w / 2 - 1.5, BED.top + 0.55, ROPE_Z), 1.1); }   // mesmo ponto de saída da corda/escada/elevador
  if (pmode === "fly" && fly) {
    fly.t += dt; const u = Math.min(1, fly.t / fly.dur);
    BABYLON.Vector3.LerpToRef(fly.from, fly.to, u, player.position);
    player.position.y += Math.sin(u * Math.PI) * 9;
    if (u >= 1) { player.position.copyFrom(fly.to); pmode = "bed"; fly = null; shake = 0.6; stomp(0.25); }
  }
  // teletransporte gira
  if (l >= 5) teleRing.rotation.y += dt * 2, teleRing.position.y = 1 + Math.sin(performance.now() / 300) * 0.25;
}
function jumpOffClimb() {               // pula fora da corda / escada / elevador e cai no chão
  elev.ride = false; elev.pending = false;
  player.position.x = BED.w / 2 + (pmode === "elev" ? 4.6 : 3.2); fallV = 0; fallSide = "x"; pmode = "fall";
}
function toggleRope() {
  if (pmode === "rope" || pmode === "elev") { jumpOffClimb(); return; }
  const top = nearRopeTop(), bottom = nearRopeBottom();
  if (climbHas.elev() && !ropeUsable() && (top || bottom)) { callElevator(bottom); return; }   // no ?teste, com escada e elevador: Espaço = escada, E = elevador
  if ((!top && !bottom) || !ropeUsable()) { jump(); return; }
  jumpH = 0; jumpV = 0; player.__jh = 0;
  pmode = "rope"; player.position.set(BED.w / 2 + 1.6, top ? BED.top - 0.3 : 1, ROPE_Z);
}
function update(dt) {
  if (S.over) return;
  hintT -= dt; updateHand(dt); updateFalling(dt); updatePhone(dt); updateSelling(dt); updateTaking(dt);
  // segurar E ou o botão do mouse continua pegando
  grabCd -= dt;
  if ((keys.e || mouseHeld) && grabCd <= 0) { grabCd = grabCdNow(); handGrab(); }
  let fx = 0, fz = 0;
  if (keys.w || keys.arrowup) fz += 1; if (keys.s || keys.arrowdown) fz -= 1;
  const cena = gioPhase !== "away";      // na cena final você só assiste
  if (keys.a || keys.arrowleft) fx -= 1; if (keys.d || keys.arrowright) fx += 1;
  if (cena || phone.st === "call") { fx = 0; fz = 0; }   // na ligação você fica parado ouvindo
  if (pmode === "rope") {           // na corda: W sobe, S desce
    player.position.y += fz * (S.lv.climb >= 1 ? 10 : 4) * (slowT > 0 ? SLOW_MULT : 1) * dt;
    if (player.position.y >= BED.top + 0.55) { pmode = "bed"; player.position.set(BED.w / 2 - 1.5, BED.top + 0.55, ROPE_Z); }
    if (player.position.y <= 0.55) { pmode = "floor"; player.position.set(BED.w / 2 + 3, 0.55, ROPE_Z); }
  } else if ((fx || fz) && pmode !== "fly" && pmode !== "elev" && pmode !== "jet") {
    const fwd = camera.getDirection(BABYLON.Axis.Z); fwd.y = 0; fwd.normalize();
    const right = new BABYLON.Vector3(fwd.z, 0, -fwd.x);
    const dir = fwd.scale(fz).add(right.scale(fx)).normalize();
    const running = keys.shift && fz > 0;           // Shift = corre (só pra frente)
    const ox = player.position.x, oz = player.position.z;
    player.position.addInPlace(dir.scale(stat("speed") * (running ? RUN_MULT : 1) * (slowT > 0 ? SLOW_MULT : 1) * (boostT > 0 ? BOOST_MULT : 1) * dt));
    if (pmode === "floor" && !onTop && !onFurnace) {     // pilha de bagunça: só se sobe pela base; a lateral é parede (escorrega ao longo dela)
      const lim = floorBase + jumpH + 2;     // o primeiro degrau (baixinho) dá pra subir andando
      if (heapGround(player.position.x, player.position.z) > lim) {
        if (heapGround(player.position.x, oz) <= lim) player.position.z = oz;
        else if (heapGround(ox, player.position.z) <= lim) player.position.x = ox;
        else { player.position.x = ox; player.position.z = oz; }
      }
    }
  }
  // corrida: câmera abre um pouquinho pra dar sensação de velocidade
  const wantFov = BASE_FOV * (keys.shift && fz > 0 && pmode !== "rope" ? 1.12 : 1) * (slowT > 0 ? 0.9 : 1);
  camera.fov += (wantFov - camera.fov) * Math.min(1, dt * 8);
  updateClimb(dt);
  if (pmode === "plat") {          // em pé na plataforma do elevador lá no alto: anda até a cama (ou cai pelos outros lados)
    updateJump(dt);
    const qx = player.position.x, qz = player.position.z;
    if (qx < ELEV_X - 1.6) { pmode = "bed"; player.position.x = Math.min(qx, BED.w / 2 - 0.3); jumpH = 0; jumpV = 0; player.__jh = 0; }
    else if (qx > ELEV_X + 1.9 || Math.abs(qz - ROPE_Z) > 1.9) { pmode = "fall"; fallV = -Math.max(0, jumpV); jumpH = 0; jumpV = 0; player.__jh = 0; fallSide = "x"; }
    else player.position.y = elev.y + 0.85 + jumpH;
  }
  if (pmode === "bed" && player.position.x < -BED.w / 2 + 0.6) player.position.x = -BED.w / 2 + 0.6;   // parede do armário
  if (pmode === "bed") {
    // passou da beirada: pula da cama e cai no chão
    const ex = Math.abs(player.position.x) - BED.w / 2, ez = Math.abs(player.position.z) - BED.l / 2;
    if (ex > 0 || ez > 0) {                  // passou da beirada (sem parede invisível)
      fallSide = ex > ez ? "x" : "z";       // sai andando: sem teleporte, o próprio passo leva pra fora
      pmode = "fall"; fallV = -jumpV; jumpH = 0; jumpV = 0; player.__jh = 0; dumping = false; healing = false;
    }
  }
  if (pmode === "fall") {
    fallV += FALL_G * dt; const fallY0 = player.position.y; player.position.y -= fallV * dt;
    // caindo (ou soltando o jetpack) por cima do colchão: pousa nele
    const gBed = Math.abs(player.position.x) < BED.w / 2 && Math.abs(player.position.z) < BED.l / 2 ? bedGroundY(player.position.x, player.position.z) : 0;
    if (fallV > 0 && gBed && fallY0 >= gBed - 0.6 && player.position.y <= gBed) {      // chegou de cima no chão da cama (monte de facas, travesseiro ou colchão): para ali
      player.position.y = gBed; pmode = "bed"; jumpH = 0; jumpV = 0; player.__jh = 0; shake = Math.min(1.2, fallV / 30); stomp(0.35);
    }
    // enquanto está na altura da cama, não volta pra dentro dela (desliza pela beirada)
    // só não atravessa a lateral da cama se tentar voltar pra dentro enquanto cai
    if (pmode === "fall" && player.position.y + EYE + 0.2 > BED_UNDER && player.position.y <= BED.top + 0.55 && Math.abs(player.position.x) < BED.w / 2 && Math.abs(player.position.z) < BED.l / 2) {
      if (fallSide === "x") player.position.x = Math.sign(player.position.x) * BED.w / 2; else player.position.z = Math.sign(player.position.z) * BED.l / 2;
    }
    // caindo você continua indo pra onde apertar (WASD), mas paredes e móveis seguram
    player.position.x = BABYLON.Scalar.Clamp(player.position.x, ROOM.x1 + 0.5, ROOM.x2 - 0.5);
    player.position.z = BABYLON.Scalar.Clamp(player.position.z, ROOM.z1 + 0.5, ROOM.z2 - 0.5);
    for (const o of solids) {
      if (!blocks(o, fallY0 - 0.55)) continue;
      const qx = player.position.x, qz = player.position.z;
      if (qx > o.x1 - 0.4 && qx < o.x2 + 0.4 && qz > o.z1 - 0.4 && qz < o.z2 + 0.4) {
        const dl = qx - (o.x1 - 0.4), dr = o.x2 + 0.4 - qx, dn = qz - (o.z1 - 0.4), df = o.z2 + 0.4 - qz, m = Math.min(dl, dr, dn, df);
        if (m === dl) player.position.x = o.x1 - 0.4; else if (m === dr) player.position.x = o.x2 + 0.4; else if (m === dn) player.position.z = o.z1 - 0.4; else player.position.z = o.z2 + 0.4;
      }
    }
    // pousa no topo de móvel (criado-mudo, telefone): vinha por cima e atravessou a altura do tampo
    if (pmode === "fall" && fallV > 0) for (const o of solids) {
      if (o.top === undefined || (o.on && !o.on())) continue;
      const qx = player.position.x, qz = player.position.z;
      if (qx > o.x1 && qx < o.x2 && qz > o.z1 && qz < o.z2 && fallY0 - 0.55 >= o.top - 0.05 && player.position.y - 0.55 <= o.top) {
        player.position.y = o.top + 0.55; pmode = "floor"; onTop = o; onFurnace = false; shake = Math.min(1.2, fallV / 30); stomp(0.35); jumpH = 0; jumpV = 0; player.__jh = 0; break;
      }
    }
    if (pmode !== "fall") { /* pousou num móvel */ } else
    if (player.position.y > FURN_TOP + 0.5 || !overFurnace(player.position.x, player.position.z) || player.position.y + fallV * dt < FURN_TOP + 0.5) furnaceCollide();   // quem vem de cima e está pousando no topo não é empurrado pro lado
    if (pmode !== "fall") { /* já pousou */ } else if (fallV > 0 && !onFurnace && overFurnace(player.position.x, player.position.z) && player.position.y <= FURN_TOP + 0.55 && player.position.y + fallV * dt >= FURN_TOP + 0.55 - 0.05) {
      player.position.y = FURN_TOP + 0.55; pmode = "floor"; onFurnace = true; shake = Math.min(1.2, fallV / 30); stomp(0.35); jumpH = 0; jumpV = 0; player.__jh = 0;
    } else if (player.position.y <= heapGround(player.position.x, player.position.z) + 0.55) { floorBase = heapGround(player.position.x, player.position.z); player.position.y = floorBase + 0.55; pmode = "floor"; onFurnace = false; onTop = null; shake = Math.min(1.2, fallV / 30); stomp(0.35); }
  }
  if (pmode === "bed") {
    // altura do chão sob você, olhando também as casas em volta: quem sobe na pilha já "vê" a faca mais alta da frente
    // e a câmera sobe junto, sem atravessar as primeiras camadas (principalmente correndo ou com o boost).
    const groundY = bedGroundY(player.position.x, player.position.z);
    updateJump(dt);
    const baseY = player.position.y - (player.__jh || 0);
    player.__jh = jumpH;
    const rate = groundY > baseY ? 30 : 10;                 // sobe rápido; desce suave
    let ny = baseY + (groundY - baseY) * Math.min(1, dt * rate);
    if (ny < groundY - 0.12) ny = groundY - 0.12;            // nunca afunda abaixo da superfície (o olho fica sempre acima das facas)
    player.position.y = ny + jumpH;
  } else if (pmode === "floor") {
    player.position.x = BABYLON.Scalar.Clamp(player.position.x, ROOM.x1 + 0.5, ROOM.x2 - 0.5);
    player.position.z = BABYLON.Scalar.Clamp(player.position.z, ROOM.z1 + 0.5, ROOM.z2 - 0.5);
    // embaixo da cama dá pra andar: só os 4 pés atrapalham (estão na lista de sólidos). A fornalha não.
    const px = player.position.x, pz = player.position.z;
    for (const o of solids) {
      if (!blocks(o, player.position.y - 0.55)) continue;
      if (o.top !== undefined && o !== onTop && player.position.y - 0.55 - jumpH >= o.top - 0.6) continue;   // degrau baixinho (ex.: da pilha pro tampo do criado-mudo): passa direto e sobe
      const qx = player.position.x, qz = player.position.z;
      if (qx > o.x1 - 0.4 && qx < o.x2 + 0.4 && qz > o.z1 - 0.4 && qz < o.z2 + 0.4) {
        const dl = qx - (o.x1 - 0.4), dr = o.x2 + 0.4 - qx, dn = qz - (o.z1 - 0.4), df = o.z2 + 0.4 - qz, m = Math.min(dl, dr, dn, df);
        if (m === dl) player.position.x = o.x1 - 0.4; else if (m === dr) player.position.x = o.x2 + 0.4; else if (m === dn) player.position.z = o.z1 - 0.4; else player.position.z = o.z2 + 0.4;
      }
    }
    player.position.x = BABYLON.Scalar.Clamp(player.position.x, ROOM.x1 + 0.5, ROOM.x2 - 0.5);   // nenhum móvel empurra pra dentro da parede
    player.position.z = BABYLON.Scalar.Clamp(player.position.z, ROOM.z1 + 0.5, ROOM.z2 - 0.5);
    const fdx = px - FURNACE_POS.x, fdz = pz - FURNACE_POS.z;
    if (onFurnace && player.position.y < FURN_TOP) onFurnace = false;      // foi levado pro chão por outro caminho (corda, elevador...)
    if (onTop && (player.position.y < onTop.top || (onTop.on && !onTop.on()))) onTop = null;
    if (onTop && !onFurnace) {
      // em cima de um móvel: saiu da beirada, cai
      const o = onTop;
      const hgOut = heapGround(player.position.x, player.position.z);
      if (!(player.position.x > o.x1 - 0.1 && player.position.x < o.x2 + 0.1 && player.position.z > o.z1 - 0.1 && player.position.z < o.z2 + 0.1) && hgOut >= o.top - 0.8) { onTop = null; floorBase = hgOut; player.position.y = floorBase + 0.55 + jumpH; }   // saiu pro lado da pilha: continua andando, sem queda
      else if (!(player.position.x > o.x1 - 0.1 && player.position.x < o.x2 + 0.1 && player.position.z > o.z1 - 0.1 && player.position.z < o.z2 + 0.1)) { onTop = null; pmode = "fall"; fallV = -Math.max(0, jumpV); player.position.y = o.top + 0.55 + jumpH; jumpH = 0; jumpV = 0; player.__jh = 0; fallSide = "x"; }
      else { updateJump(dt); player.position.y = o.top + 0.55 + jumpH; }
    } else if (onFurnace) {
      // em cima da fornalha: a chaminé é sólida; saiu da beirada, cai
      const cx = player.position.x - (FURNACE_POS.x + 2), cz = player.position.z - (FURNACE_POS.z + 1.5), cd = Math.hypot(cx, cz);
      if (cd < 1.3) { const ux = cd > 1e-3 ? cx / cd : 1, uz = cd > 1e-3 ? cz / cd : 0; player.position.x = FURNACE_POS.x + 2 + ux * 1.3; player.position.z = FURNACE_POS.z + 1.5 + uz * 1.3; }
      if (!overFurnace(player.position.x, player.position.z, 0.1)) { onFurnace = false; pmode = "fall"; fallV = -Math.max(0, jumpV); player.position.y = FURN_TOP + 0.55 + jumpH; jumpH = 0; jumpV = 0; player.__jh = 0; fallSide = "x"; }
      else { updateJump(dt); player.position.y = FURN_TOP + 0.55 + jumpH; }
    } else {
      if (Math.abs(fdx) < 4.6 && Math.abs(fdz) < 3.6) { if (4.6 - Math.abs(fdx) < 3.6 - Math.abs(fdz)) player.position.x = FURNACE_POS.x + Math.sign(fdx) * 4.6; else player.position.z = FURNACE_POS.z + Math.sign(fdz) * 3.6; }
      updateJump(dt);
      const hg = heapGround(player.position.x, player.position.z);         // no chão ou andando na pilha de bagunça
      if (hg === 0 && (player.position.x < HEAP.x0 - 3 || player.position.x > HEAP.x1 + 3 || player.position.z < HEAP.z0 - 3)) floorBase = 0;
      else floorBase += (hg - floorBase) * Math.min(1, dt * (hg > floorBase ? 12 : 9));
      player.position.y = floorBase + 0.55 + jumpH + heapEyeLift(floorBase);
      // da pilha (ou pulando) dá pra passar pro tampo de um móvel que está na altura dos pés
      for (const o of solids) {
        if (o.top === undefined || (o.on && !o.on())) continue;
        const qx = player.position.x, qz = player.position.z, feet = floorBase + jumpH;
        if (qx > o.x1 && qx < o.x2 && qz > o.z1 && qz < o.z2 && feet >= o.top - 0.6 && feet < o.top + 1.5) {      // já em cima da área do tampo
          onTop = o; floorBase = 0; jumpH = 0; jumpV = 0; player.__jh = 0; player.position.x = BABYLON.Scalar.Clamp(qx, o.x1 + 0.05, o.x2 - 0.05); player.position.z = BABYLON.Scalar.Clamp(qz, o.z1 + 0.05, o.z2 - 0.05); player.position.y = o.top + 0.55; break;
        }
      }
    }
  }
  const promptEl = document.getElementById("prompt");
  const L = S.lv.climb;
  promptEl.textContent = pmode === "plat" ? "E · descer de elevador 🛗" : nearTray() && !phoneBusy() ? (taking ? `🔩 Pegando... ${fmt(S.trayN)} na bandeja` : S.trayN > 0 ? `E · pegar ${fmt(S.trayN)} barra${S.trayN > 1 ? "s" : ""} de aço 🔩` : "Bandeja vazia — derrete facas na fornalha") : nearRat() && !phoneBusy() ? (selling ? `🐀 Vendendo... ${fmt(S.steelN)} barra${S.steelN > 1 ? "s" : ""} com você` : S.steelN > 0 ? `E · vender ${fmt(S.steelN)} barra${S.steelN > 1 ? "s" : ""} pro rato 🐀` : "Rato mafioso: traz barras de aço") : phone.st === "call" ? "📞 Ouvindo a ligação..." : (phone.st === "ring" && nearPhone()) ? "E · atender o telefone 📞" : nearTele() ? "E · teletransporte pra cama 🌀" : pmode === "elev" ? "🛗 Elevador... ESPAÇO · pular fora" : pmode === "rope" ? "W sobe · S desce · ESPAÇO · pular fora 🪂" : pmode === "jet" ? "🚀 Segura Espaço..." : (climbHas.elev() && nearRopeBottom()) ? "E · chamar o elevador 🛗" + (ropeUsable() ? " · ESPAÇO · subir pela escada" : "") : (climbHas.elev() && nearRopeTop()) ? "E · descer de elevador 🛗" + (ropeUsable() ? " · ESPAÇO · descer pela escada" : "") : nearKit() && !hasGlove() ? (healing ? `🩹 Curando a mão... ${Math.floor(S.handHp / handMax() * 100)}%` : S.handHp < handMax() ? "E · fazer curativo na mão 🩹" : "Kit de curativo") : nearCell() ? "E · abrir a loja no celular 📱" : nearFurnace() ? (dumping ? `🔥 Despejando... ${fmt(S.carrying)} na mochila` : S.carrying > 0 ? `E · despejar ${fmt(S.carrying)} faca${S.carrying > 1 ? "s" : ""} na fornalha` : "Mochila vazia") : nearRopeTop() && ropeUsable() ? (L >= 1 ? "ESPAÇO · descer pela escada" : "ESPAÇO · descer pela corda de lençol") : nearRopeBottom() && ropeUsable() ? (L >= 1 ? "ESPAÇO · subir pela escada" : "ESPAÇO · subir pela corda") : pmode === "rope" ? "W sobe · S desce" : "";
  shake = Math.max(0, shake - dt * 2.5);
  camera.position.set(player.position.x + (Math.random() - 0.5) * shake * 0.3, player.position.y + EYE + (Math.random() - 0.5) * shake * 0.3, player.position.z);
  camera.rotation.x = BABYLON.Scalar.Clamp(camera.rotation.x, -1.3, 1.3);
  updateBody(dt);

  // sem coleta automática: só o !ajuda do chat puxa facas sozinho por alguns segundos
  magnetPulse = Math.max(0, magnetPulse - dt);
  if (slowT > 0) { slowT -= dt; if (slowT <= 0) { slowT = 0; toast("🐇 Lentidão acabou — velocidade normal", ""); } }
  updateEnergy(dt);
  // efeito na tela enquanto está lento
  $("slowFx").classList.toggle("on", slowT > 0);
  $("slowTag").classList.toggle("on", slowT > 0);
  if (slowT > 0) $("slowTag").textContent = `🌀 Lento · ${Math.ceil(slowT)}s · ${slowBy}`;
  radiusRing.isVisible = false;
  if (magnetPulse > 0) { grabAcc += 10 * dt; if (grabAcc >= 1) { const n = Math.floor(grabAcc); grabAcc -= n; const g = grabKnives(n, stat("reach") * 3); if (g > 0) phoneContinuous(g / 10); } }
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    BABYLON.Vector3.TransformCoordinatesToRef(HAND_REST, camera.getWorldMatrix(), tmp);
    BABYLON.Vector3.LerpToRef(f.position, tmp, Math.min(1, dt * 12), f.position);
    f.scaling.scaleInPlace(Math.max(0.85, 1 - dt * 4));
    if (BABYLON.Vector3.Distance(f.position, tmp) < 0.15) { f.dispose(); flying.splice(i, 1); }
  }
  for (const p of P) {
    if (p.bd) { p.mesh.thinInstanceBufferUpdated("matrix"); p.bd = false; }
    if (p.cd) { p.mesh.thinInstanceBufferUpdated("color"); p.cd = false; }
  }
  updateCore();
  const capMax = stat("capacity");
  bag.scaling.setAll(1 + Math.min(1.5, S.carrying / Math.max(1, capMax)));

  // fornalha
  if (S.queue > 0) {
    S.meltAcc += stat("melt") * dt;
    const n = Math.min(S.queue, Math.floor(S.meltAcc));
    if (n > 0) {                       // derrete na ordem em que entrou; cada faca mostra o próprio valor
      S.meltAcc -= n; S.queue -= n; S.total += n;
      for (let q = 0; q < n; q++) { S.trayN += 1; S.trayV += KTYPES[S.queueT.shift() ?? 0].mult * stat("yield"); }   // cada faca derretida vira uma barra na bandeja da porta de trás
      hiss();
    }
  } else S.meltAcc = 0;
  updateFurnaceTag(dt); updateDump(dt); updateHeal(dt);
  mouthMat.emissiveColor = S.queue > 0
    ? new BABYLON.Color3(1, 0.3 + Math.sin(performance.now() / 120) * 0.15, 0.05)
    : new BABYLON.Color3(0.35, 0.12, 0.05);

  // Giobozo: anda DE VERDADE conforme a cama esvazia. Parado quando você não limpa nada (sem passo fantasma).
  // Com a cama 100% vazia ele chega, deita, e aí vem a faca que esqueceram.
  S.elapsed += dt;
  const cleared = bedReady ? BABYLON.Scalar.Clamp(1 - knivesOnBed() / GOAL, 0, 1) : 0;
  const fim = bedReady && knivesOnBed() < FIM_FACAS;        // "cama limpa": sobrando uma faca perdida num canto ainda conta
  if (gioPhase === "away") {
    const target = fim ? 1 : Math.min(cleared, 0.985);                 // só chega no pé da cama quando ela está 100% limpa
    const mv = Math.max(0, Math.min(target - gioWalk, GIO_SPEED * dt));         // só anda se tem pra onde ir
    gioWalk += mv; gioStepAcc += mv;
    if (gioStepAcc >= GIO_STRIDE) {                                             // um passo a cada trecho andado
      gioStepAcc -= GIO_STRIDE; stepT = 0.9;
      const near = 1 - BABYLON.Scalar.Clamp(BABYLON.Vector3.Distance(gio.position, player.position) / 260, 0, 1);
      stomp(0.12 + near * 0.88); shake = Math.max(shake, 0.25 + near * 1.8);
    }
    BABYLON.Vector3.LerpToRef(DOOR_POS, BEDSIDE_POS, gioWalk, gio.position);
    gio.rotation.set(0, Math.atan2(BEDSIDE_POS.x - DOOR_POS.x, BEDSIDE_POS.z - DOOR_POS.z), 0);
    if (stepT > 0) { stepT -= dt; gio.position.y = Math.max(0, Math.sin((stepT / 0.9) * Math.PI)) * 2; }
    updateGioShadow();
    if (fim && gioWalk >= 0.999) { gioPhase = "lying"; phaseT = 0; stomp(1); shake = 3; }
  } else {
    phaseT += dt;
    // deita de barriga pra cima, com a cabeça no travesseiro
    const t = Math.min(1, phaseT / 1.4), e = t * t * (3 - 2 * t);
    gio.rotationQuaternion = BABYLON.Quaternion.RotationAxis(new BABYLON.Vector3(0, 1, 1).normalize(), Math.PI * e);
    gio.position.set(BABYLON.Scalar.Lerp(BEDSIDE_POS.x, 0, e), BABYLON.Scalar.Lerp(0, BED.top + 2.0 * GIO_SCALE, e), BABYLON.Scalar.Lerp(BEDSIDE_POS.z, -BED.l / 2 + 2, e));
    if (phaseT > 1.4 && !gioLaid) { gioLaid = true; stomp(1); shake = 3; }
    // a câmera olha pra barriga dele durante a cena
    gio.computeWorldMatrix(true); belly.computeWorldMatrix(true);
    const bp = belly.getAbsolutePosition(), cp = camera.position, dx = bp.x - cp.x, dy = bp.y - cp.y, dz = bp.z - cp.z;
    const wantY = Math.atan2(dx, dz), wantX = BABYLON.Scalar.Clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -1.3, 1.3);
    const k = Math.min(1, dt * 2.5); let dyaw = wantY - camera.rotation.y; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    camera.rotation.y += dyaw * k; camera.rotation.x += (wantX - camera.rotation.x) * k;
    // a faca esquecida cai do teto na barriga
    if (phaseT > 2.4 && !forgottenKnife) {
      forgottenKnife = flyBases[0].createInstance("esquecida"); forgottenKnife.isVisible = true; forgottenKnife.scaling.setAll(FORGOTTEN_SCALE);
      forgottenKnife.rotation.set(Math.PI / 2, 0.4, 0);          // ponta pra baixo
      forgottenKnife.position.set(bp.x, bp.y + 90, bp.z); forgottenV = 0; shing(0.7);
    }
    if (forgottenKnife && !knifeHit) {
      forgottenV += 160 * dt; forgottenKnife.position.y -= forgottenV * dt;
      const stopY = bp.y + 0.4 * FORGOTTEN_SCALE;               // a ponta afunda um pouco na barriga
      if (forgottenKnife.position.y <= stopY) { forgottenKnife.position.y = stopY; knifeHit = true; hitT = 0; stomp(1); shake = 3.5; showScream("AAAAAAAAAAI!!"); }
    }
    if (knifeHit) { hitT += dt; if (hitT > 3.2) endGame("twist"); }
  }
}
let gioLaid = false, forgottenKnife = null, forgottenV = 0, knifeHit = false, hitT = 0;
const FORGOTTEN_SCALE = GIO_SCALE * 1.7;     // a faca esquecida é enorme perto de você, pra dar pra ver bem
function showScream(txt) {
  const d = document.createElement("div"); d.id = "scream"; d.textContent = txt;
  d.style.cssText = "position:fixed;left:0;right:0;top:30%;text-align:center;font:900 90px system-ui;color:#fff;text-shadow:0 0 18px #e11d48,0 4px 0 #7f1d1d;z-index:20;pointer-events:none;letter-spacing:4px";
  document.body.appendChild(d); setTimeout(() => d.remove(), 3000);
}

// ---------- menus (pausa) ----------
let menu = null, started = false, ignoreUnlock = false;
const MENUS = { shop: "shopModal", view: "shopModal", pause: "pauseMenu", start: "startScreen" };
function openMenu(name) {
  if (menu) $(MENUS[menu]).classList.add("hidden");
  menu = name; releaseKeys(); mouseHeld = false; dumping = false; selling = false; taking = false;
  $(MENUS[name]).classList.remove("hidden");
  if (name === "shop" || name === "view") {
    $("shopTitle").textContent = name === "shop" ? "GioShop — celular do Giobozo" : "📋 Upgrades (só olhando)";
    $("shopHint").textContent = name === "shop" ? "Esc fecha" : "Pra comprar, vai no celular caído embaixo da cama · Tab fecha";
    $("shopModal").classList.toggle("viewOnly", name === "view");
    $("shopModal").classList.toggle("monitor", name === "shop");
    renderHud();
  }
  if (document.pointerLockElement === canvas) { ignoreUnlock = true; document.exitPointerLock(); }
  save(); flashSave();
}
let escClosedAt = -1e9;
function closeMenu(lock = true) {
  if (!menu || menu === "zoom") return;
  if (menu === "shop" && zoomRot) { camera.rotation.copyFrom(zoomRot); zoomRot = null; }
  $(MENUS[menu]).classList.add("hidden"); menu = null; started = true;
  // o navegador não deixa travar o mouse num Esc: aí o próximo clique trava (sem abrir a pausa)
  if (lock) lockMouse(); else toast("🖱️ Clique pra voltar a jogar", "");
}
document.addEventListener("pointerlockchange", () => {
  const locked = document.pointerLockElement === canvas;
  const justClosed = performance.now() - escClosedAt < 600;      // o mesmo Esc que fechou a loja/Tab não abre a pausa
  if (!locked && !menu && started && !ignoreUnlock && !justClosed && !S.over) openMenu("pause");   // Esc soltou o mouse: pausa
  ignoreUnlock = false;
});
function flashSave() { const el = $("saveIcon"); el.classList.remove("show"); void el.offsetWidth; el.classList.add("show"); }

// ---------- interface ----------
const $ = id => document.getElementById(id);
let activeCat = "eu";
function buildShop() {
  const tabs = $("shopTabs"), root = $("upgrades"); tabs.innerHTML = ""; root.innerHTML = "";
  for (const [ck, g] of Object.entries(UPGRADES)) {
    const t = document.createElement("button"); t.className = "cat" + (g.locked ? " locked" : ""); t.dataset.cat = ck;
    t.innerHTML = `<span class="ic">${g.icon}</span><span>${g.title}${g.locked ? " 🔒" : ""}</span>`;
    t.onclick = () => { activeCat = ck; showCat(); };
    if (g.hideUntil) { t.style.display = g.hideUntil() ? "" : "none"; g.tab = t; }
    tabs.appendChild(t);
    const div = document.createElement("div"); div.className = "group"; div.dataset.cat = ck;
    div.innerHTML = `<h3>${g.icon} ${g.title}</h3>`;
    if (g.locked) div.innerHTML += `<p class="soon">🔒 Em breve. Essa ferramenta ainda está sendo inventada.</p>`;
    for (const [key, def] of Object.entries(g.items)) {
      const b = document.createElement("button"); b.className = "up"; b.dataset.key = key;
      b.onclick = () => buy(key, def);
      div.appendChild(b); def.btn = b;
    }
    root.appendChild(div);
  }
  showCat();
}
function showCat() {
  for (const el of document.querySelectorAll("#shopTabs .cat")) el.classList.toggle("on", el.dataset.cat === activeCat);
  for (const el of document.querySelectorAll("#upgrades .group")) el.style.display = el.dataset.cat === activeCat ? "" : "none";
}
function buy(key, def) {
  if (menu !== "shop" || phoneBusy()) return;
  if (def.step) {                       // subida: só compra o próximo da fila
    if (S.lv.climb !== def.step - 1 || S.bars < def.price) return;
    S.bars -= def.price; S.lv.climb = def.step;
    toast(`${def.icon} ${def.name} comprado!`, "good"); applyClimbVisuals(); return;
  }
  const c = upCost(def, S.lv[key]);
  if (S.bars < c || (def.max && S.lv[key] >= def.max) || (def.hideUntil && !def.hideUntil())) return;
  S.bars -= c; S.lv[key]++;
  if (key === "glove") { S.handHp = handMax(); updateHandLook(); }
  if (key === "hp") { S.handHp += 4; updateHandLook(); }
  toast(key === "jet" ? "🚀 Jetpack instalado nas suas costas! Pula e segura ESPAÇO no ar, em qualquer lugar" : `⬆️ ${def.name} nível ${S.lv[key]}`, "good");
}

const PERKS = [
  { r: "comum",    w: 55, list: [["Cadarço novo", "speed", 1.1], ["Bolso extra", "capacity", 1.1], ["Luva grudenta", "radius", 1.1], ["Lenha seca", "melt", 1.1]] },
  { r: "raro",     w: 30, list: [["Tênis de mola", "speed", 1.25], ["Mochila de trilha", "capacity", 1.3], ["Ímã de geladeira", "radius", 1.25], ["Carvão turbinado", "melt", 1.3], ["Molde de prata", "yield", 1.2]] },
  { r: "epico",    w: 12, list: [["Patins a jato", "speed", 1.5], ["Carrinho de mão", "capacity", 1.7], ["Fornalha dupla", "melt", 1.7], ["Molde de ouro", "yield", 1.5]] },
  { r: "lendario", w: 3,  list: [["Faca do 67", "yield", 2.67], ["Sono pesado do Giobozo", "melt", 2.5]] },
];
const RARITY_LABEL = { comum: "Comum", raro: "Raro", epico: "Épico", lendario: "Lendário" };
const STAT_LABEL = { speed: "velocidade", capacity: "mochila", radius: "alcance", melt: "derretimento", yield: "barras por faca" };
function openPack() {
  if (menu !== "shop" || phoneBusy()) return;
  const c = packCost(); if (S.bars < c) return;
  S.bars -= c; S.packs++;
  let roll = Math.random() * 100, tier = PERKS[0];
  for (const t of PERKS) { if ((roll -= t.w) < 0) { tier = t; break; } }
  const [name, key, mult] = tier.list[Math.floor(Math.random() * tier.list.length)];
  S.perk[key] *= mult;
  const card = $("packCard"); $("packModal").classList.remove("hidden");
  card.className = "card spin"; $("packRarity").textContent = "abrindo...";
  $("packDesc").textContent = ""; $("packClose").style.visibility = "hidden";
  const pool = PERKS.flatMap(t => t.list.map(p => p[0])); let spins = 0;
  const iv = setInterval(() => {
    $("packName").textContent = pool[Math.floor(Math.random() * pool.length)];
    if (++spins > 14) {
      clearInterval(iv);
      card.className = "card r-" + tier.r;
      $("packRarity").textContent = RARITY_LABEL[tier.r];
      $("packName").textContent = name;
      $("packDesc").textContent = `+${Math.round((mult - 1) * 100)}% ${STAT_LABEL[key]} (permanente)`;
      $("packClose").style.visibility = "visible";
    }
  }, 80);
}
// Caixa Perdida fora do jogo por enquanto (ideia nova depois)
$("packClose").onclick = () => $("packModal").classList.add("hidden");
var resetting = false; let resetArmed = false;
$("resetBtn").onclick = () => {
  if (!resetArmed) { resetArmed = true; $("resetBtn").textContent = "Clica de novo pra apagar tudo"; $("resetBtn").style.opacity = 1;
    setTimeout(() => { resetArmed = false; $("resetBtn").textContent = "Resetar"; $("resetBtn").style.opacity = ""; }, 3000); return; }
  resetting = true; localStorage.removeItem(KEY); localStorage.removeItem(BED_KEY); location.reload();
};

function toast(text, cls = "") {
  const t = document.createElement("div"); t.className = "toast " + cls; t.textContent = text;
  $("toasts").appendChild(t); setTimeout(() => t.remove(), 2900);
}

// modo streamer: mostra pro chat se a Lentidão está liberada ou em cooldown
function renderRewardTag() {
  const el = $("rewardTag"); if (!el) return;
  el.classList.toggle("hidden", !OPT.streamer);
  if (!OPT.streamer) return;
  const now = performance.now() / 1000;
  const linha = (cmd, nome) => { const left = CD_OF[cmd] - (now - (chatLast[cmd] || -1e9)); return left > 0 ? `<div class="cd">${nome} em cooldown · ${left >= 60 ? Math.floor(Math.ceil(left) / 60) + "min " + (Math.ceil(left) % 60) + "s" : Math.ceil(left) + "s"}</div>` : `<div class="ok">${nome} liberada ✅</div>`; };
  setHtml(el, linha("lentidao", "🐢 Lentidão") + linha("manstre", "🥤 Manstre") + linha("chuva", "☔ Chuva de facas"));
}
// só troca o conteúdo do botão se mudou (trocar toda hora fazia o clique se perder)
const setHtml = (el, html) => { if (el.__h !== html) { el.innerHTML = html; el.__h = html; } };
function renderHud() {
  renderRewardTag();
  $("bars").textContent = fmtMoney(S.bars);
  $("steelHud").classList.toggle("on", S.steelN > 0); $("steelN").textContent = fmt(S.steelN);
  $("carry").textContent = `${fmt(S.carrying)} / ${fmt(stat("capacity"))}`;
  $("bagHud").classList.toggle("full", S.carrying >= stat("capacity"));
  $("handHud").classList.toggle("hidden", hasGlove());
  $("handFill").style.width = (S.handHp / handMax() * 100) + "%";
  $("handNum").textContent = `${Math.floor(S.handHp)} / ${handMax()}`;
  $("handHud").classList.toggle("low", S.handHp <= handMax() * 0.25);
  $("gioFill").style.width = Math.min(100, gioWalk * 100) + "%";
  $("bedCount").textContent = `Facas na cama: ${fmt(knivesOnBed())} · derretidas: ${Math.floor(S.total).toLocaleString("pt-BR")}`;
  for (const g of Object.values(UPGRADES)) if (g.hideUntil && g.tab) g.tab.style.display = g.hideUntil() ? "" : "none";
  for (const g of Object.values(UPGRADES)) for (const [key, def] of Object.entries(g.items)) {
    if (def.step) {
      const have = S.lv.climb >= def.step, next = S.lv.climb === def.step - 1, prev = def.step === 1 ? "Corda de lençol" : Object.values(g.items)[def.step - 2].name;
      def.btn.disabled = menu !== "shop" || !next || S.bars < def.price;
      def.btn.classList.toggle("owned", have);
      def.btn.style.display = have || next ? "" : "none";   // só aparecem os comprados e o próximo da fila
      setHtml(def.btn, `<span class="upIc">${def.icon}</span><span class="upMain"><div class="name">${def.name}</div><div class="info">${def.info()}</div></span><span class="cost">${have ? "✔ comprado" : next ? `${fmt(def.price)} ${BAR}` : `🔒 ${fmt(def.price)} ${BAR}`}</span>`);
      continue;
    }
    const c = upCost(def, S.lv[key]);
    const maxed = def.max && S.lv[key] >= def.max;
    def.btn.style.display = def.hideUntil && !def.hideUntil() ? "none" : "";      // combustível e turbina só depois de comprar a jetpack
    def.btn.disabled = menu !== "shop" || S.bars < c || maxed;
    setHtml(def.btn, `<span class="upIc">${def.icon || ""}</span><span class="upMain"><div class="name">${def.name} ${def.max ? "" : `<small>nv ${S.lv[key]}</small>`}</div><div class="info">${def.info(S.lv[key])}</div></span><span class="cost">${maxed ? "✔ comprado" : `${fmt(c)} ${BAR}`}</span>`);
  }
  $("shopBars").innerHTML = `Você tem ${fmtMoney(S.bars)} ${BAR}`;
}

// ---------- início ----------
if (!Array.isArray(S.bagT)) S.bagT = [];
while (S.bagT.length < S.carrying) S.bagT.unshift(0);           // saves antigos: facas comuns
if (S.bagT.length > S.carrying) S.bagT.length = Math.max(0, S.carrying);
delete S.carryVal;
if (!Array.isArray(S.queueT)) S.queueT = [];
while (S.queueT.length < S.queue) S.queueT.push(0);              // saves antigos: comuns
if (S.queueT.length > S.queue) S.queueT.length = Math.max(0, Math.floor(S.queue));
delete S.queueVal;
buildShop();
if (S.lv.climb == null) S.lv.climb = 0;
applyClimbVisuals();
BASE_FOV = camera.fov;
S.handHp = Math.min(S.handHp, handMax());
updateHandLook();
if (S.__away > 10 && S.queue > 0) {           // progresso offline da fornalha
  const n = Math.min(S.queue, Math.floor(stat("melt") * S.__away));
  let v = 0; for (let q = 0; q < n; q++) v += KTYPES[S.queueT.shift() ?? 0].mult;
  S.queue -= n; S.total += n; S.trayN += n; S.trayV += v * stat("yield");
  setTimeout(() => toast(`🔥 Enquanto você tava fora a fornalha derreteu ${fmt(n)} facas`, "good"), 500);
}
delete S.__away;
if (S.over) newRun();
// desenho dos montes mudou (montinhos na frente, gigante no fundo encostado na parede): cama salva com o desenho velho
// é refeita uma vez com as mesmas facas que faltam (barras, upgrades e progresso ficam iguais)
const BED_LAYOUT = "2", oldLayout = localStorage.getItem(BED_KEY + "-layout") !== BED_LAYOUT;
buildBed(Math.max(0, GOAL - Math.floor(S.total) - Math.ceil(S.queue) - Math.ceil(S.carrying)), oldLayout ? null : loadBed());
if (oldLayout) { localStorage.setItem(BED_KEY + "-layout", BED_LAYOUT); bedDirty = true; saveBed(); bedDirty = false; }
bedReady = true;
gioWalk = Math.min(0.985, Math.max(0, 1 - knivesOnBed() / GOAL));
let hudT = 0, saveT = 0, bedSaveT = 0;
engine.runRenderLoop(() => {
  const dt = Math.min(engine.getDeltaTime() / 1000, 0.05);
  if (!menu) update(dt);
  if ((hudT += dt) > 0.1) { hudT = 0; renderHud(); }
  // progresso a cada 10s; a cama (pesada) só a cada 30s e só se mudou
  if ((saveT += dt) > 10) { saveT = 0; saveProgress(); flashSave(); }
  if ((bedSaveT += dt) > 30) { bedSaveT = 0; if (bedDirty && bedReady && !resetting) { saveBed(); bedDirty = false; } }
  scene.render();
});
window.addEventListener("resize", () => engine.resize());
window.addEventListener("beforeunload", save);
document.addEventListener("visibilitychange", () => { if (document.hidden) save(); });
// botões dos menus
$("startBtn").onclick = () => closeMenu();
$("resumeBtn").onclick = () => closeMenu();
$("saveBtn").onclick = () => { save(); flashSave(); toast("💾 Jogo salvo", "good"); };
$("quitBtn").onclick = () => { save(); openMenu("start"); $("startBtn").textContent = "Continuar"; };
$("shopClose").onclick = () => closeMenu();
$("optSens").value = OPT.sens; $("optVol").value = OPT.vol;
const saveOpt = () => localStorage.setItem("facas-opcoes", JSON.stringify(OPT));

// ---------- modo streamer: o chat da Kick mexe no jogo ----------
// Só estes comandos contam (o resto do chat, inclusive outros comandos com "!", é ignorado).
const MENSAGEIRO = "https://giobozo-chat.cortesdobrasilraphael.workers.dev/";   // endereço do mensageiro na Cloudflare (pega a chave do chat da Kick)
// Só recompensas de pontos de canal contam (pelo nome da recompensa na Kick). Mensagem de chat não dispara nada.
const REWARDS = { "lentidão": "lentidao", "lentidao": "lentidao", "manstre": "manstre", "chuva de facas": "chuva", "chuva de faca": "chuva" };
const CHAT_CD = 30;      // cooldown da lentidão: 30 s pra testar (versão final: 5–10 min)
const MANSTRE_CD = 60;   // cooldown da lata Manstre (1 min, ajustável)
const CHUVA_CD = 600;    // chuva de facas: 10 min entre uma e outra (além do preço na Kick)
const CD_OF = { lentidao: CHAT_CD, manstre: MANSTRE_CD, chuva: CHUVA_CD };
const chatLast = {};
let chatWs = null, chatWant = false, chatRetry = 0, chatTimer = null, chatGen = 0;
function chatShow(txt, cls) {
  $("chatStatus").textContent = txt;
  const b = $("chatBadge"); b.textContent = txt; b.className = cls || ""; b.classList.toggle("hidden", !OPT.streamer);
}
function rewardRedeemed(user, title) {
  const cmd = REWARDS[String(title || "").trim().toLowerCase()];
  if (!cmd || S.over || !started) return;
  const now = performance.now() / 1000;
  if (now - (chatLast[cmd] || -1e9) < CD_OF[cmd]) return;
  chatLast[cmd] = now; chatCommand(cmd, user);
}
async function chatConnect() {
  chatStop(false); chatWant = true; const gen = ++chatGen;
  const canal = (OPT.canal || "").trim().toLowerCase();
  if (!canal) { chatShow("Digite seu usuário da Kick", "err"); return; }
  if (!MENSAGEIRO) { chatShow("Mensageiro ainda não configurado", "err"); return; }
  chatShow("Conectando ao chat de " + canal + "...");
  let info = null;
  try { const c = JSON.parse(localStorage.getItem("facas-chat") || "null"); if (c && c.canal === canal && Date.now() - c.t < 30 * 60 * 1000) info = c; } catch {}
  if (!info) {
    try { const r = await fetch(MENSAGEIRO + "?canal=" + encodeURIComponent(canal)); info = await r.json(); if (!r.ok) throw new Error(info.erro || r.status); }
    catch (e) { if (gen === chatGen) { chatShow("❌ " + (e.message || "sem conexão"), "err"); chatRetryLater(gen); } return; }
    info.t = Date.now(); try { localStorage.setItem("facas-chat", JSON.stringify(info)); } catch {}
  }
  if (gen !== chatGen) return;
  const ws = new WebSocket(`wss://ws-${info.cluster}.pusher.com/app/${info.app_key}?protocol=7&client=js&version=8.4.0&flash=false`);
  chatWs = ws;
  ws.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.event === "pusher:error") localStorage.removeItem("facas-chat");   // chave velha: na reconexão pede outra
    else if (m.event === "pusher:connection_established") ws.send(JSON.stringify({ event: "pusher:subscribe", data: { auth: "", channel: `chatroom_${info.chatroom}` } }));   // resgates de pontos chegam aqui
    else if (m.event === "pusher_internal:subscription_succeeded") { chatRetry = 0; chatShow("🟢 Chat de " + info.canal, "on"); }
    else if (m.event === "pusher:ping") ws.send(JSON.stringify({ event: "pusher:pong", data: {} }));
    else if (m.event === "RewardRedeemedEvent") { try { const d = JSON.parse(m.data); rewardRedeemed(d.username, d.reward_title); } catch {} }
  };
  ws.onclose = () => { if (chatWs === ws) { chatWs = null; if (chatWant && gen === chatGen) { chatShow("Reconectando ao chat...", "err"); chatRetryLater(gen); } } };
}
function chatRetryLater(gen) { clearTimeout(chatTimer); const wait = Math.min(30, 2 ** chatRetry++) * 1000; chatTimer = setTimeout(() => { if (chatWant && gen === chatGen) chatConnect(); }, wait); }
function chatStop(show = true) { chatWant = false; chatGen++; clearTimeout(chatTimer); if (chatWs) { const w = chatWs; chatWs = null; try { w.close(); } catch {} } if (show) chatShow("Desligado"); }
$("optStreamer").checked = !!OPT.streamer; $("optCanal").value = OPT.canal || "";
$("optStreamer").onchange = e => { OPT.streamer = e.target.checked; saveOpt(); if (OPT.streamer) chatConnect(); else chatStop(); };
$("optCanal").onchange = e => { OPT.canal = e.target.value.trim().replace(/^@/, ""); e.target.value = OPT.canal; saveOpt(); chatRetry = 0; if (OPT.streamer) chatConnect(); };
if (OPT.streamer) chatConnect(); else chatShow("Desligado");
$("optSens").oninput = e => { OPT.sens = +e.target.value; saveOpt(); };
$("optVol").oninput = e => { OPT.vol = +e.target.value; saveOpt(); if (master) master.gain.value = OPT.vol; };
if (S.total > 0 || S.carrying > 0) $("startBtn").textContent = "Continuar";
openMenu("start");
