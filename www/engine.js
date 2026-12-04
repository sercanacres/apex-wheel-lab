const WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26
];
const POS = Object.fromEntries(WHEEL.map((n, i) => [n, i]));
const RED = new Set([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]);

const SECTORS = {
  voisins: { name: "Voisins du Zéro", nums: new Set([22,18,29,7,28,12,35,3,26,0,32,15,19,4,21,2,25]), p: 17/37 },
  tiers:   { name: "Tiers du Cylindre", nums: new Set([27,13,36,11,30,8,23,10,5,24,16,33]), p: 12/37 },
  orphelins:{ name: "Orphelins", nums: new Set([1,20,14,31,9,17,34,6]), p: 8/37 },
  jeuzero: { name: "Jeu Zéro", nums: new Set([12,35,3,26,0,32,15]), p: 7/37 }
};

// Lanczos log-Gamma yaklasimi (15 basamak hassasiyet)
function logGamma(z) {
  const cof = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.001208650973866179, -0.000005395239384953
  ];
  let x = z, y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += cof[j] / ++y;
  return -tmp + Math.log(2.5066282746310005 * ser / x);
}

// Regularized Upper Incomplete Gamma Q(a, x) -> Tam Ki-Kare p-degeri
function gammaQ(a, x) {
  if (x <= 0) return 1.0;
  if (x < a + 1.0) {
    let ap = a, sum = 1.0 / a, del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1.0;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-12) break;
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    return Math.max(0, Math.min(1, 1.0 - p));
  } else {
    let b = x + 1.0 - a, c = 1e30, d = 1.0 / b, h = d;
    for (let i = 1; i <= 200; i++) {
      const an = -i * (i - a);
      b += 2.0;
      d = an * d + b;
      if (Math.abs(d) < 1e-30) d = 1e-30;
      c = b + an / c;
      if (Math.abs(c) < 1e-30) c = 1e-30;
      d = 1.0 / d;
      const del = d * c;
      h *= del;
      if (Math.abs(del - 1.0) < 1e-12) break;
    }
    const q = Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
    return Math.max(0, Math.min(1, q));
  }
}

function getNeighbors(center, radius = 2) {
  const idx = POS[center];
  const out = [];
  for (let o = -radius; o <= radius; o++) {
    out.push(WHEEL[(idx + o + 37) % 37]);
  }
  return out;
}

