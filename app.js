/* Painel Financeiro SPFC — lê os JSON gerados pelo robô em ./dados/ */
(() => {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const nf1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf0 = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
  const nf2 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const dataBR = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });
  const dataHoraBR = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
  const diaJogo = new Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

  const mi = (mil) => mil / 1000;                                   // R$ mil -> R$ mi
  const reais = (vMi) => `${vMi < 0 ? "−" : ""}R$ ${nf1.format(Math.abs(vMi))} mi`; // já em R$ mi
  const fmtMi = (mil) => (mil == null || Number.isNaN(mil) ? "—" : reais(mi(mil)));
  const pct = (v) => `${nf1.format(v)}%`;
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

  /* ================================================================ inflação */
  let IPCA = null;
  let MODO = localStorage.getItem("spfc-modo") === "ipca" ? "ipca" : "nominal";
  // Fluxos da DRE (acontecem ao longo do ano): corrigidos pela inflação média do ano.
  // Saldos do balanço (posição em 31/12): corrigidos pelo índice de dezembro.
  const FLUXOS = new Set(["receita_total", "despesas_totais", "resultado", "encargos_financeiros", "receitas_financeiras",
    "despesas_financeiras", "cotas_fundos", "receita_futebol", "negociacao_atletas", "tv_premiacoes", "premiacoes", "patrocinio",
    "socio_torcedor", "bilheteria", "licenciamento", "receita_social", "receita_estadio", "desp_futebol", "fut_pessoal",
    "fut_encargos", "fut_beneficios", "fut_premios", "fut_imagem", "fut_amortizacao", "fut_intermediacoes", "fut_jogos",
    "desp_social", "desp_estadio", "desp_admin", "folha_total", "folha_futebol", "receita_matchday", "receita_comercial", "atletas_liquido"]);
  const SEM_CORRECAO = new Set(["custo_futebol_pct"]);
  function fator(ano, chave) {
    if (MODO !== "ipca" || !IPCA || SEM_CORRECAO.has(chave)) return 1;
    const tab = FLUXOS.has(chave) ? IPCA.fator_media : IPCA.fator_dezembro;
    return tab?.[ano] ?? IPCA.fator_dezembro?.[ano] ?? 1;
  }
  const fatorSaldo = (ano) => (MODO === "ipca" && IPCA ? IPCA.fator_dezembro?.[ano] ?? 1 : 1);
  const unidade = () => (MODO === "ipca" && IPCA ? `em R$ milhões de ${IPCA.referencia} (corrigidos pelo IPCA)` : "em R$ milhões (valores nominais, da época)");

  /* ================================================================ glossário */
  const GLOSSARIO = {
    dre: ["DRE (Demonstração do Resultado)", "O “extrato do ano”: tudo o que o clube faturou menos tudo o que gastou. O que sobra é o superávit (lucro) ou o déficit (prejuízo)."],
    balanco: ["Balanço patrimonial", "A “foto” do clube no último dia do ano: o que ele tem (ativo) e o que deve (passivo)."],
    superavit: ["Superávit / déficit", "Como clube é associação sem fins lucrativos, o lucro se chama superávit e o prejuízo, déficit."],
    ebitda: ["EBITDA", "Resultado antes de juros, impostos, depreciação e amortização. Mostra se a operação em si (jogar, vender ingresso, patrocínio) gera caixa, sem o peso da dívida."],
    intangivel: ["Ativo intangível", "No futebol, é principalmente o valor contábil dos direitos dos jogadores (o que o clube pagou para contratá-los ou formá-los), que vai sendo amortizado ao longo do contrato."],
    amortizacao: ["Amortização de atletas", "O custo de contratar um jogador é dividido pelos anos de contrato. Essa parcela anual entra como despesa mesmo sem sair dinheiro naquele ano."],
    passivo_circulante: ["Passivo circulante (curto prazo)", "Dívidas e obrigações que vencem em até 12 meses. É o que pressiona o caixa no curto prazo."],
    passivo_nao_circulante: ["Passivo não circulante (longo prazo)", "Obrigações que vencem depois de 12 meses."],
    passivo_descoberto: ["Passivo a descoberto", "Quando o clube deve mais do que tem: o patrimônio líquido fica negativo."],
    provisao: ["Provisão", "Valor reservado no balanço para uma perda considerada provável (por exemplo, um processo que o clube deve perder). Já entra como dívida."],
    perda_possivel: ["Perda possível", "Processos que o clube pode perder, mas os advogados não consideram provável. Não entram como dívida no balanço, só são informados nas notas."],
    divida_bruta: ["Dívida bruta", "Neste site: soma das obrigações a pagar — bancos, impostos parcelados e correntes, fornecedores, salários e direitos de imagem, clubes e empresários, acordos e processos provisionados. Não inclui receitas recebidas antecipadamente."],
    divida_liquida: ["Dívida líquida", "Dívida bruta menos o dinheiro em caixa e aplicações financeiras. Não descontamos “contas a receber”, porque a maior parte são contratos futuros de TV e patrocínio que têm contrapartida no passivo (receitas a apropriar)."],
    receitas_apropriar: ["Receitas a apropriar", "Dinheiro de contratos (TV, patrocínio, luvas) já recebido ou contratado, mas que pertence a anos futuros. Não é dívida financeira, é uma obrigação de “entregar” o contrato."],
    antecipacao: ["Antecipação de receitas", "Receber hoje um dinheiro que só entraria no futuro (TV, patrocínio, venda de atleta), pagando juros ou deságio por isso."],
    fidc: ["FIDC", "Fundo de Investimento em Direitos Creditórios: investidores compram os recebíveis do clube e adiantam o dinheiro. Em troca, o clube aceita regras (covenants) sobre gastos e dívidas."],
    covenant: ["Covenant", "Regra que o clube se compromete a cumprir para manter o financiamento, como um teto de gastos ou a obrigação de fechar o ano no azul."],
    profut: ["Profut", "Programa federal de 2015 (Lei 13.155) que permitiu aos clubes parcelar dívidas de impostos em troca de regras de responsabilidade fiscal."],
    perse: ["Perse", "Programa Emergencial de Retomada do Setor de Eventos: transação com a Procuradoria da Fazenda que deu descontos e parcelamento longo de dívidas tributárias."],
    federativos: ["Direitos federativos / econômicos", "Federativo é o registro do jogador pelo clube; econômico é o direito ao dinheiro de uma futura venda. Comprar esses direitos gera dívidas com outros clubes."],
    intermediacao: ["Intermediação", "Comissão paga a empresários e agentes por negociar a compra ou venda de jogadores."],
    imagem: ["Direito de imagem", "Parte da remuneração do jogador paga como uso da imagem, por contrato separado do salário."],
    matchday: ["Matchday", "Receitas ligadas ao dia de jogo: bilheteria e sócio-torcedor."],
    contas_receber: ["Contas a receber", "Valores que o clube tem a receber: vendas de atletas parceladas, contratos de TV e patrocínio etc."],
    ipca: ["Correção pelo IPCA", "O IPCA é o índice oficial de inflação. Corrigir um valor antigo pelo IPCA mostra quanto ele valeria em dinheiro de hoje: R$ 100 mi de 2015 equivalem a bem mais de R$ 100 mi atuais."],
    regressao: ["Regressão", "Técnica estatística que encontra a linha (ou curva) que melhor passa pelos pontos históricos. Estender essa linha para frente dá uma projeção — que só vale se nada mudar na tendência."],
    r2: ["R² (coeficiente de determinação)", "De 0 a 1: quanto da variação histórica a linha explica. Perto de 1, os pontos seguem bem a tendência; perto de 0, a linha quase não descreve o que aconteceu."],
    intervalo: ["Faixa de 95% de confiança", "Região onde, se o padrão histórico se mantiver, o valor real deve cair em 95% dos casos. Quanto menos anos de dados e mais distante o futuro, mais larga a faixa."],
  };

  const tip = $("#tooltip");
  function mostrarTip(ev, html) {
    tip.innerHTML = html;
    tip.hidden = false;
    const r = tip.getBoundingClientRect();
    const cx = ev.clientX, cy = ev.clientY;
    let x = cx + 14, y = cy + 14;
    if (x + r.width > window.innerWidth - 8) x = cx - r.width - 14;
    if (y + r.height > window.innerHeight - 8) y = cy - r.height - 14;
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  }
  const esconderTip = () => { tip.hidden = true; };
  const termo = (chave, texto) => `<span class="termo" data-termo="${chave}">${esc(texto)}</span>`;

  function ligarGlossario() {
    const mostrar = (t, ev) => { const g = GLOSSARIO[t.dataset.termo]; if (g) mostrarTip(ev, `<b>${esc(g[0])}</b>${esc(g[1])}`); };
    document.addEventListener("mouseover", (ev) => { const t = ev.target.closest?.(".termo"); if (t) mostrar(t, ev); });
    document.addEventListener("mouseout", (ev) => { if (ev.target.closest?.(".termo")) esconderTip(); });
    document.addEventListener("focusin", (ev) => {
      const t = ev.target.closest?.(".termo");
      if (t) { const r = t.getBoundingClientRect(); mostrar(t, { clientX: r.left, clientY: r.bottom }); }
    });
    document.addEventListener("focusout", (ev) => { if (ev.target.closest?.(".termo")) esconderTip(); });
    const marcar = () => document.querySelectorAll(".termo:not([tabindex])").forEach((t) => t.setAttribute("tabindex", "0"));
    new MutationObserver(marcar).observe(document.body, { childList: true, subtree: true });
    marcar();
    $("#lista-glossario").innerHTML = Object.values(GLOSSARIO).sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
      .map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join("");
  }

  /* ================================================================ gráficos */
  function el(tag, attrs = {}, pai) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (pai) pai.appendChild(n);
    return n;
  }
  function barraPath(x, y0, y1, w) {
    const r = Math.min(4, w / 2, Math.abs(y1 - y0));
    if (y1 < y0) return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
    return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
  }
  function escalaBonita(min, max) {
    const span = max - min || 1;
    const bruto = span / 4;
    const mag = 10 ** Math.floor(Math.log10(bruto));
    const passo = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((p) => p >= bruto);
    return { min: Math.floor(min / passo) * passo, max: Math.ceil(max / passo) * passo, passo };
  }
  const vazio = (alvo, msg = "Sem dados para este período.") => { alvo.innerHTML = `<p class="vazio-msg">${msg}</p>`; };
  const num = (v) => nf1.format(v).replace(/,0$/, "");
  // Rótulo de eixo/valor: dinheiro sempre com R$
  const rot = (v, tipo) => (tipo === "%" ? `${num(v)}%` : `${v < 0 ? "−" : ""}R$ ${num(Math.abs(v))}`);

  /* Barras verticais; aceita negativos (cor por sinal). tipo: "R$" (em R$ mi) ou "%" */
  function graficoBarras(alvo, pontos, { corPos = "var(--serie)", corNeg = "var(--serie)", rotuloTip, altura = 240, tipo = "R$" }) {
    alvo.innerHTML = "";
    if (!pontos.length) return vazio(alvo);
    const W = 560, H = altura, m = { t: 18, r: 8, b: 24, l: 58 };
    const vals = pontos.map((p) => p.v);
    const e = escalaBonita(Math.min(0, ...vals), Math.max(0, ...vals));
    const y = (v) => m.t + (e.max - v) / (e.max - e.min) * (H - m.t - m.b);
    const banda = (W - m.l - m.r) / pontos.length;
    const larg = Math.max(3, Math.min(28, banda - 2));
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, alvo);
    const g = el("g", { class: "grade" }, svg);
    for (let v = e.min; v <= e.max + 1e-9; v += e.passo) {
      el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }, g);
      el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = rot(v, tipo);
    }
    el("line", { class: "base", x1: m.l, x2: W - m.r, y1: y(0), y2: y(0) }, svg);
    const passoRot = Math.ceil(pontos.length / 10);
    pontos.forEach((p, i) => {
      const x = m.l + i * banda + (banda - larg) / 2;
      const barra = el("path", { class: "barra", d: barraPath(x, y(0), y(p.v), larg), fill: p.v < 0 ? corNeg : corPos }, svg);
      if (i % passoRot === 0 || i === pontos.length - 1) el("text", { x: x + larg / 2, y: H - 6, "text-anchor": "middle" }, svg).textContent = p.rotulo;
      const hit = el("rect", { class: "alvo", x: m.l + i * banda, y: m.t, width: banda, height: H - m.t - m.b }, svg);
      hit.addEventListener("mousemove", (ev) => { alvo.classList.add("hover"); barra.classList.add("ativa"); mostrarTip(ev, rotuloTip(p)); });
      hit.addEventListener("mouseleave", () => { alvo.classList.remove("hover"); barra.classList.remove("ativa"); esconderTip(); });
    });
    const u = pontos[pontos.length - 1];
    const xu = m.l + (pontos.length - 1) * banda + banda / 2;
    el("text", { class: "rotulo-valor", x: xu + larg / 2, y: u.v >= 0 ? y(u.v) - 5 : y(u.v) + 13, "text-anchor": "end" }, svg).textContent = rot(u.v, tipo);
  }

  /* Barras horizontais (ranking / composição); valores em R$ mil */
  function graficoHorizontal(alvo, itens, { total, rotuloTip, largRotulo = 210 } = {}) {
    alvo.innerHTML = "";
    if (!itens.length) return vazio(alvo);
    const W = 680, linha = 28, m = { l: largRotulo, r: 150 }, H = itens.length * linha + 6;
    const max = Math.max(...itens.map((i) => i.v));
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, alvo);
    itens.forEach((it, i) => {
      const yy = i * linha + 6, w = Math.max(2, (it.v / max) * (W - m.l - m.r));
      const nome = it.rotulo.length > 38 ? it.rotulo.slice(0, 37) + "…" : it.rotulo;
      el("text", { x: m.l - 10, y: yy + 14, "text-anchor": "end" }, svg).textContent = nome;
      const r = Math.min(4, w / 2);
      const barra = el("path", { class: "barra", fill: it.cor || "var(--serie)",
        d: `M${m.l},${yy + 3}H${m.l + w - r}Q${m.l + w},${yy + 3} ${m.l + w},${yy + 3 + r}V${yy + 17 - r}Q${m.l + w},${yy + 17} ${m.l + w - r},${yy + 17}H${m.l}Z` }, svg);
      const p = total ? ` · ${nf1.format((it.v / total) * 100)}%` : "";
      el("text", { class: "rotulo-valor", x: m.l + w + 6, y: yy + 14 }, svg).textContent = `${fmtMi(it.v)}${p}`;
      const hit = el("rect", { class: "alvo", x: 0, y: yy, width: W, height: linha }, svg);
      const html = rotuloTip ? rotuloTip(it) : `<b>${esc(it.rotulo)}</b>${fmtMi(it.v)}${p ? `<br>${p.slice(3)} do total` : ""}`;
      hit.addEventListener("mousemove", (ev) => { alvo.classList.add("hover"); barra.classList.add("ativa"); mostrarTip(ev, html); });
      hit.addEventListener("mouseleave", () => { alvo.classList.remove("hover"); barra.classList.remove("ativa"); esconderTip(); });
    });
  }

  /* Linhas (várias séries, um eixo, em R$ mi) com crosshair. Série pode ter tracejado e faixa (banda). */
  function graficoLinhas(alvo, rotulos, series, { legendaEl, banda } = {}) {
    alvo.innerHTML = "";
    const todos = series.flatMap((s) => s.v.filter((v) => v != null)).concat(banda ? banda.flatMap((b) => (b ? [b[0], b[1]] : [])) : []);
    if (!todos.length) return vazio(alvo, "Ainda não há anos suficientes com todas as parcelas lidas.");
    const W = 600, H = 270, m = { t: 16, r: 92, b: 24, l: 62 };
    const e = escalaBonita(Math.min(0, ...todos), Math.max(...todos));
    const n = rotulos.length;
    const x = (i) => m.l + (n === 1 ? (W - m.l - m.r) / 2 : i * (W - m.l - m.r) / (n - 1));
    const y = (v) => m.t + (e.max - v) / (e.max - e.min) * (H - m.t - m.b);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, alvo);
    const g = el("g", { class: "grade" }, svg);
    for (let v = e.min; v <= e.max + 1e-9; v += e.passo) {
      el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }, g);
      el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = rot(v);
    }
    const passoRot = Math.ceil(n / 12);
    rotulos.forEach((r, i) => { if (i % passoRot === 0 || i === n - 1) el("text", { x: x(i), y: H - 6, "text-anchor": "middle" }, svg).textContent = r; });
    if (banda) {
      const idx = banda.map((b, i) => (b ? i : -1)).filter((i) => i >= 0);
      if (idx.length) {
        const d = idx.map((i, k) => `${k ? "L" : "M"}${x(i)},${y(banda[i][1])}`).join("") + idx.slice().reverse().map((i) => `L${x(i)},${y(banda[i][0])}`).join("") + "Z";
        el("path", { d, fill: "var(--banda)", stroke: "none" }, svg);
      }
    }
    const cruz = el("line", { y1: m.t, y2: H - m.b, stroke: "var(--texto-2)", "stroke-dasharray": "3 3", opacity: 0 }, svg);
    const pontosHover = [];
    series.forEach((s) => {
      let d = "";
      s.v.forEach((v, i) => { if (v != null) d += `${d && s.v[i - 1] != null ? "L" : "M"}${x(i)},${y(v)}`; });
      el("path", { d, fill: "none", stroke: s.cor, "stroke-width": 2, "stroke-linejoin": "round", "stroke-dasharray": s.tracejado ? "6 5" : "none" }, svg);
      if (!s.semPontos) s.v.forEach((v, i) => { if (v != null) el("circle", { cx: x(i), cy: y(v), r: 4, fill: s.cor, stroke: "var(--superficie)", "stroke-width": 2 }, svg); });
      const iu = s.v.map((v, i) => (v != null ? i : -1)).filter((i) => i >= 0).pop();
      if (iu != null && !s.semRotulo) el("text", { class: "rotulo-valor", x: x(iu) + 8, y: y(s.v[iu]) + 4 }, svg).textContent = rot(s.v[iu]);
      pontosHover.push(el("circle", { r: 6, fill: s.cor, stroke: "var(--superficie)", "stroke-width": 2, opacity: 0 }, svg));
    });
    const area = el("rect", { class: "alvo", x: m.l - 10, y: m.t, width: W - m.l - m.r + 20, height: H - m.t - m.b }, svg);
    area.addEventListener("mousemove", (ev) => {
      const bb = svg.getBoundingClientRect();
      const px = (ev.clientX - bb.left) * (W / bb.width);
      const i = Math.max(0, Math.min(n - 1, Math.round((px - m.l) / ((W - m.l - m.r) / Math.max(1, n - 1)))));
      cruz.setAttribute("x1", x(i)); cruz.setAttribute("x2", x(i)); cruz.setAttribute("opacity", 1);
      series.forEach((s, k) => {
        const v = s.v[i];
        pontosHover[k].setAttribute("opacity", v == null ? 0 : 1);
        if (v != null) { pontosHover[k].setAttribute("cx", x(i)); pontosHover[k].setAttribute("cy", y(v)); }
      });
      const linhas = series.filter((s) => s.v[i] != null).map((s) => `<div><i class="chave" style="background:${s.cor}"></i> ${esc(s.nome)}: ${reais(s.v[i])}</div>`);
      if (banda && banda[i]) linhas.push(`<div>Faixa de 95%: ${reais(banda[i][0])} a ${reais(banda[i][1])}</div>`);
      mostrarTip(ev, `<b>${rotulos[i]}</b>${linhas.join("") || "—"}`);
    });
    area.addEventListener("mouseleave", () => { cruz.setAttribute("opacity", 0); pontosHover.forEach((p) => p.setAttribute("opacity", 0)); esconderTip(); });
    if (legendaEl) legendaEl.innerHTML = series.map((s) => `<i class="chave" style="background:${s.cor}"></i>${esc(s.nome)}`).join(" ");
  }

  /* ================================================================ dados financeiros */
  let FIN = { anos: {}, indicadores: {}, notas: {} };
  let FIDC = null;
  const anosFin = () => Object.keys(FIN.anos).map(Number).sort((a, b) => a - b);
  const bruto = (ano, k) => FIN.anos[ano]?.valores?.[k];
  const val = (ano, k) => { const v = bruto(ano, k); return v == null ? undefined : v * fator(ano, k); };
  const abs = (v) => (v == null ? undefined : Math.abs(v));
  const ultimoCom = (k, ate = Infinity) => [...anosFin()].reverse().find((a) => a <= ate && bruto(a, k) != null);
  const serie = (k, { n = 99, ate = Infinity, transf = mi } = {}) => anosFin().filter((a) => a <= ate && bruto(a, k) != null).slice(-n).map((a) => ({ rotulo: String(a), v: transf(val(a, k)), ano: a }));
  const notasDe = (ano, k) => {
    const anos = Object.keys(FIN.notas || {}).map(Number).filter((a) => a <= ano && FIN.notas[a][k]).sort((a, b) => b - a);
    return anos.length ? { ano: anos[0], dado: FIN.notas[anos[0]][k], fonte: FIN.notas[anos[0]].fontes?.[k] } : null;
  };
  const linkPdf = (url, txt = "ver PDF") => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${txt}</a>` : "");
  const fonte = (ano, k) => FIN.anos[ano]?.fontes?.[k]?.url;
  const modoTxt = () => (MODO === "ipca" && IPCA ? ` (em R$ de ${IPCA.referencia})` : "");

  function variacao(atual, anterior, menorMelhor = false) {
    if (atual == null || anterior == null || anterior === 0) return "";
    const p = ((atual - anterior) / Math.abs(anterior)) * 100;
    const bom = menorMelhor ? p < 0 : p > 0;
    return `${p >= 0 ? "▲" : "▼"} ${nf1.format(Math.abs(p))}% vs ano anterior ${p === 0 ? "" : bom ? "(melhorou)" : "(piorou)"}`;
  }

  /* ---------- 1. visão geral ---------- */
  function renderVisao(ano) {
    const rec = val(ano, "receita_total"), desp = abs(val(ano, "despesas_totais")), res = val(ano, "resultado");
    const recA = val(ano - 1, "receita_total"), despA = abs(val(ano - 1, "despesas_totais")), resA = val(ano - 1, "resultado");
    const azul = res != null && res >= 0;
    const maior = Math.max(rec || 0, desp || 0) || 1;
    $("#placar").innerHTML = `
      <div class="card"><div class="rotulo">Receitas totais · ${ano}</div><div class="valor">${fmtMi(rec)}</div><div class="delta">${variacao(rec, recA)}</div></div>
      <div class="card"><div class="rotulo">Despesas totais · ${ano}</div><div class="valor">${fmtMi(desp)}</div><div class="delta">${variacao(desp, despA, true)}</div></div>
      <div class="card destaque ${res == null ? "" : azul ? "azul" : "vermelho"}">
        <div class="rotulo">${termo("superavit", "Resultado do exercício")} · ${ano}</div>
        <div class="valor">${res == null ? "—" : fmtMi(Math.abs(res))}</div>
        ${res == null ? "" : `<div class="selo-status ${azul ? "azul" : "vermelho"}">${azul ? "● No azul — superávit" : "● No vermelho — déficit"}</div>`}
        <div class="delta">${resA == null ? "" : `${ano - 1}: ${resA >= 0 ? "superávit" : "déficit"} de ${fmtMi(Math.abs(resA))}`}</div>
        ${rec && desp ? `<div class="barra-dupla" aria-hidden="true"><div class="r" style="width:${(rec / maior) * 100}%"></div><div class="d" style="width:${(desp / maior) * 100}%"></div></div>` : ""}
      </div>
      <div class="card"><div class="rotulo">Custo do futebol ÷ receita · ${ano}</div><div class="valor">${val(ano, "custo_futebol_pct") == null ? "—" : pct(val(ano, "custo_futebol_pct"))}</div>
        <div class="delta">${val(ano - 1, "custo_futebol_pct") == null ? "" : `${ano - 1}: ${pct(val(ano - 1, "custo_futebol_pct"))}`}</div></div>`;

    const frases = [];
    if (rec && desp) frases.push(`Em <b>${ano}</b>, para cada <b>R$ 100</b> que entraram, o clube gastou <b>R$ ${nf1.format((desp / rec) * 100)}</b>.`);
    if (val(ano, "custo_futebol_pct") != null) frases.push(`Só o futebol consumiu <b>R$ ${nf1.format(val(ano, "custo_futebol_pct"))}</b> de cada R$ 100 arrecadados.`);
    const at = val(ano, "negociacao_atletas"), atl = val(ano, "atletas_liquido");
    if (at && rec) frases.push(`A venda de atletas respondeu por <b>${pct((at / rec) * 100)}</b> da receita (${fmtMi(at)}).`);
    if (res != null && atl != null) {
      const sem = res - atl;
      frases.push(`Sem a venda de atletas (já descontadas as comissões), o resultado teria sido ${sem >= 0 ? "um superávit" : "um <b>déficit</b>"} de <b>${fmtMi(Math.abs(sem))}</b> — conta simplificada, que ignora outros efeitos das vendas.`);
    }
    const df = abs(val(ano, "despesas_financeiras"));
    if (df) frases.push(`Os juros e encargos financeiros custaram <b>${fmtMi(df)}</b> no ano${rec ? ` (${pct((df / rec) * 100)} da receita)` : ""}.`);
    $("#visao-resumo").innerHTML = frases.join(" ") + modoTxt();
  }

  function renderGraficosVisao(ate) {
    ["#u-divida", "#u-resultado", "#u-receita", "#u-fontes"].forEach((s) => { const e = $(s); if (e) e.textContent = unidade(); });
    const anos = anosFin().filter((a) => a <= ate && (bruto(a, "divida_bruta") != null || bruto(a, "divida_bancaria") != null)).slice(-12);
    const s = (k) => anos.map((a) => (bruto(a, k) == null ? null : mi(val(a, k))));
    graficoLinhas($("#g-divida"), anos.map(String), [
      { nome: "Dívida bruta", cor: "var(--s1)", v: s("divida_bruta") },
      { nome: "Dívida líquida", cor: "var(--s2)", v: s("divida_liquida") },
      { nome: "Dívida bancária", cor: "var(--s3)", v: s("divida_bancaria") },
    ], { legendaEl: $("#leg-divida") });
    graficoBarras($("#g-custo-fut"), serie("custo_futebol_pct", { n: 10, ate, transf: (v) => v }), {
      tipo: "%", rotuloTip: (p) => `<b>${p.rotulo}</b>O futebol consumiu ${pct(p.v)} da receita<br>${fmtMi(abs(val(p.ano, "desp_futebol")))} de ${fmtMi(val(p.ano, "receita_total"))}`,
    });
    graficoBarras($("#g-resultado"), serie("resultado", { ate }), {
      corPos: "var(--pos)", corNeg: "var(--neg)",
      rotuloTip: (p) => `<b>${p.rotulo}</b>${p.v >= 0 ? "Superávit" : "Déficit"}: ${reais(Math.abs(p.v))}`,
    });
    graficoBarras($("#g-receita"), serie("receita_total", { ate }), { rotuloTip: (p) => `<b>${p.rotulo}</b>Receita: ${reais(p.v)}` });
  }

  /* ---------- 2. dívidas ---------- */
  function renderDividas(ano) {
    const aD = ultimoCom("divida_bruta", ano) ?? ultimoCom("divida_bancaria", ano);
    if (aD == null) { $("#dividas-intro").textContent = "Sem dados de dívida para este ano."; return; }
    const comp = (FIN.componentes_divida || []).filter((k) => bruto(aD, k) != null)
      .map((k) => ({ rotulo: FIN.indicadores[k], v: val(aD, k), k })).sort((a, b) => b.v - a.v);
    const bruta = val(aD, "divida_bruta");
    $("#comp-ano").textContent = `31/12/${aD} · ${unidade()}`;
    const brutaA = val(aD - 1, "divida_bruta");
    $("#dividas-intro").innerHTML = bruta
      ? `Em 31/12/${aD}, a ${termo("divida_bruta", "dívida bruta")} somava <b>${fmtMi(bruta)}</b>${brutaA ? ` (${variacao(bruta, brutaA, true)})` : ""}.
         Descontando o caixa e as aplicações financeiras, a ${termo("divida_liquida", "dívida líquida")} era <b>${fmtMi(val(aD, "divida_liquida"))}</b>.
         ${bruto(aD, "receitas_apropriar") ? `Além disso, o clube tinha ${fmtMi(val(aD, "receitas_apropriar"))} em ${termo("receitas_apropriar", "receitas a apropriar")} — contratos de anos futuros já recebidos ou contratados —, que não somamos como dívida.` : ""}
         ${bruto(aD, "passivo_a_descoberto") != null ? `O ${termo("passivo_descoberto", "patrimônio líquido")} estava em ${fmtMi(val(aD, "passivo_a_descoberto"))}${bruto(aD, "passivo_a_descoberto") < 0 ? ", ou seja, o clube devia mais do que tinha" : ""}.` : ""}${modoTxt()}`
      : `Para ${aD} não foi possível somar todas as parcelas da dívida; mostramos as que foram lidas.`;
    graficoHorizontal($("#g-composicao"), comp, { total: bruta, largRotulo: 330 });

    // Bancária
    const banc = val(aD, "divida_bancaria"), cp = val(aD, "divida_bancaria_cp");
    const juros = abs(val(aD, "despesas_financeiras"));
    const nb = notasDe(aD, "bancos"), nt = notasDe(aD, "taxa_media_aa");
    const fs = fatorSaldo(aD);
    let tabelaBancos = "";
    if (nb && nb.ano === aD && nb.dado.length >= 2) {
      const porBanco = {}, porAno = {};
      nb.dado.forEach((b) => {
        const n = b.banco.replace(/\s+S[./]?A\.?$/i, "").trim();
        porBanco[n] = (porBanco[n] || 0) + (b.total || 0) * fs;
        const a = "20" + (b.vencimento.match(/(\d{2,4})$/)?.[1] || "").slice(-2);
        porAno[a] = (porAno[a] || 0) + (b.total || 0) * fs;
      });
      tabelaBancos = `<h4>Com quais bancos</h4><div class="rolagem"><table><tbody>${Object.entries(porBanco).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<tr><td>${esc(n)}</td><td class="num">${fmtMi(v)}</td></tr>`).join("")}</tbody></table></div>
        <h4>Quando vence (ano do último vencimento de cada contrato)</h4><div class="rolagem"><table><tbody>${Object.entries(porAno).sort().map(([a, v]) => `<tr><td>${a}</td><td class="num">${fmtMi(v)}</td></tr>`).join("")}</tbody></table></div>
        <p class="nota">Fonte: nota “Instituições financeiras” do balanço ${nb.ano} — ${linkPdf(nb.fonte)}.</p>`;
    }
    $("#b-bancaria").innerHTML = `<h3>Dívida bancária e financeira</h3>
      <p>Empréstimos com bancos, normalmente para capital de giro, dando como garantia contratos de TV, patrocínio e recebíveis de atletas. É a dívida mais cara.</p>
      <div class="grande">${fmtMi(banc)}</div>
      <div class="linhas">
        <span>Vence em até 12 meses (${termo("passivo_circulante", "curto prazo")})</span><span>${fmtMi(cp)}</span>
        <span>Vence depois de 12 meses (${termo("passivo_nao_circulante", "longo prazo")})</span><span>${cp != null && banc != null ? fmtMi(banc - cp) : "—"}</span>
        <span>Despesas financeiras no ano (juros, encargos, deságios)</span><span>${fmtMi(juros)}</span>
        ${nt && nt.ano === aD ? `<span>Taxa média dos empréstimos</span><span>${nf1.format(nt.dado)}% ao ano</span>` : ""}
      </div>
      ${cp != null && banc ? `<p>${pct((cp / banc) * 100)} da dívida bancária vence nos próximos 12 meses — é o que mais pressiona o caixa.</p>` : ""}
      ${tabelaBancos}`;

    // Trabalhista e cível
    const prov = val(aD, "provisao_contingencias"), acordos = val(aD, "acordos_pagar");
    const np = notasDe(aD, "contingencias_possiveis");
    const nat = np?.dado?.natureza || {};
    const NOMES = { civel: "Cível (fornecedores, contratos, indenizações)", trabalhista: "Trabalhista (ex-funcionários, ex-atletas)", tributaria: "Tributária", solidaria: "Clube dos Treze (responsabilidade solidária)" };
    $("#b-judicial").innerHTML = `<h3>Passivo trabalhista e cível</h3>
      <p>Processos na justiça com ex-jogadores, treinadores, funcionários e fornecedores. A contabilidade separa o que <b>provavelmente</b> será pago (vira dívida) do que é só <b>possível</b> (fica fora do balanço).</p>
      <div class="linhas">
        <span>${termo("provisao", "Provisionado")} — perda provável (já é dívida)</span><span>${fmtMi(prov)}</span>
        <span>Acordos já fechados, a pagar</span><span>${fmtMi(acordos)}</span>
        <span>Em disputa — ${termo("perda_possivel", "perda possível")} (fora do balanço)</span><span>${np && np.ano === aD ? fmtMi(np.dado.total * fs) : "—"}</span>
      </div>
      ${Object.keys(nat).length && np.ano === aD ? `<h4>Perda possível por natureza</h4><div class="rolagem"><table><tbody>${Object.entries(nat).map(([k, v]) => `<tr><td>${NOMES[k] || k}</td><td class="num">${fmtMi(v.valor * fs)}</td></tr>`).join("")}</tbody></table></div>
        ${nat.solidaria ? `<p class="nota">O maior valor é a ação que tenta cobrar dos 19 clubes fundadores as dívidas do extinto Clube dos Treze; se o clube perder, o valor seria rateado entre eles.</p>` : ""}` : ""}
      <p class="nota">Os nomes dos acordos (ex-jogadores, treinadores, escritórios) estão no ranking de credores, em “Para onde vai o dinheiro”. ${np ? `Fonte: nota de contingências — ${linkPdf(np.fonte)}.` : ""}</p>`;

    // Fiscal
    const parc = val(aD, "tributos_parcelados");
    $("#b-fiscal").innerHTML = `<h3>Parcelamentos fiscais</h3>
      <p>Impostos atrasados com a União e o município, renegociados para pagamento em parcelas mensais: ${termo("profut", "Profut")} (2015), transações do ${termo("perse", "Perse")} (2021–2022, com descontos de juros e multas) e parcelamentos mais antigos. É uma dívida longa e de custo baixo, mas atrasar parcelas pode cancelar os benefícios.</p>
      <div class="grande">${fmtMi(parc)}</div>
      <div class="linhas"><span>Impostos correntes a pagar (do próprio ano)</span><span>${fmtMi(val(aD, "obrig_tributarias"))}</span></div>
      <div id="g-fiscal" class="area-grafico"></div>`;
    graficoBarras($("#g-fiscal"), serie("tributos_parcelados", { n: 10, ate: aD }), { altura: 170, rotuloTip: (p) => `<b>${p.rotulo}</b>Tributos parcelados: ${reais(p.v)}` });

    // Futebol a pagar
    $("#b-futebol-pagar").innerHTML = `<h3>Dívidas do futebol</h3>
      <p>O que o clube deve por causa do elenco: salários e imagem de jogadores, parcelas de compra de atletas a outros clubes e comissões de empresários.</p>
      <div class="linhas">
        <span>Salários e encargos a pagar</span><span>${fmtMi(val(aD, "obrig_trabalhistas"))}</span>
        <span>${termo("imagem", "Direitos de imagem")} a pagar</span><span>${fmtMi(val(aD, "imagem_pagar"))}</span>
        <span>Compra de atletas — a outros clubes (${termo("federativos", "direitos federativos")})</span><span>${fmtMi(val(aD, "federativos_pagar"))}</span>
        <span>${termo("intermediacao", "Comissões e participações")} de empresários</span><span>${fmtMi(val(aD, "intermediacoes_pagar"))}</span>
        <span>Fornecedores em geral</span><span>${fmtMi(val(aD, "fornecedores"))}</span>
      </div>
      <p class="nota">Veja quem são esses credores no ranking em “Para onde vai o dinheiro”.</p>`;
  }

  function renderFidc(ano) {
    const f = FIDC;
    if (!f || !f.numeros) { $("#b-fidc").innerHTML = ""; return; }
    const custo = val(ano, "cotas_fundos");
    $("#b-fidc").innerHTML = `<h3>${termo("fidc", "FIDC")} — a reestruturação financeira</h3>
      <p>${esc(f.o_que_e)}</p>
      <div class="mini-cards">${f.numeros.map((n) => `<div><small>${esc(n.rotulo)}</small><b>${esc(n.valor)}</b><small>${esc(n.detalhe)}</small></div>`).join("")}</div>
      <h4>As regras (${termo("covenant", "covenants")})</h4>
      <ul>${f.regras.map((r) => `<li><b>${esc(r.titulo)}.</b> ${esc(r.texto)}</li>`).join("")}</ul>
      <h4>E se o clube descumprir?</h4><p>${esc(f.descumprimento)}</p>
      <h4>Como aparece no balanço</h4><p>${esc(f.contabil)}${custo != null ? ` Em ${ano}: ${fmtMi(custo)}${modoTxt()}.` : ""}</p>
      <p class="nota">Valores do FIDC em reais da época (não corrigidos). ${esc(f.aviso)} Fontes: ${f.fontes.map((x) => linkPdf(x.url, esc(x.titulo))).join(" · ")}</p>`;
  }

  /* ---------- projeção (regressão) ---------- */
  const T975 = [0, 12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086];
  function regressao(xs, ys) {
    const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
    let sxx = 0, sxy = 0, sst = 0;
    xs.forEach((x, i) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (ys[i] - my); sst += (ys[i] - my) ** 2; });
    const b = sxy / sxx, a = my - b * mx;
    const sse = xs.reduce((s, x, i) => s + (ys[i] - (a + b * x)) ** 2, 0);
    const s = Math.sqrt(sse / Math.max(1, n - 2));
    const t = T975[n - 2] ?? 1.96;
    return { n, a, b, mx, sxx, s, t, r2: sst ? 1 - sse / sst : 0,
      prever: (x0) => { const yh = a + b * x0, se = s * Math.sqrt(1 + 1 / n + (x0 - mx) ** 2 / sxx); return [yh, yh - t * se, yh + t * se]; } };
  }

  function renderProjecao(ate) {
    const k = $("#f-proj-serie").value, modelo = $("#f-proj-modelo").value;
    const jan = +$("#f-proj-janela").value, h = +$("#f-proj-h").value;
    const nome = $("#f-proj-serie").selectedOptions[0].textContent;
    const pts = anosFin().filter((a) => a <= ate && bruto(a, k) != null && bruto(a, k) > 0).slice(-Math.min(jan, 12));
    $("#proj-titulo").innerHTML = `${esc(nome)}: histórico e projeção <span class="unid">${unidade()}</span>`;
    if (pts.length < 4) {
      vazio($("#g-projecao"), `São necessários pelo menos 4 anos de ${nome.toLowerCase()} para projetar; há ${pts.length}.`);
      $("#proj-resumo").innerHTML = ""; $("#t-proj").innerHTML = ""; return;
    }
    const xs = pts, ys = pts.map((a) => mi(val(a, k)));
    const exp = modelo === "exp";
    const r = regressao(xs, exp ? ys.map(Math.log) : ys);
    const conv = (v) => (exp ? Math.exp(v) : v);
    const ultimo = xs[xs.length - 1];
    const futuros = Array.from({ length: h }, (_, i) => ultimo + 1 + i);
    const todosAnos = Array.from({ length: futuros[futuros.length - 1] - xs[0] + 1 }, (_, i) => xs[0] + i);
    const hist = todosAnos.map((a) => (xs.includes(a) ? ys[xs.indexOf(a)] : null));
    const proj = todosAnos.map((a) => (a === ultimo ? ys[ys.length - 1] : a > ultimo ? conv(r.prever(a)[0]) : null));
    const tend = todosAnos.map((a) => (a <= ultimo ? conv(r.prever(a)[0]) : null));
    const banda = todosAnos.map((a) => (a === ultimo ? [ys[ys.length - 1], ys[ys.length - 1]] : a > ultimo ? r.prever(a).slice(1).map(conv).sort((p, q) => p - q) : null));
    graficoLinhas($("#g-projecao"), todosAnos.map(String), [
      { nome: "Histórico", cor: "var(--s1)", v: hist, semRotulo: true },
      { nome: "Tendência ajustada", cor: "var(--texto-2)", v: tend, tracejado: true, semPontos: true, semRotulo: true },
      { nome: "Projeção", cor: "var(--s1)", v: proj, tracejado: true, semPontos: false },
    ], { banda });

    const fim = futuros[futuros.length - 1];
    const [pf, lo, hi] = r.prever(fim).map(conv);
    const ritmo = exp ? `cresce em média <b>${nf1.format((Math.exp(r.b) - 1) * 100)}% ao ano</b>` : `${r.b >= 0 ? "cresce" : "cai"} em média <b>${reais(Math.abs(r.b))} por ano</b>`;
    const qualidade = r.r2 >= 0.8 ? "a tendência descreve bem o histórico" : r.r2 >= 0.5 ? "a tendência descreve o histórico de forma razoável" : "a tendência descreve mal o histórico — trate a projeção com muita cautela";
    const eq = exp ? `ln(dívida em R$ mi) = ${nf2.format(r.a + r.b * r.mx)} + ${nf2.format(r.b)} × (ano − ${r.mx.toFixed(1).replace(".", ",")})` : `dívida (R$ mi) = ${nf1.format(r.b)} × (ano − ${r.mx.toFixed(1).replace(".", ",")}) + ${nf1.format(r.a + r.b * r.mx)}`;
    $("#proj-resumo").innerHTML = `<h3>Como ler</h3>
      <p>Usando <b>${r.n} anos</b> (${xs[0]}–${ultimo}), o modelo ${exp ? "exponencial" : "linear"} indica que a ${esc(nome.toLowerCase())} ${ritmo}.</p>
      <p>${termo("r2", "R²")} = <b>${nf2.format(r.r2)}</b>: ${qualidade}.</p>
      <p>Se nada mudar, em <b>${fim}</b> ela chegaria a <b>${reais(pf)}</b>, com ${termo("intervalo", "95% de confiança")} entre <b>${reais(Math.max(0, lo))}</b> e <b>${reais(hi)}</b>.</p>
      <p class="nota">Equação ajustada: <span class="formula">${eq}</span>${exp ? " (valores em R$ mi; resultado elevado a e)" : " (em R$ mi)"}.
        ${r.n <= 6 ? " Com tão poucos pontos, a faixa de incerteza é larga de propósito." : ""}
        ${MODO === "nominal" ? " Em valores nominais, parte do crescimento é só inflação — ligue o IPCA para ver a tendência real." : " Em valores corrigidos pelo IPCA, a projeção mostra o crescimento real, acima da inflação."}</p>`;
    $("#t-proj").innerHTML = `<thead><tr><th>Ano</th><th class="num">Projeção</th><th class="num">Mínimo (95%)</th><th class="num">Máximo (95%)</th></tr></thead><tbody>${
      futuros.map((a) => { const [p, l, u] = r.prever(a).map(conv); return `<tr><td>${a}</td><td class="num">${reais(p)}</td><td class="num">${reais(Math.max(0, Math.min(l, u)))}</td><td class="num">${reais(Math.max(l, u))}</td></tr>`; }).join("")}</tbody>`;
  }

  /* ---------- 3. gastos ---------- */
  function renderGastos(ano) {
    const aF = ultimoCom("folha_futebol", ano);
    $("#folha-ano").textContent = aF ? `${aF} · ${unidade()}` : "";
    const fol = ["fut_pessoal", "fut_imagem", "fut_encargos", "fut_premios", "fut_beneficios"].filter((k) => aF && bruto(aF, k) != null)
      .map((k) => ({ rotulo: FIN.indicadores[k].replace("Futebol: ", "").replace(/^./, (c) => c.toUpperCase()), v: abs(val(aF, k)) })).sort((a, b) => b.v - a.v);
    graficoHorizontal($("#g-folha"), fol, { total: aF ? val(aF, "folha_futebol") : 0 });
    $("#folha-nota").innerHTML = aF ? `Total da folha do futebol em ${aF}: <b>${fmtMi(val(aF, "folha_futebol"))}</b> — elenco profissional, comissão técnica e categorias de base (Cotia). `
      + (bruto(aF, "folha_total") ? `A despesa com pessoal do clube inteiro, incluindo social e administrativo, foi ${fmtMi(val(aF, "folha_total"))} (Demonstração do Valor Adicionado). ` : "")
      + `Luvas aparecem dentro de ${termo("imagem", "direito de imagem")} e na ${termo("amortizacao", "amortização")} dos contratos de atletas (${fmtMi(abs(val(aF, "fut_amortizacao")))} no ano), que não entra na folha.` : "";

    const aO = ultimoCom("desp_admin", ano);
    $("#op-ano").textContent = aO ? `${aO} · ${unidade()}` : "";
    const op = [["desp_futebol", "Futebol profissional e de base (com CT e Cotia)"], ["desp_social", "Clube Social e esportes amadores"], ["desp_estadio", "Estádio do MorumBIS"], ["desp_admin", "Administração"], ["fut_jogos", "Despesas com jogos (viagens, arbitragem…)"]]
      .filter(([k]) => aO && bruto(aO, k) != null).map(([k, n]) => ({ rotulo: n, v: abs(val(aO, k)) }));
    graficoHorizontal($("#g-operacao"), op, { total: aO ? abs(val(aO, "despesas_totais")) : 0, largRotulo: 330 });

    renderCredores(ano);

    const aA = ultimoCom("receitas_apropriar", ano);
    $("#b-antecipacao").innerHTML = `<h3>${termo("antecipacao", "Antecipação de receitas")}</h3>
      <p>Quando falta caixa, o clube pode receber hoje um dinheiro que só entraria no futuro (cotas de TV, patrocínio, parcelas de venda de atletas), pagando juros ou deságio.
        O balanço <b>não traz uma linha única</b> com a “taxa de antecipação”: esse custo fica dentro das despesas financeiras e, desde o fim de 2024, no resultado das cotas do FIDC.</p>
      <div class="linhas">
        <span>Despesas financeiras (juros, encargos, deságios) · ${ano}</span><span>${fmtMi(abs(val(ano, "despesas_financeiras")))}</span>
        <span>Resultado com cotas do ${termo("fidc", "FIDC")} · ${ano}</span><span>${fmtMi(val(ano, "cotas_fundos"))}</span>
        <span>${termo("receitas_apropriar", "Receitas de anos futuros já contratadas/recebidas")} · ${aA ?? ""}</span><span>${fmtMi(val(aA, "receitas_apropriar"))}</span>
        <span>Adiantamentos de contratos (TV, patrocínio, camarotes) · ${aA ?? ""}</span><span>${fmtMi(val(aA, "adiantamento_contratos"))}</span>
      </div>
      <p class="nota">Quanto maiores as receitas futuras já adiantadas, menos dinheiro novo entra nos próximos anos — é receita “gasta antes”.</p>`;
    renderDetalheDespesas(ano);
    renderHistoricoDespesas();
  }

  /* ---------- 3b. despesas linha a linha, com fonte ---------- */
  const SUB_FUTEBOL = [
    ["fut_pessoal", "Salários"], ["fut_imagem", "Direito de imagem"], ["fut_encargos", "Encargos trabalhistas"],
    ["fut_beneficios", "Benefícios"], ["fut_premios", "Prêmios"], ["fut_amortizacao", "Amortização de contratos de atletas"],
    ["fut_intermediacoes", "Comissões de intermediação (empresários)"], ["fut_jogos", "Despesas com jogos"],
  ];
  const LINHAS_DESP = [
    { rotulo: "Futebol profissional e de base", k: "desp_futebol", filhos: SUB_FUTEBOL },
    { rotulo: "Clube social e esportes amadores", k: "desp_social" },
    { rotulo: "Estádio (MorumBIS)", k: "desp_estadio" },
    { rotulo: "Administração", k: "desp_admin" },
    { rotulo: "Despesas financeiras (juros, encargos, deságios)", k: "despesas_financeiras" },
  ];
  const despesa = (ano, k) => { const v = val(ano, k); return v == null ? undefined : Math.abs(v); };
  const urlDe = (ano, k) => FIN.anos[ano]?.fontes?.[k]?.url || fonte(ano, "despesas_totais");
  const balancoDe = (ano, k) => FIN.anos[ano]?.fontes?.[k]?.balanco || ano;

  /* Devolve as linhas do ano (valores positivos, em R$ mil corrigidos se for o caso), ou null se o balanço não detalha. */
  function linhasDespesa(ano) {
    const tot = despesa(ano, "despesas_totais");
    if (tot == null || despesa(ano, "desp_futebol") == null) return null;
    const out = [];
    let somaTopo = 0;
    for (const L of LINHAS_DESP) {
      const v = despesa(ano, L.k) ?? 0;
      somaTopo += v;
      out.push({ rotulo: L.rotulo, v, k: L.k, nivel: 0, url: urlDe(ano, L.k) });
      if (L.filhos) {
        let somaF = 0;
        for (const [k, nome] of L.filhos) {
          const fv = despesa(ano, k);
          if (fv == null) continue;
          somaF += fv;
          out.push({ rotulo: nome, v: fv, k, nivel: 1, url: urlDe(ano, k) });
        }
        out.push({ rotulo: "Não detalhado no balanço (custos do futebol)", v: v - somaF, nivel: 1, calc: true });
      }
    }
    out.push({ rotulo: "Diferença de conciliação (total − linhas acima)", v: tot - somaTopo, nivel: 0, calc: true });
    out.push({ rotulo: "Total de despesas", v: tot, k: "despesas_totais", nivel: 0, total: true, url: urlDe(ano, "despesas_totais") });
    return out;
  }
  const anosDespesa = () => anosFin().filter((a) => despesa(a, "desp_futebol") != null);
  const fonteCelula = (l) => (l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">PDF</a>` : `<span class="calc">calculado</span>`);

  function renderDetalheDespesas(ano) {
    const alvo = $("#t-despesas");
    const a = despesa(ano, "desp_futebol") != null ? ano : ultimoCom("desp_futebol", ano);
    if (!a) { $("#det-ano").textContent = ""; alvo.innerHTML = `<tbody><tr><td class="vazio">Este ano não tem detalhamento linha a linha nos balanços.</td></tr></tbody>`; return; }
    const linhas = linhasDespesa(a);
    const antes = linhasDespesa(a - 1);
    const antMapa = Object.fromEntries((antes || []).map((l) => [l.rotulo, l.v]));
    const tot = despesa(a, "despesas_totais");
    const receita = val(a, "receita_total");
    $("#det-ano").textContent = `${a} · ${unidade()}`;
    const linhasHtml = linhas.map((l) => {
      const ant = antMapa[l.rotulo];
      const varPct = ant && !l.calc ? ((l.v - ant) / ant) * 100 : null;
      const cls = [l.nivel ? "sub" : "", l.total ? "total" : "", l.calc ? "calc-linha" : ""].join(" ").trim();
      return `<tr class="${cls}"><td>${esc(l.rotulo)}</td>
        <td class="num">${nf1.format(mi(l.v))}</td>
        <td class="num">${pct((l.v / tot) * 100)}</td>
        <td class="num">${receita ? pct((l.v / receita) * 100) : "—"}</td>
        <td class="num">${ant != null ? nf1.format(mi(ant)) : "—"}</td>
        <td class="num ${varPct == null ? "" : varPct > 0 ? "sobe" : "desce"}">${varPct == null ? "—" : (varPct > 0 ? "+" : "") + pct(varPct)}</td>
        <td class="fonte">${fonteCelula(l)}</td></tr>`;
    }).join("");
    alvo.innerHTML = `<thead><tr><th>Linha de despesa</th><th class="num">R$ mi</th><th class="num">% do total</th><th class="num">% da receita</th><th class="num">${a - 1} (R$ mi)</th><th class="num">Variação</th><th>Origem</th></tr></thead><tbody>${linhasHtml}</tbody>`;
  }

  function renderHistoricoDespesas() {
    const alvo = $("#t-despesas-hist");
    const anos = anosDespesa();
    if (!anos.length) { alvo.innerHTML = ""; return; }
    const mapas = Object.fromEntries(anos.map((a) => [a, linhasDespesa(a)]));
    const rotulos = mapas[anos[anos.length - 1]];
    const corpo = rotulos.map((ref) => {
      const cels = anos.map((a) => {
        const l = mapas[a].find((x) => x.rotulo === ref.rotulo);
        if (!l) return `<td class="num">—</td>`;
        const txt = nf1.format(mi(l.v));
        return l.url
          ? `<td class="num"><a href="${esc(l.url)}" target="_blank" rel="noopener" title="Balanço de ${balancoDe(a, l.k)} — abrir PDF">${txt}</a></td>`
          : `<td class="num calc" title="Calculado a partir das linhas acima">${txt}</td>`;
      }).join("");
      const cls = [ref.nivel ? "sub" : "", ref.total ? "total" : "", ref.calc ? "calc-linha" : ""].join(" ").trim();
      return `<tr class="${cls}"><td>${esc(ref.rotulo)}</td>${cels}</tr>`;
    }).join("");
    alvo.innerHTML = `<thead><tr><th>Linha (R$ mi${MODO === "ipca" && IPCA ? `, ${esc(IPCA.referencia)}` : ", nominal"})</th>${anos.map((a) => `<th class="num">${a}</th>`).join("")}</tr></thead>
      <tbody>${corpo}</tbody>
      <tfoot><tr><td>Balanço de origem</td>${anos.map((a) => `<td class="num">${linkPdf(urlDe(a, "despesas_totais"), "abrir")}</td>`).join("")}</tr></tfoot>`;
  }

  function renderCredores(ano) {
    const nc = notasDe(ano, "credores");
    if (!nc) { vazio($("#g-credores"), "Nenhuma tabela de credores lida até este ano."); $("#cred-total").textContent = ""; return; }
    const fs = fatorSaldo(nc.ano);
    $("#cred-ano").textContent = `posição em 31/12/${nc.ano} · ${unidade()}`;
    const cats = [...new Set(nc.dado.map((c) => c.categoria))];
    const sel = $("#f-cred-cat");
    const atual = sel.value;
    sel.innerHTML = ["<option value=''>Todos</option>", ...cats.map((c) => `<option>${esc(c)}</option>`)].join("");
    if (cats.includes(atual)) sel.value = atual;
    const desenhar = () => {
      const cat = sel.value, q = $("#f-cred-busca").value.trim().toLowerCase(), n = +$("#f-cred-n").value;
      const ag = {};
      nc.dado.filter((c) => (!cat || c.categoria === cat) && (!q || c.nome.toLowerCase().includes(q))).forEach((c) => {
        const k = c.nome.toLowerCase();
        ag[k] = ag[k] || { rotulo: c.nome, v: 0, ant: 0, cats: new Set() };
        ag[k].v += c.valor * fs; ag[k].ant += (c.valor_anterior || 0) * fs; ag[k].cats.add(c.categoria);
      });
      const lista = Object.values(ag).filter((x) => x.v > 0).sort((a, b) => b.v - a.v);
      const total = lista.reduce((s, x) => s + x.v, 0);
      graficoHorizontal($("#g-credores"), lista.slice(0, n), {
        total, largRotulo: 290,
        rotuloTip: (it) => `<b>${esc(it.rotulo)}</b>${[...it.cats].map(esc).join(", ")}<br>31/12/${nc.ano}: ${fmtMi(it.v)}<br>31/12/${nc.ano - 1}: ${it.ant ? fmtMi(it.ant) : "—"}`,
      });
      const porCat = cats.map((c) => [c, nc.dado.filter((x) => x.categoria === c).reduce((s, x) => s + x.valor * fs, 0)]);
      $("#cred-total").innerHTML = `${lista.length} credores, somando ${fmtMi(total)} nesta seleção. Por tipo: ${porCat.map(([c, v]) => `${esc(c)} ${fmtMi(v)}`).join(" · ")}. Fonte: ${linkPdf(nc.fonte)}.`;
    };
    sel.onchange = desenhar; $("#f-cred-busca").oninput = desenhar; $("#f-cred-n").onchange = desenhar;
    desenhar();
  }

  /* ---------- 4. receitas ---------- */
  function renderReceitas(ano) {
    const a = ultimoCom("receita_total", ano);
    if (a == null) return;
    const rec = val(a, "receita_total");
    const tv = (val(a, "tv_premiacoes") || 0) + (val(a, "premiacoes") || 0);
    const at = val(a, "negociacao_atletas"), atl = val(a, "atletas_liquido");
    const md = val(a, "receita_matchday"), com = val(a, "receita_comercial");
    const card = (t, v, sub) => `<div class="card"><div class="rotulo">${t} · ${a}</div><div class="valor">${fmtMi(v)}</div><div class="delta">${sub}</div></div>`;
    $("#cards-receita").innerHTML =
      card("Direitos de TV e premiações", tv, `${pct((tv / rec) * 100)} da receita · cotas do Brasileirão, Copa do Brasil, Libertadores/Sul-Americana e bônus por desempenho`) +
      card(termo("matchday", "Matchday (MorumBIS)"), md, `bilheteria ${fmtMi(val(a, "bilheteria"))} + sócio-torcedor ${fmtMi(val(a, "socio_torcedor"))} · ${md ? pct((md / rec) * 100) : ""} da receita`) +
      card("Comercial e marketing", com, `patrocínio ${fmtMi(val(a, "patrocinio"))} + licenciamento da marca ${fmtMi(val(a, "licenciamento"))}`) +
      card("Negociação de atletas", at, `${at ? pct((at / rec) * 100) + " da receita" : ""}${atl != null ? ` · líquido de comissões a empresários: ${fmtMi(atl)}` : ""}`);
    const recorrente = tv + (md || 0) + (com || 0);
    $("#receita-resumo").innerHTML = `Em ${a}, as receitas recorrentes (TV, matchday e comercial) somaram <b>${fmtMi(recorrente)}</b> — ${pct((recorrente / rec) * 100)} do total.
      ${at ? `A venda de atletas trouxe <b>${fmtMi(at)}</b>${atl != null ? `, ou <b>${fmtMi(atl)}</b> depois de pagar ${fmtMi(at - atl)} em comissões` : ""}.` : ""}
      ${bruto(a, "receita_estadio") ? `O estádio (camarotes, publicidade, aluguel para shows) gerou outros ${fmtMi(val(a, "receita_estadio"))}.` : ""}
      ${bruto(a, "receita_social") ? `O clube social (mensalidades, taxas, esportes) gerou ${fmtMi(val(a, "receita_social"))}.` : ""}
      Os balanços não separam bilheteria bruta e líquida nem cada patrocinador individualmente.${modoTxt()}`;

    const grupos = [
      ["Direitos de TV e premiações", (y) => (bruto(y, "tv_premiacoes") == null ? null : val(y, "tv_premiacoes") + (val(y, "premiacoes") || 0))],
      ["Matchday (bilheteria + sócio)", (y) => (bruto(y, "receita_matchday") == null ? null : val(y, "receita_matchday"))],
      ["Comercial (patrocínio + licenciamento)", (y) => (bruto(y, "receita_comercial") == null ? null : val(y, "receita_comercial"))],
      ["Venda de atletas", (y) => (bruto(y, "negociacao_atletas") == null ? null : val(y, "negociacao_atletas"))],
    ];
    const anos = anosFin().filter((y) => y <= ano).slice(-12);
    $("#g-fontes").innerHTML = grupos.map((g, i) => `<div class="mult"><h4>${g[0]}</h4><div class="area-grafico" id="mult-${i}"></div></div>`).join("");
    grupos.forEach(([nome, f], i) => {
      const pts = anos.filter((y) => f(y) != null).map((y) => ({ rotulo: String(y), v: mi(f(y)), ano: y }));
      graficoBarras($(`#mult-${i}`), pts, { altura: 170, rotuloTip: (p) => `<b>${p.rotulo}</b>${esc(nome)}: ${reais(p.v)}${val(p.ano, "receita_total") ? `<br>${pct((p.v * 1000 / val(p.ano, "receita_total")) * 100)} da receita` : ""}` });
    });

    const fontes = ["tv_premiacoes", "premiacoes", "negociacao_atletas", "patrocinio", "bilheteria", "socio_torcedor", "licenciamento", "receita_social", "receita_estadio"];
    $("#mix-ano").textContent = `${a} · ${unidade()} e % da receita total`;
    graficoHorizontal($("#g-mix"), fontes.filter((k) => bruto(a, k) != null && bruto(a, k) > 0)
      .map((k) => ({ rotulo: FIN.indicadores[k].replace(/ \(.*\)/, ""), v: val(a, k) })).sort((x, y) => y.v - x.v), { total: rec, largRotulo: 290 });
  }

  /* ---------- 5. comparador e tabela ---------- */
  const COMPARAR = [
    ["receita_total", "Receita total", false], ["despesas_totais", "Despesas totais", true], ["resultado", "Superávit / déficit", false],
    ["tv_premiacoes", "Direitos de TV", false], ["negociacao_atletas", "Venda de atletas", false], ["receita_matchday", "Matchday (bilheteria + sócio)", false],
    ["receita_comercial", "Comercial (patrocínio + licenciamento)", false], ["desp_futebol", "Gasto com futebol", true], ["folha_futebol", "Folha do futebol", true],
    ["custo_futebol_pct", "Custo do futebol ÷ receita", true], ["despesas_financeiras", "Despesas financeiras (juros)", true],
    ["divida_bruta", "Dívida bruta", true], ["divida_liquida", "Dívida líquida", true], ["divida_bancaria", "Dívida bancária", true],
    ["tributos_parcelados", "Tributos parcelados", true], ["passivo_a_descoberto", "Patrimônio líquido", false],
  ];
  function renderComparador() {
    const anos = anosFin().filter((a) => bruto(a, "receita_total") != null);
    const [sa, sb] = [$("#f-comp-a"), $("#f-comp-b")];
    if (!sa.options.length) {
      const opts = anos.slice().reverse().map((a) => `<option>${a}</option>`).join("");
      sa.innerHTML = opts; sb.innerHTML = opts;
      sb.value = anos[anos.length - 1]; sa.value = anos.includes(2021) ? 2021 : anos[Math.max(0, anos.length - 5)];
    }
    const desenhar = () => {
      const A = +sa.value, B = +sb.value;
      const linhas = COMPARAR.map(([k, nome, menorMelhor]) => {
        const ehPct = k === "custo_futebol_pct";
        let a = val(A, k), b = val(B, k);
        if (!ehPct && (k.startsWith("desp") || k === "despesas_financeiras")) { a = abs(a); b = abs(b); }
        const f = (v) => (v == null ? "—" : ehPct ? pct(v) : fmtMi(v));
        let varTxt = "—", cls = "";
        if (a != null && b != null) {
          const d = b - a;
          varTxt = ehPct ? `${d >= 0 ? "+" : ""}${nf1.format(d)} p.p.` : `${d >= 0 ? "+" : "−"}${fmtMi(Math.abs(d))}${a !== 0 ? ` (${d >= 0 ? "+" : ""}${nf0.format((d / Math.abs(a)) * 100)}%)` : ""}`;
          if (d !== 0) cls = (d > 0) !== menorMelhor ? "pos" : "neg";
        }
        return `<tr><td>${esc(nome)}</td><td class="num">${f(a)}</td><td class="num">${f(b)}</td><td class="num ${cls}">${varTxt}</td></tr>`;
      }).join("");
      $("#t-comp").innerHTML = `<thead><tr><th>Indicador ${MODO === "ipca" ? `(R$ de ${IPCA?.referencia ?? ""})` : "(R$ nominais)"}</th><th class="num">${A}</th><th class="num">${B}</th><th class="num">Variação de ${A} para ${B}</th></tr></thead><tbody>${linhas}</tbody>`;
    };
    sa.onchange = desenhar; sb.onchange = desenhar; desenhar();

    const cols = anosFin().reverse();
    let html = `<thead><tr><th>Indicador — ${unidade()}</th>${cols.map((a) => `<th class="num">${a}</th>`).join("")}</tr></thead><tbody>`;
    for (const k of Object.keys(FIN.indicadores)) {
      if (!cols.some((a) => bruto(a, k) != null)) continue;
      html += `<tr><td>${esc(FIN.indicadores[k])}</td>`;
      for (const a of cols) {
        const v = val(a, k);
        if (v == null) { html += `<td class="num vazio">—</td>`; continue; }
        const txt = k === "custo_futebol_pct" ? pct(v) : `R$ ${nf1.format(mi(v))}`;
        const u = fonte(a, k);
        html += `<td class="num${v < 0 ? " neg" : ""}">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener" title="Fonte: balanço ${FIN.anos[a].fontes[k].balanco}">${txt}</a>` : txt}</td>`;
      }
      html += "</tr>";
    }
    $("#t-fin").innerHTML = html + "</tbody>";
  }

  /* ---------- metodologia ---------- */
  function renderMetodologia() {
    const comp = (FIN.componentes_divida || []).map((k) => FIN.indicadores[k]).join("; ");
    const art = (t, h) => `<article><h3>${t}</h3>${h}</article>`;
    $("#metodo").innerHTML = [
      art("De onde vêm os números", `<p>Um robô (GitHub Actions, a cada 3 horas) lê a página de Transparência do clube, baixa os PDFs dos balanços anuais e localiza a Demonstração do Resultado, o Balanço Patrimonial e as notas explicativas. Os valores são lidos pelos nomes das linhas (“Total das receitas operacionais”, “Instituições financeiras”…). Cada número da tabela completa tem link para o PDF de origem.</p>
        <p>Para cada ano vale o balanço daquele ano; o balanço seguinte (coluna “ano anterior”, às vezes reapresentada) só preenche lacunas. Balanços antigos têm formatos diferentes e alguns campos ficam vazios (—).</p>`),
      art("Dívida bruta e líquida", `<p><b>Dívida bruta</b> = ${esc(comp)}.</p><p><b>Dívida líquida</b> = dívida bruta − caixa e equivalentes − aplicações financeiras.</p>
        <p>Só calculamos quando todas as parcelas foram lidas (a partir de 2019). Não incluímos receitas a apropriar nem adiantamentos de contratos (são obrigações de entregar contratos futuros, não empréstimos) e não descontamos contas a receber (a maior parte são contratos futuros com contrapartida no passivo). A definição do clube na imprensa pode ser diferente.</p>`),
      art("Custo do futebol e folha", `<p><b>Custo do futebol ÷ receita</b> = despesas do “Futebol profissional e de base” na DRE (salários, imagem, amortização de atletas, jogos, CT, Cotia…) ÷ receita operacional total.</p>
        <p><b>Folha do futebol</b> = salários + encargos + benefícios + prêmios + direito de imagem do bloco do futebol. Não inclui a amortização de contratos de atletas.</p>`),
      art("Correção pela inflação (IPCA)", `<p>Com o botão “Corrigidos pelo IPCA”, todo valor é levado para reais de ${esc(IPCA?.referencia ?? "—")}, usando o IPCA mensal do IBGE (Banco Central, série 433).</p>
        <p>Receitas e despesas (que acontecem ao longo do ano) usam o índice médio do ano; saldos do balanço (dívidas, caixa, posição em 31/12) usam o índice de dezembro.</p>
        <p class="formula">valor corrigido = valor × (índice de ${esc(IPCA?.referencia ?? "hoje")} ÷ índice da época)</p>`),
      art("Projeção por regressão", `<p>Ajustamos por mínimos quadrados uma reta (<b>linear</b>: a dívida muda R$ fixos por ano) ou uma reta sobre o logaritmo (<b>exponencial</b>: muda um % fixo por ano) aos anos escolhidos, e estendemos para o futuro.</p>
        <p>A faixa sombreada é o intervalo de predição de 95%: <span class="formula">ŷ ± t · s · √(1 + 1/n + (x − x̄)² / Σ(x − x̄)²)</span>, com t de Student para n − 2 graus de liberdade. O R² mostra quanto do histórico a linha explica.</p>
        <p>É uma extrapolação: não considera vendas de atletas futuras, renegociações, o FIDC nem decisões da diretoria.</p>`),
      art("Limitações", `<p>Leitura automática de PDF pode errar quando o clube muda o layout; anos recentes foram conferidos manualmente contra os PDFs. A seção do FIDC é um resumo manual do report oficial de set/2025. Os balanços são anuais: o ano corrente só aparece quando o clube publica o balanço (por volta de abril do ano seguinte).</p>`),
    ].join("");
  }

  /* ---------- o que falta ---------- */
  function renderFaltando(docs, jogos) {
    const anos = anosFin();
    const comBruta = anos.filter((a) => bruto(a, "divida_bruta") != null);
    const comCred = Object.keys(FIN.notas || {}).filter((a) => FIN.notas[a].credores);
    const comBancos = Object.keys(FIN.notas || {}).filter((a) => (FIN.notas[a].bancos || []).length >= 3);
    const semReceita = anos.filter((a) => bruto(a, "receita_total") == null);
    const nBalancetes = (docs.documentos || []).filter((d) => /balancete|trimest/i.test(`${d.titulo} ${d.url}`)).length;
    const futuros = (jogos.jogos || []).filter((j) => j.status === "agendado").length;
    const st = (ok) => (ok ? "🟡 Parcial" : "🔴 Não disponível");
    const itens = [
      [st(false), "Balancetes trimestrais", nBalancetes
        ? `Há ${nBalancetes} documento(s) de balancete na Transparência, mas o robô ainda não extrai números deles — use a Biblioteca de documentos.`
        : "O clube não publica balancetes trimestrais na página de Transparência; só o balanço anual. Por isso os números têm defasagem de até 16 meses. Se passarem a ser publicados, o robô avisa em “Novidades”."],
      [st(false), "Nota fiscal por nota fiscal e fornecedores comuns", "Balanços de clubes não listam pagamentos individuais nem fornecedores como limpeza, segurança ou logística. Só aparecem os grandes centros de custo e os credores relevantes citados nas notas."],
      [st(false), "Bilheteria bruta x líquida", "A DRE traz só a “Arrecadação de jogos” (bruta). Os custos de cada jogo ficam misturados em “Despesas com jogos” do futebol, então não dá para calcular a bilheteria líquida de forma confiável."],
      [st(false), "Patrocinadores individualmente (máster, material esportivo, mangas…)", "O balanço soma tudo em “Publicidade e patrocínio”. Os valores de cada contrato não são publicados."],
      [st(false), "Cotas de TV por competição", "Brasileirão, Copa do Brasil e Libertadores/Sul-Americana vêm somados em “Direitos de transmissão de TV/Premiações”. Em alguns anos as premiações aparecem separadas — nesses casos mostramos."],
      [st(false), "Mecanismo de solidariedade da FIFA", "Aparece como linha pequena de despesa e, na receita, misturado à negociação de atletas; não é publicado de forma separada e consistente."],
      [st(false), "CT da Barra Funda e CFA de Cotia separados", "Os custos desses centros estão dentro de “Futebol profissional e de base”. O balanço só separa Estádio, Clube Social e Administração."],
      [st(false), "Taxa paga para antecipar receitas", "Não existe linha própria: o custo fica dentro das despesas financeiras e do resultado das cotas do FIDC. Mostramos esses dois valores como aproximação."],
      [st(false), "Penalidades do FIDC em caso de descumprimento", "Estão no regulamento do fundo, que não está publicado na Transparência. O report de set/2025 só informa o desenquadramento e o waiver."],
      [st(false), "EBITDA", "O clube não divulga EBITDA de forma padronizada e a depreciação vem espalhada por vários blocos; preferimos não calcular um número que pode não bater com o do clube."],
      [st(comBruta.length > 0), "Dívida bruta e líquida antes de 2019", `Os balanços anteriores não detalham, com os mesmos nomes, as dívidas com clubes, empresários e acordos. Calculamos a dívida total só para ${comBruta.length ? `${comBruta[0]}–${comBruta[comBruta.length - 1]}` : "nenhum ano"}; a dívida bancária e os tributos parcelados têm histórico mais longo.`],
      [st(comCred.length > 0), "Ranking de credores", `Lido das notas explicativas apenas para ${comCred.length ? comCred.join(", ") : "nenhum ano"}. Em PDFs mais antigos as tabelas têm outro formato. Linhas agrupadas pelo clube (“Outras entidades”, “Diversos”) não entram.`],
      [st(comBancos.length > 0), "Empréstimos banco a banco", `Tabela por banco e vencimento lida para ${comBancos.length ? comBancos.join(", ") : "nenhum ano"}.`],
      [st(false), "Jogos futuros", futuros ? `Há ${futuros} jogo(s) marcado(s) na base.` : "Nenhum jogo futuro divulgado no momento; aparecem assim que a tabela for publicada."],
    ];
    if (semReceita.length) itens.push([st(true), "Anos com campos não lidos", `Em ${semReceita.join(", ")} a receita total não foi reconhecida no PDF (layout antigo). Campos vazios aparecem como “—” na tabela completa.`]);
    $("#lista-faltando").innerHTML = itens.map(([s, t, d]) => `<article><h3>${s} · ${esc(t)}</h3><p>${esc(d)}</p></article>`).join("");
  }

  /* ================================================================ jogos */
  const placarTexto = (j) => (j.gols_spfc == null ? "" : j.mandante ? `${j.gols_spfc} × ${j.gols_adversario}` : `${j.gols_adversario} × ${j.gols_spfc}`);
  const confronto = (j) => (j.mandante ? `São Paulo × ${esc(j.adversario)}` : `${esc(j.adversario)} × São Paulo`);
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
    const comResultado = temporadas.find((t) => todos.some((j) => ano(j) === t && j.status === "encerrado"));
    if (temporadas.length) $("#f-temporada").value = comResultado || temporadas[0];
    const atualizar = () => {
      const t = $("#f-temporada").value, c = $("#f-competicao").value;
      const sel = todos.filter((j) => (!t || ano(j) === t) && (!c || j.competicao === c));
      const enc = sel.filter((j) => j.status === "encerrado" && j.resultado);
      const n = (l) => enc.filter((j) => j.resultado[0] === l).length;
      const v = n("V"), e = n("E"), d = n("D");
      const gp = enc.reduce((s, j) => s + (j.gols_spfc || 0), 0), gc = enc.reduce((s, j) => s + (j.gols_adversario || 0), 0);
      const aprov = enc.length ? ((v * 3 + e) / (enc.length * 3)) * 100 : null;
      $("#cards-jogos").innerHTML = [["Jogos disputados", enc.length], ["Vitórias / empates / derrotas", `${v} / ${e} / ${d}`],
        ["Aproveitamento", aprov == null ? "—" : pct(aprov)], ["Gols pró / contra", `${gp} / ${gc}`]]
        .map(([r, x]) => `<div class="card"><div class="rotulo">${r}</div><div class="valor">${x}</div></div>`).join("");
      const agora = Date.now();
      const prox = todos.filter((j) => j.status === "agendado" && new Date(j.data) >= agora - 3 * 3600e3 && (!c || j.competicao === c))
        .sort((a, b) => a.data.localeCompare(b.data)).slice(0, 6);
      $("#proximos").innerHTML = prox.length ? prox.map(itemJogo).join("") : '<li class="vazio-msg">Nenhum jogo marcado no momento.</li>';
      const ult = [...enc].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 6);
      $("#ultimos").innerHTML = ult.length ? ult.map(itemJogo).join("") : '<li class="vazio-msg">Sem jogos nesta seleção.</li>';
      $("#t-jogos").innerHTML = `<thead><tr><th>Data</th><th>Competição</th><th>Jogo</th><th class="num">Placar</th><th>Resultado</th><th>Estádio</th></tr></thead><tbody>${
        [...sel].sort((a, b) => b.data.localeCompare(a.data)).map((j) => `<tr><td>${j.data ? dataBR.format(new Date(j.data)) : ""}</td><td>${esc(j.competicao)}</td><td>${confronto(j)}</td><td class="num">${placarTexto(j) || esc(j.status)}</td><td>${esc(j.resultado || "")}</td><td>${esc(j.estadio || "")}</td></tr>`).join("")}</tbody>`;
    };
    $("#f-temporada").onchange = atualizar; $("#f-competicao").onchange = atualizar; atualizar();
  }

  /* ================================================================ documentos e novidades */
  const TIPOS_DOC = [
    ["Balanços", (d) => /balan[cç]os? financeiros/i.test(d.secao)],
    ["Balancetes", (d) => /balancete|trimest/i.test(`${d.titulo} ${d.url}`)],
    ["Orçamentos", (d) => /or[cç]ament|previs[aã]o or/i.test(`${d.titulo} ${d.url}`)],
    ["Pareceres", (d) => /parecer/i.test(`${d.titulo} ${d.url} ${d.secao}`)],
    ["FIDC", (d) => /fidc/i.test(`${d.titulo} ${d.url} ${d.secao}`)],
    ["Todos os financeiros", (d) => d.financeiro],
    ["Todos", () => true],
  ];
  function renderDocumentos(dados) {
    const docs = dados.documentos || [];
    let tipo = 0;
    const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    $("#chips-docs").innerHTML = TIPOS_DOC.map(([n, f], i) => `<button type="button" data-i="${i}" aria-pressed="${i === 0}">${n} (${docs.filter(f).length})</button>`).join("");
    const atualizar = () => {
      const q = norm($("#f-busca").value.trim());
      const sel = docs.filter(TIPOS_DOC[tipo][1]).filter((d) => !q || norm(`${d.titulo} ${d.rotulo} ${d.secao} ${d.ano_referencia || ""}`).includes(q))
        .sort((a, b) => (b.ano_referencia || 0) - (a.ano_referencia || 0) || (b.enviado_em || "").localeCompare(a.enviado_em || ""));
      $("#docs-contagem").textContent = `${sel.length} de ${docs.length} documentos`;
      $("#t-docs").innerHTML = `<thead><tr><th>Documento</th><th>Seção</th><th>Publicado (mês)</th><th>Visto pelo robô</th></tr></thead><tbody>${
        sel.slice(0, 400).map((d) => `<tr><td class="titulo"><a href="${esc(d.url)}" target="_blank" rel="noopener">⬇ ${esc(d.titulo)}</a>${d.rotulo ? ` <span class="nota">(${esc(d.rotulo)})</span>` : ""}</td><td>${esc(d.secao)}</td><td>${esc(d.enviado_em || "")}</td><td>${d.primeiro_visto ? dataBR.format(new Date(d.primeiro_visto)) : ""}</td></tr>`).join("")}</tbody>`;
    };
    $("#chips-docs").onclick = (ev) => {
      const b = ev.target.closest("button"); if (!b) return;
      tipo = +b.dataset.i;
      $("#chips-docs").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      atualizar();
    };
    $("#f-busca").oninput = atualizar;
    atualizar();
  }
  const TAGS = { documento_financeiro: "financeiro", documento: "documento", financeiro: "balanço", jogo: "jogo", sistema: "robô" };
  function renderNovidades(lista) {
    $("#feed").innerHTML = lista.length ? lista.slice(0, 40).map((n) =>
      `<li><time datetime="${esc(n.quando)}">${dataBR.format(new Date(n.quando))}</time><span class="tag">${esc(TAGS[n.tipo] || n.tipo)}</span><span>${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.texto)}</a>` : esc(n.texto)}</span></li>`).join("")
      : '<li class="vazio-msg">Nenhuma novidade registrada ainda.</li>';
  }

  /* ================================================================ início */
  Promise.all([
    carregar("status", {}), carregar("financeiro", { anos: {}, indicadores: {}, notas: {} }), carregar("jogos", { jogos: [] }),
    carregar("novidades", []), carregar("documentos", { documentos: [] }), carregar("fidc", null), carregar("ipca", null),
  ]).then(([status, fin, jogos, novidades, docs, fidc, ipca]) => {
    FIN = fin; FIDC = fidc; IPCA = ipca;
    if (!IPCA) { MODO = "nominal"; $("#b-ipca").disabled = true; $("#b-ipca").title = "IPCA ainda não disponível"; }
    ligarGlossario();
    const anos = anosFin().filter((a) => bruto(a, "receita_total") != null);
    const ultimo = anos[anos.length - 1];
    const quando = status.ultima_novidade || status.ultima_execucao;
    $("#atualizacao").textContent = quando ? `Dados atualizados em ${dataHoraBR.format(new Date(quando))}` : "Aguardando a primeira execução do robô";

    const sel = $("#f-ano");
    sel.innerHTML = anos.slice().reverse().map((a) => `<option>${a}</option>`).join("");

    const tudo = () => {
      const a = +sel.value;
      $("#b-nominal").setAttribute("aria-pressed", MODO === "nominal");
      $("#b-ipca").setAttribute("aria-pressed", MODO === "ipca");
      $("#aviso-fonte").innerHTML = `<div><b>Origem dos dados:</b> Portal da Transparência do SPFC — demonstrações financeiras auditadas, notas explicativas e report do FIDC.
        <b>Último balanço:</b> ${ultimo ?? "—"} (exercício encerrado em 31/12/${ultimo ?? ""}). Os balanços são anuais e saem por volta de abril do ano seguinte, por isso há defasagem.
        <b>Valores:</b> ${MODO === "ipca" ? `corrigidos pelo IPCA para reais de ${esc(IPCA.referencia)}` : "nominais (em reais da época de cada balanço)"}.
        Um robô verifica o site do clube a cada 3 horas.</div>`;
      renderVisao(a); renderGraficosVisao(a); renderDividas(a); renderFidc(a); renderProjecao(a);
      renderGastos(a); renderReceitas(a); renderComparador(); renderMetodologia();
    };
    sel.onchange = tudo;
    ["#f-proj-serie", "#f-proj-modelo", "#f-proj-janela", "#f-proj-h"].forEach((s) => { $(s).onchange = () => renderProjecao(+sel.value); });
    $("#b-nominal").onclick = () => { MODO = "nominal"; localStorage.setItem("spfc-modo", MODO); tudo(); };
    $("#b-ipca").onclick = () => { if (IPCA) { MODO = "ipca"; localStorage.setItem("spfc-modo", MODO); tudo(); } };
    if (ultimo) tudo();
    renderJogos(jogos);
    renderDocumentos(docs);
    renderNovidades(novidades);
    renderFaltando(docs, jogos);
  });
})();
