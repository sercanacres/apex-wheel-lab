let state = {
  profile: localStorage.getItem("awl_active") || "Varsayılan",
  profiles: JSON.parse(localStorage.getItem("awl_profiles") || '{"Varsayılan": []}'),
  dir: "CW",
  activeTab: "wheel",
  rotorDir: "CW",
  ballDir: "CCW",
  rotorTaps: [],
  ballTaps: []
};

function getSpins() {
  return state.profiles[state.profile] || [];
}

function saveState() {
  localStorage.setItem("awl_active", state.profile);
  localStorage.setItem("awl_profiles", JSON.stringify(state.profiles));
}

function vibe(ms = 12) {
  if (navigator.vibrate) navigator.vibrate(ms);
}

function addSpin(num) {
  vibe(15);
  state.profiles[state.profile].push({ num, dir: state.dir, ts: Date.now() });
  saveState();
  renderAll();
}

function resizeCanvas(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height };
}

function drawWheel(analysis) {
  const canvas = document.getElementById("wheelCanvas");
  const info = resizeCanvas(canvas);
  if (!info) return;
  const { ctx, w, h } = info;
  const cx = w / 2, cy = h / 2;
  const R = Math.min(w, h) * 0.46;
  const innerR = R * 0.56;
  const slice = (Math.PI * 2) / 37;
  const spins = getSpins();
  const lastNum = spins.length ? spins[spins.length - 1].num : null;

  ctx.clearRect(0, 0, w, h);

  // Dis halka
  ctx.beginPath();
  ctx.arc(cx, cy, R + 6, 0, Math.PI * 2);
  ctx.fillStyle = "#0f172a";
  ctx.fill();
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;
  ctx.stroke();

  WHEEL.forEach((num, i) => {
    const a0 = -Math.PI / 2 + (i - 0.5) * slice;
    const a1 = a0 + slice;

    // Taban renk
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * innerR, cy + Math.sin(a0) * innerR);
    ctx.arc(cx, cy, R, a0, a1);
    ctx.arc(cx, cy, innerR, a1, a0, true);
    ctx.closePath();

    let fill = num === 0 ? "#059669" : (RED.has(num) ? "#b91c1c" : "#111827");
    ctx.fillStyle = fill;
    ctx.fill();

    // Isı haritasi parlamasi (Z-skoru pozitifse sari/turuncu/altin parlar)
    const z = analysis.zScores[num];
    if (analysis.n >= 5 && z > 0.6) {
      const alpha = Math.min(0.65, z * 0.22);
      ctx.fillStyle = `rgba(250, 204, 21, ${alpha})`;
      ctx.fill();
    }

    // En sicak 5'li bolge cercevesi
    if (analysis.n >= 10 && analysis.bestZone.includes(num)) {
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2.2;
      ctx.stroke();
    } else {
      ctx.strokeStyle = "#070b14";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Son gelen sayi vurgusu
    if (num === lastNum) {
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a0 + slice/2) * (R * 0.92), cy + Math.sin(a0 + slice/2) * (R * 0.92), 4, 0, Math.PI * 2);
      ctx.fillStyle = "#facc15";
      ctx.fill();
    }

    // Sayi yazisi
    const mid = a0 + slice / 2;
    const tx = cx + Math.cos(mid) * (R * 0.77);
    const ty = cy + Math.sin(mid) * (R * 0.77);
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(mid + Math.PI / 2);
    ctx.fillStyle = "#f8fafc";
    ctx.font = "bold 10px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(num), 0, 0);
    ctx.restore();
  });

  // Merkez gobek
  ctx.beginPath();
  ctx.arc(cx, cy, innerR - 4, 0, Math.PI * 2);
  ctx.fillStyle = "#090e1a";
  ctx.fill();
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#94a3b8";
  ctx.font = "600 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(lastNum !== null ? "SON SAYI" : "DOKUN", cx, cy - 14);
  ctx.fillStyle = lastNum === 0 ? "#10b981" : (RED.has(lastNum) ? "#ef4444" : "#f8fafc");
  ctx.font = "800 32px sans-serif";
  ctx.fillText(lastNum !== null ? String(lastNum) : "•", cx, cy + 16);
}

