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
    cdi: ["CDI", "Taxa de juros que os bancos cobram entre si, muito próxima da Selic. A maior parte dos empréstimos a clubes é “CDI + uma taxa extra” (spread): quando o CDI sobe, a parcela sobe junto."],
    selic: ["Selic", "A taxa básica de juros do país, definida pelo Banco Central (Copom). Puxa o CDI e, com ele, o custo dos empréstimos do clube."],
    juro_real: ["Juro real", "Juro descontada a inflação. Se o clube paga 22% ao ano e a inflação foi 4%, o juro real é de cerca de 17% — o quanto a dívida encarece de verdade."],
    taxa_media: ["Taxa média dos empréstimos", "Média ponderada das taxas dos contratos com bancos, informada pelo próprio clube na nota de empréstimos do balanço."],
    custo_efetivo: ["Custo efetivo estimado", "Toda a despesa financeira do ano dividida pela média da dívida que paga juros (bancos + impostos parcelados). É uma aproximação: a despesa financeira também inclui multas, deságios de antecipação e atualizações."],
    divida_receita: ["Dívida ÷ receita", "Quantas vezes a dívida bruta cabe na receita de um ano. É o equivalente, para um clube, à “dívida em % do PIB” de um país: 1× = a dívida é igual a um ano inteiro de receita."],
    competencia: ["Regime de competência", "A contabilidade registra receitas e despesas quando acontecem (contrato assinado, juro que venceu), não quando o dinheiro entra ou sai. Por isso juro “contabilizado” pode não ter sido pago no ano."],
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
  // Mouse (passar por cima) e toque (tocar na barra/ponto) abrem a mesma caixinha de valores
  function aoApontar(no, fn) {
    no.addEventListener("mousemove", fn);
    no.addEventListener("click", (ev) => { ev.stopPropagation(); fn(ev); });
  }
  document.addEventListener("click", (ev) => { if (!ev.target.closest?.(".alvo, .termo")) esconderTip(); });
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
  // Largura real do contêiner: o SVG é desenhado 1:1 em pixels, então a letra não encolhe no celular
  const larguraDe = (alvo, padrao) => Math.max(260, Math.round(alvo.clientWidth || padrao));
  const vazio = (alvo, msg = "Sem dados para este período.") => { alvo.innerHTML = `<p class="vazio-msg">${msg}</p>`; };
  const num = (v) => nf1.format(v).replace(/,0$/, "");
  // Rótulo de eixo/valor: dinheiro sempre com R$
  const rot = (v, tipo) => (tipo === "%" ? `${num(v)}%` : tipo === "x" ? `${num(v)}×` : `${v < 0 ? "−" : ""}R$ ${num(Math.abs(v))}`);
  const fmtTipo = (v, tipo) => (tipo === "%" ? pct(v) : tipo === "x" ? `${nf2.format(v)}×` : reais(v));

  /* Barras verticais; aceita negativos (cor por sinal). tipo: "R$" (em R$ mi) ou "%" */
  function graficoBarras(alvo, pontos, { corPos = "var(--serie)", corNeg = "var(--serie)", rotuloTip, altura = 240, tipo = "R$" }) {
    alvo.innerHTML = "";
    if (!pontos.length) return vazio(alvo);
    const W = larguraDe(alvo, 560), H = altura, m = { t: 18, r: 8, b: 24, l: 64 };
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
    const passoRot = Math.ceil(pontos.length / Math.max(3, Math.floor((W - m.l) / 42)));
    pontos.forEach((p, i) => {
      const x = m.l + i * banda + (banda - larg) / 2;
      const barra = el("path", { class: "barra", d: barraPath(x, y(0), y(p.v), larg), fill: p.v < 0 ? corNeg : corPos }, svg);
      if ((i % passoRot === 0 && pontos.length - 1 - i >= passoRot * 0.75) || i === pontos.length - 1) el("text", { x: x + larg / 2, y: H - 6, "text-anchor": "middle" }, svg).textContent = p.rotulo;
      const hit = el("rect", { class: "alvo", x: m.l + i * banda, y: m.t, width: banda, height: H - m.t - m.b }, svg);
      aoApontar(hit, (ev) => { alvo.classList.add("hover"); barra.classList.add("ativa"); mostrarTip(ev, rotuloTip(p)); });
      hit.addEventListener("mouseleave", () => { alvo.classList.remove("hover"); barra.classList.remove("ativa"); esconderTip(); });
    });
    const u = pontos[pontos.length - 1];
    const xu = m.l + (pontos.length - 1) * banda + banda / 2;
    // Rótulo do último ano acima da barra mais alta entre as duas últimas, para não sobrepor
    const nViz = Math.min(pontos.length, 1 + Math.ceil((rot(u.v, tipo).length * 7) / banda));
    const vizinhos = pontos.slice(-nViz).map((p) => p.v);
    const yRot = u.v >= 0 ? y(Math.max(...vizinhos, u.v)) - 5 : y(Math.min(...vizinhos, u.v)) + 13;
    el("text", { class: "rotulo-valor", x: xu + larg / 2, y: yRot, "text-anchor": "end" }, svg).textContent = rot(u.v, tipo);
  }

  /* Barras horizontais (ranking / composição); valores em R$ mil */
  function graficoHorizontal(alvo, itens, { total, rotuloTip, largRotulo = 210 } = {}) {
    alvo.innerHTML = "";
    if (!itens.length) return vazio(alvo);
    const W = larguraDe(alvo, 680), empilhado = W < 560;
    // Tela estreita: o nome vai numa linha acima da barra
    const linha = empilhado ? 44 : 28, m = empilhado ? { l: 0, r: 150 } : { l: largRotulo, r: 150 }, H = itens.length * linha + 6;
    const desl = empilhado ? 18 : 0, maxChars = empilhado ? Math.floor(W / 6.6) : 38;
    const max = Math.max(...itens.map((i) => i.v));
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, alvo);
    itens.forEach((it, i) => {
      const yy = i * linha + 6 + desl, w = Math.max(2, (it.v / max) * (W - m.l - m.r));
      const nome = it.rotulo.length > maxChars ? it.rotulo.slice(0, maxChars - 1) + "…" : it.rotulo;
      if (empilhado) el("text", { x: 0, y: yy - 3 }, svg).textContent = nome;
      else el("text", { x: m.l - 10, y: yy + 14, "text-anchor": "end" }, svg).textContent = nome;
      const r = Math.min(4, w / 2);
      const barra = el("path", { class: "barra", fill: it.cor || "var(--serie)",
        d: `M${m.l},${yy + 3}H${m.l + w - r}Q${m.l + w},${yy + 3} ${m.l + w},${yy + 3 + r}V${yy + 17 - r}Q${m.l + w},${yy + 17} ${m.l + w - r},${yy + 17}H${m.l}Z` }, svg);
      const p = total ? ` · ${nf1.format((it.v / total) * 100)}%` : "";
      el("text", { class: "rotulo-valor", x: m.l + w + 6, y: yy + 14 }, svg).textContent = `${fmtMi(it.v)}${p}`;
      const hit = el("rect", { class: "alvo", x: 0, y: yy - desl, width: W, height: linha }, svg);
      const html = rotuloTip ? rotuloTip(it) : `<b>${esc(it.rotulo)}</b>${fmtMi(it.v)}${p ? `<br>${p.slice(3)} do total` : ""}`;
      aoApontar(hit, (ev) => { alvo.classList.add("hover"); barra.classList.add("ativa"); mostrarTip(ev, html); });
      hit.addEventListener("mouseleave", () => { alvo.classList.remove("hover"); barra.classList.remove("ativa"); esconderTip(); });
    });
  }

  /* Linhas (várias séries, um eixo, em R$ mi) com crosshair. Série pode ter tracejado e faixa (banda). */
  function graficoLinhas(alvo, rotulos, series, { legendaEl, banda, tipo = "R$", altura = 270 } = {}) {
    alvo.innerHTML = "";
    const todos = series.flatMap((s) => s.v.filter((v) => v != null)).concat(banda ? banda.flatMap((b) => (b ? [b[0], b[1]] : [])) : []);
    if (!todos.length) return vazio(alvo, "Ainda não há anos suficientes com todas as parcelas lidas.");
    const W = larguraDe(alvo, 600), H = altura, m = { t: 16, r: 92, b: 24, l: 68 };
    const e = escalaBonita(Math.min(0, ...todos), Math.max(0, ...todos));
    const n = rotulos.length;
    const x = (i) => m.l + (n === 1 ? (W - m.l - m.r) / 2 : i * (W - m.l - m.r) / (n - 1));
    const y = (v) => m.t + (e.max - v) / (e.max - e.min) * (H - m.t - m.b);
    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, role: "img" }, alvo);
    const g = el("g", { class: "grade" }, svg);
    for (let v = e.min; v <= e.max + 1e-9; v += e.passo) {
      el("line", { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v) }, g);
      el("text", { x: m.l - 6, y: y(v) + 4, "text-anchor": "end" }, svg).textContent = rot(v, tipo);
    }
    const passoRot = Math.ceil(n / Math.max(3, Math.floor((W - m.l - m.r) / 40)));
    rotulos.forEach((r, i) => { if ((i % passoRot === 0 && n - 1 - i >= passoRot * 0.75) || i === n - 1) el("text", { x: x(i), y: H - 6, "text-anchor": "middle" }, svg).textContent = r; });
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
      if (iu != null && !s.semRotulo) el("text", { class: "rotulo-valor", x: x(iu) + 8, y: y(s.v[iu]) + 4 }, svg).textContent = rot(s.v[iu], tipo);
      pontosHover.push(el("circle", { r: 6, fill: s.cor, stroke: "var(--superficie)", "stroke-width": 2, opacity: 0 }, svg));
    });
    const area = el("rect", { class: "alvo", x: m.l - 10, y: m.t, width: W - m.l - m.r + 20, height: H - m.t - m.b }, svg);
    aoApontar(area, (ev) => {
      const bb = svg.getBoundingClientRect();
      const px = (ev.clientX - bb.left) * (W / bb.width);
      const i = Math.max(0, Math.min(n - 1, Math.round((px - m.l) / ((W - m.l - m.r) / Math.max(1, n - 1)))));
      cruz.setAttribute("x1", x(i)); cruz.setAttribute("x2", x(i)); cruz.setAttribute("opacity", 1);
      series.forEach((s, k) => {
        const v = s.v[i];
        pontosHover[k].setAttribute("opacity", v == null ? 0 : 1);
        if (v != null) { pontosHover[k].setAttribute("cx", x(i)); pontosHover[k].setAttribute("cy", y(v)); }
      });
      const linhas = series.filter((s) => s.v[i] != null).map((s) => `<div><i class="chave" style="background:${s.cor}"></i> ${esc(s.nome)}: ${fmtTipo(s.v[i], tipo)}</div>`);
      if (banda && banda[i]) linhas.push(`<div>Faixa de 95%: ${reais(banda[i][0])} a ${reais(banda[i][1])}</div>`);
      mostrarTip(ev, `<b>${rotulos[i]}</b>${linhas.join("") || "—"}`);
    });
    area.addEventListener("mouseleave", () => { cruz.setAttribute("opacity", 0); pontosHover.forEach((p) => p.setAttribute("opacity", 0)); esconderTip(); });
    if (legendaEl) legendaEl.innerHTML = series.map((s) => `<i class="chave" style="background:${s.cor}"></i>${esc(s.nome)}`).join(" ");
  }

  /* ================================================================ dados financeiros */
  let PERIODO = +(localStorage.getItem("spfc-periodo") || 10) || 10;   // anos mostrados nos gráficos históricos
  let JOGOS = [], STATUS = {}, DOCS = { documentos: [] }, JOGOS_INFO = {};
  let FIN = { anos: {}, indicadores: {}, notas: {} };
  let FIDC = null;
  const anosFin = () => Object.keys(FIN.anos).map(Number).sort((a, b) => a - b);
  const bruto = (ano, k) => FIN.anos[ano]?.valores?.[k];
  const val = (ano, k) => { const v = bruto(ano, k); return v == null ? undefined : v * fator(ano, k); };
  const abs = (v) => (v == null ? undefined : Math.abs(v));
  const ultimoCom = (k, ate = Infinity) => [...anosFin()].reverse().find((a) => a <= ate && bruto(a, k) != null);
  const serie = (k, { n = PERIODO, ate = Infinity, transf = mi } = {}) => anosFin().filter((a) => a <= ate && bruto(a, k) != null).slice(-n).map((a) => ({ rotulo: String(a), v: transf(val(a, k)), ano: a }));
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
    const anos = anosFin().filter((a) => a <= ate && (bruto(a, "divida_bruta") != null || bruto(a, "divida_bancaria") != null)).slice(-PERIODO);
    const s = (k) => anos.map((a) => (bruto(a, k) == null ? null : mi(val(a, k))));
    graficoLinhas($("#g-divida"), anos.map(String), [
      { nome: "Dívida bruta", cor: "var(--s1)", v: s("divida_bruta") },
      { nome: "Dívida líquida", cor: "var(--s2)", v: s("divida_liquida") },
      { nome: "Dívida bancária", cor: "var(--s3)", v: s("divida_bancaria") },
    ], { legendaEl: $("#leg-divida") });
    graficoBarras($("#g-custo-fut"), serie("custo_futebol_pct", { ate, transf: (v) => v }), {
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
      tabelaBancos = `<h4>Com quais bancos</h4><table><tbody>${Object.entries(porBanco).sort((a, b) => b[1] - a[1]).map(([n, v]) => `<tr><td>${esc(n)}</td><td class="num">${fmtMi(v)}</td></tr>`).join("")}</tbody></table>
        <h4>Quando vence (ano do último vencimento de cada contrato)</h4><table><tbody>${Object.entries(porAno).sort().map(([a, v]) => `<tr><td>${a}</td><td class="num">${fmtMi(v)}</td></tr>`).join("")}</tbody></table>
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
      ${Object.keys(nat).length && np.ano === aD ? `<h4>Perda possível por natureza</h4><table><tbody>${Object.entries(nat).map(([k, v]) => `<tr><td>${NOMES[k] || k}</td><td class="num">${fmtMi(v.valor * fs)}</td></tr>`).join("")}</tbody></table>
        ${nat.solidaria ? `<p class="nota">O maior valor é a ação que tenta cobrar dos 19 clubes fundadores as dívidas do extinto Clube dos Treze; se o clube perder, o valor seria rateado entre eles.</p>` : ""}` : ""}
      <p class="nota">Os nomes dos acordos (ex-jogadores, treinadores, escritórios) estão no ranking de credores, em “Para onde vai o dinheiro”. ${np ? `Fonte: nota de contingências — ${linkPdf(np.fonte)}.` : ""}</p>`;

    // Fiscal
    const parc = val(aD, "tributos_parcelados");
    $("#b-fiscal").innerHTML = `<h3>Parcelamentos fiscais</h3>
      <p>Impostos atrasados com a União e o município, renegociados para pagamento em parcelas mensais: ${termo("profut", "Profut")} (2015), transações do ${termo("perse", "Perse")} (2021–2022, com descontos de juros e multas) e parcelamentos mais antigos. É uma dívida longa e de custo baixo, mas atrasar parcelas pode cancelar os benefícios.</p>
      <div class="grande">${fmtMi(parc)}</div>
      <div class="linhas"><span>Impostos correntes a pagar (do próprio ano)</span><span>${fmtMi(val(aD, "obrig_tributarias"))}</span></div>
      <div id="g-fiscal" class="area-grafico"></div>`;
    graficoBarras($("#g-fiscal"), serie("tributos_parcelados", { ate: aD }), { altura: 170, rotuloTip: (p) => `<b>${p.rotulo}</b>Tributos parcelados: ${reais(p.v)}` });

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
        ${MODO === "nominal" ? " Em valores nominais, parte do crescimento é só inflação — ligue o IPCA para ver a tendência real." : " Em valores corrigidos pelo IPCA, a projeção mostra o crescimento real, acima da inflação."}</p>
      <h4>O que a projeção não vê</h4>
      <ul><li>Vendas grandes de atletas (uma venda de R$ 100 mi muda a trajetória de um ano para o outro).</li>
        <li>Renegociações, perdão de multas e juros (como Profut e Perse) e o cronograma do ${termo("fidc", "FIDC")}.</li>
        <li>Mudança na ${termo("selic", "Selic")}/${termo("cdi", "CDI")}, que encarece ou barateia a dívida bancária.</li>
        <li>Decisões da diretoria, mudança de gestão, SAF ou venda de ativos.</li>
        <li>Processos hoje classificados como ${termo("perda_possivel", "perda possível")} que podem virar dívida.</li></ul>
      <p class="nota">“Receita (tendência)” usa uma reta ajustada à receita dos mesmos anos; serve só para dar a ordem de grandeza da dívida ÷ receita.</p>`;
    // Receita projetada pela própria tendência linear, para estimar dívida ÷ receita no futuro
    const anosRec = xs.filter((a) => bruto(a, "receita_total") != null);
    const rr = anosRec.length >= 3 ? regressao(anosRec, anosRec.map((a) => mi(val(a, "receita_total")))) : null;
    $("#t-proj").innerHTML = `<thead><tr><th>Ano</th><th class="num">Projeção</th><th class="num">Mínimo (95%)</th><th class="num">Máximo (95%)</th><th class="num">Variação no ano</th>${rr ? `<th class="num">Receita (tendência)</th><th class="num">Dívida ÷ receita</th>` : ""}</tr></thead><tbody>${
      futuros.map((a) => {
        const [p, l, u] = r.prever(a).map(conv), ant = a === ultimo + 1 ? ys[ys.length - 1] : conv(r.prever(a - 1)[0]);
        const rec = rr ? rr.prever(a)[0] : null;
        return `<tr><td>${a}</td><td class="num">${reais(p)}</td><td class="num">${reais(Math.max(0, Math.min(l, u)))}</td><td class="num">${reais(Math.max(l, u))}</td><td class="num">${sinal(p - ant)}${reais(Math.abs(p - ant))}</td>${rr ? `<td class="num">${rec > 0 ? reais(rec) : "—"}</td><td class="num">${rec > 0 && k === "divida_bruta" ? `${nf2.format(p / rec)}×` : rec > 0 ? `${nf2.format(p / rec)}×` : "—"}</td>` : ""}</tr>`;
      }).join("")}</tbody>`;
    $("#proj-params").innerHTML = [
      cardD("Último valor oficial", reaisCurto(ys[ys.length - 1]), `31/12/${ultimo}`),
      cardD(`Projeção para ${fim}`, reaisCurto(pf), `faixa de 95%: ${reaisCurto(Math.max(0, lo))} a ${reaisCurto(hi)}`),
      cardD("Ritmo usado", exp ? `${sinal(r.b)}${nf1.format(Math.abs((Math.exp(r.b) - 1) * 100))}% ao ano` : `${sinal(r.b)}${reaisCurto(Math.abs(r.b))} por ano`, exp ? "crescimento percentual constante" : `${reaisCurto(Math.abs(r.b) / 365)} por dia`),
      cardD("Anos usados no ajuste", String(r.n), `${xs[0]} a ${ultimo}`),
      cardD(termo("r2", "R²"), nf2.format(r.r2), qualidade.split(" — ")[0]),
      cardD("Desvio dos pontos em relação à linha", exp ? `±${nf1.format((Math.exp(r.s) - 1) * 100)}%` : `±${reaisCurto(r.s)}`, "erro padrão da regressão"),
    ].join("");
  }

  /* ================================================================ detalhamento: agora, evolução, juros, vencimentos, "o que dava" */
  const reaisInt = (vMi) => `R$ ${nf0.format(Math.round(vMi * 1e6))}`;
  // Valor curto com a unidade certa: bi, mi, mil ou reais
  function reaisCurto(vMi) {
    if (vMi == null || Number.isNaN(vMi)) return "—";
    const a = Math.abs(vMi), s = vMi < 0 ? "−" : "";
    if (a >= 1000) return `${s}R$ ${nf2.format(a / 1000)} bi`;
    if (a >= 1) return `${s}R$ ${nf1.format(a)} mi`;
    if (a * 1000 >= 1) return `${s}R$ ${nf1.format(a * 1000)} mil`;
    return `${s}R$ ${nf2.format(a * 1e6)}`;
  }
  const porExtenso = (vMi) => (Math.abs(vMi) >= 1000
    ? `≈ ${nf2.format(vMi / 1000)} ${Math.abs(vMi) >= 2000 ? "bilhões" : "bilhão"} de reais`
    : `≈ ${nf0.format(vMi)} milhões de reais`);
  const miV = (a, k) => (bruto(a, k) == null ? null : mi(val(a, k)));
  const absMi = (a, k) => (bruto(a, k) == null ? null : Math.abs(mi(val(a, k))));
  const jogosNoAno = (ano, soCasa = false) => JOGOS.filter((j) => j.status === "encerrado" && (j.data || "").startsWith(String(ano)) && (!soCasa || j.mandante));
  const cardD = (rotulo, valor, sub = "", cls = "") => `<div class="card ${cls}"><div class="rotulo">${rotulo}</div><div class="valor">${valor}</div>${sub ? `<div class="delta">${sub}</div>` : ""}</div>`;
  const sinal = (v) => (v > 0 ? "+" : v < 0 ? "−" : "");
  const vezes = (v) => (v == null || !Number.isFinite(v) ? "—" : `${v >= 10 ? nf0.format(v) : nf1.format(v)}`);
  const anoVenc = (txt) => { const m = String(txt || "").match(/(\d{2,4})\s*$/); if (!m) return null; const n = +m[1]; return n < 100 ? 2000 + n : n; };
  const cdiAno = (a) => IPCA?.cdi_ano?.[a];
  const ipcaAno = (a) => IPCA?.inflacao_ano?.[a];
  const taxaDecl = (a) => FIN.notas?.[a]?.taxa_media_aa;
  // Custo efetivo estimado: despesas financeiras ÷ dívida que paga juros (bancos + impostos parcelados), média do início e do fim do ano.
  // É aproximado: as despesas financeiras também incluem multas, deságios e atualização de outras dívidas.
  const onerosa = (a) => (miV(a, "divida_bancaria") == null || miV(a, "tributos_parcelados") == null ? null : miV(a, "divida_bancaria") + miV(a, "tributos_parcelados"));
  const custoEfetivo = (a) => {
    const j = absMi(a, "despesas_financeiras"), d1 = onerosa(a), d0 = onerosa(a - 1);
    if (!j || !d1) return null;
    const media = d0 ? (d0 + d1) / 2 : d1;
    return (j / media) * 100;
  };

  /* Tabela ordenável: colunas [{t, v(linha)->número|null, f(número)->texto, cls}] */
  function tabelaOrdenavel(tabela, colunas, linhas, { ordem = 0, desc = true, linhaExtra } = {}) {
    let col = +(tabela.dataset.col ?? ordem), dsc = tabela.dataset.desc ? tabela.dataset.desc === "1" : desc;
    const desenhar = () => {
      const ord = [...linhas].sort((a, b) => {
        const x = colunas[col].v(a), y = colunas[col].v(b);
        if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
        const r = typeof x === "string" ? x.localeCompare(y, "pt-BR") : x - y;
        return dsc ? -r : r;
      });
      tabela.innerHTML = `<thead><tr>${colunas.map((c, i) => `<th class="ordenavel ${c.cls || ""}" data-i="${i}" aria-sort="${i === col ? (dsc ? "descending" : "ascending") : "none"}">${c.t}${i === col ? (dsc ? " ▾" : " ▴") : ""}</th>`).join("")}</tr></thead><tbody>${
        ord.map((l, n) => `<tr data-n="${n}">${colunas.map((c) => { const v = c.v(l); return `<td class="${c.cls || ""}${typeof v === "number" && v < 0 && c.negVermelho ? " neg" : ""}">${v == null ? "—" : c.f ? c.f(v, l, n) : esc(v)}</td>`; }).join("")}</tr>`).join("")}</tbody>`;
      tabela.querySelectorAll("th.ordenavel").forEach((th) => th.onclick = () => {
        const i = +th.dataset.i; dsc = i === col ? !dsc : true; col = i;
        tabela.dataset.col = col; tabela.dataset.desc = dsc ? "1" : "0"; desenhar();
      });
      if (linhaExtra) tabela.querySelectorAll("tbody tr").forEach((tr) => tr.onclick = () => linhaExtra(tr, ord[+tr.dataset.n]));
    };
    desenhar();
  }
  function baixarCSV(nome, cabecalho, linhas) {
    const celula = (v) => (v == null ? "" : typeof v === "number" ? String(Math.round(v * 100) / 100).replace(".", ",") : `"${String(v).replace(/"/g, '""')}"`);
    const txt = "﻿" + [cabecalho, ...linhas].map((l) => l.map(celula).join(";")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" }));
    a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- contador "agora" (visão geral) ---------- */
  let relogio = null;
  function renderAgora(ate) {
    const alvo = $("#agora");
    clearInterval(relogio);
    const comDivida = anosFin().filter((a) => bruto(a, "divida_bruta") != null);
    const aD = ultimoCom("divida_bruta", ate);
    if (aD == null) { alvo.innerHTML = ""; return; }
    const D = miV(aD, "divida_bruta");
    const base = [aD - 3, aD - 2, aD - 1].find((a) => bruto(a, "divida_bruta") != null);
    const ritmo = base != null ? (D - miV(base, "divida_bruta")) / (aD - base) : 0;
    const ehAtual = aD === comDivida[comDivida.length - 1] && ate >= aD;
    const inicio = Date.UTC(aD + 1, 0, 1, 3);           // 1º de janeiro, 0h em Brasília
    const anoMs = 365.25 * 86400e3;
    const est = () => (ehAtual ? D + (ritmo * Math.max(0, Date.now() - inicio)) / anoMs : D);
    const juros = absMi(aD, "despesas_financeiras"), rec = miV(aD, "receita_total");
    const nJ = jogosNoAno(aD).length;
    const liq = miV(aD, "divida_liquida");
    alvo.innerHTML = `
      <p class="agora-rotulo">${ehAtual ? "A dívida bruta do São Paulo está, agora, em aproximadamente" : `A ${termo("divida_bruta", "dívida bruta")} em 31/12/${aD} era de`}</p>
      <div class="agora-valor" id="agora-valor"></div>
      <p class="agora-extenso" id="agora-extenso"></p>
      <p class="nota agora-nota">${ehAtual
        ? `<b>Estimativa que corre em tempo real</b>: parte do último número oficial (${reais(D)} em 31/12/${aD}) e avança no ritmo médio ${base != null ? `de ${base} a ${aD} (${sinal(ritmo)}${reais(Math.abs(ritmo))} por ano, ${reaisCurto(Math.abs(ritmo) / 365)} por dia)` : "—"}. O clube só publica o balanço uma vez por ano, por volta de abril — o número oficial seguinte pode ser bem diferente.`
        : "Você escolheu um ano passado: aqui aparece o número oficial daquele balanço, sem estimativa."}${modoTxt()}</p>
      <div class="cards cards-6">
        ${cardD(`Juros e encargos financeiros · ${aD}`, reaisCurto(juros), rec && juros ? `${pct((juros / rec) * 100)} de toda a receita do ano` : "")}
        ${cardD("Juros por dia", reaisCurto(juros / 365), juros ? `${reaisCurto(juros / 365 / 24)} por hora` : "")}
        ${cardD("Juros por segundo", reaisCurto(juros / (365 * 86400)), "média do ano, 24 horas por dia")}
        ${cardD("Juros por jogo disputado", nJ && juros ? reaisCurto(juros / nJ) : "—", nJ ? `${nJ} jogos em ${aD} (oficiais e amistosos)` : "sem jogos na base para este ano")}
        ${cardD("Dívida ÷ receita", rec ? `${nf2.format(D / rec)}×` : "—", rec ? `a dívida equivale a ${nf1.format((D / rec) * 12)} meses de toda a receita` : "")}
        ${cardD("Dívida líquida", reaisCurto(liq), `descontados caixa e aplicações (${reaisCurto(D - (liq ?? D))})`)}
      </div>`;
    const tique = () => {
      const v = est();
      $("#agora-valor").textContent = reaisInt(v);
      $("#agora-extenso").textContent = porExtenso(v) + (ehAtual ? ` · ${sinal(ritmo)}${reaisCurto(Math.abs(ritmo) / 365)} por dia` : "");
    };
    tique();
    if (ehAtual && ritmo) relogio = setInterval(tique, 1000);
  }

  /* ---------- abas internas da seção de dívidas ---------- */
  let ANO_SEL = null;
  const RENDER_ABA = { resumo: () => {}, evolucao: (a) => renderEvolucao(a), juros: (a) => renderJuros(a), vencimentos: (a) => renderVencimentos(a), dava: (a) => renderDava(a) };
  const abaAtual = () => $("#abas-dividas [aria-pressed=true]")?.dataset.aba || "resumo";
  function ligarAbasDividas() {
    $("#abas-dividas").onclick = (ev) => {
      const b = ev.target.closest("button[data-aba]"); if (!b) return;
      $("#abas-dividas").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      document.querySelectorAll("[data-painel]").forEach((p) => { p.hidden = p.dataset.painel !== b.dataset.aba; });
      history.replaceState(null, "", `#dividas-${b.dataset.aba}`);
      if (ANO_SEL != null) RENDER_ABA[b.dataset.aba](ANO_SEL);
    };
    const m = location.hash.match(/^#dividas-(\w+)/);
    if (m && RENDER_ABA[m[1]]) $(`#abas-dividas [data-aba=${m[1]}]`)?.click();
  }

  /* ---------- evolução + ano a ano ---------- */
  function renderEvolucao(ate) {
    const anosD = anosFin().filter((a) => a <= ate && bruto(a, "divida_bruta") != null);
    if (!anosD.length) { $("#evo-cards").innerHTML = '<p class="vazio-msg">Sem dívida bruta calculada até este ano.</p>'; return; }
    const u = anosD[anosD.length - 1], p = anosD[0];
    const D = miV(u, "divida_bruta"), Da = miV(u - 1, "divida_bruta"), Dp = miV(p, "divida_bruta");
    const maior = anosD.reduce((m, a) => (miV(a, "divida_bruta") > miV(m, "divida_bruta") ? a : m), p);
    const razao = (a) => (bruto(a, "divida_bruta") != null && bruto(a, "receita_total") ? miV(a, "divida_bruta") / miV(a, "receita_total") : null);
    const L = miV(u, "divida_liquida"), La = miV(u - 1, "divida_liquida");
    $("#evo-cards").innerHTML = [
      cardD(`Mudou em 12 meses`, Da != null ? `${sinal(D - Da)}${reaisCurto(Math.abs(D - Da))}` : "—", Da != null ? `de ${reais(Da)} (31/12/${u - 1}) para ${reais(D)} (31/12/${u}) · ${sinal(D - Da)}${nf1.format(Math.abs((D / Da - 1) * 100))}%` : ""),
      cardD(`Em ${u - p} anos`, `${nf1.format(D / Dp)}×`, `era ${reais(Dp)} em 31/12/${p}`),
      cardD("Maior nível da série", reaisCurto(miV(maior, "divida_bruta")), `em 31/12/${maior}`),
      cardD(termo("divida_liquida", "Dívida líquida"), reaisCurto(L), La != null ? `${sinal(L - La)}${reaisCurto(Math.abs(L - La))} em 12 meses` : ""),
      cardD(termo("divida_receita", "Dívida ÷ receita"), razao(u) ? `${nf2.format(razao(u))}×` : "—", razao(u - 1) ? `era ${nf2.format(razao(u - 1))}× em ${u - 1}` : ""),
      cardD("Dívida de curto prazo com bancos", reaisCurto(miV(u, "divida_bancaria_cp")), miV(u, "divida_bancaria") ? `${pct((miV(u, "divida_bancaria_cp") / miV(u, "divida_bancaria")) * 100)} da dívida bancária vence em 12 meses` : ""),
    ].join("");
    $("#u-evo").textContent = `vezes a receita do ano · ${MODO === "ipca" ? "razão não muda com o IPCA" : "dívida em 31/12 ÷ receita do ano"}`;
    const per = anosD.slice(-PERIODO);
    graficoBarras($("#g-div-receita"), per.filter((a) => razao(a) != null).map((a) => ({ rotulo: String(a), v: razao(a), ano: a })), {
      tipo: "x", altura: 220, rotuloTip: (pt) => `<b>${pt.rotulo}</b>Dívida bruta: ${reais(miV(pt.ano, "divida_bruta"))}<br>Receita: ${reais(miV(pt.ano, "receita_total"))}<br>= ${nf2.format(pt.v)}× (${nf1.format(pt.v * 12)} meses de receita)` });
    $("#u-evo-var").textContent = unidade();
    graficoBarras($("#g-div-variacao"), per.filter((a) => bruto(a - 1, "divida_bruta") != null).map((a) => ({ rotulo: String(a), v: miV(a, "divida_bruta") - miV(a - 1, "divida_bruta"), ano: a })), {
      corPos: "var(--neg)", corNeg: "var(--pos)", altura: 220,
      rotuloTip: (pt) => `<b>${pt.rotulo}</b>A dívida bruta ${pt.v >= 0 ? "aumentou" : "diminuiu"} ${reais(Math.abs(pt.v))}<br>31/12/${pt.ano - 1}: ${reais(miV(pt.ano - 1, "divida_bruta"))}<br>31/12/${pt.ano}: ${reais(miV(pt.ano, "divida_bruta"))}` });

    // Por que a dívida mudou: parcela a parcela
    const comp = (FIN.componentes_divida || []).filter((k) => bruto(u, k) != null)
      .map((k) => ({ k, nome: FIN.indicadores[k], a: miV(u - 1, k), b: miV(u, k) })).map((x) => ({ ...x, d: x.a == null ? null : x.b - x.a }))
      .sort((x, y) => Math.abs(y.d ?? 0) - Math.abs(x.d ?? 0));
    const res = miV(u, "resultado"), jur = absMi(u, "despesas_financeiras"), atl = miV(u, "negociacao_atletas");
    const cx = miV(u, "caixa"), cxa = miV(u - 1, "caixa");
    const subiu = comp.filter((x) => x.d > 0).slice(0, 3), caiu = comp.filter((x) => x.d < 0).slice(0, 2);
    $("#evo-porque").innerHTML = `<h3>Por que a dívida mudou em ${u}</h3>
      <div class="linhas">
        <span>Variação da dívida bruta no ano</span><span class="${D - Da > 0 ? "neg" : "pos"}">${Da != null ? `${sinal(D - Da)}${reais(Math.abs(D - Da))}` : "—"}</span>
        <span>${termo("superavit", "Resultado do ano")} (superávit + / déficit −)</span><span class="${res >= 0 ? "pos" : "neg"}">${res == null ? "—" : `${sinal(res)}${reais(Math.abs(res))}`}</span>
        <span>Juros e encargos financeiros (${termo("competencia", "por competência")})</span><span>${reaisCurto(jur)}</span>
        <span>Venda de atletas no ano</span><span>${reaisCurto(atl)}</span>
        <span>Caixa e aplicações no fim do ano</span><span>${cx != null ? reais(cx + (miV(u, "tvm") || 0)) : "—"}${cxa != null ? ` (era ${reais(cxa + (miV(u - 1, "tvm") || 0))})` : ""}</span>
      </div>
      <p>${subiu.length ? `O que mais <b>aumentou</b>: ${subiu.map((x) => `${esc(x.nome.toLowerCase())} (+${reais(x.d)})`).join("; ")}.` : ""}
        ${caiu.length ? ` O que mais <b>diminuiu</b>: ${caiu.map((x) => `${esc(x.nome.toLowerCase())} (−${reais(Math.abs(x.d))})`).join("; ")}.` : ""}</p>
      <p class="nota">Um superávit no ano não garante dívida menor: a DRE é feita por competência. Vendas de atletas parceladas entram como receita antes de o dinheiro chegar;
        compras de atletas viram ativo (e dívida com outros clubes) e só passam para a despesa aos poucos, pela ${termo("amortizacao", "amortização")};
        e parte dos juros não é paga, é somada à dívida (rolagem).</p>
      <h4>Parcela por parcela (31/12/${u - 1} → 31/12/${u})</h4>
      <div class="rolagem"><table id="t-evo-comp"></table></div>`;
    tabelaOrdenavel($("#t-evo-comp"), [
      { t: "Parcela da dívida", v: (x) => x.nome },
      { t: `31/12/${u - 1}`, v: (x) => x.a, f: reais, cls: "num" },
      { t: `31/12/${u}`, v: (x) => x.b, f: reais, cls: "num" },
      { t: "Variação", v: (x) => x.d, f: (v) => `${sinal(v)}${reais(Math.abs(v))}`, cls: "num" },
      { t: "Variação %", v: (x) => (x.a ? (x.d / Math.abs(x.a)) * 100 : null), f: (v) => `${sinal(v)}${nf1.format(Math.abs(v))}%`, cls: "num" },
      { t: "% da dívida", v: (x) => (D ? (x.b / D) * 100 : null), f: pct, cls: "num" },
    ], comp, { ordem: 2 });
    renderAnoAAno(ate);
  }

  const COLS_ANO = [
    ["Ano", (a) => a, (v) => String(v)],
    ["Receita total", (a) => miV(a, "receita_total"), reais],
    ["Despesas totais", (a) => absMi(a, "despesas_totais"), reais],
    ["Superávit / déficit", (a) => miV(a, "resultado"), (v) => `${sinal(v)}${reais(Math.abs(v))}`],
    ["Dívida bruta", (a) => miV(a, "divida_bruta"), reais],
    ["Dívida líquida", (a) => miV(a, "divida_liquida"), reais],
    ["Dívida ÷ receita", (a) => (miV(a, "divida_bruta") != null && miV(a, "receita_total") ? miV(a, "divida_bruta") / miV(a, "receita_total") : null), (v) => `${nf2.format(v)}×`],
    ["Dívida bancária", (a) => miV(a, "divida_bancaria"), reais],
    ["…vence em 12 meses", (a) => miV(a, "divida_bancaria_cp"), reais],
    ["Tributos parcelados", (a) => miV(a, "tributos_parcelados"), reais],
    ["Juros e encargos", (a) => absMi(a, "despesas_financeiras"), reais],
    ["Juros ÷ receita", (a) => (absMi(a, "despesas_financeiras") && miV(a, "receita_total") ? (absMi(a, "despesas_financeiras") / miV(a, "receita_total")) * 100 : null), pct],
    ["Taxa média declarada", (a) => taxaDecl(a), (v) => `${nf1.format(v)}% a.a.`],
    ["Custo efetivo estimado", (a) => custoEfetivo(a), (v) => `${nf1.format(v)}% a.a.`],
    ["CDI no ano", (a) => cdiAno(a), (v) => `${nf2.format(v)}%`],
    ["IPCA no ano", (a) => ipcaAno(a), (v) => `${nf2.format(v)}%`],
    ["Folha do futebol", (a) => absMi(a, "folha_futebol"), reais],
    ["Futebol ÷ receita", (a) => val(a, "custo_futebol_pct"), pct],
    ["Venda de atletas", (a) => miV(a, "negociacao_atletas"), reais],
    ["Caixa + aplicações", (a) => (miV(a, "caixa") == null ? null : miV(a, "caixa") + (miV(a, "tvm") || 0)), reais],
    ["Jogos no ano", (a) => jogosNoAno(a).length || null, (v) => String(v)],
  ];
  function renderAnoAAno(ate) {
    const anos = anosFin().filter((a) => a <= ate && bruto(a, "receita_total") != null);
    $("#u-anoano").textContent = `${unidade()} · clique no título da coluna para ordenar`;
    tabelaOrdenavel($("#t-anoano"), COLS_ANO.map(([t, v, f], i) => ({ t, v, f, cls: i ? "num" : "" })), anos, { ordem: 0 });
    $("#b-csv-anoano").onclick = () => baixarCSV(`spfc-ano-a-ano${MODO === "ipca" ? "-ipca" : ""}.csv`,
      COLS_ANO.map(([t], i) => (i === 0 || /÷|taxa|custo efetivo|cdi|ipca|jogos/i.test(t) ? t : `${t} (R$ mi${MODO === "ipca" ? ` de ${IPCA.referencia}` : ""})`)),
      anos.map((a) => COLS_ANO.map(([, v]) => v(a))));
  }

  /* ---------- juros ---------- */
  function renderJuros(ate) {
    const anos = anosFin().filter((a) => a <= ate && bruto(a, "despesas_financeiras") != null);
    if (!anos.length) { $("#juros-cards").innerHTML = '<p class="vazio-msg">Sem despesas financeiras lidas até este ano.</p>'; return; }
    const u = anos[anos.length - 1], J = absMi(u, "despesas_financeiras"), Ja = absMi(u - 1, "despesas_financeiras");
    const rec = miV(u, "receita_total"), nJ = jogosNoAno(u).length, banc = miV(u, "divida_bancaria");
    const tx = taxaDecl(u), ce = custoEfetivo(u), cdi = cdiAno(u), inf = ipcaAno(u);
    const real = tx != null && inf != null ? ((1 + tx / 100) / (1 + inf / 100) - 1) * 100 : null;
    $("#juros-cards").innerHTML = [
      cardD(`Juros e encargos · ${u}`, reaisCurto(J), Ja ? `${sinal(J - Ja)}${nf1.format(Math.abs((J / Ja - 1) * 100))}% sobre ${u - 1}` : ""),
      cardD("Por dia", reaisCurto(J / 365), `${reaisCurto(J / 365 / 24)} por hora · ${reaisCurto(J / (365 * 86400))} por segundo`),
      cardD("Por jogo disputado", nJ ? reaisCurto(J / nJ) : "—", nJ ? `${nJ} jogos em ${u}` : "sem jogos na base para este ano"),
      cardD("Juros ÷ receita", rec ? pct((J / rec) * 100) : "—", rec ? `de cada R$ 100 que entraram, R$ ${nf1.format((J / rec) * 100)} foram para juros e encargos` : ""),
      cardD(termo("taxa_media", "Taxa média declarada"), tx != null ? `${nf1.format(tx)}% a.a.` : "—", tx != null && cdi != null ? `${nf1.format(tx - cdi)} p.p. acima do ${termo("cdi", "CDI")} de ${u} (${nf2.format(cdi)}%)` : "nota de empréstimos do balanço"),
      cardD(termo("juro_real", "Juro real"), real != null ? `${nf1.format(real)}% a.a.` : "—", real != null ? `taxa média descontado o IPCA de ${u} (${nf2.format(inf)}%)` : ""),
      cardD(termo("custo_efetivo", "Custo efetivo estimado"), ce != null ? `${nf1.format(ce)}% a.a.` : "—", "despesas financeiras ÷ dívida com bancos e impostos parcelados"),
      cardD(`${termo("selic", "Selic")} hoje`, IPCA?.selic_meta != null ? `${nf2.format(IPCA.selic_meta)}% a.a.` : "—", IPCA?.selic_meta != null && banc ? `cada 1 ponto a mais de juros custaria ≈ ${reaisCurto(banc * 0.01)} por ano` : ""),
    ].join("");
    const per = anos.slice(-PERIODO);
    $("#u-juros").textContent = unidade();
    graficoBarras($("#g-juros-ano"), per.map((a) => ({ rotulo: String(a), v: absMi(a, "despesas_financeiras"), ano: a })), {
      corPos: "var(--neg)", altura: 220,
      rotuloTip: (pt) => `<b>${pt.rotulo}</b>Juros e encargos: ${reais(pt.v)}<br>${reaisCurto(pt.v / 365)} por dia${jogosNoAno(pt.ano).length ? `<br>${reaisCurto(pt.v / jogosNoAno(pt.ano).length)} por jogo` : ""}` });
    graficoBarras($("#g-juros-receita"), per.filter((a) => miV(a, "receita_total")).map((a) => ({ rotulo: String(a), v: (absMi(a, "despesas_financeiras") / miV(a, "receita_total")) * 100, ano: a })), {
      tipo: "%", altura: 220, corPos: "var(--neg)",
      rotuloTip: (pt) => `<b>${pt.rotulo}</b>${pct(pt.v)} da receita foi para juros e encargos<br>${reais(absMi(pt.ano, "despesas_financeiras"))} de ${reais(miV(pt.ano, "receita_total"))}` });
    const anosT = per.filter((a) => taxaDecl(a) != null || custoEfetivo(a) != null || cdiAno(a) != null);
    graficoLinhas($("#g-taxas"), anosT.map(String), [
      { nome: "Taxa média declarada pelo clube", cor: "var(--s1)", v: anosT.map((a) => taxaDecl(a) ?? null) },
      { nome: "Custo efetivo estimado", cor: "var(--s2)", v: anosT.map((a) => custoEfetivo(a) ?? null), tracejado: true, semRotulo: true },
      { nome: "CDI do ano", cor: "var(--s3)", v: anosT.map((a) => cdiAno(a) ?? null) },
      { nome: "IPCA do ano", cor: "var(--texto-2)", v: anosT.map((a) => ipcaAno(a) ?? null), semRotulo: true },
    ], { tipo: "%", legendaEl: $("#leg-taxas") });
    $("#juros-como-ler").innerHTML = `<h3>Como ler</h3>
      <p><b>Juros e encargos financeiros</b> é a linha de despesas financeiras da DRE: juros de empréstimos, encargos de impostos parcelados, multas, deságio de antecipações e atualização de dívidas.
        É contabilizada por ${termo("competencia", "competência")}: parte não sai do caixa no ano e é somada à dívida.</p>
      <p><b>Taxa média declarada</b> é a que o clube informa na nota de empréstimos (média ponderada dos contratos com bancos).
        <b>Custo efetivo estimado</b> divide toda a despesa financeira pela média da dívida que paga juros (bancos + impostos parcelados). É uma aproximação: a despesa financeira também traz multas, deságios de antecipação e atualização de outras dívidas, por isso pode ficar acima ou abaixo da taxa contratual.</p>
      <p>O <b>${termo("cdi", "CDI")}</b> é a taxa que os bancos cobram entre si; a maioria dos empréstimos de clubes é “CDI + spread”.
        Quando a ${termo("selic", "Selic")} sobe, o custo sobe junto. ${banc ? `Com ${reais(banc)} em dívida bancária, cada 1 ponto percentual a mais custa cerca de <b>${reaisCurto(banc * 0.01)} por ano</b> (se toda ela fosse pós-fixada).` : ""}</p>
      ${real != null ? `<p><b>Juro real</b> em ${u}: com taxa média de ${nf1.format(tx)}% e inflação de ${nf2.format(inf)}%, o clube pagou cerca de <b>${nf1.format(real)}% ao ano acima da inflação</b>.</p>` : ""}
      <p class="nota">CDI e IPCA: Banco Central (séries 4391 e 433). ${IPCA?.cdi_meses_no_ano_parcial && Object.keys(IPCA.cdi_meses_no_ano_parcial).length ? `Ano em andamento (${Object.keys(IPCA.cdi_meses_no_ano_parcial).join(", ")}): CDI acumulado até agora.` : ""}</p>`;
  }

  /* ---------- vencimentos e bancos ---------- */
  function renderVencimentos(ate) {
    const nb = notasDe(ate, "bancos");
    if (!nb || nb.dado.length < 2) { $("#venc-cards").innerHTML = '<p class="vazio-msg">Nenhuma tabela de empréstimos lida até este ano.</p>'; ["#g-venc-ano", "#g-venc-bancos", "#t-contratos"].forEach((s) => { $(s).innerHTML = ""; }); return; }
    const aB = nb.ano, fs = fatorSaldo(aB);
    const nome = (b) => b.replace(/\s+S[./]?A\.?$/i, "").replace(/\s+S\/A$/i, "").trim();
    const contratos = nb.dado.map((b) => ({ banco: nome(b.banco), venc: b.vencimento, fim: anoVenc(b.vencimento), cp: mi((b.curto_prazo || 0) * fs), lp: mi((b.longo_prazo || 0) * fs), total: mi((b.total || 0) * fs) }));
    const total = contratos.reduce((s, c) => s + c.total, 0), cp = contratos.reduce((s, c) => s + c.cp, 0);
    // Cronograma estimado: curto prazo vence no ano seguinte; longo prazo dividido igualmente até o ano do último vencimento
    const crono = {};
    contratos.forEach((c) => {
      crono[aB + 1] = (crono[aB + 1] || 0) + c.cp;
      if (c.lp > 0) {
        const fim = Math.max(aB + 2, c.fim || aB + 2), n = fim - (aB + 2) + 1;
        for (let y = aB + 2; y <= fim; y++) crono[y] = (crono[y] || 0) + c.lp / n;
      }
    });
    const anosC = Object.keys(crono).map(Number).sort((a, b) => a - b);
    const pico = anosC.reduce((m, y) => (crono[y] > crono[m] ? y : m), anosC[0]);
    const porBanco = {};
    contratos.forEach((c) => { porBanco[c.banco] = (porBanco[c.banco] || 0) + c.total; });
    const bancos = Object.entries(porBanco).sort((a, b) => b[1] - a[1]);
    const ate3 = anosC.filter((y) => y <= aB + 3).reduce((s, y) => s + crono[y], 0);
    const tx = taxaDecl(aB);
    $("#venc-ano").textContent = `posição em 31/12/${aB} · ${unidade()}`;
    $("#venc-cards").innerHTML = [
      cardD(`Dívida com bancos · 31/12/${aB}`, reaisCurto(total), `${contratos.length} contratos com ${bancos.length} instituições`),
      cardD(`Vence em ${aB + 1}`, reaisCurto(cp), `${pct((cp / total) * 100)} do total — precisa ser pago ou renegociado em 12 meses`),
      cardD(`Vence até ${aB + 3}`, reaisCurto(ate3), `${pct((ate3 / total) * 100)} do total (estimativa)`),
      cardD("Ano com mais vencimentos", String(pico), `${reaisCurto(crono[pico])} (estimativa)`),
      cardD("Maior credor bancário", esc(bancos[0][0]), `${reaisCurto(bancos[0][1])} · ${pct((bancos[0][1] / total) * 100)} do total`),
      cardD(termo("taxa_media", "Taxa média"), tx != null ? `${nf1.format(tx)}% a.a.` : "—", tx != null ? `≈ ${reaisCurto((total * tx) / 100)} de juros por ano sobre o saldo` : ""),
    ].join("");
    graficoBarras($("#g-venc-ano"), anosC.map((y) => ({ rotulo: String(y), v: crono[y], ano: y })), {
      altura: 220, rotuloTip: (pt) => `<b>${pt.rotulo}</b>Vence (estimativa): ${reais(pt.v)}<br>${pct((pt.v / total) * 100)} da dívida bancária` });
    graficoHorizontal($("#g-venc-bancos"), bancos.map(([b, v]) => ({ rotulo: b, v: v * 1000 })), { total: total * 1000, largRotulo: 220 });
    tabelaOrdenavel($("#t-contratos"), [
      { t: "Banco", v: (c) => c.banco },
      { t: "Último vencimento", v: (c) => c.fim, f: (v, c) => esc(c.venc), cls: "" },
      { t: "Curto prazo", v: (c) => c.cp, f: reais, cls: "num" },
      { t: "Longo prazo", v: (c) => c.lp, f: reais, cls: "num" },
      { t: "Total", v: (c) => c.total, f: reais, cls: "num" },
      { t: "% do total", v: (c) => (c.total / total) * 100, f: pct, cls: "num" },
    ], contratos, { ordem: 4 });
    $("#venc-nota").innerHTML = `Fonte: nota de empréstimos e financiamentos (instituições financeiras) do balanço ${aB} — ${linkPdf(nb.fonte)}.
      O balanço informa, para cada contrato, quanto vence em até 12 meses (curto prazo) e depois (longo prazo), e a data do último vencimento.
      O <b>cronograma por ano é uma estimativa</b>: a parte de curto prazo foi colocada em ${aB + 1} e a de longo prazo dividida em parcelas iguais até o último vencimento.
      Renegociações e novos empréstimos depois de 31/12/${aB} não aparecem.`;
  }

  /* ---------- "o que dava pra fazer?" ---------- */
  function renderDava(ate) {
    const a = ultimoCom("despesas_financeiras", ate);
    if (a == null) { $("#dava").innerHTML = '<p class="vazio-msg">Sem dados.</p>'; return; }
    const J = absMi(a, "despesas_financeiras");
    const folhaMes = absMi(a, "folha_futebol") ? absMi(a, "folha_futebol") / 12 : null;
    const socio = miV(a, "socio_torcedor"), bil = miV(a, "bilheteria"), casa = jogosNoAno(a, true).length;
    const bilJogo = bil && casa ? bil / casa : null;
    const atl = miV(a, "negociacao_atletas"), est = absMi(a, "desp_estadio"), soc = absMi(a, "desp_social");
    const aD = ultimoCom("divida_bruta", ate), D = aD != null ? miV(aD, "divida_bruta") : null;
    const recorr = aD != null ? (miV(aD, "tv_premiacoes") || 0) + (miV(aD, "premiacoes") || 0) + (miV(aD, "receita_matchday") || 0) + (miV(aD, "receita_comercial") || 0) : null;
    const anosAt = anosFin().filter((y) => y <= ate && bruto(y, "negociacao_atletas") != null).slice(-5);
    const mediaAt = anosAt.length ? anosAt.reduce((s, y) => s + miV(y, "negociacao_atletas"), 0) / anosAt.length : null;
    const anosRes = anosFin().filter((y) => y <= ate && bruto(y, "resultado") != null).slice(-3);
    const mediaRes = anosRes.length ? anosRes.reduce((s, y) => s + miV(y, "resultado"), 0) / anosRes.length : null;
    const item = (n, unid, txt, conta) => (n == null || !Number.isFinite(n) ? "" : `<div class="dava-item"><div class="dava-n">${vezes(n)}</div><div class="dava-u">${unid}</div><p>${txt}</p><p class="nota">${conta}</p></div>`);
    $("#dava").innerHTML = `
      <p class="explica"><b>Comparação ilustrativa</b>, feita só com números do próprio balanço do clube: quanto representam os juros e a dívida em coisas que o torcedor reconhece. Não é um cálculo oficial — e juros são uma obrigação com quem emprestou; deixar de pagá-los teria outras consequências.</p>
      <div class="agora">
        <p class="agora-rotulo">Juros e encargos financeiros de ${a}</p>
        <div class="agora-valor">${reaisInt(J)}</div>
        <p class="agora-extenso">${porExtenso(J)}${modoTxt()} · com esse dinheiro, daria para pagar:</p>
      </div>
      <div class="dava-grade">
        ${item(folhaMes ? J / folhaMes : null, "meses da folha do futebol", `salários, encargos, imagem, prêmios e benefícios do elenco e da base`, `folha de ${a}: ${reais(absMi(a, "folha_futebol"))} ÷ 12 = ${reaisCurto(folhaMes)} por mês`)}
        ${item(socio ? J / socio : null, "anos de sócio-torcedor", "toda a arrecadação do programa de sócio-torcedor", `sócio-torcedor em ${a}: ${reais(socio)}`)}
        ${item(bilJogo ? J / bilJogo : null, "jogos de bilheteria no MorumBIS", "a renda média de um jogo como mandante", `bilheteria de ${a}: ${reais(bil)} ÷ ${casa} jogos em casa = ${reaisCurto(bilJogo)} por jogo`)}
        ${item(atl ? (J / atl) * 100 : null, "% da venda de atletas do ano", "quanto das vendas de jogadores os juros “comeram”", `venda de atletas em ${a}: ${reais(atl)}`)}
        ${item(est ? J / est : null, "anos de operação do estádio", "manutenção, segurança, limpeza e energia do MorumBIS", `despesa do estádio em ${a}: ${reais(est)}`)}
        ${item(soc ? J / soc : null, "anos do clube social", "clube social e esportes amadores", `despesa do social em ${a}: ${reais(soc)}`)}
      </div>
      ${D ? `<div class="agora"><p class="agora-rotulo">E a dívida bruta inteira (31/12/${aD})</p><div class="agora-valor">${reaisInt(D)}</div><p class="agora-extenso">${porExtenso(D)} · equivale a:</p></div>
      <div class="dava-grade">
        ${item(recorr ? D / recorr : null, "anos de receita recorrente", "TV e premiações + matchday + comercial, sem vender ninguém", `receita recorrente de ${aD}: ${reais(recorr)}`)}
        ${item(absMi(aD, "folha_futebol") ? D / absMi(aD, "folha_futebol") : null, "anos de folha do futebol", "pagando só a dívida, sem salários", `folha de ${aD}: ${reais(absMi(aD, "folha_futebol"))}`)}
        ${item(mediaAt ? D / mediaAt : null, "temporadas de venda de atletas", `no ritmo médio de ${anosAt[0]}–${anosAt[anosAt.length - 1]}`, `média de vendas: ${reaisCurto(mediaAt)} por ano`)}
        ${item(mediaRes > 0 ? D / mediaRes : null, "anos para quitar só com superávit", `se o clube repetisse o resultado médio de ${anosRes[0]}–${anosRes[anosRes.length - 1]} e usasse tudo para pagar a dívida`, `resultado médio: ${reaisCurto(mediaRes)} por ano`)}
      </div>
      ${mediaRes != null && mediaRes <= 0 ? `<p class="nota">Com o resultado médio de ${anosRes[0]}–${anosRes[anosRes.length - 1]} negativo (${reaisCurto(mediaRes)} por ano), não daria para quitar a dívida só com superávits.</p>` : ""}` : ""}
      <h3>Referências usadas</h3>
      <p class="nota">Todas as referências são linhas da DRE do próprio ano no balanço oficial do clube (veja a tabela completa em “Comparar anos”) e a contagem de jogos da base de jogos (ESPN). Em valores ${MODO === "ipca" ? `corrigidos pelo IPCA (R$ de ${esc(IPCA.referencia)})` : "nominais"}; as razões não mudam com a correção.</p>`;
  }

  /* ---------- tour de primeira visita ---------- */
  const PASSOS_TOUR = [
    ["Escolha o ano e o período", "No alto da Visão geral, “Ano do balanço” muda todas as seções. No topo, “Período” define quantos anos aparecem nos gráficos."],
    ["Valores corrigidos pela inflação", "O botão “Corrigidos pelo IPCA” leva todos os valores para reais de hoje — assim dá para comparar 2010 com 2025 de forma justa."],
    ["Toque nos gráficos e nos termos", "Passe o mouse ou toque numa barra ou ponto para ver o valor exato. Palavras sublinhadas têm explicação — é o Tradutor de Balanço."],
    ["Desça para os detalhes", "Em Dívidas há abas com evolução ano a ano, juros, vencimentos banco a banco e “O que dava pra fazer?”. No fim: o que falta, metodologia e os PDFs originais."],
  ];
  function abrirTour(i = 0) {
    let t = $("#tour");
    if (!t) { t = document.createElement("div"); t.id = "tour"; t.className = "tour"; t.setAttribute("role", "dialog"); t.setAttribute("aria-modal", "true"); document.body.appendChild(t); }
    const [h, p] = PASSOS_TOUR[i];
    t.innerHTML = `<div class="tour-caixa"><small>Como usar · ${i + 1} de ${PASSOS_TOUR.length}</small><h3>${h}</h3><p>${p}</p>
      <div class="tour-botoes"><button type="button" data-a="pular">Pular</button>${i ? '<button type="button" data-a="voltar">← Voltar</button>' : ""}<button type="button" data-a="prox" class="prim">${i === PASSOS_TOUR.length - 1 ? "Começar" : "Próximo →"}</button></div></div>`;
    t.hidden = false;
    t.querySelector("[data-a=prox]").focus();
    t.onclick = (ev) => {
      const a = ev.target.dataset?.a;
      if (a === "prox" && i < PASSOS_TOUR.length - 1) abrirTour(i + 1);
      else if (a === "voltar") abrirTour(i - 1);
      else if (a === "prox" || a === "pular" || ev.target === t) { t.hidden = true; localStorage.setItem("spfc-tour", "1"); }
    };
    t.onkeydown = (ev) => { if (ev.key === "Escape") { t.hidden = true; localStorage.setItem("spfc-tour", "1"); } };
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
      // Tabela completa, ordenável; clicar numa linha mostra o histórico do credor em todos os balanços lidos
      const anosNotas = Object.keys(FIN.notas || {}).map(Number).filter((y) => FIN.notas[y].credores && y <= ano).sort((x, y) => x - y);
      const historico = (nomeMin) => anosNotas.map((y) => {
        const v = FIN.notas[y].credores.filter((c) => c.nome.toLowerCase() === nomeMin).reduce((s, c) => s + c.valor * fatorSaldo(y), 0);
        return [y, v];
      });
      tabelaOrdenavel($("#t-credores"), [
        { t: "#", v: (x) => x.pos, f: (v) => `${v}º` },
        { t: "Credor", v: (x) => x.rotulo, cls: "quebra" },
        { t: "Tipo", v: (x) => [...x.cats].join(", "), cls: "quebra" },
        { t: `31/12/${nc.ano}`, v: (x) => mi(x.v), f: reais, cls: "num" },
        { t: `31/12/${nc.ano - 1}`, v: (x) => (x.ant ? mi(x.ant) : null), f: reais, cls: "num" },
        { t: "Variação", v: (x) => (x.ant ? mi(x.v - x.ant) : null), f: (v) => `${sinal(v)}${reais(Math.abs(v))}`, cls: "num" },
        { t: "% do total", v: (x) => (x.v / total) * 100, f: pct, cls: "num" },
        { t: "Balanços em que aparece", v: (x) => historico(x.rotulo.toLowerCase()).filter(([, v]) => v > 0).length, f: (v) => `${v} de ${anosNotas.length}` },
      ], lista.map((x, i) => ({ ...x, pos: i + 1 })), {
        ordem: 3,
        linhaExtra: (tr, x) => {
          const prox = tr.nextElementSibling;
          if (prox?.classList.contains("historico")) { prox.remove(); return; }
          const h = historico(x.rotulo.toLowerCase());
          const lin = document.createElement("tr"); lin.className = "historico";
          lin.innerHTML = `<td colspan="8"><b>${esc(x.rotulo)}</b> em cada balanço lido: ${h.map(([y, v]) => `${y}: ${v > 0 ? fmtMi(v) : "—"}`).join(" · ")}</td>`;
          tr.after(lin);
        },
      });
      $("#b-csv-credores").onclick = () => baixarCSV(`spfc-credores-${nc.ano}.csv`, ["Credor", "Tipo", `31/12/${nc.ano} (R$ mi)`, `31/12/${nc.ano - 1} (R$ mi)`],
        lista.map((x) => [x.rotulo, [...x.cats].join(", "), mi(x.v), x.ant ? mi(x.ant) : null]));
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
    const anos = anosFin().filter((y) => y <= ano).slice(-PERIODO);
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
      art("Fontes e séries usadas", `<ul>
          <li><b>Balanços, notas explicativas e report do FIDC</b> — <a href="https://www.saopaulofc.net/institucional/transparencia/" target="_blank" rel="noopener">Portal da Transparência do SPFC</a> (PDFs; ${FIN.anos ? Object.keys(FIN.anos).length : 0} exercícios lidos, ${Object.keys(FIN.notas || {}).length} com notas explicativas).</li>
          <li><b>IPCA</b> (inflação) — IBGE, via Banco Central, série SGS 433. Último mês: ${esc(IPCA?.referencia ?? "—")}.</li>
          <li><b>CDI</b> acumulado por ano — Banco Central, série SGS 4391. <b>Meta Selic</b> — série SGS 432${IPCA?.selic_meta != null ? ` (${nf2.format(IPCA.selic_meta)}% em ${esc(IPCA.selic_data)})` : ""}.</li>
          <li><b>Jogos e resultados</b> — placares públicos da ESPN (${JOGOS.length} jogos na base).</li>
          <li><b>Documentos</b> — ${(DOCS.documentos || []).length} arquivos listados na Transparência, com data de publicação.</li></ul>`),
      art("Última atualização de cada fonte", `<div class="linhas">
          <span>Robô (última execução)</span><span>${STATUS.ultima_execucao ? dataHoraBR.format(new Date(STATUS.ultima_execucao)) : "—"}</span>
          <span>Balanços e notas</span><span>${FIN.atualizado_em ? dataHoraBR.format(new Date(FIN.atualizado_em)) : "—"}</span>
          <span>Documentos da Transparência</span><span>${DOCS.atualizado_em ? dataHoraBR.format(new Date(DOCS.atualizado_em)) : "—"}</span>
          <span>Jogos (ESPN)</span><span>${JOGOS_INFO.atualizado_em ? dataHoraBR.format(new Date(JOGOS_INFO.atualizado_em)) : "—"}</span>
          <span>IPCA, CDI e Selic</span><span>${IPCA?.atualizado_em ? dataHoraBR.format(new Date(IPCA.atualizado_em)) : esc(IPCA?.referencia ?? "—")}</span></div>
          ${STATUS.erros && Object.keys(STATUS.erros).length ? `<p class="neg">Falhas na última execução: ${esc(Object.keys(STATUS.erros).join(", "))}.</p>` : "<p>Nenhuma falha na última execução.</p>"}`),
      art("Estimativas (sempre marcadas)", `<p><b>Dívida “agora”</b>: o último número oficial avança, segundo a segundo, no ritmo médio de crescimento dos últimos até 3 anos. Não é dado do clube.</p>
          <p><b>Juros por dia, hora, segundo e jogo</b>: despesas financeiras do ano ÷ 365 dias, 8.760 horas, 31.536.000 segundos ou nº de jogos disputados no ano.</p>
          <p><b>Custo efetivo estimado</b>: despesas financeiras ÷ média, no início e no fim do ano, da dívida que paga juros (bancos + impostos parcelados). Aproximação: a despesa financeira inclui multas e deságios.</p>
          <p><b>Cronograma de vencimentos</b>: curto prazo no ano seguinte e longo prazo em parcelas iguais até o último vencimento de cada contrato.</p>
          <p><b>“O que dava pra fazer?”</b>: divisões simples por linhas do próprio balanço, apenas ilustrativas.</p>`),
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
    FIN = fin; FIDC = fidc; IPCA = ipca; JOGOS = jogos.jogos || []; STATUS = status; DOCS = docs; JOGOS_INFO = jogos;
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
      ANO_SEL = a;
      renderAgora(a); renderVisao(a); renderGraficosVisao(a); if (abaAtual() !== "resumo") RENDER_ABA[abaAtual()](a); renderDividas(a); renderFidc(a); renderProjecao(a);
      renderGastos(a); renderReceitas(a); renderComparador(); renderMetodologia();
    };
    sel.onchange = tudo;
    const sp = $("#f-periodo"); sp.value = String(PERIODO); if (sp.value !== String(PERIODO)) { PERIODO = 10; sp.value = "10"; }
    sp.onchange = () => { PERIODO = +sp.value; localStorage.setItem("spfc-periodo", PERIODO); tudo(); };
    ligarAbasDividas();
    $("#b-tour").onclick = () => abrirTour(0);
    if (!localStorage.getItem("spfc-tour")) setTimeout(() => abrirTour(0), 600);
    ["#f-proj-serie", "#f-proj-modelo", "#f-proj-janela", "#f-proj-h"].forEach((s) => { $(s).onchange = () => renderProjecao(+sel.value); });
    $("#b-nominal").onclick = () => { MODO = "nominal"; localStorage.setItem("spfc-modo", MODO); tudo(); };
    $("#b-ipca").onclick = () => { if (IPCA) { MODO = "ipca"; localStorage.setItem("spfc-modo", MODO); tudo(); } };
    if (ultimo) tudo();
    // Redesenha os gráficos quando a largura muda (girar o celular, redimensionar a janela)
    let largAnt = window.innerWidth, espera;
    window.addEventListener("resize", () => {
      if (window.innerWidth === largAnt) return;
      largAnt = window.innerWidth; clearTimeout(espera);
      espera = setTimeout(() => { if (ultimo) tudo(); }, 200);
    });
    // No celular: rolar a página fecha a caixinha de valores
    window.addEventListener("scroll", esconderTip, { passive: true });
    renderJogos(jogos);
    renderDocumentos(docs);
    renderNovidades(novidades);
    renderFaltando(docs, jogos);
  });
})();
