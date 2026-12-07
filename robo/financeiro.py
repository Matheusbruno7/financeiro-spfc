"""Extrai os números dos balanços anuais (PDF) publicados pelo SPFC.

Cada balanço traz ao menos duas colunas: o ano do exercício e o ano anterior
(às vezes reapresentado). Os valores ficam em milhares de reais (R$ mil).

Estratégia: localizar a Demonstração do Resultado (DRE) e o Balanço Patrimonial
(BP) dentro do PDF, descobrir a ordem das colunas pelo cabeçalho e ler as linhas
pelos rótulos. Balanços antigos sem essas seções reconhecíveis são lidos no texto
inteiro, aceitando só linhas com exatamente dois valores.

Das notas explicativas (quando o PDF completo está publicado) saem as tabelas de
empréstimos por banco, contingências e credores nominais.
"""
from __future__ import annotations

import io
import re

from pypdf import PdfReader

from comum import CACHE, agora_iso, baixar, gravar_json, ler_json

ARQ_CACHE = CACHE / "balancos.json"
VERSAO_EXTRATOR = 8  # suba este número para forçar nova leitura de todos os PDFs

_NUM = r"\(?-?\d{1,3}(?:\.\d{3})*\)?|[–—-]"
_INICIO = r"(?:^|(?<=[^\S\n]))"
_ENTRE = r"[^\n\d(–—-]*?[^\S\n]*[:.]?[^\S\n]*"  # não pula traços: evita linhas da DMPL
_VALORES_SECAO = rf"{_ENTRE}({_NUM})[^\S\n]+({_NUM})(?=[^\S\n]|_|$)"
_VALORES_ESTRITO = rf"{_ENTRE}({_NUM})[^\S\n]+({_NUM})[ \t_]*$"
# Rótulo quebrado: valores nas linhas seguintes, às vezes após a continuação do
# rótulo em minúsculas ("Intermediações e participação em\n direitos econômicos 89.603")
_VALORES_QUEBRADOS = (rf"[^\n\d(]*\n(?:[^\S\n]*\n){{0,3}}(?:[^\S\n]*(?-i:[a-zà-ú])[^\n\d(–—-]*?)?"
                      rf"[^\S\n]*({_NUM})(?:[^\S\n]+({_NUM}))?(?=[^\S\n]|_|$)")

_RESULTADO = r"(?:super[aá]vit|d[eé]ficit)(?:\s*[/(]\s*(?:super[aá]vit|d[eé]ficit)\)?)?\s+(?:l[ií]quido\s+)?do\s+exerc[ií]cio"
# A linha da DRE costuma vir em maiúsculas; tentá-la primeiro evita pegar a DMPL
_RESULTADO_MAIUSC = r"(?-i:(?:SUPER[AÁ]VIT|D[EÉ]FICIT)(?:\s*[/(]\s*(?:SUPER[AÁ]VIT|D[EÉ]FICIT)\)?)?\s+(?:L[IÍ]QUIDO\s+)?DO\s+EXERC[IÍ]CIO)"

# indicador -> (rótulo legível, padrões). Busca sem diferenciar maiúsculas,
# exceto trechos marcados com (?-i:...).

# Na DRE inteira
DRE: dict[str, tuple[str, list[str]]] = {
    "receita_total": ("Receita operacional total", [
        r"TOTAL DAS RECEITAS OPERACIONAIS", r"RECEITAS OPERACIONAIS L[IÍ]QUIDAS", r"RECEITA L[IÍ]QUIDA"]),
    "despesas_totais": ("Despesas operacionais totais", [
        r"TOTAL DAS DESPESAS OPERACIONAIS", r"TOTAL DAS DESPESAS"]),
    "resultado": ("Superávit / déficit do exercício", [_RESULTADO_MAIUSC, _RESULTADO]),
    "encargos_financeiros": ("Resultado financeiro líquido", [r"Encargos\s+financeiros(?:\s+l[ií]quidos)?", r"Resultado\s+financeiro"]),
    "receitas_financeiras": ("Receitas financeiras", [r"Receitas\s+financeiras"]),
    "despesas_financeiras": ("Despesas financeiras (juros e encargos)", [r"Despesas\s+financeiras"]),
    "cotas_fundos": ("Resultado com cotas do FIDC", [r"Resultado\s+l[ií]quido\s+em\s+cotas\s+de\s+fundos"]),
}