function drawCusum(analysis) {
  const canvas = document.getElementById("cusumCanvas");
  const info = resizeCanvas(canvas);
  if (!info) return;
  const { ctx, w, h } = info;
  ctx.clearRect(0, 0, w, h);

  const v = analysis.cusumVoisins, t = analysis.cusumTiers;
  if (v.length < 2) return;
  const all = [...v, ...t, 2, -2];
  const minY = Math.min(...all), maxY = Math.max(...all);
  const pad = 16;
  const toX = i => pad + (i / (v.length - 1)) * (w - pad * 2);
  const toY = val => h - pad - ((val - minY) / (maxY - minY || 1)) * (h - pad * 2);

  // Sifir ekseni
  ctx.strokeStyle = "#334155";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(pad, toY(0));
  ctx.lineTo(w - pad, toY(0));
  ctx.stroke();
  ctx.setLineDash([]);

  const plotLine = (arr, color) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    arr.forEach((val, i) => i === 0 ? ctx.moveTo(toX(i), toY(val)) : ctx.lineTo(toX(i), toY(val)));
    ctx.stroke();
  };
  plotLine(v, "#38bdf8");
  plotLine(t, "#f59e0b");

  ctx.font = "11px sans-serif";
  ctx.fillStyle = "#38bdf8"; ctx.fillText("— Voisins", pad, 12);
  ctx.fillStyle = "#f59e0b"; ctx.fillText("— Tiers", pad + 75, 12);
}

function drawMonteCarlo(mc) {
  const canvas = document.getElementById("mcCanvas");
  const info = resizeCanvas(canvas);
  if (!info) return;
  const { ctx, w, h } = info;
  ctx.clearRect(0, 0, w, h);

  const allVals = mc.curves.flat();
  const minY = 0, maxY = Math.max(...allVals, 100);
  const maxX = Math.max(...mc.curves.map(c => c.length), 2);
  const pad = 12;

  mc.curves.forEach((curve, idx) => {
    ctx.strokeStyle = curve[curve.length - 1] >= curve[0] ? "rgba(16,185,129,0.45)" : "rgba(239,68,68,0.45)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    curve.forEach((val, i) => {
      const x = pad + (i / (maxX - 1)) * (w - pad * 2);
      const y = h - pad - ((val - minY) / (maxY - minY || 1)) * (h - pad * 2);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.stroke();
  });
}

