/* Painel Financeiro SPFC — lê os JSON gerados pelo robô em ./dados/ */
(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const nf1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const dataBR = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });
  const dataHoraBR = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const diaJogo = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

  const mi = (milReais) => milReais / 1000;               // R$ mil -> R$ mi
  const fmtMi = (milReais) => (milReais == null ? "—" : `R$ ${nf1.format(mi(milReais))} mi`);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  async function carregar(nome, padrao) {
    try {
      const r = await fetch(`dados/${nome}.json`, { cache: "no-cache" });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } catch (e) {
      console.warn("Sem dados:", nome, e);
      return padrao;
    }
  }

  /* ---------- tooltip ---------- */
  const tip = $("#tooltip");
  function mostrarTip(ev, html) {
    tip.innerHTML = html;
    tip.hidden = false;
    const { innerWidth: w } = window;
    const r = tip.getBoundingClientRect();
    let x = ev.clientX + 14, y = ev.clientY + 14;
    if (x + r.width > w - 8) x = ev.clientX - r.width - 14;
    if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - 14;
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }
  const esconderTip = () => { tip.hidden = true; };

  function el(tag, attrs = {}, pai) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (pai) pai.appendChild(n);
    return n;
  }

  /* Caminho de barra com cantos de 4px só na ponta (longe da linha de base) */
  function barraPath(x, y0, y1, w) {
    const r = Math.min(4, w / 2, Math.abs(y1 - y0));
    if (y1 < y0) { // para cima
      return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
    }
    return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
  }

  function escalaBonita(min, max) {
    const span = max - min || 1;
    const passoBruto = span / 4;
    const mag = 10 ** Math.floor(Math.log10(passoBruto));
    const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= passoBruto);
    return { min: Math.floor(min / passo) * passo, max: Math.ceil(max / passo) * passo, passo };
  }

  /* Barras verticais; aceita valores negativos (cor por sinal) */
  function graficoBarras(alvo, pontos, { corPos = "var(--serie)", corNeg = "var(--serie)", rotuloTip }) {
    alvo.innerHTML = "";
    if (!pontos.length) { alvo.innerHTML = '<p class="vazio-msg">Sem dados ainda.</p>'; return; }
    const W = 560, H = 240, m = { t: 14, r: 8, b: 24, l: 44 };
    const vals = pontos.map((p) => p.v);
    const esc_ = escalaBonita(Math.min(0, ...vals), Math.max(0, ...vals));
    const y = (v) => m.t + (esc_.max - v) / (esc_.max - esc_.min) * (H - m.t - m.b);
    const banda = (W - m.l - m.r) / pontos.length;
    const larg = Math.max(3, Math.min(28, banda - 2));
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": alvo.dataset.rotulo || "gráfico" }, alvo);

    const g = el("g", { class: "grade" }, svg);
    for (let v = esc_.min; v <= esc_.max + 1e-9; v += esc_.passo) {
      el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }, g);
      el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = nf1.format(v).replace(/,0$/, "");
    }
    el("line", { class: "base", x1: m.l, x2: W - m.r, y1: y(0), y2: y(0) }, svg);

    const passoRot = Math.ceil(pontos.length / 10);
    pontos.forEach((p, i) => {
      const x = m.l + i * banda + (banda - larg) / 2;
      const barra = el("path", { class: "barra", d: barraPath(x, y(0), y(p.v), larg), fill: p.v < 0 ? corNeg : corPos }, svg);
      if (i % passoRot === 0 || i === pontos.length - 1) {
        el("text", { x: x + larg / 2, y: H - 6, "text-anchor": "middle" }, svg).textContent = p.rotulo;
      }
      const hit = el("rect", { class: "alvo", x: m.l + i * banda, y: m.t, width: banda, height: H - m.t - m.b }, svg);
      hit.addEventListener("mousemove", (ev) => { alvo.classList.add("hover"); barra.classList.add("ativa"); mostrarTip(ev, rotuloTip(p)); });
      hit.addEventListener("mouseleave", () => { alvo.classList.remove("hover"); barra.classList.remove("ativa"); esconderTip(); });
    });
    // rótulo direto só no último ponto
    const u = pontos[pontos.length - 1];
    const xu = m.l + (pontos.length - 1) * banda + banda / 2;
    el("text", { class: "rotulo-valor", x: xu, y: u.v >= 0 ? y(u.v) - 5 : y(u.v) + 13, "text-anchor": "end" }, svg).textContent = nf1.format(u.v);
  }

  /* Barras horizontais (composição de um ano) */
  function graficoHorizontal(alvo, itens, total) {
    alvo.innerHTML = "";
    if (!itens.length) { alvo.innerHTML = '<p class="vazio-msg">Sem dados ainda.</p>'; return; }
    const W = 560, linha = 30, m = { l: 190, r: 120 }, H = itens.length * linha + 6;
    const max = Math.max(...itens.map((i) => i.v));
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "composição da receita" }, alvo);
    itens.forEach((it, i) => {
      const yy = i * linha + 6, w = (it.v / max) * (W - m.l - m.r);
      el("text", { x: m.l - 10, y: yy + 15, "text-anchor": "end" }, svg).textContent = it.rotulo;
      const r = Math.min(4, w / 2);
      const barra = el("path", { class: "barra", fill: "var(--serie)",
        d: `M${m.l},${yy + 3}H${m.l + w - r}Q${m.l + w},${yy + 3} ${m.l + w},${yy + 3 + r}V${yy + 17 - r}Q${m.l + w},${yy + 17} ${m.l + w - r},${yy + 17}H${m.l}Z` }, svg);
      const pct = total ? ` · ${nf1.format((it.v / total) * 100)}%` : "";
      el("text", { class: "rotulo-valor", x: m.l + w + 6, y: yy + 15 }, svg).textContent = `${nf1.format(mi(it.v))}${pct}`;
      const hit = el("rect", { class: "alvo", x: 0, y: yy, width: W, height: linha }, svg);
      hit.addEventListener("mousemove", (ev) => { alvo.classList.add("hover"); barra.classList.add("ativa"); mostrarTip(ev, `<b>${esc(it.rotulo)}</b>${fmtMi(it.v)}${pct}`); });
      hit.addEventListener("mouseleave", () => { alvo.classList.remove("hover"); barra.classList.remove("ativa"); esconderTip(); });
    });
  }

  /* ---------- FINANÇAS ---------- */
  function renderFinancas(fin) {
    const anos = Object.keys(fin.anos || {}).map(Number).sort((a, b) => a - b);
    const val = (ano, k) => fin.anos[ano]?.valores?.[k];
    const ultimoCom = (k) => [...anos].reverse().find((a) => val(a, k) != null);

    // cards
    const cards = [
      ["receita_total", "Receita total"],
      ["resultado", "Resultado do exercício"],
      ["divida_bancaria", "Dívida bancária"],
      ["passivo_a_descoberto", "Patrimônio líquido"],
    ];
    $("#cards-fin").innerHTML = cards.map(([k, nome]) => {
      const a = ultimoCom(k);
      if (a == null) return "";
      const v = val(a, k), ant = val(a - 1, k);
      let delta = "";
      if (ant != null && ant !== 0 && k !== "resultado" && k !== "passivo_a_descoberto") {
        const pct = ((v - ant) / Math.abs(ant)) * 100;
        delta = `${pct >= 0 ? "▲" : "▼"} ${nf1.format(Math.abs(pct))}% vs ${a - 1}`;
      } else if (ant != null && k === "resultado") {
        delta = `${a - 1}: ${ant >= 0 ? "superávit" : "déficit"} de ${fmtMi(Math.abs(ant))}`;
      } else if (ant != null) {
        delta = `${a - 1}: ${fmtMi(ant)}`;
      }
      const titulo = k === "resultado" ? (v >= 0 ? "Superávit" : "Déficit") : nome;
      return `<div class="card"><div class="rotulo">${esc(titulo)} · ${a}</div><div class="valor">${fmtMi(k === "resultado" ? Math.abs(v) : v)}</div><div class="delta">${esc(delta)}</div></div>`;
    }).join("");

    const serie = (k) => anos.filter((a) => val(a, k) != null).map((a) => ({ rotulo: String(a), v: mi(val(a, k)), ano: a }));
    graficoBarras($("#g-receita"), serie("receita_total"), {
      rotuloTip: (p) => `<b>${p.rotulo}</b>Receita: R$ ${nf1.format(p.v)} mi`,
    });
    graficoBarras($("#g-resultado"), serie("resultado"), {
      corPos: "var(--pos)", corNeg: "var(--neg)",
      rotuloTip: (p) => `<b>${p.rotulo}</b>${p.v >= 0 ? "Superávit" : "Déficit"}: R$ ${nf1.format(Math.abs(p.v))} mi`,
    });

    // composição do último ano com receita
    const aMix = ultimoCom("receita_total");
    const fontes = ["tv_premiacoes", "negociacao_atletas", "patrocinio", "bilheteria", "socio_torcedor", "licenciamento"];
    const itens = aMix == null ? [] : fontes.filter((k) => val(aMix, k) != null)
      .map((k) => ({ rotulo: fin.indicadores[k], v: val(aMix, k) })).sort((a, b) => b.v - a.v);
    $("#mix-ano").textContent = aMix ? `${aMix} · R$ mi e % da receita total` : "";
    graficoHorizontal($("#g-mix"), itens, aMix ? val(aMix, "receita_total") : 0);

    // tabela (anos nas colunas, mais recente primeiro)
    const cols = [...anos].reverse();
    const chaves = Object.keys(fin.indicadores || {});
    let html = `<thead><tr><th>Indicador (R$ mi)</th>${cols.map((a) => `<th class="num">${a}</th>`).join("")}</tr></thead><tbody>`;
    for (const k of chaves) {
      html += `<tr><td>${esc(fin.indicadores[k])}</td>`;
      for (const a of cols) {
        const v = val(a, k);
        const fonte = fin.anos[a]?.fontes?.[k];
        if (v == null) { html += `<td class="num vazio">—</td>`; continue; }
        const titulo = fonte ? `Fonte: balanço ${fonte.balanco}` : "";
        const txt = nf1.format(mi(v));
        html += `<td class="num${v < 0 ? " neg" : ""}">${fonte ? `<a href="${esc(fonte.url)}" title="${esc(titulo)}" target="_blank" rel="noopener">${txt}</a>` : txt}</td>`;
      }
      html += "</tr>";
    }
    $("#t-fin").innerHTML = html + "</tbody>";
  }

  /* ---------- JOGOS ---------- */
  function placarTexto(j) {
    if (j.gols_spfc == null) return "";
    return j.mandante ? `${j.gols_spfc} × ${j.gols_adversario}` : `${j.gols_adversario} × ${j.gols_spfc}`;
  }
  function confronto(j) {
    return j.mandante ? `São Paulo × ${esc(j.adversario)}` : `${esc(j.adversario)} × São Paulo`;
  }
  function itemJogo(j) {
    const quando = j.data ? diaJogo.format(new Date(j.data)) : "";
    const r = j.resultado ? j.resultado[0] : "";
    const selo = r ? `<span class="selo ${r}" title="${esc(j.resultado)}">${r}</span>` : "";
    const img = j.escudo_adversario ? `<img src="${esc(j.escudo_adversario)}" alt="" loading="lazy">` : "<span></span>";
    return `<li class="jogo">${img}<div><div>${confronto(j)}${selo}</div><div class="meta">${esc(j.competicao)} · ${esc(quando)}${j.estadio ? " · " + esc(j.estadio) : ""}</div></div><div class="placar">${placarTexto(j)}</div></li>`;
  }

  function renderJogos(dados) {
    const todos = dados.jogos || [];
    const ano = (j) => (j.data || "").slice(0, 4);
    const temporadas = [...new Set(todos.map(ano))].filter(Boolean).sort().reverse();
    const comps = [...new Set(todos.map((j) => j.competicao))].sort();
    $("#f-temporada").innerHTML = ["<option value=''>Todas</option>", ...temporadas.map((t) => `<option>${t}</option>`)].join("");
    $("#f-competicao").innerHTML = ["<option value=''>Todas</option>", ...comps.map((c) => `<option>${esc(c)}</option>`)].join("");
    // abre na temporada mais recente que já tem jogo disputado
    const comResultado = temporadas.find((t) => todos.some((j) => ano(j) === t && j.status === "encerrado"));
    if (temporadas.length) $("#f-temporada").value = comResultado || temporadas[0];

    const atualizar = () => {
      const t = $("#f-temporada").value, c = $("#f-competicao").value;
      const sel = todos.filter((j) => (!t || ano(j) === t) && (!c || j.competicao === c));
      const enc = sel.filter((j) => j.status === "encerrado" && j.resultado);
      const n = (letra) => enc.filter((j) => j.resultado[0] === letra).length;
      const v = n("V"), e = n("E"), d = n("D");
      const gp = enc.reduce((s, j) => s + (j.gols_spfc || 0), 0), gc = enc.reduce((s, j) => s + (j.gols_adversario || 0), 0);
      const aprov = enc.length ? ((v * 3 + e) / (enc.length * 3)) * 100 : null;
      $("#cards-jogos").innerHTML = [
        ["Jogos disputados", enc.length],
        ["Vitórias / empates / derrotas", `${v} / ${e} / ${d}`],
        ["Aproveitamento", aprov == null ? "—" : `${nf1.format(aprov)}%`],
        ["Gols pró / contra", `${gp} / ${gc}`],
      ].map(([r, val]) => `<div class="card"><div class="rotulo">${r}</div><div class="valor">${val}</div></div>`).join("");

      const agora = Date.now();
      const prox = todos.filter((j) => j.status === "agendado" && new Date(j.data) >= agora - 3 * 3600e3 && (!c || j.competicao === c))
        .sort((a, b) => a.data.localeCompare(b.data)).slice(0, 6);
      $("#proximos").innerHTML = prox.length ? prox.map(itemJogo).join("")
        : '<li class="vazio-msg">Nenhum jogo marcado no momento. O robô avisa em “Novidades” quando a tabela sair.</li>';
      const ult = [...enc].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 6);
      $("#ultimos").innerHTML = ult.length ? ult.map(itemJogo).join("") : '<li class="vazio-msg">Sem jogos nesta seleção.</li>';

      const linhas = [...sel].sort((a, b) => b.data.localeCompare(a.data)).map((j) =>
        `<tr><td>${j.data ? dataBR.format(new Date(j.data)) : ""}</td><td>${esc(j.competicao)}</td><td>${confronto(j)}</td><td class="num">${placarTexto(j) || esc(j.status)}</td><td>${esc(j.resultado || "")}</td><td>${esc(j.estadio || "")}</td></tr>`).join("");
      $("#t-jogos").innerHTML = `<thead><tr><th>Data</th><th>Competição</th><th>Jogo</th><th class="num">Placar</th><th>Resultado</th><th>Estádio</th></tr></thead><tbody>${linhas}</tbody>`;
    };
    $("#f-temporada").onchange = atualizar;
    $("#f-competicao").onchange = atualizar;
    atualizar();
  }

  /* ---------- NOVIDADES ---------- */
  const TAGS = { documento_financeiro: "financeiro", documento: "documento", financeiro: "balanço", jogo: "jogo", sistema: "robô" };
  function renderNovidades(lista) {
    $("#feed").innerHTML = lista.length ? lista.slice(0, 60).map((n) =>
      `<li><time datetime="${esc(n.quando)}">${dataBR.format(new Date(n.quando))}</time><span class="tag">${esc(TAGS[n.tipo] || n.tipo)}</span><span>${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.texto)}</a>` : esc(n.texto)}</span></li>`).join("")
      : '<li class="vazio-msg">Nenhuma novidade registrada ainda.</li>';
  }

  /* ---------- DOCUMENTOS ---------- */
  function renderDocumentos(dados) {
    const docs = dados.documentos || [];
    const secoes = [...new Set(docs.map((d) => d.secao))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    $("#f-secao").innerHTML = ["<option value=''>Todas</option>", ...secoes.map((s) => `<option>${esc(s)}</option>`)].join("");
    const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

    const atualizar = () => {
      const q = norm($("#f-busca").value.trim()), s = $("#f-secao").value, soFin = $("#f-fin").checked;
      const sel = docs.filter((d) => (!s || d.secao === s) && (!soFin || d.financeiro)
        && (!q || norm(`${d.titulo} ${d.rotulo} ${d.secao}`).includes(q)))
        .sort((a, b) => (b.enviado_em || "").localeCompare(a.enviado_em || "") || (b.ano_referencia || 0) - (a.ano_referencia || 0));
      $("#docs-contagem").textContent = `${sel.length} de ${docs.length} documentos`;
      const linhas = sel.slice(0, 400).map((d) =>
        `<tr><td class="titulo"><a href="${esc(d.url)}" target="_blank" rel="noopener">${esc(d.titulo)}</a>${d.rotulo ? ` <span class="nota">(${esc(d.rotulo)})</span>` : ""}</td><td>${esc(d.secao)}</td><td>${esc(d.enviado_em || "")}</td><td>${d.primeiro_visto ? dataBR.format(new Date(d.primeiro_visto)) : ""}</td></tr>`).join("");
      $("#t-docs").innerHTML = `<thead><tr><th>Documento</th><th>Seção</th><th>Enviado (mês)</th><th>Visto pelo robô</th></tr></thead><tbody>${linhas}</tbody>`;
    };
    $("#f-busca").oninput = atualizar;
    $("#f-secao").onchange = atualizar;
    $("#f-fin").onchange = atualizar;
    atualizar();
  }

  /* ---------- início ---------- */
  Promise.all([
    carregar("status", {}), carregar("financeiro", { anos: {}, indicadores: {} }),
    carregar("jogos", { jogos: [] }), carregar("novidades", []), carregar("documentos", { documentos: [] }),
  ]).then(([status, fin, jogos, novidades, docs]) => {
    const ultima = status.ultima_novidade || status.ultima_execucao;
    $("#atualizacao").textContent = ultima ? `Última novidade: ${dataHoraBR.format(new Date(ultima))}` : "Aguardando a primeira execução do robô";
    renderFinancas(fin);
    renderJogos(jogos);
    renderNovidades(novidades);
    renderDocumentos(docs);
  });
})();
