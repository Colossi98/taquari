// Modelo chuva-vazão semi-distribuído da bacia do Taquari-Antas até Lajeado.
// 8 sub-bacias delimitadas a partir do relevo (SRTM), passo de 1 hora.
(function (root) {
  const UNITS = [
    { id: 1, key: 'AltoAntas',    nome: 'Alto Antas (Campos de Cima da Serra)', A: 7367, dist: 217.0, toMuc: 113.4 },
    { id: 2, key: 'Turvo',        nome: 'Rio Turvo',                            A: 3783, dist: 179.7, toMuc: 76.1 },
    { id: 3, key: 'MedioAntas',   nome: 'Médio Antas (Serra)',                  A: 1739, dist: 100.7, toMuc: 0 },
    { id: 4, key: 'Carreiro',     nome: 'Rio Carreiro',                         A: 2565, dist: 103.0, toMuc: 0 },
    { id: 5, key: 'Guapore',      nome: 'Rio Guaporé',                          A: 2489, dist: 59.9,  toMuc: null },
    { id: 6, key: 'TaquariMedio', nome: 'Taquari médio (Muçum–Encantado)',      A: 1113, dist: 44.4,  toMuc: null },
    { id: 7, key: 'Forqueta',     nome: 'Rio Forqueta',                         A: 2850, dist: 15.4,  toMuc: null },
    { id: 8, key: 'TaquariBaixo', nome: 'Taquari baixo (Encantado–Lajeado)',    A: 1226, dist: 0,     toMuc: null }
  ];
  const AREA_FIX = 23665 / 23132; // ajuste para a área oficial do posto de Lajeado (SGB)
  const P = { Smax: 160, beta: 1.6, f: 0.3, kd: 0.004, ks: 70, kq0: 7, v: 2.4, c: 3.2, qb0: 250, qb1: 1500 };

  // curva-chave do posto de Lajeado (SGB): Q = 93,9·(h − 7,057)^1,629, válida de 13,6 a 35,7 m
  function levelFromQ(Q) {
    const h = 7.057 + Math.pow(Math.max(Q, 1) / 93.9, 1 / 1.629);
    if (h >= 13.6) return h;
    const q136 = 93.9 * Math.pow(13.6 - 7.057, 1.629); // ≈ 2000 m³/s
    return 12.6 + 1.0 * Math.min(1, Q / q136); // abaixo de 13,6 m o nível é controlado pela barragem de Bom Retiro
  }
  function qFromLevel(h) { return 93.9 * Math.pow(Math.max(h - 7.057, 0), 1.629); }

  function makeSim(theta, params) {
    const p = Object.assign({}, P, params || {});
    const st = UNITS.map(u => {
      const kq = p.kq0 * Math.pow(u.A / 1000, 0.35);
      const lag = u.dist / (p.v * 3.6), kc = 1 + p.c * u.dist / 100;
      const lagE = Math.max(0, u.dist - 44.4) / (p.v * 3.6), kcE = 1 + p.c * Math.max(0, u.dist - 44.4) / 100;
      const lagM = u.toMuc == null ? null : u.toMuc / (p.v * 3.6), kcM = u.toMuc == null ? 0 : 1 + p.c * u.toMuc / 100;
      return { u, kq, S: theta * p.Smax, G: 0, q: [0, 0, 0], out: 0, buf: new Float32Array(400), lag, kc, R: 0, lagE, kcE, RE: 0, lagM, kcM, RM: 0, cum: 0 };
    });
    const base = p.qb0 + p.qb1 * theta * theta;
    let t = 0;
    function step(rain) { // rain: mm nesta hora, por sub-bacia (array de 8)
      let Q = base, QE = base * 0.82, QM = base * 0.67;
      for (let i = 0; i < st.length; i++) {
        const s = st[i], P_ = rain[i] || 0;
        s.cum += P_;
        const r = Math.pow(Math.min(1, s.S / p.Smax), p.beta);
        let quick = P_ * r; s.S += P_ - quick;
        if (s.S > p.Smax) { quick += s.S - p.Smax; s.S = p.Smax; }
        const inf = P_ - quick; s.S -= inf * p.f; s.G += inf * p.f; // parte da água infiltrada vira escoamento lento (subsuperficial)
        s.S -= p.kd * Math.max(0, s.S - 0.15 * p.Smax); // o solo seca devagar (evaporação/drenagem profunda)
        s.q[0] += quick; let o = s.q[0] / s.kq; s.q[0] -= o;
        s.q[1] += o; o = s.q[1] / s.kq; s.q[1] -= o;
        s.q[2] += o; o = s.q[2] / s.kq; s.q[2] -= o;
        const slow = s.G / p.ks; s.G -= slow;
        s.out = (o + slow) * s.u.A * AREA_FIX * 0.27778; // m³/s na saída da sub-bacia
        s.buf[t % 400] = s.out;
        const pick = lag => { const L = Math.max(0, Math.round(lag)); return t - L >= 0 ? s.buf[(t - L) % 400] : 0; };
        s.R += (pick(s.lag) - s.R) / s.kc; Q += s.R;
        if (s.u.dist > 44.4 || s.u.id === 6) { s.RE += (pick(s.lagE) - s.RE) / s.kcE; QE += s.RE; }
        if (s.lagM != null) { s.RM += (pick(s.lagM) - s.RM) / s.kcM; QM += s.RM; }
      }
      t++;
      return { t, Q, QE, QM, h: levelFromQ(Q), units: st.map(s => s.out) };
    }
    return { step, state: st, get t() { return t; }, base };
  }

  // chuva de evento: total (mm) distribuído em `dur` horas como um pulso em forma de seno, começando em t0
  function hyeto(total, dur, t0, t) {
    if (t < t0 || t >= t0 + dur || total <= 0) return 0;
    const x = (t - t0 + 0.5) / dur;
    return total * Math.sin(Math.PI * x) * Math.PI / (2 * dur);
  }
  function runEvent(totals, dur, theta, hours, params, t0) {
    const sim = makeSim(theta, params); t0 = t0 == null ? 6 : t0;
    let peak = { h: 0, t: 0, Q: 0 }, series = [];
    for (let t = 0; t < hours; t++) {
      const r = sim.step(totals.map(v => hyeto(v, dur, t0, t)));
      series.push(r);
      if (r.h > peak.h) peak = { h: r.h, t: r.t, Q: r.Q };
    }
    return { peak, series };
  }
  // quanto chover numa sub-bacia (ou em todas) para atingir `target` metros em Lajeado
  function rainNeeded(unitIdx, dur, theta, target, params, background) {
    const bg = background || 0;
    const lv = mm => runEvent(UNITS.map((u, i) => (unitIdx < 0 || i === unitIdx) ? mm : bg), dur, theta, 260, params).peak.h;
    if (lv(1500) < target) return null;
    let lo = 0, hi = 1500;
    for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (lv(m) >= target) hi = m; else lo = m; }
    return hi;
  }
  const api = { UNITS, P, levelFromQ, qFromLevel, makeSim, hyeto, runEvent, rainNeeded, AREA_FIX };
  if (typeof module !== 'undefined') module.exports = api; else root.TaquariModel = api;
})(this);