function analyzeSpins(spins) {
  const n = spins.length;
  const counts = new Array(37).fill(0);
  spins.forEach(s => counts[s.num]++);

  // 1. Bayesian Dirichlet-Multinomial (alpha0 = 1.0)
  const alpha0 = 1.0;
  const probs = counts.map(c => (c + alpha0) / (n + 37 * alpha0));
  const zScores = counts.map(c => {
    if (n === 0) return 0;
    const p = 1 / 37;
    return (c - n * p) / Math.sqrt(n * p * (1 - p));
  });

  // 2. Tam Ki-Kare & P-Value
  let chi2 = 0, pValue = 1.0;
  if (n > 0) {
    const exp = n / 37;
    for (let i = 0; i < 37; i++) chi2 += ((counts[i] - exp) ** 2) / exp;
    pValue = gammaQ(18, chi2 / 2);
  }

  // 3. Shannon Entropisi
  let entropy = 0;
  if (n > 0) {
    for (let i = 0; i < 37; i++) {
      if (counts[i] > 0) {
        const p = counts[i] / n;
        entropy -= p * Math.log2(p);
      }
    }
  }
  const entropyPct = (entropy / Math.log2(37)) * 100;

  // 4. En Sicak 5'li Cark Bolgesi (Bayesian sirali)
  let bestCenter = 0, bestZoneScore = -1, bestZoneHits = 0;
  for (const c of WHEEL) {
    const nb = getNeighbors(c, 2);
    const hits = nb.reduce((acc, num) => acc + counts[num], 0);
    const bayes = nb.reduce((acc, num) => acc + probs[num], 0);
    if (bayes > bestZoneScore) {
      bestZoneScore = bayes;
      bestCenter = c;
      bestZoneHits = hits;
    }
  }
  const zoneZ = n > 0 ? (bestZoneHits - n * (5/37)) / Math.sqrt(n * (5/37) * (32/37)) : 0;

  // 5. Sektor Z-Skorlari & CUSUM (Voisins drift takibi)
  const sectorStats = {};
  for (const [key, sec] of Object.entries(SECTORS)) {
    const hits = spins.filter(s => sec.nums.has(s.num)).length;
    const z = n > 0 ? (hits - n * sec.p) / Math.sqrt(n * sec.p * (1 - sec.p)) : 0;
    sectorStats[key] = { name: sec.name, hits, pct: n ? (hits / n) * 100 : 0, theo: sec.p * 100, z };
  }

  // CUSUM egrisi: Voisins (17/37) ve Tiers (12/37) sapma birikimi
  const cusumVoisins = [0], cusumTiers = [0];
  let cv = 0, ct = 0;
  for (const s of spins) {
    cv += (SECTORS.voisins.nums.has(s.num) ? 1 : 0) - (17 / 37);
    ct += (SECTORS.tiers.nums.has(s.num) ? 1 : 0) - (12 / 37);
    cusumVoisins.push(cv);
    cusumTiers.push(ct);
  }

  // 6. Wald-Wolfowitz Runs Testi (Kirmizi / Siyah)
  const rbSeq = spins.filter(s => s.num !== 0).map(s => RED.has(s.num) ? 1 : 0);
  let runsZ = 0, runsCount = 0;
  if (rbSeq.length >= 6) {
    const n1 = rbSeq.filter(x => x === 1).length;
    const n2 = rbSeq.length - n1;
    if (n1 > 0 && n2 > 0) {
      runsCount = 1;
      for (let i = 1; i < rbSeq.length; i++) if (rbSeq[i] !== rbSeq[i-1]) runsCount++;
      const mu = (2 * n1 * n2) / (n1 + n2) + 1;
      const sigma = Math.sqrt((2 * n1 * n2 * (2 * n1 * n2 - n1 - n2)) / (((n1 + n2) ** 2) * (n1 + n2 - 1)));
      if (sigma > 0) runsZ = (runsCount - mu) / sigma;
    }
  }

  // 7. Krupiye Imzasi (CW / CCW Cep Atlama)
  const jumps = { CW: {}, CCW: {} };
  for (let i = 1; i < n; i++) {
    const prev = spins[i - 1].num, curr = spins[i].num, dir = spins[i].dir;
    const j = dir === "CW" ? (POS[curr] - POS[prev] + 37) % 37 : (POS[prev] - POS[curr] + 37) % 37;
    jumps[dir][j] = (jumps[dir][j] || 0) + 1;
  }

  return {
    n, counts, probs, zScores, chi2, pValue, entropy, entropyPct,
    bestCenter, bestZone: getNeighbors(bestCenter, 2), bestZoneHits, zoneZ,
    sectorStats, cusumVoisins, cusumTiers, runsZ, runsCount, jumps
  };
}

