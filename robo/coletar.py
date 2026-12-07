"""Robô do Financeiro SPFC: busca dados novos e atualiza docs/dados/*.json.

Uso:  python robo/coletar.py
"""
from __future__ import annotations

import sys
import traceback

import financeiro
import ipca
import jogos as mod_jogos
import transparencia
from comum import DADOS, agora_iso, gravar_json, gravar_se_mudou, ler_json

ARQ_DOCS = DADOS / "documentos.json"
ARQ_FIN = DADOS / "financeiro.json"
ARQ_JOGOS = DADOS / "jogos.json"
ARQ_NOVIDADES = DADOS / "novidades.json"
ARQ_STATUS = DADOS / "status.json"
ARQ_IPCA = DADOS / "ipca.json"
MAX_NOVIDADES = 300

mensagens: list[str] = []


def log(msg: str) -> None:
    print(msg, flush=True)
    mensagens.append(msg)


def main() -> int:
    inicio = agora_iso()
    novidades: list[dict] = ler_json(ARQ_NOVIDADES, [])
    novas: list[dict] = []
    erros: dict[str, str] = {}

    def novidade(tipo: str, texto: str, url: str | None = None) -> None:
        novas.append({"quando": inicio, "tipo": tipo, "texto": texto, "url": url})

    # 1) Documentos da página de Transparência -------------------------------
    documentos: list[dict] = ler_json(ARQ_DOCS, {}).get("documentos", [])
    try:
        anteriores = {d["url"]: d for d in documentos}
        primeira = not anteriores
        atuais = transparencia.coletar_documentos()
        for d in atuais:
            antigo = anteriores.get(d["url"])
            d["primeiro_visto"] = antigo["primeiro_visto"] if antigo else inicio
            if not antigo and not primeira:
                tipo = "documento_financeiro" if d["financeiro"] else "documento"
                novidade(tipo, f"Novo documento em “{d['secao']}”: {d['titulo']}"
                         + (f" ({d['rotulo']})" if d["rotulo"] else ""), d["url"])
        if primeira:
            novidade("sistema", f"Base inicial: {len(atuais)} documentos da Transparência catalogados.")
        documentos = atuais
        gravar_se_mudou(ARQ_DOCS, {"fonte": transparencia.URL_TRANSPARENCIA, "atualizado_em": inicio,
                               "documentos": documentos})
        log(f"Transparência: {len(documentos)} documentos")
    except Exception as e:
        erros["transparencia"] = str(e)
        traceback.print_exc()

    # 2) Números dos balanços -------------------------------------------------
    try:
        if documentos:
            antes = ler_json(ARQ_FIN, {}).get("anos", {})
            fin = financeiro.atualizar(documentos, log)
            fin["atualizado_em"] = inicio
            for ano, info in fin["anos"].items():
                if ano not in antes and antes:
                    rec = info["valores"].get("receita_total")
                    res = info["valores"].get("resultado")
                    partes = [f"Balanço {ano} lido"]
                    if rec is not None:
                        partes.append(f"receita R$ {rec/1000:,.1f} mi".replace(",", "X").replace(".", ",").replace("X", "."))
                    if res is not None:
                        partes.append(("superávit" if res >= 0 else "déficit") + f" R$ {abs(res)/1000:,.1f} mi".replace(",", "X").replace(".", ",").replace("X", "."))
                    novidade("financeiro", " · ".join(partes))
            gravar_se_mudou(ARQ_FIN, fin)
    except Exception as e:
        erros["financeiro"] = str(e)
        traceback.print_exc()

    # 3) Jogos ------------------------------------------------------------------
    try:
        salvos: dict[str, dict] = {j["id"]: j for j in ler_json(ARQ_JOGOS, {}).get("jogos", [])}
        temporadas = mod_jogos.temporadas_padrao(primeira_execucao=not salvos)
        coletados = mod_jogos.coletar(temporadas, log)
        base_inicial = not salvos
        if not coletados:
            raise RuntimeError("nenhum jogo retornado pela API")
        for jid, j in coletados.items():
            antigo = salvos.get(jid)
            if not base_inicial and j["status"] == "encerrado" and (not antigo or antigo["status"] != "encerrado"):
                casa, fora = (("São Paulo", j["gols_spfc"]), (j["adversario"], j["gols_adversario"])) \
                    if j["mandante"] else ((j["adversario"], j["gols_adversario"]), ("São Paulo", j["gols_spfc"]))
                novidade("jogo", f"{j['competicao']}: {casa[0]} {casa[1]} x {fora[1]} {fora[0]}")
            elif not base_inicial and not antigo and j["status"] == "agendado":
                novidade("jogo", f"Jogo marcado — {j['competicao']}: São Paulo x {j['adversario']}"
                         + (" (casa)" if j["mandante"] else " (fora)"))
            salvos[jid] = j
        if base_inicial:
            novidade("sistema", f"Base inicial: {len(salvos)} jogos das temporadas {temporadas[0]}–{temporadas[-1]}.")
        lista = sorted(salvos.values(), key=lambda j: j["data"] or "")
        gravar_se_mudou(ARQ_JOGOS, {"fonte": "ESPN (site.api.espn.com)", "atualizado_em": inicio, "jogos": lista})
        log(f"Jogos: {len(lista)} no histórico ({len(coletados)} consultados agora)")
    except Exception as e:
        erros["jogos"] = str(e)
        traceback.print_exc()

    # 4) IPCA para correção pela inflação (falha aqui não é grave) ----------------
    try:
        dados_ipca = ipca.coletar()
        if gravar_se_mudou(ARQ_IPCA, dados_ipca):
            log(f"IPCA atualizado até {dados_ipca['referencia']}")
    except Exception as e:
        log(f"IPCA: não foi possível atualizar ({e})")

    # 5) Novidades e status ----------------------------------------------------
    if novas:
        novidades = (novas[::-1] + novidades)[:MAX_NOVIDADES]
        gravar_json(ARQ_NOVIDADES, novidades)

    status_anterior = ler_json(ARQ_STATUS, {})
    status = {
        "ultima_execucao": inicio,
        "ultima_novidade": novas[0]["quando"] if novas else status_anterior.get("ultima_novidade"),
        "novidades_nesta_execucao": len(novas),
        "erros": erros,
    }
    # Só regrava o status se algo mudou, para não gerar commit a cada execução vazia
    if novas or erros or status_anterior.get("erros") != erros or not status_anterior:
        gravar_json(ARQ_STATUS, status)

    log(f"Fim: {len(novas)} novidade(s), {len(erros)} erro(s)")
    return 1 if len(erros) == 3 else 0


if __name__ == "__main__":
    sys.exit(main())