# Só na parte de RECEITAS da DRE (antes de "DESPESAS OPERACIONAIS")
DRE_RECEITAS: dict[str, tuple[str, list[str]]] = {
    "receita_futebol": ("Receitas do futebol (profissional e base)", [r"Futebol\s+profissional\s+e\s+d[ae]\s+base", r"Futebol\s+profissional"]),
    "negociacao_atletas": ("Venda de atletas", [
        r"Negocia\w+\s+de\s+(?:atestados\s+liberat\w+\s+de\s+)?atletas",
        r"Negocia\w+\s+de\s+direitos\s+(?:federativos|econ[oô]micos)",
        r"Venda\s+de\s+(?:direitos\s+de\s+)?atletas"]),
    "tv_premiacoes": ("Direitos de TV (e premiações, quando agrupadas)", [
        r"Direitos\s+de\s+transmiss[aã]o", r"Direitos\s+de\s+TV"]),
    "premiacoes": ("Premiações em campeonatos (quando separadas)", [r"Premia[cç][oõ]es(?:\s+em\s+campeonatos)?"]),
    "patrocinio": ("Publicidade e patrocínio", [
        r"Publicidade\s+e\s+patroc[ií]nios?", r"Patroc[ií]nios?\s+e\s+publicidade"]),
    "socio_torcedor": ("Sócio-torcedor", [r"(?:Projeto\s+)?S[oó]cio[\s-]+torcedor"]),
    "bilheteria": ("Bilheteria", [r"Arrecada[cç][aã]o\s+(?:de|com|nos)\s+jogos", r"Bilheterias?"]),
    "licenciamento": ("Licenciamento da marca", [r"Licenciamentos?\s+(?:da|de)\s+marca", r"Royalties"]),
    "receita_social": ("Receitas sociais e esportes amadores", [r"Sociais\s+e\s+esportes\s+amadores"]),
    "receita_estadio": ("Receitas do estádio", [r"Est[aá]dio"]),
}

# Só na parte de DESPESAS da DRE. O bloco do futebol vem primeiro, então a 1ª
# ocorrência de "Pessoal", "Benefícios" etc. é a do futebol.
DRE_DESPESAS: dict[str, tuple[str, list[str]]] = {
    "desp_futebol": ("Despesas do futebol (profissional e base)", [r"Futebol\s+profissional\s+e\s+d[ae]\s+base", r"Futebol\s+profissional"]),
    "fut_pessoal": ("Futebol: salários", [r"Pessoal"]),
    "fut_encargos": ("Futebol: encargos trabalhistas", [r"Encargos\s+(?:trabalhistas|sociais)"]),
    "fut_beneficios": ("Futebol: benefícios", [r"Benef[ií]cios"]),
    "fut_premios": ("Futebol: prêmios", [r"Pr[eê]mios"]),
    "fut_imagem": ("Futebol: direito de imagem", [r"Direitos?\s+(?:de\s+uso\s+)?de\s+imagem"]),
    "fut_amortizacao": ("Futebol: amortização de contratos de atletas", [r"Amortiza[cç][aã]o/baixa\s+de\s+contratos", r"Amortiza[cç][aã]o\s+de\s+(?:contratos|direitos)"]),
    "fut_intermediacoes": ("Futebol: comissões sobre venda de atletas", [r"Intermedia[cç][oõ]es\s+sobre\s+negocia"]),
    "fut_jogos": ("Futebol: despesas com jogos", [r"Despesas\s+com\s+jogos"]),
    "desp_social": ("Despesas do clube social e esportes", [r"Sociais\s+e\s+esportes\s+(?:profissionais|amadores)", r"Esportes\s+sociais"]),
    "desp_estadio": ("Despesas do estádio (MorumBIS)", [r"Est[aá]dio"]),
    "desp_admin": ("Despesas administrativas", [r"Administrativas"]),
}

