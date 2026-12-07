"""IPCA mensal (IBGE, via API do Banco Central — série SGS 433) para corrigir valores pela inflação.

Gera fatores que levam um valor de um ano para reais do mês mais recente do IPCA:
- fator_dezembro: para saldos do balanço patrimonial (posição em 31/12 de cada ano);
- fator_media: para fluxos da DRE (receitas e despesas acontecem ao longo do ano).
"""
from __future__ import annotations

from datetime import date, datetime, timezone

from comum import baixar

URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.433/dados?formato=json&dataInicial=01/01/2000"
MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"]


def coletar() -> dict:
    serie = baixar(URL, timeout=60).json()
    indice, nivel = {}, 100.0
    for item in serie:
        _, mes, ano = item["data"].split("/")
        nivel *= 1 + float(item["valor"]) / 100
        indice[(int(ano), int(mes))] = nivel

    ultimo = max(indice)
    base = indice[ultimo]
    anos = sorted({a for a, _ in indice})
    fator_dez, fator_media, inflacao_ano = {}, {}, {}
    for a in anos:
        meses = [indice[(a, m)] for m in range(1, 13) if (a, m) in indice]
        if (a, 12) in indice:
            fator_dez[str(a)] = round(base / indice[(a, 12)], 6)
            if (a - 1, 12) in indice:
                inflacao_ano[str(a)] = round((indice[(a, 12)] / indice[(a - 1, 12)] - 1) * 100, 2)
        if len(meses) == 12:
            fator_media[str(a)] = round(base / (sum(meses) / 12), 6)
    # Ano corrente incompleto: usa o último mês disponível
    a, m = ultimo
    fator_dez.setdefault(str(a), 1.0)
    fator_media.setdefault(str(a), 1.0)

    dados = {
        "fonte": "IPCA/IBGE — Banco Central, série SGS 433",
        "url": "https://www3.bcb.gov.br/sgspub/",
        "referencia": f"{MESES[m - 1]}/{a}",
        "fator_dezembro": fator_dez,
        "fator_media": fator_media,
        "inflacao_ano": inflacao_ano,
        "atualizado_em": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    # Juros de mercado, para comparar com o custo da dívida do clube (opcional: falha não derruba o IPCA)
    try:
        dados.update(_juros_mercado())
    except Exception as erro:  # noqa: BLE001
        print(f"  CDI/Selic indisponível: {erro}")
    return dados


def _juros_mercado() -> dict:
    """CDI acumulado em cada ano (SGS 4391, % ao mês) e a meta Selic atual (SGS 432)."""
    cdi = baixar(URL_CDI, timeout=60).json()
    por_ano: dict[int, list[float]] = {}
    for item in cdi:
        _, mes, ano = item["data"].split("/")
        por_ano.setdefault(int(ano), []).append(float(item["valor"]))
    cdi_ano, cdi_parcial = {}, {}
    for ano, meses in sorted(por_ano.items()):
        acum = 1.0
        for v in meses:
            acum *= 1 + v / 100
        cdi_ano[str(ano)] = round((acum - 1) * 100, 2)
        if len(meses) < 12 or ano == date.today().year:  # ano corrente ainda em andamento
            cdi_parcial[str(ano)] = len(meses)
    selic = baixar(URL_SELIC, timeout=60).json()[-1]
    return {
        "cdi_ano": cdi_ano,
        "cdi_meses_no_ano_parcial": cdi_parcial,
        "selic_meta": float(selic["valor"]),
        "selic_data": selic["data"],
        "fonte_juros": "CDI (SGS 4391) e meta Selic (SGS 432) — Banco Central",
    }


URL_CDI = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.4391/dados?formato=json&dataInicial=01/01/2000"
URL_SELIC = "https://api.bcb.gov.br/dados/serie/bcdata.sgs.432/dados/ultimos/1?formato=json"
