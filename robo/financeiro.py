"""Extrai os principais números dos balanços anuais (PDF) publicados pelo SPFC.

Cada balanço traz ao menos duas colunas: o ano do exercício e o ano anterior
(às vezes reapresentado). Os valores ficam em milhares de reais (R$ mil).

Estratégia: localizar a Demonstração do Resultado (DRE) e o Balanço Patrimonial
(BP) dentro do PDF, descobrir a ordem das colunas pelo cabeçalho e ler as linhas
pelos rótulos. Balanços antigos sem essas seções reconhecíveis são lidos no texto
inteiro, aceitando só linhas com exatamente dois valores.
"""
from __future__ import annotations

import io
import re

from pypdf import PdfReader

from comum import CACHE, agora_iso, baixar, gravar_json, ler_json

ARQ_CACHE = CACHE / "balancos.json"
VERSAO_EXTRATOR = 6  # suba este número para forçar nova leitura de todos os PDFs

_NUM = r"\(?-?\d{1,3}(?:\.\d{3})*\)?|[–—-]"
_INICIO = r"(?:^|(?<=[^\S\n]))"
_ENTRE = r"[^\n\d(–—-]*?[^\S\n]*[:.]?[^\S\n]*"  # não pula traços: evita linhas da DMPL
_VALORES_SECAO = rf"{_ENTRE}({_NUM})[^\S\n]+({_NUM})(?=[^\S\n]|_|$)"
_VALORES_ESTRITO = rf"{_ENTRE}({_NUM})[^\S\n]+({_NUM})[ \t_]*$"
# Rótulo sozinho na linha e valores nas linhas seguintes (layout de alguns PDFs)
_VALORES_QUEBRADOS = rf"[^\n\d(]*\n(?:[^\S\n]*\n){{0,3}}[^\S\n]*({_NUM})(?:[^\S\n]+({_NUM}))?"

_RESULTADO = r"(?:super[aá]vit|d[eé]ficit)(?:\s*[/(]\s*(?:super[aá]vit|d[eé]ficit)\)?)?\s+(?:l[ií]quido\s+)?do\s+exerc[ií]cio"
# A linha da DRE costuma vir em maiúsculas; tenta-la primeiro evita pegar a DMPL
_RESULTADO_MAIUSC = r"(?-i:(?:SUPER[AÁ]VIT|D[EÉ]FICIT)(?:\s*[/(]\s*(?:SUPER[AÁ]VIT|D[EÉ]FICIT)\)?)?\s+(?:L[IÍ]QUIDO\s+)?DO\s+EXERC[IÍ]CIO)"

# indicador -> (rótulo legível, padrões do rótulo no PDF). Busca sem diferenciar
# maiúsculas, exceto trechos marcados com (?-i:...).
DRE: dict[str, tuple[str, list[str]]] = {
    "receita_total": ("Receita operacional total", [
        r"TOTAL DAS RECEITAS OPERACIONAIS", r"RECEITAS OPERACIONAIS L[IÍ]QUIDAS", r"RECEITA L[IÍ]QUIDA"]),
    "negociacao_atletas": ("Venda de atletas", [
        r"Negocia\w+\s+de\s+(?:atestados\s+liberat\w+\s+de\s+)?atletas",
        r"Negocia\w+\s+de\s+direitos\s+(?:federativos|econ[oô]micos)",
        r"Venda\s+de\s+(?:direitos\s+de\s+)?atletas"]),
    "tv_premiacoes": ("Direitos de TV e premiações", [
        r"Direitos\s+de\s+transmiss[aã]o", r"Direitos\s+de\s+TV"]),
    "patrocinio": ("Publicidade e patrocínio", [
        r"Publicidade\s+e\s+patroc[ií]nios?", r"Patroc[ií]nios?\s+e\s+publicidade"]),
    "socio_torcedor": ("Sócio-torcedor", [r"(?:Projeto\s+)?S[oó]cio[\s-]+torcedor"]),
    "bilheteria": ("Bilheteria", [r"Arrecada[cç][aã]o\s+(?:de|com|nos)\s+jogos", r"Bilheterias?"]),
    "licenciamento": ("Licenciamento da marca", [r"Licenciamentos?\s+(?:da|de)\s+marca", r"Royalties"]),
    "despesas_financeiras": ("Despesas financeiras", [r"Despesas\s+financeiras"]),
    "resultado": ("Superávit / déficit do exercício", [_RESULTADO_MAIUSC, _RESULTADO]),
}