function renderAll() {
  const spins = getSpins();
  const analysis = analyzeSpins(spins);

  document.getElementById("profileBtn").textContent = `Masa: ${state.profile} ▾`;
  document.getElementById("spinCountLbl").textContent = `${analysis.n} Spin`;

  // History bar
  const hBar = document.getElementById("historyBar");
  hBar.innerHTML = spins.slice(-20).reverse().map((s, idx) => {
    const cls = s.num === 0 ? "g" : (RED.has(s.num) ? "r" : "b");
    return `<div class="chip ${cls} ${idx === 0 ? "latest" : ""}">${s.num}</div>`;
  }).join("") || `<span style="font-size:12px;color:var(--muted)">Veri girmek için çarka veya rakamlara dokunun</span>`;

  // Hot zone banner
  document.getElementById("hotZoneBanner").innerHTML = analysis.n >= 5
    ? `Sıcak 5'li Bölge (Merkez <b>${analysis.bestCenter}</b>): [${analysis.bestZone.join(", ")}] • Z = <b>${analysis.zoneZ.toFixed(2)}</b>`
    : "Sektör ısı analizi için en az 5 spin girin.";

  // Racetrack sector pills
  document.getElementById("sectorPills").innerHTML = Object.values(analysis.sectorStats).map(st =>
    `<div class="stat-box" style="padding:6px;text-align:center;">
      <div style="font-size:10px;color:var(--muted)">${st.name.split(" ")[0]}</div>
      <div style="font-size:13px;font-weight:800;color:${st.z > 1.96 ? '#ef4444' : '#e2e8f0'}">${st.pct.toFixed(0)}%</div>
    </div>`
  ).join("");

  if (state.activeTab === "wheel") drawWheel(analysis);

  if (state.activeTab === "stats") {
    document.getElementById("chiVal").textContent = analysis.chi2.toFixed(2);
    const pCol = analysis.pValue < 0.05 ? "#ef4444" : "#10b981";
    document.getElementById("pValLbl").innerHTML = `<span style="color:${pCol}">p = ${analysis.pValue.toFixed(4)} ${analysis.pValue < 0.05 ? '(Anomali!)' : '(Normal)'}</span>`;
    document.getElementById("entVal").textContent = `%${analysis.entropyPct.toFixed(1)}`;
    document.getElementById("entSub").textContent = `${analysis.entropy.toFixed(3)} / 5.209 bit`;
    document.getElementById("runsVal").textContent = analysis.runsZ.toFixed(2);
    document.getElementById("runsSub").textContent = Math.abs(analysis.runsZ) > 1.96 ? "Seri Kümelenmesi / Zıplama!" : `${analysis.runsCount} seri (Normal)`;
    document.getElementById("bayesCenter").textContent = analysis.n ? `Merkez ${analysis.bestCenter}` : "-";
    document.getElementById("bayesZ").textContent = `Z = ${analysis.zoneZ.toFixed(2)} (${analysis.bestZoneHits} isabet)`;

    document.getElementById("sectorBars").innerHTML = Object.values(analysis.sectorStats).map(st => `
      <div class="bar-row">
        <div class="bar-head"><span>${st.name}</span><span>${st.hits} (${st.pct.toFixed(1)}% / Teori ${st.theo.toFixed(1)}%) | Z: ${st.z.toFixed(2)}</span></div>
        <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, st.pct)}%;background:${st.z > 1.96 ? '#ef4444' : '#38bdf8'}"></div></div>
      </div>
    `).join("");

    // Krupiye imzasi
    const lines = [];
    for (const d of ["CW", "CCW"]) {
      const entries = Object.entries(analysis.jumps[d]).sort((a, b) => b[1] - a[1]);
      if (entries.length) {
        const top = entries.slice(0, 3).map(([j, c]) => `${j} cep (${c}x)`).join(", ");
        const last = spins[spins.length - 1].num;
        const bestJ = Number(entries[0][0]);
        const target = d === "CW" ? WHEEL[(POS[last] + bestJ) % 37] : WHEEL[(POS[last] - bestJ + 37) % 37];
        lines.push(`<b>${d}:</b> En sık atlama ${top} → Hedef Merkez: <b style="color:#facc15">${target}</b>`);
      }
    }
    document.getElementById("dealerBox").innerHTML = lines.join("<br>") || "En az 2 spin gerekli.";
    drawCusum(analysis);
  }
}

// Init Numpad
const np = document.getElementById("numpad");
let npHtml = `<button class="num-btn g" onclick="addSpin(0)">0</button>`;
for (let i = 1; i <= 36; i++) {
  npHtml += `<button class="num-btn ${RED.has(i) ? 'r' : 'b'}" onclick="addSpin(${i})">${i}</button>`;
}
np.innerHTML = npHtml;

