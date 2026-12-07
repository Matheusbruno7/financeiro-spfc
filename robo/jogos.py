"""Jogos e resultados do SPFC a partir da API pública de placares da ESPN."""
from __future__ import annotations

from datetime import datetime, timezone

from comum import baixar

TIME_ID = "2026"  # id do São Paulo FC na ESPN
API = "https://site.api.espn.com/apis/site/v2/sports/soccer/{liga}/teams/" + TIME_ID + "/schedule"

COMPETICOES = {
    "bra.camp.paulista": "Paulistão",
    "bra.1": "Brasileirão",
    "bra.copa_do_brazil": "Copa do Brasil",
    "conmebol.libertadores": "Libertadores",
    "conmebol.sudamericana": "Sul-Americana",
    "conmebol.recopa": "Recopa Sul-Americana",
    "bra.supercopa_do_brazil": "Supercopa do Brasil",
    "club.friendly": "Amistoso",
}

STATUS = {"pre": "agendado", "in": "ao_vivo", "post": "encerrado"}


def _placar(c: dict) -> int | None:
    s = c.get("score")
    if isinstance(s, dict):
        s = s.get("displayValue", s.get("value"))
    try:
        return int(float(s))
    except (TypeError, ValueError):
        return None


def _converter(ev: dict, nome_competicao: str) -> dict | None:
    comp = (ev.get("competitions") or [{}])[0]
    times = comp.get("competitors") or []
    spfc = next((t for t in times if str(t.get("team", {}).get("id")) == TIME_ID), None)
    rival = next((t for t in times if t is not spfc), None)
    if not spfc or not rival:
        return None

    tipo = comp.get("status", {}).get("type", {})
    status = STATUS.get(tipo.get("state"), tipo.get("state") or "?")
    if tipo.get("name") in ("STATUS_POSTPONED", "STATUS_CANCELED", "STATUS_ABANDONED"):
        status = "adiado/cancelado"

    gp, gc = _placar(spfc), _placar(rival)
    resultado = None
    if status == "encerrado" and gp is not None and gc is not None:
        resultado = "V" if gp > gc else "D" if gp < gc else "E"
        # Decisão por pênaltis: a ESPN marca o vencedor mesmo com empate no tempo normal
        if resultado == "E" and spfc.get("winner") is True:
            resultado = "E (venceu nos pênaltis)"
        elif resultado == "E" and rival.get("winner") is True:
            resultado = "E (perdeu nos pênaltis)"

    return {
        "id": str(ev.get("id")),
        "data": ev.get("date"),
        "competicao": nome_competicao,
        "fase": (ev.get("seasonType") or {}).get("abbreviation") or "",
        "mandante": spfc.get("homeAway") == "home",
        "adversario": rival.get("team", {}).get("displayName"),
        "escudo_adversario": next((l.get("href") for l in rival.get("team", {}).get("logos", [])), None),
        "gols_spfc": gp if status != "agendado" else None,
        "gols_adversario": gc if status != "agendado" else None,
        "status": status,
        "resultado": resultado,
        "estadio": (comp.get("venue") or {}).get("fullName"),
    }


def coletar(temporadas: list[int], log) -> dict[str, dict]:
    jogos: dict[str, dict] = {}
    for liga, nome in COMPETICOES.items():
        consultas = [{"season": t} for t in temporadas] + [{"fixture": "true"}]
        for params in consultas:
            try:
                dados = baixar(API.format(liga=liga), params=params, timeout=30).json()
            except Exception as e:
                log(f"Jogos {nome} {params}: {e}")
                continue
            for ev in dados.get("events", []):
                j = _converter(ev, nome)
                if j:
                    jogos[j["id"]] = j
    return jogos


def temporadas_padrao(primeira_execucao: bool) -> list[int]:
    ano = datetime.now(timezone.utc).year
    return list(range(ano - 3, ano + 1)) if primeira_execucao else [ano - 1, ano]