# No texto todo, modo estrito (ex.: Demonstração do Valor Adicionado)
TEXTO: dict[str, tuple[str, list[str]]] = {
    "folha_total": ("Despesa com pessoal do clube inteiro (DVA)", [r"(?-i:DESPESAS?\s+COM\s+PESSOAL)"]),
}

BP: dict[str, tuple[str, list[str]]] = {
    "ativo_total": ("Ativo total", [r"TOTAL\s+DO\s+ATIVO(?!\s+(?:N[AÃ]O\s+)?CIRCULANTE|\s+PERMANENTE|\s+REALIZ)"]),
    "passivo_a_descoberto": ("Patrimônio líquido (negativo = passivo a descoberto)", [
        r"Total\s+do\s+patrim[oô]nio\s+l[ií]quido", r"Passivo\s+a\s+descoberto",
        r"Total\s+do\s+patrim[oô]nio\s+social"]),
    "caixa": ("Caixa e equivalentes", [r"Caixa\s+e\s+equivalentes\s+de\s+caixa", r"Disponibilidades", r"Caixa\s+e\s+bancos"]),
}

# Somados dentro do balanço patrimonial (curto + longo prazo)
SOMAS_BP: dict[str, tuple[str, list[str]]] = {
    "divida_bancaria": ("Dívida bancária (instituições financeiras)", [
        r"Institui[cç][oõ]es\s+financeiras", r"Empr[eé]stimos\s+e\s+financiamentos"]),
    "tributos_parcelados": ("Tributos parcelados (Profut, Perse…)", [
        r"Obriga[cç][oõ]es\s+tribut[aá]rias\s+parceladas",
        r"Parcelamentos?\s+(?:de\s+)?(?:tributos|fiscais|tribut[aá]rios)"]),
    "tvm": ("Aplicações financeiras e títulos", [r"T[ií]tulos\s+e\s+valores\s+mobili[aá]rios", r"Aplica[cç][oõ]es\s+financeiras"]),
    "contas_receber": ("Contas a receber", [r"Contas\s+a\s+receber"]),
    "fornecedores": ("Fornecedores", [r"Fornecedores"]),
    "obrig_trabalhistas": ("Obrigações trabalhistas", [r"Obriga[cç][oõ]es\s+trabalhistas", r"Sal[aá]rios\s+e\s+encargos"]),
    "obrig_tributarias": ("Impostos correntes a pagar", [r"Obriga[cç][oõ]es\s+tribut[aá]rias(?!\s+parceladas)", r"Impostos\s+e\s+contribui[cç][oõ]es"]),
    "imagem_pagar": ("Direitos de imagem a pagar", [r"Direitos?\s+de\s+imagem"]),
    "federativos_pagar": ("Direitos de atletas a pagar (clubes)", [r"Direitos\s+federativos\s+e\s+econ[oô]micos"]),
    "intermediacoes_pagar": ("Comissões e participações a pagar (empresários)", [r"Intermedia[cç][oõ]es"]),
    "acordos_pagar": ("Acordos trabalhistas e cíveis a pagar", [r"Acordos\s+trabalhistas"]),
    "provisao_contingencias": ("Provisão para processos (perda provável)", [r"Provis[aã]o\s+para\s+conting[eê]ncias"]),
    "receitas_apropriar": ("Receitas a apropriar (recebidas antecipadamente)", [r"Receitas\s+a\s+apropriar"]),
    "adiantamento_contratos": ("Adiantamentos de contratos", [r"Adiantamentos?\s+de\s+contratos"]),
}