// Cark dokunmatik tiklama
document.getElementById("wheelCanvas").addEventListener("click", (e) => {
  const rect = e.target.getBoundingClientRect();
  const dx = e.clientX - rect.left - rect.width / 2;
  const dy = e.clientY - rect.top - rect.height / 2;
  const R = Math.min(rect.width, rect.height) * 0.46;
  const dist = Math.hypot(dx, dy);
  if (dist < R * 0.56 || dist > R + 6) return;
  const slice = (Math.PI * 2) / 37;
  let ang = Math.atan2(dy, dx) - (-Math.PI / 2 - slice / 2);
  ang = ((ang % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const idx = Math.floor(ang / slice) % 37;
  addSpin(WHEEL[idx]);
});

// Kontroller
document.getElementById("dirBtn").onclick = () => {
  state.dir = state.dir === "CW" ? "CCW" : "CW";
  document.getElementById("dirBtn").textContent = `Yön: ${state.dir === "CW" ? "SAAT (CW)" : "TERS (CCW)"}`;
};
document.getElementById("undoBtn").onclick = () => { vibe(); state.profiles[state.profile].pop(); saveState(); renderAll(); };
document.getElementById("clearBtn").onclick = () => {
  if (confirm("Bu masadaki tüm spinler silinsin mi?")) { state.profiles[state.profile] = []; saveState(); renderAll(); }
};
document.getElementById("profileBtn").onclick = () => {
  const name = prompt("Masa/Krupiye Profil Adı girin (Mevcut: " + Object.keys(state.profiles).join(", ") + "):", state.profile);
  if (name && name.trim()) {
    const clean = name.trim();
    if (!state.profiles[clean]) state.profiles[clean] = [];
    state.profile = clean;
    saveState();
    renderAll();
  }
};

// Fizik kronometresi
function updatePhysicsUI() {
  document.getElementById("rotorCount").textContent = `${state.rotorTaps.length} ölçüm`;
  document.getElementById("ballCount").textContent = `${state.ballTaps.length} ölçüm`;
  const res = solveBallistics({
    rotorTaps: state.rotorTaps,
    ballTaps: state.ballTaps,
    rotorDir: state.rotorDir,
    ballDir: state.ballDir,
    dropOmega: Number(document.getElementById("dropOmega").value)
  });
  if (res) {
    document.getElementById("ballisticsOut").innerHTML = `
      <div class="stat-lbl">Hedef Merkez & Düşüş Sektörü (±4 Cep)</div>
      <div class="stat-val" style="color:#facc15;font-size:26px;">${res.targetNum}</div>
      <div style="font-size:12px;margin:4px 0;">[${res.dropZone.join(" - ")}]</div>
      <div class="stat-lbl">ω_çark: ${res.omegaW.toFixed(2)} rad/s | ω_top: ${res.currOmega.toFixed(2)} rad/s | α: ${res.alpha.toFixed(2)} (${res.measuredAlpha ? 'Ölçülen' : 'Kalibre'}) | Kalan: ${res.tRem.toFixed(1)}s</div>
    `;
  }
}
document.getElementById("tapRotor").onclick = () => { vibe(20); state.rotorTaps.push(performance.now()); updatePhysicsUI(); };
document.getElementById("tapBall").onclick = () => { vibe(20); state.ballTaps.push(performance.now()); updatePhysicsUI(); };
document.getElementById("pReset").onclick = () => {
  state.rotorTaps = []; state.ballTaps = [];
  document.getElementById("ballisticsOut").innerHTML = `<div class="stat-lbl">Tahmini Düşüş Sektörü</div><div class="stat-val" style="color:var(--accent);font-size:22px;">Ölçüm Bekleniyor</div>`;
  updatePhysicsUI();
};
document.getElementById("pRotorDir").onclick = (e) => { state.rotorDir = state.rotorDir === "CW" ? "CCW" : "CW"; e.target.textContent = `Rotor: ${state.rotorDir}`; updatePhysicsUI(); };
document.getElementById("pBallDir").onclick = (e) => { state.ballDir = state.ballDir === "CW" ? "CCW" : "CW"; e.target.textContent = `Top: ${state.ballDir}`; updatePhysicsUI(); };
document.getElementById("dropOmega").oninput = (e) => { document.getElementById("dropOmegaLbl").textContent = e.target.value; updatePhysicsUI(); };

// Monte Carlo
document.getElementById("runMcBtn").onclick = () => {
  vibe(15);
  const mc = runMonteCarlo({
    bankroll: Number(document.getElementById("mcBank").value),
    unit: Number(document.getElementById("mcUnit").value),
    spinsPerSession: Number(document.getElementById("mcSpins").value),
    strategy: document.getElementById("mcStrat").value,
    pocketCount: 5
  });
  document.getElementById("mcRor").innerHTML = `<span style="color:${mc.riskOfRuin > 20 ? '#ef4444' : '#10b981'}">%${mc.riskOfRuin.toFixed(1)}</span>`;
  document.getElementById("mcEnd").textContent = `${mc.avgEnd.toFixed(0)} / -%${mc.avgDrawdown.toFixed(1)}`;
  drawMonteCarlo(mc);
};

// Alt Navigasyon
document.querySelectorAll(".nav-item").forEach(btn => {
  btn.onclick = () => {
    vibe(8);
    document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-pane").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    state.activeTab = btn.dataset.tab;
    document.getElementById("tab-" + state.activeTab).classList.add("active");
    renderAll();
    if (state.activeTab === "mc") document.getElementById("runMcBtn").click();
  };
});

window.addEventListener("resize", renderAll);
renderAll();
