"""Raspa a página de Transparência do SPFC e lista todos os documentos publicados."""
from __future__ import annotations

import re
from urllib.parse import urljoin

from bs4 import BeautifulSoup

from comum import baixar

URL_TRANSPARENCIA = "https://www.saopaulofc.net/institucional/transparencia/"

_FINANCEIRO = re.compile(
    r"balan[cç]|demonstra[cç]|financ|or[cç]ament|conselho fiscal|contas|auditor|d[ií]vida|receita|fidc|fundo|balancete",
    re.I,
)
_ANO = re.compile(r"\b(19[89]\d|20[0-4]\d)\b")


def _limpar(txt: str) -> str:
    return re.sub(r"\s+", " ", txt or "").strip().rstrip(":").strip()


def _ano(*textos: str) -> int | None:
    for t in textos:
        m = _ANO.search(t or "")
        if m:
            return int(m.group(1))
    return None


def coletar_documentos() -> list[dict]:
    """Devolve um item por arquivo publicado (PDF, planilha etc.)."""
    html = baixar(URL_TRANSPARENCIA).text
    sopa = BeautifulSoup(html, "html.parser")

    documentos: dict[str, dict] = {}
    for a in sopa.find_all("a", href=True):
        url = urljoin(URL_TRANSPARENCIA, a["href"].strip())
        if not re.search(r"\.(pdf|xlsx?|csv|docx?)(\?|$)", url, re.I):
            continue
        if url in documentos:
            continue

        h3 = a.find_previous("h3")
        secao = _limpar(h3.get_text()) if h3 else "Outros"
        caixa = a.find_parent(class_="bloco_page_downloads_box")
        h4 = caixa.find("h4") if caixa else None
        titulo = _limpar(h4.get_text()) if h4 else _limpar(a.get_text())
        rotulo = _limpar(a.get_text())
        if not titulo or titulo.lower() == "download":
            titulo = url.rsplit("/", 1)[-1]

        # Pasta do CDN: /AAAA/MM/ = mês em que o arquivo foi enviado ao site.
        m = re.search(r"/(20\d{2})/(\d{2})/", url)
        enviado_em = f"{m.group(1)}-{m.group(2)}" if m else None

        documentos[url] = {
            "url": url,
            "secao": secao,
            "titulo": titulo,
            "rotulo": rotulo if rotulo.lower() not in ("download", titulo.lower()) else "",
            "ano_referencia": _ano(titulo, rotulo),
            "enviado_em": enviado_em,
            "financeiro": bool(_FINANCEIRO.search(f"{secao} {titulo} {rotulo}")),
        }
    return list(documentos.values())