# Componentes da "dívida bruta" (obrigações a pagar, sem receitas antecipadas)
COMPONENTES_DIVIDA = ["divida_bancaria", "tributos_parcelados", "fornecedores", "obrig_trabalhistas",
                      "obrig_tributarias", "imagem_pagar", "federativos_pagar", "intermediacoes_pagar",
                      "acordos_pagar", "provisao_contingencias"]

CALCULADOS = {
    "divida_bruta": "Dívida bruta (soma das obrigações a pagar)",
    "divida_liquida": "Dívida líquida (dívida bruta − caixa − aplicações)",
    "divida_bancaria_cp": "Dívida bancária que vence em até 12 meses",
    "folha_futebol": "Folha do futebol (salários, encargos, benefícios, prêmios e imagem)",
    "custo_futebol_pct": "Custo do futebol ÷ receita total (%)",
    "receita_matchday": "Matchday: bilheteria + sócio-torcedor",
    "receita_comercial": "Comercial: patrocínio + licenciamento",
    "atletas_liquido": "Venda de atletas líquida de comissões",
}

ROTULOS = {k: v[0] for k, v in {**DRE, **DRE_RECEITAS, **DRE_DESPESAS, **TEXTO, **BP, **SOMAS_BP}.items()}
ROTULOS.update(CALCULADOS)

_CAB_DRE = r"DEMONSTRA[ÇC](?:[ÕO]ES|[ÃA]O)\s+D[OE]S?\s+RESULTADOS?(?!\s+ABRANGENTE)"
_CAB_BP = r"BALAN[ÇC]OS?\s+PATRIMONIA(?:L|IS)"
_PROXIMA = r"\n[^\S\n]*(?:DEMONSTRA[ÇC]|BALAN[ÇC]OS?\s+PATRIMONIA|NOTAS\s+EXPLICATIVAS)"


def _valor(tok: str) -> float:
    tok = tok.strip()
    if tok in ("–", "—", "-"):
        return 0.0
    negativo = tok.startswith("(") or tok.startswith("-")
    n = float(tok.strip("()-").replace(".", ""))
    return -n if negativo else n


def _texto_pdf(conteudo: bytes) -> str:
    leitor = PdfReader(io.BytesIO(conteudo))
    texto = "\n".join((p.extract_text() or "") for p in leitor.pages)
    texto = re.sub(r"\((?:notas?|nota explicativa)[^)]*\)", " ", texto, flags=re.I)
    return texto.replace(" ", " ")


def _secao(texto: str, cabecalho: str) -> str | None:
    """Trecho da demonstração: do cabeçalho (seguido de 'milhares de reais') até a próxima."""
    for m in re.finditer(cabecalho, texto):
        if not re.search(r"milhares\s+de\s+reais|R\$\s*mil", texto[m.end(): m.end() + 600], re.I):
            continue
        fim = re.compile(_PROXIMA).search(texto, m.end() + 80)
        return texto[m.start(): fim.start() if fim else m.start() + 15000]
    return None


def _invertida(secao: str, ano: int) -> bool:
    """True se o cabeçalho traz o ano anterior antes do ano do exercício."""
    m = re.search(r"\b((?:19|20)\d\d)\b[^\S\n]+\b((?:19|20)\d\d)\b", secao[:1500])
    return bool(m) and (int(m.group(1)), int(m.group(2))) == (ano - 1, ano)


