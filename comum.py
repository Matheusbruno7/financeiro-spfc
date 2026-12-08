"""Funções compartilhadas pelo robô: caminhos, HTTP e leitura/gravação de JSON."""
from __future__ import annotations

import json
import time
from datetime import datetime, timezone
from pathlib import Path

import requests

RAIZ = Path(__file__).resolve().parent.parent
DADOS = RAIZ / "docs" / "dados"          # publicado no GitHub Pages
CACHE = RAIZ / "robo" / "cache"          # só no repositório, não é servido

USER_AGENT = "Mozilla/5.0 (compatible; robo-financeiro-spfc/1.0; +https://github.com)"

_sessao = requests.Session()
_sessao.headers.update({"User-Agent": USER_AGENT, "Accept-Language": "pt-BR,pt;q=0.9"})


def agora_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def baixar(url: str, *, tentativas: int = 3, timeout: int = 60, **kw) -> requests.Response:
    """GET com novas tentativas e espera crescente."""
    ultimo_erro: Exception | None = None
    for n in range(tentativas):
        try:
            r = _sessao.get(url, timeout=timeout, **kw)
            r.raise_for_status()
            return r
        except requests.RequestException as e:  # noqa: PERF203
            ultimo_erro = e
            time.sleep(2 * (n + 1))
    raise RuntimeError(f"Falha ao baixar {url}: {ultimo_erro}")


def ler_json(caminho: Path, padrao):
    if caminho.exists():
        with caminho.open(encoding="utf-8") as f:
            return json.load(f)
    return padrao


def gravar_se_mudou(caminho: Path, dados: dict, ignorar=("atualizado_em",)) -> bool:
    """Grava só se o conteúdo (fora dos campos de data) mudou. Evita commits vazios."""
    antigo = ler_json(caminho, None)
    if isinstance(antigo, dict):
        limpar = lambda d: {k: v for k, v in d.items() if k not in ignorar}  # noqa: E731
        if limpar(antigo) == limpar(dados):
            return False
    gravar_json(caminho, dados)
    return True


def gravar_json(caminho: Path, dados) -> None:
    caminho.parent.mkdir(parents=True, exist_ok=True)
    with caminho.open("w", encoding="utf-8", newline="\n") as f:
        json.dump(dados, f, ensure_ascii=False, indent=2, sort_keys=False)
        f.write("\n")