BP: dict[str, tuple[str, list[str]]] = {
    "ativo_total": ("Ativo total", [r"TOTAL\s+DO\s+ATIVO(?!\s+(?:N[AÃ]O\s+)?CIRCULANTE|\s+PERMANENTE|\s+REALIZ)"]),
    "passivo_a_descoberto": ("Patrimônio líquido (negativo = passivo a descoberto)", [
        r"Total\s+do\s+patrim[oô]nio\s+l[ií]quido", r"Passivo\s+a\s+descoberto",
        r"Total\s+do\s+patrim[oô]nio\s+social"]),
}

# Somados dentro do balanço patrimonial (curto + longo prazo)
SOMAS_BP: dict[str, tuple[str, list[str]]] = {
    "divida_bancaria": ("Dívida bancária (instituições financeiras)", [
        r"Institui[cç][oõ]es\s+financeiras", r"Empr[eé]stimos\s+e\s+financiamentos"]),
    "tributos_parcelados": ("Tributos parcelados", [
        r"Obriga[cç][oõ]es\s+tribut[aá]rias\s+parceladas",
        r"Parcelamentos?\s+(?:de\s+)?(?:tributos|fiscais|tribut[aá]rios)"]),
}

ROTULOS = {k: v[0] for k, v in {**DRE, **BP, **SOMAS_BP}.items()}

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
    """(valor 1ª coluna, valor 2ª coluna ou None). Com somar, soma todas as linhas do rótulo."""
    fim = _VALORES_ESTRITO if estrito else _VALORES_SECAO
    for p in padroes:
        achados: list[tuple[int, str, str]] = []
        for m in re.finditer(rf"{_INICIO}{p}{fim}", trecho, re.M | re.I):
            if not (m.group(1) in "–—-" and m.group(2) in "–—-"):
                achados.append((m.start(), m.group(1), m.group(2)))
        if somar and not estrito:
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
        return atual, anterior
    return None


def extrair_indicadores(conteudo: bytes, ano: int) -> dict[int, dict[str, float]]:
    texto = _texto_pdf(conteudo)
    por_ano: dict[int, dict[str, float]] = {ano: {}, ano - 1: {}}

    def guardar(chave, par, invertida):
        if not par:
            return
        primeira, segunda = par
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

    bp = _secao(texto, _CAB_BP)
    inv = _invertida(bp, ano) if bp else False
    for chave, (_, padroes) in BP.items():
        guardar(chave, ler(bp, padroes), inv)
    for chave, (_, padroes) in SOMAS_BP.items():
        if bp:  # somar curto + longo prazo só faz sentido dentro do balanço
            guardar(chave, _ler(bp, padroes, estrito=False, somar=True), inv)
    return por_ano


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


def atualizar(documentos: list[dict], log) -> dict:
    cache = ler_json(ARQ_CACHE, {})
    balancos = _balancos(documentos)

    for ano, urls in sorted(balancos.items()):
        for url in urls:
            item = cache.get(url)
            if item and item.get("versao") == VERSAO_EXTRATOR:
                continue
            try:
                conteudo = baixar(url, timeout=180).content
                valores = extrair_indicadores(conteudo, ano)
                cache[url] = {"versao": VERSAO_EXTRATOR, "ano": ano, "lido_em": agora_iso(),
                              "valores": {str(k): v for k, v in valores.items()}}
                log(f"Balanço {ano}: {len(valores[ano])} indicadores lidos de {url.rsplit('/', 1)[-1]}")
            except Exception as e:  # PDF quebrado ou escaneado não derruba o robô
                cache[url] = {"versao": VERSAO_EXTRATOR, "ano": ano, "lido_em": agora_iso(),
                              "erro": str(e)[:300], "valores": {}}
                log(f"Balanço {ano}: falha ao ler {url} ({e})")
    gravar_json(ARQ_CACHE, cache)

    # Consolida: para cada ano, vale primeiro o próprio balanço daquele ano; o
    # balanço seguinte (coluna "ano anterior", às vezes reapresentada) só
    # preenche lacunas. Dentro do mesmo ano, vale o 1º PDF da página.
    anos: dict[int, dict] = {}
    fontes_por_ano: dict[int, list[tuple[str, int]]] = {}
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

    anos = {a: v for a, v in anos.items() if v["valores"]}
    return {
        "unidade": "R$ mil",
        "indicadores": ROTULOS,
        "anos": {str(a): anos[a] for a in sorted(anos)},
    }