def _ler(trecho: str, padroes: list[str], estrito: bool, somar: bool = False):
    """Valores do rótulo: (1ª coluna, 2ª coluna ou None, lista de 1ª coluna por linha).
    Com somar, soma todas as linhas do rótulo (ex.: curto + longo prazo)."""
    fim = _VALORES_ESTRITO if estrito else _VALORES_SECAO
    for p in padroes:
        achados: list[tuple[int, str, str]] = []
        for m in re.finditer(rf"{_INICIO}{p}{fim}", trecho, re.M | re.I):
            if not (m.group(1) in "–—-" and m.group(2) in "–—-"):
                achados.append((m.start(), m.group(1), m.group(2)))
        if not estrito and (somar or not achados):
            ja = {pos for pos, *_ in achados}
            for m in re.finditer(rf"{_INICIO}{p}{_VALORES_QUEBRADOS}", trecho, re.M | re.I):
                if m.start() not in ja:
                    achados.append((m.start(), m.group(1), m.group(2) or ""))
        if not achados:
            continue
        achados.sort()
        if not somar:
            achados = achados[:1]
        atual = sum(_valor(a) for _, a, _ in achados)
        anterior = None if any(not b for *_, b in achados) else sum(_valor(b) for *_, b in achados)
        return atual, anterior, [_valor(a) for _, a, _ in achados]
    return None


def extrair_indicadores(texto: str, ano: int) -> dict[int, dict[str, float]]:
    por_ano: dict[int, dict[str, float]] = {ano: {}, ano - 1: {}}

    def guardar(chave, lido, invertida):
        if not lido:
            return
        primeira, segunda = lido[0], lido[1]
        if invertida:
            if segunda is None:
                return
            primeira, segunda = segunda, primeira
        por_ano[ano][chave] = primeira
        if segunda is not None:
            por_ano[ano - 1][chave] = segunda

    def ler(secao, padroes):
        # Primeiro dentro da demonstração; se não achar, no texto inteiro (modo estrito)
        return (_ler(secao, padroes, estrito=False) if secao else None) or _ler(texto, padroes, estrito=True)

    dre = _secao(texto, _CAB_DRE)
    inv = _invertida(dre, ano) if dre else False
    for chave, (_, padroes) in DRE.items():
        guardar(chave, ler(dre, padroes), inv)

    if dre:
        corte = re.search(r"DESPESAS\s+OPERACIONAIS|CUSTOS\s+E\s+DESPESAS", dre)
        if corte:
            receitas, despesas = dre[: corte.start()], dre[corte.start():]
            for chave, (_, padroes) in DRE_RECEITAS.items():
                guardar(chave, _ler(receitas, padroes, estrito=False), inv)
            for chave, (_, padroes) in DRE_DESPESAS.items():
                guardar(chave, _ler(despesas, padroes, estrito=False), inv)
    else:  # balanços antigos: só as receitas mais comuns, no texto todo
        for chave in ("negociacao_atletas", "tv_premiacoes", "patrocinio", "socio_torcedor", "bilheteria", "licenciamento"):
            guardar(chave, _ler(texto, DRE_RECEITAS[chave][1], estrito=True), False)

    for chave, (_, padroes) in TEXTO.items():
        guardar(chave, _ler(texto, padroes, estrito=True), False)

    bp = _secao(texto, _CAB_BP)
    inv = _invertida(bp, ano) if bp else False
    for chave, (_, padroes) in BP.items():
        guardar(chave, ler(bp, padroes), inv)
    if bp:  # somar curto + longo prazo só faz sentido dentro do balanço
        for chave, (_, padroes) in SOMAS_BP.items():
            lido = _ler(bp, padroes, estrito=False, somar=True)
            guardar(chave, lido, inv)
            if chave == "divida_bancaria" and lido and not inv and len(lido[2]) >= 2:
                por_ano[ano]["divida_bancaria_cp"] = lido[2][0]

    # Saldos de ativo não podem ser negativos: se vierem assim, a linha lida era outra
    # (ex.: variação do caixa na DFC). Descarta para o balanço seguinte preencher.
    for valores in por_ano.values():
        for chave in ("caixa", "tvm", "ativo_total", "contas_receber"):
            if valores.get(chave, 0) < 0:
                del valores[chave]
    return por_ano