// Monte Carlo Kasa Stres Testi (10.000 oturum)
function runMonteCarlo({ bankroll, unit, spinsPerSession, strategy, pocketCount = 5 }) {
  const SESSIONS = 4000;
  const SAMPLE_CURVES = 18;
  const curves = [];
  let busted = 0, totalEnd = 0, maxDrawdowns = [];
  const winProb = pocketCount / 37;
  const payoutMult = (36 / pocketCount) - 1; // orn 5 cep -> 36/5 - 1 = 6.2x net kar (1:35 icinden)
  const fib = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89];

  for (let s = 0; s < SESSIONS; s++) {
    let b = bankroll, peak = bankroll, maxDd = 0, step = 0, fibIdx = 0;
    const curve = s < SAMPLE_CURVES ? [b] : null;
    let isBust = false;

    for (let t = 0; t < spinsPerSession; t++) {
      let betUnits = 1;
      if (strategy === "dalembert") betUnits = Math.max(1, 1 + step);
      else if (strategy === "fibonacci") betUnits = fib[Math.min(fibIdx, fib.length - 1)];
      else if (strategy === "martingale") betUnits = Math.pow(2, Math.min(step, 8));

      const stake = Math.min(b, betUnits * unit);
      if (stake <= 0) { isBust = true; break; }

      const win = Math.random() < winProb;
      if (win) {
        b += stake * payoutMult;
        if (strategy === "dalembert") step = Math.max(0, step - 1);
        else if (strategy === "fibonacci") fibIdx = Math.max(0, fibIdx - 2);
        else if (strategy === "martingale") step = 0;
      } else {
        b -= stake;
        if (strategy === "dalembert") step++;
        else if (strategy === "fibonacci") fibIdx++;
        else if (strategy === "martingale") step++;
      }

      if (b > peak) peak = b;
      const dd = (peak - b) / peak;
      if (dd > maxDd) maxDd = dd;
      if (curve) curve.push(b);
      if (b < unit) { isBust = true; break; }
    }
    if (isBust) busted++;
    totalEnd += b;
    maxDrawdowns.push(maxDd * 100);
    if (curve) curves.push(curve);
  }

  const avgDd = maxDrawdowns.reduce((a, b) => a + b, 0) / SESSIONS;
  return {
    riskOfRuin: (busted / SESSIONS) * 100,
    avgEnd: totalEnd / SESSIONS,
    avgDrawdown: avgDd,
    evPct: -2.70,
    curves
  };
}

// Kinematik Cark Balistigi
function solveBallistics({ rotorTaps, ballTaps, rotorDir, ballDir, dropOmega }) {
  if (rotorTaps.length < 2 || ballTaps.length < 2) return null;
  const rPeriod = (rotorTaps[rotorTaps.length - 1] - rotorTaps[rotorTaps.length - 2]) / 1000;
  if (rPeriod <= 0.2) return null;
  const omegaW = (2 * Math.PI) / rPeriod;

  const laps = [];
  for (let i = 1; i < ballTaps.length; i++) {
    const dt = (ballTaps[i] - ballTaps[i - 1]) / 1000;
    if (dt > 0.15) laps.push({ dt, omega: (2 * Math.PI) / dt, tMid: (ballTaps[i] + ballTaps[i - 1]) / 2000 });
  }
  if (laps.length === 0) return null;

  const currOmega = laps[laps.length - 1].omega;
  let alpha = -0.85, measuredAlpha = false;
  if (laps.length >= 2) {
    const l1 = laps[laps.length - 2], l2 = laps[laps.length - 1];
    const dtMid = l2.tMid - l1.tMid;
    const calcA = (l2.omega - l1.omega) / dtMid;
    if (calcA < -0.1 && calcA > -4.0) { alpha = calcA; measuredAlpha = true; }
  }

  const tRem = Math.max(0, (dropOmega - currOmega) / alpha);
  const lastBallT = ballTaps[ballTaps.length - 1] / 1000;
  const lastRotorT = rotorTaps[rotorTaps.length - 1] / 1000;
  const tDrop = lastBallT + tRem;

  const thetaW = omegaW * (tDrop - lastRotorT);
  const thetaB = currOmega * tRem + 0.5 * alpha * (tRem ** 2);

  // Ayni yonde ise fark, ters yonde ise toplam
  let relAngle = (rotorDir !== ballDir) ? (thetaB + thetaW) : (thetaB - thetaW);
  relAngle = ((relAngle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

  const pocketIdx = Math.round((relAngle / (2 * Math.PI)) * 37) % 37;
  const targetNum = WHEEL[pocketIdx];
  return {
    omegaW, currOmega, alpha, measuredAlpha, tRem, targetNum,
    dropZone: getNeighbors(targetNum, 4)
  };
}