# ---------------------------------------------------------------- notas explicativas

_TITULO_NOTA = r"\n[^\S\n]*\d{1,2}\.?[^\S\n]+(?-i:[A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ ,/()-]{6,})[^\S\n]*\n"
_NAO_CREDOR = re.compile(
    r"^(?:sub)?total|circulante|saldo|natureza|controladora|consolidado|vencimento|exerc[ií]cio|"
    r"^outr[ao]s|^divers|indeniza|encargos legais|^\(?[+-]\)|\b(?:19|20)\d\d\b", re.I)


def _nota(texto: str, titulo: str) -> str | None:
    """Texto de uma nota explicativa: do título numerado até o próximo título numerado."""
    for m in re.finditer(rf"\n[^\S\n]*\d{{1,2}}\.?[^\S\n]+{titulo}[^\n]*\n", texto):
        prox = re.compile(_TITULO_NOTA).search(texto, m.end())
        trecho = texto[m.start(): prox.start() if prox else m.end() + 20000]
        if re.search(r"\d{1,3}\.\d{3}", trecho):
            return trecho
    return None


def _linhas_credores(trecho: str, categorias: list[str]) -> list[dict]:
    """Linhas 'Nome  valor  valor' de tabelas; a categoria avança a cada linha de Total/Subtotal."""
    saida, i = [], 0
    rx = re.compile(rf"^[^\S\n]*(?P<nome>[A-Za-zÀ-ú][^\n]*?[A-Za-zÀ-ú.)])[^\S\n]+(?P<a>{_NUM})(?:[^\S\n]+(?P<b>{_NUM}))?[^\S\n]*$")
    for linha in trecho.splitlines():
        if re.match(r"^\s*(?:sub)?total\b", linha, re.I):
            if re.search(r"\d", linha):
                i += 1
            if i >= len(categorias):
                break
            continue
        m = rx.match(linha)
        if not m or _NAO_CREDOR.search(m.group("nome")):
            continue
        a = _valor(m.group("a"))
        b = _valor(m.group("b")) if m.group("b") else None
        if a == 0 and not b:
            continue
        saida.append({"nome": re.sub(r"\s+", " ", m.group("nome")).strip(), "categoria": categorias[i],
                      "valor": a, "valor_anterior": b})
    return saida


def extrair_notas(texto: str, ano: int) -> dict:
    notas: dict = {}

    # Empréstimos por banco (1ª tabela = ano do exercício)
    n = _nota(texto, r"(?-i:INSTITUI[ÇC][ÕO]ES\s+FINANCEIRAS|EMPR[ÉE]STIMOS\s+E\s+FINANCIAMENTOS)")
    if n:
        bancos = []
        rx = re.compile(rf"^[^\S\n]*(?P<nome>[A-Za-zÀ-ú][^\n]*?)[^\S\n]+(?P<venc>[a-z]{{3}}[-/]\d{{2,4}})[^\S\n]+"
                        rf"(?P<v1>{_NUM})(?:[^\S\n]+(?P<v2>{_NUM}))?(?:[^\S\n]+(?P<v3>{_NUM}))?[^\S\n]*$", re.I)
        for linha in n.splitlines():
            if re.match(r"^\s*Total\b", linha, re.I) and bancos:
                break
            m = rx.match(linha)
            if not m:
                continue
            vs = [_valor(v) for v in (m.group("v1"), m.group("v2"), m.group("v3")) if v]
            if len(vs) == 3:
                cp, lp, tot = vs
            elif len(vs) == 2:
                cp, tot = vs
                lp = tot - cp
            else:
                cp, lp, tot = None, None, vs[0]
            bancos.append({"banco": m.group("nome").strip(), "vencimento": m.group("venc").lower(),
                           "curto_prazo": cp, "longo_prazo": lp, "total": tot})
        if bancos:
            notas["bancos"] = bancos
        t = re.search(r"taxa\s+m[ée]dia\s+de\s+([\d,]+)\s*%\s*a\.?\s*m\.?\s*\(([\d,]+)\s*%\s*a\.?\s*a\.?\)", n, re.I)
        if t:
            notas["taxa_media_am"] = float(t.group(1).replace(",", "."))
            notas["taxa_media_aa"] = float(t.group(2).replace(",", "."))

    # Contingências: perda possível (não provisionada) por natureza
    n = _nota(texto, r"(?-i:PROVIS[ÃA]O\s+PARA\s+CONTING[ÊE]NCIAS)")
    if n:
        m = re.search(r"perfaz\s+R\$\s*([\d.]+)\s*\(R\$\s*([\d.]+)\s+em\s+(\d{4})\)", n, re.I)
        if m:
            notas["contingencias_possiveis"] = {"total": _valor(m.group(1)), "total_anterior": _valor(m.group(2))}
            natureza = {}
            for rot, chave in ((r"C[ií]vel|C[ií]vil", "civel"), (r"Trabalhistas?", "trabalhista"),
                               (r"Tribut[aá]ria", "tributaria"), (r"Obriga[cç][oõ]es\s+de\s+.responsabilidade\s+solid[aá]ria.", "solidaria")):
                mm = re.search(rf"^[^\S\n]*(?:{rot})[^\S\n]+({_NUM})[^\S\n]+({_NUM})[^\S\n]*$", n, re.M | re.I)
                if mm:
                    natureza[chave] = {"valor": _valor(mm.group(1)), "valor_anterior": _valor(mm.group(2))}
            if natureza:
                notas["contingencias_possiveis"]["natureza"] = natureza

    # Credores nominais
    credores: list[dict] = []
    n = _nota(texto, r"(?-i:DIREITOS\s+FEDERATIVOS\s+E\s+ECON[ÔO]MICOS)")
    if n:
        credores += _linhas_credores(n, ["Clubes (compra de atletas)",
                                         "Empresários e terceiros (venda de atletas)",
                                         "Empresários (compra de atletas)"])
    n = _nota(texto, r"(?-i:ACORDOS\s+TRABALHISTAS\s+E\s+C[ÍI]VEIS)")
    if n:
        credores += _linhas_credores(n, ["Acordos trabalhistas e cíveis"])
    if credores:
        notas["credores"] = credores
    return notas


# ---------------------------------------------------------------- consolidação

def _balancos(documentos: list[dict]) -> dict[int, list[str]]:
    """Ano do exercício -> URLs dos PDFs do balanço, na ordem da página."""
    saida: dict[int, list[str]] = {}
    for d in documentos:
        if not re.search(r"balan[cç]os? financeiros", d["secao"], re.I):
            continue
        if not d["url"].lower().endswith(".pdf") or not d["ano_referencia"]:
            continue
        # pareceres e atas de aprovação não têm as demonstrações
        if re.search(r"parecer|ata-|aprovacao", d["url"], re.I):
            continue
        saida.setdefault(d["ano_referencia"], []).append(d["url"])
    return saida


def _calcular(v: dict) -> None:
    """Indicadores derivados, só quando as parcelas necessárias existem."""
    # Só com todas as parcelas: somas parciais distorceriam a série histórica
    if all(k in v for k in COMPONENTES_DIVIDA):
        v["divida_bruta"] = sum(v[k] for k in COMPONENTES_DIVIDA)
        if "caixa" in v:
            v["divida_liquida"] = v["divida_bruta"] - v["caixa"] - v.get("tvm", 0)
    folha = [k for k in ("fut_pessoal", "fut_encargos", "fut_beneficios", "fut_premios", "fut_imagem") if k in v]
    if "fut_pessoal" in v and len(folha) >= 3:
        v["folha_futebol"] = sum(abs(v[k]) for k in folha)
    if "desp_futebol" in v and v.get("receita_total"):
        v["custo_futebol_pct"] = round(abs(v["desp_futebol"]) / v["receita_total"] * 100, 1)
    if "bilheteria" in v or "socio_torcedor" in v:
        v["receita_matchday"] = v.get("bilheteria", 0) + v.get("socio_torcedor", 0)
    if "patrocinio" in v or "licenciamento" in v:
        v["receita_comercial"] = v.get("patrocinio", 0) + v.get("licenciamento", 0)
    if "negociacao_atletas" in v and "fut_intermediacoes" in v:
        v["atletas_liquido"] = v["negociacao_atletas"] - abs(v["fut_intermediacoes"])


def atualizar(documentos: list[dict], log) -> dict:
    cache = ler_json(ARQ_CACHE, {})
    balancos = _balancos(documentos)

    for ano, urls in sorted(balancos.items()):
        for url in urls:
            item = cache.get(url)
            if item and item.get("versao") == VERSAO_EXTRATOR:
                continue
            try:
                texto = _texto_pdf(baixar(url, timeout=180).content)
                valores = extrair_indicadores(texto, ano)
                notas = extrair_notas(texto, ano)
                cache[url] = {"versao": VERSAO_EXTRATOR, "ano": ano, "lido_em": agora_iso(),
                              "valores": {str(k): v for k, v in valores.items()}, "notas": notas}
                log(f"Balanço {ano}: {len(valores[ano])} indicadores, notas {sorted(notas)} — {url.rsplit('/', 1)[-1]}")
            except Exception as e:  # PDF quebrado ou escaneado não derruba o robô
                cache[url] = {"versao": VERSAO_EXTRATOR, "ano": ano, "lido_em": agora_iso(),
                              "erro": str(e)[:300], "valores": {}, "notas": {}}
                log(f"Balanço {ano}: falha ao ler {url} ({e})")
    gravar_json(ARQ_CACHE, cache)

    # Consolida: para cada ano, vale primeiro o próprio balanço daquele ano; o
    # balanço seguinte (coluna "ano anterior", às vezes reapresentada) só
    # preenche lacunas. Dentro do mesmo ano, vale o 1º PDF da página.
    anos: dict[int, dict] = {}
    fontes_por_ano: dict[int, list[tuple]] = {}
    for ano_balanco, urls in balancos.items():
        for url in urls:
            for ano_str in cache.get(url, {}).get("valores", {}):
                ano_val = int(ano_str)
                prioridade = 0 if ano_val == ano_balanco else 1
                fontes_por_ano.setdefault(ano_val, []).append((prioridade, -ano_balanco, urls.index(url), url, ano_balanco))
    for ano_val, fontes in fontes_por_ano.items():
        destino = anos.setdefault(ano_val, {"valores": {}, "fontes": {}})
        for *_, url, ano_balanco in sorted(fontes):
            for chave, v in cache[url]["valores"][str(ano_val)].items():
                if chave not in destino["valores"]:
                    destino["valores"][chave] = v
                    destino["fontes"][chave] = {"url": url, "balanco": ano_balanco}
        _calcular(destino["valores"])

    # Notas: do próprio balanço do ano; junta o que cada PDF do ano trouxe
    notas_por_ano: dict[str, dict] = {}
    for ano_balanco, urls in balancos.items():
        juntas: dict = {}
        for url in urls:
            for k, v in cache.get(url, {}).get("notas", {}).items():
                if k not in juntas:
                    juntas[k] = v
                    juntas.setdefault("fontes", {})[k] = url
        if juntas:
            notas_por_ano[str(ano_balanco)] = juntas

    anos = {a: v for a, v in anos.items() if v["valores"]}
    return {
        "unidade": "R$ mil",
        "indicadores": ROTULOS,
        "componentes_divida": COMPONENTES_DIVIDA,
        "anos": {str(a): anos[a] for a in sorted(anos)},
        "notas": dict(sorted(notas_por_ano.items())),
    }
